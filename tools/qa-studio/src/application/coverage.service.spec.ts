import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
import { QaFault } from '../domain/errors.ts';
import type {
	Framework,
	FsStat,
	InMemoryEntry,
	ProjectFs,
	RelPath,
	ResultsReader,
	ResultsReadOutcome,
	ScannedTest,
	TestResult,
	TestScanner,
	TestScanOutcome,
	WalkOptions,
	WalkResult,
} from '../ports/index.ts';
import { CASE_READ_CONCURRENCY, type CaseParser, type CoverageContext, CoverageService } from './coverage.service.ts';
import { type ConfigParser, loadProjectContext, NO_RESULTS_LOCATION_NOTE } from './project-context.ts';

const FIXTURE_PROJECT = fileURLToPath(new URL('../../test/fixtures/project', import.meta.url));
const FIXTURE_RESULTS = fileURLToPath(new URL('../../test/fixtures/results', import.meta.url));

const yamlParser: CaseParser = (text, source) => parseYaml(text, { source });

// ---- fakes -------------------------------------------------------------------------------------------------------

/** In-memory P01 over project-relative files; counts concurrent reads to check the cap. */
class MemoryFs implements ProjectFs {
	readonly root = '/work/shop';
	readonly reads: string[] = [];
	inFlight = 0;
	maxInFlight = 0;
	readonly #files: Map<string, string>;

	constructor(files: Record<string, string>) {
		this.#files = new Map(Object.entries(files));
	}

	async readText(path: RelPath): Promise<string> {
		this.reads.push(path);
		this.inFlight += 1;
		this.maxInFlight = Math.max(this.maxInFlight, this.inFlight);
		await new Promise((resolve) => setImmediate(resolve));
		this.inFlight -= 1;
		const text = this.#files.get(path);
		if (text === undefined) throw new QaFault('INTERNAL', `not found: ${path}`);
		return text;
	}

	async readBytes(path: RelPath): Promise<Uint8Array> {
		return new TextEncoder().encode(await this.readText(path));
	}

