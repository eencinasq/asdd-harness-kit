/// <reference lib="dom" />
/**
 * Cases view entry (C09 Cases; REQ-002 c2). Renders the `qa_propose_cases` result, lets the engineer edit a proposed
 * case (`qa_edit_proposed_case`, app only) and approve it (`qa_approve_case`). After each call the view shows the
 * state the server returned: the edited case replaces its copy; after an approval the returned proposed list (page 1
 * of the approval result when it is paged, with its pager) replaces the shown slice and the approved case joins the
 * approved list. Each page holds only its slice of the lists (ADR-006); totals come from `page_lists`. Markup comes only from the pure, escaping helpers in `./render.ts`.
 *
 * A `qa_submit_change` result (REQ-003 c4) renders as a reviewable change: files with action and unified diff, the
 * warnings, and Accept / Reject calling `qa_resolve_change` (c6). Nothing is written before accept; the view only
 * shows what the server reports: the written paths after accept, "nothing written" after reject. A result without a
 * status of accepted or rejected (e.g. a `status: pending` confirmation step) leaves the change pending and shows its text
 * as a note. The Accept click is the engineer's confirmation, so its request carries `confirm: true`.
 */
import { startView, type ViewRuntime } from '../shared/app.ts';
import type { DataModel } from '../shared/render.ts';
import {
	applyApproval,
	applyEdit,
	applyResolution,
	approvedOf,
	approveRequest,
	CASE_FIELDS,
	type CasesPayload,
	type ChangeDecision,
	type ChangePayload,
	type ChangeUi,
	editedCaseOf,
	editRequest,
	failureText,
	isApproveResult,
	isCasesViewPayload,
	isEditResult,
	proposedCasesOf,
	readEdits,
	renderCasesView,
	resolutionOf,
	resolveRequest,
} from './render.ts';

type Payload = Record<string, unknown> & CasesPayload & ChangePayload;

const root = document.getElementById('app');
if (!root) throw new Error('cases.html: missing #app');

const editing = new Set<string>();
const errors = new Map<string, string>();
let summary = '';
/** Error and note of the last resolve call, for the change they belong to. */
let changeState: { readonly changeId: string } & ChangeUi = { changeId: '', error: undefined, note: undefined };

/** Re-renders `data` as the current result, keeping the text summary of the original result. */
const rerender = (runtime: ViewRuntime<Payload>, data: Payload): void => {
	runtime.show({ content: summary ? [{ type: 'text', text: summary }] : [], structuredContent: data });
};

const currentData = (runtime: ViewRuntime<Payload>): DataModel<Payload> | null => {
	const model = runtime.current();
	return model?.kind === 'data' ? model : null;
};

/** The text of every edit control of the case `key`, by field. */
const formValues = (key: string): Record<string, string> | null => {
	const form = Array.from(root.querySelectorAll<HTMLFormElement>('form[data-testid="cases-form"]')).find(
		(f) => f.dataset['key'] === key,
	);
	if (!form) return null;
	const values: Record<string, string> = {};
	for (const field of CASE_FIELDS) {
		const control = form.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
			`[data-field="${field}"]`,
		);
		if (control) values[field] = control.value;
	}
	return values;
};

const pendingEdits = (data: Payload, key: string): Record<string, unknown> => {
	const current = proposedCasesOf(data).find((c) => c.key === key);
	const values = formValues(key);
	return current && values ? readEdits(current, values) : {};
};

