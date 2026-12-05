/**
 * Pure render of the Triage view (TASK-100, C09; REQ-004 c3, c4, c5, c7, c9, c12, c13, c14). No DOM, no `node:`
 * imports.
 *
 * Input: the `qa_triage` structuredContent (design §6): `status` (`running` or `done`), `run_id?`, `triage_id`,
 * `groups`[{group_id, label, kind?, signature, host?, results[{test, case_link?, evidence}]}], `unparsed`[], plus the
 * paging envelope (`project`, `result_id`, `page`, `pages`, `page_lists`). The tools (TASK-098, TASK-097) come later,
 * so every guard is tolerant: a malformed element is dropped, a field may come as a string or an object, snake_case
 * or camelCase. The evidence is masked by the server (D10, ADR-006); the view only shows it, escaped.
 *
 * Paging (ADR-006): `groups` and `unparsed` hold only the current page's slice; totals come from `page_lists`
 * (shared `listInfo`). A group's `results` are shown as they arrive; a `result_count` larger than the slice is shown
 * as "n of m results".
 *
 * Actions: per group, fix-test, report-bug and mark-flaky call `qa_triage_action`; a reviewable change (mark-flaky
 * `change_id` with file diffs) gets Accept and Reject buttons calling `qa_resolve_change`. The view keeps the action
 * outcomes in `TriageUi` (built by main.ts) and renders them under their group.
 */
import {
	type DataModel,
	html,
	type ListInfo,
	listInfo,
	pageInfoOf,
	pageListsOf,
	type SafeHtml,
	type ViewModel,
} from '../shared/render.ts';

export const TRIAGE_TOOL = 'qa_triage';
export const TRIAGE_ACTION_TOOL = 'qa_triage_action';
export const RESOLVE_CHANGE_TOOL = 'qa_resolve_change';

export const TRIAGE_ACTIONS = ['fix_test', 'report_bug', 'mark_flaky'] as const;
export type TriageAction = (typeof TRIAGE_ACTIONS)[number];
export type ChangeDecision = 'accept' | 'reject';

/** The paged lists of `qa_triage` (ADR-006). */
export const TRIAGE_LISTS = ['groups', 'unparsed'] as const;
export type TriageList = (typeof TRIAGE_LISTS)[number];

/** Loose payload accepted by the guard; `normalizeTriage` narrows it. */
export interface TriagePayload {
	readonly [key: string]: unknown;
}

export interface ToolRequest {
	readonly name: string;
	readonly arguments: Record<string, unknown>;
}

export interface ViewEvidence {
	readonly message: string;
	/** Playwright `trace_frame` (or the first stack frame), else the Bruno `failing_check`; empty when absent. */
	readonly frame: string;
	/** `check` when `frame` is a Bruno failing check, else `frame`. */
	readonly frameKind: 'frame' | 'check';
}

export interface ViewResult {
	readonly path: string;
	readonly title: string;
	readonly line: number;
	readonly caseLink: string;
	readonly evidence: ViewEvidence;
}

export interface ViewGroup {
	readonly groupId: string;
	readonly label: string;
	/** `signature` (equal signatures, c17) or `host` (connection failures on one host, c18); empty when unknown. */
	readonly kind: string;
	readonly signature: string;
	readonly host: string;
	readonly results: readonly ViewResult[];
	/** Full number of results in the group when the payload states it; else null. */
	readonly resultTotal: number | null;
}

export interface ViewUnparsed {
	readonly path: string;
	readonly reason: string;
}

export interface TriageViewData {
	readonly status: string;
	readonly runId: string;
	readonly triageId: string;
	readonly groups: readonly ViewGroup[];
	readonly unparsed: readonly ViewUnparsed[];
	readonly lists: Readonly<Record<TriageList, ListInfo>>;
}

export interface ChangeFileView {
	readonly path: string;
	readonly action: string;
	readonly diff: string;
}

export interface ChangeView {
	readonly changeId: string;
	readonly files: readonly ChangeFileView[];
	readonly warnings: readonly string[];
}

