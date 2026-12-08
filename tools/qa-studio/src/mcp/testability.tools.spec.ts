/**
 * TASK-066, TASK-119: MCP tools qa_review_testability and qa_show_review (design §5.1, §6; REQ-001 c1, c2, c3, c5, c6,
 * c7; REQ-006 c5).
 */
import 'reflect-metadata';

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';

import type { Client } from '@modelcontextprotocol/client';
import { McpModule } from '@nestjs/mcp';
import { connectMcpClient } from '@nestjs/mcp/testing';
import { Test, type TestingModule } from '@nestjs/testing';

import { SessionStore } from '../application/session-store.ts';
import { TestabilityReviewService } from '../application/testability-review.service.ts';
import type { EventLogger } from '../common/logger.ts';
import { createRedactor } from '../domain/redaction.ts';
import { viewResourceUri } from './mcp-app.util.ts';
import { type PresentedResult, ResultPresenter } from './result-presenter.ts';
import {
	REVIEW_TESTABILITY_TOOL,
	ReviewTestabilityInputSchema,
	SHOW_REVIEW_TOOL,
	TESTABILITY_TEXT_MAX_BYTES,
	TESTABILITY_TOOL_DEPS,
	type TestabilityToolDeps,
	TestabilityTools,
} from './testability.tools.ts';

const STORY = [
	'# Story',
	'',
	'## Acceptance criteria',
	'',
	'- The user can log in with email and password.',
	'- The page loads fast.',
	'- The order total is shown.',
].join('\n');

const VERDICTS = [
	{ criterion: 'AC-1', verdict: 'verifiable' as const },
	{
		criterion: 'AC-2',
		verdict: 'not_verifiable' as const,
		reason: '"fast" has no bound',
		reason_category: 'unbounded_quantity' as const,
		rewrite: 'The page loads within 2 seconds at p95.',
	},
	{
		criterion: 'AC-3',
		verdict: 'partially_verifiable' as const,
		reason: 'no format given',
		rewrite: 'The order total is shown with two decimals and the currency.',
	},
];

function fakeDeps(): TestabilityToolDeps & { sessions: SessionStore } {
	let n = 0;
	const sessions = new SessionStore({ newId: () => `id-${++n}` });
	const logger: EventLogger = { event: () => {} };
	const presenter = new ResultPresenter({
		project: { root: '/work/shop', source: 'env' },
		sessions,
		redactor: createRedactor({ env: {} }),
		logger,
	});
	return { presenter, testability: new TestabilityReviewService(sessions), sessions };
}

const sc = (r: PresentedResult) => r.structuredContent;