const save = async (runtime: ViewRuntime<Payload>, model: DataModel<Payload>, key: string): Promise<void> => {
	const proposalId = model.data.proposal_id;
	if (typeof proposalId !== 'string') return;
	const fields = pendingEdits(model.data, key);
	if (Object.keys(fields).length === 0) {
		editing.delete(key);
		errors.delete(key);
		rerender(runtime, model.data);
		return;
	}
	const request = editRequest(proposalId, key, fields);
	const outcome = await runtime.callTool(request.name, request.arguments, isEditResult);
	const edited = outcome.kind === 'data' ? editedCaseOf(outcome.data) : null;
	const latest = currentData(runtime)?.data ?? model.data;
	if (!edited) {
		errors.set(key, failureText(outcome));
		rerender(runtime, latest);
		return;
	}
	editing.delete(key);
	errors.delete(key);
	rerender(runtime, applyEdit(latest, edited));
};

const approve = async (runtime: ViewRuntime<Payload>, model: DataModel<Payload>, key: string): Promise<void> => {
	const proposalId = model.data.proposal_id;
	if (typeof proposalId !== 'string') return;
	const edits = editing.has(key) ? pendingEdits(model.data, key) : undefined;
	const request = approveRequest(proposalId, key, edits);
	const outcome = await runtime.callTool(request.name, request.arguments, isApproveResult);
	const approved = outcome.kind === 'data' ? approvedOf(outcome.data) : null;
	const latest = currentData(runtime)?.data ?? model.data;
	if (!approved || outcome.kind !== 'data') {
		errors.set(key, failureText(outcome));
		rerender(runtime, latest);
		return;
	}
	editing.delete(key);
	errors.delete(key);
	rerender(runtime, applyApproval(latest, key, approved, outcome.data));
};

const resolve = async (
	runtime: ViewRuntime<Payload>,
	model: DataModel<Payload>,
	changeId: string,
	decision: ChangeDecision,
): Promise<void> => {
	const request = resolveRequest(changeId, decision);
	const outcome = await runtime.callTool(
		request.name,
		request.arguments,
		(value): value is Record<string, unknown> => resolutionOf(value, decision) !== null,
	);
	const latest = currentData(runtime)?.data ?? model.data;
	const resolution = outcome.kind === 'data' ? resolutionOf(outcome.data, decision) : null;
	if (resolution) {
		changeState = { changeId, error: undefined, note: undefined };
		rerender(runtime, applyResolution(latest, resolution));
		return;
	}
	changeState =
		outcome.kind === 'summary' && outcome.summary
			? { changeId, error: undefined, note: outcome.summary }
			: { changeId, error: failureText(outcome), note: undefined };
	rerender(runtime, latest);
};

const runtime = await startView<Payload>({
	name: 'QA Studio Cases',
	root,
	isPayload: isCasesViewPayload,
	renderData: (data, model) => {
		if (model.summary) summary = model.summary;
		const changeUi: ChangeUi =
			changeState.changeId === data.change_id ? changeState : { error: undefined, note: undefined };
		return renderCasesView(data, { editing, errors }, changeUi, model.lists);
	},
});

const busy = (button: HTMLButtonElement, run: () => Promise<void>): void => {
	button.disabled = true;
	button.setAttribute('aria-busy', 'true');
	void run().finally(() => {
		// The button is replaced on re-render; restore it when the view stayed as it was.
		button.disabled = false;
		button.removeAttribute('aria-busy');
	});
};

root.addEventListener('click', (event) => {
	const button = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>('button[data-action]');
	const model = currentData(runtime);
	if (!button || button.disabled || !model) return;
	const action = button.dataset['action'];
	const changeId = button.dataset['changeId'];
	if ((action === 'accept' || action === 'reject') && changeId) {
		busy(button, () => resolve(runtime, model, changeId, action));
		return;
	}
	const key = button.dataset['key'];
	if (key === undefined) return;
	switch (action) {
		case 'edit':
			editing.add(key);
			errors.delete(key);
			rerender(runtime, model.data);
			return;
		case 'cancel':
			editing.delete(key);
			errors.delete(key);
			rerender(runtime, model.data);
			return;
		case 'save':
		case 'approve': {
			const run = action === 'save' ? save : approve;
			busy(button, () => run(runtime, model, key));
			return;
		}
	}
});
