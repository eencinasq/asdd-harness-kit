/**
 * TASK-075: Coverage view (C09; REQ-005 c2, c4). Pure render functions under node:test, plus the contract with the
 * real `qa_coverage` tool output (real CoverageTools, real presenter, production service factory) on a temp copy of
 * the committed fixture project.
 */
import 'reflect-metadata';

import assert from 'node:assert/strict';
import { appendFile, cp, mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { NodeProjectFs } from '../../src/adapters/node-project-fs.ts';
import { parseYaml } from '../../src/adapters/yaml-codec.ts';
import { loadProjectContext } from '../../src/application/project-context.ts';
import { SessionStore } from '../../src/application/session-store.ts';
import { createRedactor } from '../../src/domain/redaction.ts';
import { CoverageTools, createCoverageService } from '../../src/mcp/coverage.tools.ts';
import { type PresentedResult, ResultPresenter } from '../../src/mcp/result-presenter.ts';
import { type DataModel, renderView, toViewModel } from '../shared/render.ts';
import { type CoveragePayload, coverageViewOf, isCoveragePayload, lastResultLabel, renderCoverage } from './render.ts';

const text = (value: string) => ({ type: 'text', text: value });

const countOf = (out: string, testid: string): number => out.split(`data-testid="${testid}"`).length - 1;

/** The `qa_coverage` structuredContent as design §6 and src/mcp/coverage.tools.ts build it, with the paging envelope. */
const coverage = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
	project: '/work/shop',
	result_id: 'r-1',
	page: 1,
	pages: 1,
	outcome: 'ok',
	requirement_ref: null,
	rows: [
		{
			requirementRef: 'PROJ-142',
			caseId: 'TC-001',
			caseTitle: 'Login succeeds',
			tests: [
				{
					path: 'tests/e2e/login.spec.ts',
					title: 'signs in',
					titlePath: ['login', 'signs in'],
					line: 8,
					lastResult: { status: 'passed', timeMs: Date.parse('2026-11-20T10:00:00Z') },
				},
				{
					path: 'api-tests/login.bru',
					title: 'login api',
					titlePath: ['login api'],
					line: 1,
					lastResult: { status: 'none' },
				},
			],
		},
		{
			requirementRef: 'PROJ-142',
			caseId: 'TC-002',
			caseTitle: 'Wrong password <b>',
			flaky: { marked_at: '2026-11-01', failure_group: 'timeouts' },
			tests: [
				{
					path: 'tests/e2e/login.spec.ts',
					title: 'rejects',
					titlePath: ['rejects'],
					line: 20,
					lastResult: { status: 'failed', timeMs: 1 },
				},
			],
		},
		{ requirementRef: 'PROJ-150', caseId: 'TC-003', caseTitle: 'Logout', tests: [] },
	],
	gaps: [{ requirementRef: 'PROJ-150', caseId: 'TC-003', caseTitle: 'Logout' }],
	orphans: [
		{ path: 'tests/e2e/cart.spec.ts', title: 'adds', titlePath: ['adds'], line: 3, caseIds: [] },
		{ path: 'tests/e2e/cart.spec.ts', title: 'removes', titlePath: ['removes'], line: 9, caseIds: ['TC-404'] },
	],
	counts: { approved: 3, automatedWithLink: 2, gaps: 1, orphans: 2, invalidFiles: 1 },
	invalid_cases: [
		{
			file: 'qa/cases/PROJ-142/TC-900.yaml',
			errors: [
				{
					file: 'qa/cases/PROJ-142/TC-900.yaml',
					field: 'title',
					problem: 'missing',
					message: 'qa/cases/PROJ-142/TC-900.yaml: field `title` is missing',
				},
			],
		},
	],
	results_note: null,
	warnings: [],
	unparsed_results: [],
	missing_locations: [],
	unreadable_tests: [],
	truncated: false,
	config_invalid_keys: [],
	...over,
});

const dataModel = (content: Record<string, unknown>): DataModel<CoveragePayload> => {
	const model = toViewModel({ content: [text('Coverage')], structuredContent: content }, isCoveragePayload);
	assert.equal(model.kind, 'data');
	return model as DataModel<CoveragePayload>;
};

