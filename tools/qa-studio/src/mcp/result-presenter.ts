/**
 * C06 result presenter (design §2 C06, §3.3, §6, §8; ADR-006, ADR-007). The only place a tool result is built.
 *
 * Every result, whatever the tool:
 * - `content[0].text` is the text summary page. Its first line names the project root and its source (ADR-007), the
 *   optional title follows, then one rendered summary item per line (D11, REQ-006 c1).
 * - Pages are at most 8 KB (REQ-006 c2). When a summary needs more than one page, all pages are kept in the session
 *   store (kind `page`, 1 h) under a `result_id`, and page 1 is returned; `qa_next_page` calls {@link nextPage}.
 * - `structuredContent` is the view payload plus the reserved keys `project`, `result_id`, `page`, `pages`, `outcome`,
 *   `page_lists` (the reserved keys win over payload keys of the same name). ADR-006: it carries the SAME page as the
 *   text. A payload key named in `pagedLists` holds an array; on page p it carries only the elements referenced (via
 *   `itemRefs`) by the items on page p, in index order, and elements no item references go on page 1. Every other
 *   payload key is header data, repeated on every page. `page_lists` names the full size of each paged list. A
 *   one-page result carries the full payload; an output without `pagedLists` carries the full payload on every page.
 * - Every string (header, title, items, payload, refusal and fault messages, named items) goes through the single D10
 *   redactor before paging, so byte limits hold for the masked text (REQ-006 c6, ADR-006 §3 choke point).
 * - A `QaRefusal` is a normal result: `outcome: refused` (or `empty` for `NO_CRITERIA`), its code and named items
 *   (REQ-006 c5). A `QaFault` is `isError: true`. Any other thrown value becomes QaFault `INTERNAL` carrying the
 *   redacted message only, never a stack.
 * - After every result it logs `tool_call`; a non-running call over 10,000 ms also logs `budget_exceeded` (design §8).
 *
 * No Nest import: tool handlers (C03) call `run()` and return its value as is.
 */
import type { CallToolResult } from '@modelcontextprotocol/server';
import type { ProjectRoot } from '../application/project-root.ts';
import type { SessionStore } from '../application/session-store.ts';
import type { EventLogger, LogPayload } from '../common/logger.ts';
import { type NamedItem, QaFault, type QaFaultCode, QaRefusal, type QaRefusalCode } from '../domain/errors.ts';
import type { Redactor } from '../domain/redaction.ts';
import { PAGE_LIMIT_BYTES, paginateSummary, type SummaryItem, type SummaryPage } from '../domain/text-summary.ts';

export type { CallToolResult } from '@modelcontextprotocol/server';

/**
 * The MCP `CallToolResult` this presenter returns: one text item, and `structuredContent` always set. Assignable to
 * `CallToolResult`, so a handler returns it as is.
 */
export type PresentedResult = CallToolResult & {
	content: [{ type: 'text'; text: string }];
	structuredContent: Record<string, unknown>;
};
export type { SummaryItem } from '../domain/text-summary.ts';

/** Synchronous tool budget (design §8, §9): a call slower than this logs `budget_exceeded`. */
export const SYNC_BUDGET_MS = 10_000;

/** The tool name logged for {@link ResultPresenter.nextPage}. */
export const NEXT_PAGE_TOOL = 'qa_next_page';

/** `structuredContent.outcome` of a result. */
export type ResultOutcome = 'ok' | 'running' | 'refused' | 'empty' | 'fault';

/** Points a summary item at the element of a paged list it shows: `data[list][index]`. */
export interface ItemRef {
	readonly list: string;
	readonly index: number;
}

/** What a tool handler hands to the presenter on success. */
export interface ToolOutput {
	/** One line after the root line, repeated on every page, e.g. `Coverage: 12 rows, 3 gaps.` Keep it short. */
	readonly title?: string;
	/** Everything the view would show, one item each (REQ-006 c1): IDs, verdicts, counts, gaps. */
	readonly items: readonly SummaryItem[];
	/** The view payload, merged into `structuredContent` (design §6 response column). JSON-like values only. */
	readonly data?: Readonly<Record<string, unknown>>;
	/**
	 * Parallel to `items` (same length): the paged-list element each item shows, or `null` for header items (title-like
	 * lines, counts, notes). A ref must point to an existing array key of `data` and an index inside it.
	 */
	readonly itemRefs?: readonly (ItemRef | null)[];
	/** Keys of `data` holding arrays that are split across pages by `itemRefs` (ADR-006). */
	readonly pagedLists?: readonly string[];
	/** `running` for a started background job (logged as such, never over budget). Defaults to `ok`. */
	readonly status?: 'ok' | 'running';
	/** Sizes logged with `budget_exceeded` (design §8). */
	readonly budget?: { readonly cases?: number; readonly results?: number };
}

