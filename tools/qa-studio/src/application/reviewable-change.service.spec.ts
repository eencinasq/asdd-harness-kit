import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
	statSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { after, describe, test } from 'node:test';
import { NodeProjectFs } from '../adapters/node-project-fs.ts';
import { QaFault, QaRefusal, type QaRefusalCode } from '../domain/errors.ts';
import type { DomainEventName, EventLog } from '../ports/index.ts';
import {
	CHANGE_SESSION_KIND,
	discardPendingChange,
	getPendingChange,
	MAX_CHANGE_FILE_BYTES,
	MAX_CHANGE_FILES,
	type PendingChange,
	type ReviewableChangeContext,
	ReviewableChangeService,
	type SubmitChangeInput,
} from './reviewable-change.service.ts';
import { SessionStore } from './session-store.ts';

const tempDirs: string[] = [];
after(() => {
	for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

const EXISTING_SPEC = [
	"import { test, expect } from '@playwright/test';",
	'',
	"test('cart keeps items', { tag: '@TC-007' }, async ({ page }) => {",
	"  await page.goto('https://app.shop.example/cart');",
	'  await expect(page.getByRole("list")).toBeVisible();',
	'});',
	'',
].join('\n');

const DEV_ENV = ['vars {', '  baseUrl: https://app.shop.example', '}', ''].join('\n');

function caseYaml(id: string, ref: string, type: 'web' | 'API'): string {
	return [
		`id: ${id}`,
		`requirement_ref: ${ref}`,
		`title: Case ${id}`,
		'kind: positive',
		`type: ${type}`,
		'priority: high',
		"preconditions: ''",
		'steps: [Open the page]',
		'expected: [It works]',
		'status: approved',
		'',
	].join('\n');
}

/** A real project on disk: Playwright tests under tests/e2e, a Bruno collection under api, two approved cases. */
function makeProject(): { root: string; outside: string } {
	const base = realpathSync(mkdtempSync(join(tmpdir(), 'qa-studio-change-')));
	tempDirs.push(base);
	const root = join(base, 'project');
	const outside = join(base, 'outside');
	const files: Record<string, string> = {
		'qa/cases/PROJ-142/TC-007.yaml': caseYaml('TC-007', 'PROJ-142', 'web'),
		'qa/cases/PROJ-142/TC-008.yaml': caseYaml('TC-008', 'PROJ-142', 'web'),
		'qa/cases/PROJ-150/TC-009.yaml': caseYaml('TC-009', 'PROJ-150', 'API'),
		'tests/e2e/cart.spec.ts': EXISTING_SPEC,
		'api/environments/dev.bru': DEV_ENV,
		'src/app.ts': 'export const app = 1;\n',
	};
	for (const [path, content] of Object.entries(files)) {
		mkdirSync(dirname(join(root, path)), { recursive: true });
		writeFileSync(join(root, path), content);
	}
	mkdirSync(outside, { recursive: true });
	writeFileSync(join(outside, 'evil.spec.ts'), 'outside\n');
	symlinkSync(outside, join(root, 'tests/e2e/linked'));
	return { root, outside };
}

/** Every entry under `dir` (symlinks not followed) with its type, size, mtime and content: the file-system snapshot. */
function snapshot(dir: string): Record<string, string> {
	const out: Record<string, string> = {};
	const walk = (abs: string) => {
		for (const entry of readdirSync(abs, { withFileTypes: true })) {
			const child = join(abs, entry.name);
			const rel = relative(dir, child);
			if (entry.isSymbolicLink()) out[rel] = 'symlink';
			else if (entry.isDirectory()) {
				out[rel] = `dir ${statSync(child).mtimeMs}`;
				walk(child);
			} else {
				const st = statSync(child);
				out[rel] = `file ${st.size} ${st.mtimeMs} ${readFileSync(child, 'utf8')}`;
			}
		}
	};
	walk(dir);
	return out;
}

const sha256 = (content: string): string => createHash('sha256').update(content, 'utf8').digest('hex');

interface Harness {
	readonly root: string;
	readonly outside: string;
	readonly store: SessionStore;
	readonly service: ReviewableChangeService;
	readonly events: { name: DomainEventName; payload?: Readonly<Record<string, unknown>> }[];
}

async function harness(): Promise<Harness> {
	const { root, outside } = makeProject();
	const fs = await NodeProjectFs.open(root);
	const store = new SessionStore();
	const context: ReviewableChangeContext = {
		writeAllowlist: { projectRoot: fs.root, playwrightTestLocation: 'tests/e2e', brunoCollection: 'api' },
		allowlist: {
			entries: [
				{ origin: 'https://app.shop.example', source: 'init', reviewed: true },
				{ origin: 'https://staging.shop.example', source: 'init', reviewed: false },
			],
		},
	};
	const events: Harness['events'] = [];
	const eventLog: EventLog = { event: (name, payload) => events.push({ name, payload }) };
	const service = new ReviewableChangeService({ fs, store, context, hash: sha256, events: eventLog });
	return { root, outside, store, service, events };
}

function playwrightTest(tag: string, url = 'https://app.shop.example/login'): string {
	return [
		"import { test, expect } from '@playwright/test';",
		'',
		`test('login works', { tag: ${tag} }, async ({ page }) => {`,
		`  await page.goto('${url}');`,
		"  await page.getByLabel('Password').fill(process.env.QA_LOGIN_PASSWORD ?? '');",
		"  await expect(page.getByText('Welcome')).toBeVisible();",
		'});',
		'',
	].join('\n');
}

function brunoRequest(tags: string, url = 'https://app.shop.example/orders'): string {
	return [
		'meta {',
		'  name: create order',
		'  type: http',
		`  tags: [${tags}]`,
		'}',
		'',
		'post {',
		`  url: ${url}`,
		'}',
		'',
	].join('\n');
}

async function refusal(promise: Promise<unknown>, code: QaRefusalCode): Promise<QaRefusal> {
	try {
		await promise;
	} catch (error) {
		assert.ok(error instanceof QaRefusal, `expected QaRefusal ${code}, got ${String(error)}`);
		assert.equal(error.code, code, error.message);
		return error;
	}
	assert.fail(`expected QaRefusal ${code}, but the change was held`);
}

/** Refused: the code is right, nothing was held (not offered) and the file system is unchanged. */
async function assertRefusedUntouched(h: Harness, input: SubmitChangeInput, code: QaRefusalCode): Promise<QaRefusal> {
	const before = snapshot(h.root);
	const error = await refusal(h.service.submit(input), code);
	assert.equal(h.store.size(CHANGE_SESSION_KIND), 0, 'a refused change must not be offered');
	assert.deepEqual(snapshot(h.root), before);
	return error;
}

describe('A05 ReviewableChangeService.submit', () => {
	test('REQ-003 c4: a valid new test returns change_id and its diff; the file system is untouched (snapshot)', async () => {
		const h = await harness();
		const before = snapshot(h.root);
		const content = playwrightTest("'@TC-008'");
		const result = await h.service.submit({
			purpose: 'automate',
			case_id: 'TC-008',
			files: [{ path: 'tests/e2e/login.spec.ts', content }],
		});

		assert.match(result.change_id, /^h[a-z]{26}$/);
		assert.equal(result.files.length, 1);
		const [file] = result.files;
		assert.equal(file?.path, 'tests/e2e/login.spec.ts');
		assert.equal(file?.action, 'create');
		assert.match(file?.diff ?? '', /^--- \/dev\/null$/m);
		assert.match(file?.diff ?? '', /^\+\+\+ b\/tests\/e2e\/login\.spec\.ts$/m);
		assert.match(file?.diff ?? '', /^\+test\('login works', \{ tag: '@TC-008' \}/m);
		assert.deepEqual(result.warnings, []);

		assert.deepEqual(snapshot(h.root), before, 'nothing is written before acceptance');

		const pending = getPendingChange(h.store, result.change_id);
		assert.equal(pending.change_id, result.change_id);
		assert.equal(pending.purpose, 'automate');
		assert.equal(pending.case_id, 'TC-008');
		assert.deepEqual(
			pending.files.map((f) => [f.path, f.action, f.kind, f.base_sha256, f.content === content]),
			[['tests/e2e/login.spec.ts', 'create', 'playwright-test', null, true]],
		);
	});

	test('REQ-003 c4: a modified test is diffed against the current file and holds its SHA-256 at diff time', async () => {
		const h = await harness();
		const before = snapshot(h.root);
		const content = EXISTING_SPEC.replace('getByRole("list")', "getByRole('list', { name: 'Cart' })");
		const result = await h.service.submit({
			purpose: 'fix_test',
			files: [{ path: 'tests/e2e/cart.spec.ts', content }],
		});
		const [file] = result.files;
		assert.equal(file?.action, 'modify');
		assert.match(file?.diff ?? '', /^--- a\/tests\/e2e\/cart\.spec\.ts$/m);
		assert.match(file?.diff ?? '', /^- {2}await expect\(page\.getByRole\("list"\)\)/m);
		assert.match(file?.diff ?? '', /^\+ {2}await expect\(page\.getByRole\('list', \{ name: 'Cart' \}\)\)/m);
		assert.deepEqual(snapshot(h.root), before);
		const pending: PendingChange = getPendingChange(h.store, result.change_id);
		assert.equal(pending.files[0]?.base_sha256, sha256(EXISTING_SPEC));
	});

	test('REQ-003 c4, c2: a Bruno request plus its environment file is one change with two diffs', async () => {
		const h = await harness();
		const before = snapshot(h.root);
		const env = `${DEV_ENV.replace('}', '  ordersUrl: https://app.shop.example/orders\n}')}`;
		const result = await h.service.submit({
			purpose: 'automate',
			case_id: 'TC-009',
			files: [
				{ path: 'api/orders/create.bru', content: brunoRequest('TC-009', '{{baseUrl}}/orders') },
				{ path: 'api/environments/dev.bru', content: env },
			],
		});
		assert.deepEqual(
			result.files.map((f) => [f.path, f.action]),
			[
				['api/orders/create.bru', 'create'],
				['api/environments/dev.bru', 'modify'],
			],
		);
		assert.deepEqual(
			result.warnings.map((w) => [w.path, w.reason]),
			[['api/orders/create.bru', 'template']],
		);
		assert.deepEqual(snapshot(h.root), before);
	});

	test('REQ-003 c8: a runtime-built URL and an unreviewed host are warnings, not refusals', async () => {
		const h = await harness();
		const content = [
			"import { test } from '@playwright/test';",
			"test('a', { tag: '@TC-008' }, async ({ page }) => {",
			'  await page.goto(process.env.BASE_URL);',
			"  await page.goto('https://staging.shop.example/login');",
			'});',
			'',
		].join('\n');
		const result = await h.service.submit({
			purpose: 'automate',
			case_id: 'TC-008',
			files: [{ path: 'tests/e2e/a.spec.ts', content }],
		});
		assert.deepEqual(
			result.warnings.map((w) => [w.reason, w.line]),
			[
				['process_env', 3],
				['unreviewed_host', 4],
			],
		);
		assert.equal(h.store.size(CHANGE_SESSION_KIND), 1);
	});

	test('REQ-003 c7: a path outside the write allowlist is refused by name and not offered', async () => {
		const h = await harness();
		const error = await assertRefusedUntouched(
			h,
			{
				purpose: 'automate',
				case_id: 'TC-008',
				files: [
					{ path: 'tests/e2e/ok.spec.ts', content: playwrightTest("'@TC-008'") },
					{ path: 'src/app.ts', content: playwrightTest("'@TC-008'") },
					{ path: '../escape.spec.ts', content: playwrightTest("'@TC-008'") },
					{ path: 'tests/e2e/.hidden/x.spec.ts', content: playwrightTest("'@TC-008'") },
				],
			},
			'PATH_NOT_ALLOWED',
		);
		assert.deepEqual(
			error.named.map((n) => [n.kind, n.name, n.detail]),
			[
				['path', 'src/app.ts', 'not-in-allowlist'],
				['path', '../escape.spec.ts', 'outside-root'],
				['path', 'tests/e2e/.hidden/x.spec.ts', 'hidden-segment'],
			],
		);
		assert.match(error.message, /src\/app\.ts/);
	});

	test('REQ-003 c7: a parent that resolves outside the root (symlink) is refused after realpath', async () => {
		const h = await harness();
		const error = await assertRefusedUntouched(
			h,
			{
				purpose: 'automate',
				case_id: 'TC-008',
				files: [
					{ path: 'tests/e2e/linked/evil.spec.ts', content: playwrightTest("'@TC-008'") },
					{ path: 'tests/e2e/linked/new/deeper.spec.ts', content: playwrightTest("'@TC-008'") },
				],
			},
			'PATH_NOT_ALLOWED',
		);
		assert.deepEqual(
			error.named.map((n) => [n.name, n.detail]),
			[
				['tests/e2e/linked/evil.spec.ts', 'outside-root'],
				['tests/e2e/linked/new/deeper.spec.ts', 'outside-root'],
			],
		);
		assert.equal(readFileSync(join(h.outside, 'evil.spec.ts'), 'utf8'), 'outside\n');
	});

	test('REQ-003 c7: a target that is a directory, or the same path twice, is refused by name', async () => {
		const h = await harness();
		mkdirSync(join(h.root, 'tests/e2e/dir.spec.ts'));
		const dir = await assertRefusedUntouched(
			h,
			{
				purpose: 'automate',
				case_id: 'TC-008',
				files: [{ path: 'tests/e2e/dir.spec.ts', content: playwrightTest("'@TC-008'") }],
			},
			'PATH_NOT_ALLOWED',
		);
		assert.deepEqual(
			dir.named.map((n) => n.name),
			['tests/e2e/dir.spec.ts'],
		);
		const twice = await assertRefusedUntouched(
			h,
			{
				purpose: 'automate',
				case_id: 'TC-008',
				files: [
					{ path: 'tests/e2e/a.spec.ts', content: playwrightTest("'@TC-008'") },
					{ path: 'tests/e2e/./a.spec.ts', content: playwrightTest("'@TC-008'") },
				],
			},
			'PATH_NOT_ALLOWED',
		);
		assert.deepEqual(
			twice.named.map((n) => [n.name, n.detail]),
			[['tests/e2e/./a.spec.ts', 'duplicate']],
		);
	});

	test('REQ-003 c3: a Playwright test without the case link is refused, naming the case', async () => {
		const h = await harness();
		const error = await assertRefusedUntouched(
			h,
			{
				purpose: 'automate',
				case_id: 'TC-008',
				files: [{ path: 'tests/e2e/login.spec.ts', content: playwrightTest("'@smoke'") }],
			},
			'CASE_LINK_INVALID',
		);
		assert.deepEqual(
			error.named.map((n) => [n.kind, n.name]),
			[['case', 'TC-008']],
		);
	});

	test('REQ-003 c3: a test that carries the requirement reference in its tags is refused', async () => {
		const h = await harness();
		const error = await assertRefusedUntouched(
			h,
			{
				purpose: 'automate',
				case_id: 'TC-008',
				files: [{ path: 'tests/e2e/login.spec.ts', content: playwrightTest("['@TC-008', '@PROJ-142']") }],
			},
			'REQUIREMENT_REF_IN_TEST',
		);
		assert.deepEqual(
			error.named.map((n) => n.name),
			['@PROJ-142'],
		);
	});

	test('REQ-003 c3: a Bruno request is checked in its meta tags (format bruno)', async () => {
		const h = await harness();
		await assertRefusedUntouched(
			h,
			{
				purpose: 'automate',
				case_id: 'TC-009',
				files: [{ path: 'api/orders/create.bru', content: brunoRequest('TC-009, PROJ-150') }],
			},
			'REQUIREMENT_REF_IN_TEST',
		);
		await assertRefusedUntouched(
			h,
			{
				purpose: 'automate',
				case_id: 'TC-009',
				files: [{ path: 'api/orders/create.bru', content: brunoRequest('TC-008') }],
			},
			'CASE_LINK_INVALID',
		);
	});

	test('REQ-003 c3: automate needs a known case id; an unknown or missing one is refused', async () => {
		const h = await harness();
		const content = playwrightTest("'@TC-404'");
		const unknown = await assertRefusedUntouched(
			h,
			{ purpose: 'automate', case_id: 'TC-404', files: [{ path: 'tests/e2e/x.spec.ts', content }] },
			'CASE_LINK_INVALID',
		);
		assert.deepEqual(
			unknown.named.map((n) => n.name),
			['TC-404'],
		);
		await assertRefusedUntouched(
			h,
			{ purpose: 'automate', files: [{ path: 'tests/e2e/x.spec.ts', content }] },
			'CASE_LINK_INVALID',
		);
	});

	test('REQ-004 c9, REQ-003 c3: a fix without case_id must keep the case links of the current test', async () => {
		const h = await harness();
		const error = await assertRefusedUntouched(
			h,
			{
				purpose: 'fix_test',
				files: [{ path: 'tests/e2e/cart.spec.ts', content: EXISTING_SPEC.replace("'@TC-007'", "'@smoke'") }],
			},
			'CASE_LINK_INVALID',
		);
		assert.deepEqual(
			error.named.map((n) => [n.kind, n.name, n.detail]),
			[['case', 'TC-007', 'tests/e2e/cart.spec.ts']],
		);
	});

	test('REQ-003 c8: a host outside the environment allowlist is refused, named, and not offered', async () => {
		const h = await harness();
		const error = await assertRefusedUntouched(
			h,
			{
				purpose: 'automate',
				case_id: 'TC-008',
				files: [
					{ path: 'tests/e2e/login.spec.ts', content: playwrightTest("'@TC-008'", 'https://evil.example.com/login') },
				],
			},
			'HOST_NOT_ALLOWED',
		);
		assert.deepEqual(
			error.named.map((n) => [n.kind, n.name]),
			[['host', 'https://evil.example.com']],
		);
	});

	test('REQ-003 c8: a host in a Bruno environment file is checked too', async () => {
		const h = await harness();
		const env = [
			'vars {',
			'  baseUrl: https://app.shop.example',
			'  authUrl: https://auth.evil.example/token',
			'}',
			'',
		].join('\n');
		const error = await assertRefusedUntouched(
			h,
			{ purpose: 'automate', case_id: 'TC-009', files: [{ path: 'api/environments/dev.bru', content: env }] },
			'HOST_NOT_ALLOWED',
		);
		assert.deepEqual(
			error.named.map((n) => n.name),
			['https://auth.evil.example'],
		);
	});

	test('REQ-003 c10: a credential literal is refused naming the file and line, never the value', async () => {
		const h = await harness();
		const content = playwrightTest("'@TC-008'")
			.replace("process.env.QA_LOGIN_PASSWORD ?? ''", "'hunter2'")
			.replace('async ({ page }) => {', "async ({ page }) => {\n  const password = 'hunter2';");
		const error = await assertRefusedUntouched(
			h,
			{ purpose: 'automate', case_id: 'TC-008', files: [{ path: 'tests/e2e/login.spec.ts', content }] },
			'CREDENTIAL_LITERAL',
		);
		assert.ok(error.named.length > 0);
		for (const item of error.named) {
			assert.equal(item.name, 'tests/e2e/login.spec.ts');
			assert.doesNotMatch(item.detail ?? '', /hunter2/);
		}
		assert.doesNotMatch(error.message, /hunter2/);
	});

	test('REQ-003 c10: a Bruno environment credential literal is refused; {{process.env.NAME}} is allowed', async () => {
		const h = await harness();
		const literal = ['vars {', '  baseUrl: https://app.shop.example', '  apiToken: s3cr3t-value', '}', ''].join('\n');
		await assertRefusedUntouched(
			h,
			{ purpose: 'automate', case_id: 'TC-009', files: [{ path: 'api/environments/dev.bru', content: literal }] },
			'CREDENTIAL_LITERAL',
		);
		const env = literal.replace('s3cr3t-value', '{{process.env.API_TOKEN}}');
		const result = await h.service.submit({
			purpose: 'automate',
			case_id: 'TC-009',
			files: [{ path: 'api/environments/dev.bru', content: env }],
		});
		assert.equal(result.files[0]?.action, 'modify');
	});

	test('design §7 caps: more than 5 files, or a file over 1 MB, is refused before any check', async () => {
		const h = await harness();
		const files = Array.from({ length: MAX_CHANGE_FILES + 1 }, (_, i) => ({
			path: `tests/e2e/t${i}.spec.ts`,
			content: playwrightTest("'@TC-008'"),
		}));
		await assert.rejects(h.service.submit({ purpose: 'automate', case_id: 'TC-008', files }), QaFault);
		const big = { path: 'tests/e2e/big.spec.ts', content: 'x'.repeat(MAX_CHANGE_FILE_BYTES + 1) };
		await assert.rejects(h.service.submit({ purpose: 'automate', case_id: 'TC-008', files: [big] }), QaFault);
		await assert.rejects(h.service.submit({ purpose: 'automate', case_id: 'TC-008', files: [] }), QaFault);
		assert.equal(h.store.size(CHANGE_SESSION_KIND), 0);
	});

	test('pending change lookup for TASK-092: get, discard, then RESULT_EXPIRED', async () => {
		const h = await harness();
		const result = await h.service.submit({
			purpose: 'automate',
			case_id: 'TC-008',
			files: [{ path: 'tests/e2e/login.spec.ts', content: playwrightTest("'@TC-008'") }],
		});
		assert.equal(h.service.get(result.change_id).change_id, result.change_id);
		assert.equal(discardPendingChange(h.store, result.change_id), true);
		assert.throws(
			() => getPendingChange(h.store, result.change_id),
			(e: unknown) => e instanceof QaFault && e.code === 'RESULT_EXPIRED',
		);
	});
});

describe('A05 ReviewableChangeService.submit domain event logs (REQ-006 c6)', () => {
	test('REQ-006 c6: a held change logs change_proposed once with change_id, purpose and paths only', async () => {
		const h = await harness();
		const content = playwrightTest("'@TC-008'");
		const result = await h.service.submit({
			purpose: 'automate',
			case_id: 'TC-008',
			files: [
				{ path: 'tests/e2e/login.spec.ts', content },
				{ path: 'tests/e2e/signup.spec.ts', content },
			],
		});
		assert.deepEqual(h.events, [
			{
				name: 'change_proposed',
				payload: {
					change_id: result.change_id,
					purpose: 'automate',
					paths: ['tests/e2e/login.spec.ts', 'tests/e2e/signup.spec.ts'],
				},
			},
		]);
		const text = JSON.stringify(h.events);
		for (const leaked of ['login works', 'QA_LOGIN_PASSWORD', 'app.shop.example', '@@', 'dev/null']) {
			assert.ok(!text.includes(leaked), `payload carries ${leaked}`);
		}
	});

	test('REQ-004 c9, REQ-006 c6: a mark_flaky case-file change is held with purpose mark_flaky and logged with it', async () => {
		// TL sess-qa-studio-329: mark-flaky has its own purpose (server-side only; qa_submit_change keeps automate | fix_test).
		const h = await harness();
		const before = snapshot(h.root);
		const content = `${caseYaml('TC-007', 'PROJ-142', 'web')}flaky:\n  marked_at: 2026-11-25\n  failure_group: FG-3f9a1c2e\n`;
		const result = await h.service.submit({
			purpose: 'mark_flaky',
			files: [{ path: 'qa/cases/PROJ-142/TC-007.yaml', content }],
		});
		assert.equal(result.purpose, 'mark_flaky');
		assert.equal(result.case_id, undefined);
		assert.deepEqual(
			result.files.map((f) => [f.path, f.action]),
			[['qa/cases/PROJ-142/TC-007.yaml', 'modify']],
		);
		const pending = getPendingChange(h.store, result.change_id);
		assert.equal(pending.purpose, 'mark_flaky');
		assert.equal(pending.files[0]?.kind, 'case-file');
		assert.deepEqual(h.events, [
			{
				name: 'change_proposed',
				payload: { change_id: result.change_id, purpose: 'mark_flaky', paths: ['qa/cases/PROJ-142/TC-007.yaml'] },
			},
		]);
		assert.deepEqual(snapshot(h.root), before, 'nothing written');
	});

	test('REQ-006 c6: PATH_NOT_ALLOWED logs allowlist_refusal once with project-relative paths, no change_proposed', async () => {
		const h = await harness();
		await refusal(
			h.service.submit({
				purpose: 'automate',
				case_id: 'TC-008',
				files: [
					{ path: 'src/app.ts', content: playwrightTest("'@TC-008'") },
					{ path: '../escape.spec.ts', content: playwrightTest("'@TC-008'") },
					{ path: `${h.outside}/evil.spec.ts`, content: playwrightTest("'@TC-008'") },
					{ path: 'tests/e2e/.hidden/x.spec.ts', content: playwrightTest("'@TC-008'") },
				],
			}),
			'PATH_NOT_ALLOWED',
		);
		assert.deepEqual(h.events, [
			{
				name: 'allowlist_refusal',
				payload: {
					code: 'PATH_NOT_ALLOWED',
					paths: ['src/app.ts', '(outside the project)', '(outside the project)', 'tests/e2e/.hidden/x.spec.ts'],
				},
			},
		]);
		assert.ok(!JSON.stringify(h.events).includes(h.outside));
	});

	test('REQ-006 c6: HOST_NOT_ALLOWED logs allowlist_refusal once with the refused origins, no change_proposed', async () => {
		const h = await harness();
		const content = [
			playwrightTest("'@TC-008'", 'https://evil.example.com/login?token=abc'),
			"test('b', { tag: '@TC-008' }, async ({ page }) => { await page.goto('https://evil.example.com/other'); });",
		].join('\n');
		await refusal(
			h.service.submit({
				purpose: 'automate',
				case_id: 'TC-008',
				files: [{ path: 'tests/e2e/login.spec.ts', content }],
			}),
			'HOST_NOT_ALLOWED',
		);
		assert.deepEqual(h.events, [
			{ name: 'allowlist_refusal', payload: { code: 'HOST_NOT_ALLOWED', origins: ['https://evil.example.com'] } },
		]);
		assert.ok(!JSON.stringify(h.events).includes('token=abc'));
	});

	test('REQ-006 c6: other refusals and faults log nothing', async () => {
		const h = await harness();
		await refusal(
			h.service.submit({
				purpose: 'automate',
				case_id: 'TC-008',
				files: [{ path: 'tests/e2e/login.spec.ts', content: playwrightTest("'@TC-007'") }],
			}),
			'CASE_LINK_INVALID',
		);
		const content = playwrightTest("'@TC-008'").replace("process.env.QA_LOGIN_PASSWORD ?? ''", "'hunter2'");
		await refusal(
			h.service.submit({
				purpose: 'automate',
				case_id: 'TC-008',
				files: [{ path: 'tests/e2e/login.spec.ts', content }],
			}),
			'CREDENTIAL_LITERAL',
		);
		await assert.rejects(h.service.submit({ purpose: 'automate', case_id: 'TC-008', files: [] }), QaFault);
		assert.deepEqual(h.events, []);
	});

	test('REQ-006 c6: a throwing event log never breaks the submit nor changes a refusal', async () => {
		const { root } = makeProject();
		const fs = await NodeProjectFs.open(root);
		const store = new SessionStore();
		const service = new ReviewableChangeService({
			fs,
			store,
			context: {
				writeAllowlist: { projectRoot: fs.root, playwrightTestLocation: 'tests/e2e', brunoCollection: 'api' },
				allowlist: { entries: [{ origin: 'https://app.shop.example', source: 'init', reviewed: true }] },
			},
			hash: sha256,
			events: {
				event: () => {
					throw new Error('logger down');
				},
			},
		});
		const held = await service.submit({
			purpose: 'automate',
			case_id: 'TC-008',
			files: [{ path: 'tests/e2e/login.spec.ts', content: playwrightTest("'@TC-008'") }],
		});
		assert.equal(getPendingChange(store, held.change_id).change_id, held.change_id);
		await refusal(
			service.submit({
				purpose: 'automate',
				case_id: 'TC-008',
				files: [{ path: 'src/app.ts', content: playwrightTest("'@TC-008'") }],
			}),
			'PATH_NOT_ALLOWED',
		);
	});
});
