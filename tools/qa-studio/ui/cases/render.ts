/**
 * Pure parts of the Cases view (C09 Cases, design §6; REQ-002 c1, c2). No DOM, no `node:` imports.
 *
 * - Reads the `qa_propose_cases` payload (`ProposeResult` spread into `structuredContent`) with tolerant guards.
 * - Renders proposed cases (read-only or as an edit form with one control per editable field) and approved cases.
 * - Builds the app-only `qa_edit_proposed_case` and `qa_approve_case` requests (design §6) and folds their results
 *   back into the payload, so the view shows the state the server returned.
 * Every value reaches markup through `html```, which escapes it.
 */
import {
	html,
	joinHtml,
	type ListTotal,
	type PageLists,
	pageListsOf,
	type SafeHtml,
	type ViewModel,
} from '../shared/render.ts';

export const EDIT_CASE_TOOL = 'qa_edit_proposed_case';
export const APPROVE_CASE_TOOL = 'qa_approve_case';

/** The fields an engineer may edit before approval (REQ-002 c2); mirrors EDITABLE_CASE_FIELDS of the service. */
export const CASE_FIELDS = [
	'title',
	'requirement_ref',
	'kind',
	'type',
	'priority',
	'preconditions',
	'steps',
	'expected',
	'credentials',
] as const;
export type CaseField = (typeof CASE_FIELDS)[number];

const CHOICES: Partial<Record<CaseField, readonly string[]>> = {
	kind: ['positive', 'negative', 'boundary'],
	type: ['web', 'API'],
	priority: ['high', 'medium', 'low'],
};

const MULTILINE: ReadonlySet<CaseField> = new Set(['preconditions', 'steps', 'expected', 'credentials']);

const FIELD_LABELS: Record<CaseField, string> = {
	title: 'Title',
	requirement_ref: 'Requirement',
	kind: 'Kind',
	type: 'Type',
	priority: 'Priority',
	preconditions: 'Preconditions',
	steps: 'Steps',
	expected: 'Expected',
	credentials: 'Credentials (env var names)',
};

export type CaseText = string | readonly string[];

export interface ProposedCaseView {
	readonly key: string;
	readonly requirement_ref: string;
	readonly title: string;
	readonly kind: string;
	readonly type: string;
	readonly priority: string;
	readonly preconditions: CaseText;
	readonly steps: readonly string[];
	readonly expected: CaseText;
	readonly credentials?: readonly string[];
}

export interface ApprovedCaseView {
	readonly id: string;
	readonly title: string;
	readonly requirement_ref: string;
	readonly kind: string;
	readonly type: string;
	readonly priority: string;
	readonly path?: string;
}

/** The parts of the `qa_propose_cases` payload the view reads; every field is checked before use. */
export interface CasesPayload {
	readonly requirement_ref?: unknown;
	readonly proposal_id?: unknown;
	readonly proposed?: unknown;
	readonly approved_cases?: unknown;
	readonly criteria?: unknown;
	readonly invalid_case_files?: unknown;
}

/** View-local state: which cases are open for editing and the last failure per case key. */
export interface CasesUi {
	readonly editing: ReadonlySet<string>;
	readonly errors: ReadonlyMap<string, string>;
}

export interface ToolRequest {
	readonly name: string;
	readonly arguments: Record<string, unknown>;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

const str = (value: unknown): string => (typeof value === 'string' ? value : '');

const strList = (value: unknown): string[] =>
	Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];

const caseText = (value: unknown): CaseText => (Array.isArray(value) ? strList(value) : str(value));

/** True for a `qa_propose_cases` payload: it has a `proposed` or an `approved_cases` list. */
export const isCasesPayload = (value: Record<string, unknown>): value is Record<string, unknown> & CasesPayload =>
	Array.isArray(value['proposed']) || Array.isArray(value['approved_cases']);

const toProposed = (item: unknown): ProposedCaseView | null => {
	if (!isRecord(item) || typeof item['key'] !== 'string') return null;
	const credentials = Array.isArray(item['credentials']) ? strList(item['credentials']) : undefined;
	const steps = item['steps'];
	return {
		key: item['key'],
		requirement_ref: str(item['requirement_ref']),
		title: str(item['title']),
		kind: str(item['kind']),
		type: str(item['type']),
		priority: str(item['priority']),
		preconditions: caseText(item['preconditions']),
		steps: typeof steps === 'string' ? [steps] : strList(steps),
		expected: caseText(item['expected']),
		...(credentials ? { credentials } : {}),
	};
};