	async stat(path: RelPath): Promise<FsStat | null> {
		if (this.#files.has(path)) return { kind: 'file', size: 0, mtimeMs: 0 };
		return [...this.#files.keys()].some((p) => p.startsWith(`${path}/`))
			? { kind: 'directory', size: 0, mtimeMs: 0 }
			: null;
	}

	async list(): Promise<readonly string[]> {
		return [];
	}

	async walk(dir: RelPath, options: WalkOptions = {}): Promise<WalkResult> {
		const prefix = dir === '.' || dir === '' ? '' : `${dir}/`;
		const files = [...this.#files.keys()]
			.filter((p) => p.startsWith(prefix))
			.filter((p) => options.suffixes === undefined || options.suffixes.some((s) => p.endsWith(s)))
			.sort();
		return { files, truncated: false };
	}
}

class FakeScanner implements TestScanner {
	readonly calls: (readonly RelPath[])[] = [];
	constructor(
		readonly framework: Framework,
		readonly tests: readonly ScannedTest[],
	) {}
	async scanTests(locations: readonly RelPath[]): Promise<TestScanOutcome> {
		this.calls.push(locations);
		return { tests: this.tests, unreadable: [], truncated: false };
	}
	async readConfigs() {
		return [];
	}
}

class FakeReader implements ResultsReader {
	readonly calls: (readonly RelPath[])[] = [];
	constructor(
		readonly framework: Framework,
		readonly outcome: ResultsReadOutcome,
	) {}
	async readLocations(locations: readonly RelPath[]): Promise<ResultsReadOutcome> {
		this.calls.push(locations);
		return this.outcome;
	}
	async readEntries(_entries: readonly InMemoryEntry[]): Promise<ResultsReadOutcome> {
		return { results: [], unparsed: [], missing: [] };
	}
}

function caseYaml(id: string, ref = 'PROJ-142', extra = ''): string {
	return [
		`id: ${id}`,
		`title: Case ${id}`,
		`requirement_ref: ${ref}`,
		'kind: positive',
		'type: web',
		'priority: high',
		'preconditions: ""',
		'steps: [Open the page]',
		'expected: It works',
		'status: approved',
		extra,
	].join('\n');
}

function pwTest(path: string, title: string, caseLinks: string[], line = 1): ScannedTest {
	return { framework: 'playwright', path, title, line, caseLinks, tags: caseLinks.map((c) => `@${c}`) };
}

function result(partial: Partial<TestResult> & Pick<TestResult, 'testPath' | 'title' | 'status'>): TestResult {
	return {
		framework: 'playwright',
		format: 'allure',
		sourceFile: 'allure-results/x-result.json',
		tags: [],
		timeSource: partial.timeMs === undefined ? 'none' : 'stop',
		attachments: [],
		...partial,
	};
}

const CONFIGURED: CoverageContext = {
	testLocations: {
		playwright: { origin: 'config', location: 'tests/e2e', source: 'config' },
		bruno: { origin: 'config', location: 'api-tests', source: 'config' },
	},
	resultsLocations: { configured: true, playwrightAllure: ['allure-results'], bruno: ['reports/bruno.json'] },
};

const NOT_CONFIGURED: CoverageContext = {
	...CONFIGURED,
	resultsLocations: { configured: false, playwrightAllure: [], bruno: [], note: NO_RESULTS_LOCATION_NOTE },
};

function emptyOutcome(): ResultsReadOutcome {
	return { results: [], unparsed: [], missing: [] };
}

// ---- unit specs (fakes) ------------------------------------------------------------------------------------------

describe('CoverageService (fakes)', () => {
	test('REQ-005 c1: one row per approved case with each linked test and its newest result', async () => {
		const fs = new MemoryFs({
			'qa/cases/PROJ-142/TC-001.yaml': caseYaml('TC-001'),
			'qa/cases/PROJ-142/TC-002.yaml': caseYaml('TC-002'),
		});
		const pw = new FakeScanner('playwright', [
			pwTest('tests/e2e/login.spec.ts', 'signs in', ['TC-001'], 8),
			pwTest('tests/e2e/login.spec.ts', 'rejects', ['TC-002'], 15),
		]);
		const reader = new FakeReader('playwright', {
			results: [
				result({ testPath: 'tests/e2e/login.spec.ts', title: 'signs in', status: 'failed', timeMs: 100 }),
				result({ testPath: 'tests/e2e/login.spec.ts', title: 'signs in', status: 'passed', timeMs: 200 }),
			],
			unparsed: [],
			missing: [],
		});
		const service = new CoverageService({ fs, parseCase: yamlParser, scanners: [pw], readers: [reader] });
		const answer = await service.compute(CONFIGURED);

		assert.deepEqual(pw.calls, [['tests/e2e']]);
		assert.deepEqual(reader.calls, [['allure-results']]);
		assert.equal(answer.rows.length, 2);
		const [row1, row2] = answer.rows;
		assert.equal(row1?.requirementRef, 'PROJ-142');
		assert.equal(row1?.caseId, 'TC-001');
		assert.deepEqual(
			row1?.tests.map((t) => [t.path, t.title, t.lastResult]),
			[['tests/e2e/login.spec.ts', 'signs in', { status: 'passed', timeMs: 200 }]],
		);
		assert.equal(row2?.caseId, 'TC-002');
		assert.equal(answer.resultsNote, undefined);
	});

	test('REQ-005 c1: reads results on each call (no cache)', async () => {
		const fs = new MemoryFs({ 'qa/cases/PROJ-142/TC-001.yaml': caseYaml('TC-001') });
		const pw = new FakeScanner('playwright', [pwTest('tests/e2e/a.spec.ts', 'a', ['TC-001'])]);
		const reader = new FakeReader('playwright', emptyOutcome());
		const service = new CoverageService({ fs, parseCase: yamlParser, scanners: [pw], readers: [reader] });
		await service.compute(CONFIGURED);
		await service.compute(CONFIGURED);
		assert.equal(reader.calls.length, 2);
		assert.equal(pw.calls.length, 2);
	});

	test('REQ-005 c1: a result path relative to the test location matches the root-relative scanned path', async () => {
		const fs = new MemoryFs({
			'qa/cases/PROJ-142/TC-001.yaml': caseYaml('TC-001'),
			'qa/cases/PROJ-142/TC-003.yaml': caseYaml('TC-003'),
		});
		const pw = new FakeScanner('playwright', [pwTest('tests/e2e/login.spec.ts', 'signs in', ['TC-001'])]);
		const bru = new FakeScanner('bruno', [
			{
				framework: 'bruno',
				path: 'api-tests/login.bru',
				title: 'login returns a session token',
				line: 1,
				caseLinks: ['TC-003'],
				tags: ['TC-003'],
			},
		]);
		const allure = new FakeReader('playwright', {
			results: [result({ testPath: 'login.spec.ts', title: 'signs in', status: 'passed', timeMs: 5 })],
			unparsed: [],
			missing: [],
		});
		const bruno = new FakeReader('bruno', {
			results: [
				result({
					framework: 'bruno',
					format: 'bruno_json',
					testPath: 'login.bru',
					title: 'login',
					status: 'failed',
					timeMs: 1,
				}),
				result({
					framework: 'bruno',
					format: 'bruno_junit',
					testPath: 'login.bru',
					title: 'login',
					status: 'passed',
					timeMs: 9,
				}),
			],
			unparsed: [],
			missing: [],
		});
		const service = new CoverageService({
			fs,
			parseCase: yamlParser,
			scanners: [pw, bru],
			readers: [allure, bruno],
		});
		const answer = await service.compute(CONFIGURED);
		const byCase = new Map(answer.rows.map((r) => [r.caseId, r.tests.map((t) => t.lastResult)]));
		assert.deepEqual(byCase.get('TC-001'), [{ status: 'passed', timeMs: 5 }]);
		// Bruno: one result per format for the same request; the newest wins, matched by the request file.
		assert.deepEqual(byCase.get('TC-003'), [{ status: 'passed', timeMs: 9 }]);
	});

	test('REQ-005 c2: a linked test without a result shows none', async () => {
		const fs = new MemoryFs({ 'qa/cases/PROJ-142/TC-001.yaml': caseYaml('TC-001') });
		const pw = new FakeScanner('playwright', [pwTest('tests/e2e/a.spec.ts', 'a', ['TC-001'])]);
		const reader = new FakeReader('playwright', {
			results: [result({ testPath: 'tests/e2e/other.spec.ts', title: 'a', status: 'passed', timeMs: 1 })],
			unparsed: [],
			missing: [],
		});
		const service = new CoverageService({ fs, parseCase: yamlParser, scanners: [pw], readers: [reader] });
		const answer = await service.compute(CONFIGURED);
		assert.deepEqual(answer.rows[0]?.tests[0]?.lastResult, { status: 'none' });
	});

	test('REQ-005 c3 c6: gaps, orphans and counts', async () => {
		const fs = new MemoryFs({
			'qa/cases/PROJ-142/TC-001.yaml': caseYaml('TC-001'),
			'qa/cases/PROJ-142/TC-004.yaml': caseYaml('TC-004'),
		});
		const pw = new FakeScanner('playwright', [
			pwTest('tests/e2e/a.spec.ts', 'a', ['TC-001']),
			pwTest('tests/e2e/a.spec.ts', 'orphan', []),
			pwTest('tests/e2e/a.spec.ts', 'unknown link', ['TC-777']),
		]);
		const service = new CoverageService({ fs, parseCase: yamlParser, scanners: [pw], readers: [] });
		const answer = await service.compute(CONFIGURED);
		assert.deepEqual(
			answer.gaps.map((g) => g.caseId),
			['TC-004'],
		);
		assert.deepEqual(
			answer.orphans.map((o) => [o.title, o.caseIds]),
			[
				['orphan', []],
				['unknown link', ['TC-777']],
			],
		);
		assert.deepEqual(answer.counts, { approved: 2, automatedWithLink: 1, gaps: 1, orphans: 2, invalidFiles: 0 });
	});

	test('REQ-005 c9: an invalid case file is named with its field and left out; flaky never excludes', async () => {
		const fs = new MemoryFs({
			'qa/cases/PROJ-142/TC-001.yaml': caseYaml('TC-001', 'PROJ-142', 'flaky:\n  marked_at: yesterday'),
			'qa/cases/PROJ-142/TC-900.yaml': caseYaml('TC-900').replace('expected: It works', ''),
			'qa/cases/PROJ-142/TC-902.yaml': 'id: [unterminated',
		});
		const service = new CoverageService({ fs, parseCase: yamlParser, scanners: [], readers: [] });
		const answer = await service.compute(CONFIGURED);
		assert.deepEqual(
			answer.rows.map((r) => r.caseId),
			['TC-001'],
		);
		assert.deepEqual(
			answer.invalidCases.map((i) => [i.file, i.errors.map((e) => `${e.field}:${e.problem}`)]),
			[
				['qa/cases/PROJ-142/TC-900.yaml', ['expected:missing']],
				['qa/cases/PROJ-142/TC-902.yaml', ['(document):invalid']],
			],
		);
		assert.deepEqual(
			answer.warnings.map((w) => [w.file, w.field]),
			[['qa/cases/PROJ-142/TC-001.yaml', 'flaky.marked_at']],
		);
		assert.equal(answer.counts.invalidFiles, 2);
	});

	test('REQ-005 c9: a duplicate id is reported as duplicate id for both files and left out', async () => {
		const fs = new MemoryFs({
			'qa/cases/PROJ-142/TC-001.yaml': caseYaml('TC-001'),
			'qa/cases/PROJ-142/TC-005.yaml': caseYaml('TC-005'),
			'qa/cases/PROJ-9/TC-005.yaml': caseYaml('TC-005', 'PROJ-9'),
		});
		const service = new CoverageService({ fs, parseCase: yamlParser, scanners: [], readers: [] });
		const answer = await service.compute(CONFIGURED);
		assert.deepEqual(
			answer.rows.map((r) => r.caseId),
			['TC-001'],
		);
		assert.deepEqual(
			answer.invalidCases.map((i) => [i.file, i.errors.map((e) => e.message)]),
			[
				['qa/cases/PROJ-142/TC-005.yaml', ['qa/cases/PROJ-142/TC-005.yaml: duplicate id TC-005']],
				['qa/cases/PROJ-9/TC-005.yaml', ['qa/cases/PROJ-9/TC-005.yaml: duplicate id TC-005']],
			],
		);
	});

	test('REQ-005 c10: no results location gives none for every test and a note, and reads no results', async () => {
		const fs = new MemoryFs({ 'qa/cases/PROJ-142/TC-001.yaml': caseYaml('TC-001') });
		const pw = new FakeScanner('playwright', [pwTest('tests/e2e/a.spec.ts', 'a', ['TC-001'])]);
		const reader = new FakeReader('playwright', {
			results: [result({ testPath: 'tests/e2e/a.spec.ts', title: 'a', status: 'passed', timeMs: 1 })],
			unparsed: [],
			missing: [],
		});
		const service = new CoverageService({ fs, parseCase: yamlParser, scanners: [pw], readers: [reader] });
		const answer = await service.compute(NOT_CONFIGURED);
		assert.equal(reader.calls.length, 0);
		assert.deepEqual(answer.rows[0]?.tests[0]?.lastResult, { status: 'none' });
		assert.equal(answer.resultsNote, NO_RESULTS_LOCATION_NOTE);
	});

	test('REQ-005 c1: a framework without a test location or results location is not scanned or read', async () => {
		const fs = new MemoryFs({});
		const bru = new FakeScanner('bruno', []);
		const reader = new FakeReader('bruno', emptyOutcome());
		const ctx: CoverageContext = {
			testLocations: { playwright: CONFIGURED.testLocations.playwright, bruno: { origin: 'none' } },
			resultsLocations: { configured: true, playwrightAllure: ['allure-results'], bruno: [] },
		};
		const service = new CoverageService({ fs, parseCase: yamlParser, scanners: [bru], readers: [reader] });
		await service.compute(ctx);
		assert.equal(bru.calls.length, 0);
		assert.equal(reader.calls.length, 0);
	});

	test('REQ-005 c1: unparsed result files and missing locations are named, the rest is used', async () => {
		const fs = new MemoryFs({});
		const reader = new FakeReader('playwright', {
			results: [],
			unparsed: [{ path: 'allure-results/bad-result.json', reason: 'invalid JSON' }],
			missing: ['allure-results'],
		});
		const service = new CoverageService({ fs, parseCase: yamlParser, scanners: [], readers: [reader] });
		const answer = await service.compute(CONFIGURED);
		assert.deepEqual(answer.unparsedResults, [{ path: 'allure-results/bad-result.json', reason: 'invalid JSON' }]);
		assert.deepEqual(answer.missingLocations, ['allure-results']);
	});

	test('REQ-005 c1: the requirement reference filter keeps only that reference, orphans stay project-wide', async () => {
		const fs = new MemoryFs({
			'qa/cases/PROJ-142/TC-001.yaml': caseYaml('TC-001'),
			'qa/cases/PROJ-9/TC-002.yaml': caseYaml('TC-002', 'PROJ-9'),
			'qa/cases/PROJ-9/TC-003.yaml': 'id: TC-003',
		});
		const pw = new FakeScanner('playwright', [
			pwTest('tests/e2e/a.spec.ts', 'a', ['TC-002']),
			pwTest('tests/e2e/a.spec.ts', 'o', []),
		]);
		const service = new CoverageService({ fs, parseCase: yamlParser, scanners: [pw], readers: [] });
		const answer = await service.compute(CONFIGURED, { requirementRef: 'PROJ-142' });
		assert.deepEqual(
			answer.rows.map((r) => r.caseId),
			['TC-001'],
		);
		assert.deepEqual(
			answer.gaps.map((g) => g.caseId),
			['TC-001'],
		);
		assert.deepEqual(answer.invalidCases, []);
		assert.deepEqual(
			answer.orphans.map((o) => o.title),
			['o'],
		);
		assert.deepEqual(answer.counts, { approved: 1, automatedWithLink: 0, gaps: 1, orphans: 1, invalidFiles: 0 });
	});

	test(`REQ-005 c1: case files are read with a concurrency cap of ${CASE_READ_CONCURRENCY} (design §9)`, async () => {
		const files: Record<string, string> = {};
		for (let i = 1; i <= 100; i++) {
			const id = `TC-${String(i).padStart(3, '0')}`;
			files[`qa/cases/PROJ-1/${id}.yaml`] = caseYaml(id, 'PROJ-1');
		}
		const fs = new MemoryFs(files);
		const service = new CoverageService({ fs, parseCase: yamlParser, scanners: [], readers: [] });
		const answer = await service.compute(CONFIGURED);
		assert.equal(answer.counts.approved, 100);
		assert.equal(CASE_READ_CONCURRENCY, 32);
		assert.ok(fs.maxInFlight <= 32, `max in flight ${fs.maxInFlight}`);
		assert.ok(fs.maxInFlight > 1, 'reads overlap');
	});
});

// ---- integration spec (real adapters on the fixtures) --------------------------------------------------------------

const configParser: ConfigParser = (text, source) => parseYaml(text, { source });

async function realService(root: string) {
	const fs = await NodeProjectFs.open(root);
	const context = await loadProjectContext({
		project: { root: fs.root, source: 'env' },
		fs,
		parseConfig: configParser,
	});
	const playwrightDir = context.testLocations.playwright.location;
	const service = new CoverageService({
		fs,
		parseCase: yamlParser,
		scanners: [new PlaywrightScanner(fs), new BrunoScanner(fs)],
		readers: [
			new AllureResultsReader(fs, playwrightDir === undefined ? {} : { testDir: playwrightDir }),
			new BrunoReportReader(fs),
		],
	});
	return { service, context };
}

describe('CoverageService (real adapters, fixture project)', () => {
	const temps: string[] = [];
	after(() => {
		for (const t of temps) rmSync(t, { recursive: true, force: true });
	});

	test('REQ-005 c1 c3 c6 c9 c10: the fixture project without results locations', async () => {
		const { service, context } = await realService(FIXTURE_PROJECT);
		const answer = await service.compute(context);

		assert.deepEqual(answer.counts, { approved: 5, automatedWithLink: 4, gaps: 1, orphans: 1, invalidFiles: 1 });
		assert.deepEqual(
			answer.rows.map((r) => [r.requirementRef, r.caseId, r.tests.map((t) => t.path)]),
			[
				['PROJ-142', 'TC-001', ['tests/e2e/login.spec.ts']],
				['PROJ-142', 'TC-002', ['tests/e2e/login.spec.ts']],
				['PROJ-142', 'TC-003', ['api-tests/login.bru']],
				['PROJ-142', 'TC-004', []],
				['PROJ-142', 'TC-901', ['api-tests/session.bru']],
			],
		);
		assert.deepEqual(
			answer.gaps.map((g) => g.caseId),
			['TC-004'],
		);
		assert.deepEqual(
			answer.orphans.map((o) => [o.path, o.title]),
			[['tests/e2e/login.spec.ts', 'shows the forgot-password link']],
		);
		assert.deepEqual(
			answer.invalidCases.map((i) => [i.file, i.errors.map((e) => e.field)]),
			[['qa/cases/PROJ-142/TC-900.yaml', ['expected']]],
		);
		// c10: no results location configured.
		for (const row of answer.rows) for (const t of row.tests) assert.deepEqual(t.lastResult, { status: 'none' });
		assert.equal(answer.resultsNote, NO_RESULTS_LOCATION_NOTE);
	});

	test('REQ-005 c1 c2: newest results from configured Allure and Bruno locations', async () => {
		const root = mkdtempSync(join(tmpdir(), 'qa-coverage-'));
		temps.push(root);
		cpSync(FIXTURE_PROJECT, root, { recursive: true });
		cpSync(join(FIXTURE_RESULTS, 'allure-results'), join(root, 'allure-results'), { recursive: true });
		cpSync(join(FIXTURE_RESULTS, 'bruno'), join(root, 'reports'), { recursive: true });
		const configFile = join(root, 'qa/qa-studio.yaml');
		writeFileSync(
			configFile,
			`${readFileSync(configFile, 'utf8')}results_locations:\n  playwright_allure: [allure-results]\n  bruno: [reports/bruno.json, reports/bruno-junit.xml]\n`,
		);

		const { service, context } = await realService(root);
		const answer = await service.compute(context);

		assert.equal(answer.resultsNote, undefined);
		const last = new Map(answer.rows.map((r) => [r.caseId, r.tests.map((t) => t.lastResult.status)]));
		assert.deepEqual(Object.fromEntries(last), {
			'TC-001': ['passed'],
			'TC-002': ['passed'],
			'TC-003': ['passed'],
			'TC-004': [],
			'TC-901': ['failed'],
		});
		assert.deepEqual(answer.counts, { approved: 5, automatedWithLink: 4, gaps: 1, orphans: 1, invalidFiles: 1 });
		assert.ok(answer.unparsedResults.some((u) => u.path.endsWith('0badf11e-0000-4000-8000-000000000000-result.json')));
	});
});
