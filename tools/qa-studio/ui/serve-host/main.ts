/// <reference lib="dom" />
/**
 * `serve` bridge host page (C08 `ui/serve-host/`, design §3.4, §5.8, ADR-008; REQ-006 c3, c4, c7).
 *
 * Plays the MCP Apps host role in the browser:
 * 1. a browser MCP `Client` on the same-origin `/mcp` (Streamable HTTP);
 * 2. `resources/read` of the picked view's `ui://` resource;
 * 3. an `AppBridge` over `PostMessageTransport` to a sandboxed `srcdoc` iframe (`allow-scripts` only);
 * 4. the view's tool is run here and its input and result are forwarded to the view.
 * The bridge is built without a client, so nothing is forwarded by default: its only server handler is `oncalltool`,
 * which relays `tools/call` of the tools the view may call (`relayDecision`). `resources/*`, prompts, links and
 * messages from the view are refused. When the bridge fails, the error names the `/text/<view>` fallback (c7).
 */

import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { AppBridge, PostMessageTransport } from '@modelcontextprotocol/ext-apps/app-bridge';
import {
	FRAME_SANDBOX,
	RELAYED_METHOD,
	relayDecision,
	runArguments,
	SERVE_VIEWS,
	type ServeView,
	textFallbackPath,
	viewById,
} from './views.ts';

const HOST_INFO = { name: 'qa-studio-serve', version: '0.1.0' };

const element = <T extends HTMLElement>(id: string): T => {
	const found = document.getElementById(id);
	if (!found) throw new Error(`serve host page: #${id} is missing`);
	return found as T;
};

const tabs = element<HTMLDivElement>('views');
const textField = element<HTMLLabelElement>('text-field');
const textInput = element<HTMLTextAreaElement>('text');
const refField = element<HTMLLabelElement>('ref-field');
const refLabel = element<HTMLSpanElement>('ref-label');
const refInput = element<HTMLInputElement>('ref');
const runButton = element<HTMLButtonElement>('run');
const textLink = element<HTMLAnchorElement>('text-link');
const statusLine = element<HTMLDivElement>('status');
const errorBox = element<HTMLDivElement>('error');

const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : String(error));

const setStatus = (text: string): void => {
	statusLine.textContent = text;
	document.body.dataset['status'] = text;
};

const showError = (message: string, v?: ServeView): void => {
	errorBox.replaceChildren();
	errorBox.hidden = message === '';
	if (!message) return;
	errorBox.append(message);
	if (v) {
		const link = document.createElement('a');
		link.href = textFallbackPath(v);
		link.textContent = `Open the ${v.label} text view`;
		link.dataset['testid'] = 'serve-error-text-link';
		errorBox.append(' ', link);
	}
};

let selected: ServeView = SERVE_VIEWS[0] as ServeView;

const selectView = (v: ServeView): void => {
	selected = v;
	for (const tab of tabs.querySelectorAll<HTMLButtonElement>('[role="tab"]')) {
		const isSelected = tab.dataset['view'] === v.id;
		tab.setAttribute('aria-selected', String(isSelected));
		tab.tabIndex = isSelected ? 0 : -1;
	}
	textField.hidden = v.input !== 'text' && v.input !== 'text-and-ref';
	refField.hidden = v.input !== 'text-and-ref' && v.input !== 'ref-filter';
	refLabel.textContent =
		v.input === 'ref-filter' ? 'Requirement filter (optional)' : 'Requirement reference (optional)';
	textLink.href = textFallbackPath(v);
	textLink.textContent = `${v.label} as text`;
	showError('');
	setStatus(`${v.label}: ready to run`);
};

for (const v of SERVE_VIEWS) {
	const tab = document.createElement('button');
	tab.type = 'button';
	tab.role = 'tab';
	tab.textContent = v.label;
	tab.dataset['view'] = v.id;
	tab.dataset['testid'] = 'serve-tab';
	tab.addEventListener('click', () => selectView(v));
	tabs.append(tab);
}