const toApproved = (item: unknown): ApprovedCaseView | null => {
	if (!isRecord(item) || typeof item['id'] !== 'string') return null;
	return {
		id: item['id'],
		title: str(item['title']),
		requirement_ref: str(item['requirement_ref']),
		kind: str(item['kind']),
		type: str(item['type']),
		priority: str(item['priority']),
		...(typeof item['path'] === 'string' ? { path: item['path'] } : {}),
	};
};

const listOf = <T>(value: unknown, map: (item: unknown) => T | null): T[] =>
	Array.isArray(value) ? value.map(map).filter((v): v is T => v !== null) : [];

export const proposedCasesOf = (data: CasesPayload): ProposedCaseView[] => listOf(data.proposed, toProposed);

export const approvedCasesOf = (data: CasesPayload): ApprovedCaseView[] => listOf(data.approved_cases, toApproved);

// ---------------------------------------------------------------------------------------------------------------
// Field text
// ---------------------------------------------------------------------------------------------------------------

/** The text an edit control shows for a value: lists one item per line. */
export const fieldText = (value: unknown): string =>
	Array.isArray(value) ? strList(value).join('\n') : typeof value === 'string' ? value : '';

const lines = (text: string): string[] =>
	text
		.split('\n')
		.map((line) => line.trim())
		.filter((line) => line !== '');

/** Parses the text of an edit control into the field's value (the server validates it). */
export const parseFieldText = (field: CaseField, text: string): unknown => {
	switch (field) {
		case 'steps':
			return lines(text);
		case 'credentials':
			return lines(text.replaceAll(',', '\n'));
		case 'preconditions':
		case 'expected': {
			const items = lines(text);
			return items.length > 1 ? items : (items[0] ?? '');
		}
		default:
			return text.trim();
	}
};

const normalised = (field: CaseField, value: unknown): string => {
	if (field === 'credentials' && value === undefined) return '[]';
	if ((field === 'preconditions' || field === 'expected') && Array.isArray(value) && value.length === 1) {
		return JSON.stringify(value[0]);
	}
	return JSON.stringify(value ?? '');
};

/** The fields whose control text differs from the case: the partial case for `fields`/`edits`. */
export const readEdits = (
	current: ProposedCaseView,
	values: Readonly<Record<string, string | undefined>>,
): Record<string, unknown> => {
	const edits: Record<string, unknown> = {};
	for (const field of CASE_FIELDS) {
		const text = values[field];
		if (text === undefined) continue;
		const next = parseFieldText(field, text);
		if (normalised(field, next) !== normalised(field, current[field])) edits[field] = next;
	}
	return edits;
};

// ---------------------------------------------------------------------------------------------------------------
// App-only tool requests and their results
// ---------------------------------------------------------------------------------------------------------------

export const editRequest = (proposalId: string, key: string, fields: Record<string, unknown>): ToolRequest => ({
	name: EDIT_CASE_TOOL,
	arguments: { proposal_id: proposalId, key, fields },
});

export const approveRequest = (proposalId: string, key: string, edits?: Record<string, unknown>): ToolRequest => ({
	name: APPROVE_CASE_TOOL,
	arguments: {
		proposal_id: proposalId,
		key,
		...(edits && Object.keys(edits).length > 0 ? { edits } : {}),
	},
});

/** The proposed case an edit returned: the result itself, or its `case` / `proposed_case` member. */
export const editedCaseOf = (content: Record<string, unknown>): ProposedCaseView | null => {
	for (const candidate of [content, content['case'], content['proposed_case']]) {
		if (isRecord(candidate) && typeof candidate['key'] === 'string' && typeof candidate['title'] === 'string') {
			return toProposed(candidate);
		}
	}
	return null;
};

/** The approved case an approval returned (`id`, `path`, optional written `case`). */
export const approvedOf = (content: Record<string, unknown>): ApprovedCaseView | null => {
	if (typeof content['id'] !== 'string') return null;
	const written = isRecord(content['case']) ? content['case'] : {};
	return toApproved({ ...written, ...content, title: written['title'] ?? content['title'] });
};

