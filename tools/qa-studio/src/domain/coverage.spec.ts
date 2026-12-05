import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { scanLinks } from './case-link.ts';
import {
	type CoverageResult,
	type CoverageTest,
	computeCoverage,
	type InvalidCaseFile,
	NO_RESULT,
} from './coverage.ts';
import { type TestCase, validateCaseFile } from './test-case.ts';

// The fixture project (test/fixtures/project), inlined: domain specs do no I/O.
const BASE = {
	requirement_ref: 'PROJ-142',
	priority: 'medium',
	preconditions: '',
	steps: ['Do the thing'],
	expected: 'The thing is done',
	status: 'approved',
};

const CASE_FILES: Record<string, Record<string, unknown>> = {
	'qa/cases/PROJ-142/TC-001.yaml': {
		...BASE,
		id: 'TC-001',
		title: 'Login succeeds with valid credentials',
		kind: 'positive',
		type: 'web',
	},
	'qa/cases/PROJ-142/TC-002.yaml': {
		...BASE,
		id: 'TC-002',
		title: 'Login rejects a wrong password',
		kind: 'negative',
		type: 'web',
		flaky: { marked_at: '2026-11-20', failure_group: 'FG-3f9a1c2e', note: 'Timeout 5000ms' },
	},
	'qa/cases/PROJ-142/TC-003.yaml': {
		...BASE,
		id: 'TC-003',
		title: 'Login API returns a session token',
		kind: 'positive',
		type: 'API',
	},
	'qa/cases/PROJ-142/TC-004.yaml': {
		...BASE,
		id: 'TC-004',
		title: 'Login locks the account after five wrong passwords',
		kind: 'boundary',
		type: 'web',
	},
	// Invalid: the required field `expected` is missing (REQ-005 c9).
	'qa/cases/PROJ-142/TC-900.yaml': {
		id: 'TC-900',
		title: 'Logout ends the session',
		requirement_ref: 'PROJ-142',
		kind: 'positive',
		type: 'web',
		priority: 'medium',
		preconditions: 'A signed-in session exists',
		steps: ['Open the account menu', 'Choose Log out'],
		status: 'approved',
	},
	// Valid, with an invalid `flaky` value: a warning, never an exclusion (CON-002).
	'qa/cases/PROJ-142/TC-901.yaml': {
		...BASE,
		id: 'TC-901',
		title: 'Session API rejects a missing token',
		kind: 'negative',
		type: 'API',
		flaky: { marked_at: 'yesterday' },
	},
};

const LOGIN_SPEC = `import { expect, test } from '@playwright/test';
test.describe('login', () => {
  test('signs in with valid credentials', { tag: '@TC-001' }, async ({ page }) => {});
  test('rejects a wrong password', { tag: '@TC-002' }, async ({ page }) => {});
  // Deliberate orphan: no case link tag.
  test('shows the forgot-password link', async ({ page }) => {});
});
`;
const LOGIN_BRU = `meta {
  name: login returns a session token
  type: http
  seq: 1
  tags: [TC-003]
}
`;
const SESSION_BRU = `meta {
  name: session endpoint rejects a missing token
  type: http
  seq: 2
  tags: [TC-901]
}
`;

function loadCases(): { cases: TestCase[]; invalid: InvalidCaseFile[] } {
	const cases: TestCase[] = [];
	const invalid: InvalidCaseFile[] = [];
	for (const [file, data] of Object.entries(CASE_FILES)) {
		const v = validateCaseFile(file, data);
		if (v.ok) cases.push(v.case);
		else invalid.push({ file: v.file, errors: v.errors });
	}
	return { cases, invalid };
}

function scanTests(): CoverageTest[] {
	const files: [string, string][] = [
		['tests/e2e/login.spec.ts', LOGIN_SPEC],
		['api-tests/login.bru', LOGIN_BRU],
		['api-tests/session.bru', SESSION_BRU],
	];
	return files.flatMap(([path, content]) => scanLinks(content).map((t) => ({ path, ...t })));
}

