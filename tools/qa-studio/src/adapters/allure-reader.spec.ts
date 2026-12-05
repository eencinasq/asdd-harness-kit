import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import { type FailedPlaywrightResult, groupFailures } from '../domain/grouping.ts';
import { createRedactor } from '../domain/redaction.ts';
import type { InMemoryEntry, ProjectFs, ResultsReadOutcome, TestResult } from '../ports/index.ts';
import { ALLURE_PARSE_CONCURRENCY, AllureResultsReader, mapCapped } from './allure-reader.ts';
import { NodeProjectFs } from './node-project-fs.ts';

/** `test/fixtures/results`: real Allure results (7) plus one malformed file, and the GitHub artifact zip (TASK-039). */
const RESULTS_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'test', 'fixtures', 'results');
const MALFORMED = 'allure-results/0badf11e-0000-4000-8000-000000000000-result.json';
const sha256 = (text: string): string => createHash('sha256').update(text, 'utf8').digest('hex');

let fs: NodeProjectFs;
let local: ResultsReadOutcome;

function zipEntries(): InMemoryEntry[] {
	const files = unzipSync(readFileSync(join(RESULTS_ROOT, 'github', 'artifact-allure-results.zip')));
	return Object.entries(files).map(([name, bytes]) => ({ name, bytes }));
}

function byTitle(outcome: ResultsReadOutcome, title: string): TestResult {
	const found = outcome.results.find((r) => r.title === title);
	assert.ok(found, `no result titled ${title}`);
	return found;
}

function toFailed(results: readonly TestResult[]): FailedPlaywrightResult[] {
	return results
		.filter((r) => r.status === 'failed' || r.status === 'broken')
		.map((r) => ({
			id: r.sourceFile,
			framework: 'playwright',
			message: r.message ?? '',
			testPath: r.testPath,
			stack: r.traceFrame,
		}));
}

const encoder = new TextEncoder();
function fixtureJson(file: string): Record<string, unknown> {
	return JSON.parse(readFileSync(join(RESULTS_ROOT, 'allure-results', file), 'utf8')) as Record<string, unknown>;
}

before(async () => {
	fs = await NodeProjectFs.open(RESULTS_ROOT);
	local = await new AllureResultsReader(fs).readLocations(['allure-results']);
});