/** Guard for an edit result (used with the shared `callTool`). */
export const isEditResult = (value: Record<string, unknown>): value is Record<string, unknown> =>
	editedCaseOf(value) !== null;

/** Guard for an approval result (used with the shared `callTool`). */
export const isApproveResult = (value: Record<string, unknown>): value is Record<string, unknown> =>
	approvedOf(value) !== null;

/** The payload with the edited case in place of the one with the same key. */
export const applyEdit = <T extends CasesPayload>(data: T, edited: ProposedCaseView): T => ({
	...data,
	proposed: Array.isArray(data.proposed)
		? data.proposed.map((item) => (isRecord(item) && item['key'] === edited.key ? { ...item, ...edited } : item))
		: data.proposed,
});

/** Keys of the paging envelope (design §6) that belong to one result. */
const ENVELOPE_KEYS = ['result_id', 'page', 'pages'] as const;

const adjusted = (lists: Record<string, ListTotal>, list: string, delta: number): void => {
	const known = lists[list];
	if (known) lists[list] = { total: Math.max(0, known.total + delta) };
};

/**
 * The payload after an approval; the view never assumes it holds the full lists (ADR-006).
 * - When the result carries a `proposed` list, that list (the result's page 1 when the result is paged) replaces the
 *   shown slice, and the result's paging envelope and `page_lists` replace the old ones, so the pager pages the
 *   approval result.
 * - Otherwise the approved key leaves the shown slice, the page stays, and the proposed total drops by one.
 * The approved case joins the shown `approved_cases` once, and its total grows by one.
 */
export const applyApproval = <T extends CasesPayload>(
	data: T,
	key: string,
	approved: ApprovedCaseView,
	result: Record<string, unknown> = {},
): T => {
	const next: Record<string, unknown> = { ...(data as CasesPayload) };
	const lists: Record<string, ListTotal> = { ...pageListsOf(next) };
	const approvedList = Array.isArray(data.approved_cases) ? data.approved_cases : [];
	const known = approvedList.some((item) => isRecord(item) && item['id'] === approved.id);
	if (!known) adjusted(lists, 'approved_cases', 1);
	next['approved_cases'] = known ? approvedList : [...approvedList, approved];
	if (Array.isArray(result['proposed'])) {
		for (const name of ENVELOPE_KEYS) {
			if (name in result) next[name] = result[name];
			else delete next[name];
		}
		delete lists['proposed'];
		Object.assign(lists, pageListsOf(result));
		next['proposed'] = result['proposed'];
	} else {
		const before = Array.isArray(data.proposed) ? data.proposed : [];
		const after = before.filter((item) => !(isRecord(item) && item['key'] === key));
		if (after.length < before.length) adjusted(lists, 'proposed', -1);
		next['proposed'] = after;
	}
	if (Object.keys(lists).length > 0) next['page_lists'] = lists;
	else delete next['page_lists'];
	return next as T;
};

/** One line describing a failed app-tool call, for `cases-error`. */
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

const textBlock = (value: CaseText): SafeHtml =>
	Array.isArray(value)
		? html`<ul>${value.map((item) => html`<li>${item}</li>`)}</ul>`
		: html`<p>${value as string}</p>`;

const tags = (c: { kind: string; type: string; priority: string; requirement_ref: string }): SafeHtml =>
	html`<span class="tag" data-testid="cases-kind">${c.kind}</span> <span class="tag" data-testid="cases-type">${c.type}</span> <span class="tag" data-testid="cases-priority">${c.priority}</span> <span class="tag" data-testid="cases-ref">${c.requirement_ref}</span>`;

const fieldControl = (c: ProposedCaseView, field: CaseField): SafeHtml => {
	const id = `cases-${c.key}-${field}`;
	const value = fieldText(c[field]);
	const choices = CHOICES[field];
	let control: SafeHtml;
	if (choices) {
		const options = choices.includes(value) ? choices : [value, ...choices];
		control = html`<select id="${id}" name="${field}" data-field="${field}" data-testid="cases-field-${field}">${options.map(
			(o) =>
				o === value ? html`<option value="${o}" selected>${o}</option>` : html`<option value="${o}">${o}</option>`,
		)}</select>`;
	} else if (MULTILINE.has(field)) {
		control = html`<textarea id="${id}" name="${field}" rows="3" data-field="${field}" data-testid="cases-field-${field}">${value}</textarea>`;
	} else {
		control = html`<input id="${id}" name="${field}" type="text" value="${value}" data-field="${field}" data-testid="cases-field-${field}" />`;
	}
	return html`<label class="field" for="${id}"><span>${FIELD_LABELS[field]}</span>${control}</label>`;
};

