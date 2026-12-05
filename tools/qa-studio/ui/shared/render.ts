/**
 * Pure view helpers shared by the QA Studio MCP App views (C09, design §2 and §6). No DOM, no `node:` imports, so
 * every function here runs under node:test.
 *
 * - Escaping: every string reaches markup through `html```, which escapes interpolations. Only `SafeHtml` built by
 *   this module passes through unescaped, so a view cannot put raw data into the page by mistake.
 * - Result to model: a tool result becomes a `ViewModel`: the view payload of `structuredContent` with its paging
 *   envelope (`project`, `result_id`, `page`, `pages`), the text summary when structured data is absent or not the
 *   view's payload (REQ-006 c1), a refusal (`outcome` refused or empty, REQ-006 c5) or an error (`isError`).
 * - Paging: the `qa_next_page` request for the next page (REQ-006 c2) and the pager markup. Per ADR-006 a paged
 *   result's `structuredContent` carries only the current page's slice of each paged list, plus
 *   `page_lists: { <list>: { total } }` with the full sizes. The model exposes those totals as `lists`; a view renders
 *   the slice it has and takes totals from `lists` (`listInfo`), never from the length of the slice.
 */

/** Markup that is safe to insert: built only by `html```, `joinHtml` and the render functions of this module. */
export class SafeHtml {
	readonly #brand = true;
	readonly html: string;
	constructor(markup: string) {
		this.html = markup;
	}
	/** True only for instances created by this module (a forged `{ html }` object is not SafeHtml). */
	static is(value: unknown): value is SafeHtml {
		return typeof value === 'object' && value !== null && #brand in value;
	}
	toString(): string {
		return this.html;
	}
}

export const escapeHtml = (value: string): string =>
	value
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
		.replaceAll("'", '&#39;');

/** A value interpolated into `html```: escaped text, a number, SafeHtml, or a list of those. Nullish renders nothing. */
export type HtmlValue = SafeHtml | string | number | boolean | null | undefined | readonly HtmlValue[];

const interpolate = (value: HtmlValue): string => {
	if (value === null || value === undefined) return '';
	if (SafeHtml.is(value)) return value.html;
	if (Array.isArray(value)) return value.map(interpolate).join('');
	return escapeHtml(String(value));
};

/**
 * Tagged template that escapes every interpolation. Quote attribute values in the template
 * (`data-testid="${id}"`); the escaping also neutralises quotes inside unquoted values.
 */
export const html = (strings: TemplateStringsArray, ...values: readonly HtmlValue[]): SafeHtml => {
	let out = strings[0] ?? '';
	values.forEach((value, index) => {
		out += interpolate(value) + (strings[index + 1] ?? '');
	});
	return new SafeHtml(out);
};

export const joinHtml = (parts: readonly SafeHtml[], separator = ''): SafeHtml =>
	new SafeHtml(parts.map((part) => part.html).join(escapeHtml(separator)));

// ---------------------------------------------------------------------------------------------------------------
// Tool result to view model
// ---------------------------------------------------------------------------------------------------------------

/** The part of an MCP `CallToolResult` (or tool-result notification) the views read. */
export interface ToolResultLike {
	readonly content?: readonly unknown[];
	readonly structuredContent?: unknown;
	readonly isError?: boolean;
}

/** Paging envelope of a paged result (design §6): 1-based `page` of `pages`. */
export interface PageInfo {
	readonly resultId: string;
	readonly page: number;
	readonly pages: number;
}

/** Full size of one paged list (`page_lists` entry, ADR-006). */
export interface ListTotal {
	readonly total: number;
}

/** Totals per paged list, keyed by the `structuredContent` key that holds the list. */
export type PageLists = Readonly<Record<string, ListTotal>>;

export interface DataModel<T> {
	readonly kind: 'data';
	/** Project root named by the result, when present. */
	readonly project: string | null;
	readonly paging: PageInfo | null;
	/** Full sizes of the paged lists (`page_lists`); empty when the result has none. */
	readonly lists: PageLists;
	/**
	 * The whole `structuredContent` object, narrowed by the view's payload guard. On a paged result each paged list
	 * holds only the current page's elements.
	 */
	readonly data: T;
	readonly summary: string;
}

