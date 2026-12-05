import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { QaFault, QaRefusal } from '../domain/errors.ts';
import type { FsStat, ProjectFs, RelPath, WalkResult } from '../ports/index.ts';
import { STAGING_ROOT, SUBMIT_TOOL } from './automation.service.ts';
import type { EnvironmentAllowlist } from './project-context.ts';
import { SessionStore } from './session-store.ts';
import { TRIAGE_SESSION_KIND, type TriageGroup, type TriageResult, type TriageSnapshot } from './triage.service.ts';
import {
	DEFAULT_HEALER,
	type FixTestContext,
	type FixTestItem,
	type FixTestResult,
	TriageFixTestService,
} from './triage-fix-test.ts';

// ---- fakes -------------------------------------------------------------------------------------------------------

class MemoryFs implements ProjectFs {
	readonly root = '/work/shop';
	readonly #files: Map<string, string>;
	readonly reads: string[] = [];

	constructor(files: Record<string, string>) {
		this.#files = new Map(Object.entries(files));
	}

	async readText(path: RelPath): Promise<string> {
		this.reads.push(path);
		const text = this.#files.get(path);
		if (text === undefined) throw new QaFault('INTERNAL', `not found: ${path}`);
		return text;
	}

	async readBytes(path: RelPath): Promise<Uint8Array> {
		return new TextEncoder().encode(await this.readText(path));
	}

	async stat(path: RelPath): Promise<FsStat | null> {
		return this.#files.has(path) ? { kind: 'file', size: 0, mtimeMs: 0 } : null;
	}

	async list(): Promise<readonly string[]> {
		return [];
	}

	async walk(): Promise<WalkResult> {
		return { files: [], truncated: false };
	}
}

function allowlistOf(entries: { origin: string; reviewed: boolean }[] | undefined): EnvironmentAllowlist {
	if (entries === undefined) return { state: 'absent', entries: [], unreviewed: [] };
	return {
		state: entries.length === 0 ? 'empty' : 'present',
		entries: entries.map((e) => ({ ...e, source: 'test' })),
		unreviewed: entries.filter((e) => !e.reviewed).map((e) => e.origin),
	};
}

const ALLOWLIST = allowlistOf([
	{ origin: 'https://staging.shop.example', reviewed: true },
	{ origin: 'http://localhost:3000', reviewed: false },
]);

const BRU = [
	'meta {',
	'  name: get cart',
	'  type: http',
	'  tags: [TC-009]',
	'}',
	'',
	'get {',
	'  url: {{baseUrl}}/cart',
	'}',
	'',
].join('\n');

const FILES: Record<string, string> = {
	'tests/e2e/login.spec.ts': "test('login', { tag: ['@TC-008'] }, async () => {});\n",
	'api-tests/cart/get-cart.bru': BRU,
};

const WEB_RESULT: TriageResult = {
	test: 'tests/e2e/login.spec.ts > Login rejects a wrong password',
	framework: 'playwright',
	test_path: 'tests/e2e/login.spec.ts',
	title: 'Login rejects a wrong password',
	status: 'failed',
	case_link: 'TC-008',
	source_file: 'allure-results/a-result.json',
	evidence: {
		message: "Timeout 5000ms exceeded waiting for getByRole('button', { name: 'Sign in' })",
		trace_frame: 'tests/e2e/login.spec.ts:14',
		attachments: [{ name: 'screenshot', type: 'image/png' }],
	},
};

const WEB_UNLINKED: TriageResult = {
	...WEB_RESULT,
	test: 'tests/e2e/login.spec.ts > Login shows the form',
	title: 'Login shows the form',
	case_link: undefined,
	evidence: { message: 'token: <redacted> expired for <email>', attachments: [] },
};