const proposedItem = (c: ProposedCaseView, ui: CasesUi, actionable: boolean): SafeHtml => {
	const editing = actionable && ui.editing.has(c.key);
	const error = ui.errors.get(c.key);
	const body = editing
		? html`<form class="case-form" data-testid="cases-form" data-key="${c.key}">${CASE_FIELDS.map((f) => fieldControl(c, f))}</form>`
		: html`<h3 data-testid="cases-title">${c.title}</h3><div class="tags">${tags(c)}</div><div class="case-section"><h4>Preconditions</h4>${textBlock(c.preconditions)}</div><div class="case-section"><h4>Steps</h4><ol>${c.steps.map((s) => html`<li>${s}</li>`)}</ol></div><div class="case-section"><h4>Expected</h4>${textBlock(c.expected)}</div>${
				c.credentials?.length
					? html`<p class="credentials">Credentials: ${joinHtml(
							c.credentials.map((name) => html`<code>${name}</code>`),
							', ',
						)}</p>`
					: null
			}`;
	const actions = actionable
		? html`<div class="actions">${
				editing
					? html`<button type="button" data-action="save" data-key="${c.key}" data-testid="cases-save-btn">Save</button><button type="button" data-action="cancel" data-key="${c.key}" data-testid="cases-cancel-btn">Cancel</button>`
					: html`<button type="button" data-action="edit" data-key="${c.key}" data-testid="cases-edit-btn">Edit</button>`
			}<button type="button" class="primary" data-action="approve" data-key="${c.key}" data-testid="cases-approve-btn">Approve</button></div>`
		: null;
	const errorLine = error ? html`<p class="case-error" role="alert" data-testid="cases-error">${error}</p>` : null;
	return html`<li class="case" data-key="${c.key}" data-testid="cases-proposed-item"><p class="case-key" data-testid="cases-key">${c.key}</p>${body}${errorLine}${actions}</li>`;
};

const approvedItem = (c: ApprovedCaseView): SafeHtml =>
	html`<li class="case approved" data-id="${c.id}" data-testid="cases-approved-item"><strong data-testid="cases-approved-id">${c.id}</strong> ${c.title} <span class="tags">${tags(c)}</span>${
		c.path ? html` <code data-testid="cases-approved-path">${c.path}</code>` : null
	}</li>`;

const criteriaBlock = (criteria: unknown): SafeHtml | null => {
	const items = Array.isArray(criteria)
		? criteria.filter((c): c is Record<string, unknown> => isRecord(c) && typeof c['text'] === 'string')
		: [];
	if (items.length === 0) return null;
	return html`<details class="criteria" data-testid="cases-criteria"><summary>Acceptance criteria (${items.length})</summary><ul>${items.map(
		(c) => html`<li data-testid="cases-criterion"><code>${str(c['key'])}</code> ${str(c['text'])}</li>`,
	)}</ul></details>`;
};

const invalidFilesBlock = (files: unknown): SafeHtml | null => {
	const items = Array.isArray(files)
		? files.filter((f): f is Record<string, unknown> => isRecord(f) && typeof f['file'] === 'string')
		: [];
	if (items.length === 0) return null;
	return html`<section class="invalid" data-testid="cases-invalid-files"><h2>Invalid case files</h2><ul>${items.map(
		(f) => {
			const fields = Array.isArray(f['errors'])
				? f['errors'].filter(isRecord).map((e) => `${str(e['field'])} ${str(e['problem'])}`.trim())
				: [];
			return html`<li data-testid="cases-invalid-file"><code>${str(f['file'])}</code>${fields.length ? ` — ${fields.join(', ')}` : ''}</li>`;
		},
	)}</ul></section>`;
};

/** "40 of 200" when the full size is known and larger than the shown slice, else the shown count. */
const countText = (shown: number, total: number | undefined): string =>
	total !== undefined && total !== shown ? `${shown} of ${total}` : `${shown}`;