let clientPromise: Promise<Client> | undefined;

/** One browser MCP client per page, on the same-origin `/mcp`. A failed connect is retried on the next run. */
const connectClient = (): Promise<Client> => {
	clientPromise ??= (async () => {
		const client = new Client(HOST_INFO);
		await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', window.location.href)));
		return client;
	})().catch((error: unknown) => {
		clientPromise = undefined;
		throw error;
	});
	return clientPromise;
};

let bridge: AppBridge | undefined;
let frame = element<HTMLIFrameElement>('frame');

/** A fresh sandboxed iframe per run, so no state of the previous view survives. */
const freshFrame = (): HTMLIFrameElement => {
	const next = document.createElement('iframe');
	next.id = 'frame';
	next.title = 'QA Studio view';
	next.setAttribute('sandbox', FRAME_SANDBOX);
	next.dataset['testid'] = 'serve-frame';
	frame.replaceWith(next);
	frame = next;
	return next;
};

const closeBridge = async (): Promise<void> => {
	const previous = bridge;
	bridge = undefined;
	if (previous) await previous.close().catch(() => undefined);
};

const run = async (v: ServeView): Promise<void> => {
	const prepared = runArguments(v, { text: textInput.value, requirementRef: refInput.value });
	if (!prepared.ok) {
		showError(prepared.message);
		return;
	}
	showError('');
	runButton.disabled = true;
	try {
		setStatus(`${v.label}: connecting to /mcp`);
		const client = await connectClient();

		setStatus(`${v.label}: loading the view`);
		const resource = await client.readResource({ uri: v.resourceUri });
		const content = resource.contents[0];
		const viewHtml = content && 'text' in content ? content.text : '';
		if (!viewHtml) throw new Error(`The server returned no HTML for ${v.resourceUri}.`);

		await closeBridge();
		const iframe = freshFrame();
		const appBridge = new AppBridge(null, HOST_INFO, { serverTools: {}, logging: {} });
		bridge = appBridge;
		appBridge.onsizechange = ({ height }) => {
			if (height) iframe.style.height = `${Math.ceil(height)}px`;
		};
		appBridge.oncalltool = async (params, extra) => {
			const decision = relayDecision(v, { method: RELAYED_METHOD, name: params.name });
			if (!decision.allowed) throw new Error(decision.reason);
			return client.callTool(params, { signal: extra.mcpReq.signal });
		};
		appBridge.oninitialized = () => {
			void (async () => {
				setStatus(`${v.label}: running ${v.tool}`);
				await appBridge.sendToolInput({ arguments: prepared.args });
				try {
					const result = await client.callTool({ name: v.tool, arguments: prepared.args });
					if (bridge !== appBridge) return;
					await appBridge.sendToolResult(result);
					setStatus(result.isError ? `${v.label}: ${v.tool} returned an error` : `${v.label}: view ready`);
				} catch (error) {
					if (bridge !== appBridge) return;
					await appBridge.sendToolCancelled({ reason: errorMessage(error) });
					throw error;
				}
			})().catch((error: unknown) => {
				setStatus(`${v.label}: failed`);
				showError(`${v.tool} failed: ${errorMessage(error)}`, v);
			});
		};
		await appBridge.connect(
			new PostMessageTransport(iframe.contentWindow ?? undefined, iframe.contentWindow ?? window),
		);
		iframe.srcdoc = viewHtml;
		setStatus(`${v.label}: starting the view`);
	} catch (error) {
		setStatus(`${v.label}: failed`);
		showError(`The ${v.label} view could not be loaded through the bridge: ${errorMessage(error)}`, v);
	} finally {
		runButton.disabled = false;
	}
};

runButton.addEventListener('click', () => {
	void run(selected);
});

const initial = viewById(new URLSearchParams(window.location.search).get('view') ?? '');
selectView(initial ?? selected);