describe('TestabilityTools (qa_review_testability handler)', () => {
	test('REQ-001 c1: text alone returns each criterion key once with the verdict scale', async () => {
		const tools = new TestabilityTools(fakeDeps());
		const r = await tools.reviewTestability({ text: STORY });
		assert.equal(r.isError, undefined);
		assert.equal(sc(r).outcome, 'ok');
		assert.equal(sc(r).stage, 'criteria');
		const criteria = sc(r).criteria as { key: string; text: string }[];
		assert.deepEqual(
			criteria.map((c) => c.key),
			['AC-1', 'AC-2', 'AC-3'],
		);
		assert.deepEqual(sc(r).scale, ['verifiable', 'partially_verifiable', 'not_verifiable']);
		assert.deepEqual(sc(r).rewrite_required_for, ['partially_verifiable', 'not_verifiable']);
		assert.match(r.content[0].text, /AC-2/);
		assert.match(r.content[0].text, /3 criteria/);
	});

	test('REQ-001 c1 / c2: text plus verdicts returns review rows (one verdict each, PO rewrites) in structuredContent', async () => {
		const deps = fakeDeps();
		const tools = new TestabilityTools(deps);
		const r = await tools.reviewTestability({ text: STORY, verdicts: VERDICTS });
		assert.equal(r.isError, undefined);
		assert.equal(sc(r).outcome, 'ok');
		assert.equal(sc(r).stage, 'review');
		const review = sc(r).review as { key: string; verdict: string; rewrite?: string; rewrite_for?: string }[];
		assert.deepEqual(
			review.map((row) => [row.key, row.verdict]),
			[
				['AC-1', 'verifiable'],
				['AC-2', 'not_verifiable'],
				['AC-3', 'partially_verifiable'],
			],
		);
		assert.equal(review[1]?.rewrite, 'The page loads within 2 seconds at p95.');
		assert.equal(review[1]?.rewrite_for, 'PO');
		assert.deepEqual(sc(r).counts, { verifiable: 1, partially_verifiable: 1, not_verifiable: 1 });
		const reviewId = sc(r).review_id as string;
		assert.equal(deps.testability.get(reviewId).items.length, 3);
		assert.match(r.content[0].text, /AC-2.*not_verifiable/);
		assert.match(r.content[0].text, /within 2 seconds/);
	});

	test('REQ-001 c7: the accepted review names qa_show_review and its review_id as the way to open the view', async () => {
		const tools = new TestabilityTools(fakeDeps());
		const r = await tools.reviewTestability({ text: STORY, verdicts: VERDICTS });
		const reviewId = sc(r).review_id as string;
		assert.ok(r.content[0].text.includes(`qa_show_review {review_id: "${reviewId}"}`), r.content[0].text);
	});

	test('REQ-001 c3: qa_show_review returns the accepted review with every verdict, rewrite and count', async () => {
		const tools = new TestabilityTools(fakeDeps());
		const accepted = await tools.reviewTestability({ text: STORY, verdicts: VERDICTS });
		const shown = await tools.showReview({ review_id: sc(accepted).review_id as string });
		assert.equal(shown.isError, undefined);
		assert.equal(sc(shown).outcome, 'ok');
		assert.equal(sc(shown).stage, 'review');
		assert.equal(sc(shown).review_id, sc(accepted).review_id);
		assert.deepEqual(sc(shown).review, sc(accepted).review);
		assert.deepEqual(sc(shown).counts, { verifiable: 1, partially_verifiable: 1, not_verifiable: 1 });
		assert.match(shown.content[0].text, /AC-2.*not_verifiable/);
		assert.match(shown.content[0].text, /Rewrite for the PO: The page loads within 2 seconds at p95\./);
		assert.doesNotMatch(shown.content[0].text, /qa_show_review/, 'the shown review does not ask to be shown again');
	});

	test('REQ-001 c3: qa_show_review can be called again for the same review', async () => {
		const tools = new TestabilityTools(fakeDeps());
		const accepted = await tools.reviewTestability({ text: STORY, verdicts: VERDICTS });
		const id = sc(accepted).review_id as string;
		const first = await tools.showReview({ review_id: id });
		const second = await tools.showReview({ review_id: id });
		assert.deepEqual(sc(second).review, sc(first).review);
	});

	test('REQ-001 c3: qa_show_review with an unknown or expired review is a RESULT_EXPIRED fault, not an empty view', async () => {
		const tools = new TestabilityTools(fakeDeps());
		const r = await tools.showReview({ review_id: 'no-such-review' });
		assert.equal(r.isError, true);
		assert.equal(sc(r).code, 'RESULT_EXPIRED');
		assert.equal(sc(r).review, undefined);
	});

	test('REQ-001 c7: a refused submission stores nothing to show', async () => {
		const deps = fakeDeps();
		const tools = new TestabilityTools(deps);
		const refused = await tools.reviewTestability({ text: STORY, verdicts: VERDICTS.slice(1) });
		assert.equal(sc(refused).code, 'REVIEW_INCOMPLETE');
		assert.equal(sc(refused).review_id, undefined);
	});

	test('REQ-001 c5: a text without criteria gives outcome empty (NO_CRITERIA) and no verdict, not isError', async () => {
		const tools = new TestabilityTools(fakeDeps());
		for (const args of [{ text: 'Just a paragraph, no list.' }, { text: 'No list here.', verdicts: VERDICTS }]) {
			const r = await tools.reviewTestability(args);
			assert.equal(r.isError, undefined);
			assert.equal(sc(r).outcome, 'empty');
			assert.equal(sc(r).code, 'NO_CRITERIA');
			assert.equal(sc(r).review, undefined);
			assert.equal(sc(r).criteria, undefined);
			assert.match(r.content[0].text, /Empty \(NO_CRITERIA\)/);
		}
	});

	test('REQ-001 c6 / REQ-006 c5: a review leaving out a criterion is a REVIEW_INCOMPLETE refusal result naming it', async () => {
		const deps = fakeDeps();
		const tools = new TestabilityTools(deps);
		const r = await tools.reviewTestability({ text: STORY, verdicts: VERDICTS.slice(0, 2) });
		assert.equal(r.isError, undefined);
		assert.equal(sc(r).outcome, 'refused');
		assert.equal(sc(r).code, 'REVIEW_INCOMPLETE');
		const named = sc(r).named as { kind: string; name: string }[];
		assert.ok(named.some((item) => item.name === 'AC-3'));
		assert.match(r.content[0].text, /AC-3/);
	});

	test('REQ-001 c6: a criterion judged twice is refused REVIEW_INCOMPLETE naming it', async () => {
		const tools = new TestabilityTools(fakeDeps());
		const r = await tools.reviewTestability({ text: STORY, verdicts: [...VERDICTS, VERDICTS[0]] });
		assert.equal(sc(r).outcome, 'refused');
		assert.equal(sc(r).code, 'REVIEW_INCOMPLETE');
		assert.ok((sc(r).named as { name: string }[]).some((item) => item.name === 'AC-1'));
	});

	test('REQ-001 c2 / REQ-006 c5: a not_verifiable verdict without rewrite is a REWRITE_MISSING refusal result', async () => {
		const tools = new TestabilityTools(fakeDeps());
		const verdicts = VERDICTS.map((v) => (v.criterion === 'AC-2' ? { ...v, rewrite: undefined } : v));
		const r = await tools.reviewTestability({ text: STORY, verdicts });
		assert.equal(r.isError, undefined);
		assert.equal(sc(r).outcome, 'refused');
		assert.equal(sc(r).code, 'REWRITE_MISSING');
		assert.ok((sc(r).named as { name: string }[]).some((item) => item.name === 'AC-2'));
	});

	test('REQ-001 c1: the input schema caps text at 200 KB (UTF-8 bytes) and requires a verdict from the scale', () => {
		assert.equal(TESTABILITY_TEXT_MAX_BYTES, 200 * 1024);
		assert.equal(
			ReviewTestabilityInputSchema.safeParse({ text: 'a'.repeat(TESTABILITY_TEXT_MAX_BYTES) }).success,
			true,
		);
		assert.equal(
			ReviewTestabilityInputSchema.safeParse({ text: 'a'.repeat(TESTABILITY_TEXT_MAX_BYTES + 1) }).success,
			false,
		);
		// 3-byte characters: under the character cap but over the byte cap.
		assert.equal(ReviewTestabilityInputSchema.safeParse({ text: '€'.repeat(70_000) }).success, false);
		assert.equal(
			ReviewTestabilityInputSchema.safeParse({ text: STORY, verdicts: [{ criterion: 'AC-1', verdict: 'maybe' }] })
				.success,
			false,
		);
	});
});