/**
 * The Cases view for a `qa_propose_cases` payload (REQ-002 c2). On a paged result (ADR-006) the lists hold only the
 * current page's slice; `lists` (`page_lists`) gives the full sizes. Every shown proposed case is actionable when the
 * payload names its `proposal_id` (a header key repeated on every page).
 */
export const renderCases = (data: CasesPayload, ui: CasesUi, lists: PageLists = {}): SafeHtml => {
	const proposed = proposedCasesOf(data);
	const approved = approvedCasesOf(data);
	const actionable = typeof data.proposal_id === 'string' && data.proposal_id !== '';
	const ref = str(data.requirement_ref);
	const proposedTotal = lists['proposed']?.total;
	const approvedTotal = lists['approved_cases']?.total;
	return html`<header class="cases-header"><h1>Test cases${ref ? html` for <code data-testid="cases-requirement-ref">${ref}</code>` : null}</h1><p data-testid="cases-counts">${countText(proposed.length, proposedTotal)} proposed, ${countText(approved.length, approvedTotal)} approved</p></header>${criteriaBlock(data.criteria)}<section class="proposed"><h2>Proposed (<span data-testid="cases-proposed-total">${proposedTotal ?? proposed.length}</span>)</h2>${
		proposed.length
			? html`<ul class="case-list" data-testid="cases-proposed-list">${proposed.map((c) => proposedItem(c, ui, actionable))}</ul>`
			: html`<p class="empty" data-testid="cases-proposed-empty">No proposed cases.</p>`
	}</section><section class="approved"><h2>Approved (<span data-testid="cases-approved-total">${approvedTotal ?? approved.length}</span>)</h2>${
		approved.length
			? html`<ul class="case-list" data-testid="cases-approved-list">${approved.map(approvedItem)}</ul>`
			: html`<p class="empty" data-testid="cases-approved-empty">No approved cases yet.</p>`
	}</section>${invalidFilesBlock(data.invalid_case_files)}`;
};

// ---------------------------------------------------------------------------------------------------------------
// Reviewable change (qa_submit_change / qa_resolve_change, design §6; REQ-003 c4, c5, c6)
// ---------------------------------------------------------------------------------------------------------------

export const RESOLVE_CHANGE_TOOL = 'qa_resolve_change';

export type ChangeDecision = 'accept' | 'reject';
export type ChangeStatus = 'pending' | 'accepted' | 'rejected';

export interface ChangeFileView {
	readonly path: string;
	/** `create` or `modify` per design §6; any other text is shown as given. */
	readonly action: string;
	/** Unified diff of the file against the project (empty when the result carried none). */
	readonly diff: string;
}

export interface ChangeView {
	readonly changeId: string;
	readonly purpose: string;
	readonly caseId: string;
	readonly files: readonly ChangeFileView[];
	readonly warnings: readonly string[];
	readonly status: ChangeStatus;
	/** Paths written on accept (relative to the project root); empty until then. */
	readonly written: readonly string[];
}

/** The parts of a `qa_submit_change` (or folded `qa_resolve_change`) payload the view reads. */
export interface ChangePayload {
	readonly change_id?: unknown;
	readonly purpose?: unknown;
	readonly case_id?: unknown;
	readonly files?: unknown;
	readonly warnings?: unknown;
	readonly status?: unknown;
	readonly written?: unknown;
}

/** View-local state of the change: the last failed resolve and a host note (e.g. a confirmation step). */
export interface ChangeUi {
	readonly error: string | undefined;
	readonly note: string | undefined;
}

export interface ChangeResolution {
	readonly status: 'accepted' | 'rejected';
	readonly written: readonly string[];
}

/** True for a `qa_submit_change` result: a string `change_id` and a `files` list. */
export const isChangePayload = (value: Record<string, unknown>): value is Record<string, unknown> & ChangePayload =>
	typeof value['change_id'] === 'string' && value['change_id'] !== '' && Array.isArray(value['files']);

/** The Cases view's guard: a propose-cases payload or a reviewable change. */
export const isCasesViewPayload = (
	value: Record<string, unknown>,
): value is Record<string, unknown> & CasesPayload & ChangePayload => isChangePayload(value) || isCasesPayload(value);

const toChangeFile = (item: unknown): ChangeFileView | null =>
	isRecord(item) && typeof item['path'] === 'string'
		? { path: item['path'], action: str(item['action']), diff: str(item['diff']) }
		: null;