const BRU_RESULT: TriageResult = {
	test: 'api-tests/cart/get-cart.bru > get cart',
	framework: 'bruno',
	test_path: 'api-tests/cart/get-cart.bru',
	title: 'get cart',
	status: 'failed',
	case_link: 'TC-009',
	source_file: 'bruno-results/report.json',
	evidence: { message: 'expected 200 but got 500', failing_check: 'res.status eq 200', attachments: [] },
};

function group(results: TriageResult[], id = 'FG-3f9a1c2e'): TriageGroup {
	return {
		group_id: id,
		label: 'Sign in button not found',
		label_source: 'default',
		default_label: 'Sign in button not found',
		kind: 'signature',
		classes: ['timeout'],
		results,
	};
}

function snapshot(groups: TriageGroup[]): TriageSnapshot {
	return {
		triage_id: 'unused',
		source: { kind: 'local', paths: [] },
		read_at: '2026-11-26T10:00:00.000Z',
		groups,
		unparsed: [],
		missing: [],
		skipped: [],
		counts: { results: 3, failed: 3, groups: groups.length, unparsed: 0 },
	};
}

interface Setup {
	readonly service: TriageFixTestService;
	readonly triageId: string;
	readonly fs: MemoryFs;
}

function setup(
	results: TriageResult[] = [WEB_RESULT, BRU_RESULT],
	overrides: Partial<FixTestContext> = {},
	files: Record<string, string> = FILES,
): Setup {
	const store = new SessionStore();
	const triageId = store.put(TRIAGE_SESSION_KIND, snapshot([group(results)]));
	const fs = new MemoryFs(files);
	const context: FixTestContext = { allowlist: ALLOWLIST, config: { status: 'valid' }, ...overrides };
	return { service: new TriageFixTestService({ fs, store, context }), triageId, fs };
}

function only(result: FixTestResult, kind: FixTestItem['kind']): FixTestItem {
	const items = result.items.filter((i) => i.kind === kind);
	assert.equal(items.length, 1, `one ${kind}`);
	return items[0] as FixTestItem;
}

function text(item: FixTestItem): string {
	return item.directive.join('\n');
}

// ---- gate --------------------------------------------------------------------------------------------------------

describe('fix-test allowlist gate', () => {
	for (const [name, allowlist] of [
		['absent', allowlistOf(undefined)],
		['empty', allowlistOf([])],
	] as const) {
		test(`REQ-003 c14: refuses ENV_ALLOWLIST_EMPTY when the allowlist is ${name}, before any directive`, async () => {
			const { service, triageId, fs } = setup(undefined, { allowlist });
			await assert.rejects(
				service.fixTest({ triage_id: triageId, group_id: 'FG-3f9a1c2e' }),
				(e: unknown) =>
					e instanceof QaRefusal &&
					e.code === 'ENV_ALLOWLIST_EMPTY' &&
					e.message.includes(name) &&
					e.named.some((n) => n.name === 'environment_allowlist'),
			);
			assert.deepEqual(fs.reads, [], 'no file read before the gate');
		});
	}

	test('REQ-003 c14: an allowlist made unreadable by an invalid config is refused and names the keys', async () => {
		const { service, triageId } = setup(undefined, {
			allowlist: allowlistOf(undefined),
			config: {
				status: 'invalid',
				keys: ['environment_allowlist'],
				fault: new QaFault('CONFIG_INVALID', 'bad config'),
			},
		});
		await assert.rejects(
			service.fixTest({ triage_id: triageId, group_id: 'FG-3f9a1c2e', healer: 'playwright-mcp' }),
			(e: unknown) =>
				e instanceof QaRefusal &&
				e.code === 'ENV_ALLOWLIST_EMPTY' &&
				/invalid \(environment_allowlist\)/.test(e.message),
		);
	});

	test('the group comes from the triage snapshot; an unknown group is RESULT_EXPIRED', async () => {
		const { service, triageId } = setup();
		await assert.rejects(
			service.fixTest({ triage_id: triageId, group_id: 'FG-00000000' }),
			(e: unknown) => e instanceof QaFault && e.code === 'RESULT_EXPIRED',
		);
	});
});