export interface FixEntryView {
	readonly test: string;
	/** `healer_directive`, `healing_brief`, `bru_regeneration`, or the entry's own `mode`. */
	readonly mode: string;
	/** The directions for the host (a `directive` line array is joined with newlines). */
	readonly text: string;
	/** The item's staging rule text (where the host writes the edited file before submitting); empty when absent. */
	readonly staging: string;
	/** How to submit the edit (tool, purpose, case and paths); empty when absent. */
	readonly submit: string;
}

export type ActionOutcome =
	| { readonly action: 'fix_test'; readonly entries: readonly FixEntryView[]; readonly change: ChangeView | null }
	| { readonly action: 'report_bug'; readonly text: string }
	| {
			readonly action: 'mark_flaky';
			readonly change: ChangeView | null;
			readonly skipped: readonly string[];
			/** Linked cases the engineer did not select (not marked); absent or empty renders nothing. */
			readonly notSelected?: NotSelectedView;
	  }
	/** A text-only answer (no structured data): shown as the tool's text summary. */
	| { readonly action: 'text'; readonly text: string };

export interface NotSelectedEntry {
	readonly caseId: string;
	readonly test: string;
	readonly testPath: string;
}

/** The current slice of `not_selected` and its full size (`page_lists.not_selected.total`, else the slice length). */
export interface NotSelectedView {
	readonly entries: readonly NotSelectedEntry[];
	readonly total: number;
}

export interface Resolution {
	readonly status: string;
	readonly written: readonly string[];
}

/**
 * View state kept by main.ts: action outcomes and errors by group, resolutions by change, and the engineer's
 * mark-flaky case selection by group (absent: the default of `defaultFlakySelection`).
 */
export interface TriageUi {
	readonly outcomes: ReadonlyMap<string, ActionOutcome>;
	readonly resolutions: ReadonlyMap<string, Resolution>;
	readonly errors: ReadonlyMap<string, string>;
	readonly selections?: ReadonlyMap<string, ReadonlySet<string>>;
}

// ---------------------------------------------------------------------------------------------------------------
// Narrowing
// ---------------------------------------------------------------------------------------------------------------

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

const count = (value: unknown): number | null =>
	typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null;

const records = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.filter(isRecord) : []);

/** First string among the keys (snake_case and camelCase spellings). */
const pick = (data: Record<string, unknown>, ...keys: string[]): string => {
	for (const key of keys) {
		const value = data[key];
		if (typeof value === 'string' && value !== '') return value;
	}
	return '';
};

/** Guard for `toViewModel`: a triage answer has `groups`, or a string `status`, `run_id` or `triage_id`. */
export const isTriagePayload = (value: Record<string, unknown>): value is Record<string, unknown> & TriagePayload =>
	Array.isArray(value['groups']) ||
	typeof value['status'] === 'string' ||
	typeof (value['run_id'] ?? value['runId']) === 'string' ||
	typeof (value['triage_id'] ?? value['triageId']) === 'string';

const FRAME = /^\s*at\s/;

/** The first frame of a stack: the first `at …` line, else the second line (the first is the message). */
const firstFrameOf = (stack: string): string => {
	const lines = stack.split(/\r?\n/).filter((l) => l.trim() !== '');
	return (lines.find((l) => FRAME.test(l)) ?? lines[1] ?? '').trim();
};

const toEvidence = (value: unknown): ViewEvidence => {
	if (typeof value === 'string') return { message: value, frame: '', frameKind: 'frame' };
	if (!isRecord(value)) return { message: '', frame: '', frameKind: 'frame' };
	const message = pick(value, 'message', 'error', 'first_line', 'firstLine');
	const frame =
		pick(value, 'trace_frame', 'traceFrame', 'first_frame', 'firstFrame', 'frame', 'location') ||
		firstFrameOf(pick(value, 'stack', 'trace', 'stack_trace', 'stackTrace'));
	if (frame) return { message, frame, frameKind: 'frame' };
	return { message, frame: pick(value, 'failing_check', 'failingCheck'), frameKind: 'check' };
};

const toCaseLink = (value: unknown): string =>
	typeof value === 'string' ? value : isRecord(value) ? pick(value, 'case_id', 'caseId', 'id') : '';

/**
 * The result's file: `test_path` first (the tools send `test` as the display string `<test_path> > <title>`), then a
 * `test` object's path, then the `test` string without a trailing ` > <title>` so the title is shown once.
 */