const BIG_N = 200;
const BIG_STORY = [
	'## Acceptance criteria',
	'',
	...Array.from(
		{ length: BIG_N },
		(_, i) => `- Criterion number ${i + 1} shows the order line with its price and tax.`,
	),
].join('\n');

/** The item names a text page lists (`- name` or `- name: detail`; continuation lines are indented). */
function namesOnPage(text: string): string[] {
	return text
		.split('\n')
		.filter((line) => line.startsWith('- '))
		.map((line) => {
			const body = line.slice(2);
			const colon = body.indexOf(': ');
			return colon === -1 ? body : body.slice(0, colon);
		});
}

/** Every page of a result: page 1 plus each page fetched as qa_next_page does. */
function allPages(deps: TestabilityToolDeps, first: PresentedResult): PresentedResult[] {
	const pages = [first];
	const count = first.structuredContent.pages as number;
	const resultId = first.structuredContent.result_id as string;
	for (let page = 2; page <= count; page++) pages.push(deps.presenter.nextPage(resultId, page));
	return pages;
}

describe('qa_review_testability paged structuredContent (ADR-006)', () => {
	test('REQ-001 c1 / REQ-006 c2: with 200 criteria each page carries exactly the criteria its text names', async () => {
		const deps = fakeDeps();
		const tools = new TestabilityTools(deps);
		const first = await tools.reviewTestability({ text: BIG_STORY });
		assert.equal(sc(first).outcome, 'ok');
		assert.ok((sc(first).pages as number) > 1, 'the result spans more than one page');
		const seen: string[] = [];
		for (const page of allPages(deps, first)) {
			const s = page.structuredContent;
			assert.equal(s.stage, 'criteria');
			assert.deepEqual(s.page_lists, { criteria: { total: BIG_N } });
			assert.deepEqual(s.scale, ['verifiable', 'partially_verifiable', 'not_verifiable']);
			assert.deepEqual(s.rewrite_required_for, ['partially_verifiable', 'not_verifiable']);
			const keys = (s.criteria as { key: string }[]).map((c) => c.key);
			assert.deepEqual(keys, namesOnPage(page.content[0].text));
			seen.push(...keys);
		}
		assert.equal(seen.length, BIG_N);
		assert.deepEqual([...seen].sort(), Array.from({ length: BIG_N }, (_, i) => `AC-${i + 1}`).sort());
	});

	test('REQ-001 c1 / REQ-006 c2: with 200 review rows each page carries exactly its rows, counts on every page', async () => {
		const deps = fakeDeps();
		const tools = new TestabilityTools(deps);
		const verdicts = Array.from({ length: BIG_N }, (_, i) => ({
			criterion: `AC-${i + 1}`,
			verdict: 'verifiable' as const,
		}));
		const first = await tools.reviewTestability({ text: BIG_STORY, verdicts });
		assert.equal(sc(first).outcome, 'ok');
		assert.ok((sc(first).pages as number) > 1, 'the result spans more than one page');
		const reviewId = sc(first).review_id;
		const seen: string[] = [];
		for (const page of allPages(deps, first)) {
			const s = page.structuredContent;
			assert.equal(s.stage, 'review');
			assert.equal(s.review_id, reviewId);
			assert.deepEqual(s.counts, { verifiable: BIG_N, partially_verifiable: 0, not_verifiable: 0 });
			assert.deepEqual(s.page_lists, { review: { total: BIG_N } });
			const rows = s.review as { key: string; verdict: string }[];
			assert.deepEqual(
				rows.map((row) => `${row.key} ${row.verdict}`),
				namesOnPage(page.content[0].text),
			);
			seen.push(...rows.map((row) => row.key));
		}
		assert.equal(seen.length, BIG_N);
		assert.equal(new Set(seen).size, BIG_N);
	});

	test('REQ-001 c1: a one-page result carries the full list and its page_lists total', async () => {
		const tools = new TestabilityTools(fakeDeps());
		const r = await tools.reviewTestability({ text: STORY, verdicts: VERDICTS });
		assert.equal(sc(r).pages, 1);
		assert.deepEqual(sc(r).page_lists, { review: { total: 3 } });
		assert.equal((sc(r).review as unknown[]).length, 3);
	});
});

