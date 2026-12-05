import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import * as z from 'zod';

import { SessionStore } from '../application/session-store.ts';
import type { EventLogger } from '../common/logger.ts';
import { QaRefusal } from '../domain/errors.ts';
import { createRedactor } from '../domain/redaction.ts';
import {
	QaApproveCaseOutput,
	QaAutomateOutput,
	QaCoverageOutput,
	QaEditProposedCaseOutput,
	QaNextPageOutput,
	QaProjectOutput,
	QaProposeCasesOutput,
	QaRequirementsOutput,
	QaResolveChangeOutput,
	QaReviewTestabilityOutput,
	QaSubmitChangeOutput,
	QaTriageActionOutput,
	QaTriageOutput,
	ResultEnvelope,
} from './output-schemas.ts';
import { type ItemRef, ResultPresenter, type SummaryItem, type ToolOutput } from './result-presenter.ts';

function presenter(): ResultPresenter {
	let ids = 0;
	const logger: EventLogger = { event: () => {} };
	return new ResultPresenter({
		project: { root: '/work/shop', source: 'env' },
		sessions: new SessionStore({ newId: () => `result-${++ids}` }),
		redactor: createRedactor({ env: {} }),
		logger,
	});
}

/** About 9 KB of summary items: always more than one 8 KB page. */
function manyItems(): SummaryItem[] {
	return Array.from({ length: 90 }, (_, i) => ({ name: `item ${i + 1}`, detail: 'x'.repeat(90) }));
}

const testCase = {
	id: 'TC-001',
	title: 'Login works',
	requirement_ref: 'PROJ-142',
	kind: 'positive',
	type: 'web',
	priority: 'high',
	preconditions: 'A user exists',
	steps: ['Open /login', 'Sign in'],
	expected: ['The dashboard opens'],
	status: 'approved',
	credentials: ['QA_USER'],
};
const { id: _id, ...caseFields } = testCase;
const proposed = { ...caseFields, key: 'P-1', status: 'proposed' };
const allowlist = {
	origins: ['https://staging.shop.test'],
	entries: [{ origin: 'https://staging.shop.test', source: 'config', reviewed: false }],
	unreviewed: ['https://staging.shop.test'],
};
const evidence = {
	message: 'expected 200, got 500',
	trace_frame: 'login.spec.ts:12',
	attachments: [{ name: 'trace' }],
};
const changeFile = { path: 'tests/login.spec.ts', action: 'create', diff: '+test()' };
const hostWarning = {
	path: 'tests/login.spec.ts',
	line: 3,
	reason: 'unreviewed_host',
	expression: 'https://x.test',
	message: 'unreviewed host https://x.test',
};

