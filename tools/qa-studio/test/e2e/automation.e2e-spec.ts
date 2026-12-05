/**
 * TASK-104: automation and reviewable changes over stdio (REQ-003 c3, c4, c5, c6, c7, c8, c9, c10, c14).
 *
 * Spawns the built server the way an MCP host does: `node bin/qa-studio.mjs` (no command = MCP on stdio) through the
 * `@modelcontextprotocol/client` stdio transport. `QA_STUDIO_PROJECT_ROOT` points at a realpath'd temp copy of
 * `test/fixtures/project` (removed afterwards), never the committed fixture. Run `pnpm build` first (dist/main.js).
 *
 * This spec plays the MCP host: it writes the generated test text itself and submits it with `qa_submit_change`.
 * QA Studio never runs it. Covers every refusal of the automation flow (CASE_NOT_APPROVED, ENV_ALLOWLIST_EMPTY,
 * PATH_NOT_ALLOWED, HOST_NOT_ALLOWED, CASE_LINK_INVALID, REQUIREMENT_REF_IN_TEST, CREDENTIAL_LITERAL, CHANGE_STALE),
 * `qa_automate` with the default generator (`playwright-mcp`, a generation brief; spec 1.2.5, sess-qa-studio-391) and
 * with the explicit `test-agents` option (Test Agents directive, not verified by the P0 spike), a
 * content-hash snapshot of the temp project proving no file exists before accept and none after reject, an accept that
 * writes into the effective test location, and RESULT_EXPIRED for a second resolve.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
	cpSync,
	existsSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const PACKAGE_ROOT = fileURLToPath(new URL('../..', import.meta.url));
const BIN = join(PACKAGE_ROOT, 'bin/qa-studio.mjs');
const DIST_MAIN = join(PACKAGE_ROOT, 'dist/main.js');
const FIXTURE_PROJECT = join(PACKAGE_ROOT, 'test/fixtures/project');

const REF = 'PROJ-142';
/** An approved web case of the fixture (credentials QA_LOGIN_EMAIL, QA_LOGIN_PASSWORD). */
const WEB_CASE = 'TC-001';
/** A case this spec adds to the temp copy with status `proposed`. */
const PROPOSED_CASE = 'TC-010';
const CONFIG = 'qa/qa-studio.yaml';
/** The effective Playwright test location of the fixture config (frameworks.playwright.test_location). */
const TEST_LOCATION = 'tests/e2e';

type CallResult = Awaited<ReturnType<Client['callTool']>>;

interface Named {
	readonly kind: string;
	readonly name: string;
	readonly detail?: string;
}

interface Structured {
	readonly outcome?: string;
	readonly code?: string;
	readonly named?: readonly Named[];
	readonly [key: string]: unknown;
}

interface SubmittedFile {
	readonly path: string;
	readonly content: string;
}

const textOf = (result: CallResult): string =>
	(result.content as Array<{ type: string; text?: string }>).map((c) => c.text ?? '').join('\n');

const structuredOf = (result: CallResult): Structured => (result.structuredContent ?? {}) as Structured;

/** Asserts a refusal: a normal result (never `isError`) with the outcome and code, returning its payload. */
function assertRefused(result: CallResult, code: string): Structured {
	assert.notEqual(result.isError, true, `a refusal is a result, not an error: ${textOf(result)}`);
	const sc = structuredOf(result);
	assert.equal(sc.outcome, 'refused', textOf(result));
	assert.equal(sc.code, code, textOf(result));
	assert.match(textOf(result), new RegExp(`\\(${code}\\)`));
	return sc;
}

/** Asserts a fault: `isError` with the code. */
function assertFault(result: CallResult, code: string): Structured {
	assert.equal(result.isError, true, textOf(result));
	const sc = structuredOf(result);
	assert.equal(sc.outcome, 'fault', textOf(result));
	assert.equal(sc.code, code, textOf(result));
	return sc;
}

function assertOk(result: CallResult): Structured {
	assert.notEqual(result.isError, true, textOf(result));
	const sc = structuredOf(result);
	assert.equal(sc.outcome, 'ok', textOf(result));
	return sc;
}