describe('coverage view: payload', () => {
	test('accepts a qa_coverage payload and refuses unrelated content', () => {
		assert.equal(isCoveragePayload(coverage()), true);
		assert.equal(isCoveragePayload(coverage({ rows: [] })), true);
		assert.equal(isCoveragePayload({ groups: [], status: 'done' }), false);
		assert.equal(isCoveragePayload({ stage: 'criteria', criteria: [] }), false);
		assert.equal(isCoveragePayload({ rows: 'x', counts: {} }), false);
	});

	test('drops malformed rows, tests, gaps, orphans and invalid files without failing', () => {
		const view = coverageViewOf(
			coverage({
				rows: [null, 3, { caseId: 'TC-9' }, { requirementRef: 'R', caseId: 'TC-1', caseTitle: 'T', tests: [7, {}] }],
				gaps: [null, { caseId: 'TC-1' }],
				orphans: ['x', { title: 'no path' }],
				invalid_cases: [{ errors: [] }, { file: 'qa/cases/R/TC-2.yaml', errors: [null] }],
			}),
		);
		assert.equal(view.rows.length, 1);
		assert.equal(view.rows[0]?.tests.length, 0);
		assert.equal(view.gaps.length, 0);
		assert.equal(view.orphans.length, 0);
		assert.deepEqual(view.invalidCases, [{ file: 'qa/cases/R/TC-2.yaml', errors: [] }]);
	});
});

describe('coverage view: rows and gaps (REQ-005 c4)', () => {
	test('REQ-005 c4: one row per case: requirement reference, case, each test and its last result', () => {
		const out = renderCoverage(coverage()).html;
		assert.equal(countOf(out, 'coverage-row'), 3);
		assert.match(out, /data-testid="coverage-row" data-case-id="TC-001"/);
		assert.match(out, /data-testid="coverage-row-ref"[^>]*>PROJ-142</);
		assert.match(out, /data-testid="coverage-case-id"[^>]*>TC-001</);
		assert.match(out, /data-testid="coverage-case-title"[^>]*>Login succeeds</);
		assert.equal(countOf(out, 'coverage-test'), 3);
		assert.match(out, /data-testid="coverage-test-path"[^>]*>tests\/e2e\/login\.spec\.ts:8</);
		assert.match(out, /data-testid="coverage-test-title"[^>]*>login › signs in</);
		assert.match(out, /data-testid="coverage-last-result" data-status="passed"[^>]*>passed</);
		assert.match(out, /data-testid="coverage-result-time"[^>]*>2026-11-20T10:00:00\.000Z</);
		assert.match(out, /data-testid="coverage-last-result" data-status="failed"[^>]*>failed</);
		const order = [...out.matchAll(/data-testid="coverage-row" data-case-id="([^"]+)"/g)].map((m) => m[1]);
		assert.deepEqual(order, ['TC-001', 'TC-002', 'TC-003']);
	});

	test('REQ-005 c4: a case without a linked test is highlighted as a gap in its row and listed under gaps', () => {
		const out = renderCoverage(coverage()).html;
		assert.match(out, /class="row is-gap" data-testid="coverage-row" data-case-id="TC-003" data-gap="true"/);
		assert.equal(countOf(out, 'coverage-gap-label'), 1);
		assert.doesNotMatch(out, /data-case-id="TC-001" data-gap="true"/);
		assert.equal(countOf(out, 'coverage-gap'), 1);
		assert.match(out, /data-testid="coverage-gap" data-case-id="TC-003"[^>]*>.*PROJ-150.*TC-003.*Logout/);
	});

	test('REQ-005 c4: the counts header shows the counts of the whole result', () => {
		const out = renderCoverage(coverage()).html;
		assert.equal(countOf(out, 'coverage-count'), 5);
		for (const [key, value] of [
			['approved', 3],
			['automatedWithLink', 2],
			['gaps', 1],
			['orphans', 2],
			['invalidFiles', 1],
		] as const) {
			assert.match(out, new RegExp(`data-testid="coverage-count" data-count="${key}"><dt>[^<]+</dt><dd>${value}</dd>`));
		}
	});

	test('REQ-005 c4: orphan tests are listed with the case ids they name', () => {
		const out = renderCoverage(coverage()).html;
		assert.equal(countOf(out, 'coverage-orphan'), 2);
		assert.match(out, /data-testid="coverage-orphan-case-ids"[^>]*>TC-404</);
		assert.match(out, /tests\/e2e\/cart\.spec\.ts:3/);
	});

	test('REQ-005 c4: invalid case files are listed with each named field problem', () => {
		const out = renderCoverage(coverage()).html;
		assert.equal(countOf(out, 'coverage-invalid-case'), 1);
		assert.match(out, /data-testid="coverage-invalid-file"[^>]*>qa\/cases\/PROJ-142\/TC-900\.yaml</);
		assert.match(
			out,
			/data-testid="coverage-invalid-error"[^>]*>qa\/cases\/PROJ-142\/TC-900\.yaml: field `title` is missing</,
		);
	});

	test('REQ-005 c4: the flaky flag is shown on its row and does not exclude the case', () => {
		const out = renderCoverage(coverage()).html;
		assert.equal(countOf(out, 'coverage-flaky'), 1);
		assert.match(
			out,
			/data-case-id="TC-002"(?:(?!data-testid="coverage-row")[\s\S])*data-testid="coverage-flaky"[^>]*>flaky/,
		);
	});

	test('REQ-005 c4: empty lists say so; data is escaped', () => {
		const out = renderCoverage(
			coverage({ rows: [], gaps: [], orphans: [], invalid_cases: [], counts: undefined }),
		).html;
		assert.equal(countOf(out, 'coverage-rows-empty'), 1);
		assert.equal(countOf(out, 'coverage-gaps'), 0);
		assert.equal(countOf(out, 'coverage-orphans'), 0);
		assert.equal(countOf(out, 'coverage-invalid-cases'), 0);
		assert.match(renderCoverage(coverage()).html, /Wrong password &lt;b&gt;/);
	});

	test('REQ-005 c4: the shared renderView shows the rows of a qa_coverage tool result', () => {
		const model = toViewModel(
			{ content: [text('Coverage: 3 cases')], structuredContent: coverage() },
			isCoveragePayload,
		);
		assert.equal(model.kind, 'data');
		const out = renderView(model, renderCoverage).html;
		assert.equal(countOf(out, 'coverage-row'), 3);
		const fallback = toViewModel({ content: [text('Coverage: text only')] }, isCoveragePayload);
		assert.match(renderView(fallback, renderCoverage).html, /data-testid="view-summary">Coverage: text only/);
	});
});