const RESULTS: CoverageResult[] = [
	{ testPath: 'tests/e2e/login.spec.ts', title: 'signs in with valid credentials', status: 'failed', timeMs: 1000 },
	{ testPath: 'tests/e2e/login.spec.ts', title: 'signs in with valid credentials', status: 'passed', timeMs: 2000 },
	{ testPath: 'tests/e2e/login.spec.ts', title: 'rejects a wrong password', status: 'passed', timeMs: 1500 },
	{ testPath: 'api-tests/login.bru', title: 'login returns a session token', status: 'passed', timeMs: 900 },
	// The orphan's result does not create a row.
	{ testPath: 'tests/e2e/login.spec.ts', title: 'shows the forgot-password link', status: 'passed', timeMs: 10 },
];

function fixtureCoverage() {
	const { cases, invalid } = loadCases();
	return computeCoverage({ cases, invalid, tests: scanTests(), results: RESULTS });
}

describe('D09 coverage', () => {
	test('REQ-005 c1: one row per approved case: requirement, case, linked tests and their newest result', () => {
		const report = fixtureCoverage();
		assert.deepEqual(
			report.rows.map((r) => r.caseId),
			['TC-001', 'TC-002', 'TC-003', 'TC-004', 'TC-901'],
		);
		const tc001 = report.rows[0];
		assert.equal(tc001?.requirementRef, 'PROJ-142');
		assert.equal(tc001?.caseTitle, 'Login succeeds with valid credentials');
		assert.deepEqual(tc001?.tests, [
			{
				path: 'tests/e2e/login.spec.ts',
				title: 'signs in with valid credentials',
				titlePath: ['login', 'signs in with valid credentials'],
				line: 3,
				lastResult: { status: 'passed', timeMs: 2000 },
			},
		]);
		assert.deepEqual(report.rows[2]?.tests[0]?.lastResult, { status: 'passed', timeMs: 900 });
	});

	test('REQ-005 c1: the newest result wins whatever the input order; a result without a time loses', () => {
		const { cases } = loadCases();
		const tests = scanTests();
		const key = { testPath: 'tests/e2e/login.spec.ts', title: 'signs in with valid credentials' };
		const report = computeCoverage({
			cases,
			invalid: [],
			tests,
			results: [
				{ ...key, status: 'passed', timeMs: 3000 },
				{ ...key, status: 'unknown' },
				{ ...key, status: 'failed', timeMs: 1000 },
			],
		});
		assert.deepEqual(report.rows[0]?.tests[0]?.lastResult, { status: 'passed', timeMs: 3000 });
	});

	test('REQ-005 c1: a result path written with ./ or backslashes matches the scanned test', () => {
		const { cases } = loadCases();
		const report = computeCoverage({
			cases,
			invalid: [],
			tests: scanTests(),
			results: [{ testPath: '.\\tests\\e2e\\login.spec.ts', title: 'rejects a wrong password', status: 'failed' }],
		});
		assert.deepEqual(report.rows[1]?.tests[0]?.lastResult, { status: 'failed' });
	});

	test('REQ-005 c2: a linked test with no result shows its last result as none', () => {
		const report = fixtureCoverage();
		const tc901 = report.rows.find((r) => r.caseId === 'TC-901');
		assert.equal(tc901?.tests.length, 1);
		assert.deepEqual(tc901?.tests[0]?.lastResult, NO_RESULT);
		assert.deepEqual(NO_RESULT, { status: 'none' });
	});

	test('REQ-005 c2: no results at all gives none for every linked test', () => {
		const { cases, invalid } = loadCases();
		const report = computeCoverage({ cases, invalid, tests: scanTests(), results: [] });
		for (const row of report.rows) for (const t of row.tests) assert.deepEqual(t.lastResult, NO_RESULT);
	});

	test('REQ-005 c3: an approved case with no linked test is a gap (TC-004)', () => {
		const report = fixtureCoverage();
		assert.deepEqual(report.gaps, [
			{
				requirementRef: 'PROJ-142',
				caseId: 'TC-004',
				caseTitle: 'Login locks the account after five wrong passwords',
			},
		]);
		assert.deepEqual(report.rows.find((r) => r.caseId === 'TC-004')?.tests, []);
	});

	test('REQ-005 c6: counts approved cases, those with a linked test, gaps, orphans and invalid files', () => {
		const report = fixtureCoverage();
		assert.deepEqual(report.counts, {
			approved: 5,
			automatedWithLink: 4,
			gaps: 1,
			orphans: 1,
			invalidFiles: 1,
		});
	});

	test('REQ-005 c6: an orphan is a test whose case link names no approved case', () => {
		const report = fixtureCoverage();
		assert.deepEqual(report.orphans, [
			{
				path: 'tests/e2e/login.spec.ts',
				title: 'shows the forgot-password link',
				titlePath: ['login', 'shows the forgot-password link'],
				line: 6,
				caseIds: [],
			},
		]);
		// A test linked only to an invalid (TC-900) or unknown case is an orphan; one also linked to an approved case is not.
		const { cases, invalid } = loadCases();
		const extra: CoverageTest[] = [
			{ path: 'tests/e2e/logout.spec.ts', title: 'logs out', titlePath: ['logs out'], line: 1, caseIds: ['TC-900'] },
			{ path: 'tests/e2e/x.spec.ts', title: 'mixed', titlePath: ['mixed'], line: 2, caseIds: ['TC-777', 'TC-004'] },
		];
		const more = computeCoverage({ cases, invalid, tests: [...scanTests(), ...extra], results: [] });
		assert.deepEqual(
			more.orphans.map((o) => [o.path, o.caseIds]),
			[
				['tests/e2e/login.spec.ts', []],
				['tests/e2e/logout.spec.ts', ['TC-900']],
			],
		);
		assert.equal(more.counts.orphans, 2);
		assert.deepEqual(more.gaps, []);
		assert.equal(more.counts.automatedWithLink, 5);
	});

	test('REQ-005 c9: an invalid case file is listed with its fields and left out of rows, gaps and counts', () => {
		const report = fixtureCoverage();
		assert.equal(
			report.rows.some((r) => r.caseId === 'TC-900'),
			false,
		);
		assert.deepEqual(
			report.invalidCases.map((i) => ({ file: i.file, fields: i.errors.map((e) => e.field) })),
			[{ file: 'qa/cases/PROJ-142/TC-900.yaml', fields: ['expected'] }],
		);
		assert.equal(report.counts.approved, 5);
	});

	test('REQ-005 c9: the flaky flag is shown on the row and never excludes the case', () => {
		const report = fixtureCoverage();
		const tc002 = report.rows.find((r) => r.caseId === 'TC-002');
		assert.deepEqual(tc002?.flaky, { marked_at: '2026-11-20', failure_group: 'FG-3f9a1c2e', note: 'Timeout 5000ms' });
		assert.equal(tc002?.tests.length, 1);
		const tc901 = report.rows.find((r) => r.caseId === 'TC-901');
		assert.ok(tc901);
		assert.equal(tc901.flaky, undefined);
	});

	test('REQ-005 c1: rows sort by requirement then case number; a test linking two cases appears in both rows', () => {
		const { cases } = loadCases();
		const other = { ...cases[0], id: 'TC-1000', requirement_ref: 'AAA-1' } as TestCase;
		const tc010 = { ...cases[0], id: 'TC-010' } as TestCase;
		const both: CoverageTest = {
			path: 'tests/e2e/both.spec.ts',
			title: 'both',
			titlePath: ['both'],
			line: 1,
			caseIds: ['TC-010', 'TC-1000'],
		};
		const report = computeCoverage({ cases: [tc010, ...cases, other], invalid: [], tests: [both], results: [] });
		assert.deepEqual(
			report.rows.map((r) => `${r.requirementRef}/${r.caseId}`),
			[
				'AAA-1/TC-1000',
				'PROJ-142/TC-001',
				'PROJ-142/TC-002',
				'PROJ-142/TC-003',
				'PROJ-142/TC-004',
				'PROJ-142/TC-010',
				'PROJ-142/TC-901',
			],
		);
		assert.equal(report.rows[0]?.tests[0]?.title, 'both');
		assert.equal(report.rows[5]?.tests[0]?.title, 'both');
	});

	test('REQ-005 c6: an empty project has zero counts and no rows', () => {
		const report = computeCoverage({ cases: [], invalid: [], tests: [], results: [] });
		assert.deepEqual(report, {
			rows: [],
			gaps: [],
			orphans: [],
			invalidCases: [],
			counts: { approved: 0, automatedWithLink: 0, gaps: 0, orphans: 0, invalidFiles: 0 },
		});
	});
});
