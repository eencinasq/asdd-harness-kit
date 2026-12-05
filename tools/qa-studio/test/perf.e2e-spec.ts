/**
 * TASK-058: `qa-studio check` performance budget (REQ-005 c8; design §9).
 *
 * Generates, in a temp folder under `os.tmpdir()` (removed afterwards), a target project with 500 case files and
 * 5,000 Allure result files derived from the committed fixtures (`fixtures/project` case and test shapes, the real
 * `fixtures/results/allure-results` JSON). `results_locations` points at the generated results, so the Allure reader
 * parses every one of them. The check command runs in-process; the test asserts exit 0, the report counts, that all
 * 5,000 result files were read through the project file system, and an elapsed time of at most 15 s.
 */
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { NodeProjectFs } from '../src/adapters/node-project-fs.ts';
import { runCheck } from '../src/cli/check.ts';
import type { ProjectFs } from '../src/ports/index.ts';

const BUDGET_MS = 15_000;
const REFS = 50;
const CASES_PER_REF = 10;
const LINKED_PER_REF = 7;
const CASES = REFS * CASES_PER_REF;
const LINKED = REFS * LINKED_PER_REF;
const ORPHANS = REFS;
const RESULTS = 5_000;
const RESULTS_DIR = 'allure-results';

const FIXTURE_PROJECT = fileURLToPath(new URL('./fixtures/project', import.meta.url));
const FIXTURE_RESULTS = fileURLToPath(new URL('./fixtures/results/allure-results', import.meta.url));
const CASE_TEMPLATE = readFileSync(join(FIXTURE_PROJECT, 'qa/cases/PROJ-142/TC-001.yaml'), 'utf8');
const PASSED_TEMPLATE = JSON.parse(
	readFileSync(join(FIXTURE_RESULTS, '10d997b1-02f2-4307-be97-0df08658fd02-result.json'), 'utf8'),
) as Record<string, unknown>;
const FAILED_TEMPLATE = JSON.parse(
	readFileSync(join(FIXTURE_RESULTS, '2338e279-0e6c-4026-857e-dc81f0e495ef-result.json'), 'utf8'),
) as Record<string, unknown>;