describe('coverage view: last result none (REQ-005 c2, c10)', () => {
	test('REQ-005 c2: a test with no result shows its last result as none, without a time', () => {
		const out = renderCoverage(coverage()).html;
		assert.match(out, /data-testid="coverage-last-result" data-status="none"[^>]*>none</);
		assert.equal(countOf(out, 'coverage-result-time'), 2);
	});

	test('REQ-005 c2: a missing or malformed last result is shown as none', () => {
		assert.equal(lastResultLabel(undefined), 'none');
		assert.equal(lastResultLabel({}), 'none');
		assert.equal(lastResultLabel({ status: '' }), 'none');
		assert.equal(lastResultLabel({ status: 'none' }), 'none');
		assert.equal(lastResultLabel({ status: 'broken' }), 'broken');
		const out = renderCoverage(
			coverage({
				rows: [
					{
						requirementRef: 'R',
						caseId: 'TC-1',
						caseTitle: 'T',
						tests: [{ path: 'a.spec.ts', title: 'a', titlePath: ['a'], line: 1 }],
					},
				],
			}),
		).html;
		assert.match(out, /data-testid="coverage-last-result" data-status="none"[^>]*>none</);
	});

	test('REQ-005 c10: the results note is shown when no results location is configured', () => {
		const note = 'No results location is configured in qa/qa-studio.yaml; every last result is none.';
		assert.match(
			renderCoverage(coverage({ results_note: note })).html,
			/data-testid="coverage-results-note"[^>]*>No results location/,
		);
		assert.equal(countOf(renderCoverage(coverage()).html, 'coverage-results-note'), 0);
	});
});

describe('coverage view: paged results (ADR-006)', () => {
	test('renders the page slice; totals come from page_lists and counts are never filled from a slice', () => {
		const content = coverage({
			page: 2,
			pages: 3,
			result_id: 'r-9',
			rows: [{ requirementRef: 'PROJ-1', caseId: 'TC-050', caseTitle: 'Fifty', tests: [] }],
			gaps: [],
			orphans: [],
			invalid_cases: [],
			counts: { approved: 120, automatedWithLink: 100, gaps: 20, orphans: 4, invalidFiles: 0 },
			page_lists: { rows: { total: 120 }, gaps: { total: 20 }, orphans: { total: 4 }, invalid_cases: { total: 0 } },
		});
		const model = dataModel(content);
		const view = coverageViewOf(model.data, model);
		assert.deepEqual(view.lists.rows, { shown: 1, total: 120 });
		assert.deepEqual(view.lists.gaps, { shown: 0, total: 20 });
		assert.equal(view.counts?.approved, 120);
		const out = renderView(model, renderCoverage).html;
		assert.match(out, /data-testid="coverage-list-totals"[^>]*>Rows shown: 1 of 120/);
		assert.match(out, /data-count="approved"><dt>[^<]+<\/dt><dd>120</);
		assert.match(out, /data-testid="view-next-page-btn"/);
		assert.match(out, /Page 2 of 3/);
	});

	test('without counts in the payload, the header does not count a paged slice', () => {
		const model = dataModel(coverage({ pages: 2, counts: undefined, page_lists: { rows: { total: 9 } } }));
		const out = renderCoverage(model.data, model).html;
		assert.equal(countOf(out, 'coverage-count'), 0);
		assert.match(out, /Rows shown: 3 of 9/);
	});
});

