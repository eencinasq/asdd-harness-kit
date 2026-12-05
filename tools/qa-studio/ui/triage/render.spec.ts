import 'reflect-metadata';

import assert from 'node:assert/strict';
import { cp, mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { NodeProjectFs } from '../../src/adapters/node-project-fs.ts';
import { parseYaml } from '../../src/adapters/yaml-codec.ts';
import { loadProjectContext } from '../../src/application/project-context.ts';
import { SessionStore } from '../../src/application/session-store.ts';
import { createRedactor } from '../../src/domain/redaction.ts';
import { type PresentedResult, ResultPresenter } from '../../src/mcp/result-presenter.ts';
import { createTriageServices, TriageTools } from '../../src/mcp/triage.tools.ts';
import { renderView, toViewModel } from '../shared/render.ts';
import {
	actionOutcomeOf,
	actionRequest,
	failureText,
	flakyCaseIds,
	isTriagePayload,
	linkedCasesOf,
	MAX_FLAKY_CASES,
	normalizeTriage,
	pollRequest,
	RESOLVE_CHANGE_TOOL,
	renderTriage,
	resolutionOf,
	resolveRequest,
	TRIAGE_ACTION_TOOL,
	TRIAGE_TOOL,
	type TriageUi,
} from './render.ts';

const text = (value: string) => ({ type: 'text', text: value });

const emptyUi = (): TriageUi => ({ outcomes: new Map(), resolutions: new Map(), errors: new Map() });

/** The `qa_triage` structuredContent as design §6 lists it, with the paging envelope. */
const triage = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
	project: '/work/shop',
	result_id: 'r-1',
	page: 1,
	pages: 1,
	status: 'done',
	triage_id: 'tri-1',
	groups: [
		{
			group_id: 'FG-3f9a1c2e',
			kind: 'signature',
			label: 'locator at tests/login.spec.ts:12',
			signature: {
				failure_class: 'locator',
				message: "waiting for getByTestId('<x>')",
				location: 'tests/login.spec.ts:12',
			},
			results: [
				{
					test: { path: 'tests/login.spec.ts', title: 'logs in <fast>', line: 12 },
					case_link: 'TC-007',
					evidence: {
						message: "Timeout 5000ms waiting for getByTestId('submit') token=[REDACTED]",
						first_frame: 'at tests/login.spec.ts:12:7',
					},
				},
				{
					test: 'tests/login.spec.ts > retries',
					evidence: {
						message: 'Second failure',
						stack: 'Error: Second failure\n    at tests/login.spec.ts:30:3\n    at x',
					},
				},
			],
		},
		{
			group_id: 'FG-00aa11bb',
			kind: 'host',
			label: 'connection failure on staging.shop.example',
			host: 'staging.shop.example',
			results: [
				{
					test: { request_file: 'api/orders.bru', title: 'create order' },
					case_link: { case_id: 'TC-010' },
					evidence: 'ECONNREFUSED 10.0.0.1:443',
				},
			],
		},
	],
	unparsed: [{ path: 'allure-results/broken.json', reason: 'invalid JSON' }, 'reports/bruno.xml'],
	...over,
});

describe('triage view guards and normalization', () => {
	test('accepts a triage payload and refuses unrelated content', () => {
		assert.equal(isTriagePayload(triage()), true);
		assert.equal(isTriagePayload({ status: 'running', run_id: 'job-1' }), true);
		assert.equal(isTriagePayload({ rows: [] }), false);
		assert.equal(isTriagePayload({ status: 42 }), false);
	});

	test('drops malformed groups and results without failing', () => {
		const data = normalizeTriage(
			triage({ groups: [null, 3, { group_id: 'FG-1', results: [null, { test: 7 }, { evidence: {} }] }] }),
		);
		assert.equal(data.groups.length, 1);
		assert.equal(data.groups[0]?.groupId, 'FG-1');
		assert.equal(data.groups[0]?.results.length, 2);
	});

	test('reads totals from page_lists, never from the slice', () => {
		const data = normalizeTriage(
			triage({ page: 1, pages: 3, page_lists: { groups: { total: 40 }, unparsed: { total: 2 } } }),
		);
		assert.deepEqual(data.lists.groups, { shown: 2, total: 40 });
		const html = renderTriage(triage({ page: 1, pages: 3, page_lists: { groups: { total: 40 } } }), emptyUi()).html;
		assert.match(html, /2 of 40 failure groups/);
	});
});

