/**
 * C07 `check [--project <dir>]` (REQ-005 c5, c6; design §5.6, §6 CLI, §8 `check` counts).
 */
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { AllureResultsReader } from '../adapters/allure-reader.ts';
import { BrunoReportReader } from '../adapters/bruno-report-reader.ts';
import { BrunoScanner } from '../adapters/bruno-scanner.ts';
import { NodeProjectFs } from '../adapters/node-project-fs.ts';
import { PlaywrightScanner } from '../adapters/playwright-scanner.ts';
import { parseYaml } from '../adapters/yaml-codec.ts';
import { CoverageService } from '../application/coverage.service.ts';
import { loadProjectContext } from '../application/project-context.ts';
import type { ProjectFs } from '../ports/index.ts';
import { type CheckCommandDeps, runCheck } from './check.ts';

const FIXTURE = realpathSync(fileURLToPath(new URL('../../test/fixtures/project', import.meta.url)));

const temps: string[] = [];
after(() => {
	for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

function fixtureCopy(): string {
	const dir = realpathSync(mkdtempSync(join(tmpdir(), 'qa-studio-check-')));
	temps.push(dir);
	cpSync(FIXTURE, dir, { recursive: true });
	return dir;
}

interface Run {
	readonly code: number;
	readonly out: string;
	readonly err: string;
}

async function run(argv: readonly string[], overrides: Partial<CheckCommandDeps> = {}): Promise<Run> {
	let out = '';
	let err = '';
	const deps: CheckCommandDeps = {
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
	const code = await runCheck(argv, deps);
	return { code, out, err };
}

/** The coverage answer the coverage tool computes for the same project state (A07 shared). */
async function coverageOf(root: string) {
	const fs = await NodeProjectFs.open(root);
	const context = await loadProjectContext({
		project: { root, source: 'flag' },
		fs,
		parseConfig: (t, s) => parseYaml(t, { source: s }),
	});
	const service = new CoverageService({
		fs,
		parseCase: (t, s) => parseYaml(t, { source: s }),
		scanners: [new PlaywrightScanner(fs), new BrunoScanner(fs)],
		readers: [
			new AllureResultsReader(fs, { testDir: context.testLocations.playwright.location }),
			new BrunoReportReader(fs),
		],
	});
	return service.compute(context);
}

/** Lines of one section: after its heading, up to the next blank line. */
function section(out: string, heading: string): string[] {
	const lines = out.split('\n');
	const start = lines.findIndex((l) => l.startsWith(heading));
	assert.notEqual(start, -1, `section ${heading} missing in:\n${out}`);
	const body: string[] = [];
	for (const line of lines.slice(start + 1)) {
		if (line === '') break;
		body.push(line);
	}
	return body;
}

describe('qa-studio check', () => {
	test('REQ-005 c5: prints the same gaps as the coverage result and exits 0 with gaps present', async () => {
		const answer = await coverageOf(FIXTURE);
		assert.ok(answer.gaps.length > 0, 'the fixture has at least one gap');

		const { code, out } = await run(['--project', FIXTURE]);
		assert.equal(code, 0);
		const gapLines = section(out, 'Coverage gaps');
		assert.deepEqual(
			gapLines,
			answer.gaps.map((g) => `- ${g.requirementRef} ${g.caseId}: ${g.caseTitle}`),
		);
		assert.match(out, new RegExp(`Coverage gaps \\(${answer.gaps.length}\\)`));
	});

	test('REQ-005 c5: exits 0 whatever is found (invalid files, orphans, unparsable config)', async () => {
		const dir = fixtureCopy();
		writeFileSync(join(dir, 'qa', 'qa-studio.yaml'), 'version: [unclosed\n');
		writeFileSync(
			join(dir, 'tests', 'e2e', 'orphan.spec.ts'),
			"import { test } from '@playwright/test';\ntest('nobody', { tag: '@TC-777' }, async () => {});\n",
		);
		const { code, out, err } = await run(['--project', dir]);
		assert.equal(code, 0);
		assert.match(out, /Orphan tests \([1-9]\d*\)/);
		assert.match(err, /qa\/qa-studio\.yaml is invalid/);
	});

	test('REQ-005 c6: prints the approved, automated, gaps, orphans and invalid counts', async () => {
		const answer = await coverageOf(FIXTURE);
		const { code, out } = await run([`--project=${FIXTURE}`]);
		assert.equal(code, 0);
		assert.deepEqual(section(out, 'Counts'), [
			`- approved test cases: ${answer.counts.approved}`,
			`- automated with a case link: ${answer.counts.automatedWithLink}`,
			`- coverage gaps: ${answer.counts.gaps}`,
			`- orphan tests: ${answer.counts.orphans}`,
			`- invalid case files: ${answer.counts.invalidFiles}`,
		]);
	});

	test('REQ-005 c6: prints every orphan test and every invalid case file', async () => {
		const answer = await coverageOf(FIXTURE);
		assert.ok(answer.invalidCases.length > 0, 'the fixture has an invalid case file (TC-900)');
		const { out } = await run(['--project', FIXTURE]);
		const invalid = section(out, 'Invalid case files');
		assert.equal(invalid.filter((l) => l.startsWith('- ')).length, answer.invalidCases.length);
		assert.ok(invalid.some((l) => l.includes('qa/cases/PROJ-142/TC-900.yaml') && l.includes('expected')));
		assert.equal(section(out, 'Orphan tests').length, answer.orphans.length);
		for (const o of answer.orphans) assert.ok(out.includes(o.path));
	});

	test('REQ-005 c5: the first line names the project root and its source; the results note is printed', async () => {
		const { out } = await run([], { env: { QA_STUDIO_PROJECT_ROOT: FIXTURE } });
		assert.equal(out.split('\n')[0], `Project root: ${FIXTURE} (from env).`);
		assert.match(out, /no results location is configured/);
		assert.match(out, /warn only/);
	});

	test('REQ-005 c5: a project root that is not a directory fails closed with exit 2 (usage error, not a finding)', async () => {
		const { code, out, err } = await run(['--project', join(FIXTURE, 'does-not-exist')]);
		assert.equal(code, 2);
		assert.equal(out, '');
		assert.match(err, /PROJECT_ROOT_INVALID/);
	});

	test('REQ-005 c5: an unknown argument is a usage error (exit 2)', async () => {
		const { code, err } = await run(['--bogus']);
		assert.equal(code, 2);
		assert.match(err, /usage: qa-studio check \[--project <dir>\]/);
	});

	test('REQ-005 c5: output is redacted with the injected environment (D10)', async () => {
		const dir = fixtureCopy();
		const secret = 'sup3r-s3cret-title-value';
		const tc = join(dir, 'qa', 'cases', 'PROJ-142', 'TC-004.yaml');
		const { readFileSync } = await import('node:fs');
		writeFileSync(tc, readFileSync(tc, 'utf8').replace(/^title: .*$/m, `title: Locks ${secret}`));
		const { code, out } = await run(['--project', dir], { env: { QA_API_TOKEN: secret } });
		assert.equal(code, 0);
		assert.ok(!out.includes(secret), out);
		assert.match(out, /<secret:QA_API_TOKEN>/);
	});

	test('REQ-005 c8: opens the project once and reads no file twice', async () => {
		const reads = new Map<string, number>();
		let opens = 0;
		const openFs = async (root: string): Promise<ProjectFs> => {
			opens++;
			const fs = await NodeProjectFs.open(root);
			return new Proxy(fs, {
				get(target, prop, receiver) {
					const value = Reflect.get(target, prop, receiver);
					if ((prop === 'readText' || prop === 'readBytes') && typeof value === 'function') {
						return (path: string, ...rest: unknown[]) => {
							reads.set(path, (reads.get(path) ?? 0) + 1);
							return value.call(target, path, ...rest);
						};
					}
					return typeof value === 'function' ? value.bind(target) : value;
				},
			});
		};
		const { code } = await run(['--project', FIXTURE], { openFs });
		assert.equal(code, 0);
		assert.equal(opens, 1);
		const twice = [...reads].filter(([, n]) => n > 1);
		assert.deepEqual(twice, []);
	});
});