const resultPath = (r: Record<string, unknown>, t: Record<string, unknown>, title: string): string => {
	const path =
		pick(r, 'test_path', 'testPath') || pick(t, 'path', 'test_path', 'testPath', 'request_file', 'requestFile', 'file');
	if (path) return path;
	const test = r['test'];
	if (typeof test !== 'string') return pick(r, 'path');
	const suffix = ` > ${title}`;
	return title && test.endsWith(suffix) && test.length > suffix.length ? test.slice(0, -suffix.length) : test;
};

const toResult = (r: Record<string, unknown>): ViewResult => {
	const test = r['test'];
	const t = isRecord(test) ? test : {};
	const title = pick(t, 'title', 'name') || pick(r, 'title');
	return {
		path: resultPath(r, t, title),
		title,
		line: count(t['line']) ?? 0,
		caseLink: toCaseLink(r['case_link'] ?? r['caseLink']),
		evidence: toEvidence(r['evidence']),
	};
};

const signatureText = (value: unknown): string => {
	if (typeof value === 'string') return value;
	if (!isRecord(value)) return '';
	return [pick(value, 'failure_class', 'failureClass'), pick(value, 'message'), pick(value, 'location')]
		.filter((p) => p !== '')
		.join(' | ');
};

const toGroup = (g: Record<string, unknown>): ViewGroup | null => {
	const groupId = pick(g, 'group_id', 'groupId', 'id');
	if (!groupId) return null;
	return {
		groupId,
		label: pick(g, 'label') || groupId,
		kind: pick(g, 'kind'),
		signature: signatureText(g['signature']),
		host: pick(g, 'host'),
		results: records(g['results']).map(toResult),
		resultTotal: count(g['result_count'] ?? g['resultCount']),
	};
};

const toUnparsed = (u: unknown): ViewUnparsed | null => {
	if (typeof u === 'string') return u ? { path: u, reason: '' } : null;
	if (!isRecord(u)) return null;
	const path = pick(u, 'path', 'file', 'name');
	return path ? { path, reason: pick(u, 'reason', 'message', 'error') } : null;
};

const modelOf = (data: Record<string, unknown>, model?: DataModel<unknown>): DataModel<unknown> =>
	model ?? { kind: 'data', project: null, paging: pageInfoOf(data), lists: pageListsOf(data), data, summary: '' };

/** Narrows the loose payload; totals of the paged lists come from `page_lists` (or the full list when unpaged). */
export const normalizeTriage = (data: Record<string, unknown>, model?: DataModel<unknown>): TriageViewData => {
	const groups = (Array.isArray(data['groups']) ? data['groups'] : [])
		.filter(isRecord)
		.map(toGroup)
		.filter((g): g is ViewGroup => g !== null);
	const unparsed = (Array.isArray(data['unparsed']) ? data['unparsed'] : [])
		.map(toUnparsed)
		.filter((u): u is ViewUnparsed => u !== null);
	const m = { ...modelOf(data, model), data: { ...data, groups, unparsed } };
	return {
		status: pick(data, 'status') || (Array.isArray(data['groups']) ? 'done' : ''),
		runId: pick(data, 'run_id', 'runId'),
		triageId: pick(data, 'triage_id', 'triageId'),
		groups,
		unparsed,
		lists: { groups: listInfo(m, 'groups'), unparsed: listInfo(m, 'unparsed') },
	};
};

// ---------------------------------------------------------------------------------------------------------------
// Requests and action results
// ---------------------------------------------------------------------------------------------------------------

/**
 * `qa_triage_action`. `caseIds` (mark_flaky only) narrows the change to those linked cases (1 to 5 IDs); omitted, the
 * server marks every linked case of the group (the whole-group request).
 */
export const actionRequest = (
	triageId: string,
	groupId: string,
	action: TriageAction,
	caseIds?: readonly string[],
): ToolRequest => ({
	name: TRIAGE_ACTION_TOOL,
	arguments:
		action === 'mark_flaky' && caseIds !== undefined
			? { triage_id: triageId, group_id: groupId, action, case_ids: [...caseIds] }
			: { triage_id: triageId, group_id: groupId, action },
});

