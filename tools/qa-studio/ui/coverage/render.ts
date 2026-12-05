/**
 * Pure render functions of the Coverage view (TASK-075, C09; REQ-005 c2, c4). No DOM, no `node:` imports: runs under
 * node:test.
 *
 * Input: the `structuredContent` of `qa_coverage` (src/mcp/coverage.tools.ts, design §6): `requirement_ref` (null when
 * unfiltered), `rows`[{requirementRef, caseId, caseTitle, flaky?, tests[{path, title, titlePath, line,
 * lastResult{status, timeMs?}}]}], `gaps`[{requirementRef, caseId, caseTitle}], `orphans`[{path, title, titlePath, line,
 * caseIds}], `counts`{approved, automatedWithLink, gaps, orphans, invalidFiles}, `invalid_cases`[{file, errors[]}],
 * `results_note` (null when results locations are configured), plus the paging envelope (`project`, `result_id`,
 * `page`, `pages`, `page_lists`). Inner objects keep the domain field names (camelCase).
 *
 * The view shows requirement reference → case → each test → its last result per row, highlights a row without a
 * linked test as a gap and lists the gaps, the orphan tests and the invalid case files, under a counts header. A test
 * without a result (status `none`, or no usable status) shows its last result as none (REQ-005 c2).
 *
 * Paging (ADR-006): `rows`, `gaps`, `orphans` and `invalid_cases` hold only the current page's slice; `counts` is
 * header data repeated on every page and `page_lists.<list>.total` gives the full sizes (shared `listInfo`). The view
 * renders the slice and "N of TOTAL"; it never fills the counts from a slice. Malformed elements are dropped.
 */
import {
	type DataModel,
	html,
	type ListInfo,
	listInfo,
	type PayloadGuard,
	pageInfoOf,
	pageListsOf,
	type SafeHtml,
} from '../shared/render.ts';

export const COVERAGE_TOOL = 'qa_coverage';

/** The paged lists of `qa_coverage` (ADR-006), in display order. */
export const COVERAGE_LISTS = ['rows', 'gaps', 'orphans', 'invalid_cases'] as const;
export type CoverageList = (typeof COVERAGE_LISTS)[number];

/** Loose payload accepted by the guard; {@link coverageViewOf} narrows it. */
export interface CoveragePayload {
	readonly rows?: readonly unknown[];
	readonly [key: string]: unknown;
}

export interface CoverageTestView {
	readonly path: string;
	readonly title: string;
	readonly titlePath: readonly string[];
	readonly line: number | null;
	/** `none` when the test has no result (REQ-005 c2); otherwise the status as given. */
	readonly status: string;
	readonly timeMs: number | null;
}

export interface FlakyView {
	readonly markedAt: string;
	readonly failureGroup: string;
	readonly note: string;
}

export interface CoverageRowView {
	readonly requirementRef: string;
	readonly caseId: string;
	readonly caseTitle: string;
	readonly flaky: FlakyView | null;
	readonly tests: readonly CoverageTestView[];
}

export interface CoverageGapView {
	readonly requirementRef: string;
	readonly caseId: string;
	readonly caseTitle: string;
}

export interface OrphanView {
	readonly path: string;
	readonly title: string;
	readonly titlePath: readonly string[];
	readonly line: number | null;
	readonly caseIds: readonly string[];
}

export interface InvalidCaseView {
	readonly file: string;
	/** The issue messages (they name the file and the field, never a value). */
	readonly errors: readonly string[];
}

export const COUNT_KEYS = ['approved', 'automatedWithLink', 'gaps', 'orphans', 'invalidFiles'] as const;
export type CountKey = (typeof COUNT_KEYS)[number];
export type CoverageCountsView = Readonly<Record<CountKey, number>>;

export interface CoverageView {
	readonly requirementRef: string | null;
	readonly rows: readonly CoverageRowView[];
	readonly gaps: readonly CoverageGapView[];
	readonly orphans: readonly OrphanView[];
	readonly invalidCases: readonly InvalidCaseView[];
	/** The whole result's counts; null when the payload has none (never computed from a slice). */
	readonly counts: CoverageCountsView | null;
	readonly resultsNote: string | null;
	readonly lists: Readonly<Record<CoverageList, ListInfo>>;
}