export interface ResultPresenterDeps {
	/** The resolved project root, or `undefined` when resolution failed (every tool then faults). */
	readonly project: ProjectRoot | undefined;
	/** Holds the pages of paged results (kind `page`). */
	readonly sessions: SessionStore;
	/** The one D10 redactor instance of the process. */
	readonly redactor: Redactor;
	/** Receives `tool_call` and `budget_exceeded`. */
	readonly logger: EventLogger;
	/** Milliseconds clock for `duration_ms`. Defaults to `Date.now`. */
	readonly now?: () => number;
	/** Page limit in UTF-8 bytes. Defaults to 8,192. */
	readonly limitBytes?: number;
}

/** The first text line of every result (ADR-007 decision 4). Same wording as the CLI header. */
export function projectRootLine(project: ProjectRoot | undefined): string {
	if (project === undefined) return 'Project root: not resolved.';
	return `Project root: ${project.root} (from ${project.source}).`;
}

/** One pre-rendered, redacted page as kept in the session store. */
interface StoredPage {
	readonly text: string;
	readonly structuredContent: Record<string, unknown>;
	readonly isError: boolean;
}

interface StoredResult {
	readonly tool: string;
	readonly outcome: ResultOutcome;
	readonly code?: QaRefusalCode | QaFaultCode;
	readonly pages: readonly StoredPage[];
}

interface Rendering {
	readonly outcome: ResultOutcome;
	readonly code?: QaRefusalCode | QaFaultCode;
	readonly title?: string;
	readonly items: readonly SummaryItem[];
	readonly data: Readonly<Record<string, unknown>>;
	readonly itemRefs?: readonly (ItemRef | null)[];
	readonly pagedLists?: readonly string[];
	readonly isError: boolean;
	readonly budget?: ToolOutput['budget'];
}

/**
 * For each page, the elements of every paged list it carries: those referenced by an item on that page, in index
 * order; unreferenced elements go on page 1 (ADR-006, TL decisions sess-qa-studio-207).
 */
function pageSlices(
	pages: readonly SummaryPage[],
	itemRefs: readonly (ItemRef | null)[] | undefined,
	pagedLists: readonly string[],
	data: Readonly<Record<string, unknown>>,
): Record<string, unknown[]>[] {
	const indexes = pages.map(() => new Map<string, Set<number>>(pagedLists.map((list) => [list, new Set<number>()])));
	const referenced = new Map<string, Set<number>>(pagedLists.map((list) => [list, new Set<number>()]));
	pages.forEach((page, p) => {
		for (const itemIndex of page.itemIndexes) {
			const ref = itemRefs?.[itemIndex];
			if (ref === null || ref === undefined) continue;
			indexes[p]?.get(ref.list)?.add(ref.index);
			referenced.get(ref.list)?.add(ref.index);
		}
	});
	return indexes.map((perList, p) => {
		const slice: Record<string, unknown[]> = {};
		for (const list of pagedLists) {
			const elements = data[list] as readonly unknown[];
			const onPage = perList.get(list) as Set<number>;
			const seen = referenced.get(list) as Set<number>;
			slice[list] = elements.filter((_, index) => onPage.has(index) || (p === 0 && !seen.has(index)));
		}
		return slice;
	});
}

const LABELS: Record<'refused' | 'empty' | 'fault', string> = { refused: 'Refused', empty: 'Empty', fault: 'Error' };

function namedToItem(item: NamedItem): SummaryItem {
	return item.detail === undefined
		? { name: `${item.kind} ${item.name}` }
		: { name: `${item.kind} ${item.name}`, detail: item.detail };
}

/**
 * Checks `itemRefs` and `pagedLists` against `items` and `data`. A violation is a programming error of the tool, so it
 * throws QaFault `INTERNAL` before anything is paged or stored (never a partial page).
 */