describe('triage view markup', () => {
	test('REQ-004 c4: shows the failure groups with label, signature and kind', () => {
		const out = renderTriage(triage(), emptyUi()).html;
		assert.equal(out.match(/data-testid="triage-group"/g)?.length, 2);
		assert.match(out, /data-testid="triage-group-label"[^>]*>locator at tests\/login\.spec\.ts:12</);
		assert.match(out, /data-group-id="FG-3f9a1c2e"/);
		assert.match(out, /data-testid="triage-group-signature"/);
		assert.match(out, /waiting for getByTestId\(&#39;&lt;x&gt;&#39;\)/);
		assert.match(out, /data-kind="host"/);
		assert.match(out, /staging\.shop\.example/);
	});

	test('REQ-004 c4: the shared renderView shows groups for a qa_triage tool result', () => {
		const model = toViewModel({ content: [text('Project: /work/shop')], structuredContent: triage() }, isTriagePayload);
		assert.equal(model.kind, 'data');
		const out = renderView(model, (data, m) => renderTriage(data, emptyUi(), m)).html;
		assert.equal(out.match(/data-testid="triage-group"/g)?.length, 2);
	});

	test('REQ-004 c3: shows each result with its test, case link and masked evidence (message and first frame)', () => {
		const out = renderTriage(triage(), emptyUi()).html;
		assert.equal(out.match(/data-testid="triage-result"/g)?.length, 3);
		assert.equal(out.match(/data-testid="triage-evidence"/g)?.length, 3);
		assert.match(out, /data-testid="triage-case-link"[^>]*>TC-007</);
		assert.match(out, /data-testid="triage-case-link"[^>]*>TC-010</);
		assert.match(out, /tests\/login\.spec\.ts:12/);
		assert.match(out, /logs in &lt;fast&gt;/);
		assert.match(out, /token=\[REDACTED\]/);
		assert.match(out, /data-testid="triage-evidence-frame"[^>]*>at tests\/login\.spec\.ts:12:7</);
		// First frame taken from a stack when no frame field is present.
		assert.match(out, /data-testid="triage-evidence-frame"[^>]*>at tests\/login\.spec\.ts:30:3</);
		assert.match(out, /ECONNREFUSED 10\.0\.0\.1:443/);
		assert.match(out, /api\/orders\.bru/);
	});

	test('REQ-004 c3: offers fix-test, report-bug and mark-flaky on every group', () => {
		const out = renderTriage(triage(), emptyUi()).html;
		for (const id of ['triage-fix-btn', 'triage-bug-btn', 'triage-flaky-btn']) {
			assert.equal(out.match(new RegExp(`data-testid="${id}"`, 'g'))?.length, 2, id);
		}
		assert.match(out, /data-action="mark_flaky" data-group-id="FG-00aa11bb"/);
	});

	test('REQ-004 c7: names the unparsed files', () => {
		const out = renderTriage(triage(), emptyUi()).html;
		assert.equal(out.match(/data-testid="triage-unparsed"/g)?.length, 2);
		assert.match(out, /allure-results\/broken\.json/);
		assert.match(out, /invalid JSON/);
		assert.match(out, /reports\/bruno\.xml/);
	});

	test('REQ-004 c5: shows the run_id status while the read is running, with a poll button', () => {
		const out = renderTriage({ status: 'running', run_id: 'job-9' }, emptyUi()).html;
		assert.match(out, /data-testid="triage-status"[^>]*data-status="running"/);
		assert.match(out, /job-9/);
		assert.match(out, /data-testid="triage-poll-btn"/);
		assert.doesNotMatch(out, /data-testid="triage-group"/);
		const done = renderTriage(triage(), emptyUi()).html;
		assert.match(done, /data-testid="triage-status"[^>]*data-status="done"/);
		assert.doesNotMatch(done, /triage-poll-btn/);
	});

	test('escapes every value', () => {
		const out = renderTriage(
			triage({
				groups: [
					{
						group_id: '"><script>',
						label: '<img src=x onerror=alert(1)>',
						results: [{ test: '<b>', evidence: { message: '<script>alert(1)</script>' } }],
					},
				],
			}),
			emptyUi(),
		).html;
		assert.doesNotMatch(out, /<script>|<img|<b>/);
		assert.match(out, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
	});
});

describe('triage actions and reviewable changes', () => {
	test('builds the qa_triage_action, qa_resolve_change and poll requests', () => {
		assert.deepEqual(actionRequest('tri-1', 'FG-1', 'mark_flaky'), {
			name: TRIAGE_ACTION_TOOL,
			arguments: { triage_id: 'tri-1', group_id: 'FG-1', action: 'mark_flaky' },
		});
		assert.deepEqual(resolveRequest('ch-1', 'accept'), {
			name: RESOLVE_CHANGE_TOOL,
			arguments: { change_id: 'ch-1', decision: 'accept', confirm: true },
		});
		assert.deepEqual(resolveRequest('ch-1', 'reject'), {
			name: RESOLVE_CHANGE_TOOL,
			arguments: { change_id: 'ch-1', decision: 'reject' },
		});
		assert.deepEqual(pollRequest('job-9'), { name: TRIAGE_TOOL, arguments: { run_id: 'job-9' } });
	});

	test('REQ-004 c9: a mark-flaky change shows its diffs with accept and reject before any write', () => {
		const outcome = actionOutcomeOf('mark_flaky', {
			change_id: 'ch-1',
			files: [{ path: 'qa/cases/PROJ-1/TC-007.yaml', action: 'modify', diff: '--- a\n+++ b\n+flaky:\n-old <x>' }],
			skipped: [{ test: 'tests/login.spec.ts > retries', code: 'NO_LINKED_RESULT' }],
			warnings: ['unreviewed host'],
		});
		const ui = { ...emptyUi(), outcomes: new Map([['FG-3f9a1c2e', outcome]]) };
		const out = renderTriage(triage(), ui).html;
		assert.match(out, /data-testid="triage-change-diff"/);
		assert.match(out, /qa\/cases\/PROJ-1\/TC-007\.yaml/);
		assert.match(out, /\+flaky:/);
		assert.match(out, /-old &lt;x&gt;/);
		assert.match(out, /data-testid="triage-accept-btn"[^>]*data-change-id="ch-1"/);
		assert.match(out, /data-testid="triage-reject-btn"[^>]*data-change-id="ch-1"/);
		assert.match(out, /NO_LINKED_RESULT/);
		assert.match(out, /unreviewed host/);
	});

	test('REQ-004 c9: a resolved change shows its status and written paths, without the buttons', () => {
		const outcome = actionOutcomeOf('mark_flaky', {
			change_id: 'ch-1',
			files: [{ path: 'qa/cases/TC-007.yaml', action: 'modify', diff: '+flaky:' }],
		});
		const resolution = resolutionOf({ status: 'accepted', written: ['qa/cases/TC-007.yaml'] });
		assert.ok(resolution);
		const ui = {
			...emptyUi(),
			outcomes: new Map([['FG-3f9a1c2e', outcome]]),
			resolutions: new Map([['ch-1', resolution]]),
		};
		const out = renderTriage(triage(), ui).html;
		assert.match(out, /data-testid="triage-change-status"[^>]*>accepted/);
		assert.match(out, /data-testid="triage-written"/);
		assert.doesNotMatch(out, /triage-accept-btn/);
	});

	test('REQ-004 c13: report-bug text is shown as text only', () => {
		const outcome = actionOutcomeOf('report_bug', { text: 'Title: <Login>\nSteps: ...' });
		const out = renderTriage(triage(), { ...emptyUi(), outcomes: new Map([['FG-00aa11bb', outcome]]) }).html;
		assert.match(out, /data-testid="triage-bug-text"[^>]*>Title: &lt;Login&gt;/);
	});

	test('REQ-004 c12: fix-test lists one directive per test', () => {
		const outcome = actionOutcomeOf('fix_test', {
			tests: [
				{ test: 'tests/login.spec.ts', healer_directive: 'Run the healer on tests/login.spec.ts' },
				{ test: 'api/orders.bru', bru_regeneration: { current: 'meta {}', evidence: 'ECONNREFUSED' } },
			],
		});
		const out = renderTriage(triage(), { ...emptyUi(), outcomes: new Map([['FG-3f9a1c2e', outcome]]) }).html;
		assert.equal(out.match(/data-testid="triage-fix-entry"/g)?.length, 2);
		assert.match(out, /healer_directive/);
		assert.match(out, /bru_regeneration/);
		assert.match(out, /Run the healer on tests\/login\.spec\.ts/);
	});

	test('shows an action error per group and maps failures to one line', () => {
		const out = renderTriage(triage(), { ...emptyUi(), errors: new Map([['FG-1', 'x']]) }).html;
		assert.doesNotMatch(out, /triage-action-error/);
		const err = renderTriage(triage(), {
			...emptyUi(),
			errors: new Map([['FG-3f9a1c2e', 'ENV_ALLOWLIST_EMPTY: <none>']]),
		}).html;
		assert.match(err, /data-testid="triage-action-error"[^>]*>ENV_ALLOWLIST_EMPTY: &lt;none&gt;/);
		assert.equal(
			failureText({
				kind: 'refusal',
				outcome: 'refused',
				code: 'NO_LINKED_RESULT',
				message: 'none linked',
				named: ['a'],
				summary: '',
			}),
			'NO_LINKED_RESULT: none linked (a)',
		);
	});
});

// ---------------------------------------------------------------------------------------------------------------
// Mark flaky on a subset of the group's linked cases (TL sess-qa-studio-358)
// ---------------------------------------------------------------------------------------------------------------

/** A one-group triage whose results link the given case IDs (one result per ID). */
const linkedTriage = (caseIds: readonly string[]): Record<string, unknown> =>
	triage({
		groups: [
			{
				group_id: 'FG-many',
				label: 'many',
				results: caseIds.map((id, i) => ({ test: `tests/t${i}.spec.ts`, case_link: id, evidence: 'x' })),
			},
		],
	});

const ids = (n: number): string[] => Array.from({ length: n }, (_, i) => `TC-${String(i + 1).padStart(3, '0')}`);
const checkedIds = (out: string): string[] =>
	[...out.matchAll(/<input[^>]*data-testid="triage-flaky-case"[^>]*>/g)]
		.filter((m) => / checked/.test(m[0]))
		.map((m) => /data-case-id="([^"]*)"/.exec(m[0])?.[1] ?? '');
const flakyButton = (out: string): string => /<button[^>]*data-testid="triage-flaky-btn"[^>]*>/.exec(out)?.[0] ?? '';

describe('mark flaky on a subset of the linked cases', () => {
	test('REQ-004 c14: the request builder sends case_ids for a subset, and omits them for the whole group', () => {
		assert.equal(MAX_FLAKY_CASES, 5);
		assert.deepEqual(actionRequest('tri-1', 'FG-1', 'mark_flaky', ['TC-001', 'TC-003']), {
			name: TRIAGE_ACTION_TOOL,
			arguments: { triage_id: 'tri-1', group_id: 'FG-1', action: 'mark_flaky', case_ids: ['TC-001', 'TC-003'] },
		});
		assert.deepEqual(flakyCaseIds(['TC-001', 'TC-002', 'TC-003'], new Set(['TC-003', 'TC-001'])), ['TC-001', 'TC-003']);
		// Every linked case checked (5 or fewer): case_ids is omitted, the unchanged whole-group request.
		assert.equal(flakyCaseIds(['TC-001', 'TC-002'], new Set(['TC-001', 'TC-002'])), undefined);
		assert.deepEqual(actionRequest('tri-1', 'FG-1', 'mark_flaky', undefined).arguments, {
			triage_id: 'tri-1',
			group_id: 'FG-1',
			action: 'mark_flaky',
		});
		// case_ids only ride on mark_flaky.
		assert.equal(actionRequest('tri-1', 'FG-1', 'fix_test', ['TC-001']).arguments['case_ids'], undefined);
	});

	test('REQ-004 c14: lists the distinct linked case IDs of the group', () => {
		const data = normalizeTriage(linkedTriage(['TC-002', 'TC-001', 'TC-002']));
		const group = data.groups[0];
		assert.ok(group);
		assert.deepEqual(linkedCasesOf(group), ['TC-002', 'TC-001']);
	});

	test('REQ-004 c14: with 5 or fewer linked cases all start checked and the button is enabled', () => {
		const out = renderTriage(linkedTriage(ids(5)), emptyUi()).html;
		assert.equal(countOf(out, 'triage-flaky-case'), 5);
		assert.deepEqual(checkedIds(out), ids(5));
		assert.doesNotMatch(flakyButton(out), /disabled/);
		assert.doesNotMatch(out, /data-testid="triage-flaky-hint"/);
	});

	test('REQ-004 c14: with more than 5 linked cases none start checked, the hint asks for at most 5', () => {
		const out = renderTriage(linkedTriage(ids(6)), emptyUi()).html;
		assert.equal(countOf(out, 'triage-flaky-case'), 6);
		assert.deepEqual(checkedIds(out), []);
		assert.match(flakyButton(out), /disabled/);
		assert.match(out, /data-testid="triage-flaky-hint"[^>]*>[^<]*at most 5/);
	});

	test('REQ-004 c14: 6 or more selected disables mark flaky with the hint; a valid pick enables it', () => {
		const six = { ...emptyUi(), selections: new Map([['FG-many', new Set(ids(6))]]) };
		const out = renderTriage(linkedTriage(ids(7)), six).html;
		assert.equal(checkedIds(out).length, 6);
		assert.match(flakyButton(out), /disabled/);
		assert.match(out, /data-testid="triage-flaky-hint"[^>]*>[^<]*at most 5/);
		const two = { ...emptyUi(), selections: new Map([['FG-many', new Set(['TC-001', 'TC-007'])]]) };
		const ok = renderTriage(linkedTriage(ids(7)), two).html;
		assert.deepEqual(checkedIds(ok), ['TC-001', 'TC-007']);
		assert.doesNotMatch(flakyButton(ok), /disabled/);
	});

	test('REQ-004 c14: none selected disables mark flaky with a hint', () => {
		const none = { ...emptyUi(), selections: new Map([['FG-many', new Set<string>()]]) };
		const out = renderTriage(linkedTriage(ids(2)), none).html;
		assert.deepEqual(checkedIds(out), []);
		assert.match(flakyButton(out), /disabled/);
		assert.match(out, /data-testid="triage-flaky-hint"/);
	});

	test('REQ-004 c14: the case checkboxes are escaped and carry their test ids', () => {
		const out = renderTriage(linkedTriage(['TC-"><script>x</script>']), emptyUi()).html;
		assert.doesNotMatch(out, /<script>/);
		assert.match(
			out,
			/<input type="checkbox" data-testid="triage-flaky-case" data-group-id="FG-many" data-case-id="TC-&quot;&gt;&lt;script&gt;x&lt;\/script&gt;"/,
		);
	});

	test('REQ-004 c14: a TOO_MANY_LINKED_CASES refusal shows in the group error slot', () => {
		const message = failureText({
			kind: 'refusal',
			outcome: 'refused',
			code: 'TOO_MANY_LINKED_CASES',
			message: 'at most 5 <cases>',
			named: [],
			summary: '',
		});
		const out = renderTriage(linkedTriage(ids(2)), { ...emptyUi(), errors: new Map([['FG-many', message]]) }).html;
		assert.match(out, /data-testid="triage-action-error"[^>]*>TOO_MANY_LINKED_CASES: at most 5 &lt;cases&gt;/);
	});

	test('a group without linked cases shows no checkboxes and keeps mark flaky enabled', () => {
		const out = renderTriage(linkedTriage([]), emptyUi()).html;
		assert.equal(countOf(out, 'triage-flaky-case'), 0);
		assert.doesNotMatch(flakyButton(out), /disabled/);
	});

	test('REQ-004 c14: a mark-flaky outcome lists the linked cases that were not selected (not marked)', () => {
		const outcome = actionOutcomeOf('mark_flaky', {
			change_id: 'ch-1',
			files: [{ path: 'qa/cases/TC-001.yaml', action: 'modify', diff: '+flaky:' }],
			not_selected: [
				{ case_id: 'TC-002', test: 'login <retries>', test_path: 'tests/login.spec.ts' },
				{ case_id: 'TC-"3"', test: 'logout', test_path: 'tests/logout.spec.ts' },
			],
			page_lists: { not_selected: { total: 7 } },
		});
		const out = renderTriage(triage(), { ...emptyUi(), outcomes: new Map([['FG-3f9a1c2e', outcome]]) }).html;
		assert.equal(countOf(out, 'triage-not-selected'), 2);
		assert.match(out, /data-testid="triage-not-selected"[^>]*data-case-id="TC-002"/);
		assert.match(out, /data-case-id="TC-&quot;3&quot;"/);
		assert.match(out, /login &lt;retries&gt;/);
		assert.match(out, /Not selected \(not marked\)/);
		assert.match(out, /2 of 7/);
	});

	test('REQ-004 c14: a mark-flaky outcome without not_selected renders no not-selected entries', () => {
		const outcome = actionOutcomeOf('mark_flaky', { change_id: 'ch-1', files: [] });
		const out = renderTriage(triage(), { ...emptyUi(), outcomes: new Map([['FG-3f9a1c2e', outcome]]) }).html;
		assert.equal(countOf(out, 'triage-not-selected'), 0);
		assert.doesNotMatch(out, /Not selected/);
		const empty = actionOutcomeOf('mark_flaky', { change_id: 'ch-1', files: [], not_selected: [] });
		const out2 = renderTriage(triage(), { ...emptyUi(), outcomes: new Map([['FG-3f9a1c2e', empty]]) }).html;
		assert.doesNotMatch(out2, /Not selected/);
	});
});

test('a text-only action answer is shown as text', () => {
	const ui = { ...emptyUi(), outcomes: new Map([['FG-3f9a1c2e', { action: 'text', text: 'Done <ok>' } as const]]) };
	assert.match(renderTriage(triage(), ui).html, /data-testid="triage-outcome-text"[^>]*>Done &lt;ok&gt;/);
});

// ---------------------------------------------------------------------------------------------------------------
// Contract with the real tools (TASK-098 qa_triage / qa_triage_action, TASK-097 qa_resolve_change)
// ---------------------------------------------------------------------------------------------------------------

const FIXTURE = fileURLToPath(new URL('../../test/fixtures/project', import.meta.url));
const RESULTS = fileURLToPath(new URL('../../test/fixtures/results', import.meta.url));
const tempRoots: string[] = [];

afterEach(async () => {
	await Promise.all(tempRoots.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

/** Real `TriageTools` (real presenter, production factories) over a temp copy of the committed fixtures. */
async function realTools(): Promise<TriageTools> {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'qa-triage-view-')));
	tempRoots.push(root);
	await cp(FIXTURE, root, { recursive: true });
	await cp(join(RESULTS, 'allure-results'), join(root, 'allure-results'), { recursive: true });
	await cp(join(RESULTS, 'bruno'), join(root, 'bruno'), { recursive: true });
	const sessions = new SessionStore();
	return new TriageTools({
		presenter: new ResultPresenter({
			project: { root, source: 'flag' },
			sessions,
			redactor: createRedactor({ env: {} }),
			logger: { event: () => {} },
		}),
		openContext: async () =>
			loadProjectContext({
				project: { root, source: 'flag' },
				fs: await NodeProjectFs.open(root),
				parseConfig: (src, source) => parseYaml(src, { source }),
			}),
		...createTriageServices({ sessions, env: {}, now: () => Date.parse('2026-11-26T12:00:00Z') }),
	});
}

const sc = (r: PresentedResult): Record<string, unknown> => r.structuredContent;
const countOf = (out: string, testid: string): number => out.split(`data-testid="${testid}"`).length - 1;

interface RealResult {
	test: string;
	test_path: string;
	title: string;
	evidence: { trace_frame?: string; failing_check?: string };
}
interface RealGroup {
	group_id: string;
	label: string;
	results: RealResult[];
}

const escapeHtml = (value: string): string =>
	value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');

describe('triage view on the real tool output', () => {
	test('REQ-004 c3: shows the Playwright trace_frame and the Bruno failing_check of each result', async () => {
		const tools = await realTools();
		const payload = sc(await tools.triage({ source: { paths: ['allure-results', 'bruno'] } }));
		const groups = payload['groups'] as RealGroup[];
		const results = groups.flatMap((g) => g.results);
		const frames = results.flatMap((r) => [r.evidence.trace_frame, r.evidence.failing_check]).filter(Boolean);
		assert.ok(frames.length > 0, 'the fixtures carry trace frames and failing checks');
		assert.ok(results.some((r) => r.evidence.failing_check === 'res.status eq 401'));
		const out = renderTriage(payload, emptyUi()).html;
		for (const frame of frames) assert.ok(out.includes(escapeHtml(frame as string)), `frame shown: ${frame}`);
		assert.equal(
			countOf(out, 'triage-evidence-frame'),
			results.filter((r) => r.evidence.trace_frame || r.evidence.failing_check).length,
		);
	});

	test('REQ-004 c3: shows each result title once, with its test_path as the path', async () => {
		const tools = await realTools();
		const payload = sc(await tools.triage({ source: { paths: ['allure-results', 'bruno'] } }));
		const results = (payload['groups'] as RealGroup[]).flatMap((g) => g.results);
		const out = renderTriage(payload, emptyUi()).html;
		const paths = [...out.matchAll(/data-testid="triage-test-path">([^<]*)</g)].map((m) => m[1]);
		assert.deepEqual(
			paths,
			results.map((r) => escapeHtml(r.test_path)),
		);
		for (const r of results) {
			assert.ok(r.title.length > 0);
			assert.ok(!out.includes(escapeHtml(r.test)), `display string "<path> > <title>" not shown: ${r.test}`);
		}
	});

	test('REQ-004 c12: the fix_test items show their directive lines, staging rule and submit hint', async () => {
		const tools = await realTools();
		const triage = sc(await tools.triage({ source: { paths: ['allure-results', 'bruno'] } }));
		const triageId = triage['triage_id'] as string;
		const catalog = (triage['groups'] as RealGroup[]).find((g) => g.label.includes('catalog.spec.ts'));
		assert.ok(catalog);
		const content = sc(
			await tools.triageAction({ triage_id: triageId, group_id: catalog.group_id, action: 'fix_test' }),
		);
		const items = content['items'] as {
			directive: string[];
			staging_rule: { text: string };
			submit: { tool: string };
		}[];
		assert.ok(items.length > 0);
		const outcome = actionOutcomeOf('fix_test', content);
		const out = renderTriage(triage, { ...emptyUi(), outcomes: new Map([[catalog.group_id, outcome]]) }).html;
		assert.equal(countOf(out, 'triage-fix-entry'), items.length);
		for (const item of items) {
			for (const line of item.directive) assert.ok(out.includes(escapeHtml(line)), `directive line shown: ${line}`);
			assert.ok(out.includes(escapeHtml(item.staging_rule.text)), 'staging rule shown');
		}
		assert.equal(countOf(out, 'triage-fix-staging'), items.length);
		assert.equal(countOf(out, 'triage-fix-submit'), items.length);
		assert.ok(out.includes(escapeHtml(items[0]?.submit.tool ?? '')));
	});

	test('REQ-004 c9: Accept sends confirm true; a confirmation step keeps the change pending', () => {
		assert.equal(resolveRequest('ch-1', 'accept').arguments['confirm'], true);
		assert.deepEqual(resolveRequest('ch-1', 'reject').arguments, { change_id: 'ch-1', decision: 'reject' });
		assert.equal(
			resolutionOf({ change_id: 'ch-1', status: 'pending', confirmation_required: true, files: [] }),
			null,
			'a confirmation step is not a resolution',
		);
		assert.deepEqual(resolutionOf({ change_id: 'ch-1', status: 'accepted', written: ['a.yaml'] }), {
			status: 'accepted',
			written: ['a.yaml'],
		});
	});
});