// ---------------------------------------------------------------------------------------------------------------
// Contract with the real tool (src/mcp/coverage.tools.ts, TASK-068)
// ---------------------------------------------------------------------------------------------------------------

const FIXTURE = fileURLToPath(new URL('../../test/fixtures/project', import.meta.url));
const ALLURE = fileURLToPath(new URL('../../test/fixtures/results/allure-results', import.meta.url));
const tempRoots: string[] = [];

afterEach(async () => {
	await Promise.all(tempRoots.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

/** Real `CoverageTools` over a temp copy of the fixture project; `withResults` adds the Allure results location. */
async function realTools(withResults: boolean): Promise<CoverageTools> {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'qa-coverage-view-')));
	tempRoots.push(root);
	await cp(FIXTURE, root, { recursive: true });
	if (withResults) {
		await cp(ALLURE, join(root, 'allure-results'), { recursive: true });
		await appendFile(
			join(root, 'qa', 'qa-studio.yaml'),
			'\nresults_locations:\n  playwright_allure: [allure-results]\n',
		);
	}
	const project = { root, source: 'flag' } as const;
	const redactor = createRedactor({ env: {} });
	const fs = await NodeProjectFs.open(root);
	return new CoverageTools({
		presenter: new ResultPresenter({ project, sessions: new SessionStore(), redactor, logger: { event: () => {} } }),
		redactor,
		openContext: async () =>
			loadProjectContext({ project, fs, parseConfig: (src, source) => parseYaml(src, { source }) }),
		coverage: (context) => createCoverageService(fs, context, redactor),
	});
}

const sc = (r: PresentedResult): Record<string, unknown> => r.structuredContent;

interface RealRow {
	caseId: string;
	tests: { lastResult: { status: string } }[];
}

describe('coverage view on the real qa_coverage output', () => {
	test('REQ-005 c4: one coverage-row per row and one coverage-gap per gap of the real result', async () => {
		const result = await (await realTools(false)).coverage({});
		const payload = sc(result);
		assert.equal(isCoveragePayload(payload), true);
		const rows = payload['rows'] as RealRow[];
		const gaps = payload['gaps'] as unknown[];
		assert.ok(rows.length > 0, 'the fixture has approved cases');
		const out = renderView(toViewModel(result, isCoveragePayload), renderCoverage).html;
		assert.equal(countOf(out, 'coverage-row'), rows.length);
		assert.equal(countOf(out, 'coverage-gap'), gaps.length);
		assert.equal(countOf(out, 'coverage-gap-label'), rows.filter((r) => r.tests.length === 0).length);
		const counts = payload['counts'] as { approved: number };
		assert.match(out, new RegExp(`data-count="approved"><dt>[^<]+</dt><dd>${counts.approved}<`));
	});

	test('REQ-005 c2, c10: without a results location every last result is shown as none, with the note', async () => {
		const payload = sc(await (await realTools(false)).coverage({}));
		const tests = (payload['rows'] as RealRow[]).flatMap((r) => r.tests);
		assert.ok(tests.length > 0);
		const out = renderCoverage(payload).html;
		assert.equal(countOf(out, 'coverage-last-result'), tests.length);
		assert.equal((out.match(/data-testid="coverage-last-result" data-status="none"/g) ?? []).length, tests.length);
		assert.equal(countOf(out, 'coverage-results-note'), 1);
	});

	test('REQ-005 c2: with results, a test with a result shows it and the rest show none', async () => {
		const payload = sc(await (await realTools(true)).coverage({}));
		const tests = (payload['rows'] as RealRow[]).flatMap((r) => r.tests);
		const statuses = tests.map((t) => t.lastResult.status);
		assert.ok(statuses.includes('passed'), 'a fixture result reaches its row');
		const out = renderCoverage(payload).html;
		const shown = [...out.matchAll(/data-testid="coverage-last-result" data-status="([^"]+)"/g)].map((m) => m[1]);
		assert.deepEqual(shown, statuses);
		assert.equal(countOf(out, 'coverage-results-note'), 0);
	});
});
