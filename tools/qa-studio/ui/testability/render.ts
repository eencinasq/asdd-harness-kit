/**
 * Pure render functions of the Testability view (C09; REQ-001 c3). No DOM, no `node:` imports: runs under node:test.
 *
 * Input: the `structuredContent` of `qa_review_testability` (src/mcp/testability.tools.ts), which the C06 presenter
 * builds as `{...data, project, result_id, page, pages, outcome}`:
 * - first call: `{ stage: 'criteria', criteria: [{key, text}], scale, rewrite_required_for }`;
 * - second call: `{ stage: 'review', review_id, review: [{key, text, verdict, reason?, reason_category?, rewrite?,
 *   suggestion?, rewrite_for: 'PO'}], counts: {verifiable, partially_verifiable, not_verifiable} }`.
 * The phase comes from `stage` when present, otherwise from whichever of `review`, `items` (the A02 service's own
 * field name) or `criteria` is an array; never from `outcome`, which the presenter reserves.
 * Paged results (ADR-006): `criteria`/`review` hold only the current page's slice; `counts` is header data repeated on
 * every page and `page_lists.<list>.total` gives the full size (read through the shared `listInfo`). The view renders
 * the slice, the counts and "N shown of TOTAL"; it never takes a total from the slice length of a paged result.
 * Malformed rows are skipped; unknown verdicts are shown as given.
 * Refusals (`NO_CRITERIA`, `REVIEW_INCOMPLETE`, `REWRITE_MISSING`) are rendered by the shared refusal fragment.
 */
import { type DataModel, html, listInfo, type PayloadGuard, type SafeHtml } from '../shared/render.ts';

export const VERDICTS = ['verifiable', 'partially_verifiable', 'not_verifiable'] as const;
export type Verdict = (typeof VERDICTS)[number];
export type VerdictCounts = Record<Verdict, number>;

/** The loose payload shape the guard accepts; normalised by {@link testabilityViewOf}. */
export interface TestabilityPayload {
	readonly stage?: unknown;
	readonly review?: readonly unknown[];
	readonly items?: readonly unknown[];
	readonly criteria?: readonly unknown[];
	readonly counts?: unknown;
	readonly review_id?: unknown;
}

export interface TestabilityRow {
	readonly key: string;
	readonly text: string;
	/** Null while the criterion awaits a verdict (criteria call). */
	readonly verdict: string | null;
	readonly reason: string | null;
	readonly reasonCategory: string | null;
	readonly rewrite: string | null;
	readonly suggestion: string | null;
}

export interface TestabilityView {
	readonly phase: 'review' | 'criteria';
	/** The `structuredContent` key holding the rows (`review`, `items` or `criteria`), for `page_lists` lookups. */
	readonly list: string | null;
	readonly reviewId: string | null;
	/** The current page's rows only. */
	readonly rows: readonly TestabilityRow[];
	readonly counts: VerdictCounts;
	/** Full number of criteria: `page_lists` total when known, the row count of an unpaged result, else null. */
	readonly total: number | null;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

const str = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);

type Phase = TestabilityView['phase'];

/** The phase and its rows: `stage` when present, else the first array among `review`, `items`, `criteria`. */
interface Source {
	readonly phase: Phase;
	readonly list: string;
	readonly rows: readonly unknown[];
}

const sourceOf = (data: Record<string, unknown>): Source | null => {
	const reviewList = Array.isArray(data['review']) ? 'review' : Array.isArray(data['items']) ? 'items' : null;
	const review: Source | null = reviewList
		? { phase: 'review', list: reviewList, rows: data[reviewList] as readonly unknown[] }
		: null;
	const criteria: Source | null = Array.isArray(data['criteria'])
		? { phase: 'criteria', list: 'criteria', rows: data['criteria'] }
		: null;
	if (data['stage'] === 'review') return review;
	if (data['stage'] === 'criteria') return criteria;
	return review ?? criteria;
};

/** True when `structuredContent` carries review rows or extracted criteria (arrays, possibly empty). */
export const isTestabilityPayload: PayloadGuard<TestabilityPayload> = (
	value,
): value is Record<string, unknown> & TestabilityPayload => sourceOf(value) !== null;

const rowOf = (raw: unknown, withVerdict: boolean): TestabilityRow | null => {
	if (!isRecord(raw)) return null;
	const key = str(raw['key']);
	if (key === null || typeof raw['text'] !== 'string') return null;
	return {
		key,
		text: raw['text'],
		verdict: withVerdict ? str(raw['verdict']) : null,
		reason: str(raw['reason']),
		reasonCategory: str(raw['reason_category']),
		rewrite: str(raw['rewrite']),
		suggestion: str(raw['suggestion']),
	};
};

const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0;

const countsOf = (raw: unknown, rows: readonly TestabilityRow[]): VerdictCounts => {
	if (isRecord(raw) && VERDICTS.every((v) => isCount(raw[v]))) {
		return {
			verifiable: raw['verifiable'],
			partially_verifiable: raw['partially_verifiable'],
			not_verifiable: raw['not_verifiable'],
		} as VerdictCounts;
	}
	const counts: VerdictCounts = { verifiable: 0, partially_verifiable: 0, not_verifiable: 0 };
	for (const row of rows) {
		if (row.verdict !== null && (VERDICTS as readonly string[]).includes(row.verdict)) counts[row.verdict as Verdict]++;
	}
	return counts;
};