// ---------------------------------------------------------------------------------------------------------------
// Mark-flaky case selection (TL sess-qa-studio-358)
// ---------------------------------------------------------------------------------------------------------------

/** Most case IDs one mark-flaky request may name (`case_ids`, server `TOO_MANY_LINKED_CASES`). */
export const MAX_FLAKY_CASES = 5;

/** The distinct case IDs linked by the group's results, in first-seen order. */
export const linkedCasesOf = (g: ViewGroup): string[] => [
	...new Set(g.results.map((r) => r.caseLink).filter((id) => id !== '')),
];

/** The starting selection: every linked case when there are 5 or fewer, else none (the engineer picks). */
export const defaultFlakySelection = (linked: readonly string[]): ReadonlySet<string> =>
	new Set(linked.length <= MAX_FLAKY_CASES ? linked : []);

/** The engineer's selection for the group, kept to linked IDs; the default when none was made. */
export const flakySelectionOf = (
	groupId: string,
	linked: readonly string[],
	ui: Pick<TriageUi, 'selections'>,
): ReadonlySet<string> => {
	const chosen = ui.selections?.get(groupId);
	return chosen ? new Set(linked.filter((id) => chosen.has(id))) : defaultFlakySelection(linked);
};

/**
 * The `case_ids` of a mark-flaky request: the selected linked IDs in list order, or `undefined` (omit `case_ids`)
 * when every linked case is selected and there are 5 or fewer: the unchanged whole-group request.
 */
export const flakyCaseIds = (linked: readonly string[], selected: ReadonlySet<string>): string[] | undefined => {
	const ids = linked.filter((id) => selected.has(id));
	return ids.length === linked.length && linked.length <= MAX_FLAKY_CASES ? undefined : ids;
};

/** Why mark-flaky cannot be sent for this selection; empty when it can. A group without linked cases can be sent. */
export const flakyHintOf = (linked: readonly string[], selected: ReadonlySet<string>): string => {
	if (linked.length === 0) return '';
	const n = linked.filter((id) => selected.has(id)).length;
	if (n > MAX_FLAKY_CASES) return `${n} cases selected: pick at most ${MAX_FLAKY_CASES} cases to mark flaky.`;
	if (n === 0)
		return linked.length > MAX_FLAKY_CASES
			? `${linked.length} cases are linked: pick at most ${MAX_FLAKY_CASES} cases to mark flaky.`
			: 'Select at least one case to mark flaky.';
	return '';
};

/**
 * `qa_resolve_change`: the Accept click IS the engineer's confirmation of the shown diff, so accept carries
 * `confirm: true` (the view's client declares no elicitation); reject needs none.
 */
export const resolveRequest = (changeId: string, decision: ChangeDecision): ToolRequest => ({
	name: RESOLVE_CHANGE_TOOL,
	arguments:
		decision === 'accept' ? { change_id: changeId, decision, confirm: true } : { change_id: changeId, decision },
});

/** The `qa_triage` poll of a running read (REQ-004 c5). */
export const pollRequest = (runId: string): ToolRequest => ({ name: TRIAGE_TOOL, arguments: { run_id: runId } });

export const isTriageAction = (value: unknown): value is TriageAction =>
	typeof value === 'string' && (TRIAGE_ACTIONS as readonly string[]).includes(value);

/** Any structured object is accepted; `actionOutcomeOf` and `resolutionOf` narrow it. */
export const isAnyResult = (value: Record<string, unknown>): value is Record<string, unknown> => isRecord(value);

const toChangeFile = (f: Record<string, unknown>): ChangeFileView | null => {
	const path = pick(f, 'path', 'file');
	return path ? { path, action: pick(f, 'action'), diff: pick(f, 'diff', 'unified_diff', 'unifiedDiff') } : null;
};

const warningText = (w: unknown): string => (typeof w === 'string' ? w : isRecord(w) ? pick(w, 'message', 'text') : '');

/** The reviewable change in an action result (top level or under `change`), or null when it has no `change_id`. */
export const changeOf = (content: Record<string, unknown>): ChangeView | null => {
	const source = isRecord(content['change']) ? content['change'] : content;
	const changeId = pick(source, 'change_id', 'changeId') || pick(content, 'change_id', 'changeId');
	if (!changeId) return null;
	return {
		changeId,
		files: records(source['files'])
			.map(toChangeFile)
			.filter((f): f is ChangeFileView => f !== null),
		warnings: (Array.isArray(source['warnings']) ? source['warnings'] : []).map(warningText).filter((w) => w !== ''),
	};
};

