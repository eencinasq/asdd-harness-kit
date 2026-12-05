import assert from 'node:assert/strict';
import {
	copyFileSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	rmSync,
	utimesSync,
	writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createRedactor } from '../domain/redaction.ts';
import type { InMemoryEntry, ResultsReadOutcome, TestResult } from '../ports/index.ts';
import { BrunoReportReader } from './bruno-report-reader.ts';
import { NodeProjectFs } from './node-project-fs.ts';

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), '../../test/fixtures/results/bruno');
const JSON_BYTES = readFileSync(join(FIXTURES, 'bruno.json'));
const XML_BYTES = readFileSync(join(FIXTURES, 'bruno-junit.xml'));

/** Synthetic sentinels the fixtures hold in request/response bodies and headers (fixture README). */
const SENTINELS = ['fixture-password', 'fixture-session-token', 'qa@example.com'];
/** Body, header and URL material that must never reach the output either. */
const DROPPED = ['content-type', 'keep-alive', 'anonymous', 'localhost:3000', '/api/login', 'ci-runner'];

const MTIME_JSON = Date.UTC(2026, 10, 26, 13, 42, 48);
const MTIME_XML = Date.UTC(2026, 10, 26, 13, 42, 49);

let base: string;

function put(rel: string, content: string | Uint8Array, mtimeMs?: number): void {
	const abs = join(base, rel);
	mkdirSync(dirname(abs), { recursive: true });
	writeFileSync(abs, content);
	if (mtimeMs !== undefined) utimesSync(abs, mtimeMs / 1000, mtimeMs / 1000);
}

async function reader(): Promise<BrunoReportReader> {
	return new BrunoReportReader(await NodeProjectFs.open(base));
}

function byTitle(outcome: ResultsReadOutcome, format: TestResult['format'], title: string): TestResult {
	const found = outcome.results.find((r) => r.format === format && r.title === title);
	assert.ok(found, `no ${format} result titled ${title}: ${JSON.stringify(outcome.results)}`);
	return found;
}

function assertNoBodies(outcome: ResultsReadOutcome): void {
	const text = JSON.stringify(outcome);
	for (const s of [...SENTINELS, ...DROPPED]) assert.ok(!text.includes(s), `output leaks ${s}`);
	assert.doesNotMatch(text, /"(headers|data|request|response|url|classname)"/);
}

before(() => {
	base = realpathSync(mkdtempSync(join(tmpdir(), 'qa-studio-bruno-reader-')));
	mkdirSync(join(base, 'reports'));
	copyFileSync(join(FIXTURES, 'bruno.json'), join(base, 'reports/bruno.json'));
	copyFileSync(join(FIXTURES, 'bruno-junit.xml'), join(base, 'reports/bruno-junit.xml'));
	utimesSync(join(base, 'reports/bruno.json'), MTIME_JSON / 1000, MTIME_JSON / 1000);
	utimesSync(join(base, 'reports/bruno-junit.xml'), MTIME_XML / 1000, MTIME_XML / 1000);
	// A truncated JUnit report and a truncated JSON report next to the good ones (REQ-004 c7).
	put('broken/bruno-junit.xml', XML_BYTES.subarray(0, 420));
	put('broken/bruno.json', JSON_BYTES.subarray(0, 300));
	put('broken/not-bruno.json', '{"name":"some other json"}');
});

after(() => {
	rmSync(base, { recursive: true, force: true });
});