describe('AD02 allure reader on the committed fixtures', () => {
	test('REQ-004 c1: reads the 7 real results with status, title, tags, fullName and stop', () => {
		assert.equal(local.results.length, 7);
		assert.equal(local.results.filter((r) => r.status === 'passed').length, 2);
		assert.equal(local.results.filter((r) => r.status === 'failed').length, 5);
		const login = byTitle(local, 'signs in with valid credentials');
		assert.equal(login.framework, 'playwright');
		assert.equal(login.format, 'allure');
		assert.equal(login.sourceFile, 'allure-results/10d997b1-02f2-4307-be97-0df08658fd02-result.json');
		assert.equal(login.fullName, 'login.spec.ts:8:7');
		assert.equal(login.testPath, 'login.spec.ts');
		assert.deepEqual(login.tags, ['TC-001']);
		assert.equal(login.timeMs, 1795700552668);
		assert.equal(login.timeSource, 'stop');
		assert.equal(login.message, undefined);
		assert.deepEqual(login.attachments, []);
		assert.deepEqual(local.missing, []);
	});

	test('REQ-004 c1: a failed result keeps the first message line and the first trace frame', () => {
		const stock = byTitle(local, 'lists stock for the main warehouse');
		assert.equal(stock.status, 'failed');
		assert.equal(stock.message, 'Error: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:4599/stock/main');
		assert.equal(stock.traceFrame, 'at /home/runner/work/fixture-shop/fixture-shop/tests/e2e/inventory.spec.ts:7:14');
		const price = byTitle(local, 'shows the price of SKU-100');
		assert.equal(price.message, 'Error: Timed out 2000ms waiting for expect(locator).toBeVisible()');
	});

	test('REQ-004 c7: the malformed file is named in unparsed and the other files are read', () => {
		assert.deepEqual(local.unparsed, [{ path: MALFORMED, reason: 'invalid JSON' }]);
		assert.equal(local.results.length, 7);
		assert.ok(local.results.every((r) => r.sourceFile !== MALFORMED));
	});

	test('REQ-004 c1, c15, c18: the output groups into one signature group of 3 and one host group of 2', () => {
		const groups = groupFailures(toFailed(local.results), { sha256, testLocations: ['tests/e2e'] });
		assert.equal(groups.length, 2);
		assert.equal(groups[0]?.kind, 'signature');
		assert.equal(groups[0]?.results.length, 3);
		assert.equal(groups[0]?.signature?.location, 'tests/e2e/catalog.spec.ts:7');
		assert.equal(groups[1]?.kind, 'host');
		assert.equal(groups[1]?.host, '127.0.0.1:4599');
		assert.equal(groups[1]?.results.length, 2);
	});

	test('REQ-006 c8: no step, call log, label or attachment content reaches the output', () => {
		const text = JSON.stringify(local);
		for (const absent of [
			'Call log',
			'navigating to',
			'browserType.launch',
			'Before Hooks',
			'ci-runner',
			'historyId',
		]) {
			assert.ok(!text.includes(absent), `output contains ${absent}`);
		}
		for (const r of local.results) {
			assert.deepEqual(
				Object.keys(r).sort(),
				[
					'attachments',
					'format',
					'framework',
					'fullName',
					'sourceFile',
					'status',
					'tags',
					'testPath',
					'timeMs',
					'timeSource',
					'title',
					...(r.message === undefined ? [] : ['message']),
					...(r.traceFrame === undefined ? [] : ['traceFrame']),
				].sort(),
			);
		}
	});

	test('REQ-004 c2: the GitHub artifact zip entries give the same results and name the malformed entry', async () => {
		const outcome = await new AllureResultsReader(fs).readEntries(zipEntries());
		assert.equal(outcome.results.length, 7);
		assert.deepEqual(outcome.unparsed, [
			{ path: '0badf11e-0000-4000-8000-000000000000-result.json', reason: 'invalid JSON' },
		]);
		const strip = (r: TestResult) => ({ ...r, sourceFile: r.sourceFile.replace(/^allure-results\//, '') });
		assert.deepEqual(outcome.results.map(strip), local.results.map(strip));
	});
});

describe('AD02 allure reader rules', () => {
	test('REQ-005 c1: the newest result per (file, title) wins by stop', async () => {
		const base = fixtureJson('10d997b1-02f2-4307-be97-0df08658fd02-result.json');
		const older = { ...base, status: 'failed', statusDetails: { message: 'old failure' }, stop: 1 };
		const newer = { ...base, status: 'passed', stop: 2 };
		const outcome = await new AllureResultsReader(fs).readEntries([
			{ name: 'b-result.json', bytes: encoder.encode(JSON.stringify(newer)) },
			{ name: 'a-result.json', bytes: encoder.encode(JSON.stringify(older)) },
		]);
		assert.equal(outcome.results.length, 1);
		assert.equal(outcome.results[0]?.status, 'passed');
		assert.equal(outcome.results[0]?.sourceFile, 'b-result.json');
	});

	test('REQ-005 c2: a configured location that does not exist is named as missing, with no results', async () => {
		const outcome = await new AllureResultsReader(fs).readLocations(['no-such-results']);
		assert.deepEqual(outcome, { results: [], unparsed: [], missing: ['no-such-results'] });
	});

	test('REQ-005 c1: testDir makes testPath root-relative', async () => {
		const outcome = await new AllureResultsReader(fs, { testDir: './tests/e2e/' }).readLocations(['allure-results']);
		assert.equal(byTitle(outcome, 'signs in with valid credentials').testPath, 'tests/e2e/login.spec.ts');
	});

	test('REQ-006 c8: messages are masked through D10 and attachments are kept by name and type only', async () => {
		const base = fixtureJson('9e588faf-9a61-4216-b73e-82546b137a25-result.json');
		const withSecret = {
			...base,
			statusDetails: {
				message: 'Error: login failed for qa@example.com with token=fixture-session-token\nsecond line',
				trace: 'Error\n    at /w/tests/e2e/a.spec.ts:3:1 password=fixture-password\n    at /w/b.ts:1:1',
			},
			attachments: [{ name: 'screenshot', type: 'image/png', source: 'abc-attachment.png' }],
		};
		const reads: string[] = [];
		const spyFs: ProjectFs = {
			root: fs.root,
			readText: (p) => fs.readText(p),
			readBytes: async (p, max) => {
				reads.push(p);
				return fs.readBytes(p, max);
			},
			stat: (p) => fs.stat(p),
			list: (p) => fs.list(p),
			walk: (p, o) => fs.walk(p, o),
		};
		const reader = new AllureResultsReader(spyFs, { redactor: createRedactor() });
		const outcome = await reader.readEntries([
			{ name: 'x-result.json', bytes: encoder.encode(JSON.stringify(withSecret)) },
		]);
		const result = outcome.results[0];
		assert.ok(result);
		assert.equal(result.message, 'Error: login failed for <email> with token=<redacted>');
		assert.equal(result.traceFrame, 'at /w/tests/e2e/a.spec.ts:3:1 password=<redacted>');
		assert.deepEqual(result.attachments, [{ name: 'screenshot', type: 'image/png' }]);
		const text = JSON.stringify(outcome);
		for (const secret of ['fixture-session-token', 'fixture-password', 'qa@example.com', 'abc-attachment']) {
			assert.ok(!text.includes(secret), `output contains ${secret}`);
		}
		await reader.readLocations(['allure-results']);
		assert.ok(
			reads.every((p) => p.endsWith('-result.json')),
			'only result files are opened',
		);
	});

	test('REQ-004 c7: valid JSON that is not an Allure result, and a file over the size cap, are named', async () => {
		const outcome = await new AllureResultsReader(fs, { maxResultBytes: 10 }).readEntries([
			{ name: 'big-result.json', bytes: encoder.encode('{"name":"a long title","status":"passed"}') },
		]);
		assert.deepEqual(outcome.unparsed, [{ path: 'big-result.json', reason: 'too large' }]);
		const shape = await new AllureResultsReader(fs).readEntries([
			{ name: 'arr-result.json', bytes: encoder.encode('[1,2]') },
			{ name: 'notes.txt', bytes: encoder.encode('ignored') },
		]);
		assert.deepEqual(shape, {
			results: [],
			unparsed: [{ path: 'arr-result.json', reason: 'not an Allure result' }],
			missing: [],
		});
	});

	test('REQ-004 c6: a folder of 1,000 result files costs one project-fs read per file, with no per-file stat', async () => {
		const body = encoder.encode(JSON.stringify(fixtureJson('10d997b1-02f2-4307-be97-0df08658fd02-result.json')));
		const names = Array.from({ length: 1000 }, (_, i) => `${String(i).padStart(4, '0')}-result.json`);
		const calls = { readText: 0, readBytes: 0, stat: 0, list: 0, walk: 0 };
		const countingFs: ProjectFs = {
			root: '/virtual',
			readText: async () => {
				calls.readText += 1;
				return '';
			},
			readBytes: async () => {
				calls.readBytes += 1;
				return body;
			},
			stat: async (p) => {
				calls.stat += 1;
				return { kind: p === 'r' ? 'directory' : 'file', size: body.byteLength, mtimeMs: 0 };
			},
			list: async () => {
				calls.list += 1;
				return names;
			},
			walk: async () => {
				calls.walk += 1;
				return { files: [], truncated: false };
			},
		};
		const outcome = await new AllureResultsReader(countingFs).readLocations(['r']);
		assert.equal(outcome.results.length, 1);
		assert.deepEqual(calls, { readText: 0, readBytes: 1000, stat: 1, list: 1, walk: 0 });
	});

	test('REQ-004 c7: a result file over the size cap, read from a folder, is named as too large', async () => {
		const outcome = await new AllureResultsReader(fs, { maxResultBytes: 1000 }).readLocations(['allure-results']);
		assert.equal(outcome.results.length, 0);
		assert.ok(outcome.unparsed.length >= 7);
		const reasons = new Map(outcome.unparsed.map((u) => [u.path, u.reason]));
		assert.equal(reasons.get('allure-results/10d997b1-02f2-4307-be97-0df08658fd02-result.json'), 'too large');
		assert.equal(reasons.get(MALFORMED), 'invalid JSON');
	});

	test('REQ-004 c6: reads run with at most 128 files in flight', async () => {
		let inFlight = 0;
		let peak = 0;
		const body = encoder.encode(JSON.stringify(fixtureJson('10d997b1-02f2-4307-be97-0df08658fd02-result.json')));
		const names = Array.from({ length: 300 }, (_, i) => `${String(i).padStart(3, '0')}-result.json`);
		const slowFs: ProjectFs = {
			root: '/virtual',
			readText: async () => '',
			readBytes: async () => {
				inFlight += 1;
				peak = Math.max(peak, inFlight);
				await new Promise((resolve) => setTimeout(resolve, 2));
				inFlight -= 1;
				return body;
			},
			stat: async (p) => ({ kind: p === 'r' ? 'directory' : 'file', size: body.byteLength, mtimeMs: 0 }),
			list: async () => names,
			walk: async () => ({ files: [], truncated: false }),
		};
		const outcome = await new AllureResultsReader(slowFs).readLocations(['r']);
		assert.equal(ALLURE_PARSE_CONCURRENCY, 128);
		assert.equal(peak, 128);
		assert.equal(outcome.results.length, 1, 'same (file, title) collapses to the newest');
	});

	test('REQ-004 c6: mapCapped keeps input order when calls finish out of order', async () => {
		const items = Array.from({ length: 300 }, (_, i) => i);
		let inFlight = 0;
		let peak = 0;
		const out = await mapCapped(items, ALLURE_PARSE_CONCURRENCY, async (i) => {
			inFlight += 1;
			peak = Math.max(peak, inFlight);
			// Earlier items in each batch wait longer, so calls finish out of input order.
			await new Promise((resolve) => setTimeout(resolve, 6 - (i % 7)));
			inFlight -= 1;
			return i * 2;
		});
		assert.deepEqual(
			out,
			items.map((i) => i * 2),
		);
		assert.equal(peak, ALLURE_PARSE_CONCURRENCY);
	});
});