describe('qa_review_testability over MCP', () => {
	let moduleRef: TestingModule;
	let client: Client;

	before(async () => {
		moduleRef = await Test.createTestingModule({
			imports: [McpModule.forRoot({ name: 'qa-studio-test', version: '0.0.0' })],
			providers: [TestabilityTools, { provide: TESTABILITY_TOOL_DEPS, useValue: fakeDeps() }],
		}).compile();
		await moduleRef.init();
		client = await connectMcpClient(moduleRef);
	});

	after(async () => {
		await client?.close();
		await moduleRef?.close();
	});

	test('REQ-001 (qa-studio-output-schema): qa_review_testability declares an object outputSchema with the result envelope', async () => {
		const { tools } = await client.listTools();
		for (const name of [REVIEW_TESTABILITY_TOOL, SHOW_REVIEW_TOOL]) {
			const schema = tools.find((t) => t.name === name)?.outputSchema;
			assert.equal(schema?.type, 'object', name);
			assert.ok(Object.keys(schema?.properties ?? {}).includes('outcome'), name);
		}
	});

	test('REQ-001 c7: tools/list advertises qa_review_testability with no view, so a host opens none while the review runs', async () => {
		// Until sess-qa-studio-489 this tool was linked to the Testability view, and a host opened the view for the
		// criteria to judge and for every refusal. The view now belongs to qa_show_review only.
		const { tools } = await client.listTools();
		const tool = tools.find((t) => t.name === REVIEW_TESTABILITY_TOOL);
		assert.ok(tool);
		const meta = (tool._meta ?? {}) as Record<string, unknown>;
		assert.equal(meta['ui'], undefined);
		assert.equal(meta['ui/resourceUri'], undefined);
		const props = (tool.inputSchema as { properties?: Record<string, unknown>; required?: string[] }).properties;
		assert.ok(props?.text);
		assert.ok(props?.verdicts);
		assert.deepEqual(tool.inputSchema.required, ['text']);
	});

	test('REQ-001 c3: tools/list advertises qa_show_review linked to the Testability view (model + app), taking a review_id', async () => {
		const { tools } = await client.listTools();
		const tool = tools.find((t) => t.name === SHOW_REVIEW_TOOL);
		assert.ok(tool);
		const meta = (tool._meta ?? {}) as { ui?: { resourceUri?: string; visibility?: string[] } } & Record<
			string,
			unknown
		>;
		assert.equal(meta.ui?.resourceUri, viewResourceUri('testability'));
		assert.equal(meta.ui?.visibility, undefined);
		assert.equal(meta['ui/resourceUri'], viewResourceUri('testability'));
		assert.deepEqual(tool.inputSchema.required, ['review_id']);
		assert.equal(tool.annotations?.readOnlyHint, true);
	});

	test('REQ-001 c3 / c7: over MCP the review runs with no view and qa_show_review then returns the findings', async () => {
		const ok = await client.callTool({ name: REVIEW_TESTABILITY_TOOL, arguments: { text: STORY, verdicts: VERDICTS } });
		const reviewId = (ok.structuredContent as { review_id?: string }).review_id;
		assert.ok(reviewId);
		const shown = await client.callTool({ name: SHOW_REVIEW_TOOL, arguments: { review_id: reviewId } });
		assert.equal(shown.isError ?? false, false);
		assert.equal((shown.structuredContent as { review?: unknown[] }).review?.length, 3);
	});

	test('REQ-001 c1 / c6: tools/call runs both steps and returns the refusal as a normal result', async () => {
		const first = await client.callTool({ name: REVIEW_TESTABILITY_TOOL, arguments: { text: STORY } });
		assert.equal(first.isError ?? false, false);
		assert.equal((first.structuredContent as { stage?: string }).stage, 'criteria');

		const refused = await client.callTool({
			name: REVIEW_TESTABILITY_TOOL,
			arguments: { text: STORY, verdicts: VERDICTS.slice(1) },
		});
		assert.equal(refused.isError ?? false, false);
		assert.equal((refused.structuredContent as { code?: string }).code, 'REVIEW_INCOMPLETE');

		const ok = await client.callTool({ name: REVIEW_TESTABILITY_TOOL, arguments: { text: STORY, verdicts: VERDICTS } });
		assert.equal(ok.isError ?? false, false);
		assert.equal((ok.structuredContent as { review?: unknown[] }).review?.length, 3);
	});

	test('REQ-001 c1: a text over 200 KB is rejected by the schema before the handler runs', async () => {
		const r = await client.callTool({
			name: REVIEW_TESTABILITY_TOOL,
			arguments: { text: 'a'.repeat(TESTABILITY_TEXT_MAX_BYTES + 1) },
		});
		assert.equal(r.isError, true);
	});
});
