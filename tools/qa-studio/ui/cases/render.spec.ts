import 'reflect-metadata';

import assert from 'node:assert/strict';
import { cp, mkdtemp, realpath, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { NodeProjectFs } from '../../src/adapters/node-project-fs.ts';
import { parseYaml } from '../../src/adapters/yaml-codec.ts';
import { EDITABLE_CASE_FIELDS } from '../../src/application/case-proposal.service.ts';
import { loadProjectContext } from '../../src/application/project-context.ts';
import { SessionStore } from '../../src/application/session-store.ts';
import { createRedactor } from '../../src/domain/redaction.ts';
import { AutomationTools, createAutomationServices } from '../../src/mcp/automation.tools.ts';
import { type PresentedResult, ResultPresenter } from '../../src/mcp/result-presenter.ts';
import { renderView, toViewModel } from '../shared/render.ts';
import {
	APPROVE_CASE_TOOL,
	applyApproval,
	applyEdit,
	applyResolution,
	approvedCasesOf,
	approvedOf,
	approveRequest,
	CASE_FIELDS,
	type CasesPayload,
	changeOf,
	diffLineKind,
	EDIT_CASE_TOOL,
	editedCaseOf,
	editRequest,
	failureText,
	fieldText,
	isCasesPayload,
	isCasesViewPayload,
	isChangePayload,
	isResolveResult,
	parseFieldText,
	proposedCasesOf,
	RESOLVE_CHANGE_TOOL,
	readEdits,
	renderCases,
	renderCasesView,
	renderChange,
	resolutionOf,
	resolveRequest,
} from './render.ts';

const proposedCase = (key: string, overrides: Record<string, unknown> = {}) => ({
	key,
	status: 'proposed',
	requirement_ref: 'REQ-002',
	title: `Title ${key}`,
	kind: 'positive',
	type: 'web',
	priority: 'high',
	preconditions: 'Logged in',
	steps: ['Open the page', 'Click save'],
	expected: ['Saved', 'Toast shown'],
	...overrides,
});

const approvedCase = (id: string, overrides: Record<string, unknown> = {}) => ({
	id,
	title: `Approved ${id}`,
	requirement_ref: 'REQ-002',
	kind: 'negative',
	type: 'API',
	priority: 'low',
	preconditions: 'None',
	steps: ['Call'],
	expected: 'Rejected',
	status: 'approved',
	...overrides,
});

const payload = (): CasesPayload & Record<string, unknown> => ({
	requirement_ref: 'REQ-002',
	requirement_ref_source: 'argument',
	criteria: [{ key: 'c1', text: 'Users can save' }],
	approved_cases: [approvedCase('TC-001')],
	invalid_case_files: [],
	proposal_id: 'prop-1',
	proposed: [proposedCase('P1'), proposedCase('P2')],
	project: '/repo',
	result_id: 'r1',
	page: 1,
	pages: 1,
	outcome: 'ok',
});

const noUi = { editing: new Set<string>(), errors: new Map<string, string>() };

describe('cases view: payload', () => {
	test('REQ-002 c2: CASE_FIELDS lists exactly the editable fields of the proposal service', () => {
		assert.deepEqual([...CASE_FIELDS], [...EDITABLE_CASE_FIELDS]);
	});

	test('REQ-002 c1: the guard accepts a qa_propose_cases result and rejects other payloads', () => {
		assert.equal(isCasesPayload(payload()), true);
		assert.equal(isCasesPayload({ approved_cases: [] }), true);
		assert.equal(isCasesPayload({ rows: [] }), false);
		assert.equal(isCasesPayload({ proposed: 'x' }), false);
	});

	test('REQ-002 c1: proposed and approved cases are read tolerantly, malformed items skipped', () => {
		const data = {
			proposed: [proposedCase('P1'), null, { key: 5 }, { key: 'P3' }],
			approved_cases: [approvedCase('TC-002'), { title: 'no id' }, 'x'],
		};
		const proposed = proposedCasesOf(data);
		assert.deepEqual(
			proposed.map((c) => c.key),
			['P1', 'P3'],
		);
		assert.equal(proposed[1]?.title, '');
		assert.deepEqual(proposed[1]?.steps, []);
		assert.deepEqual(
			approvedCasesOf(data).map((c) => c.id),
			['TC-002'],
		);
		assert.deepEqual(proposedCasesOf({ approved_cases: [] }), []);
	});
});

describe('cases view: rendering', () => {
	test('REQ-002 c2: each proposed case shows its fields, an Edit button and an Approve button', () => {
		const out = renderCases(payload(), noUi).html;
		assert.equal(out.match(/data-testid="cases-proposed-item"/g)?.length, 2);
		assert.equal(out.match(/data-testid="cases-edit-btn"/g)?.length, 2);
		assert.equal(out.match(/data-testid="cases-approve-btn"/g)?.length, 2);
		assert.match(out, /data-key="P1"/);
		assert.match(out, /Title P1/);
		assert.match(out, /Open the page/);
		assert.doesNotMatch(out, /cases-save-btn/);
	});

	test('REQ-002 c2: an edited case shows an input for every editable field and a Save button', () => {
		const out = renderCases(payload(), { editing: new Set(['P1']), errors: new Map() }).html;
		for (const field of CASE_FIELDS) {
			assert.equal(out.match(new RegExp(`data-testid="cases-field-${field}"`, 'g'))?.length, 1, field);
		}
		assert.equal(out.match(/data-testid="cases-save-btn"/g)?.length, 1);
		assert.match(out, /<textarea[^>]*data-testid="cases-field-steps"[^>]*>Open the page\nClick save<\/textarea>/);
		assert.match(out, /<option value="positive" selected>positive<\/option>/);
	});

	test('REQ-002 c2: approved case ids are shown for reference', () => {
		const out = renderCases(payload(), noUi).html;
		assert.equal(out.match(/data-testid="cases-approved-item"/g)?.length, 1);
		assert.match(out, /TC-001/);
		assert.match(out, /Approved TC-001/);
	});

	test('REQ-002 c2: a failed edit or approval is shown on its case', () => {
		const out = renderCases(payload(), { editing: new Set(), errors: new Map([['P2', 'PROPOSAL_INVALID: bad']]) }).html;
		assert.equal(out.match(/data-testid="cases-error"/g)?.length, 1);
		assert.match(out, /PROPOSAL_INVALID: bad/);
	});

	test('REQ-002 c2: no approve control without a proposal id', () => {
		const data = { ...payload(), proposal_id: undefined };
		const out = renderCases(data, noUi).html;
		assert.doesNotMatch(out, /cases-approve-btn/);
		assert.doesNotMatch(out, /cases-edit-btn/);
	});

	test('REQ-002 c2: empty lists say so', () => {
		const out = renderCases({ requirement_ref: 'REQ-002', approved_cases: [] }, noUi).html;
		assert.match(out, /data-testid="cases-proposed-empty"/);
		assert.match(out, /data-testid="cases-approved-empty"/);
	});

	test('REQ-002 c2: every value is escaped', () => {
		const evil = '<img src=x onerror=alert(1)>"';
		const data = {
			...payload(),
			requirement_ref: evil,
			proposed: [proposedCase(evil, { title: evil, steps: [evil] })],
			approved_cases: [approvedCase(evil, { title: evil })],
		};
		const out = renderCases(data, { editing: new Set([evil]), errors: new Map([[evil, evil]]) }).html;
		assert.doesNotMatch(out, /<img/);
		assert.match(out, /&lt;img src=x onerror=alert\(1\)&gt;&quot;/);
	});

	test('REQ-006 c1: a result without the cases payload falls back to the text summary', () => {
		const model = toViewModel(
			{ content: [{ type: 'text', text: 'TC-001 approved' }], structuredContent: { other: 1 } },
			isCasesPayload,
		);
		const out = renderView(model, (data) => renderCases(data, noUi)).html;
		assert.match(out, /data-testid="view-summary"/);
		assert.match(out, /TC-001 approved/);
	});

	test('REQ-006 c2: a paged result shows the shared pager after the cases', () => {
		const model = toViewModel({ content: [], structuredContent: { ...payload(), page: 1, pages: 3 } }, isCasesPayload);
		const out = renderView(model, (data) => renderCases(data, noUi)).html;
		assert.match(out, /cases-proposed-item[\s\S]*data-testid="view-next-page-btn"/);
	});
});

const pagedPayload = (): CasesPayload & Record<string, unknown> => ({
	...payload(),
	proposed: Array.from({ length: 40 }, (_, i) => proposedCase(`P${41 + i}`)),
	result_id: 'r1',
	page: 2,
	pages: 5,
	page_lists: { proposed: { total: 200 }, approved_cases: { total: 3 } },
});

const renderPaged = (structuredContent: Record<string, unknown>): string => {
	const model = toViewModel({ content: [], structuredContent }, isCasesPayload);
	return renderView(model, (data, m) => renderCases(data, noUi, m.lists)).html;
};

describe('cases view: paged results (ADR-006)', () => {
	test('REQ-002 c2: page 2 renders its 40 proposed cases, the totals and actionable buttons', () => {
		const out = renderPaged(pagedPayload());
		assert.equal(out.match(/data-testid="cases-proposed-item"/g)?.length, 40);
		assert.equal(out.match(/data-testid="cases-approve-btn"/g)?.length, 40);
		assert.equal(out.match(/data-testid="cases-edit-btn"/g)?.length, 40);
		assert.match(out, /data-testid="cases-counts">40 of 200 proposed, 1 of 3 approved</);
		assert.match(out, /data-testid="cases-proposed-total">200</);
		assert.match(out, /data-testid="view-page-indicator">Page 2 of 5</);
		assert.match(out, /data-testid="view-next-page-btn"/);
	});

	test('REQ-002 c2: without page_lists the counts are the shown lists', () => {
		const out = renderCases(payload(), noUi).html;
		assert.match(out, /data-testid="cases-counts">2 proposed, 1 approved</);
	});

	test('REQ-006 c2: a paged approval result replaces the shown slice with its page 1 and keeps the pager', () => {
		const result = {
			stage: 'approved',
			id: 'TC-009',
			path: 'qa/cases/REQ-002/TC-009.yaml',
			case: approvedCase('TC-009'),
			proposal_id: 'prop-1',
			proposed: Array.from({ length: 40 }, (_, i) => proposedCase(`Q${i}`)),
			proposal_open: true,
			project: '/repo',
			result_id: 'r2',
			page: 1,
			pages: 5,
			page_lists: { proposed: { total: 199 } },
			outcome: 'ok',
		};
		const next = applyApproval(pagedPayload(), 'P41', approvedOf(result)!, result);
		assert.equal(next['result_id'], 'r2');
		assert.equal(next['page'], 1);
		assert.equal(next['pages'], 5);
		assert.equal(next.proposal_id, 'prop-1');
		assert.deepEqual(next['page_lists'], { proposed: { total: 199 }, approved_cases: { total: 4 } });
		const out = renderPaged(next);
		assert.equal(out.match(/data-testid="cases-proposed-item"/g)?.length, 40);
		assert.match(out, /data-key="Q0"/);
		assert.doesNotMatch(out, /data-key="P42"/);
		assert.match(out, /TC-009/);
		assert.match(out, /40 of 199 proposed, 2 of 4 approved/);
		assert.match(out, /data-testid="view-page-indicator">Page 1 of 5</);
		assert.match(out, /data-testid="view-next-page-btn"/);
	});

	test('REQ-002 c2: an approval without a returned list keeps the page and adjusts the totals', () => {
		const result = { id: 'TC-010', path: 'p', removal_error: 'gone' };
		const next = applyApproval(pagedPayload(), 'P41', approvedOf(result)!, result);
		assert.equal(next['result_id'], 'r1');
		assert.equal(next['page'], 2);
		assert.deepEqual(next['page_lists'], { proposed: { total: 199 }, approved_cases: { total: 4 } });
		assert.equal(proposedCasesOf(next).length, 39);
	});

	test('REQ-002 c2: a one-page approval result drops the old paging envelope', () => {
		const result = { id: 'TC-011', case: approvedCase('TC-011'), proposed: [proposedCase('Z1')] };
		const next = applyApproval(pagedPayload(), 'P41', approvedOf(result)!, result);
		assert.equal(next['result_id'], undefined);
		assert.equal(next['pages'], undefined);
		assert.deepEqual(next['page_lists'], { approved_cases: { total: 4 } });
		const out = renderPaged(next);
		assert.doesNotMatch(out, /view-pager/);
		assert.match(out, /1 proposed, 2 of 4 approved/);
	});
});

describe('cases view: field text and edits', () => {
	test('REQ-002 c2: field text round-trips lists as lines', () => {
		assert.equal(fieldText(['a', 'b']), 'a\nb');
		assert.equal(fieldText('x'), 'x');
		assert.equal(fieldText(undefined), '');
		assert.deepEqual(parseFieldText('steps', ' a \n\n b '), ['a', 'b']);
		assert.equal(parseFieldText('expected', 'one'), 'one');
		assert.deepEqual(parseFieldText('expected', 'one\ntwo'), ['one', 'two']);
		assert.deepEqual(parseFieldText('credentials', 'API_TOKEN, USER_PW\nX'), ['API_TOKEN', 'USER_PW', 'X']);
		assert.equal(parseFieldText('title', '  T  '), 'T');
	});

	test('REQ-002 c2: readEdits returns only the changed fields', () => {
		const current = proposedCasesOf({ proposed: [proposedCase('P1')] })[0];
		assert.ok(current);
		const values = Object.fromEntries(CASE_FIELDS.map((f) => [f, fieldText(current[f])]));
		assert.deepEqual(readEdits(current, values), {});
		const edits = readEdits(current, { ...values, title: 'New', steps: 'One\nTwo\nThree', credentials: 'TOKEN' });
		assert.deepEqual(edits, { title: 'New', steps: ['One', 'Two', 'Three'], credentials: ['TOKEN'] });
	});

	test('REQ-002 c2: edit and approve requests carry proposal_id, key and the changes', () => {
		assert.deepEqual(editRequest('prop-1', 'P1', { title: 'New' }), {
			name: EDIT_CASE_TOOL,
			arguments: { proposal_id: 'prop-1', key: 'P1', fields: { title: 'New' } },
		});
		assert.equal(EDIT_CASE_TOOL, 'qa_edit_proposed_case');
		assert.deepEqual(approveRequest('prop-1', 'P1'), {
			name: APPROVE_CASE_TOOL,
			arguments: { proposal_id: 'prop-1', key: 'P1' },
		});
		assert.deepEqual(approveRequest('prop-1', 'P1', { title: 'X' }).arguments, {
			proposal_id: 'prop-1',
			key: 'P1',
			edits: { title: 'X' },
		});
		assert.deepEqual(approveRequest('prop-1', 'P1', {}).arguments, { proposal_id: 'prop-1', key: 'P1' });
		assert.equal(APPROVE_CASE_TOOL, 'qa_approve_case');
	});
});

describe('cases view: returned state', () => {
	test('REQ-002 c2: an edit result replaces the proposed case with the server copy', () => {
		const edited = { ...proposedCase('P1', { title: 'Edited' }), project: '/repo', result_id: 'e', page: 1, pages: 1 };
		const parsed = editedCaseOf(edited);
		assert.equal(parsed?.title, 'Edited');
		assert.equal(editedCaseOf({ case: proposedCase('P2') })?.key, 'P2');
		assert.equal(editedCaseOf({ other: 1 }), null);
		const next = applyEdit(payload(), parsed!);
		assert.deepEqual(
			proposedCasesOf(next).map((c) => c.title),
			['Edited', 'Title P2'],
		);
		assert.equal(next['result_id'], 'r1');
	});

	test('REQ-002 c2: after an approval the case leaves the proposed list and its id is shown as approved', () => {
		const result = {
			id: 'TC-007',
			path: 'qa/cases/REQ-002/TC-007.yaml',
			requirement_ref: 'REQ-002',
			case: approvedCase('TC-007', { title: 'Title P1' }),
			project: '/repo',
		};
		const approved = approvedOf(result);
		assert.equal(approved?.id, 'TC-007');
		assert.equal(approvedOf({ path: 'x' }), null);
		const next = applyApproval(payload(), 'P1', approved!, result);
		assert.deepEqual(
			proposedCasesOf(next).map((c) => c.key),
			['P2'],
		);
		assert.deepEqual(
			approvedCasesOf(next).map((c) => c.id),
			['TC-001', 'TC-007'],
		);
		const out = renderCases(next, noUi).html;
		assert.match(out, /TC-007/);
		assert.equal(out.match(/data-testid="cases-proposed-item"/g)?.length, 1);
	});

	test('REQ-002 c2: a returned proposed list is the state the view shows', () => {
		const result = { id: 'TC-008', case: approvedCase('TC-008'), proposed: [proposedCase('P9')] };
		const next = applyApproval(payload(), 'P1', approvedOf(result)!, result);
		assert.deepEqual(
			proposedCasesOf(next).map((c) => c.key),
			['P9'],
		);
	});

	test('REQ-002 c2: an approval without a case body still lists the id once', () => {
		const result = { id: 'TC-001', path: 'p' };
		const next = applyApproval(payload(), 'P1', approvedOf(result)!, result);
		assert.deepEqual(
			approvedCasesOf(next).map((c) => c.id),
			['TC-001'],
		);
	});

	test('REQ-002 c2: failures are described with code, message and named items', () => {
		assert.equal(failureText({ kind: 'error', message: 'boom' }), 'boom');
		assert.equal(
			failureText({
				kind: 'refusal',
				outcome: 'refused',
				code: 'CREDENTIAL_LITERAL',
				message: 'A literal.',
				named: ['steps (P1)'],
				summary: '',
			}),
			'CREDENTIAL_LITERAL: A literal. (steps (P1))',
		);
	});
});

// ---------------------------------------------------------------------------------------------------------------
// Reviewable change (qa_submit_change / qa_resolve_change, design §6; REQ-003 c4, c6)
// ---------------------------------------------------------------------------------------------------------------

const DIFF = [
	'--- a/tests/save.spec.ts',
	'+++ b/tests/save.spec.ts',
	'@@ -1,2 +1,2 @@',
	' import { test } from "@playwright/test";',
	'-test("old <b>", () => {});',
	'+test("TC-001 <script>alert(1)</script>", () => {});',
].join('\n');

const changePayload = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
	change_id: 'chg-1',
	purpose: 'automate',
	case_id: 'TC-001',
	files: [
		{ path: 'tests/save.spec.ts', action: 'modify', diff: DIFF },
		{ path: 'tests/new.spec.ts', action: 'create', diff: '+++ b/tests/new.spec.ts\n+test("TC-001", () => {});' },
	],
	warnings: ['Dynamic URL in tests/save.spec.ts', { message: 'Unreviewed host', host: 'api.example.test' }],
	project: '/repo',
	result_id: 'r9',
	page: 1,
	pages: 1,
	outcome: 'ok',
	...overrides,
});