/**
 * Normalises the payload: the review rows, or the criteria awaiting verdicts. With the data model, the total comes
 * from `page_lists` (`listInfo`); without it, or when unknown, an unpaged payload's total is its row count.
 */
export const testabilityViewOf = (data: TestabilityPayload, model?: DataModel<TestabilityPayload>): TestabilityView => {
	const source = sourceOf(data as Record<string, unknown>);
	const phase = source?.phase ?? 'criteria';
	const isReview = phase === 'review';
	const rows = (source?.rows ?? [])
		.map((raw) => rowOf(raw, isReview))
		.filter((row): row is TestabilityRow => row !== null);
	const unpaged = !model?.paging || model.paging.pages <= 1;
	const paged = model && source?.list && model.lists[source.list] ? listInfo(model, source.list).total : null;
	return {
		phase,
		list: source?.list ?? null,
		reviewId: str(data.review_id),
		rows,
		counts: countsOf(data.counts, rows),
		total: paged ?? (unpaged ? rows.length : null),
	};
};

const LABELS: Record<string, string> = {
	verifiable: 'Verifiable',
	partially_verifiable: 'Partially verifiable',
	not_verifiable: 'Not verifiable',
};

const labelOf = (verdict: string): string => LABELS[verdict] ?? verdict.replaceAll('_', ' ');

const renderVerdict = (verdict: string | null): SafeHtml =>
	verdict === null
		? html`<span class="verdict verdict-pending" data-testid="testability-verdict" data-verdict="pending">Awaiting verdict</span>`
		: html`<span class="verdict verdict-${verdict}" data-testid="testability-verdict" data-verdict="${verdict}">${labelOf(verdict)}</span>`;

const renderRow = (row: TestabilityRow): SafeHtml => {
	const category = row.reasonCategory
		? html` <span class="reason-category" data-testid="testability-reason-category">(${row.reasonCategory.replaceAll('_', ' ')})</span>`
		: null;
	const reason = row.reason
		? html`<p class="reason" data-testid="testability-reason"><span class="field-label">Reason:</span> ${row.reason}${category}</p>`
		: null;
	const rewrite = row.rewrite
		? html`<div class="rewrite" data-testid="testability-rewrite" data-addressee="PO"><p class="field-label">Rewrite for the PO</p><p class="rewrite-text" data-testid="testability-rewrite-text">${row.rewrite}</p></div>`
		: null;
	const suggestion = row.suggestion
		? html`<p class="suggestion" data-testid="testability-suggestion"><span class="field-label">Suggestion:</span> ${row.suggestion}</p>`
		: null;
	return html`<li class="criterion" data-testid="testability-criterion" data-key="${row.key}"><div class="criterion-head"><code class="criterion-key" data-testid="testability-criterion-key">${row.key}</code>${renderVerdict(row.verdict)}</div><p class="criterion-text" data-testid="testability-criterion-text">${row.text}</p>${reason}${rewrite}${suggestion}</li>`;
};

/** "N shown of TOTAL criteria": N is the current page's rows, TOTAL from `page_lists` (unknown: omitted). */
export const renderShown = (view: TestabilityView): SafeHtml =>
	view.total === null
		? html`<p class="shown" data-testid="testability-shown"><strong>${view.rows.length}</strong> criteria shown on this page</p>`
		: html`<p class="shown" data-testid="testability-shown">Criteria shown: <strong>${view.rows.length}</strong> of <strong>${view.total}</strong></p>`;

export const renderCounts = (view: TestabilityView): SafeHtml => {
	if (view.phase === 'criteria') {
		return html`<p class="counts" data-testid="testability-counts"><span data-testid="testability-count" data-verdict="pending"><strong>${view.total ?? view.rows.length}</strong> criteria awaiting a verdict</span></p>`;
	}
	return html`<p class="counts" data-testid="testability-counts">${VERDICTS.map(
		(verdict) =>
			html`<span class="count count-${verdict}" data-testid="testability-count" data-verdict="${verdict}">${labelOf(verdict)}: <strong>${view.counts[verdict]}</strong></span>`,
	)}</p>`;
};

/** The view's markup for a data result; the shared `renderView` appends the pager. */
export const renderTestability = (data: TestabilityPayload, model?: DataModel<TestabilityPayload>): SafeHtml => {
	const view = testabilityViewOf(data, model);
	const meta = [model?.project ? `Project: ${model.project}` : null, view.reviewId ? `Review ${view.reviewId}` : null]
		.filter((part): part is string => part !== null)
		.join(' · ');
	const list = view.rows.length
		? html`<ol class="criteria" data-testid="testability-criteria">${view.rows.map(renderRow)}</ol>`
		: html`<p class="empty" data-testid="testability-empty">No criteria in this result.</p>`;
	return html`<section class="testability" data-testid="testability-view" data-phase="${view.phase}"><header class="view-header"><h1>Testability review</h1>${meta ? html`<p class="meta" data-testid="testability-meta">${meta}</p>` : null}${renderCounts(view)}${renderShown(view)}</header>${list}</section>`;
};
