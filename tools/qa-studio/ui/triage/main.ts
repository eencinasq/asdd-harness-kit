/// <reference lib="dom" />
/**
 * Triage view entry (TASK-100, C09; REQ-004 c3, c4, c5, c9). Renders each `qa_triage` result through ui/shared, polls
 * a running read (`qa_triage` with `run_id`), runs the group actions (`qa_triage_action`) and resolves reviewable
 * changes (`qa_resolve_change`). Action outcomes, resolutions, errors and the mark-flaky case selection (checkboxes;
 * mark-flaky sends the checked IDs as `case_ids`, TL sess-qa-studio-358) are view state kept here and rendered under
 * their group by the pure, escaping helpers of `./render.ts`; a result for another `triage_id` clears them.
 */
import { startView, type ViewRuntime } from '../shared/app.ts';
import type { DataModel } from '../shared/render.ts';
import {
	type ActionOutcome,
	actionOutcomeOf,
	actionRequest,
	type ChangeDecision,
	CONFIRMATION_PENDING_TEXT,
	failureText,
	flakyCaseIds,
	flakyHintOf,
	flakySelectionOf,
	isAnyResult,
	isConfirmationStep,
	isTriageAction,
	isTriagePayload,
	linkedCasesOf,
	normalizeTriage,
	pollRequest,
	type Resolution,
	renderTriage,
	resolutionOf,
	resolveRequest,
	type TriagePayload,
} from './render.ts';

type Payload = Record<string, unknown> & TriagePayload;

const root = document.getElementById('app');
if (!root) throw new Error('triage.html: missing #app');

const outcomes = new Map<string, ActionOutcome>();
const resolutions = new Map<string, Resolution>();
const errors = new Map<string, string>();
const selections = new Map<string, Set<string>>();
let summary = '';
let shownTriageId: string | null = null;

const triageIdOf = (data: Record<string, unknown>): string => {
	const id = data['triage_id'] ?? data['triageId'];
	return typeof id === 'string' ? id : '';
};

const rerender = (runtime: ViewRuntime<Payload>, data: Payload, text = summary): void => {
	runtime.show({ content: text ? [{ type: 'text', text }] : [], structuredContent: data });
};

const currentData = (runtime: ViewRuntime<Payload>): DataModel<Payload> | null => {
	const model = runtime.current();
	return model?.kind === 'data' ? model : null;
};

const runAction = async (runtime: ViewRuntime<Payload>, groupId: string, action: string): Promise<void> => {
	const model = currentData(runtime);
	const triageId = model ? triageIdOf(model.data) : '';
	if (!model || !triageId || !isTriageAction(action)) return;
	let caseIds: string[] | undefined;
	if (action === 'mark_flaky') {
		const group = normalizeTriage(model.data, model).groups.find((g) => g.groupId === groupId);
		const linked = group ? linkedCasesOf(group) : [];
		const selected = flakySelectionOf(groupId, linked, { selections });
		if (flakyHintOf(linked, selected)) return;
		caseIds = flakyCaseIds(linked, selected);
	}
	const request = actionRequest(triageId, groupId, action, caseIds);
	const outcome = await runtime.callTool(request.name, request.arguments, isAnyResult);
	if (outcome.kind === 'data') {
		outcomes.set(groupId, actionOutcomeOf(action, outcome.data));
		errors.delete(groupId);
	} else if (outcome.kind === 'summary' && outcome.summary) {
		// Text-only answer: show it as the action's text.
		outcomes.set(
			groupId,
			action === 'report_bug' ? { action, text: outcome.summary } : { action: 'text', text: outcome.summary },
		);
		errors.delete(groupId);
	} else {
		errors.set(groupId, failureText(outcome));
	}
	rerender(runtime, currentData(runtime)?.data ?? model.data);
};

const resolve = async (
	runtime: ViewRuntime<Payload>,
	groupId: string,
	changeId: string,
	decision: ChangeDecision,
): Promise<void> => {
	const model = currentData(runtime);
	if (!model) return;
	const request = resolveRequest(changeId, decision);
	const outcome = await runtime.callTool(request.name, request.arguments, isAnyResult);
	const resolution = outcome.kind === 'data' ? resolutionOf(outcome.data) : null;
	if (resolution) {
		resolutions.set(changeId, resolution);
		errors.delete(groupId);
	} else if (outcome.kind === 'data' && isConfirmationStep(outcome.data)) {
		// Nothing written: the change stays pending and its Accept and Reject buttons stay.
		errors.set(groupId, CONFIRMATION_PENDING_TEXT);
	} else {
		errors.set(groupId, failureText(outcome));
	}
	rerender(runtime, currentData(runtime)?.data ?? model.data);
};

const poll = async (runtime: ViewRuntime<Payload>, runId: string): Promise<void> => {
	const request = pollRequest(runId);
	const outcome = await runtime.callTool(request.name, request.arguments, isTriagePayload);
	if (outcome.kind === 'data') rerender(runtime, outcome.data, outcome.summary);
};

const runtime = await startView<Payload>({
	name: 'QA Studio Triage',
	root,
	isPayload: isTriagePayload,
	renderData: (data, model) => {
		if (model.summary) summary = model.summary;
		const triageId = triageIdOf(data);
		if (triageId !== shownTriageId) {
			outcomes.clear();
			resolutions.clear();
			errors.clear();
			selections.clear();
			shownTriageId = triageId;
		}
		return renderTriage(data, { outcomes, resolutions, errors, selections }, model);
	},
});

const busy = (button: HTMLButtonElement, work: Promise<void>): void => {
	button.disabled = true;
	button.setAttribute('aria-busy', 'true');
	void work.finally(() => {
		// The button is replaced on re-render; restore it when the view stayed as it was.
		button.disabled = false;
		button.removeAttribute('aria-busy');
	});
};

root.addEventListener('click', (event) => {
	const button = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>('button');
	if (!button || button.disabled) return;
	const { action, groupId, decision, changeId, runId } = button.dataset;
	if (runId && button.dataset['testid'] === 'triage-poll-btn') {
		busy(button, poll(runtime, runId));
		return;
	}
	if (action && groupId) {
		busy(button, runAction(runtime, groupId, action));
		return;
	}
	if ((decision === 'accept' || decision === 'reject') && changeId) {
		const group = button.closest<HTMLElement>('[data-testid="triage-group"]')?.dataset['groupId'] ?? '';
		busy(button, resolve(runtime, group, changeId, decision));
	}
});

root.addEventListener('change', (event) => {
	const box = event.target as HTMLInputElement | null;
	if (box?.dataset['testid'] !== 'triage-flaky-case') return;
	const { groupId, caseId } = box.dataset;
	const model = currentData(runtime);
	if (!groupId || !caseId || !model) return;
	if (!selections.has(groupId)) {
		const group = normalizeTriage(model.data, model).groups.find((g) => g.groupId === groupId);
		const linked = group ? linkedCasesOf(group) : [];
		selections.set(groupId, new Set(flakySelectionOf(groupId, linked, { selections })));
	}
	const selected = selections.get(groupId);
	if (box.checked) selected?.add(caseId);
	else selected?.delete(caseId);
	rerender(runtime, model.data);
});