const skippedText = (s: unknown): string => {
	if (typeof s === 'string') return s;
	if (!isRecord(s)) return '';
	const test = s['test'];
	const name = typeof test === 'string' ? test : isRecord(test) ? pick(test, 'path', 'title') : '';
	const label = name || pick(s, 'path', 'name', 'result', 'id');
	const why = pick(s, 'code', 'reason', 'message');
	return label && why ? `${label} (${why})` : label || why;
};

const toNotSelected = (e: Record<string, unknown>): NotSelectedEntry | null => {
	const caseId = pick(e, 'case_id', 'caseId');
	return caseId ? { caseId, test: pick(e, 'test', 'title'), testPath: pick(e, 'test_path', 'testPath') } : null;
};

const notSelectedOf = (content: Record<string, unknown>): NotSelectedView => {
	const entries = records(content['not_selected'] ?? content['notSelected'])
		.map(toNotSelected)
		.filter((e): e is NotSelectedEntry => e !== null);
	const total = pageListsOf(content)['not_selected']?.total;
	return { entries, total: total !== undefined && total >= entries.length ? total : entries.length };
};

const FIX_MODES = ['healer_directive', 'healing_brief', 'bru_regeneration'] as const;

/** A string, or a line array joined with newlines (the tools send `directive` as one line per entry). */
const linesText = (value: unknown): string =>
	typeof value === 'string'
		? value
		: Array.isArray(value)
			? value.filter((l): l is string => typeof l === 'string').join('\n')
			: '';

const bodyText = (value: unknown): string => {
	if (typeof value === 'string' || Array.isArray(value)) return linesText(value);
	if (!isRecord(value)) return '';
	for (const key of ['directive', 'text', 'instructions', 'brief', 'message']) {
		const text = linesText(value[key]);
		if (text) return text;
	}
	return '';
};

const stagingText = (value: unknown): string =>
	typeof value === 'string' ? value : isRecord(value) ? pick(value, 'text') || pick(value, 'folder') : '';

const submitText = (value: unknown): string => {
	if (typeof value === 'string') return value;
	if (!isRecord(value)) return '';
	const tool = pick(value, 'tool');
	const args = [
		pick(value, 'purpose') ? `purpose ${pick(value, 'purpose')}` : '',
		pick(value, 'case_id', 'caseId') ? `case ${pick(value, 'case_id', 'caseId')}` : '',
		linesText(value['paths']).split('\n').filter(Boolean).join(', '),
	].filter((p) => p !== '');
	return tool ? `Submit with ${tool}${args.length ? ` (${args.join('; ')})` : ''}` : args.join('; ');
};

const toFixEntry = (e: Record<string, unknown>): FixEntryView => {
	const mode = FIX_MODES.find((m) => e[m] !== undefined) ?? pick(e, 'mode', 'kind');
	const test = e['test'];
	return {
		staging: stagingText(e['staging_rule'] ?? e['stagingRule']),
		submit: submitText(e['submit']),
		test:
			typeof test === 'string'
				? test
				: isRecord(test)
					? pick(test, 'path', 'request_file', 'requestFile', 'title')
					: pick(e, 'path', 'test_path', 'testPath'),
		mode,
		text: bodyText(mode && e[mode] !== undefined ? e[mode] : e) || bodyText(e),
	};
};

/** Narrows a `qa_triage_action` result for the action that was called (design §6). */
export const actionOutcomeOf = (action: TriageAction, content: Record<string, unknown>): ActionOutcome => {
	switch (action) {
		case 'report_bug':
			return { action, text: pick(content, 'text', 'report', 'body') };
		case 'mark_flaky':
			return {
				action,
				change: changeOf(content),
				skipped: (Array.isArray(content['skipped']) ? content['skipped'] : []).map(skippedText).filter((s) => s !== ''),
				notSelected: notSelectedOf(content),
			};
		case 'fix_test': {
			const key = ['tests', 'results', 'items', 'directives', 'entries'].find((k) => Array.isArray(content[k]));
			return { action, entries: key ? records(content[key]).map(toFixEntry) : [], change: changeOf(content) };
		}
	}
};