/** One realistic ok payload (the `data` a handler hands to the presenter) per tool, after design §6 and the handlers. */
const CASES: readonly { tool: string; schema: z.ZodType; data: Record<string, unknown> }[] = [
	{
		tool: 'qa_review_testability',
		schema: QaReviewTestabilityOutput,
		data: {
			stage: 'review',
			review_id: 'rev-1',
			review: [{ key: 'AC-1', text: 'Fast login', verdict: 'not_verifiable', reason: 'vague', rewrite: 'Under 2 s' }],
			counts: { verifiable: 0, partially_verifiable: 0, not_verifiable: 1 },
		},
	},
	{
		tool: 'qa_propose_cases',
		schema: QaProposeCasesOutput,
		data: {
			stage: 'proposed',
			requirement_ref: 'PROJ-142',
			requirement_ref_source: 'argument',
			criteria: [{ key: 'AC-1', text: 'Login works' }],
			approved_cases: [testCase],
			invalid_case_files: [
				{
					file: 'qa/cases/PROJ-142/TC-002.yaml',
					errors: [{ file: 'qa/cases/PROJ-142/TC-002.yaml', field: 'kind', problem: 'invalid', message: 'bad kind' }],
				},
			],
			proposal_id: 'prop-1',
			proposed: [proposed],
		},
	},
	{
		tool: 'qa_edit_proposed_case',
		schema: QaEditProposedCaseOutput,
		data: {
			stage: 'proposed',
			proposal_id: 'prop-1',
			requirement_ref: 'PROJ-142',
			case: proposed,
			proposed: [proposed],
		},
	},
	{
		tool: 'qa_approve_case',
		schema: QaApproveCaseOutput,
		data: {
			stage: 'approved',
			id: 'TC-001',
			path: 'qa/cases/PROJ-142/TC-001.yaml',
			requirement_ref: 'PROJ-142',
			case: testCase,
			proposal_id: 'prop-1',
			approved_key: 'P-1',
			proposed: [],
			proposal_open: false,
		},
	},
	{
		tool: 'qa_automate',
		schema: QaAutomateOutput,
		data: {
			mode: 'generation_brief',
			case: testCase,
			case_path: 'qa/cases/PROJ-142/TC-001.yaml',
			plan: { title: 'Login works', preconditions: ['A user exists'], steps: ['Open /login'], expected: ['Dashboard'] },
			allowlist,
			change_key: 'automate-TC-001',
			staging_rule: { folder: '.qa-studio/staging/automate-TC-001/', text: 'Write only there' },
			tag_rule: 'Tag the test @TC-001',
			credential_rule: 'Use environment variable names',
			target_location: 'tests',
			example_paths: ['tests/home.spec.ts'],
			conventions: { test_suffix: '.spec.ts', tag_style: 'title' },
			suggested_locators: [{ strategy: 'role', example: "getByRole('button')", note: 'prefer roles' }],
			directive: ['Open the allowlisted origin only'],
			warnings: [],
		},
	},
	{
		tool: 'qa_submit_change',
		schema: QaSubmitChangeOutput,
		data: {
			change_id: 'chg-1',
			purpose: 'automate',
			case_id: 'TC-001',
			files: [changeFile],
			warnings: [hostWarning],
			status: 'pending',
		},
	},
	{
		tool: 'qa_resolve_change',
		schema: QaResolveChangeOutput,
		data: { change_id: 'chg-1', status: 'accepted', written: ['tests/login.spec.ts'] },
	},
	{
		tool: 'qa_triage',
		schema: QaTriageOutput,
		data: {
			status: 'done',
			triage_id: 'tri-1',
			source: { kind: 'local', paths: ['allure-results'] },
			read_at: '2026-12-04T10:00:00.000Z',
			groups: [
				{
					group_id: 'G-1',
					label: 'Server error',
					label_source: 'default',
					default_label: 'Server error',
					kind: 'signature',
					classes: ['assertion'],
					signature: { failure_class: 'assertion', message: 'expected 200', location: 'login.spec.ts:12' },
					results: [
						{
							test: 'login > works',
							framework: 'playwright',
							test_path: 'tests/login.spec.ts',
							title: 'works',
							status: 'failed',
							case_link: 'TC-001',
							source_file: 'allure-results/1-result.json',
							evidence,
						},
					],
				},
			],
			unparsed: [{ path: 'allure-results/bad.json', reason: 'invalid JSON' }],
			missing: [],
			skipped: [],
			counts: { results: 3, failed: 1, groups: 1, unparsed: 1 },
		},
	},
	{
		tool: 'qa_triage_action',
		schema: QaTriageActionOutput,
		data: {
			action: 'mark_flaky',
			triage_id: 'tri-1',
			group_id: 'G-1',
			change_id: 'chg-2',
			purpose: 'mark_flaky',
			status: 'pending',
			files: [{ ...changeFile, action: 'modify' }],
			warnings: [hostWarning],
			marked: [{ case_id: 'TC-001', path: 'qa/cases/PROJ-142/TC-001.yaml' }],
			skipped: [{ code: 'NO_LINKED_RESULT', test: 'x', test_path: 'tests/x.spec.ts', reason: 'no case link' }],
			not_selected: [],
		},
	},
	{
		tool: 'qa_coverage',
		schema: QaCoverageOutput,
		data: {
			requirement_ref: null,
			rows: [
				{
					requirementRef: 'PROJ-142',
					caseId: 'TC-001',
					caseTitle: 'Login works',
					tests: [
						{
							path: 'tests/login.spec.ts',
							title: 'works',
							titlePath: ['works'],
							line: 3,
							lastResult: { status: 'none' },
						},
					],
				},
			],
			gaps: [{ requirementRef: 'PROJ-142', caseId: 'TC-002', caseTitle: 'Logout' }],
			orphans: [{ path: 'tests/x.spec.ts', title: 'x', titlePath: ['x'], line: 1, caseIds: [] }],
			counts: { approved: 2, automatedWithLink: 1, gaps: 1, orphans: 1, invalidFiles: 0 },
			invalid_cases: [],
			results_note: 'No results location is configured.',
			warnings: [],
			unparsed_results: [],
			missing_locations: [],
			unreadable_tests: [],
			truncated: false,
			config_invalid_keys: [],
		},
	},
	{
		tool: 'qa_project',
		schema: QaProjectOutput,
		data: {
			project: { root: '/work/shop', source: 'env' },
			config: { path: 'qa/qa-studio.yaml', status: 'present' },
			test_locations: {
				playwright: { origin: 'config', location: 'tests', source: 'qa-studio.yaml' },
				bruno: { origin: 'none' },
			},
			allowlist: { state: 'present', entries: allowlist.entries, unreviewed: allowlist.unreviewed },
			results_locations: { configured: false, playwright_allure: [], bruno: [], note: 'not configured' },
			harness_adapter: { available: true, references: 4 },
		},
	},
	{
		tool: 'qa_requirements',
		schema: QaRequirementsOutput,
		data: {
			available: true,
			references: [{ ref: 'checkout.REQ-001', title: 'Pay', criteria: [{ key: 'AC-1', text: 'Card is charged' }] }],
			unreadable: [],
		},
	},
];