/**
 * One warning line. The real tool sends the service's `HostWarning` (`path`, `line`, `reason`, `expression`) plus a
 * `message`: shown as `message (path:line)`. Other shapes fall back to `text`/`detail`/`reason` and `host`/`url`.
 */
const warningText = (item: unknown): string | null => {
	if (typeof item === 'string') return item === '' ? null : item;
	if (!isRecord(item)) return null;
	const message =
		str(item['message']) || str(item['text']) || str(item['detail']) || str(item['reason']) || str(item['kind']);
	if (!message) return null;
	const line = item['line'];
	const path = str(item['path']);
	const location = path && typeof line === 'number' && Number.isFinite(line) ? `${path}:${line}` : path;
	const subject = str(item['host']) || location || str(item['url']);
	return subject ? `${message} (${subject})` : message;
};

const writtenPaths = (value: unknown): string[] =>
	Array.isArray(value)
		? value
				.map((item) => (typeof item === 'string' ? item : isRecord(item) ? str(item['path']) : ''))
				.filter((path) => path !== '')
		: [];

const statusOf = (value: unknown): ChangeStatus | null => {
	switch (value) {
		case 'accept':
		case 'accepted':
			return 'accepted';
		case 'reject':
		case 'rejected':
			return 'rejected';
		case 'pending':
			return 'pending';
		default:
			return null;
	}
};

/** The change a payload holds, or null when it is not a reviewable change. */
export const changeOf = (data: ChangePayload): ChangeView | null => {
	if (!isChangePayload(data as Record<string, unknown>)) return null;
	return {
		changeId: data['change_id'] as string,
		purpose: str(data.purpose),
		caseId: str(data.case_id),
		files: listOf(data.files, toChangeFile),
		warnings: Array.isArray(data.warnings) ? data.warnings.map(warningText).filter((w): w is string => w !== null) : [],
		status: statusOf(data.status) ?? 'pending',
		written: writtenPaths(data.written),
	};
};

/** How a unified-diff line is shown. */
export type DiffLineKind = 'header' | 'hunk' | 'add' | 'del' | 'context';

export const diffLineKind = (line: string): DiffLineKind => {
	if (line.startsWith('+++ ') || line.startsWith('--- ') || line.startsWith('diff ') || line.startsWith('index ')) {
		return 'header';
	}
	if (line.startsWith('@@')) return 'hunk';
	if (line.startsWith('+')) return 'add';
	if (line.startsWith('-')) return 'del';
	return 'context';
};

/**
 * The `qa_resolve_change` request of an Accept or Reject click. The Accept click is the engineer's confirmation after
 * reviewing the diff, so accept carries `confirm: true` (without it the tool only returns a confirmation step and
 * writes nothing); reject needs no confirmation.
 */
export const resolveRequest = (changeId: string, decision: ChangeDecision): ToolRequest => ({
	name: RESOLVE_CHANGE_TOOL,
	arguments:
		decision === 'accept' ? { change_id: changeId, decision, confirm: true } : { change_id: changeId, decision },
});

/**
 * The resolution a `qa_resolve_change` result reports: its `status` (accepted or rejected), else inferred from the
 * decision sent when the result lists `written` paths (accept) or carries no status (reject). Null for anything else,
 * e.g. a confirmation step, so the change stays pending.
 */
export const resolutionOf = (content: Record<string, unknown>, decision?: ChangeDecision): ChangeResolution | null => {
	const status = statusOf(content['status']);
	const written = writtenPaths(content['written']);
	if (status === 'accepted') return { status, written };
	if (status === 'rejected') return { status, written: [] };
	if (status === null && content['status'] === undefined) {
		if (decision === 'accept' && Array.isArray(content['written'])) return { status: 'accepted', written };
		if (decision === 'reject' && content['change_id'] !== undefined) return { status: 'rejected', written: [] };
	}
	return null;
};

/** Guard for a resolve result (used with the shared `callTool`): it reports accepted or rejected. */
export const isResolveResult = (value: Record<string, unknown>): value is Record<string, unknown> => {
	const status = statusOf(value['status']);
	return status === 'accepted' || status === 'rejected';
};

