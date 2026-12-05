/**
 * TASK-105: triage over stdio on local results (REQ-004 c1, c3, c7, c12, c13, c14).
 *
 * Spawns the built server the way an MCP host does: `node bin/qa-studio.mjs` (no command = MCP on stdio) through the
 * `@modelcontextprotocol/client` stdio transport. `QA_STUDIO_PROJECT_ROOT` points at a realpath'd temp copy of
 * `test/fixtures/project` (removed afterwards) with the result fixtures of `test/fixtures/results` copied under
 * `results/` and `results_locations` configured. Run `pnpm build` first (dist/main.js).
 *
 * Covers: local Allure and Bruno triage giving groups with masked evidence (c1, c3), the malformed Allure file named in
 * `unparsed` (c7), report_bug text (c13), mark_flaky as a pending change written only after
 * `qa_resolve_change {confirm: true}` (c14), and fix_test answering with the default Playwright MCP healing brief (c16;
 * spec 1.2.5, sess-qa-studio-391) and, for the explicit `healer: test-agents` option, the Test Agents healer directive
 * (c12, not verified by the P0 spike). GitHub runs are covered by the AD04 unit tests: no network here.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
	appendFileSync,
	cpSync,
	existsSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { parse as parseYaml } from 'yaml';

const PACKAGE_ROOT = fileURLToPath(new URL('../..', import.meta.url));
const BIN = join(PACKAGE_ROOT, 'bin/qa-studio.mjs');
const DIST_MAIN = join(PACKAGE_ROOT, 'dist/main.js');
const FIXTURE_PROJECT = join(PACKAGE_ROOT, 'test/fixtures/project');
const FIXTURE_RESULTS = join(PACKAGE_ROOT, 'test/fixtures/results');

/**
 * The malformed fixture `0badf11e-0000-4000-8000-000000000000-result.json`. D10 masks the digit run of its name in
 * the answer (`0badf11e-<number>-result.json`), so the file is matched by its prefix and suffix.
 */
const MALFORMED = /^results\/allure-results\/0badf11e-.*-result\.json$/;
const RESULTS_LOCATIONS = [
	'',
	'results_locations:',
	'  playwright_allure: [results/allure-results]',
	'  bruno: [results/bruno/bruno.json]',
	'',
].join('\n');

/** Sentinels of the fixtures that must never reach an answer (README step 4; REQ-006 c8). */
const SENTINELS = ['fixture-password', 'fixture-session-token'];

type CallResult = Awaited<ReturnType<Client['callTool']>>;

interface Evidence {
	readonly message: string;
	readonly trace_frame?: string;
	readonly failing_check?: string;
	readonly attachments: readonly { name: string; type?: string }[];
}

interface Result {
	readonly test: string;
	readonly framework: string;
	readonly test_path: string;
	readonly title: string;
	readonly status: string;
	readonly case_link?: string;
	readonly source_file: string;
	readonly evidence: Evidence;
}

interface Group {
	readonly group_id: string;
	readonly label: string;
	readonly kind: 'signature' | 'host';
	readonly host?: string;
	readonly results: readonly Result[];
}

interface Structured {
	readonly outcome?: string;
	readonly code?: string;
	readonly [key: string]: unknown;
}

const textOf = (result: CallResult): string =>
	(result.content as Array<{ type: string; text?: string }>).map((c) => c.text ?? '').join('\n');

const structuredOf = (result: CallResult): Structured => (result.structuredContent ?? {}) as Structured;

function assertOk(result: CallResult): Structured {
	assert.notEqual(result.isError, true, textOf(result));
	const sc = structuredOf(result);
	assert.equal(sc.outcome, 'ok', textOf(result));
	return sc;
}

function assertNoSentinel(result: CallResult): void {
	const all = JSON.stringify(result);
	for (const s of SENTINELS) assert.ok(!all.includes(s), `${s} never reaches the answer`);
}

/** sha256 of every file under `root`, keyed by relative path. */
function snapshot(root: string): Map<string, string> {
	const out = new Map<string, string>();
	const walk = (dir: string): void => {
		for (const entry of readdirSync(dir, { withFileTypes: true })) {
			const full = join(dir, entry.name);
			if (entry.isDirectory()) walk(full);
			else out.set(relative(root, full), createHash('sha256').update(readFileSync(full)).digest('hex'));
		}
	};
	walk(root);
	return out;
}