const temps: string[] = [];
after(() => {
	for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

const pad = (n: number, width: number): string => String(n).padStart(width, '0');
const refName = (r: number): string => `PROJ-${1000 + r}`;
const caseId = (r: number, c: number): string => `TC-${pad(r * CASES_PER_REF + c + 1, 3)}`;
const specName = (r: number): string => `perf-${pad(r, 2)}.spec.ts`;

interface GeneratedTest {
	readonly file: string;
	readonly title: string;
	readonly line: number;
}

/** Writes the project; returns the generated Playwright tests (linked and orphan) for the result files. */
function generateProject(root: string): GeneratedTest[] {
	cpSync(join(FIXTURE_PROJECT, 'package.json'), join(root, 'package.json'));
	cpSync(join(FIXTURE_PROJECT, 'playwright.config.ts'), join(root, 'playwright.config.ts'));
	cpSync(join(FIXTURE_PROJECT, 'tests/pages'), join(root, 'tests/pages'), { recursive: true });
	mkdirSync(join(root, 'tests/e2e'), { recursive: true });
	mkdirSync(join(root, RESULTS_DIR), { recursive: true });
	writeFileSync(
		join(root, 'qa/qa-studio.yaml'),
		[
			'version: 1',
			'frameworks:',
			'  playwright:',
			'    config: playwright.config.ts',
			'    test_location: tests/e2e',
			'results_locations:',
			'  playwright_allure:',
			`    - ${RESULTS_DIR}`,
			'',
		].join('\n'),
	);

	const tests: GeneratedTest[] = [];
	for (let r = 0; r < REFS; r++) {
		const ref = refName(r);
		mkdirSync(join(root, 'qa/cases', ref), { recursive: true });
		const lines = [
			"import { expect, test } from '@playwright/test';",
			"import { LoginPage } from '../pages/login.page';",
			'',
			`test.describe('${ref}', () => {`,
		];
		for (let c = 0; c < CASES_PER_REF; c++) {
			const id = caseId(r, c);
			const title = `${ref} scenario ${c + 1}`;
			writeFileSync(
				join(root, 'qa/cases', ref, `${id}.yaml`),
				CASE_TEMPLATE.replace(/^id: .*$/m, `id: ${id}`)
					.replace(/^title: .*$/m, `title: ${title}`)
					.replace(/^requirement_ref: .*$/m, `requirement_ref: ${ref}`),
			);
			if (c < LINKED_PER_REF) {
				const testTitle = `checks ${ref} scenario ${c + 1}`;
				tests.push({ file: specName(r), title: testTitle, line: lines.length + 1 });
				lines.push(
					`  test('${testTitle}', { tag: '@${id}' }, async ({ page }) => {`,
					'    const login = new LoginPage(page);',
					'    await login.open();',
					'    await expect(login.accountMenu()).toBeVisible();',
					'  });',
					'',
				);
			}
		}
		const orphanTitle = `shows the ${ref} help link`;
		tests.push({ file: specName(r), title: orphanTitle, line: lines.length + 1 });
		lines.push(
			`  test('${orphanTitle}', async ({ page }) => {`,
			"    await expect(page.getByTestId('help')).toBeVisible();",
			'  });',
			'});',
			'',
		);
		writeFileSync(join(root, 'tests/e2e', specName(r)), lines.join('\n'));
	}

	const baseStop = 1_795_700_000_000;
	for (let i = 0; i < RESULTS; i++) {
		const t = tests[i % tests.length] as GeneratedTest;
		const failed = i % 7 === 0;
		const uuid = `00000000-0000-4000-8000-${pad(i, 12)}`;
		const doc = {
			...(failed ? FAILED_TEMPLATE : PASSED_TEMPLATE),
			uuid,
			name: t.title,
			fullName: `${t.file}:${t.line}:3`,
			start: baseStop + i * 1000 - 400,
			stop: baseStop + i * 1000,
		};
		writeFileSync(join(root, RESULTS_DIR, `${uuid}-result.json`), JSON.stringify(doc));
	}
	return tests;
}

/** Delegates to the real file system and counts the Allure result files read through it. */
function countingFs(inner: ProjectFs, counter: { results: number }): ProjectFs {
	return {
		root: inner.root,
		readText: (path) => inner.readText(path),
		readBytes: (path, maxBytes) => {
			if (path.endsWith('-result.json')) counter.results += 1;
			return inner.readBytes(path, maxBytes);
		},
		stat: (path) => inner.stat(path),
		list: (dir) => inner.list(dir),
		walk: (dir, options) => inner.walk(dir, options),
	};
}

function countLine(out: string, name: string): number {
	const line = out.split('\n').find((l) => l.includes(name));
	assert.ok(line !== undefined, `the report has a "${name}" line`);
	const match = /(\d+)\s*$/.exec(line);
	assert.ok(match !== null, `the "${name}" line ends with a number: ${line}`);
	return Number(match[1]);
}

test('REQ-005 c8: check completes within 15 s on 500 cases and 5,000 results', { timeout: 120_000 }, async (t) => {
	const root = realpathSync(mkdtempSync(join(tmpdir(), 'qa-studio-perf-')));
	temps.push(root);
	mkdirSync(join(root, 'qa'), { recursive: true });
	const tests = generateProject(root);
	assert.equal(tests.length, LINKED + ORPHANS);

	const counter = { results: 0 };
	let out = '';
	let err = '';
	const started = performance.now();
	const code = await runCheck(['--project', root], {
		stdout: (text) => {
			out += text;
		},
		stderr: (text) => {
			err += text;
		},
		env: {},
		cwd: root,
		openFs: async (dir) => countingFs(await NodeProjectFs.open(dir), counter),
	});
	const elapsedMs = performance.now() - started;
	const message = `check elapsed: ${elapsedMs.toFixed(0)} ms (budget ${BUDGET_MS} ms) for ${CASES} cases, ${RESULTS} results`;
	t.diagnostic(message);
	console.log(message);

	assert.equal(code, 0, `exit code 0; stderr: ${err}`);
	assert.equal(err, '');
	assert.equal(counter.results, RESULTS, 'every generated result file was read');
	assert.equal(countLine(out, 'approved test cases'), CASES);
	assert.equal(countLine(out, 'automated with a case link'), LINKED);
	assert.equal(countLine(out, 'coverage gaps'), CASES - LINKED);
	assert.equal(countLine(out, 'orphan tests'), ORPHANS);
	assert.equal(countLine(out, 'invalid case files'), 0);
	assert.doesNotMatch(out, /every last result is none/);
	assert.doesNotMatch(out, /result file not parsed/);
	assert.doesNotMatch(out, /results location not found/);
	assert.doesNotMatch(out, /stopped at its cap/);
	assert.ok(elapsedMs <= BUDGET_MS, `check took ${elapsedMs.toFixed(0)} ms, budget ${BUDGET_MS} ms`);
});