/** No usable structured data: the view shows the text summary (REQ-006 c1). */
export interface SummaryModel {
	readonly kind: 'summary';
	readonly summary: string;
}

/** An expected refusal (or empty outcome): a normal result, not an error (REQ-006 c5). */
export interface RefusalModel {
	readonly kind: 'refusal';
	readonly outcome: 'refused' | 'empty';
	readonly code: string;
	readonly message: string;
	/** Named items as display strings: `name` or `name (detail)`. */
	readonly named: readonly string[];
	readonly summary: string;
}

export interface ErrorModel {
	readonly kind: 'error';
	readonly message: string;
}

export type ViewModel<T> = DataModel<T> | SummaryModel | RefusalModel | ErrorModel;

/** Guard that tells whether a `structuredContent` object is this view's payload. */
export type PayloadGuard<T> = (value: Record<string, unknown>) => value is Record<string, unknown> & T;

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

const isPositiveInt = (value: unknown): value is number =>
	typeof value === 'number' && Number.isInteger(value) && value >= 1;

/** The text parts of a result's `content`, joined by newlines. */
export const summaryTextOf = (result: ToolResultLike): string =>
	(result.content ?? [])
		.map((part) =>
			isRecord(part) && part['type'] === 'text' && typeof part['text'] === 'string' ? part['text'] : null,
		)
		.filter((part): part is string => part !== null)
		.join('\n');

/** Reads the paging envelope; null when absent or malformed. */
export const pageInfoOf = (content: Record<string, unknown>): PageInfo | null => {
	const { result_id: resultId, page, pages } = content;
	if (typeof resultId !== 'string' || resultId === '') return null;
	if (!isPositiveInt(page) || !isPositiveInt(pages) || page > pages) return null;
	return { resultId, page, pages };
};

const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0;

/** Reads `page_lists` (ADR-006); malformed entries are skipped, absence gives an empty record. */
export const pageListsOf = (content: Record<string, unknown>): PageLists => {
	const raw = content['page_lists'];
	if (!isRecord(raw)) return {};
	const lists: Record<string, ListTotal> = {};
	for (const [name, entry] of Object.entries(raw)) {
		if (isRecord(entry) && isCount(entry['total'])) lists[name] = { total: entry['total'] };
	}
	return lists;
};

const projectOf = (content: Record<string, unknown>): string | null => {
	const project = content['project'];
	if (typeof project === 'string') return project;
	if (isRecord(project) && typeof project['root'] === 'string') return project['root'];
	return null;
};

const namedText = (item: unknown): string | null => {
	if (typeof item === 'string') return item;
	if (!isRecord(item) || typeof item['name'] !== 'string') return null;
	return typeof item['detail'] === 'string' && item['detail'] !== ''
		? `${item['name']} (${item['detail']})`
		: item['name'];
};

const refusalOf = (content: Record<string, unknown>, summary: string): RefusalModel | null => {
	const outcome = content['outcome'];
	if ((outcome !== 'refused' && outcome !== 'empty') || typeof content['code'] !== 'string') return null;
	const named = Array.isArray(content['named']) ? content['named'] : [];
	return {
		kind: 'refusal',
		outcome,
		code: content['code'],
		message: typeof content['message'] === 'string' ? content['message'] : '',
		named: named.map(namedText).filter((n): n is string => n !== null),
		summary,
	};
};

/** Maps a tool result to what the view shows. */
export const toViewModel = <T>(result: ToolResultLike, isPayload: PayloadGuard<T>): ViewModel<T> => {
	const summary = summaryTextOf(result);
	if (result.isError) return { kind: 'error', message: summary || 'The tool failed without a message.' };
	const content = result.structuredContent;
	if (isRecord(content)) {
		const refusal = refusalOf(content, summary);
		if (refusal) return refusal;
		if (isPayload(content)) {
			return {
				kind: 'data',
				project: projectOf(content),
				paging: pageInfoOf(content),
				lists: pageListsOf(content),
				data: content,
				summary,
			};
		}
	}
	return { kind: 'summary', summary };
};