// ---- web, healer directive -----------------------------------------------------------------------------------------

describe('fix-test web, Test Agents healer directive', () => {
	// Premise change by spec 1.2.5 (sess-qa-studio-391; checkpoint sess-qa-studio-390): the default healer is
	// playwright-mcp (the healing brief, REQ-004 c16); test-agents is an explicit option the P0 spike did not verify.
	test('REQ-004 c16: an omitted healer defaults to playwright-mcp and gives the healing brief', async () => {
		assert.equal(DEFAULT_HEALER, 'playwright-mcp');
		const { service, triageId } = setup();
		const result = await service.fixTest({ triage_id: triageId, group_id: 'FG-3f9a1c2e' });
		assert.equal(result.healer, 'playwright-mcp');
		assert.equal(result.items.filter((i) => i.kind === 'healer_directive').length, 0);
		const item = only(result, 'healing_brief');
		assert.match(text(item), /Playwright MCP/);
		assert.match(text(item), /healer: test-agents[^\n]*not verified by the P0 spike/, 'names the explicit option');
	});

	test('REQ-004 c12: explicit healer test-agents gives a healer directive with the Mode A staging rule', async () => {
		for (const healer of ['test-agents'] as const) {
			const { service, triageId } = setup();
			const result = await service.fixTest({ triage_id: triageId, group_id: 'FG-3f9a1c2e', healer });
			assert.equal(result.action, 'fix_test');
			assert.equal(result.healer, 'test-agents');
			assert.equal(result.group_id, 'FG-3f9a1c2e');
			const item = only(result, 'healer_directive');
			assert.equal(item.test_path, 'tests/e2e/login.spec.ts');
			assert.equal(item.case_id, 'TC-008');
			assert.ok(item.staging_rule.folder.startsWith(`${STAGING_ROOT}/`));
			assert.equal(item.staging_rule.folder, `${STAGING_ROOT}/${item.change_key}/`);
			assert.match(item.change_key, /^fix-FG-3f9a1c2e-\d+$/);
			const t = text(item);
			assert.match(t, /Playwright Test Agents healer/);
			assert.ok(t.includes(item.staging_rule.folder));
			assert.match(t, /never write in the project/);
		}
	});

	test('REQ-004 c12: the directive is marked unverified and points to the default healing brief when there is no healer', async () => {
		const { service, triageId } = setup();
		const item = only(
			await service.fixTest({ triage_id: triageId, group_id: 'FG-3f9a1c2e', healer: 'test-agents' }),
			'healer_directive',
		);
		assert.match(text(item), /not verified by the P0 spike/);
		assert.match(text(item), /qa_triage_action again without healer[^\n]*healing brief/);
	});

	test('REQ-003 c13: the directive passes the allowlist and says only those hosts may be opened', async () => {
		const { service, triageId } = setup();
		const result = await service.fixTest({ triage_id: triageId, group_id: 'FG-3f9a1c2e', healer: 'test-agents' });
		assert.deepEqual(result.allowlist.origins, ['https://staging.shop.example', 'http://localhost:3000']);
		assert.deepEqual(result.allowlist.unreviewed, ['http://localhost:3000']);
		const t = text(only(result, 'healer_directive'));
		assert.match(
			t,
			/Open only these origins \(environment allowlist\): https:\/\/staging\.shop\.example, http:\/\/localhost:3000/,
		);
		assert.ok(result.warnings.some((w) => w.includes('http://localhost:3000')));
	});

	test('REQ-004 c9: the directive asks the host to submit through qa_submit_change with purpose fix_test', async () => {
		const { service, triageId } = setup();
		const item = only(
			await service.fixTest({ triage_id: triageId, group_id: 'FG-3f9a1c2e', healer: 'test-agents' }),
			'healer_directive',
		);
		assert.equal(item.submit.tool, SUBMIT_TOOL);
		assert.equal(item.submit.purpose, 'fix_test');
		assert.equal(item.submit.case_id, 'TC-008');
		assert.deepEqual(item.submit.paths, ['tests/e2e/login.spec.ts']);
		assert.match(text(item), /qa_submit_change \{purpose: "fix_test", case_id: "TC-008"/);
		assert.match(text(item), /nothing is written before the engineer accepts/);
	});
});

// ---- web, healing brief ----------------------------------------------------------------------------------------------

describe('fix-test web, healing brief (playwright-mcp)', () => {
	test('REQ-004 c16: healer playwright-mcp gives a healing brief with failed step, error, evidence and allowlist', async () => {
		const { service, triageId } = setup();
		const result = await service.fixTest({ triage_id: triageId, group_id: 'FG-3f9a1c2e', healer: 'playwright-mcp' });
		assert.equal(result.healer, 'playwright-mcp');
		assert.equal(
			result.items.filter((i) => i.kind === 'healer_directive').length,
			0,
			'no Test Agents directive in brief mode',
		);
		const item = only(result, 'healing_brief');
		assert.ok(item.kind === 'healing_brief');
		assert.equal(item.failed_step.title, 'Login rejects a wrong password');
		assert.equal(item.failed_step.location, 'tests/e2e/login.spec.ts:14');
		assert.equal(item.error, WEB_RESULT.evidence.message);
		assert.deepEqual(item.evidence.attachments, [{ name: 'screenshot', type: 'image/png' }]);
		assert.deepEqual(item.allowlist.origins, ['https://staging.shop.example', 'http://localhost:3000']);
		const t = text(item);
		assert.match(t, /Playwright MCP/);
		assert.match(t, /Failed step: Login rejects a wrong password at tests\/e2e\/login\.spec\.ts:14/);
		assert.match(t, /Error: Timeout 5000ms/);
		assert.match(t, /Open only these origins/);
		assert.ok(t.includes(`${STAGING_ROOT}/${item.change_key}/`), 'Mode A staging rule');
		assert.match(t, /qa_submit_change \{purpose: "fix_test"/);
	});

	test('REQ-004 c16: evidence in the brief is masked (D10) and attachment content is never included', async () => {
		const { service, triageId } = setup([
			{
				...WEB_UNLINKED,
				evidence: { message: 'login as jane.doe@example.com failed: password=hunter22', attachments: [] },
			},
		]);
		const item = only(
			await service.fixTest({ triage_id: triageId, group_id: 'FG-3f9a1c2e', healer: 'playwright-mcp' }),
			'healing_brief',
		);
		assert.ok(item.kind === 'healing_brief');
		assert.ok(!item.error.includes('jane.doe@example.com'));
		assert.ok(!item.error.includes('hunter22'));
		assert.ok(!text(item).includes('hunter22'));
	});

	test('REQ-004 c12: a web result without a case link still gets a directive, without case_id', async () => {
		const { service, triageId } = setup([WEB_UNLINKED]);
		const item = only(
			await service.fixTest({ triage_id: triageId, group_id: 'FG-3f9a1c2e', healer: 'test-agents' }),
			'healer_directive',
		);
		assert.equal(item.case_id, undefined);
		assert.equal(item.submit.case_id, undefined);
		assert.doesNotMatch(text(item), /case_id/);
	});
});

// ---- Bruno, .bru regeneration ------------------------------------------------------------------------------------

describe('fix-test Bruno, .bru regeneration', () => {
	for (const healer of [undefined, 'test-agents', 'playwright-mcp'] as const) {
		// Premise change by TL decision sess-qa-studio-329: fix-test no longer returns the .bru content (`current_bru`).
		// The item names the path and the masked evidence; the directive tells the host to read the file from disk.
		test(`REQ-004 c12: a Bruno result names the .bru path and masked evidence for regeneration, never its content (healer ${healer ?? 'omitted'})`, async () => {
			const { service, triageId, fs } = setup();
			const result = await service.fixTest({ triage_id: triageId, group_id: 'FG-3f9a1c2e', healer });
			const item = only(result, 'bru_regeneration');
			assert.ok(item.kind === 'bru_regeneration');
			assert.equal(item.test_path, 'api-tests/cart/get-cart.bru');
			assert.ok(!('current_bru' in item), 'no current_bru');
			assert.ok(!JSON.stringify(result).includes('get {'), 'the .bru content is not returned');
			assert.deepEqual(fs.reads, [], 'the .bru content is not read');
			assert.equal(item.evidence.message, 'expected 200 but got 500');
			assert.equal(item.evidence.failing_check, 'res.status eq 200');
			assert.equal(item.case_id, 'TC-009');
			const t = text(item);
			assert.match(t, /regenerate/i);
			assert.match(t, /Read the current file from disk at api-tests\/cart\/get-cart\.bru/);
			assert.doesNotMatch(t, /current_bru/);
			assert.match(t, /tags: \[TC-009\]/);
			assert.match(t, /process\.env/);
			assert.ok(t.includes(`${STAGING_ROOT}/${item.change_key}/`));
			assert.match(
				t,
				/qa_submit_change \{purpose: "fix_test", case_id: "TC-009", files: \[\{path: "api-tests\/cart\/get-cart\.bru"/,
			);
			assert.equal(item.submit.tool, SUBMIT_TOOL);
		});
	}

	test('REQ-004 c12: a missing .bru is skipped and named; the rest is still directed', async () => {
		const { service, triageId } = setup(undefined, {}, { 'tests/e2e/login.spec.ts': 'x' });
		const result = await service.fixTest({ triage_id: triageId, group_id: 'FG-3f9a1c2e' });
		assert.equal(result.items.length, 1);
		assert.equal(result.items[0]?.kind, 'healing_brief');
		assert.equal(result.skipped.length, 1);
		assert.equal(result.skipped[0]?.test_path, 'api-tests/cart/get-cart.bru');
		assert.match(result.skipped[0]?.reason ?? '', /is not a readable file/);
	});

	test('REQ-004 c12: an unsafe test path (absolute, .., dot folder) is skipped, never read', async () => {
		const bad = ['/etc/passwd.bru', '../other/x.bru', 'api-tests/.secret/x.bru'];
		const { service, triageId, fs } = setup(bad.map((p, i) => ({ ...BRU_RESULT, test: `t${i}`, test_path: p })));
		const result = await service.fixTest({ triage_id: triageId, group_id: 'FG-3f9a1c2e' });
		assert.equal(result.items.length, 0);
		assert.deepEqual(
			result.skipped.map((s) => s.test_path),
			bad,
		);
		assert.deepEqual(fs.reads, []);
	});
});

// ---- whole output --------------------------------------------------------------------------------------------------

describe('fix-test output', () => {
	test('REQ-004 c9: every output asks the host to submit through qa_submit_change; change keys are distinct', async () => {
		for (const healer of [undefined, 'test-agents', 'playwright-mcp'] as const) {
			const { service, triageId } = setup([WEB_RESULT, WEB_UNLINKED, BRU_RESULT]);
			const result = await service.fixTest({ triage_id: triageId, group_id: 'FG-3f9a1c2e', healer });
			assert.equal(result.items.length, 3);
			assert.equal(result.submit_tool, SUBMIT_TOOL);
			for (const item of result.items) {
				assert.ok(text(item).includes(SUBMIT_TOOL), `${item.kind} names ${SUBMIT_TOOL}`);
			}
			assert.equal(new Set(result.items.map((i) => i.change_key)).size, 3);
			assert.ok(result.next_step.includes(SUBMIT_TOOL));
		}
	});
});