describe('BrunoReportReader (AD03)', () => {
	test('REQ-004 c1: reads the failing assertion of session.bru from the Bruno JSON report', async () => {
		const outcome = await (await reader()).readLocations(['reports/bruno.json']);
		assert.deepEqual(outcome.unparsed, []);
		assert.deepEqual(outcome.missing, []);
		assert.equal(outcome.results.length, 2);

		const session = byTitle(outcome, 'bruno_json', 'session');
		assert.equal(session.framework, 'bruno');
		assert.equal(session.sourceFile, 'reports/bruno.json');
		assert.equal(session.testPath, 'session.bru');
		assert.equal(session.status, 'failed');
		assert.equal(session.message, 'expected 200 to equal 401');
		assert.equal(session.failingCheck, 'res.status eq 401');
		assert.deepEqual(session.tags, []);
		assert.deepEqual(session.attachments, []);

		const login = byTitle(outcome, 'bruno_json', 'login');
		assert.equal(login.testPath, 'login.bru');
		assert.equal(login.status, 'passed');
		assert.equal(login.message, undefined);
		assert.equal(login.failingCheck, undefined);
	});

	test('REQ-004 c1: reads the failing assertion of session.bru from the Bruno JUnit report', async () => {
		const outcome = await (await reader()).readLocations(['reports/bruno-junit.xml']);
		assert.deepEqual(outcome.unparsed, []);
		assert.equal(outcome.results.length, 2);

		const session = byTitle(outcome, 'bruno_junit', 'session');
		assert.equal(session.sourceFile, 'reports/bruno-junit.xml');
		assert.equal(session.testPath, 'session.bru');
		assert.equal(session.status, 'failed');
		assert.equal(session.message, 'expected 200 to equal 401');
		assert.equal(session.failingCheck, 'res.status eq 401');

		const login = byTitle(outcome, 'bruno_junit', 'login');
		assert.equal(login.status, 'passed');
		assert.equal(login.failingCheck, undefined);
	});

	test('REQ-004 c1: both formats give the same request file and failing check (ADR-005 location)', async () => {
		const outcome = await (await reader()).readLocations(['reports/bruno.json', 'reports/bruno-junit.xml']);
		const json = byTitle(outcome, 'bruno_json', 'session');
		const junit = byTitle(outcome, 'bruno_junit', 'session');
		assert.equal(json.testPath, junit.testPath);
		assert.equal(json.failingCheck, junit.failingCheck);
		assert.equal(json.message, junit.message);
	});

	test('REQ-005 c1: result time is the report mtime (newest by report mtime)', async () => {
		const outcome = await (await reader()).readLocations(['reports']);
		assert.equal(outcome.results.length, 4);
		for (const r of outcome.results) {
			assert.equal(r.timeSource, 'mtime');
			assert.equal(r.timeMs, r.format === 'bruno_json' ? MTIME_JSON : MTIME_XML);
		}
	});

	test('REQ-006 c8: request and response bodies, headers and URLs never reach the output', async () => {
		const outcome = await (await reader()).readLocations(['reports']);
		assert.equal(outcome.results.length, 4);
		assertNoBodies(outcome);
		const entries = await (await reader()).readEntries([
			{ name: 'bruno-report/bruno.json', bytes: JSON_BYTES },
			{ name: 'bruno-report/bruno-junit.xml', bytes: XML_BYTES },
		]);
		assert.equal(entries.results.length, 4);
		assertNoBodies(entries);
	});

	test('REQ-006 c8: messages and failing checks are masked through D10', async () => {
		const report = [
			{
				results: [
					{
						test: { filename: 'auth/me.bru' },
						request: { headers: { authorization: 'Bearer fixture-session-token' }, data: 'fixture-password' },
						response: { data: { email: 'qa@example.com' } },
						error: null,
						assertionResults: [
							{
								lhsExpr: 'res.body.email',
								rhsExpr: 'eq qa@example.com',
								status: 'fail',
								error: 'expected qa@example.com to equal x with token=fixture-session-token',
							},
						],
						testResults: [],
						suitename: 'auth/me',
					},
				],
			},
		];
		const outcome = await (await reader()).readEntries([
			{ name: 'bruno.json', bytes: new TextEncoder().encode(JSON.stringify(report)) },
		]);
		assert.equal(outcome.results.length, 1);
		const [r] = outcome.results;
		assert.equal(r?.testPath, 'auth/me.bru');
		assert.equal(r?.failingCheck, 'res.body.email eq <email>');
		assert.equal(r?.message, 'expected <email> to equal x with token=<redacted>');
		assertNoBodies(outcome);
	});

	test('REQ-006 c8: an injected redactor masks secret environment values', async () => {
		const fs = await NodeProjectFs.open(base);
		const redactor = createRedactor({ env: { API_PASSWORD: 'equal 401' } });
		const outcome = await new BrunoReportReader(fs, { redactor }).readLocations(['reports/bruno.json']);
		assert.equal(byTitle(outcome, 'bruno_json', 'session').message, 'expected 200 to <secret:API_PASSWORD>');
	});

	test('REQ-004 c1: a transport error fails the request with failingCheck "request"', async () => {
		const report = [
			{
				results: [
					{
						test: { filename: 'stock.bru' },
						error: 'connect ECONNREFUSED 127.0.0.1:4599\n    at TCPConnectWrap',
						assertionResults: [],
						testResults: [],
						suitename: 'stock',
					},
				],
			},
		];
		const outcome = await (await reader()).readEntries([
			{ name: 'r/bruno.json', bytes: new TextEncoder().encode(JSON.stringify(report)), mtimeMs: 5 },
		]);
		const [r] = outcome.results;
		assert.equal(r?.status, 'failed');
		assert.equal(r?.failingCheck, 'request');
		assert.equal(r?.message, 'connect ECONNREFUSED 127.0.0.1:4599');
		assert.equal(r?.timeMs, 5);
		assert.equal(r?.timeSource, 'mtime');
	});

	test('REQ-004 c1: a failing test script names the test as the failing check', async () => {
		const report = [
			{
				results: [
					{
						test: { filename: 'cart.bru' },
						error: null,
						assertionResults: [{ lhsExpr: 'res.status', rhsExpr: 'eq 200', status: 'pass' }],
						testResults: [{ description: 'cart has items', status: 'fail', error: 'expected 0 to be above 0' }],
						suitename: 'cart',
					},
				],
			},
		];
		const outcome = await (await reader()).readEntries([
			{ name: 'bruno.json', bytes: new TextEncoder().encode(JSON.stringify(report)) },
		]);
		const [r] = outcome.results;
		assert.equal(r?.failingCheck, 'cart has items');
		assert.equal(r?.message, 'expected 0 to be above 0');
		assert.equal(r?.timeSource, 'none');
		assert.equal(r?.timeMs, undefined);
	});

	test('REQ-004 c7: a truncated XML report is named in unparsed and the rest is read', async () => {
		const outcome = await (await reader()).readLocations(['broken/bruno-junit.xml', 'reports/bruno.json']);
		assert.deepEqual(outcome.unparsed, [{ path: 'broken/bruno-junit.xml', reason: 'invalid XML' }]);
		assert.equal(outcome.results.length, 2);
	});

	test('REQ-004 c7: a truncated JSON report and a non-Bruno JSON file are named in unparsed', async () => {
		const outcome = await (await reader()).readLocations(['broken/bruno.json', 'broken/not-bruno.json']);
		assert.deepEqual(outcome.unparsed, [
			{ path: 'broken/bruno.json', reason: 'invalid JSON' },
			{ path: 'broken/not-bruno.json', reason: 'not a Bruno report' },
		]);
		assert.deepEqual(outcome.results, []);
	});

	test('REQ-004 c7: a truncated in-memory entry is named in unparsed by its entry name', async () => {
		const entries: InMemoryEntry[] = [
			{ name: 'bruno-report/bruno-junit.xml', bytes: XML_BYTES.subarray(0, 420) },
			{ name: 'bruno-report/bruno.json', bytes: JSON_BYTES },
		];
		const outcome = await (await reader()).readEntries(entries);
		assert.deepEqual(outcome.unparsed, [{ path: 'bruno-report/bruno-junit.xml', reason: 'invalid XML' }]);
		assert.equal(outcome.results.length, 2);
		assert.equal(outcome.results[0]?.sourceFile, 'bruno-report/bruno.json');
	});

	test('REQ-004 c7: a report over the size cap is named in unparsed', async () => {
		const fs = await NodeProjectFs.open(base);
		const outcome = await new BrunoReportReader(fs, { maxBytes: 100 }).readLocations(['reports/bruno.json']);
		assert.deepEqual(outcome.unparsed, [{ path: 'reports/bruno.json', reason: 'too large' }]);
		const mem = await new BrunoReportReader(fs, { maxBytes: 100 }).readEntries([
			{ name: 'bruno.json', bytes: JSON_BYTES },
		]);
		assert.deepEqual(mem.unparsed, [{ path: 'bruno.json', reason: 'too large' }]);
	});

	test('REQ-004 c7: XML entities are not expanded (SEC-09)', async () => {
		const xml =
			'<?xml version="1.0"?><!DOCTYPE x [<!ENTITY boom "EXPANDED">]><testsuites><testsuite name="a">' +
			'<testcase name="res.status eq 1" status="fail"><failure message="&boom;"/></testcase></testsuite></testsuites>';
		const outcome = await (await reader()).readEntries([{ name: 'r.xml', bytes: new TextEncoder().encode(xml) }]);
		assert.ok(!JSON.stringify(outcome).includes('EXPANDED'));
	});

	test('REQ-005 c1: missing locations are named; entries it does not own are ignored', async () => {
		const outcome = await (await reader()).readLocations(['reports/nope.json', 'nowhere']);
		assert.deepEqual(outcome.missing, ['reports/nope.json', 'nowhere']);
		assert.deepEqual(outcome.results, []);
		const mem = await (await reader()).readEntries([
			{ name: 'allure-results/abc-result.json', bytes: new TextEncoder().encode('{"uuid":"abc"') },
			{ name: 'allure-results/executor.json', bytes: new TextEncoder().encode('{"name":"x"}') },
			{ name: 'trace.zip', bytes: new Uint8Array([1, 2, 3]) },
		]);
		assert.deepEqual(mem, { results: [], unparsed: [], missing: [] });
	});

	test('REQ-005 c1: framework is bruno', async () => {
		assert.equal((await reader()).framework, 'bruno');
	});
});