function assertValid(schema: z.ZodType, value: unknown, label: string): void {
	const parsed = schema.safeParse(value);
	assert.ok(parsed.success, `${label}: ${parsed.success ? '' : z.prettifyError(parsed.error)}`);
}

describe('QA Studio output schemas (qa-studio-output-schema)', () => {
	test('REQ-001: every tool schema, qa_next_page included, is an object JSON Schema that names its fields', () => {
		for (const { tool, schema } of [...CASES, { tool: 'qa_next_page', schema: QaNextPageOutput }]) {
			const json = z.toJSONSchema(schema, { io: 'output' }) as { type?: string; properties?: object };
			assert.equal(json.type, 'object', tool);
			assert.ok(Object.keys(json.properties ?? {}).length > 0, tool);
		}
	});

	for (const { tool, schema, data } of CASES) {
		test(`REQ-002, REQ-003: ${tool} accepts a presenter-built ok result`, async () => {
			const result = await presenter().run(tool, () => ({ items: [{ name: 'one' }], data }));
			assert.equal(result.structuredContent.outcome, 'ok');
			assertValid(schema, result.structuredContent, tool);
		});

		test(`REQ-002: ${tool} accepts a refused result (envelope, code, named items only)`, async () => {
			const result = await presenter().run(tool, () => {
				throw new QaRefusal('PROPOSAL_INVALID', 'Case P-1 is invalid.', [
					{ kind: 'field', name: 'kind', detail: 'P-1' },
				]);
			});
			assert.equal(result.isError, undefined);
			assert.equal(result.structuredContent.outcome, 'refused');
			assertValid(schema, result.structuredContent, tool);
		});

		test(`REQ-002: ${tool} and qa_next_page accept page 2 of a paged result`, async () => {
			const p = presenter();
			const first = await p.run(tool, () => ({ items: manyItems(), data }));
			const resultId = first.structuredContent.result_id;
			assert.equal(typeof resultId, 'string');
			const second = p.nextPage(resultId as string, 2);
			assert.equal(second.isError, undefined);
			assert.equal(second.structuredContent.page, 2);
			assertValid(schema, second.structuredContent, tool);
			assertValid(QaNextPageOutput, second.structuredContent, `qa_next_page of ${tool}`);
		});

		test(`REQ-002: ${tool} rejects a result without the envelope`, () => {
			assert.equal(schema.safeParse(data).success, false);
		});
	}

	test('REQ-002: a page-2 slice of a paged list validates (qa_coverage rows split by item refs)', async () => {
		const coverage = CASES.find((c) => c.tool === 'qa_coverage');
		assert.ok(coverage);
		const row = (coverage.data.rows as Record<string, unknown>[])[0];
		const rows = Array.from({ length: 90 }, (_, i) => ({ ...row, caseId: `TC-${String(i + 1).padStart(3, '0')}` }));
		const output: ToolOutput = {
			items: manyItems(),
			itemRefs: rows.map((_, index): ItemRef => ({ list: 'rows', index })),
			pagedLists: ['rows'],
			data: { ...coverage.data, rows },
		};
		const p = presenter();
		const first = await p.run('qa_coverage', () => output);
		const second = p.nextPage(first.structuredContent.result_id as string, 2);
		assert.ok((second.structuredContent.rows as unknown[]).length < rows.length);
		assert.deepEqual(second.structuredContent.page_lists, { rows: { total: 90 } });
		assertValid(QaCoverageOutput, second.structuredContent, 'qa_coverage page 2');
	});

	test('REQ-002: a running qa_triage result and an empty (NO_CRITERIA) testability result validate', async () => {
		const running = await presenter().run('qa_triage', () => ({
			items: [{ name: 'run_id', detail: 'run-1' }],
			data: { status: 'running', run_id: 'run-1' },
			status: 'running',
		}));
		assert.equal(running.structuredContent.outcome, 'running');
		assertValid(QaTriageOutput, running.structuredContent, 'qa_triage running');

		const empty = await presenter().run('qa_review_testability', () => {
			throw new QaRefusal('NO_CRITERIA', 'No acceptance criteria found.');
		});
		assert.equal(empty.structuredContent.outcome, 'empty');
		assertValid(QaReviewTestabilityOutput, empty.structuredContent, 'qa_review_testability empty');
	});

	test('REQ-003: schemas are loose: an unknown payload field and an unknown nested field still validate', async () => {
		const result = await presenter().run('qa_resolve_change', () => ({
			items: [],
			data: { change_id: 'chg-1', status: 'rejected', written: [], added_later: { anything: true } },
		}));
		assertValid(QaResolveChangeOutput, result.structuredContent, 'qa_resolve_change');
		const nested = { ...result.structuredContent, project: { root: '/w', source: 'env', extra: 1 } };
		assertValid(ResultEnvelope, nested, 'envelope');
	});

	test('REQ-002: the envelope rejects a missing key and an unresolved project is null, not absent', async () => {
		const result = await presenter().run('qa_requirements', () => ({ items: [] }));
		const { page: _page, ...withoutPage } = result.structuredContent;
		assert.equal(ResultEnvelope.safeParse(withoutPage).success, false);
		const unresolved = await new ResultPresenter({
			project: undefined,
			sessions: new SessionStore({}),
			redactor: createRedactor({ env: {} }),
			logger: { event: () => {} },
		}).run('qa_requirements', () => ({ items: [] }));
		assert.equal(unresolved.structuredContent.project, null);
		assertValid(QaRequirementsOutput, unresolved.structuredContent, 'unresolved project');
	});
});
