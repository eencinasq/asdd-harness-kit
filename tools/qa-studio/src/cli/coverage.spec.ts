/**
 * C07 `coverage [--project] [--ref]` (REQ-005 c1, c10; design §6 CLI, §5.6; D10, D11).
 */
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { type CoverageCommandDeps, runCoverage } from './coverage.ts';

const FIXTURE = realpathSync(fileURLToPath(new URL('../../test/fixtures/project', import.meta.url)));

const temps: string[] = [];
after(() => {
	for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

function copyOfFixture(): string {
	const dir = realpathSync(mkdtempSync(join(tmpdir(), 'qa-studio-coverage-')));
	temps.push(dir);
	cpSync(FIXTURE, dir, { recursive: true });
	return dir;
}

interface Run {
	readonly code: number;
	readonly out: string;
	readonly err: string;
}

async function run(argv: readonly string[], overrides: Partial<CoverageCommandDeps> = {}): Promise<Run> {
	let out = '';
	let err = '';
	const deps: CoverageCommandDeps = {
		stdout: (text) => {
			out += text;
		},
		stderr: (text) => {
			err += text;
		},
		env: {},
		cwd: FIXTURE,
		...overrides,
	};
	const code = await runCoverage(argv, deps);
	return { code, out, err };
}

describe('C07 coverage: rows for the fixture project (REQ-005 c1)', () => {
	test('REQ-005 c1: the first line names the project root and its source', async () => {
		const r = await run(['--project', FIXTURE]);
		assert.equal(r.code, 0, r.err);
		assert.equal(r.out.split('\n')[0], `Project root: ${FIXTURE} (from flag).`);
	});

	test('REQ-005 c1: prints one row per approved case with the reference, the case, its tests and last result', async () => {
		const r = await run([], { cwd: FIXTURE });
		assert.equal(r.code, 0, r.err);
		assert.match(r.out, /^Project root: .* \(from cwd\)\.$/m);
		assert.match(r.out, /^- PROJ-142 TC-001: Login succeeds with valid credentials$/m);
		assert.match(r.out, /^ {2}tests\/e2e\/login\.spec\.ts:\d+ signs in with valid credentials \(last result none\)$/m);
		assert.match(r.out, /^- PROJ-142 TC-002: /m);
		assert.match(r.out, /^- PROJ-142 TC-003: /m);
		assert.match(r.out, /^ {2}api-tests\/login\.bru:\d+ login returns a session token \(last result none\)$/m);
	});

	test('REQ-005 c1: prints the counts, the gaps and the orphans', async () => {
		const r = await run(['--project', FIXTURE]);
		assert.equal(r.code, 0, r.err);
		assert.match(r.out, /^- counts: approved \d+, automated with link \d+, gaps \d+, orphans \d+, invalid files \d+$/m);
		assert.match(r.out, /^- gap PROJ-142 TC-004: /m);
		assert.match(r.out, /^- orphan tests\/e2e\/login\.spec\.ts:\d+ shows the forgot-password link: no case link$/m);
	});

	test('REQ-005 c1: --ref keeps the rows of that requirement reference only', async () => {
		const other = await run(['--project', FIXTURE, '--ref', 'PROJ-999']);
		assert.equal(other.code, 0, other.err);
		assert.doesNotMatch(other.out, /^- PROJ-142 TC-/m);
		assert.match(other.out, /^- counts: approved 0,/m);

		const same = await run(['--project', FIXTURE, '--ref=PROJ-142']);
		assert.match(same.out, /^- PROJ-142 TC-001: /m);
	});

	test('REQ-005 c1: an unsafe --ref is a usage error (exit 2), nothing on stdout', async () => {
		const r = await run(['--project', FIXTURE, '--ref', '../etc']);
		assert.equal(r.code, 2);
		assert.equal(r.out, '');
		assert.match(r.err, /REQUIREMENT_REF_UNSAFE/);
	});

	test('REQ-005 c1: an invalid project root is a usage error (exit 2)', async () => {
		const r = await run(['--project', join(FIXTURE, 'no-such-dir')]);
		assert.equal(r.code, 2);
		assert.equal(r.out, '');
		assert.match(r.err, /PROJECT_ROOT_INVALID/);
	});

	test('REQ-005 c1: an invalid qa/qa-studio.yaml is named on stderr and coverage goes on with detection (exit 0)', async () => {
		const dir = copyOfFixture();
		const configPath = join(dir, 'qa', 'qa-studio.yaml');
		writeFileSync(configPath, readFileSync(configPath, 'utf8').replace('version: 1', 'version: nope'));
		const r = await run(['--project', dir]);
		assert.equal(r.code, 0, r.err);
		assert.match(r.err, /CONFIG_INVALID: qa\/qa-studio\.yaml is invalid \(.*version.*\)/);
		assert.equal(r.out.split('\n')[0], `Project root: ${dir} (from flag).`);
		assert.match(r.out, /^- counts: approved \d+, automated with link \d+, gaps \d+, orphans \d+, invalid files \d+$/m);
	});

	test('REQ-005 c1: printed text is redacted (D10) before it is written', async () => {
		const dir = copyOfFixture();
		writeFileSync(
			join(dir, 'qa', 'cases', 'PROJ-142', 'TC-001.yaml'),
			[
				'id: TC-001',
				'title: Login as qa.owner@shop.example with token s3cr3t-value-123',
				'requirement_ref: PROJ-142',
				'kind: positive',
				'type: web',
				'priority: high',
				'preconditions: An account exists',
				'steps:',
				'  - Open the login page',
				'expected: Signed in',
				'status: approved',
				'',
			].join('\n'),
		);
		const r = await run(['--project', dir], { env: { QA_LOGIN_TOKEN: 's3cr3t-value-123' } });
		assert.equal(r.code, 0, r.err);
		assert.doesNotMatch(r.out, /qa\.owner@shop\.example/);
		assert.doesNotMatch(r.out, /s3cr3t-value-123/);
		assert.match(r.out, /^- PROJ-142 TC-001: Login as /m);
		assert.match(
			r.out,
			/^ {2}api-tests\/session\.bru:\d+ session endpoint rejects a missing token \(last result none\)$/m,
		);
		assert.doesNotMatch(r.out, /<redacted> result/);
	});
});

describe('C07 coverage: no results location (REQ-005 c10)', () => {
	test('REQ-005 c10: states that no results location is configured, and every last result is none', async () => {
		const r = await run(['--project', FIXTURE]);
		assert.equal(r.code, 0, r.err);
		assert.match(r.out, /^- results: no results location is configured in qa\/qa-studio\.yaml \(results_locations\)$/m);
		assert.doesNotMatch(r.out, /last result (?!none\))/);
	});
});