/** The change payload after a resolution; files and warnings stay so the reviewed diff remains visible. */
export const applyResolution = <T extends ChangePayload>(data: T, resolution: ChangeResolution): T => ({
	...data,
	status: resolution.status,
	written: [...resolution.written],
});

const DIFF_STYLE: Record<DiffLineKind, string> = {
	header: 'color: var(--muted); font-weight: 600',
	hunk: 'color: var(--accent)',
	add: 'background: rgba(46, 160, 67, 0.18)',
	del: 'background: rgba(248, 81, 73, 0.18)',
	context: '',
};

const diffBlock = (diff: string): SafeHtml =>
	html`<pre class="diff" data-testid="cases-change-diff" style="overflow-x: auto; margin: 6px 0 0; padding: 6px; border: 1px solid var(--border); border-radius: 6px; background: var(--bg)"><code>${joinHtml(
		diff.split('\n').map((line) => {
			const kind = diffLineKind(line);
			return html`<span data-line="${kind}" style="${DIFF_STYLE[kind]}">${line}</span>`;
		}),
		'\n',
	)}</code></pre>`;

const changeFileItem = (file: ChangeFileView): SafeHtml =>
	html`<li class="case" data-path="${file.path}" data-testid="cases-change-file"><code data-testid="cases-change-path">${file.path}</code> <span class="tag" data-testid="cases-change-action">${file.action || 'change'}</span>${
		file.diff
			? diffBlock(file.diff)
			: html`<p class="empty" data-testid="cases-change-no-diff">No diff in the result.</p>`
	}</li>`;

const changeOutcome = (change: ChangeView): SafeHtml => {
	switch (change.status) {
		case 'accepted':
			return html`<section class="written" data-testid="cases-change-accepted"><h3>Accepted, written</h3>${
				change.written.length
					? html`<ul>${change.written.map((path) => html`<li><code data-testid="cases-written-path">${path}</code></li>`)}</ul>`
					: html`<p class="empty">The result listed no written path.</p>`
			}</section>`;
		case 'rejected':
			return html`<p data-testid="cases-change-discarded">Change discarded, nothing written.</p>`;
		default:
			return html`<p class="empty" data-testid="cases-change-pending">Nothing is written until you accept.</p><div class="actions"><button type="button" class="primary" data-action="accept" data-change-id="${change.changeId}" data-testid="cases-accept-btn">Accept</button><button type="button" data-action="reject" data-change-id="${change.changeId}" data-testid="cases-reject-btn">Reject</button></div>`;
	}
};

/**
 * A reviewable change (REQ-003 c4): every file with path, action and escaped unified diff, the warnings, and — while
 * pending — Accept and Reject (c6) calling `qa_resolve_change`. After accept the written paths (c5); after reject a
 * note that nothing was written. On a paged result `files` holds the current slice; `lists.files` gives the total.
 */
export const renderChange = (change: ChangeView, ui: ChangeUi, lists: PageLists = {}): SafeHtml => {
	const total = lists['files']?.total;
	return html`<section class="change" data-testid="cases-change" data-change-id="${change.changeId}"><header class="cases-header"><h1>Reviewable change${
		change.caseId ? html` for <code data-testid="cases-change-case">${change.caseId}</code>` : null
	}</h1><p data-testid="cases-change-count">${countText(change.files.length, total)} files</p></header>${
		change.warnings.length
			? html`<section class="warnings"><h2>Warnings</h2><ul>${change.warnings.map(
					(w) => html`<li class="case-error" data-testid="cases-change-warning">${w}</li>`,
				)}</ul></section>`
			: null
	}<ul class="case-list" data-testid="cases-change-files">${change.files.map(changeFileItem)}</ul>${
		ui.note ? html`<p data-testid="cases-change-note">${ui.note}</p>` : null
	}${ui.error ? html`<p class="case-error" role="alert" data-testid="cases-change-error">${ui.error}</p>` : null}${changeOutcome(change)}</section>`;
};

/** The Cases view body: a reviewable change when the payload is one, else the proposed and approved cases. */
export const renderCasesView = (
	data: CasesPayload & ChangePayload,
	ui: CasesUi,
	changeUi: ChangeUi,
	lists: PageLists = {},
): SafeHtml => {
	const change = changeOf(data);
	return change ? renderChange(change, changeUi, lists) : renderCases(data, ui, lists);
};