const namedNames = (sc: Structured): string[] => (sc.named ?? []).map((n) => n.name);

/** sha256 of every file under `root`, keyed by relative path (directories show up through their files). */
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

function assertSameSnapshot(before: Map<string, string>, root: string, why: string): void {
	assert.deepEqual([...snapshot(root).entries()].sort(), [...before.entries()].sort(), why);
}

/** A Playwright test as a host generator would write it for TC-001 (the host's text; QA Studio never runs it). */
function hostTest(options: { tags?: readonly string[]; url?: string; password?: string; title?: string } = {}): string {
	const tags = (options.tags ?? [`@${WEB_CASE}`]).map((t) => `'${t}'`).join(', ');
	const url = options.url ?? 'http://localhost:3000/login';
	const password = options.password === undefined ? 'process.env.QA_LOGIN_PASSWORD ?? ""' : `'${options.password}'`;
	return [
		"import { expect, test } from '@playwright/test';",
		'',
		`test('${options.title ?? 'Login succeeds with valid credentials'}', { tag: [${tags}] }, async ({ page }) => {`,
		`\tawait page.goto('${url}');`,
		"\tawait page.getByLabel('Email').fill(process.env.QA_LOGIN_EMAIL ?? '');",
		`\tawait page.getByLabel('Password').fill(${password});`,
		"\tawait page.getByRole('button', { name: 'Sign in' }).click();",
		"\tawait expect(page.getByTestId('account-menu')).toBeVisible();",
		'});',
		'',
	].join('\n');
}

const PROPOSED_CASE_YAML = [
	`id: ${PROPOSED_CASE}`,
	'title: Login remembers the email on the next visit',
	`requirement_ref: ${REF}`,
	'kind: positive',
	'type: web',
	'priority: low',
	'preconditions: A registered account; email in env QA_LOGIN_EMAIL',
	'steps:',
	'  - Sign in with remember me checked',
	'  - Open the login page again',
	'expected: The email field holds the account email',
	'status: proposed',
	'',
].join('\n');