describe('triage over stdio on local results (TASK-105)', () => {
	let projectRoot = '';
	let client: Client;
	let triageId = '';
	let groups: Group[] = [];

	const call = (name: string, args: Record<string, unknown>): Promise<CallResult> =>
		client.callTool({ name, arguments: args });

	const action = (groupId: string, name: string, extra: Record<string, unknown> = {}): Promise<CallResult> =>
		call('qa_triage_action', { triage_id: triageId, group_id: groupId, action: name, ...extra });

	const groupWhere = (pred: (g: Group) => boolean, why: string): Group => {
		const found = groups.find(pred);
		assert.ok(found, `${why}: ${JSON.stringify(groups.map((g) => [g.group_id, g.label]))}`);
		return found;
	};
	const catalogGroup = (): Group =>
		groupWhere((g) => g.results.some((r) => r.test_path.endsWith('catalog.spec.ts')), 'the catalog group');
	const brunoGroup = (): Group => groupWhere((g) => g.results.some((r) => r.framework === 'bruno'), 'the Bruno group');

	before(async () => {
		assert.ok(existsSync(DIST_MAIN), `dist/main.js is missing; run pnpm build first (${DIST_MAIN})`);
		projectRoot = realpathSync(mkdtempSync(join(tmpdir(), 'qa-studio-e2e-triage-')));
		cpSync(FIXTURE_PROJECT, projectRoot, { recursive: true });
		cpSync(join(FIXTURE_RESULTS, 'allure-results'), join(projectRoot, 'results/allure-results'), { recursive: true });
		cpSync(join(FIXTURE_RESULTS, 'bruno'), join(projectRoot, 'results/bruno'), { recursive: true });
		appendFileSync(join(projectRoot, 'qa/qa-studio.yaml'), RESULTS_LOCATIONS);
		const env: Record<string, string> = {};
		for (const [key, value] of Object.entries(process.env)) if (value !== undefined) env[key] = value;
		env['QA_STUDIO_PROJECT_ROOT'] = projectRoot;
		client = new Client({ name: 'qa-studio-e2e', version: '0.0.0' });
		await client.connect(
			new StdioClientTransport({
				command: process.execPath,
				args: [BIN],
				cwd: projectRoot,
				env,
				stderr: 'ignore',
			}),
		);

		// One triage of the configured results locations, shared by the action tests.
		const sc = assertOk(await call('qa_triage', {}));
		assert.equal(sc['status'], 'done', JSON.stringify(sc));
		triageId = sc['triage_id'] as string;
		groups = sc['groups'] as Group[];
	});

	after(async () => {
		await client?.close();
		if (projectRoot !== '') rmSync(projectRoot, { recursive: true, force: true });
	});

	test('the server lists the triage tools and names the temp project root', async () => {
		const { tools } = await client.listTools();
		const names = tools.map((t) => t.name);
		for (const name of ['qa_triage', 'qa_triage_action', 'qa_resolve_change']) {
			assert.ok(names.includes(name), `missing tool ${name}`);
		}
		const again = await call('qa_triage', { triage_id: triageId });
		assert.equal(textOf(again).split('\n')[0], `Project root: ${projectRoot} (from env).`);
	});

	// ---- REQ-004 c1, c3, c7 ----

	test('REQ-004 c1, c3: local Allure and Bruno results are grouped by failure, each result with its case link and masked evidence', async () => {
		assert.match(triageId, /\S/);
		const result = await call('qa_triage', { triage_id: triageId });
		const sc = assertOk(result);
		assertNoSentinel(result);
		const counts = sc['counts'] as { results: number; failed: number; groups: number; unparsed: number };
		assert.equal(counts.failed, 6, JSON.stringify(counts));
		assert.equal(counts.groups, 3, JSON.stringify(counts));
		assert.equal(counts.unparsed, 1, JSON.stringify(counts));
		assert.ok(counts.results >= 9, JSON.stringify(counts));
		for (const g of groups) assert.match(g.group_id, /^FG-[0-9a-f]{8}$/);

		// Allure: one signature group for the three catalog failures (expect(locator).toBeVisible at line 7).
		const catalog = catalogGroup();
		assert.equal(catalog.kind, 'signature');
		assert.equal(catalog.results.length, 3);
		for (const r of catalog.results) {
			assert.equal(r.framework, 'playwright');
			assert.equal(r.status, 'failed');
			assert.equal(r.case_link, undefined, 'the catalog tests carry no case tag');
			assert.match(r.evidence.message, /toBeVisible/);
			assert.match(r.evidence.trace_frame ?? '', /catalog\.spec\.ts:7/);
		}

		// Allure: one host group for the two connection failures to 127.0.0.1:4599.
		const host = groupWhere((g) => g.kind === 'host', 'the host group');
		assert.equal(host.results.length, 2);
		assert.match(host.host ?? '', /127\.0\.0\.1:4599/);
		for (const r of host.results) assert.match(r.evidence.message, /ERR_CONNECTION_REFUSED/);

		// Bruno: the failing assertion of session.bru, linked to TC-901 through its meta tags.
		const bruno = brunoGroup();
		assert.equal(bruno.results.length, 1);
		const [session] = bruno.results;
		assert.equal(session?.case_link, 'TC-901');
		assert.match(session?.test_path ?? '', /session\.bru$/);
		assert.match(session?.evidence.failing_check ?? '', /res\.status/);

		// Passed results are never grouped.
		const linked = groups.flatMap((g) => g.results.map((r) => r.case_link));
		assert.ok(!linked.includes('TC-001') && !linked.includes('TC-002') && !linked.includes('TC-003'));

		assert.match(textOf(result), /3 failure groups from 6 failed results, 1 unparsed file/);
	});

	test('REQ-004 c7: the malformed Allure file is named in unparsed and the rest is triaged', async () => {
		const sc = assertOk(await call('qa_triage', { triage_id: triageId }));
		const unparsed = sc['unparsed'] as { path: string; reason: string }[];
		assert.equal(unparsed.length, 1, JSON.stringify(unparsed));
		assert.match(unparsed[0]?.path ?? '', MALFORMED, JSON.stringify(unparsed));
		assert.equal(unparsed[0]?.reason, 'invalid JSON');
		assert.ok((sc['groups'] as Group[]).length > 0, 'the other files are triaged');
	});

	test('REQ-004 c1, c7: local paths read the same way (Allure folder and Bruno JUnit report)', async () => {
		const result = await call('qa_triage', {
			source: { paths: ['results/allure-results', 'results/bruno/bruno-junit.xml'] },
		});
		const sc = assertOk(result);
		assert.equal(sc['status'], 'done');
		assert.notEqual(sc['triage_id'], triageId, 'a new triage');
		const read = sc['groups'] as Group[];
		assert.equal(read.length, 3, JSON.stringify(read.map((g) => g.label)));
		assert.ok(read.some((g) => g.results.some((r) => r.framework === 'bruno' && r.case_link === 'TC-901')));
		const unparsed = sc['unparsed'] as { path: string }[];
		assert.ok(
			unparsed.some((u) => MALFORMED.test(u.path)),
			JSON.stringify(unparsed),
		);
		assertNoSentinel(result);
	});

	// ---- REQ-004 c13 ----

	test('REQ-004 c13: report_bug returns bug-report text with the case and requirement of a linked result, nothing written', async () => {
		const before = snapshot(projectRoot);
		const result = await action(brunoGroup().group_id, 'report_bug');
		const sc = assertOk(result);
		assertNoSentinel(result);
		assert.equal(sc['action'], 'report_bug');
		const text = sc['text'] as string;
		assert.match(text, /TC-901/);
		assert.match(text, /PROJ-142/);
		assert.match(text, /Session API rejects a missing token/);
		assert.match(text, /res\.status/);
		assert.deepEqual([...snapshot(projectRoot).entries()].sort(), [...before.entries()].sort(), 'text only');
	});

	test('REQ-004 c13: report_bug on results without a case link says so in place of the case and requirement', async () => {
		const sc = assertOk(await action(catalogGroup().group_id, 'report_bug'));
		const text = sc['text'] as string;
		assert.match(text, /no case link/);
		assert.match(text, /toBeVisible/);
	});

	// ---- REQ-004 c14 ----

	test('REQ-004 c14: mark_flaky on results without a case link is refused (NO_LINKED_RESULT) naming them', async () => {
		const before = snapshot(projectRoot);
		const result = await action(catalogGroup().group_id, 'mark_flaky');
		assert.notEqual(result.isError, true, textOf(result));
		const sc = structuredOf(result);
		assert.equal(sc.outcome, 'refused', textOf(result));
		assert.equal(sc.code, 'NO_LINKED_RESULT');
		assert.deepEqual([...snapshot(projectRoot).entries()].sort(), [...before.entries()].sort());
	});

	test('REQ-004 c14: mark_flaky gives a pending change, nothing written until qa_resolve_change {confirm: true} writes the flaky map', async () => {
		const casePath = 'qa/cases/PROJ-142/TC-901.yaml';
		const group = brunoGroup();
		const before = snapshot(projectRoot);

		const proposed = await action(group.group_id, 'mark_flaky');
		const sc = assertOk(proposed);
		assert.equal(sc['status'], 'pending');
		const changeId = sc['change_id'] as string;
		assert.match(changeId, /\S/);
		const files = sc['files'] as { path: string; action: string; diff: string }[];
		assert.deepEqual(
			files.map((f) => f.path),
			[casePath],
		);
		assert.match(files[0]?.diff ?? '', /flaky/);
		assert.deepEqual(
			(sc['marked'] as { case_id: string }[]).map((m) => m.case_id),
			['TC-901'],
		);
		assert.match(textOf(proposed), /nothing written/);
		assert.deepEqual(
			[...snapshot(projectRoot).entries()].sort(),
			[...before.entries()].sort(),
			'a pending change writes nothing',
		);

		const accepted = assertOk(
			await call('qa_resolve_change', { change_id: changeId, decision: 'accept', confirm: true }),
		);
		assert.equal(accepted['status'], 'accepted');
		assert.deepEqual(accepted['written'], [casePath]);

		const after = snapshot(projectRoot);
		const changed = [...after.keys()].filter((k) => after.get(k) !== before.get(k));
		assert.deepEqual(changed, [casePath], 'only the case file changes');
		const written = parseYaml(readFileSync(join(projectRoot, casePath), 'utf8')) as Record<string, unknown>;
		assert.equal(written['id'], 'TC-901');
		assert.equal(written['status'], 'approved', 'the status is kept');
		const flaky = written['flaky'] as Record<string, unknown>;
		assert.equal(flaky['failure_group'], group.group_id);
		assert.match(String(flaky['marked_at']), /^\d{4}-\d{2}-\d{2}/);
		assert.equal(typeof flaky['note'], 'string');
		for (const s of SENTINELS) assert.ok(!JSON.stringify(written).includes(s));
	});

	// ---- REQ-004 c12, c16 ----

	// Premise change by spec 1.2.5 (sess-qa-studio-391; checkpoint sess-qa-studio-390): no healer now means the healing
	// brief (playwright-mcp, REQ-004 c16); test-agents is an explicit option the P0 spike did not verify.
	test('REQ-004 c16: fix_test without a healer returns the Playwright MCP healing brief per failed web test', async () => {
		const before = snapshot(projectRoot);
		const result = await action(catalogGroup().group_id, 'fix_test');
		const sc = assertOk(result);
		assertNoSentinel(result);
		assert.equal(sc['healer'], 'playwright-mcp');
		const items = sc['items'] as { kind: string; directive: string[] }[];
		assert.equal(items.length, 3);
		for (const item of items) {
			assert.equal(item.kind, 'healing_brief');
			const text = item.directive.join('\n');
			assert.match(text, /Playwright MCP/);
			assert.match(text, /healer: test-agents/, 'names the explicit Test Agents option');
		}
		assert.deepEqual(
			[...snapshot(projectRoot).entries()].sort(),
			[...before.entries()].sort(),
			'fix_test writes nothing',
		);
	});

	test('REQ-004 c12: fix_test with explicit healer test-agents returns the Playwright Test Agents healer directive per failed web test', async () => {
		const before = snapshot(projectRoot);
		const group = catalogGroup();
		const result = await action(group.group_id, 'fix_test', { healer: 'test-agents' });
		const sc = assertOk(result);
		assertNoSentinel(result);
		assert.equal(sc['healer'], 'test-agents');
		assert.equal(sc['submit_tool'], 'qa_submit_change');
		const items = sc['items'] as { kind: string; test_path: string; directive: string[]; change_key: string }[];
		assert.equal(items.length, 3);
		for (const item of items) {
			assert.equal(item.kind, 'healer_directive');
			assert.match(item.test_path, /catalog\.spec\.ts$/);
			const text = item.directive.join('\n');
			assert.match(text, /Test Agents healer/);
			assert.match(text, /not verified by the P0 spike/);
			assert.match(text, /again without healer/, 'tells the host how to get the default brief instead');
			assert.match(text, /QA Studio runs nothing/);
		}
		assert.equal(new Set(items.map((i) => i.change_key)).size, 3, 'one change key per item');
		assert.deepEqual(
			[...snapshot(projectRoot).entries()].sort(),
			[...before.entries()].sort(),
			'fix_test writes nothing',
		);
	});

	test('REQ-004 c16: fix_test with healer playwright-mcp returns a healing brief with the failed step, error and allowlist', async () => {
		const result = await action(catalogGroup().group_id, 'fix_test', { healer: 'playwright-mcp' });
		const sc = assertOk(result);
		assert.equal(sc['healer'], 'playwright-mcp');
		const items = sc['items'] as {
			kind: string;
			error: string;
			failed_step: { title: string; location?: string };
			allowlist: { origins: string[] };
			directive: string[];
		}[];
		assert.equal(items.length, 3);
		for (const item of items) {
			assert.equal(item.kind, 'healing_brief');
			assert.match(item.error, /toBeVisible/);
			assert.match(item.failed_step.title, /shows the price of SKU-\d{3}/);
			assert.match(item.failed_step.location ?? '', /catalog\.spec\.ts:7/);
			assert.ok(item.allowlist.origins.includes('http://localhost:3000'), JSON.stringify(item.allowlist));
			assert.match(item.directive.join('\n'), /Playwright MCP/);
		}
	});
});