/**
 * A `qa_resolve_change` confirmation step (`status: pending`, `confirmation_required: true`): nothing was written and
 * the change stays pending, so it is not a resolution.
 */
export const isConfirmationStep = (content: Record<string, unknown>): boolean =>
	content['confirmation_required'] === true || pick(content, 'status') === 'pending';

export const CONFIRMATION_PENDING_TEXT = 'Accept was not confirmed: nothing was written and the change stays pending.';

/** Narrows a `qa_resolve_change` result: `status` and `written` paths; null without a status. */
export const resolutionOf = (content: Record<string, unknown>): Resolution | null => {
	if (isConfirmationStep(content)) return null;
	const status = pick(content, 'status', 'decision');
	if (!status) return null;
	const written = (Array.isArray(content['written']) ? content['written'] : [])
		.map((w) => (typeof w === 'string' ? w : isRecord(w) ? pick(w, 'path') : ''))
		.filter((w) => w !== '');
	return { status, written };
};

/** One line describing a failed app-tool call. */
export const failureText = (model: ViewModel<unknown>): string => {
	switch (model.kind) {
		case 'error':
			return model.message;
		case 'refusal':
			return `${model.code}: ${model.message}${model.named.length ? ` (${model.named.join(', ')})` : ''}`;
		default:
			return 'The tool returned no usable result.';
	}
};

// ---------------------------------------------------------------------------------------------------------------
// Markup
// ---------------------------------------------------------------------------------------------------------------

const location = (path: string, line: number): string => (line > 0 ? `${path}:${line}` : path);

const renderEvidence = (e: ViewEvidence): SafeHtml =>
	html`<div class="evidence" data-testid="triage-evidence"><pre class="evidence-message" data-testid="triage-evidence-message">${e.message || '(no error message in the report)'}</pre>${e.frame ? html`<code class="evidence-frame" data-testid="triage-evidence-frame" data-kind="${e.frameKind}">${e.frameKind === 'check' ? `failing check: ${e.frame}` : e.frame}</code>` : null}</div>`;

const renderResult = (r: ViewResult): SafeHtml => {
	const link = r.caseLink
		? html`<span class="case-link" data-testid="triage-case-link" data-case-id="${r.caseLink}">${r.caseLink}</span>`
		: html`<span class="case-link none" data-testid="triage-no-case-link">no case link</span>`;
	return html`<li class="result" data-testid="triage-result"><div class="result-head">${link} <code data-testid="triage-test-path">${location(r.path, r.line)}</code>${r.title ? html` <span class="test-title" data-testid="triage-test-title">${r.title}</span>` : null}</div>${renderEvidence(r.evidence)}</li>`;
};

const DIFF_CLASS = (line: string): string =>
	line.startsWith('+++') || line.startsWith('---')
		? 'diff-file'
		: line.startsWith('@@')
			? 'diff-hunk'
			: line.startsWith('+')
				? 'diff-add'
				: line.startsWith('-')
					? 'diff-del'
					: 'diff-ctx';

const renderDiff = (diff: string): SafeHtml =>
	html`<pre class="diff">${diff.split('\n').map((line) => html`<span class="${DIFF_CLASS(line)}">${line}</span>\n`)}</pre>`;

const renderChange = (change: ChangeView, resolution: Resolution | undefined): SafeHtml => {
	const files = change.files.map(
		(f) =>
			html`<li class="change-file" data-testid="triage-change-diff" data-path="${f.path}"><div><code>${f.path}</code>${f.action ? html` <span class="tag">${f.action}</span>` : null}</div>${renderDiff(f.diff)}</li>`,
	);
	const warnings = change.warnings.length
		? html`<ul class="warnings">${change.warnings.map((w) => html`<li data-testid="triage-change-warning">${w}</li>`)}</ul>`
		: null;
	const controls = resolution
		? html`<p class="resolution" role="status"><span data-testid="triage-change-status" data-status="${resolution.status}">${resolution.status}</span>${resolution.written.length ? html`<ul>${resolution.written.map((w) => html`<li data-testid="triage-written"><code>${w}</code></li>`)}</ul>` : null}</p>`
		: html`<div class="change-actions"><button type="button" data-testid="triage-accept-btn" data-decision="accept" data-change-id="${change.changeId}">Accept and write</button> <button type="button" data-testid="triage-reject-btn" data-decision="reject" data-change-id="${change.changeId}">Reject</button></div>`;
	return html`<section class="change" data-testid="triage-change" data-change-id="${change.changeId}"><h3>Reviewable change <code>${change.changeId}</code></h3><ul>${files}</ul>${warnings}${controls}</section>`;
};