describe('automation and reviewable changes over stdio (TASK-104)', () => {
	let projectRoot = '';
	let outsideDir = '';
	let client: Client;

	const call = (name: string, args: Record<string, unknown>): Promise<CallResult> =>
		client.callTool({ name, arguments: args });

	const automate = (args: Record<string, unknown>): Promise<CallResult> => call('qa_automate', args);

	/** `caseId: null` leaves `case_id` out of the call. */
	const submit = (files: readonly SubmittedFile[], caseId: string | null = WEB_CASE): Promise<CallResult> =>
		call('qa_submit_change', {
			purpose: 'automate',
			...(caseId === null ? {} : { case_id: caseId }),
			files,
		});

	const resolve = (changeId: string, decision: 'accept' | 'reject', confirm?: boolean): Promise<CallResult> =>
		call('qa_resolve_change', {
			change_id: changeId,
			decision,
			...(confirm === undefined ? {} : { confirm }),
		});

	/** Submits valid files and returns the pending change id. */
	async function submitValid(files: readonly SubmittedFile[]): Promise<{ id: string; sc: Structured }> {
		const sc = assertOk(await submit(files));
		assert.equal(sc['status'], 'pending');
		const id = sc['change_id'];
		assert.equal(typeof id, 'string');
		return { id: id as string, sc };
	}

	/** Runs `body` with `qa/qa-studio.yaml` replaced by `text`, restoring the original afterwards. */
	async function withConfig(text: string, body: () => Promise<void>): Promise<void> {
		const path = join(projectRoot, CONFIG);
		const original = readFileSync(path, 'utf8');
		writeFileSync(path, text);
		try {
			await body();
		} finally {
			writeFileSync(path, original);
		}
	}

	const configWithAllowlist = (replacement: string): string => {
		const original = readFileSync(join(projectRoot, CONFIG), 'utf8');
		const next = original.replace(/environment_allowlist:\n(?: {2}.*\n)+/, replacement);
		assert.notEqual(next, original, 'the fixture config has an environment_allowlist block');
		return next;
	};

	before(async () => {
		assert.ok(existsSync(DIST_MAIN), `dist/main.js is missing; run pnpm build first (${DIST_MAIN})`);
		projectRoot = realpathSync(mkdtempSync(join(tmpdir(), 'qa-studio-e2e-automation-')));
		outsideDir = realpathSync(mkdtempSync(join(tmpdir(), 'qa-studio-e2e-automation-outside-')));
		cpSync(FIXTURE_PROJECT, projectRoot, { recursive: true });
		writeFileSync(join(projectRoot, 'qa/cases', REF, `${PROPOSED_CASE}.yaml`), PROPOSED_CASE_YAML);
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
	});

	after(async () => {
		await client?.close();
		if (projectRoot !== '') rmSync(projectRoot, { recursive: true, force: true });
		if (outsideDir !== '') rmSync(outsideDir, { recursive: true, force: true });
	});

	test('the server lists the automation tools and names the temp project root', async () => {
		const { tools } = await client.listTools();
		const names = tools.map((t) => t.name);
		for (const name of ['qa_automate', 'qa_submit_change', 'qa_resolve_change']) {
			assert.ok(names.includes(name), `missing tool ${name}`);
		}
		const first = await automate({ case_id: WEB_CASE });
		assert.equal(textOf(first).split('\n')[0], `Project root: ${projectRoot} (from env).`);
	});

	// ---- qa_automate ----

	// Premise change by spec 1.2.5 (sess-qa-studio-391; checkpoint sess-qa-studio-390): no generator now means the
	// generation brief (playwright-mcp, verified by spike S4); test-agents is an explicit option the spike did not verify.
	test('REQ-003 c1, c14: qa_automate with the default generator returns a generation brief with the allowlist and the staging rule, and writes nothing', async () => {
		const before = snapshot(projectRoot);
		const sc = assertOk(await automate({ case_id: WEB_CASE }));
		assert.equal(sc['mode'], 'generation_brief', 'no generator means the generation brief for Playwright MCP');
		const directive = (sc['directive'] as string[]).join('\n');
		assert.match(directive, /Playwright MCP/);
		assert.match(directive, /generator: test-agents/, 'the explicit Test Agents option is named');
		assert.match(directive, new RegExp(`@${WEB_CASE}`), 'REQ-003 c3: the tag rule names the case link');
		assert.match(directive, /qa_submit_change/);
		const allowlist = sc['allowlist'] as { origins: string[]; unreviewed: string[] };
		assert.deepEqual(allowlist.origins, ['https://staging.shop.example', 'http://localhost:3000']);
		assert.deepEqual(allowlist.unreviewed, ['https://staging.shop.example']);
		const staging = sc['staging_rule'] as { folder: string; text: string };
		assert.equal(staging.folder, `$TMPDIR/qa-studio/automate-${WEB_CASE}/`);
		assert.match(staging.text, /never write in the project/);
		assert.equal(sc['target_location'], TEST_LOCATION);
		assert.match(sc['credential_rule'] as string, /process\.env\.QA_LOGIN_PASSWORD/);
		assert.match(sc['tag_rule'] as string, new RegExp(`Never tag it with the requirement reference ${REF}`));
		assertSameSnapshot(before, projectRoot, 'qa_automate writes nothing');
	});

	test('REQ-003 c12, c14: qa_automate with explicit generator test-agents still returns the Test Agents directive', async () => {
		const before = snapshot(projectRoot);
		const sc = assertOk(await automate({ case_id: WEB_CASE, generator: 'test-agents' }));
		assert.equal(sc['mode'], 'test_agents_directive');
		const directive = (sc['directive'] as string[]).join('\n');
		assert.match(directive, /Test Agents/);
		assert.match(directive, /not verified by the P0 spike/);
		assert.match(directive, new RegExp(`@${WEB_CASE}`));
		assert.match(directive, /qa_submit_change/);
		assert.equal(sc['suggested_locators'], undefined);
		assertSameSnapshot(before, projectRoot, 'the directive writes nothing');
	});

	test('REQ-003 c1, c14: qa_automate with generator playwright-mcp returns a generation brief with suggested locators', async () => {
		const before = snapshot(projectRoot);
		const sc = assertOk(await automate({ case_id: WEB_CASE, generator: 'playwright-mcp' }));
		assert.equal(sc['mode'], 'generation_brief');
		const directive = (sc['directive'] as string[]).join('\n');
		assert.match(directive, /Playwright MCP/);
		assert.doesNotMatch(directive, /Test Agents planner/);
		const locators = sc['suggested_locators'] as { strategy: string }[];
		assert.ok(locators.length >= 3, JSON.stringify(locators));
		assert.ok(locators.some((l) => l.strategy === 'test_id'));
		assert.ok((sc['example_paths'] as string[]).includes(`${TEST_LOCATION}/login.spec.ts`));
		assert.ok((sc['allowlist'] as { origins: string[] }).origins.includes('http://localhost:3000'));
		assertSameSnapshot(before, projectRoot, 'the brief writes nothing');
	});

	test('REQ-003 c9: qa_automate on a proposed case is refused (CASE_NOT_APPROVED) naming the case and its status', async () => {
		const result = await automate({ case_id: PROPOSED_CASE });
		const sc = assertRefused(result, 'CASE_NOT_APPROVED');
		const named = sc.named ?? [];
		assert.ok(
			named.some((n) => n.kind === 'case' && n.name === PROPOSED_CASE),
			JSON.stringify(named),
		);
		assert.ok(
			named.some((n) => n.kind === 'status' && n.name === 'proposed'),
			JSON.stringify(named),
		);
		assert.equal(sc['directive'], undefined, 'no directive is produced');
	});

	test('REQ-003 c9: qa_automate on an unknown case is refused (CASE_NOT_APPROVED) with status not_found', async () => {
		const sc = assertRefused(await automate({ case_id: 'TC-999' }), 'CASE_NOT_APPROVED');
		assert.ok(namedNames(sc).includes('TC-999'));
		assert.ok(namedNames(sc).includes('not_found'));
	});

	test('REQ-003 c14: an empty environment allowlist is refused (ENV_ALLOWLIST_EMPTY) before any directive', async () => {
		await withConfig(configWithAllowlist('environment_allowlist: []\n'), async () => {
			for (const generator of [undefined, 'playwright-mcp', 'test-agents']) {
				const result = await automate({ case_id: WEB_CASE, ...(generator === undefined ? {} : { generator }) });
				const sc = assertRefused(result, 'ENV_ALLOWLIST_EMPTY');
				assert.ok(namedNames(sc).includes('environment_allowlist'), JSON.stringify(sc.named));
				assert.equal(sc['directive'], undefined, 'no directive is built');
				assert.equal(sc['mode'], undefined);
			}
		});
	});

	test('REQ-003 c14: an absent environment allowlist is refused (ENV_ALLOWLIST_EMPTY)', async () => {
		await withConfig(configWithAllowlist(''), async () => {
			const sc = assertRefused(await automate({ case_id: WEB_CASE }), 'ENV_ALLOWLIST_EMPTY');
			assert.match(JSON.stringify(sc), /is absent/);
		});
	});

	test('REQ-003 c9: the case gate comes before the allowlist gate', async () => {
		await withConfig(configWithAllowlist('environment_allowlist: []\n'), async () => {
			assertRefused(await automate({ case_id: PROPOSED_CASE }), 'CASE_NOT_APPROVED');
		});
	});

	// ---- qa_submit_change refusals (nothing is held, nothing is written) ----

	test('REQ-003 c7: targets outside the write allowlist are refused (PATH_NOT_ALLOWED), each named, nothing written', async () => {
		const before = snapshot(projectRoot);
		const paths = ['../escape.spec.ts', 'src/app.spec.ts', '.github/workflows/evil.spec.ts', 'package.json'];
		const result = await submit(paths.map((path) => ({ path, content: hostTest() })));
		const sc = assertRefused(result, 'PATH_NOT_ALLOWED');
		for (const path of paths) assert.ok(namedNames(sc).includes(path), `${path} is named: ${JSON.stringify(sc.named)}`);
		assert.equal(sc['change_id'], undefined, 'nothing is held');
		assertSameSnapshot(before, projectRoot, 'a refused change writes nothing');
	});

	test('REQ-003 c7: one bad path refuses the whole change, the allowed file is not offered either', async () => {
		const target = `${TEST_LOCATION}/mixed.spec.ts`;
		const result = await submit([
			{ path: target, content: hostTest() },
			{ path: 'playwright.config.ts', content: 'export default {};\n' },
		]);
		const sc = assertRefused(result, 'PATH_NOT_ALLOWED');
		assert.deepEqual(namedNames(sc), ['playwright.config.ts']);
		assert.equal(sc['files'], undefined);
		assert.ok(!existsSync(join(projectRoot, target)));
	});

	test('REQ-003 c7: a target whose real path leaves the project (symlink) is refused (PATH_NOT_ALLOWED)', async () => {
		const link = `${TEST_LOCATION}/linked.spec.ts`;
		const outsideFile = join(outsideDir, 'outside.spec.ts');
		writeFileSync(outsideFile, '// outside the project\n');
		symlinkSync(outsideFile, join(projectRoot, link));
		try {
			const sc = assertRefused(await submit([{ path: link, content: hostTest() }]), 'PATH_NOT_ALLOWED');
			assert.ok(
				(sc.named ?? []).some((n) => n.name === link && n.detail === 'outside-root'),
				JSON.stringify(sc.named),
			);
			assert.equal(readFileSync(outsideFile, 'utf8'), '// outside the project\n', 'the outside file is untouched');
		} finally {
			rmSync(join(projectRoot, link), { force: true });
		}
	});

	test('REQ-003 c8: a host outside the environment allowlist is refused (HOST_NOT_ALLOWED) naming the origin', async () => {
		const before = snapshot(projectRoot);
		const path = `${TEST_LOCATION}/evil-host.spec.ts`;
		const result = await submit([{ path, content: hostTest({ url: 'https://evil.example/login' }) }]);
		const sc = assertRefused(result, 'HOST_NOT_ALLOWED');
		const named = sc.named ?? [];
		assert.ok(
			named.some((n) => n.kind === 'host' && n.name === 'https://evil.example' && n.detail?.startsWith(path)),
			JSON.stringify(named),
		);
		assertSameSnapshot(before, projectRoot, 'a refused host writes nothing');
	});

	test('REQ-003 c8: an unreviewed allowlisted host does not block and comes back as a warning', async () => {
		const path = `${TEST_LOCATION}/staging-host.spec.ts`;
		const { id, sc } = await submitValid([{ path, content: hostTest({ url: 'https://staging.shop.example/login' }) }]);
		const warnings = sc['warnings'] as { reason: string; expression: string }[];
		assert.ok(
			warnings.some((w) => w.reason === 'unreviewed_host' && w.expression === 'https://staging.shop.example'),
			JSON.stringify(warnings),
		);
		assertOk(await resolve(id, 'reject'));
	});

	test('REQ-003 c3: a test without the case link is refused (CASE_LINK_INVALID) naming the case', async () => {
		const before = snapshot(projectRoot);
		for (const tags of [[], ['@TC-002']]) {
			const result = await submit([{ path: `${TEST_LOCATION}/unlinked.spec.ts`, content: hostTest({ tags }) }]);
			const sc = assertRefused(result, 'CASE_LINK_INVALID');
			assert.ok(namedNames(sc).includes(WEB_CASE), JSON.stringify(sc.named));
		}
		assertSameSnapshot(before, projectRoot, 'an unlinked test writes nothing');
	});

	test('REQ-003 c3: an automate change without case_id is refused (CASE_LINK_INVALID)', async () => {
		const result = await submit([{ path: `${TEST_LOCATION}/no-case.spec.ts`, content: hostTest() }], null);
		const sc = assertRefused(result, 'CASE_LINK_INVALID');
		assert.ok(namedNames(sc).includes('case_id'), JSON.stringify(sc.named));
	});

	test('REQ-003 c3: a test tagged with the requirement reference is refused (REQUIREMENT_REF_IN_TEST) naming the tag', async () => {
		const before = snapshot(projectRoot);
		const result = await submit([
			{ path: `${TEST_LOCATION}/ref-tag.spec.ts`, content: hostTest({ tags: [`@${WEB_CASE}`, `@${REF}`] }) },
		]);
		const sc = assertRefused(result, 'REQUIREMENT_REF_IN_TEST');
		assert.ok(namedNames(sc).includes(`@${REF}`), JSON.stringify(sc.named));
		assertSameSnapshot(before, projectRoot, 'a requirement reference in a tag writes nothing');
	});

	test('REQ-003 c10: a credential literal is refused (CREDENTIAL_LITERAL) naming the line, never echoing the value', async () => {
		const before = snapshot(projectRoot);
		const secret = 'hunter2-Sup3r';
		const path = `${TEST_LOCATION}/literal.spec.ts`;
		const result = await submit([{ path, content: hostTest({ password: secret }) }]);
		const sc = assertRefused(result, 'CREDENTIAL_LITERAL');
		assert.ok((sc.named ?? []).length > 0, JSON.stringify(sc.named));
		assert.ok(JSON.stringify(sc.named).includes(path), JSON.stringify(sc.named));
		assert.ok(!JSON.stringify(result).includes(secret), 'the credential value is never echoed');
		assertSameSnapshot(before, projectRoot, 'a credential literal writes nothing');
	});

	// ---- reviewable change: submit, reject, accept ----

	test('REQ-003 c4, c6: a submitted change shows path, action and diff, writes nothing, and a reject writes nothing', async () => {
		const target = `${TEST_LOCATION}/rejected.spec.ts`;
		const before = snapshot(projectRoot);
		assert.ok(!before.has(target), 'the target does not exist before the submit');

		const { id, sc } = await submitValid([{ path: target, content: hostTest() }]);
		const files = sc['files'] as { path: string; action: string; diff: string }[];
		assert.deepEqual(
			files.map((f) => [f.path, f.action]),
			[[target, 'create']],
		);
		assert.match(files[0]?.diff ?? '', /^\+.*tag: \['@TC-001'\]/m, 'REQ-003 c4: the diff shows the new test');
		assert.match(files[0]?.diff ?? '', /\+\+\+ b\/tests\/e2e\/rejected\.spec\.ts/);
		assert.equal(sc['purpose'], 'automate');
		assert.equal(sc['case_id'], WEB_CASE);
		assertSameSnapshot(before, projectRoot, 'REQ-003 c4: no file exists while the change is pending');

		// Accept without confirmation: a text confirmation step, nothing written, the change stays pending.
		const step = assertOk(await resolve(id, 'accept'));
		assert.equal(step['confirmation_required'], true);
		assert.equal(step['status'], 'pending');
		assertSameSnapshot(before, projectRoot, 'an unconfirmed accept writes nothing');

		const rejected = assertOk(await resolve(id, 'reject'));
		assert.equal(rejected['status'], 'rejected');
		assert.deepEqual(rejected['written'], []);
		assertSameSnapshot(before, projectRoot, 'REQ-003 c6: no file exists after the reject');
		assert.ok(!existsSync(join(projectRoot, target)));

		assertFault(await resolve(id, 'accept', true), 'RESULT_EXPIRED');
		assertSameSnapshot(before, projectRoot, 'a resolve after the reject writes nothing');
	});

	test('REQ-003 c5: accept with confirm writes the host test into the effective test location; a second resolve is RESULT_EXPIRED', async () => {
		const brief = assertOk(await automate({ case_id: WEB_CASE }));
		const target = brief['target_path'] as string;
		assert.ok(target.startsWith(`${TEST_LOCATION}/`), `the target lies in the effective location: ${target}`);
		const content = hostTest();
		const before = snapshot(projectRoot);
		assert.ok(!before.has(target), 'no file exists before the accept');

		const { id } = await submitValid([{ path: target, content }]);
		assertSameSnapshot(before, projectRoot, 'no file exists before the accept');

		const accepted = assertOk(await resolve(id, 'accept', true));
		assert.equal(accepted['status'], 'accepted');
		assert.deepEqual(accepted['written'], [target]);
		assert.equal(readFileSync(join(projectRoot, target), 'utf8'), content, 'the accepted content is written verbatim');

		const after = snapshot(projectRoot);
		const added = [...after.keys()].filter((k) => !before.has(k));
		assert.deepEqual(added, [target], 'exactly one file is written');
		for (const [file, hash] of before) assert.equal(after.get(file), hash, `${file} is unchanged`);

		for (const decision of ['accept', 'reject'] as const) {
			assertFault(await resolve(id, decision, true), 'RESULT_EXPIRED');
		}
		assertSameSnapshot(after, projectRoot, 'a second resolve writes nothing');
	});

	test('REQ-003 c5: accept of a modify keeps existing case links and replaces the file content', async () => {
		const target = `${TEST_LOCATION}/login.spec.ts`;
		const current = readFileSync(join(projectRoot, target), 'utf8');
		const content = current.replace('signs in with valid credentials', 'signs in with a valid account');
		const { id, sc } = await submitValid([{ path: target, content }]);
		assert.equal((sc['files'] as { action: string }[])[0]?.action, 'modify');
		assert.equal(readFileSync(join(projectRoot, target), 'utf8'), current, 'nothing written before accept');
		assertOk(await resolve(id, 'accept', true));
		assert.equal(readFileSync(join(projectRoot, target), 'utf8'), content);
	});

	test('REQ-003 c3: a modify that drops an existing case link is refused (CASE_LINK_INVALID)', async () => {
		const target = `${TEST_LOCATION}/login.spec.ts`;
		const current = readFileSync(join(projectRoot, target), 'utf8');
		const content = current.replace("{ tag: '@TC-002' }, ", '');
		assert.notEqual(content, current);
		const sc = assertRefused(await submit([{ path: target, content }]), 'CASE_LINK_INVALID');
		assert.ok(namedNames(sc).includes('TC-002'), JSON.stringify(sc.named));
		assert.equal(readFileSync(join(projectRoot, target), 'utf8'), current);
	});

	// ---- CHANGE_STALE ----

	test('REQ-003 c5: a create whose target appeared since the diff is refused (CHANGE_STALE), nothing overwritten', async () => {
		const target = `${TEST_LOCATION}/stale-create.spec.ts`;
		const { id } = await submitValid([{ path: target, content: hostTest() }]);
		const theirs = '// written by someone else after the diff\n';
		writeFileSync(join(projectRoot, target), theirs);
		try {
			const before = snapshot(projectRoot);
			const sc = assertRefused(await resolve(id, 'accept', true), 'CHANGE_STALE');
			assert.ok(
				(sc.named ?? []).some((n) => n.name === target && n.detail === 'created since the diff'),
				JSON.stringify(sc.named),
			);
			assertSameSnapshot(before, projectRoot, 'a stale accept writes nothing');
			assert.equal(readFileSync(join(projectRoot, target), 'utf8'), theirs);
			assertFault(await resolve(id, 'accept', true), 'RESULT_EXPIRED');
		} finally {
			rmSync(join(projectRoot, target), { force: true });
		}
	});

	test('REQ-003 c5: a modify whose target changed since the diff is refused (CHANGE_STALE), nothing overwritten', async () => {
		const target = `${TEST_LOCATION}/login.spec.ts`;
		const current = readFileSync(join(projectRoot, target), 'utf8');
		const { id } = await submitValid([{ path: target, content: `${current}// host edit\n` }]);
		const theirs = `${current}// someone else's edit\n`;
		writeFileSync(join(projectRoot, target), theirs);
		const before = snapshot(projectRoot);
		const sc = assertRefused(await resolve(id, 'accept', true), 'CHANGE_STALE');
		assert.ok(
			(sc.named ?? []).some((n) => n.name === target && n.detail === 'modified since the diff'),
			JSON.stringify(sc.named),
		);
		assertSameSnapshot(before, projectRoot, 'a stale accept writes nothing');
		assert.equal(readFileSync(join(projectRoot, target), 'utf8'), theirs);
	});
});
