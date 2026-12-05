/**
 * Pure model of the `serve` bridge host page (C08 `ui/serve-host/`, design §3.4, ADR-008; REQ-006 c3, c4, c7).
 *
 * One tab per QA Studio view. Each tab reads its view's `ui://` resource over the browser MCP client, renders it in a
 * sandboxed iframe and runs the view's tool. The bridge relays only `tools/call`, and only the tools that view may
 * call (its own tool, its app tools and `qa_next_page`, design §6), to the same-origin `/mcp`.
 *
 * Browser code: no `node:` imports. The view list mirrors `src/mcp/mcp-app.util.ts` (`viewResourceUri`), which this
 * page cannot import because that module reads the file system.
 */

export type ServeViewId = 'testability' | 'cases' | 'coverage' | 'triage';

/** What the engineer types before running the view's tool. */
export type ServeViewInput = 'none' | 'text' | 'text-and-ref' | 'ref-filter';

export interface ServeView {
	readonly id: ServeViewId;
	readonly label: string;
	/** `ui://qa-studio/<view>.html`, the resource the server registers for the view. */
	readonly resourceUri: string;
	/** The tool whose result the view renders (design §6). */
	readonly tool: string;
	readonly input: ServeViewInput;
	/** Every tool the view may call through the bridge, `tool` included. */
	readonly relayTools: readonly string[];
}

/** The only MCP method the bridge forwards from a view to `/mcp`. */
export const RELAYED_METHOD = 'tools/call';

/** The iframe sandbox: scripts in an opaque origin, no same-origin, forms, popups or top navigation. */
export const FRAME_SANDBOX = 'allow-scripts';

const NEXT_PAGE_TOOL = 'qa_next_page';

const view = (
	id: ServeViewId,
	label: string,
	tool: string,
	input: ServeViewInput,
	appTools: readonly string[] = [],
): ServeView => ({
	id,
	label,
	resourceUri: `ui://qa-studio/${id}.html`,
	tool,
	input,
	relayTools: [tool, ...appTools, NEXT_PAGE_TOOL],
});

/** The four views of REQ-006 c3, in tab order. Visibility per tool follows design §6 ("model + app" or "app only"). */
export const SERVE_VIEWS: readonly ServeView[] = [
	view('testability', 'Testability', 'qa_review_testability', 'text'),
	view('cases', 'Cases', 'qa_propose_cases', 'text-and-ref', [
		'qa_edit_proposed_case',
		'qa_approve_case',
		'qa_resolve_change',
	]),
	view('coverage', 'Coverage', 'qa_coverage', 'ref-filter'),
	view('triage', 'Triage', 'qa_triage', 'none', ['qa_triage_action', 'qa_resolve_change']),
];

export const viewById = (id: string): ServeView | undefined => SERVE_VIEWS.find((v) => v.id === id);

/** The escaped text fallback of the view (REQ-006 c7), served by `serve` at `/text/<view>`. */
export const textFallbackPath = (v: ServeView): string => `/text/${v.id}`;

export interface RunInputs {
	readonly text: string;
	readonly requirementRef: string;
}

export type RunArguments =
	| { readonly ok: true; readonly args: Record<string, unknown> }
	| { readonly ok: false; readonly message: string };

/** The arguments of the view's tool from the page inputs, or the reason the run cannot start. */
export const runArguments = (v: ServeView, inputs: RunInputs): RunArguments => {
	const text = inputs.text.trim();
	const ref = inputs.requirementRef.trim();
	switch (v.input) {
		case 'none':
			return { ok: true, args: {} };
		case 'ref-filter':
			return { ok: true, args: ref ? { requirement_ref: ref } : {} };
		case 'text':
		case 'text-and-ref': {
			if (!text) return { ok: false, message: `${v.label} needs the acceptance criteria text.` };
			const args: Record<string, unknown> = { text: inputs.text };
			if (v.input === 'text-and-ref' && ref) args['requirement_ref'] = ref;
			return { ok: true, args };
		}
	}
};

export interface RelayRequest {
	readonly method: string;
	readonly name: string;
}

export type RelayDecision = { readonly allowed: true } | { readonly allowed: false; readonly reason: string };

/** Whether the bridge forwards a view's request to `/mcp`: only `tools/call` of a tool on the view's list. */
export const relayDecision = (v: ServeView, request: RelayRequest): RelayDecision => {
	if (request.method !== RELAYED_METHOD) {
		return { allowed: false, reason: `${request.method} is not allowed from the ${v.id} view.` };
	}
	if (!v.relayTools.includes(request.name)) {
		return { allowed: false, reason: `Tool "${request.name}" is not allowed from the ${v.id} view.` };
	}
	return { allowed: true };
};
