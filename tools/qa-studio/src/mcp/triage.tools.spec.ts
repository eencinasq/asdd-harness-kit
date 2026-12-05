/**
 * TASK-098: MCP tools qa_triage and qa_triage_action (design §5.5, §6; REQ-004 c1, c3, c5, c6, c7, c12, c13, c14).
 * Real adapters on a temp copy of test/fixtures/project with the result fixtures, through the production factory;
 * fakes only where a handler's routing is pinned. The real output is also fed through the Triage view (TASK-100)
 * to pin the payload contract between tool and view.
 */
import 'reflect-metadata';

import assert from 'node:assert/strict';
import { cp, mkdtemp, readdir, readFile, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, afterEach, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import type { Client } from '@modelcontextprotocol/client';
import { McpModule } from '@nestjs/mcp';
import { connectMcpClient } from '@nestjs/mcp/testing';
import { Test, type TestingModule } from '@nestjs/testing';
import {
	type ActionOutcome,
	actionOutcomeOf,
	isTriagePayload,
	normalizeTriage,
	renderTriage,
	type TriageUi,
} from '../../ui/triage/render.ts';
import { NodeProjectFs } from '../adapters/node-project-fs.ts';
import { parseYaml } from '../adapters/yaml-codec.ts';
import { loadProjectContext, type ProjectContext } from '../application/project-context.ts';
import { getPendingChange } from '../application/reviewable-change.service.ts';
import { SessionStore } from '../application/session-store.ts';
import type { GroupLabel, TriageAnswer, TriageDone, TriageSourceInput } from '../application/triage.service.ts';
import type { FixTestInput, FixTestResult } from '../application/triage-fix-test.ts';
import type { MarkFlakyInput, MarkFlakyResult } from '../application/triage-mark-flaky.ts';
import type { ReportBugResult } from '../application/triage-report-bug.ts';
import type { EventLogger } from '../common/logger.ts';
import { QaRefusal } from '../domain/errors.ts';
import { createRedactor } from '../domain/redaction.ts';
import type { ArtifactFetchRequest, ArtifactFetchResult, ArtifactSource } from '../ports/index.ts';
import { type PresentedResult, ResultPresenter } from './result-presenter.ts';
import {
	createTriageServices,
	setFlakyInCaseYaml,
	TRIAGE_ACTION_TOOL,
	TRIAGE_TOOL,
	TRIAGE_TOOL_DEPS,
	TriageActionInputSchema,
	TriageInputSchema,
	type TriageToolDeps,
	TriageTools,
} from './triage.tools.ts';

const FIXTURE = fileURLToPath(new URL('../../test/fixtures/project', import.meta.url));
const RESULTS = fileURLToPath(new URL('../../test/fixtures/results', import.meta.url));
const TRIAGE_URI = 'ui://qa-studio/triage.html';
const silentLogger: EventLogger = { event: () => {} };

const roots: string[] = [];

/** The fixture project plus the Allure results and Bruno reports under `allure-results/` and `bruno/`. */
async function copyFixture(): Promise<string> {
	const dir = await realpath(await mkdtemp(join(tmpdir(), 'qa-triage-tools-')));
	roots.push(dir);
	await cp(FIXTURE, dir, { recursive: true });
	await cp(join(RESULTS, 'allure-results'), join(dir, 'allure-results'), { recursive: true });
	await cp(join(RESULTS, 'bruno'), join(dir, 'bruno'), { recursive: true });
	return dir;
}

function openContextAt(root: string): () => Promise<ProjectContext> {
	return async () =>
		loadProjectContext({
			project: { root, source: 'flag' },
			fs: await NodeProjectFs.open(root),
			parseConfig: (text, source) => parseYaml(text, { source }),
		});
}

function presenterAt(root: string, sessions: SessionStore): ResultPresenter {
	return new ResultPresenter({
		project: { root, source: 'flag' },
		sessions,
		redactor: createRedactor({ env: {} }),
		logger: silentLogger,
	});
}

interface Setup {
	readonly root: string;
	readonly tools: TriageTools;
	readonly deps: TriageToolDeps;
	readonly sessions: SessionStore;
}

async function setup(options: { artifacts?: ArtifactSource; budgetMs?: number } = {}): Promise<Setup> {
	const root = await copyFixture();
	const sessions = new SessionStore();
	const deps: TriageToolDeps = {
		presenter: presenterAt(root, sessions),
		openContext: openContextAt(root),
		...createTriageServices({ sessions, env: {}, now: () => Date.parse('2026-11-26T12:00:00Z'), ...options }),
	};
	return { root, tools: new TriageTools(deps), deps, sessions };
}

afterEach(async () => {
	await Promise.all(roots.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

const sc = (r: PresentedResult): Record<string, unknown> => r.structuredContent;

interface GroupData {
	group_id: string;
	label: string;
	kind: string;
	host?: string;
	signature?: { failure_class: string; message: string; location: string };
	results: {
		test: string;
		test_path: string;
		framework: string;
		case_link?: string;
		evidence: { message: string; trace_frame?: string; failing_check?: string };
	}[];
}

const groupsOf = (r: PresentedResult): GroupData[] => sc(r)['groups'] as GroupData[];

const LOCAL_SOURCE = { source: { paths: ['allure-results', 'bruno'] } };

async function readLocal(tools: TriageTools): Promise<PresentedResult> {
	const r = await tools.triage(LOCAL_SOURCE);
	assert.equal(r.isError, undefined, r.content[0].text);
	return r;
}

function groupWith(r: PresentedResult, predicate: (g: GroupData) => boolean): GroupData {
	const group = groupsOf(r).find(predicate);
	assert.ok(group, `no such group in ${JSON.stringify(groupsOf(r).map((g) => g.label))}`);
	return group;
}

const emptyUi = (): TriageUi => ({ outcomes: new Map(), resolutions: new Map(), errors: new Map() });

const countOf = (html: string, testid: string): number => html.split(`data-testid="${testid}"`).length - 1;

// ---------------------------------------------------------------------------------------------------------------

describe('qa_triage (real adapters)', () => {
	test('REQ-004 c3: a read answers triage_id and groups, each result with its case link and masked evidence', async () => {
		const { tools } = await setup();
		const r = await readLocal(tools);
		const data = sc(r);
		assert.equal(data['status'], 'done');
		assert.equal(data['outcome'], 'ok');
		assert.equal(typeof data['triage_id'], 'string');
		const groups = groupsOf(r);
		assert.equal(groups.length, 3);
		for (const g of groups) {
			assert.match(g.group_id, /^FG-[0-9a-f]{8}$/);
			assert.ok(g.label.length > 0);
			assert.ok(g.signature !== undefined || g.host !== undefined, g.group_id);
			assert.ok(g.results.length > 0);
			for (const result of g.results) {
				assert.ok(result.test.length > 0);
				assert.ok(result.evidence.message.length > 0, result.test);
			}
		}
		const catalog = groupWith(r, (g) => g.label.includes('catalog.spec.ts'));
		assert.equal(catalog.kind, 'signature');
		assert.equal(catalog.results.length, 3, 'REQ-004 c17: one signature, three results');
		assert.match(catalog.results[0]?.evidence.trace_frame ?? '', /catalog\.spec\.ts:7/);
		const host = groupWith(r, (g) => g.kind === 'host');
		assert.equal(host.host, '127.0.0.1:4599', 'REQ-004 c18: connection failures grouped per host');
		const bruno = groupWith(r, (g) => g.results.some((x) => x.framework === 'bruno'));
		assert.equal(bruno.results[0]?.case_link, 'TC-901');
		assert.equal(bruno.results[0]?.evidence.failing_check, 'res.status eq 401');
		// The text page names every group and the evidence of every result (REQ-006 c1).
		const text = r.content[0].text;
		for (const g of groups) assert.ok(text.includes(g.group_id), g.group_id);
		assert.match(text, /error: expected 200 to equal 401/);
		assert.match(text, /case: TC-901/);
		assert.deepEqual(data['page_lists'], { groups: { total: 3 }, unparsed: { total: 1 } });
	});

	test('REQ-004 c7: an unparseable results file is named in unparsed and the rest is triaged', async () => {
		const { tools } = await setup();
		const r = await readLocal(tools);
		const unparsed = sc(r)['unparsed'] as { path: string; reason: string }[];
		assert.equal(unparsed.length, 1);
		assert.match(unparsed[0]?.path ?? '', /^allure-results\/0badf11e-.*-result\.json$/);
		assert.equal(unparsed[0]?.reason, 'invalid JSON');
		assert.match(r.content[0].text, /unparsed allure-results\/0badf11e/);
		assert.equal(groupsOf(r).length, 3);
	});

	test('REQ-004 c1: triage_id with labels sets a host label; an unknown group is named', async () => {
		const { tools } = await setup();
		const first = await readLocal(tools);
		const triageId = sc(first)['triage_id'] as string;
		const target = groupsOf(first)[0] as GroupData;
		const r = await tools.triage({
			triage_id: triageId,
			labels: [
				{ group_id: target.group_id, label: 'price widget slow' },
				{ group_id: 'FG-00000000', label: 'nope' },
			],
		});
		assert.equal(sc(r)['triage_id'], triageId);
		const labelled = groupsOf(r).find((g) => g.group_id === target.group_id);
		assert.equal(labelled?.label, 'price widget slow');
		assert.deepEqual(sc(r)['unknown_groups'], ['FG-00000000']);
		assert.match(r.content[0].text, /unknown group: FG-00000000/);
	});

	test('REQ-004 c5: a GitHub read over the budget answers running with a run_id; polling the run_id gives the groups', async () => {
		const entries = await Promise.all(
			(await readdir(join(RESULTS, 'allure-results'))).map(async (name) => ({
				name,
				bytes: new Uint8Array(await readFile(join(RESULTS, 'allure-results', name))),
			})),
		);
		let release: () => void = () => {};
		const gate = new Promise<void>((resolve) => {
			release = resolve;
		});
		const requests: ArtifactFetchRequest[] = [];
		const artifacts: ArtifactSource = {
			async fetchRun(request): Promise<ArtifactFetchResult> {
				requests.push(request);
				await gate;
				return { run: request.run, artifacts: [{ name: 'allure-results', entries }], skipped: [] };
			},
		};
		const { tools } = await setup({ artifacts, budgetMs: 5 });

		const started = await tools.triage({ source: { github_run: 'https://github.com/acme/shop/actions/runs/4242' } });
		assert.equal(sc(started)['status'], 'running');
		assert.equal(sc(started)['outcome'], 'running');
		const runId = sc(started)['run_id'] as string;
		assert.equal(typeof runId, 'string');
		assert.equal(sc(started)['groups'], undefined);
		assert.match(started.content[0].text, new RegExp(`"run_id": "${runId}"`));
		assert.deepEqual(requests[0]?.run, { owner: 'acme', repo: 'shop', runId: 4242 });

		const still = await tools.triage({ run_id: runId });
		assert.equal(sc(still)['status'], 'running');
		assert.equal(sc(still)['run_id'], runId);

		release();
		let polled = still;
		for (let i = 0; i < 200 && sc(polled)['status'] === 'running'; i++) {
			await new Promise((resolve) => setTimeout(resolve, 5));
			polled = await tools.triage({ run_id: runId });
		}
		assert.equal(sc(polled)['status'], 'done', polled.content[0].text);
		assert.equal(sc(polled)['run_id'], runId);
		assert.equal(typeof sc(polled)['triage_id'], 'string');
		assert.equal(groupsOf(polled).length, 2, 'the catalog signature group and the host group');
		assert.equal((sc(polled)['unparsed'] as unknown[]).length, 1);
	});

	test('REQ-004 c5: an unknown run_id is RESULT_EXPIRED, an error result', async () => {
		const { tools } = await setup();
		const r = await tools.triage({ run_id: 'run-unknown' });
		assert.equal(r.isError, true);
		assert.equal(sc(r)['code'], 'RESULT_EXPIRED');
	});

	test('REQ-004 c3: an unsafe local path is refused with PATH_NOT_ALLOWED, a normal result', async () => {
		const { tools } = await setup();
		const r = await tools.triage({ source: { paths: ['../outside'] } });
		assert.equal(r.isError, undefined);
		assert.equal(sc(r)['outcome'], 'refused');
		assert.equal(sc(r)['code'], 'PATH_NOT_ALLOWED');
	});
});

describe('qa_triage_action (real adapters)', () => {
	test('REQ-004 c13: report_bug returns text with the case, requirement reference and evidence; nothing written', async () => {
		const { tools, root } = await setup();
		const triage = await readLocal(tools);
		const bruno = groupWith(triage, (g) => g.results.some((x) => x.case_link === 'TC-901'));
		const before = await readFile(join(root, 'qa/cases/PROJ-142/TC-901.yaml'), 'utf8');
		const r = await tools.triageAction({
			triage_id: sc(triage)['triage_id'] as string,
			group_id: bruno.group_id,
			action: 'report_bug',
		});
		const data = sc(r);
		assert.equal(data['action'], 'report_bug');
		assert.equal(data['group_id'], bruno.group_id);
		const text = data['text'] as string;
		assert.match(text, /Case: TC-901/);
		assert.match(text, /Requirement reference: PROJ-142/);
		assert.match(text, /Error: expected 200 to equal 401/);
		assert.match(r.content[0].text, /Case: TC-901/);
		assert.equal(await readFile(join(root, 'qa/cases/PROJ-142/TC-901.yaml'), 'utf8'), before);
	});

	test('REQ-004 c13: report_bug on unlinked results says there is no case link', async () => {
		const { tools } = await setup();
		const triage = await readLocal(tools);
		const host = groupWith(triage, (g) => g.kind === 'host');
		const r = await tools.triageAction({
			triage_id: sc(triage)['triage_id'] as string,
			group_id: host.group_id,
			action: 'report_bug',
		});
		assert.match(sc(r)['text'] as string, /no case link/);
	});

	test('REQ-004 c14: mark_flaky returns a pending change flagging the linked case; nothing is written', async () => {
		const { tools, root } = await setup();
		const triage = await readLocal(tools);
		const bruno = groupWith(triage, (g) => g.results.some((x) => x.case_link === 'TC-901'));
		const path = 'qa/cases/PROJ-142/TC-901.yaml';
		const before = await readFile(join(root, path), 'utf8');
		const r = await tools.triageAction({
			triage_id: sc(triage)['triage_id'] as string,
			group_id: bruno.group_id,
			action: 'mark_flaky',
		});
		const data = sc(r);
		assert.equal(data['action'], 'mark_flaky');
		assert.equal(data['status'], 'pending');
		assert.equal(typeof data['change_id'], 'string');
		const files = data['files'] as { path: string; action: string; diff: string }[];
		assert.equal(files.length, 1);
		assert.equal(files[0]?.path, path);
		assert.equal(files[0]?.action, 'modify');
		assert.match(files[0]?.diff ?? '', new RegExp(`\\+\\s+failure_group: ${bruno.group_id}`));
		assert.deepEqual(data['marked'], [{ case_id: 'TC-901', path }]);
		assert.deepEqual(data['skipped'], []);
		assert.deepEqual(data['not_selected'], []);
		assert.deepEqual(data['page_lists'], { files: { total: 1 }, not_selected: { total: 0 } });
		assert.equal(data['purpose'], 'mark_flaky');
		assert.equal(await readFile(join(root, path), 'utf8'), before);
	});

	test('REQ-004 c14: mark_flaky keeps the case file comments and other fields byte-identical (AD07 document rewrite)', async () => {
		const { tools, sessions, root } = await setup();
		const triage = await readLocal(tools);
		const bruno = groupWith(triage, (g) => g.results.some((x) => x.case_link === 'TC-901'));
		const path = 'qa/cases/PROJ-142/TC-901.yaml';
		const before = await readFile(join(root, path), 'utf8');
		assert.match(before, /^# Valid case/, 'the fixture case file starts with a comment');
		const r = await tools.triageAction({
			triage_id: sc(triage)['triage_id'] as string,
			group_id: bruno.group_id,
			action: 'mark_flaky',
		});
		const held = getPendingChange(sessions, sc(r)['change_id'] as string);
		const content = held.files[0]?.content ?? '';
		// The fixture's (invalid) flaky map is the last key: everything before it is kept byte for byte.
		const kept = before.slice(0, before.indexOf('flaky:\n'));
		assert.ok(content.startsWith(kept), content);
		const flaky = content.slice(kept.length);
		assert.match(flaky, new RegExp(`^flaky:\n  marked_at: 2026-11-26\n  failure_group: ${bruno.group_id}\n`));
		assert.doesNotMatch(flaky, /yesterday/);
	});

	test('REQ-004 c14: setFlakyInCaseYaml adds the flaky map and keeps comments, key order and the other bytes', () => {
		const text = [
			'# header comment',
			'id: TC-011',
			'title: "Quoted title" # inline comment',
			'requirement_ref: PROJ-150',
			'steps:',
			'  # a step comment',
			'  - Open the page',
			'status: approved',
			'',
		].join('\n');
		const flaky = { marked_at: '2026-11-25', failure_group: 'FG-3f9a1c2e', note: 'Timeout <n>ms: waiting' };
		assert.equal(
			setFlakyInCaseYaml(text, flaky),
			`${text}flaky:\n  marked_at: 2026-11-25\n  failure_group: FG-3f9a1c2e\n  note: "Timeout <n>ms: waiting"\n`,
		);
		const replaced = setFlakyInCaseYaml(`${text}flaky:\n  marked_at: old # c\n`, {
			marked_at: '2026-11-26',
			failure_group: 'FG-00000001',
		});
		assert.equal(replaced, `${text}flaky:\n  marked_at: 2026-11-26\n  failure_group: FG-00000001\n`);
	});

	test('REQ-004 c14: mark_flaky on a group with no linked result is refused with NO_LINKED_RESULT naming each result', async () => {
		const { tools } = await setup();
		const triage = await readLocal(tools);
		const host = groupWith(triage, (g) => g.kind === 'host');
		const r = await tools.triageAction({
			triage_id: sc(triage)['triage_id'] as string,
			group_id: host.group_id,
			action: 'mark_flaky',
		});
		assert.equal(r.isError, undefined);
		assert.equal(sc(r)['outcome'], 'refused');
		assert.equal(sc(r)['code'], 'NO_LINKED_RESULT');
		const named = sc(r)['named'] as { name: string }[];
		assert.deepEqual(
			named.map((n) => n.name),
			host.results.map((x) => x.test),
		);
	});

	// Premise change by spec 1.2.5 (sess-qa-studio-391; checkpoint sess-qa-studio-390): an omitted healer now gives
	// the healing brief (playwright-mcp, REQ-004 c16); test-agents is an explicit option the P0 spike did not verify.
	test('REQ-004 c16: fix_test without healer defaults to the healing brief per web result', async () => {
		const { tools } = await setup();
		const triage = await readLocal(tools);
		const catalog = groupWith(triage, (g) => g.label.includes('catalog.spec.ts'));
		const r = await tools.triageAction({
			triage_id: sc(triage)['triage_id'] as string,
			group_id: catalog.group_id,
			action: 'fix_test',
		});
		const data = sc(r);
		assert.equal(data['action'], 'fix_test');
		assert.equal(data['healer'], 'playwright-mcp');
		const items = data['items'] as { kind: string; test: string; directive: string[] }[];
		assert.equal(items.length, 3);
		assert.ok(items.every((i) => i.kind === 'healing_brief'));
		assert.ok(items[0]?.directive.some((line) => line.includes('healer: test-agents')));
		assert.deepEqual(data['page_lists'], { items: { total: 3 } });
		assert.match(r.content[0].text, /healing_brief tests\/e2e\/catalog\.spec\.ts/);
	});

	test('REQ-004 c12: fix_test with explicit healer test-agents gives the Test Agents healer directive per web result', async () => {
		const { tools } = await setup();
		const triage = await readLocal(tools);
		const catalog = groupWith(triage, (g) => g.label.includes('catalog.spec.ts'));
		const r = await tools.triageAction({
			triage_id: sc(triage)['triage_id'] as string,
			group_id: catalog.group_id,
			action: 'fix_test',
			healer: 'test-agents',
		});
		const data = sc(r);
		assert.equal(data['healer'], 'test-agents');
		const items = data['items'] as { kind: string; test: string; directive: string[] }[];
		assert.equal(items.length, 3);
		assert.ok(items.every((i) => i.kind === 'healer_directive'));
		assert.ok(items[0]?.directive.some((line) => line.includes('not verified by the P0 spike')));
		assert.match(r.content[0].text, /healer_directive tests\/e2e\/catalog\.spec\.ts/);
	});

	test('REQ-004 c12: fix_test with healer playwright-mcp gives healing briefs; a Bruno group gives a .bru regeneration', async () => {
		const { tools } = await setup();
		const triage = await readLocal(tools);
		const triageId = sc(triage)['triage_id'] as string;
		const catalog = groupWith(triage, (g) => g.label.includes('catalog.spec.ts'));
		const brief = await tools.triageAction({
			triage_id: triageId,
			group_id: catalog.group_id,
			action: 'fix_test',
			healer: 'playwright-mcp',
		});
		const briefItems = sc(brief)['items'] as { kind: string }[];
		assert.ok(briefItems.length > 0 && briefItems.every((i) => i.kind === 'healing_brief'));

		const bruno = groupWith(triage, (g) => g.results.some((x) => x.framework === 'bruno'));
		const regen = await tools.triageAction({ triage_id: triageId, group_id: bruno.group_id, action: 'fix_test' });
		// Premise change by TL decision sess-qa-studio-329: no `current_bru`; the host reads the .bru from disk at its path.
		const [item] = sc(regen)['items'] as { kind: string; test_path: string; directive: string[] }[];
		assert.equal(item?.kind, 'bru_regeneration');
		assert.ok(item !== undefined && !('current_bru' in item), 'the .bru content is not returned');
		assert.match(item?.test_path ?? '', /\.bru$/);
		assert.ok(item?.directive.some((line) => line.includes(`Read the current file from disk at ${item.test_path}`)));
		assert.doesNotMatch(JSON.stringify(sc(regen)), /meta \{/);
	});

	test('REQ-004 c12: an unknown group is RESULT_EXPIRED', async () => {
		const { tools } = await setup();
		const triage = await readLocal(tools);
		const r = await tools.triageAction({
			triage_id: sc(triage)['triage_id'] as string,
			group_id: 'FG-00000000',
			action: 'report_bug',
		});
		assert.equal(r.isError, true);
		assert.equal(sc(r)['code'], 'RESULT_EXPIRED');
	});
});

// ---------------------------------------------------------------------------------------------------------------

describe('handler routing (fake services)', () => {
	interface Calls {
		read: TriageSourceInput[];
		poll: string[];
		setLabels: [string, readonly GroupLabel[]][];
		reportBug: [string, string][];
		markFlaky: MarkFlakyInput[];
		fixTest: FixTestInput[];
		contexts: number;
	}

	const done = (over: Partial<TriageDone> = {}): TriageDone => ({
		status: 'done',
		triage_id: 'tri-a',
		source: { kind: 'local', paths: [] },
		read_at: '2026-11-26T12:00:00.000Z',
		groups: [],
		unparsed: [],
		missing: [],
		skipped: [],
		counts: { results: 0, failed: 0, groups: 0, unparsed: 0 },
		...over,
	});

	function fakeTools(
		answers: { read?: TriageAnswer; poll?: TriageAnswer } = {},
		overrides: Partial<TriageToolDeps> = {},
	): { tools: TriageTools; calls: Calls } {
		const calls: Calls = { read: [], poll: [], setLabels: [], reportBug: [], markFlaky: [], fixTest: [], contexts: 0 };
		const sessions = new SessionStore();
		const deps: TriageToolDeps = {
			presenter: presenterAt('/work/shop', sessions),
			openContext: async () => {
				calls.contexts++;
				return {} as ProjectContext;
			},
			triage: () => ({
				read: async (source = {}) => {
					calls.read.push(source);
					return answers.read ?? done();
				},
				poll: (runId) => {
					calls.poll.push(runId);
					return answers.poll ?? { status: 'running', run_id: runId };
				},
				setLabels: (triageId, labels) => {
					calls.setLabels.push([triageId, labels]);
					return done({ triage_id: triageId });
				},
			}),
			reportBug: () => ({
				reportBug: async (triageId, groupId): Promise<ReportBugResult> => {
					calls.reportBug.push([triageId, groupId]);
					return {
						triage_id: triageId,
						group_id: groupId,
						text: 'Bug report: x\nline\n\n## Failed result 1: t\nCase: TC-001\n',
					};
				},
			}),
			markFlaky: () => ({
				markFlaky: async (input): Promise<MarkFlakyResult> => {
					calls.markFlaky.push(input);
					return {
						change_id: 'chg-a',
						purpose: 'fix_test',
						files: [{ path: 'qa/cases/P/TC-001.yaml', action: 'modify', diff: '+flaky' }],
						warnings: [],
						group_id: input.group_id,
						marked: [{ case_id: 'TC-001', path: 'qa/cases/P/TC-001.yaml' }],
						skipped: [
							{ code: 'NO_LINKED_RESULT', test: 'a.spec.ts > b', test_path: 'a.spec.ts', reason: 'no case link' },
						],
						not_selected: [],
					};
				},
			}),
			fixTest: () => ({
				fixTest: async (input): Promise<FixTestResult> => {
					calls.fixTest.push(input);
					return {
						action: 'fix_test',
						triage_id: input.triage_id,
						group_id: input.group_id,
						group_label: 'g',
						healer: input.healer ?? 'playwright-mcp',
						allowlist: { origins: ['http://localhost:3000'], entries: [], unreviewed: [] },
						items: [],
						skipped: [],
						submit_tool: 'qa_submit_change',
						next_step: 'submit',
						warnings: [],
					};
				},
			}),
		};
		return { tools: new TriageTools({ ...deps, ...overrides }), calls };
	}

	test('REQ-004 c5: run_id is routed to poll only, and a running poll keeps the run_id', async () => {
		const { tools, calls } = fakeTools();
		const r = await tools.triage({ run_id: 'run-abc' });
		assert.deepEqual(calls.poll, ['run-abc']);
		assert.deepEqual(calls.read, []);
		assert.equal(sc(r)['status'], 'running');
		assert.equal(sc(r)['run_id'], 'run-abc');
		assert.equal(sc(r)['outcome'], 'running');
	});

	test('REQ-004 c5: a poll that is done answers the groups with the run_id', async () => {
		const { tools } = fakeTools({ poll: done({ run_id: 'run-abc' }) });
		const r = await tools.triage({ run_id: 'run-abc' });
		assert.equal(sc(r)['status'], 'done');
		assert.equal(sc(r)['run_id'], 'run-abc');
		assert.deepEqual(sc(r)['groups'], []);
	});

	test('REQ-004 c1: source is routed to read; no argument reads the configured locations', async () => {
		const { tools, calls } = fakeTools();
		await tools.triage({ source: { github_run: 'acme/shop#7' } });
		await tools.triage({});
		assert.deepEqual(calls.read, [{ github_run: 'acme/shop#7' }, {}]);
	});

	test('REQ-004 c1: triage_id is routed to setLabels (no labels: none set)', async () => {
		const { tools, calls } = fakeTools();
		await tools.triage({ triage_id: 'tri-x', labels: [{ group_id: 'FG-1', label: 'l' }] });
		await tools.triage({ triage_id: 'tri-y' });
		assert.deepEqual(calls.setLabels, [
			['tri-x', [{ group_id: 'FG-1', label: 'l' }]],
			['tri-y', []],
		]);
	});

	test('REQ-004 c13, c14, c12: each action is routed to its own service only', async () => {
		const { tools, calls } = fakeTools();
		const bug = await tools.triageAction({ triage_id: 't', group_id: 'FG-1', action: 'report_bug' });
		assert.deepEqual(calls.reportBug, [['t', 'FG-1']]);
		assert.match(bug.content[0].text, /Case: TC-001/);

		const flaky = await tools.triageAction({ triage_id: 't', group_id: 'FG-2', action: 'mark_flaky' });
		assert.deepEqual(calls.markFlaky, [{ triage_id: 't', group_id: 'FG-2' }]);
		assert.equal(sc(flaky)['change_id'], 'chg-a');
		assert.match(flaky.content[0].text, /skipped a\.spec\.ts > b: NO_LINKED_RESULT/);

		await tools.triageAction({ triage_id: 't', group_id: 'FG-3', action: 'fix_test' });
		await tools.triageAction({ triage_id: 't', group_id: 'FG-3', action: 'fix_test', healer: 'playwright-mcp' });
		await tools.triageAction({ triage_id: 't', group_id: 'FG-3', action: 'fix_test', healer: 'test-agents' });
		assert.deepEqual(calls.fixTest, [
			{ triage_id: 't', group_id: 'FG-3', healer: 'playwright-mcp' },
			{ triage_id: 't', group_id: 'FG-3', healer: 'playwright-mcp' },
			{ triage_id: 't', group_id: 'FG-3', healer: 'test-agents' },
		]);
		assert.equal(calls.reportBug.length, 1);
		assert.equal(calls.markFlaky.length, 1);
	});

	test('REQ-004 c14: a refusal from a service is a normal refused result', async () => {
		const { tools: refusing } = fakeTools(
			{},
			{
				markFlaky: () => ({
					markFlaky: async () => {
						throw new QaRefusal('NO_LINKED_RESULT', 'none', [{ kind: 'result', name: 'a > b' }]);
					},
				}),
			},
		);
		const r = await refusing.triageAction({ triage_id: 't', group_id: 'FG-1', action: 'mark_flaky' });
		assert.equal(r.isError, undefined);
		assert.equal(sc(r)['code'], 'NO_LINKED_RESULT');
	});

	test('REQ-004 c14: TOO_MANY_LINKED_CASES is a refused result naming the cases, never a fault', async () => {
		const named = ['TC-001', 'TC-002', 'TC-003', 'TC-004', 'TC-005', 'TC-006'].map((name) => ({
			kind: 'case' as const,
			name,
		}));
		const { tools: refusing } = fakeTools(
			{},
			{
				markFlaky: () => ({
					markFlaky: async () => {
						throw new QaRefusal('TOO_MANY_LINKED_CASES', 'mark them in parts', named);
					},
				}),
			},
		);
		const r = await refusing.triageAction({ triage_id: 't', group_id: 'FG-1', action: 'mark_flaky' });
		assert.equal(r.isError, undefined);
		assert.equal(sc(r)['outcome'], 'refused');
		assert.equal(sc(r)['code'], 'TOO_MANY_LINKED_CASES');
		assert.deepEqual(
			(sc(r)['named'] as { name: string }[]).map((n) => n.name),
			named.map((n) => n.name),
		);
	});

	test('REQ-004 c14: mark_flaky passes case_ids to the service only when given (TL sess-qa-studio-358)', async () => {
		const { tools, calls } = fakeTools();
		await tools.triageAction({
			triage_id: 't',
			group_id: 'FG-2',
			action: 'mark_flaky',
			case_ids: ['TC-001', 'TC-003'],
		});
		await tools.triageAction({ triage_id: 't', group_id: 'FG-2', action: 'mark_flaky' });
		assert.deepEqual(calls.markFlaky, [
			{ triage_id: 't', group_id: 'FG-2', case_ids: ['TC-001', 'TC-003'] },
			{ triage_id: 't', group_id: 'FG-2' },
		]);
	});

	test('REQ-004 c14: mark_flaky with case_ids lists the 4 not-selected cases in the text and structuredContent (TL sess-qa-studio-369)', async () => {
		const notSelected = ['TC-005', 'TC-006', 'TC-007', 'TC-008'].map((id) => ({
			case_id: id,
			test: `a.spec.ts > t ${id}`,
			test_path: 'a.spec.ts',
		}));
		const marked = ['TC-001', 'TC-002', 'TC-003'];
		const { tools } = fakeTools(
			{},
			{
				markFlaky: () => ({
					markFlaky: async (input): Promise<MarkFlakyResult> => ({
						change_id: 'chg-b',
						purpose: 'mark_flaky',
						files: marked.map((id) => ({ path: `qa/cases/P/${id}.yaml`, action: 'modify', diff: '+flaky' })),
						warnings: [],
						group_id: input.group_id,
						marked: marked.map((id) => ({ case_id: id, path: `qa/cases/P/${id}.yaml` })),
						skipped: [],
						not_selected: notSelected,
					}),
				}),
			},
		);
		const r = await tools.triageAction({
			triage_id: 't',
			group_id: 'FG-7',
			action: 'mark_flaky',
			case_ids: ['TC-001', 'TC-002', 'TC-003'],
		});
		const text = r.content[0].text;
		for (const n of notSelected) {
			assert.match(
				text,
				new RegExp(`not selected ${n.case_id}: linked by a\\.spec\\.ts > t ${n.case_id} \\(not marked\\)`),
			);
		}
		assert.match(text, /4 linked case\(s\) not selected/);
		assert.deepEqual(sc(r)['not_selected'], notSelected);
		assert.deepEqual((sc(r)['page_lists'] as Record<string, unknown>)['not_selected'], { total: 4 });
	});

	test('REQ-004 c14: case_ids holds 1-5 unique TC ids and is refused for actions other than mark_flaky', () => {
		const base = { triage_id: 't', group_id: 'g', action: 'mark_flaky' } as const;
		const ok = (input: Record<string, unknown>): boolean => TriageActionInputSchema.safeParse(input).success;
		assert.equal(ok(base), true, 'absent');
		assert.equal(ok({ ...base, case_ids: ['TC-001'] }), true);
		assert.equal(ok({ ...base, case_ids: ['TC-001', 'TC-002', 'TC-003', 'TC-004', 'TC-1005'] }), true, '5 ids');
		assert.equal(
			ok({ ...base, case_ids: ['TC-001', 'TC-002', 'TC-003', 'TC-004', 'TC-005', 'TC-006'] }),
			false,
			'6 ids',
		);
		assert.equal(ok({ ...base, case_ids: [] }), false, 'empty');
		assert.equal(ok({ ...base, case_ids: ['TC-001', 'TC-001'] }), false, 'duplicates');
		assert.equal(ok({ ...base, case_ids: ['TC-01'] }), false, 'fewer than 3 digits');
		assert.equal(ok({ ...base, case_ids: ['tc-001'] }), false, 'lower case');
		assert.equal(ok({ ...base, case_ids: ['TC-001 '] }), false, 'trailing space');
		assert.equal(ok({ ...base, action: 'report_bug', case_ids: ['TC-001'] }), false, 'report_bug refuses case_ids');
		assert.equal(ok({ ...base, action: 'fix_test', case_ids: ['TC-001'] }), false, 'fix_test refuses case_ids');
	});

	test('REQ-004 c1: the input schema takes one of source, run_id or triage_id; labels need triage_id', () => {
		assert.equal(TriageInputSchema.safeParse({}).success, true);
		assert.equal(TriageInputSchema.safeParse({ run_id: 'r' }).success, true);
		assert.equal(TriageInputSchema.safeParse({ source: { paths: ['a'] }, run_id: 'r' }).success, false);
		assert.equal(TriageInputSchema.safeParse({ run_id: 'r', triage_id: 't' }).success, false);
		assert.equal(TriageInputSchema.safeParse({ labels: [{ group_id: 'FG-1', label: 'x' }] }).success, false);
		assert.equal(TriageInputSchema.safeParse({ source: { paths: ['a'], github_run: 'o/r#1' } }).success, false);
		assert.equal(
			TriageActionInputSchema.safeParse({ triage_id: 't', group_id: 'g', action: 'fix-test' }).success,
			false,
		);
		assert.equal(
			TriageActionInputSchema.safeParse({ triage_id: 't', group_id: 'g', action: 'fix_test', healer: 'other' }).success,
			false,
		);
	});
});

// ---------------------------------------------------------------------------------------------------------------

describe('contract with the Triage view (ui/triage/render.ts, TASK-100)', () => {
	test('REQ-004 c3, c4: the real qa_triage payload renders groups, results, case links, evidence and action buttons', async () => {
		const { tools } = await setup();
		const r = await readLocal(tools);
		const payload = sc(r);
		assert.equal(isTriagePayload(payload), true);

		const view = normalizeTriage(payload);
		assert.equal(view.status, 'done');
		assert.equal(view.triageId, payload['triage_id']);
		assert.equal(view.groups.length, 3);
		const groups = groupsOf(r);
		for (const [i, g] of view.groups.entries()) {
			const real = groups[i] as GroupData;
			assert.equal(g.groupId, real.group_id);
			assert.equal(g.label, real.label);
			assert.equal(g.kind, real.kind);
			assert.equal(g.results.length, real.results.length);
			for (const [k, result] of g.results.entries()) {
				assert.equal(result.evidence.message, real.results[k]?.evidence.message);
				assert.equal(result.caseLink, real.results[k]?.case_link ?? '');
			}
		}
		const sig = view.groups.find((g) => g.kind === 'signature');
		assert.match(sig?.signature ?? '', /\|/, 'the signature object is shown as class | message | location');
		assert.equal(view.groups.find((g) => g.kind === 'host')?.host, '127.0.0.1:4599');
		assert.deepEqual(view.lists.groups, { shown: 3, total: 3 });
		assert.equal(view.unparsed.length, 1);
		assert.equal(view.unparsed[0]?.reason, 'invalid JSON');

		const html = renderTriage(payload, emptyUi()).html;
		assert.equal(countOf(html, 'triage-group'), 3);
		assert.equal(countOf(html, 'triage-result'), 6);
		assert.equal(countOf(html, 'triage-evidence-message'), 6);
		assert.ok(html.includes('expected 200 to equal 401'));
		assert.equal(countOf(html, 'triage-case-link'), 1);
		assert.equal(countOf(html, 'triage-no-case-link'), 5);
		for (const testid of ['triage-fix-btn', 'triage-bug-btn', 'triage-flaky-btn']) {
			assert.equal(countOf(html, testid), 3, testid);
		}
		assert.ok(!/<button[^>]*triage-fix-btn[^>]*disabled/.test(html), 'buttons are enabled with a triage_id');
		assert.equal(countOf(html, 'triage-unparsed'), 1);
	});

	test('REQ-004 c5: a running payload renders the status with the poll button', async () => {
		const { tools } = await (async () => {
			let release: () => void = () => {};
			const gate = new Promise<void>((resolve) => {
				release = resolve;
			});
			const s = await setup({
				budgetMs: 5,
				artifacts: {
					async fetchRun(request) {
						await gate;
						return { run: request.run, artifacts: [], skipped: [] };
					},
				},
			});
			after(() => release());
			return s;
		})();
		const r = await tools.triage({ source: { github_run: 'acme/shop#1' } });
		const payload = sc(r);
		assert.equal(isTriagePayload(payload), true);
		const html = renderTriage(payload, emptyUi()).html;
		assert.match(html, /data-testid="triage-status" data-status="running"/);
		assert.match(html, new RegExp(`data-testid="triage-poll-btn" data-run-id="${payload['run_id']}"`));
	});

	test('REQ-004 c13, c14, c12: the real action payloads narrow to the view outcomes', async () => {
		const { tools } = await setup();
		const triage = await readLocal(tools);
		const triageId = sc(triage)['triage_id'] as string;
		const bruno = groupWith(triage, (g) => g.results.some((x) => x.case_link === 'TC-901'));
		const catalog = groupWith(triage, (g) => g.label.includes('catalog.spec.ts'));

		const bug = actionOutcomeOf(
			'report_bug',
			sc(await tools.triageAction({ triage_id: triageId, group_id: bruno.group_id, action: 'report_bug' })),
		);
		assert.equal(bug.action, 'report_bug');
		assert.match(bug.action === 'report_bug' ? bug.text : '', /Case: TC-901/);

		const flakyContent = sc(
			await tools.triageAction({ triage_id: triageId, group_id: bruno.group_id, action: 'mark_flaky' }),
		);
		const flaky = actionOutcomeOf('mark_flaky', flakyContent);
		assert.equal(flaky.action, 'mark_flaky');
		const change = flaky.action === 'mark_flaky' ? flaky.change : null;
		assert.equal(change?.changeId, flakyContent['change_id']);
		assert.equal(change?.files[0]?.path, 'qa/cases/PROJ-142/TC-901.yaml');
		assert.match(change?.files[0]?.diff ?? '', /failure_group/);

		const fix = actionOutcomeOf(
			'fix_test',
			sc(
				await tools.triageAction({
					triage_id: triageId,
					group_id: catalog.group_id,
					action: 'fix_test',
					healer: 'test-agents',
				}),
			),
		);
		assert.equal(fix.action, 'fix_test');
		const entries = fix.action === 'fix_test' ? fix.entries : [];
		assert.equal(entries.length, 3);
		assert.ok(entries.every((e) => e.mode === 'healer_directive'));
		assert.match(entries[0]?.test ?? '', /catalog\.spec\.ts/);

		const ui: TriageUi = {
			outcomes: new Map<string, ActionOutcome>([
				[bruno.group_id, flaky],
				[catalog.group_id, fix],
			]),
			resolutions: new Map(),
			errors: new Map(),
		};
		const html = renderTriage(sc(triage), ui).html;
		assert.equal(countOf(html, 'triage-change-diff'), 1);
		assert.equal(countOf(html, 'triage-accept-btn'), 1);
		assert.equal(countOf(html, 'triage-reject-btn'), 1);
		assert.equal(countOf(html, 'triage-fix-entry'), 3);
	});
});

// ---------------------------------------------------------------------------------------------------------------

describe('TriageTools over MCP (tools/list, tools/call)', () => {
	let moduleRef: TestingModule;
	let client: Client;
	let root: string;

	before(async () => {
		const s = await setup();
		roots.splice(roots.indexOf(s.root), 1);
		root = s.root;
		moduleRef = await Test.createTestingModule({
			imports: [McpModule.forRoot({ name: 'qa-studio-test', version: '0.0.0' })],
			providers: [TriageTools, { provide: TRIAGE_TOOL_DEPS, useValue: s.deps }],
		}).compile();
		await moduleRef.init();
		client = await connectMcpClient(moduleRef);
	});

	after(async () => {
		await client?.close();
		await moduleRef?.close();
		await rm(root, { recursive: true, force: true });
	});

	test('REQ-001 (qa-studio-output-schema): both tools declare an object outputSchema with the result envelope', async () => {
		const { tools } = await client.listTools();
		for (const name of [TRIAGE_TOOL, TRIAGE_ACTION_TOOL]) {
			const schema = tools.find((t) => t.name === name)?.outputSchema;
			assert.equal(schema?.type, 'object', name);
			assert.ok(Object.keys(schema?.properties ?? {}).includes('outcome'), name);
		}
	});

	test('REQ-004 c1: lists qa_triage and qa_triage_action on the Triage view, model and app', async () => {
		const { tools } = await client.listTools();
		const byName = new Map(tools.map((t) => [t.name, t]));
		for (const name of [TRIAGE_TOOL, TRIAGE_ACTION_TOOL]) {
			const ui = (byName.get(name)?._meta as { ui?: { resourceUri?: string; visibility?: string[] } })?.ui;
			assert.equal(ui?.resourceUri, TRIAGE_URI, name);
			assert.equal(ui?.visibility, undefined, name);
		}
		const action = byName.get(TRIAGE_ACTION_TOOL)?.inputSchema as { properties?: Record<string, { enum?: string[] }> };
		assert.deepEqual(action.properties?.['action']?.enum, ['fix_test', 'report_bug', 'mark_flaky']);
	});

	test('REQ-004 c12, c16: tools/list documents playwright-mcp as the default healer and test-agents as unverified', async () => {
		const { tools } = await client.listTools();
		const action = tools.find((t) => t.name === TRIAGE_ACTION_TOOL);
		const healer = ((action?.inputSchema ?? {}) as { properties?: Record<string, { description?: string }> })
			.properties?.['healer'];
		assert.match(String(healer?.description), /playwright-mcp \(default\)/);
		assert.match(String(healer?.description), /test-agents[^.]*not verified by the P0 spike/);
		assert.match(String(action?.description), /healer playwright-mcp, the default/);
		assert.doesNotMatch(String(action?.description), /test-agents, the default/);
	});

	test('REQ-004 c14: tools/list shows case_ids in the qa_triage_action input schema (TL sess-qa-studio-358)', async () => {
		const { tools } = await client.listTools();
		const action = tools.find((t) => t.name === TRIAGE_ACTION_TOOL)?.inputSchema as {
			properties?: Record<string, Record<string, unknown>>;
			required?: string[];
		};
		const caseIds = action.properties?.['case_ids'];
		assert.ok(caseIds, JSON.stringify(action.properties));
		assert.equal(caseIds['type'], 'array');
		assert.equal(caseIds['minItems'], 1);
		assert.equal(caseIds['maxItems'], 5);
		assert.equal((caseIds['items'] as { pattern?: string })?.pattern, '^TC-\\d{3,}$');
		assert.match(String(caseIds['description']), /mark_flaky/);
		assert.ok(!(action.required ?? []).includes('case_ids'));
	});

	test('REQ-004 c14: tools/call of mark_flaky with an unlinked case_ids entry is a refused result naming it', async () => {
		const triage = await client.callTool({ name: TRIAGE_TOOL, arguments: LOCAL_SOURCE });
		const content = triage.structuredContent as { triage_id: string; groups: GroupData[] };
		const group = content.groups.find((g) => g.results.some((x) => x.case_link === 'TC-901'));
		assert.ok(group);
		const r = await client.callTool({
			name: TRIAGE_ACTION_TOOL,
			arguments: { triage_id: content.triage_id, group_id: group.group_id, action: 'mark_flaky', case_ids: ['TC-999'] },
		});
		assert.equal(r.isError, undefined, JSON.stringify(r));
		const out = r.structuredContent as { outcome: string; code: string; named: { kind: string; name: string }[] };
		assert.equal(out.outcome, 'refused');
		assert.equal(out.code, 'NO_LINKED_RESULT');
		assert.deepEqual(
			out.named.map((n) => [n.kind, n.name]),
			[['case', 'TC-999']],
		);
	});

	test('REQ-004 c3: tools/call of qa_triage returns the groups as structuredContent', async () => {
		const r = await client.callTool({ name: TRIAGE_TOOL, arguments: LOCAL_SOURCE });
		assert.equal(r.isError, undefined, JSON.stringify(r));
		const content = r.structuredContent as Record<string, unknown>;
		assert.equal(content['status'], 'done');
		assert.equal((content['groups'] as unknown[]).length, 3);
	});
});