function validatePaging(output: ToolOutput, data: Readonly<Record<string, unknown>>): void {
	const fail = (message: string): never => {
		throw new QaFault('INTERNAL', `Invalid paged tool output: ${message}`);
	};
	for (const list of output.pagedLists ?? []) {
		if (!Object.hasOwn(data, list) || !Array.isArray(data[list])) fail(`paged list "${list}" is not an array in data`);
	}
	const refs = output.itemRefs;
	if (refs === undefined) return;
	if (refs.length !== output.items.length) {
		fail(`itemRefs has ${refs.length} entries for ${output.items.length} items`);
	}
	for (const [i, ref] of refs.entries()) {
		if (ref === null) continue;
		const list = Object.hasOwn(data, ref.list) ? data[ref.list] : undefined;
		if (!Array.isArray(list)) fail(`item ${i} refers to unknown list "${ref.list}"`);
		const length = (list as unknown[]).length;
		if (!Number.isInteger(ref.index) || ref.index < 0 || ref.index >= length) {
			fail(`item ${i} refers to ${ref.list}[${ref.index}], outside 0..${length - 1}`);
		}
	}
}

function toFault(error: unknown): QaFault {
	if (error instanceof QaFault) return error;
	const message = error instanceof Error ? error.message : String(error);
	return new QaFault('INTERNAL', `Internal error: ${message}`, [], { cause: error });
}

export class ResultPresenter {
	private readonly deps: ResultPresenterDeps;
	private readonly now: () => number;
	private readonly limitBytes: number;

	constructor(deps: ResultPresenterDeps) {
		this.deps = deps;
		this.now = deps.now ?? Date.now;
		this.limitBytes = deps.limitBytes ?? PAGE_LIMIT_BYTES;
	}

	/**
	 * Runs one tool handler and presents its outcome: the returned {@link ToolOutput}, or the thrown refusal or fault.
	 * Never throws. Measures `duration_ms` for the `tool_call` log.
	 */
	async run(tool: string, handler: () => ToolOutput | Promise<ToolOutput>): Promise<PresentedResult> {
		const startedAt = this.now();
		try {
			return this.present(tool, await handler(), startedAt);
		} catch (error) {
			return this.presentError(tool, error, startedAt);
		}
	}

	/** Builds the result of a successful call. `startedAt` (from the same clock) defaults to now. */
	present(tool: string, output: ToolOutput, startedAt: number = this.now()): PresentedResult {
		try {
			const data = output.data ?? {};
			validatePaging(output, data);
			return this.build(
				tool,
				{
					outcome: output.status ?? 'ok',
					title: output.title,
					items: output.items,
					data,
					itemRefs: output.itemRefs,
					pagedLists: output.pagedLists,
					isError: false,
					budget: output.budget,
				},
				startedAt,
			);
		} catch (error) {
			return this.presentError(tool, error, startedAt);
		}
	}

	/** Builds the result of a failed call: refusal → normal result; fault or anything else → `isError: true`. */
	presentError(tool: string, error: unknown, startedAt: number = this.now()): PresentedResult {
		if (error instanceof QaRefusal) {
			const result = error.toResult();
			return this.build(
				tool,
				this.errorRendering(result.outcome, result.code, result.message, result.named, false),
				startedAt,
			);
		}
		const fault = toFault(error).toResult();
		return this.build(tool, this.errorRendering('fault', fault.code, fault.message, fault.named, true), startedAt);
	}

	/** Page `page` (1-based) of a paged result, for `qa_next_page`. Expired, unknown or out-of-range: `RESULT_EXPIRED`. */
	nextPage(resultId: string, page: number): PresentedResult {
		const startedAt = this.now();
		try {
			const stored = this.deps.sessions.get<StoredResult>('page', resultId);
			const found = Number.isInteger(page) ? stored.pages[page - 1] : undefined;
			if (found === undefined) {
				throw new QaFault(
					'RESULT_EXPIRED',
					`The result ${resultId} has ${stored.pages.length} pages; page ${page} does not exist.`,
					[{ kind: 'result', name: resultId, detail: `page ${page}` }],
				);
			}
			const result: PresentedResult = {
				content: [{ type: 'text', text: found.text }],
				structuredContent: found.structuredContent,
			};
			if (found.isError) result.isError = true;
			this.logToolCall(NEXT_PAGE_TOOL, stored.outcome, stored.code, startedAt, {
				pages: stored.pages.length,
			});
			return result;
		} catch (error) {
			return this.presentError(NEXT_PAGE_TOOL, error, startedAt);
		}
	}

