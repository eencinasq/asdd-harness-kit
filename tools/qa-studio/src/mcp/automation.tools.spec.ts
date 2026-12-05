/**
 * TASK-097: MCP tools qa_automate, qa_submit_change, qa_resolve_change (design §5.3, §5.4, §6; REQ-003 c1, c2, c4, c5,
 * c6, c9, c12, c14). Real adapters on a temp copy of test/fixtures/project, through the production factory.
 */
import 'reflect-metadata';

import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, afterEach, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import type { Client } from '@modelcontextprotocol/client';
import { CLIENT_CAPABILITIES_META_KEY, isInputRequiredResult } from '@modelcontextprotocol/server';
import { type McpContext, McpModule } from '@nestjs/mcp';
import { connectMcpClient } from '@nestjs/mcp/testing';
import { Test, type TestingModule } from '@nestjs/testing';

import { NodeProjectFs } from '../adapters/node-project-fs.ts';
import { parseYaml } from '../adapters/yaml-codec.ts';
import { loadProjectContext, type ProjectContext } from '../application/project-context.ts';
import { MAX_CHANGE_FILE_BYTES, MAX_CHANGE_FILES } from '../application/reviewable-change.service.ts';
import { SessionStore } from '../application/session-store.ts';
import type { EventLogger } from '../common/logger.ts';
import { createRedactor } from '../domain/redaction.ts';
import {
	ACCEPT_CONFIRM_QUESTION,
	AUTOMATE_TOOL,
	AUTOMATION_TOOL_DEPS,
	type AutomationToolDeps,
	AutomationTools,
	createAutomationServices,
	RESOLVE_CHANGE_TOOL,
	SUBMIT_CHANGE_TOOL,
	SubmitChangeInputSchema,
} from './automation.tools.ts';
import { type PresentedResult, ResultPresenter } from './result-presenter.ts';

const FIXTURE = fileURLToPath(new URL('../../test/fixtures/project', import.meta.url));
const CASES_URI = 'ui://qa-studio/cases.html';
const silentLogger: EventLogger = { event: () => {} };

/** Handles without digit runs, so the D10 redactor never masks a `change_id` (see cases.tools.spec.ts). */
let handleSeq = 0;
const newSessions = (): SessionStore => new SessionStore({ newId: () => `handle-${(++handleSeq).toString(36)}` });

const NEW_SPEC = 'tests/e2e/checkout.spec.ts';
const webTest = (tag = '@TC-001', url = '/'): string =>
	[
		"import { expect, test } from '@playwright/test';",
		'',
		`test('signs in', { tag: '${tag}' }, async ({ page }) => {`,
		`  await page.goto('${url}');`,
		"  await expect(page.getByRole('main')).toBeVisible();",
		'});',
		'',
	].join('\n');

const roots: string[] = [];

async function copyFixture(): Promise<string> {
	const dir = await mkdtemp(join(tmpdir(), 'qa-automation-tools-'));
	roots.push(dir);
	await cp(FIXTURE, dir, { recursive: true });
	return realpath(dir);
}

function openContextAt(root: string): () => Promise<ProjectContext> {
	return async () =>
		loadProjectContext({
			project: { root, source: 'flag' },
			fs: await NodeProjectFs.open(root),
			parseConfig: (text, source) => parseYaml(text, { source }),
		});
}

interface Setup {
	readonly root: string;
	readonly tools: AutomationTools;
	readonly deps: AutomationToolDeps;
}

async function setup(): Promise<Setup> {
	const root = await copyFixture();
	const sessions = newSessions();
	const presenter = new ResultPresenter({
		project: { root, source: 'flag' },
		sessions,
		redactor: createRedactor({ env: {} }),
		logger: silentLogger,
	});
	const deps: AutomationToolDeps = {
		presenter,
		openContext: openContextAt(root),
		...createAutomationServices({ sessions }),
	};
	return { root, tools: new AutomationTools(deps), deps };
}

