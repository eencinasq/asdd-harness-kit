/// <reference lib="dom" />
/**
 * Browser runtime shared by the QA Studio MCP App views (C09). Connects the ext-apps `App` client, renders each tool
 * result through the pure helpers of `render.ts`, pages with `qa_next_page` (REQ-006 c2), and calls app-only tools
 * with error display. Markup reaches the page only as `SafeHtml`, so data is always escaped.
 *
 * The root element gets two regions: `view-error-slot` (failures of app-tool calls and paging, kept apart from the
 * current result) and `view-content` (the rendered result).
 */
import {
	App,
	applyDocumentTheme,
	applyHostFonts,
	applyHostStyleVariables,
	type McpUiHostContext,
} from '@modelcontextprotocol/ext-apps';
import {
	type DataModel,
	html,
	nextPageRequest,
	type PayloadGuard,
	renderError,
	renderRefusal,
	renderView,
	SafeHtml,
	type ToolResultLike,
	toViewModel,
	type ViewModel,
} from './render.ts';

/** Replaces the children of `node` with escaped markup. The only place the views write HTML. */
export const mount = (node: HTMLElement, content: SafeHtml): void => {
	if (!SafeHtml.is(content)) throw new TypeError('mount expects SafeHtml from ui/shared/render.ts');
	node.innerHTML = content.html;
};

export const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Follows the host theme, style variables, fonts and safe-area insets. */
const applyHostContext = (context: Partial<McpUiHostContext> | undefined): void => {
	if (!context) return;
	if (context.theme) applyDocumentTheme(context.theme);
	if (context.styles?.variables) applyHostStyleVariables(context.styles.variables);
	if (context.styles?.css?.fonts) applyHostFonts(context.styles.css.fonts);
	if (context.safeAreaInsets) {
		const { top, right, bottom, left } = context.safeAreaInsets;
		document.body.style.padding = `${top}px ${right}px ${bottom}px ${left}px`;
	}
};

export interface ViewOptions<T> {
	/** App name announced to the host, e.g. `QA Studio Coverage`. */
	readonly name: string;
	readonly version?: string;
	/** Element that receives the view; its children are replaced. */
	readonly root: HTMLElement;
	/** Tells whether `structuredContent` is this view's payload; otherwise the text summary is shown. */
	readonly isPayload: PayloadGuard<T>;
	/** The view's own markup for a data result (the shared pager is appended after it). */
	readonly renderData: (data: T, model: DataModel<T>) => SafeHtml;
	/** Called after each result is rendered, e.g. to wire view-specific controls. */
	readonly onRender?: (model: ViewModel<T>, runtime: ViewRuntime<T>) => void;
}

export interface ViewRuntime<T> {
	readonly app: App;
	/** The model currently shown, or null before the first result. */
	current(): ViewModel<T> | null;
	/** Renders a tool result (also used for results of app-tool calls that return this view's payload). */
	show(result: ToolResultLike): ViewModel<T>;
	/**
	 * Loads the next page with `qa_next_page` and replaces the shown page with it: each page carries only its own
	 * slice of the paged lists (ADR-006), so nothing is accumulated; totals come from `DataModel.lists`. Shows an
	 * error in the error slot when that fails and keeps the current page.
	 */
	nextPage(): Promise<void>;
	/**
	 * Calls a server tool (app-only or not) and maps its result with `isPayload` (the view's guard by default).
	 * Errors and refusals are shown in the error slot and returned; the current view stays.
	 */
	callTool<R = T>(name: string, args: Record<string, unknown>, isPayload?: PayloadGuard<R>): Promise<ViewModel<R>>;
	/** Shows a message in the error slot (`view-error`); an empty message clears it. */
	showError(message: string): void;
}

/** Creates the App, wires the result, paging and host-context handlers, then connects. */
export const startView = async <T>(options: ViewOptions<T>): Promise<ViewRuntime<T>> => {
	const errorSlot = document.createElement('div');
	errorSlot.dataset['testid'] = 'view-error-slot';
	const content = document.createElement('div');
	content.dataset['testid'] = 'view-content';
	content.setAttribute('aria-live', 'polite');
	options.root.replaceChildren(errorSlot, content);
	mount(content, html`<p class="loading" data-testid="view-loading">Waiting for the tool result…</p>`);

	const app = new App({ name: options.name, version: options.version ?? '1.0.0' });
	let model: ViewModel<T> | null = null;

	const showError = (message: string): void => mount(errorSlot, message ? renderError(message) : html``);

	const show = (result: ToolResultLike): ViewModel<T> => {
		model = toViewModel(result, options.isPayload);
		showError('');
		mount(content, renderView(model, options.renderData));
		options.onRender?.(model, runtime);
		return model;
	};

	const callTool = async <R = T>(
		name: string,
		args: Record<string, unknown>,
		isPayload?: PayloadGuard<R>,
	): Promise<ViewModel<R>> => {
		const guard = (isPayload ?? options.isPayload) as PayloadGuard<R>;
		let outcome: ViewModel<R>;
		try {
			outcome = toViewModel(await app.callServerTool({ name, arguments: args }), guard);
		} catch (error) {
			outcome = { kind: 'error', message: `${name} failed: ${errorMessage(error)}` };
		}
		if (outcome.kind === 'error') showError(outcome.message);
		else if (outcome.kind === 'refusal') mount(errorSlot, renderRefusal(outcome));
		else showError('');
		return outcome;
	};

	const nextPage = async (): Promise<void> => {
		const request = model?.kind === 'data' ? nextPageRequest(model.paging) : null;
		if (!request) return;
		const outcome = await callTool(request.name, { ...request.arguments });
		if (outcome.kind === 'data' || outcome.kind === 'summary') {
			model = outcome;
			mount(content, renderView(outcome, options.renderData));
			options.onRender?.(outcome, runtime);
		}
	};

	const runtime: ViewRuntime<T> = { app, current: () => model, show, nextPage, callTool, showError };

	content.addEventListener('click', (event) => {
		const button = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>(
			'[data-testid="view-next-page-btn"]',
		);
		if (!button || button.disabled) return;
		button.disabled = true;
		button.setAttribute('aria-busy', 'true');
		void nextPage().finally(() => {
			// The button is replaced when the page renders; restore it when the call failed.
			button.disabled = false;
			button.removeAttribute('aria-busy');
		});
	});

	app.ontoolresult = (result) => {
		show(result);
	};
	app.ontoolcancelled = () => {
		showError('The tool call was cancelled.');
	};
	app.onhostcontextchanged = (context) => applyHostContext(context);

	await app.connect();
	applyHostContext(app.getHostContext());
	return runtime;
};