	private errorRendering(
		outcome: 'refused' | 'empty' | 'fault',
		code: QaRefusalCode | QaFaultCode,
		message: string,
		named: readonly NamedItem[],
		isError: boolean,
	): Rendering {
		// Evidence-style redaction also caps the message at 1,000 characters, so the header always fits a page.
		const safeMessage = this.deps.redactor.redactEvidence(message);
		const safeNamed = this.deps.redactor.redactValue(named.map((item) => ({ ...item })));
		return {
			outcome,
			code,
			title: `${LABELS[outcome]} (${code}): ${safeMessage}`,
			items: safeNamed.map(namedToItem),
			data: { code, message: safeMessage, named: safeNamed },
			isError,
		};
	}

	private build(tool: string, rendering: Rendering, startedAt: number): PresentedResult {
		const { redactor, sessions } = this.deps;
		const header = [projectRootLine(this.deps.project), rendering.title]
			.filter((line): line is string => line !== undefined && line !== '')
			.map((line) => redactor.redact(line))
			.join('\n');
		const items = redactor.redactValue(rendering.items.map((item) => ({ ...item })));
		const data = redactor.redactValue({ ...rendering.data });
		const project = this.deps.project === undefined ? null : redactor.redactValue({ ...this.deps.project });

		let paged = paginateSummary(items, { header, limitBytes: this.limitBytes });
		let resultId: string | null = null;
		if (paged.pageCount > 1) {
			resultId = sessions.put<StoredResult | null>('page', null);
			paged = paginateSummary(items, { header, resultId, limitBytes: this.limitBytes });
		}
		const pagedLists = [...new Set(rendering.pagedLists ?? [])];
		const pageLists: Record<string, { total: number }> = {};
		for (const list of pagedLists) pageLists[list] = { total: (data[list] as unknown[]).length };
		const slices = paged.pageCount > 1 ? pageSlices(paged.pages, rendering.itemRefs, pagedLists, data) : undefined;
		const pages: StoredPage[] = paged.pages.map((p, i) => ({
			text: p.text,
			structuredContent: {
				...data,
				...slices?.[i],
				page_lists: pageLists,
				project,
				result_id: resultId,
				page: p.page,
				pages: paged.pageCount,
				outcome: rendering.outcome,
			},
			isError: rendering.isError,
		}));
		if (resultId !== null) {
			sessions.update<StoredResult>('page', resultId, {
				tool,
				outcome: rendering.outcome,
				code: rendering.code,
				pages,
			});
		}

		const first = pages[0] as StoredPage;
		const result: PresentedResult = {
			content: [{ type: 'text', text: first.text }],
			structuredContent: first.structuredContent,
		};
		if (rendering.isError) result.isError = true;

		const durationMs = this.logToolCall(tool, rendering.outcome, rendering.code, startedAt, {
			items: items.length,
			pages: paged.pageCount,
		});
		if (rendering.outcome !== 'running' && durationMs > SYNC_BUDGET_MS) {
			const payload: Record<string, unknown> = { tool, duration_ms: durationMs };
			if (rendering.budget?.cases !== undefined) payload.cases = rendering.budget.cases;
			if (rendering.budget?.results !== undefined) payload.results = rendering.budget.results;
			this.deps.logger.event('budget_exceeded', payload, 'warn');
		}
		return result;
	}

	/** Logs `tool_call` (design §8) and returns the measured duration. */
	private logToolCall(
		tool: string,
		outcome: ResultOutcome,
		code: QaRefusalCode | QaFaultCode | undefined,
		startedAt: number,
		counts: { readonly items?: number; readonly pages: number },
	): number {
		const durationMs = Math.max(0, this.now() - startedAt);
		const payload: Record<string, unknown> = {
			tool,
			// Design §8 logs ok, refused, fault, running: an `empty` outcome is a refusal (NO_CRITERIA).
			outcome: outcome === 'empty' ? 'refused' : outcome,
		};
		if (code !== undefined) payload.code = code;
		payload.duration_ms = durationMs;
		if (counts.items !== undefined) payload.items = counts.items;
		payload.pages = counts.pages;
		payload.project_source = this.deps.project?.source ?? 'unresolved';
		this.deps.logger.event('tool_call', payload as LogPayload);
		return durationMs;
	}
}