// ---------------------------------------------------------------------------------------------------------------
// Narrowing
// ---------------------------------------------------------------------------------------------------------------

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

const records = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.filter(isRecord) : []);

const str = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);

const strings = (value: unknown): string[] =>
	Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string' && v !== '') : [];

const lineOf = (value: unknown): number | null =>
	typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null;

const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0;

/** True when `structuredContent` carries coverage rows (an array, possibly empty). */
export const isCoveragePayload: PayloadGuard<CoveragePayload> = (
	value,
): value is Record<string, unknown> & CoveragePayload => Array.isArray(value['rows']);

/** The last result as shown: its status, or `none` when the test has no result or no usable status (REQ-005 c2). */
export const lastResultLabel = (lastResult: unknown): string =>
	(isRecord(lastResult) ? str(lastResult['status']) : null) ?? 'none';

const testOf = (raw: Record<string, unknown>): CoverageTestView | null => {
	const path = str(raw['path']);
	const title = str(raw['title']);
	if (path === null || title === null) return null;
	const lastResult = raw['lastResult'];
	const status = lastResultLabel(lastResult);
	const time = isRecord(lastResult) ? lastResult['timeMs'] : undefined;
	return {
		path,
		title,
		titlePath: strings(raw['titlePath']),
		line: lineOf(raw['line']),
		status,
		timeMs: status !== 'none' && typeof time === 'number' && Number.isFinite(time) ? time : null,
	};
};

const flakyOf = (raw: unknown): FlakyView | null => {
	if (!isRecord(raw)) return null;
	return {
		markedAt: str(raw['marked_at']) ?? '',
		failureGroup: str(raw['failure_group']) ?? '',
		note: str(raw['note']) ?? '',
	};
};

const rowOf = (raw: Record<string, unknown>): CoverageRowView | null => {
	const requirementRef = str(raw['requirementRef']);
	const caseId = str(raw['caseId']);
	if (requirementRef === null || caseId === null) return null;
	return {
		requirementRef,
		caseId,
		caseTitle: typeof raw['caseTitle'] === 'string' ? raw['caseTitle'] : '',
		flaky: flakyOf(raw['flaky']),
		tests: records(raw['tests'])
			.map(testOf)
			.filter((t): t is CoverageTestView => t !== null),
	};
};

const gapOf = (raw: Record<string, unknown>): CoverageGapView | null => {
	const requirementRef = str(raw['requirementRef']);
	const caseId = str(raw['caseId']);
	if (requirementRef === null || caseId === null) return null;
	return { requirementRef, caseId, caseTitle: typeof raw['caseTitle'] === 'string' ? raw['caseTitle'] : '' };
};

const orphanOf = (raw: Record<string, unknown>): OrphanView | null => {
	const path = str(raw['path']);
	const title = str(raw['title']);
	if (path === null || title === null) return null;
	return {
		path,
		title,
		titlePath: strings(raw['titlePath']),
		line: lineOf(raw['line']),
		caseIds: strings(raw['caseIds']),
	};
};

const issueText = (issue: unknown): string | null => {
	if (typeof issue === 'string') return str(issue);
	if (!isRecord(issue)) return null;
	const message = str(issue['message']);
	if (message !== null) return message;
	const field = str(issue['field']);
	return field === null ? null : `field \`${field}\` ${str(issue['problem']) ?? 'invalid'}`;
};

const invalidOf = (raw: Record<string, unknown>): InvalidCaseView | null => {
	const file = str(raw['file']);
	if (file === null) return null;
	const errors = Array.isArray(raw['errors']) ? raw['errors'] : [];
	return { file, errors: errors.map(issueText).filter((e): e is string => e !== null) };
};

const countsOf = (raw: unknown): CoverageCountsView | null => {
	if (!isRecord(raw) || !COUNT_KEYS.every((key) => isCount(raw[key]))) return null;
	return Object.fromEntries(COUNT_KEYS.map((key) => [key, raw[key]])) as CoverageCountsView;
};