// ---------------------------------------------------------------------------------------------------------------
// Paging (REQ-006 c2)
// ---------------------------------------------------------------------------------------------------------------

/** What a view can say about one list: elements on the current page, and the full size when known. */
export interface ListInfo {
	readonly shown: number;
	/** From `page_lists`; for an unpaged result without it, the shown count; otherwise null (unknown). */
	readonly total: number | null;
}

/** Shown count and total of the list at `data[list]` (e.g. for "2 of 300 rows"). */
export const listInfo = <T>(model: DataModel<T>, list: string): ListInfo => {
	const value = (model.data as Record<string, unknown>)[list];
	const shown = Array.isArray(value) ? value.length : 0;
	const known = model.lists[list];
	if (known) return { shown, total: known.total };
	const unpaged = !model.paging || model.paging.pages <= 1;
	return { shown, total: unpaged && Array.isArray(value) ? shown : null };
};

export const NEXT_PAGE_TOOL = 'qa_next_page';

export interface NextPageRequest {
	readonly name: typeof NEXT_PAGE_TOOL;
	readonly arguments: { readonly result_id: string; readonly page: number };
}

/** The `qa_next_page` call for the page after `paging`, or null on the last page or without paging. */
export const nextPageRequest = (paging: PageInfo | null): NextPageRequest | null =>
	paging && paging.page < paging.pages
		? { name: NEXT_PAGE_TOOL, arguments: { result_id: paging.resultId, page: paging.page + 1 } }
		: null;

/**
 * Position ("Page p of n"), the list totals when `page_lists` are known (`view-page-totals`), and the next button
 * (`view-next-page-btn`); empty for a single page.
 */
export const renderPager = (paging: PageInfo | null, lists: PageLists = {}): SafeHtml => {
	if (!paging || paging.pages <= 1) return html``;
	const next = nextPageRequest(paging)
		? html`<button type="button" class="pager-next" data-testid="view-next-page-btn">Next page</button>`
		: null;
	const entries = Object.entries(lists);
	const totals = entries.length
		? html` <span class="pager-totals" data-testid="view-page-totals">(${entries.map(([name, { total }]) => `${name}: ${total}`).join(', ')})</span>`
		: null;
	return html`<nav class="pager" aria-label="Result pages" data-testid="view-pager"><span data-testid="view-page-indicator">Page ${paging.page} of ${paging.pages}</span>${totals}${next}</nav>`;
};

// ---------------------------------------------------------------------------------------------------------------
// Shared fragments
// ---------------------------------------------------------------------------------------------------------------

/** The text summary as preformatted, escaped text (REQ-006 c1 fallback). */
export const renderSummaryFallback = (summary: string): SafeHtml =>
	html`<pre class="summary" data-testid="view-summary">${summary}</pre>`;

export const renderError = (message: string): SafeHtml =>
	html`<div class="error" role="alert" data-testid="view-error">${message}</div>`;

export const renderRefusal = (model: RefusalModel): SafeHtml => {
	const named = model.named.length
		? html`<ul class="refusal-named">${model.named.map((n) => html`<li data-testid="view-refusal-item">${n}</li>`)}</ul>`
		: null;
	return html`<div class="refusal" role="status" data-testid="view-refusal" data-outcome="${model.outcome}"><p><code data-testid="view-refusal-code">${model.code}</code> ${model.message}</p>${named}</div>`;
};

/** Renders any view model: the view's own markup plus the pager for data, the shared fragments otherwise. */
export const renderView = <T>(
	model: ViewModel<T>,
	renderData: (data: T, model: DataModel<T>) => SafeHtml,
): SafeHtml => {
	switch (model.kind) {
		case 'data':
			return html`${renderData(model.data, model)}${renderPager(model.paging, model.lists)}`;
		case 'summary':
			return renderSummaryFallback(model.summary);
		case 'refusal':
			return renderRefusal(model);
		case 'error':
			return renderError(model.message);
	}
};