const noChangeUi = { error: undefined, note: undefined };

describe('cases view: reviewable change', () => {
	test('REQ-003 c4: the guard accepts a qa_submit_change result and keeps the propose-cases payloads', () => {
		assert.equal(isChangePayload(changePayload()), true);
		assert.equal(isChangePayload({ change_id: 'x' }), false);
		assert.equal(isChangePayload({ change_id: 3, files: [] }), false);
		assert.equal(isChangePayload(payload()), false);
		assert.equal(isCasesViewPayload(changePayload()), true);
		assert.equal(isCasesViewPayload(payload()), true);
		assert.equal(isCasesViewPayload({ rows: [] }), false);
	});

	test('REQ-003 c4: files and warnings are read tolerantly, malformed entries skipped', () => {
		const change = changeOf(
			changePayload({
				files: [
					{ path: 'a.spec.ts', diff: 5 },
					{ action: 'create' },
					'x',
					{ path: 'b.bru', action: 'create', diff: '+x' },
				],
				warnings: ['w1', 7, { text: 'w2', path: 'b.bru' }, {}],
			}),
		);
		assert.ok(change);
		assert.deepEqual(
			change.files.map((f) => [f.path, f.action, f.diff]),
			[
				['a.spec.ts', '', ''],
				['b.bru', 'create', '+x'],
			],
		);
		assert.deepEqual(change.warnings, ['w1', 'w2 (b.bru)']);
		assert.equal(change.status, 'pending');
		assert.equal(changeOf({ files: [] }), null);
	});

	test('REQ-003 c4: diff lines are classified as added, removed, hunk, header or context', () => {
		assert.equal(diffLineKind('+++ b/x'), 'header');
		assert.equal(diffLineKind('--- a/x'), 'header');
		assert.equal(diffLineKind('@@ -1 +1 @@'), 'hunk');
		assert.equal(diffLineKind('+added'), 'add');
		assert.equal(diffLineKind('-removed'), 'del');
		assert.equal(diffLineKind(' same'), 'context');
	});

	test('REQ-003 c4: a pending change shows each file path, action and escaped diff before any write', () => {
		const out = renderChange(changeOf(changePayload())!, noChangeUi).html;
		assert.equal(out.match(/data-testid="cases-change"/g)?.length, 1);
		assert.equal(out.match(/data-testid="cases-change-file"/g)?.length, 2);
		assert.equal(out.match(/data-testid="cases-change-diff"/g)?.length, 2);
		assert.match(out, /tests\/save\.spec\.ts/);
		assert.match(out, /data-testid="cases-change-action"[^>]*>modify</);
		assert.match(out, /data-testid="cases-change-action"[^>]*>create</);
		assert.match(out, /data-line="add"[^>]*>\+test\(&quot;TC-001 &lt;script&gt;alert\(1\)&lt;\/script&gt;/);
		assert.match(out, /data-line="del"[^>]*>-test\(&quot;old &lt;b&gt;/);
		assert.doesNotMatch(out, /<script>/);
		assert.doesNotMatch(out, /<b>/);
		assert.equal(out.match(/data-testid="cases-change-warning"/g)?.length, 2);
		assert.match(out, /Unreviewed host \(api\.example\.test\)/);
		assert.match(out, /Nothing is written until you accept/);
		assert.doesNotMatch(out, /cases-written-path/);
	});

	test('REQ-003 c6: a pending change offers Accept and Reject controls calling qa_resolve_change', () => {
		const out = renderChange(changeOf(changePayload())!, noChangeUi).html;
		assert.equal(out.match(/data-testid="cases-accept-btn"/g)?.length, 1);
		assert.equal(out.match(/data-testid="cases-reject-btn"/g)?.length, 1);
		assert.match(out, /data-action="accept"[^>]*data-change-id="chg-1"/);
		assert.match(out, /data-action="reject"[^>]*data-change-id="chg-1"/);
		assert.equal(RESOLVE_CHANGE_TOOL, 'qa_resolve_change');
		assert.deepEqual(resolveRequest('chg-1', 'accept'), {
			name: 'qa_resolve_change',
			arguments: { change_id: 'chg-1', decision: 'accept', confirm: true },
		});
		assert.deepEqual(resolveRequest('chg-1', 'reject').arguments, { change_id: 'chg-1', decision: 'reject' });
	});

	test('REQ-003 c5: after accept the written paths are listed and the controls are gone', () => {
		const result = {
			change_id: 'chg-1',
			status: 'accepted',
			written: ['tests/save.spec.ts', { path: 'tests/new.spec.ts' }],
		};
		assert.equal(isResolveResult(result), true);
		const resolution = resolutionOf(result, 'accept')!;
		assert.deepEqual(resolution, { status: 'accepted', written: ['tests/save.spec.ts', 'tests/new.spec.ts'] });
		const next = applyResolution(changePayload(), resolution);
		const out = renderChange(changeOf(next)!, noChangeUi).html;
		assert.equal(out.match(/data-testid="cases-written-path"/g)?.length, 2);
		assert.doesNotMatch(out, /cases-accept-btn|cases-reject-btn/);
		assert.doesNotMatch(out, /Nothing is written until you accept/);
		// The reviewed diff stays visible.
		assert.equal(out.match(/data-testid="cases-change-diff"/g)?.length, 2);
	});

	test('REQ-003 c6: after reject the view says the change was discarded and nothing was written', () => {
		const resolution = resolutionOf({ status: 'rejected', written: [] }, 'reject')!;
		assert.deepEqual(resolution, { status: 'rejected', written: [] });
		const out = renderChange(changeOf(applyResolution(changePayload(), resolution))!, noChangeUi).html;
		assert.match(out, /data-testid="cases-change-discarded"[^>]*>Change discarded, nothing written\./);
		assert.doesNotMatch(out, /cases-written-path|cases-accept-btn|cases-reject-btn/);
	});

	test('REQ-003 c6: a resolve result is read tolerantly from the decision when the status is missing', () => {
		assert.deepEqual(resolutionOf({ written: ['a.spec.ts'] }, 'accept'), {
			status: 'accepted',
			written: ['a.spec.ts'],
		});
		assert.deepEqual(resolutionOf({ status: 'reject' }, 'reject'), { status: 'rejected', written: [] });
		assert.equal(resolutionOf({ status: 'confirmation_required' }, 'accept'), null);
		assert.equal(isResolveResult({ status: 'confirmation_required' }), false);
		assert.equal(isResolveResult({ rows: [] }), false);
	});

	test('REQ-003 c4: a failed resolve shows the error and keeps the controls; a note is shown as text', () => {
		const out = renderChange(changeOf(changePayload())!, {
			error: 'CHANGE_STALE: <base> changed',
			note: 'Confirm the accept in the host prompt.',
		}).html;
		assert.match(out, /data-testid="cases-change-error"[^>]*>CHANGE_STALE: &lt;base&gt; changed</);
		assert.match(out, /data-testid="cases-change-note"[^>]*>Confirm the accept in the host prompt\.</);
		assert.equal(out.match(/data-testid="cases-accept-btn"/g)?.length, 1);
	});

	test('REQ-003 c4: a paged change shows the file total from page_lists', () => {
		const data = changePayload({ page_lists: { files: { total: 5 } } });
		const out = renderChange(changeOf(data)!, noChangeUi, { files: { total: 5 } }).html;
		assert.match(out, /data-testid="cases-change-count"[^>]*>2 of 5 files</);
	});

	test('REQ-003 c4: the cases view renders a change payload through the shared view model', () => {
		const model = toViewModel({ structuredContent: changePayload() }, isCasesViewPayload);
		assert.equal(model.kind, 'data');
		const out = renderView(model, (data, m) =>
			renderCasesView(data, { editing: new Set(), errors: new Map() }, noChangeUi, m.lists),
		).html;
		assert.match(out, /data-testid="cases-change"/);
		const cases = toViewModel({ structuredContent: payload() }, isCasesViewPayload);
		const casesOut = renderView(cases, (data, m) => renderCasesView(data, noUi, noChangeUi, m.lists)).html;
		assert.match(casesOut, /data-testid="cases-proposed-list"/);
	});
});

// ---------------------------------------------------------------------------------------------------------------
// Contract with the real tools (src/mcp/automation.tools.ts, TASK-097): real AutomationTools + ResultPresenter on a
// temp copy of test/fixtures/project, results fed through the view's guards and folds.
// ---------------------------------------------------------------------------------------------------------------

const FIXTURE = fileURLToPath(new URL('../../test/fixtures/project', import.meta.url));
const NEW_SPEC = 'tests/e2e/checkout.spec.ts';
const STAGING_URL = 'https://staging.shop.example/login';
const webTest = [
	"import { expect, test } from '@playwright/test';",
	'',
	"test('signs in', { tag: '@TC-001' }, async ({ page }) => {",
	`  await page.goto('${STAGING_URL}');`,
	"  await expect(page.getByRole('main')).toBeVisible();",
	'});',
	'',
].join('\n');

const tempRoots: string[] = [];
after(async () => {
	await Promise.all(tempRoots.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

let handleSeq = 0;

async function realTools(): Promise<{ root: string; tools: AutomationTools }> {
	const dir = await mkdtemp(join(tmpdir(), 'qa-cases-view-'));
	tempRoots.push(dir);
	await cp(FIXTURE, dir, { recursive: true });
	const root = await realpath(dir);
	// Handles without digit runs, so the redactor never masks a change_id (as in automation.tools.spec.ts).
	const sessions = new SessionStore({ newId: () => `handle-${(++handleSeq).toString(36)}` });
	const presenter = new ResultPresenter({
		project: { root, source: 'flag' },
		sessions,
		redactor: createRedactor({ env: {} }),
		logger: { event: () => {} },
	});
	const tools = new AutomationTools({
		presenter,
		openContext: async () =>
			loadProjectContext({
				project: { root, source: 'flag' },
				fs: await NodeProjectFs.open(root),
				parseConfig: (text, source) => parseYaml(text, { source }),
			}),
		...createAutomationServices({ sessions }),
	});
	return { root, tools };
}

const asResult = (r: unknown): PresentedResult => r as PresentedResult;

describe('cases view: contract with the real qa_submit_change / qa_resolve_change', () => {
	test('REQ-003 c4 c5 c6: real submit, confirmation step and accept flow through the view', async () => {
		const { root, tools } = await realTools();
		const submitted = asResult(
			await tools.submitChange({
				purpose: 'automate',
				case_id: 'TC-001',
				files: [{ path: NEW_SPEC, content: webTest }],
			}),
		);
		const model = toViewModel(submitted, isCasesViewPayload);
		assert.equal(model.kind, 'data', JSON.stringify(submitted.structuredContent));
		if (model.kind !== 'data') return;
		const change = changeOf(model.data);
		assert.ok(change);
		assert.equal(change.status, 'pending');
		assert.equal(change.caseId, 'TC-001');
		assert.deepEqual(
			change.files.map((f) => [f.path, f.action]),
			[[NEW_SPEC, 'create']],
		);
		assert.deepEqual(model.lists, { files: { total: 1 } });

		// Warnings render the tool's message with path:line.
		const raw = (model.data.warnings as { path: string; line: number; reason: string }[]).find(
			(w) => w.reason === 'unreviewed_host',
		);
		assert.ok(raw, JSON.stringify(model.data.warnings));
		const shown = renderChange(change, noChangeUi, model.lists).html;
		const warningLine = change.warnings.find((w) => w.includes('staging.shop.example'));
		assert.ok(warningLine, JSON.stringify(change.warnings));
		assert.ok(warningLine.includes(`${NEW_SPEC}:${raw.line}`), warningLine);
		assert.match(shown, /data-testid="cases-change-warning"[^>]*>[^<]*staging\.shop\.example/);

		// The view's Accept click is the engineer's confirmation: the request carries confirm: true; reject does not.
		const accept = resolveRequest(change.changeId, 'accept');
		assert.equal(accept.arguments['confirm'], true);
		assert.equal('confirm' in resolveRequest(change.changeId, 'reject').arguments, false);

		// A confirmation step (accept without confirm) keeps the change pending and writes nothing.
		const step = asResult(await tools.resolveChange({ change_id: change.changeId, decision: 'accept' }));
		assert.equal(step.structuredContent['confirmation_required'], true);
		assert.equal(resolutionOf(step.structuredContent, 'accept'), null);
		assert.equal(isResolveResult(step.structuredContent), false);
		assert.equal(
			toViewModel(step, (v): v is Record<string, unknown> => resolutionOf(v, 'accept') !== null).kind,
			'summary',
		);
		assert.match(renderChange(change, noChangeUi).html, /data-testid="cases-accept-btn"/);
		await assert.rejects(stat(join(root, NEW_SPEC)));

		// The view's real accept request writes and the result folds into the shown change.
		const accepted = asResult(
			await tools.resolveChange(accept.arguments as { change_id: string; decision: 'accept'; confirm?: boolean }),
		);
		const outcome = toViewModel<Record<string, unknown>>(
			accepted,
			(v): v is Record<string, unknown> => resolutionOf(v, 'accept') !== null,
		);
		assert.equal(outcome.kind, 'data', JSON.stringify(accepted.structuredContent));
		if (outcome.kind !== 'data') return;
		const resolution = resolutionOf(outcome.data, 'accept');
		assert.deepEqual(resolution, { status: 'accepted', written: [NEW_SPEC] });
		const next = changeOf(applyResolution(model.data, resolution!));
		assert.ok(next);
		const out = renderChange(next, noChangeUi).html;
		assert.match(out, new RegExp(`data-testid="cases-written-path"[^>]*>${NEW_SPEC.replaceAll('.', '\\.')}<`));
		assert.doesNotMatch(out, /data-testid="cases-accept-btn"/);
		await stat(join(root, NEW_SPEC));
	});
});