const renderNotSelected = (view: NotSelectedView | undefined): SafeHtml | null =>
	view?.entries.length
		? html`<h3>Not selected (not marked)${view.total > view.entries.length ? html` <span class="tag">${view.entries.length} of ${view.total}</span>` : html` <span class="tag">${view.total}</span>`}</h3><ul>${view.entries.map((e) => html`<li data-testid="triage-not-selected" data-case-id="${e.caseId}"><code>${e.caseId}</code>${e.test ? html` ${e.test}` : null}${e.testPath ? html` <span class="path">${e.testPath}</span>` : null}</li>`)}</ul>`
		: null;

const renderOutcome = (outcome: ActionOutcome, ui: TriageUi): SafeHtml => {
	const change = (c: ChangeView | null) => (c ? renderChange(c, ui.resolutions.get(c.changeId)) : null);
	switch (outcome.action) {
		case 'text':
			return html`<div class="outcome" data-testid="triage-outcome" data-action="text"><pre data-testid="triage-outcome-text">${outcome.text}</pre></div>`;
		case 'report_bug':
			return html`<div class="outcome" data-testid="triage-outcome" data-action="report_bug"><h3>Bug report text</h3><pre data-testid="triage-bug-text">${outcome.text}</pre></div>`;
		case 'mark_flaky':
			return html`<div class="outcome" data-testid="triage-outcome" data-action="mark_flaky">${change(outcome.change) ?? html`<p>No case file to change.</p>`}${outcome.skipped.length ? html`<h3>Skipped (no case link)</h3><ul>${outcome.skipped.map((s) => html`<li data-testid="triage-skipped">${s}</li>`)}</ul>` : null}${renderNotSelected(outcome.notSelected)}</div>`;
		case 'fix_test':
			return html`<div class="outcome" data-testid="triage-outcome" data-action="fix_test"><h3>Fix-test directions for the host agent</h3><ul>${outcome.entries.map((e) => html`<li data-testid="triage-fix-entry" data-mode="${e.mode}"><code>${e.test}</code> <span class="tag">${e.mode}</span>${e.text ? html`<pre data-testid="triage-fix-text">${e.text}</pre>` : null}${e.staging ? html`<p class="staging" data-testid="triage-fix-staging">${e.staging}</p>` : null}${e.submit ? html`<p class="submit" data-testid="triage-fix-submit">${e.submit}</p>` : null}</li>`)}</ul>${change(outcome.change)}</div>`;
	}
};

const ACTION_BUTTONS: ReadonlyArray<readonly [TriageAction, string, string]> = [
	['fix_test', 'triage-fix-btn', 'Fix test'],
	['report_bug', 'triage-bug-btn', 'Report bug'],
	['mark_flaky', 'triage-flaky-btn', 'Mark flaky'],
];

const renderFlakyCases = (
	g: ViewGroup,
	linked: readonly string[],
	selected: ReadonlySet<string>,
	hint: string,
): SafeHtml | null =>
	linked.length === 0
		? null
		: html`<fieldset class="flaky-cases" data-testid="triage-flaky-cases" data-group-id="${g.groupId}"><legend>Cases to mark flaky (at most ${MAX_FLAKY_CASES})</legend>${linked.map((id) => html`<label class="flaky-case"><input type="checkbox" data-testid="triage-flaky-case" data-group-id="${g.groupId}" data-case-id="${id}" value="${id}"${selected.has(id) ? html` checked` : null} /> ${id}</label> `)}${hint ? html`<p class="hint" role="status" data-testid="triage-flaky-hint">${hint}</p>` : null}</fieldset>`;