const keep = <T>(list: unknown, map: (raw: Record<string, unknown>) => T | null): T[] =>
	records(list)
		.map(map)
		.filter((item): item is T => item !== null);

/**
 * Normalises the payload. List totals come from the data model's `page_lists` (`listInfo`); without a model, from the
 * payload's own envelope; an unpaged list without a total counts its elements.
 */
export const coverageViewOf = (data: CoveragePayload, model?: DataModel<CoveragePayload>): CoverageView => {
	const content = data as Record<string, unknown>;
	const source: DataModel<CoveragePayload> = model ?? {
		kind: 'data',
		project: null,
		paging: pageInfoOf(content),
		lists: pageListsOf(content),
		data,
		summary: '',
	};
	return {
		requirementRef: str(content['requirement_ref']),
		rows: keep(content['rows'], rowOf),
		gaps: keep(content['gaps'], gapOf),
		orphans: keep(content['orphans'], orphanOf),
		invalidCases: keep(content['invalid_cases'], invalidOf),
		counts: countsOf(content['counts']),
		resultsNote: str(content['results_note']),
		lists: Object.fromEntries(COVERAGE_LISTS.map((list) => [list, listInfo(source, list)])) as Record<
			CoverageList,
			ListInfo
		>,
	};
};

// ---------------------------------------------------------------------------------------------------------------
// Markup
// ---------------------------------------------------------------------------------------------------------------

const COUNT_LABELS: Record<CountKey, string> = {
	approved: 'Approved cases',
	automatedWithLink: 'Automated with link',
	gaps: 'Gaps',
	orphans: 'Orphan tests',
	invalidFiles: 'Invalid files',
};

const LIST_LABELS: Record<CoverageList, string> = {
	rows: 'Rows',
	gaps: 'Gaps',
	orphans: 'Orphans',
	invalid_cases: 'Invalid files',
};

const location = (path: string, line: number | null): string => (line === null ? path : `${path}:${line}`);

const testName = (title: string, titlePath: readonly string[]): string =>
	titlePath.length ? titlePath.join(' › ') : title;