afterEach(async () => {
	await Promise.all(roots.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

const sc = (r: unknown): Record<string, unknown> => (r as PresentedResult).structuredContent;

function presented(r: unknown): PresentedResult {
	assert.ok(!isInputRequiredResult(r), 'expected a presented result, got an input request');
	return r as PresentedResult;
}

async function exists(path: string): Promise<boolean> {
	try {
		await stat(path);
		return true;
	} catch {
		return false;
	}
}

function capableCtx(inputResponses?: Record<string, unknown>): McpContext {
	return {
		era: 'modern',
		server: { mcpReq: { envelope: { [CLIENT_CAPABILITIES_META_KEY]: { elicitation: {} } }, inputResponses } },
	} as unknown as McpContext;
}

async function submitWeb(tools: AutomationTools, path = NEW_SPEC): Promise<string> {
	const r = presented(
		await tools.submitChange({ purpose: 'automate', case_id: 'TC-001', files: [{ path, content: webTest() }] }),
	);
	assert.equal(sc(r).outcome, 'ok', JSON.stringify(sc(r)));
	return sc(r).change_id as string;
}

describe('AutomationTools: qa_automate', () => {
	// Premise change by spec 1.2.5 (sess-qa-studio-391; checkpoint sess-qa-studio-390): an omitted generator now gives
	// the generation brief (playwright-mcp, verified by spike S4); test-agents is an explicit, unverified option.
	test('REQ-003 c1: an approved web case without generator gets the generation brief (default playwright-mcp)', async () => {
		const { tools } = await setup();
		const r = presented(await tools.automate({ case_id: 'TC-001' }));
		assert.equal(r.isError, undefined, JSON.stringify(sc(r)));
		assert.equal(sc(r).outcome, 'ok', JSON.stringify(sc(r)));
		assert.equal(sc(r).mode, 'generation_brief');
		assert.ok(Array.isArray(sc(r).suggested_locators) && (sc(r).suggested_locators as unknown[]).length > 0);
		assert.equal((sc(r).case as { id: string }).id, 'TC-001');
		const allowlist = sc(r).allowlist as { origins: string[]; unreviewed: string[] };
		assert.ok(allowlist.origins.includes('https://staging.shop.example'));
		assert.ok(allowlist.unreviewed.includes('https://staging.shop.example'));
		assert.match((sc(r).staging_rule as { folder: string }).folder, /^\$TMPDIR\/qa-studio\//);
		assert.equal(sc(r).target_location, 'tests/e2e');
		assert.match(r.content[0].text, /@TC-001/);
		assert.match(r.content[0].text, /qa_submit_change/);
		assert.match(r.content[0].text, /generator: test-agents/);
	});

	test('REQ-003 c12: explicit generator test-agents still gives the Test Agents directive', async () => {
		const { tools } = await setup();
		const r = presented(await tools.automate({ case_id: 'TC-001', generator: 'test-agents' }));
		assert.equal(sc(r).mode, 'test_agents_directive', JSON.stringify(sc(r)));
		assert.equal(sc(r).suggested_locators, undefined);
		assert.match(r.content[0].text, /not verified by the P0 spike/);
	});

	test('REQ-003 c12: generator playwright-mcp returns a generation brief with suggested locators', async () => {
		const { tools } = await setup();
		const r = presented(await tools.automate({ case_id: 'TC-001', generator: 'playwright-mcp' }));
		assert.equal(sc(r).mode, 'generation_brief', JSON.stringify(sc(r)));
		assert.ok(Array.isArray(sc(r).suggested_locators) && (sc(r).suggested_locators as unknown[]).length > 0);
	});

	test('REQ-003 c2: an approved API case gets the Bruno directive', async () => {
		const { tools } = await setup();
		const r = presented(await tools.automate({ case_id: 'TC-003' }));
		assert.equal(sc(r).mode, 'bruno_directive', JSON.stringify(sc(r)));
		assert.ok(sc(r).bruno !== undefined);
	});

	test('REQ-003 c9: a case that is not approved is refused as a normal result naming its status', async () => {
		const { tools, root } = await setup();
		const draft = (await readFile(join(root, 'qa/cases/PROJ-142/TC-001.yaml'), 'utf8'))
			.replace('id: TC-001', 'id: TC-050')
			.replace('status: approved', 'status: draft');
		await writeFile(join(root, 'qa/cases/PROJ-142/TC-050.yaml'), draft);
		const r = presented(await tools.automate({ case_id: 'TC-050' }));
		assert.equal(r.isError, undefined, JSON.stringify(sc(r)));
		assert.equal(sc(r).outcome, 'refused');
		assert.equal(sc(r).code, 'CASE_NOT_APPROVED');
		assert.match(r.content[0].text, /draft/);
		assert.equal(sc(r).mode, undefined);
	});

	test('REQ-003 c14: an empty environment allowlist is refused before any directive', async () => {
		const { tools, root } = await setup();
		const configPath = join(root, 'qa/qa-studio.yaml');
		const config = await readFile(configPath, 'utf8');
		await writeFile(configPath, config.replace(/environment_allowlist:\n(?: {2}.*\n)+/, 'environment_allowlist: []\n'));
		const r = presented(await tools.automate({ case_id: 'TC-001' }));
		assert.equal(sc(r).outcome, 'refused', JSON.stringify(sc(r)));
		assert.equal(sc(r).code, 'ENV_ALLOWLIST_EMPTY');
		assert.equal(sc(r).mode, undefined);
	});
});

describe('AutomationTools: qa_submit_change', () => {
	test('REQ-003 c4: returns the change with each target path, action and unified diff, and writes nothing', async () => {
		const { tools, root } = await setup();
		const r = presented(
			await tools.submitChange({
				purpose: 'automate',
				case_id: 'TC-001',
				files: [{ path: NEW_SPEC, content: webTest() }],
			}),
		);
		assert.equal(sc(r).outcome, 'ok', JSON.stringify(sc(r)));
		assert.ok(typeof sc(r).change_id === 'string' && sc(r).change_id !== '');
		const files = sc(r).files as { path: string; action: string; diff: string }[];
		assert.equal(files.length, 1);
		assert.equal(files[0]?.path, NEW_SPEC);
		assert.equal(files[0]?.action, 'create');
		assert.match(files[0]?.diff ?? '', /^\+test\('signs in', \{ tag: '@TC-001' \}/m);
		assert.ok(Array.isArray(sc(r).warnings));
		assert.deepEqual(sc(r).page_lists, { files: { total: 1 } });
		assert.match(r.content[0].text, /create tests\/e2e\/checkout\.spec\.ts/);
		assert.match(r.content[0].text, /\+test\('signs in'/);
		assert.equal(await exists(join(root, NEW_SPEC)), false, 'nothing is written before accept');
	});

	test('REQ-003 c4: a modify of an existing test shows the diff against the current file', async () => {
		const { tools, root } = await setup();
		const current = await readFile(join(root, 'tests/e2e/login.spec.ts'), 'utf8');
		const content = current.replace("'not-the-password'", "'still-not-the-password'");
		const r = presented(
			await tools.submitChange({ purpose: 'fix_test', files: [{ path: 'tests/e2e/login.spec.ts', content }] }),
		);
		assert.equal(sc(r).outcome, 'ok', JSON.stringify(sc(r)));
		const [file] = sc(r).files as { action: string; diff: string }[];
		assert.equal(file?.action, 'modify');
		assert.match(file?.diff ?? '', /^\+.*still-not-the-password/m);
		assert.equal(await readFile(join(root, 'tests/e2e/login.spec.ts'), 'utf8'), current);
	});

	test('REQ-003 c8: an unreviewed allowlisted host is a warning the Cases view can show', async () => {
		const { tools } = await setup();
		const r = presented(
			await tools.submitChange({
				purpose: 'automate',
				case_id: 'TC-001',
				files: [{ path: NEW_SPEC, content: webTest('@TC-001', 'https://staging.shop.example/login') }],
			}),
		);
		assert.equal(sc(r).outcome, 'ok', JSON.stringify(sc(r)));
		const warnings = sc(r).warnings as { path: string; reason: string; message: string }[];
		const unreviewed = warnings.find((w) => w.reason === 'unreviewed_host');
		assert.ok(unreviewed, JSON.stringify(warnings));
		assert.equal(unreviewed.path, NEW_SPEC);
		assert.match(unreviewed.message, /staging\.shop\.example/);
	});

	test('REQ-003 c7 / REQ-006 c5: a path outside the write allowlist is a refusal result naming the path', async () => {
		const { tools, root } = await setup();
		const r = presented(
			await tools.submitChange({
				purpose: 'automate',
				case_id: 'TC-001',
				files: [{ path: 'src/app.spec.ts', content: webTest() }],
			}),
		);
		assert.equal(r.isError, undefined, JSON.stringify(sc(r)));
		assert.equal(sc(r).outcome, 'refused');
		assert.equal(sc(r).code, 'PATH_NOT_ALLOWED');
		assert.match(r.content[0].text, /src\/app\.spec\.ts/);
		assert.equal(sc(r).change_id, undefined);
		assert.equal(await exists(join(root, 'src/app.spec.ts')), false);
	});

	test('REQ-003 c3: a test without the case link is refused (CASE_LINK_INVALID), nothing held', async () => {
		const { tools } = await setup();
		const r = presented(
			await tools.submitChange({
				purpose: 'automate',
				case_id: 'TC-001',
				files: [{ path: NEW_SPEC, content: webTest('@smoke') }],
			}),
		);
		assert.equal(sc(r).code, 'CASE_LINK_INVALID', JSON.stringify(sc(r)));
	});

	test('design §6/§7: more than 5 files or a file over 1 MB is a schema error, not an INTERNAL fault', () => {
		const file = { path: NEW_SPEC, content: 'x' };
		const tooMany = SubmitChangeInputSchema.safeParse({
			purpose: 'automate',
			case_id: 'TC-001',
			files: Array.from({ length: MAX_CHANGE_FILES + 1 }, () => file),
		});
		assert.equal(tooMany.success, false);
		const tooBig = SubmitChangeInputSchema.safeParse({
			purpose: 'automate',
			case_id: 'TC-001',
			files: [{ path: NEW_SPEC, content: 'é'.repeat(MAX_CHANGE_FILE_BYTES / 2 + 1) }],
		});
		assert.equal(tooBig.success, false);
		assert.equal(SubmitChangeInputSchema.safeParse({ purpose: 'automate', files: [] }).success, false);
		assert.equal(
			SubmitChangeInputSchema.safeParse({ purpose: 'automate', case_id: 'TC-001', files: [file] }).success,
			true,
		);
	});
});

describe('AutomationTools: qa_resolve_change', () => {
	test('REQ-003 c6: reject writes no file and reports status rejected', async () => {
		const { tools, root } = await setup();
		const changeId = await submitWeb(tools);
		const r = presented(await tools.resolveChange({ change_id: changeId, decision: 'reject' }));
		assert.equal(sc(r).outcome, 'ok', JSON.stringify(sc(r)));
		assert.equal(sc(r).status, 'rejected');
		assert.deepEqual(sc(r).written, []);
		assert.equal(sc(r).change_id, changeId);
		assert.equal(await exists(join(root, NEW_SPEC)), false);
	});

	test('REQ-003 c5: a confirmed accept writes into the effective test location and lists the written paths', async () => {
		const { tools, root } = await setup();
		const changeId = await submitWeb(tools);
		const r = presented(await tools.resolveChange({ change_id: changeId, decision: 'accept', confirm: true }));
		assert.equal(sc(r).outcome, 'ok', JSON.stringify(sc(r)));
		assert.equal(sc(r).status, 'accepted');
		assert.deepEqual(sc(r).written, [NEW_SPEC]);
		assert.equal(await readFile(join(root, NEW_SPEC), 'utf8'), webTest());
		assert.match(r.content[0].text, /accepted/);
	});

	test('REQ-003 c4: accept without confirm and without elicitation returns a text confirmation step and writes nothing', async () => {
		const { tools, root } = await setup();
		const changeId = await submitWeb(tools);
		const r = presented(await tools.resolveChange({ change_id: changeId, decision: 'accept' }));
		assert.equal(sc(r).outcome, 'ok', JSON.stringify(sc(r)));
		assert.equal(sc(r).status, 'pending');
		assert.equal(sc(r).confirmation_required, true);
		assert.equal((sc(r).files as { path: string }[])[0]?.path, NEW_SPEC);
		assert.match(r.content[0].text, /confirm: true/);
		assert.equal(await exists(join(root, NEW_SPEC)), false);
		// The change is still pending: the confirmed call writes it.
		const accepted = presented(await tools.resolveChange({ change_id: changeId, decision: 'accept', confirm: true }));
		assert.equal(sc(accepted).status, 'accepted', JSON.stringify(sc(accepted)));
	});

	test('REQ-003 c5: a client declaring elicitation is asked to confirm, and the confirmed answer writes', async () => {
		const { tools, root } = await setup();
		const changeId = await submitWeb(tools);
		const asked = await tools.resolveChange({ change_id: changeId, decision: 'accept' }, capableCtx());
		assert.ok(isInputRequiredResult(asked), JSON.stringify(asked));
		const requests = (asked as unknown as { inputRequests: Record<string, unknown> }).inputRequests;
		assert.ok(ACCEPT_CONFIRM_QUESTION in requests);
		assert.equal(await exists(join(root, NEW_SPEC)), false);

		const answered = capableCtx({ [ACCEPT_CONFIRM_QUESTION]: { action: 'accept', content: { confirm: true } } });
		const r = presented(await tools.resolveChange({ change_id: changeId, decision: 'accept' }, answered));
		assert.equal(sc(r).status, 'accepted', JSON.stringify(sc(r)));
		assert.equal(await exists(join(root, NEW_SPEC)), true);
	});

	test('REQ-003 c6: a declined confirmation writes nothing and keeps the change pending', async () => {
		const { tools, root } = await setup();
		const changeId = await submitWeb(tools);
		const declined = capableCtx({ [ACCEPT_CONFIRM_QUESTION]: { action: 'decline' } });
		const r = presented(await tools.resolveChange({ change_id: changeId, decision: 'accept' }, declined));
		assert.equal(sc(r).status, 'pending', JSON.stringify(sc(r)));
		assert.equal(await exists(join(root, NEW_SPEC)), false);
	});

	test('design §6: an unknown or already resolved change is a RESULT_EXPIRED fault', async () => {
		const { tools } = await setup();
		const changeId = await submitWeb(tools);
		presented(await tools.resolveChange({ change_id: changeId, decision: 'reject' }));
		const again = presented(await tools.resolveChange({ change_id: changeId, decision: 'reject' }));
		assert.equal(again.isError, true);
		assert.equal(sc(again).code, 'RESULT_EXPIRED');
		const step = presented(await tools.resolveChange({ change_id: 'handle-nope', decision: 'accept' }));
		assert.equal(sc(step).code, 'RESULT_EXPIRED', JSON.stringify(sc(step)));
	});

	test('REQ-003 c5: one shared resolution service: two concurrent accepts write once, the other is RESULT_EXPIRED', async () => {
		const { tools, root } = await setup();
		const changeId = await submitWeb(tools);
		const [a, b] = await Promise.all([
			tools.resolveChange({ change_id: changeId, decision: 'accept', confirm: true }),
			tools.resolveChange({ change_id: changeId, decision: 'accept', confirm: true }),
		]);
		const statuses = [sc(a).status ?? sc(a).code, sc(b).status ?? sc(b).code].sort();
		assert.deepEqual(statuses, ['RESULT_EXPIRED', 'accepted']);
		assert.equal(await readFile(join(root, NEW_SPEC), 'utf8'), webTest());
	});

	test('REQ-003 c7: an accept whose target the current config no longer allows is refused naming the path', async () => {
		const { tools, root } = await setup();
		const changeId = await submitWeb(tools);
		const configPath = join(root, 'qa/qa-studio.yaml');
		const config = await readFile(configPath, 'utf8');
		await writeFile(configPath, config.replace('test_location: tests/e2e', 'test_location: tests/other'));
		const r = presented(await tools.resolveChange({ change_id: changeId, decision: 'accept', confirm: true }));
		assert.equal(r.isError, undefined, JSON.stringify(sc(r)));
		assert.equal(sc(r).code, 'PATH_NOT_ALLOWED');
		assert.match(r.content[0].text, /tests\/e2e\/checkout\.spec\.ts/);
		assert.equal(await exists(join(root, NEW_SPEC)), false);
	});
});

describe('AutomationTools over MCP (tools/list)', () => {
	let moduleRef: TestingModule;
	let client: Client;
	let root: string;

	before(async () => {
		const s = await setup();
		roots.splice(roots.indexOf(s.root), 1);
		root = s.root;
		moduleRef = await Test.createTestingModule({
			imports: [McpModule.forRoot({ name: 'qa-studio-test', version: '0.0.0' })],
			providers: [AutomationTools, { provide: AUTOMATION_TOOL_DEPS, useValue: s.deps }],
		}).compile();
		await moduleRef.init();
		client = await connectMcpClient(moduleRef);
	});

	after(async () => {
		await client?.close();
		await moduleRef?.close();
		await rm(root, { recursive: true, force: true });
	});

	test('REQ-003 c1, c4: lists the three tools on the Cases view; automate and submit are model only', async () => {
		const { tools } = await client.listTools();
		const byName = new Map(tools.map((t) => [t.name, t]));
		const ui = (name: string) =>
			(byName.get(name)?._meta as { ui?: { resourceUri?: string; visibility?: string[] } })?.ui;
		for (const name of [AUTOMATE_TOOL, SUBMIT_CHANGE_TOOL, RESOLVE_CHANGE_TOOL]) {
			assert.equal(ui(name)?.resourceUri, CASES_URI, name);
		}
		assert.deepEqual(ui(AUTOMATE_TOOL)?.visibility, ['model']);
		assert.deepEqual(ui(SUBMIT_CHANGE_TOOL)?.visibility, ['model']);
		assert.equal(ui(RESOLVE_CHANGE_TOOL)?.visibility, undefined);
	});

	test('REQ-001 (qa-studio-output-schema): the three tools declare an object outputSchema with the result envelope', async () => {
		const { tools } = await client.listTools();
		for (const name of [AUTOMATE_TOOL, SUBMIT_CHANGE_TOOL, RESOLVE_CHANGE_TOOL]) {
			const schema = tools.find((t) => t.name === name)?.outputSchema;
			assert.equal(schema?.type, 'object', name);
			assert.ok(Object.keys(schema?.properties ?? {}).includes('outcome'), name);
		}
	});

	test('REQ-003 c1, c12: tools/list documents playwright-mcp as the default generator and test-agents as unverified', async () => {
		const { tools } = await client.listTools();
		const automate = tools.find((t) => t.name === AUTOMATE_TOOL);
		const generator = ((automate?.inputSchema ?? {}) as { properties?: Record<string, { description?: string }> })
			.properties?.['generator'];
		assert.match(String(generator?.description), /playwright-mcp \(default\)/);
		assert.match(String(generator?.description), /test-agents[^.]*not verified by the P0 spike/);
		assert.match(String(automate?.description), /generator playwright-mcp, the default/);
		assert.doesNotMatch(String(automate?.description), /test-agents, the default/);
	});

	test('REQ-003 c9: tools/call of qa_automate on an unknown case is a refusal result, not an error', async () => {
		const r = await client.callTool({ name: AUTOMATE_TOOL, arguments: { case_id: 'TC-777' } });
		assert.equal(r.isError, undefined, JSON.stringify(r));
		assert.equal((r.structuredContent as Record<string, unknown>).outcome, 'refused');
	});
});