const renderGroup = (g: ViewGroup, ui: TriageUi, actionable: boolean): SafeHtml => {
	const linked = linkedCasesOf(g);
	const selected = flakySelectionOf(g.groupId, linked, ui);
	const hint = flakyHintOf(linked, selected);
	const buttons = ACTION_BUTTONS.map(
		([action, testid, label]) =>
			html`<button type="button" data-testid="${testid}" data-action="${action}" data-group-id="${g.groupId}"${actionable && !(action === 'mark_flaky' && hint) ? '' : html` disabled`}>${label}</button>`,
	);
	const results =
		g.resultTotal !== null && g.resultTotal > g.results.length
			? html`<p class="list-totals">${g.results.length} of ${g.resultTotal} results</p>`
			: null;
	const error = ui.errors.get(g.groupId);
	const outcome = ui.outcomes.get(g.groupId);
	return html`<section class="group" data-testid="triage-group" data-group-id="${g.groupId}" data-kind="${g.kind}"><header><h2 data-testid="triage-group-label">${g.label}</h2><p class="meta">${g.kind ? html`<span class="tag" data-testid="triage-group-kind">${g.kind}</span> ` : null}${g.host ? html`<span data-testid="triage-group-host">host ${g.host}</span> ` : null}<code class="signature" data-testid="triage-group-signature">${g.signature}</code></p></header><ul class="results">${g.results.map(renderResult)}</ul>${results}${renderFlakyCases(g, linked, selected, hint)}<div class="actions" data-testid="triage-actions">${buttons}</div>${error ? html`<p class="error" role="alert" data-testid="triage-action-error">${error}</p>` : null}${outcome ? renderOutcome(outcome, ui) : null}</section>`;
};

const renderStatus = (d: TriageViewData): SafeHtml => {
	const poll =
		d.status === 'running' && d.runId
			? html` <button type="button" data-testid="triage-poll-btn" data-run-id="${d.runId}">Check again</button>`
			: null;
	const text = d.status === 'running' ? 'Reading results…' : d.status === 'done' ? 'Read complete' : d.status;
	return html`<p class="status" role="status" data-testid="triage-status" data-status="${d.status}">${text}${d.runId ? html` <code data-testid="triage-run-id">${d.runId}</code>` : null}${poll}</p>`;
};

const LIST_LABELS: Readonly<Record<TriageList, string>> = { groups: 'failure groups', unparsed: 'unparsed files' };

const renderListTotals = (lists: TriageViewData['lists']): SafeHtml | null => {
	const entries = TRIAGE_LISTS.flatMap((list) => {
		const { shown, total } = lists[list];
		return total === null || total === shown ? [] : [[list, shown, total] as const];
	});
	return entries.length === 0
		? null
		: html`<p class="list-totals" data-testid="triage-list-totals">This page shows ${entries.map(([list, shown, total], i) => html`${i > 0 ? ', ' : ''}<span data-list="${list}">${shown} of ${total} ${LIST_LABELS[list]}</span>`)}.</p>`;
};

/** The Triage view markup for one result page (the shared pager is appended by `renderView`). */
export const renderTriage = (payload: Record<string, unknown>, ui: TriageUi, model?: DataModel<unknown>): SafeHtml => {
	const d = normalizeTriage(payload, model);
	const actionable = d.triageId !== '';
	const groups = d.groups.map((g) => renderGroup(g, ui, actionable));
	const body =
		d.status === 'running' && groups.length === 0
			? null
			: groups.length > 0
				? groups
				: html`<p class="empty" data-testid="triage-empty">No failed results on this page.</p>`;
	const unparsed = d.unparsed.length
		? html`<section class="list" data-testid="triage-unparsed-list"><h2>Files not parsed</h2><ul>${d.unparsed.map((u) => html`<li data-testid="triage-unparsed"><code>${u.path}</code>${u.reason ? html` <span class="reason">${u.reason}</span>` : null}</li>`)}</ul></section>`
		: null;
	return html`<article class="triage" data-testid="triage-view" data-triage-id="${d.triageId}"><header><h1>Triage</h1>${renderStatus(d)}${renderListTotals(d.lists)}</header>${body}${unparsed}</article>`;
};