const isoTime = (timeMs: number): string | null => {
	const date = new Date(timeMs);
	return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

export const renderCounts = (counts: CoverageCountsView | null): SafeHtml | null =>
	counts === null
		? null
		: html`<dl class="counts" data-testid="coverage-counts">${COUNT_KEYS.map(
				(key) =>
					html`<div class="count" data-testid="coverage-count" data-count="${key}"><dt>${COUNT_LABELS[key]}</dt><dd>${counts[key]}</dd></div>`,
			)}</dl>`;

/** "Rows shown: N of TOTAL · …": N is the current page's slice, TOTAL from `page_lists` (unknown: omitted). */
export const renderListTotals = (view: CoverageView): SafeHtml =>
	html`<p class="list-totals" data-testid="coverage-list-totals">${COVERAGE_LISTS.map((list) => {
		const { shown, total } = view.lists[list];
		return `${LIST_LABELS[list]} shown: ${total === null ? shown : `${shown} of ${total}`}`;
	}).join(' · ')}</p>`;

const renderLastResult = (test: CoverageTestView): SafeHtml => {
	const time = test.timeMs === null ? null : isoTime(test.timeMs);
	return html`<span class="result result-${test.status}" data-testid="coverage-last-result" data-status="${test.status}">${test.status}</span>${time === null ? null : html` <span class="result-time" data-testid="coverage-result-time">${time}</span>`}`;
};

const renderTest = (test: CoverageTestView): SafeHtml =>
	html`<li class="test" data-testid="coverage-test"><code data-testid="coverage-test-path">${location(test.path, test.line)}</code> <span data-testid="coverage-test-title">${testName(test.title, test.titlePath)}</span> ${renderLastResult(test)}</li>`;

const renderFlaky = (flaky: FlakyView | null): SafeHtml | null => {
	if (flaky === null) return null;
	const detail = [
		flaky.markedAt ? `marked ${flaky.markedAt}` : '',
		flaky.failureGroup ? `group ${flaky.failureGroup}` : '',
		flaky.note,
	]
		.filter((part) => part !== '')
		.join(' · ');
	return html` <span class="badge flaky" data-testid="coverage-flaky" title="${detail}">flaky</span>`;
};

const renderRow = (row: CoverageRowView): SafeHtml => {
	const gap = row.tests.length === 0;
	const body = gap
		? html`<p class="gap-label" data-testid="coverage-gap-label">Gap: no automated test carries this case link.</p>`
		: html`<ul class="tests" data-testid="coverage-tests">${row.tests.map(renderTest)}</ul>`;
	return html`<li class="${gap ? 'row is-gap' : 'row'}" data-testid="coverage-row" data-case-id="${row.caseId}" data-gap="${gap ? 'true' : 'false'}"><div class="row-head"><span class="ref" data-testid="coverage-row-ref">${row.requirementRef}</span> → <code data-testid="coverage-case-id">${row.caseId}</code> <span data-testid="coverage-case-title">${row.caseTitle}</span>${renderFlaky(row.flaky)}</div>${body}</li>`;
};

const renderGap = (gap: CoverageGapView): SafeHtml =>
	html`<li data-testid="coverage-gap" data-case-id="${gap.caseId}"><span class="ref">${gap.requirementRef}</span> → <code>${gap.caseId}</code> ${gap.caseTitle}</li>`;

const renderOrphan = (orphan: OrphanView): SafeHtml => {
	const ids = orphan.caseIds.length
		? html`<span class="ref">names</span> <span data-testid="coverage-orphan-case-ids">${orphan.caseIds.join(', ')}</span>`
		: html`<span class="ref">no case link</span>`;
	return html`<li data-testid="coverage-orphan"><code>${location(orphan.path, orphan.line)}</code> ${testName(orphan.title, orphan.titlePath)} ${ids}</li>`;
};

const renderInvalid = (invalid: InvalidCaseView): SafeHtml => {
	const errors = invalid.errors.length
		? html`<ul>${invalid.errors.map((e) => html`<li data-testid="coverage-invalid-error">${e}</li>`)}</ul>`
		: null;
	return html`<li data-testid="coverage-invalid-case"><code data-testid="coverage-invalid-file">${invalid.file}</code>${errors}</li>`;
};

/** The view's markup for a data result; the shared `renderView` appends the pager. */
export const renderCoverage = (data: CoveragePayload, model?: DataModel<CoveragePayload>): SafeHtml => {
	const view = coverageViewOf(data, model);
	const meta = [
		model?.project ? `Project: ${model.project}` : null,
		view.requirementRef ? `Requirement: ${view.requirementRef}` : null,
	]
		.filter((part): part is string => part !== null)
		.join(' · ');
	const note = view.resultsNote
		? html`<p class="note" role="note" data-testid="coverage-results-note">${view.resultsNote}</p>`
		: null;
	const rows = view.rows.length
		? html`<ul class="rows" data-testid="coverage-rows">${view.rows.map(renderRow)}</ul>`
		: html`<p class="empty" data-testid="coverage-rows-empty">No coverage rows in this result.</p>`;
	const gaps = view.gaps.length
		? html`<h2>Gaps</h2><ul class="list" data-testid="coverage-gaps">${view.gaps.map(renderGap)}</ul>`
		: null;
	const orphans = view.orphans.length
		? html`<h2>Orphan tests</h2><ul class="list" data-testid="coverage-orphans">${view.orphans.map(renderOrphan)}</ul>`
		: null;
	const invalid = view.invalidCases.length
		? html`<h2>Invalid case files</h2><ul class="list" data-testid="coverage-invalid-cases">${view.invalidCases.map(renderInvalid)}</ul>`
		: null;
	return html`<section class="coverage" data-testid="coverage-view"><header class="view-header"><h1>Requirement coverage</h1>${meta ? html`<p class="ref" data-testid="coverage-meta">${meta}</p>` : null}${renderCounts(view.counts)}${renderListTotals(view)}${note}</header><h2>Rows</h2>${rows}${gaps}${orphans}${invalid}</section>`;
};
