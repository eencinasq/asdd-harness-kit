import 'reflect-metadata';

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { SessionStore } from '../../src/application/session-store.ts';
import { TestabilityReviewService } from '../../src/application/testability-review.service.ts';
import { createRedactor } from '../../src/domain/redaction.ts';
import { ResultPresenter } from '../../src/mcp/result-presenter.ts';
import { TestabilityTools } from '../../src/mcp/testability.tools.ts';
import { renderView, toViewModel } from '../shared/render.ts';
import { isTestabilityPayload, renderTestability, type TestabilityPayload, testabilityViewOf } from './render.ts';

const text = (value: string) => ({ type: 'text', text: value });

/**
 * A one-page review result in the ADR-006 contract shape: header data (`stage`, `review_id`, `scale`,
 * `rewrite_required_for`, `counts`), the paged list `review`, `page_lists`, and the paging envelope.
 */
const reviewResult = (overrides: Record<string, unknown> = {}) => ({
	content: [text('Project root: /work/shop (cwd)\nAC-1 verifiable\nAC-2 not_verifiable\nAC-3 partially_verifiable')],
	structuredContent: {
		stage: 'review',
		review_id: 'rv-1',
		scale: ['verifiable', 'partially_verifiable', 'not_verifiable'],
		rewrite_required_for: ['partially_verifiable', 'not_verifiable'],
		review: [
			{
				key: 'AC-1',
				text: 'The cart shows the total in EUR.',
				verdict: 'verifiable',
				suggestion: 'Name the rounding.',
			},
			{
				key: 'AC-2',
				text: 'Checkout is fast.',
				verdict: 'not_verifiable',
				reason: 'No bound on "fast".',
				reason_category: 'ambiguous_term',
				rewrite: 'Checkout completes within 2 s at p95.',
				rewrite_for: 'PO',
			},
			{
				key: 'AC-3',
				text: 'Errors are <b>shown</b>.',
				verdict: 'partially_verifiable',
				reason: 'Which errors?',
				rewrite: 'A declined card shows "Card declined".',
				rewrite_for: 'PO',
			},
		],
		counts: { verifiable: 1, partially_verifiable: 1, not_verifiable: 1 },
		page_lists: { review: { total: 3 } },
		project: { root: '/work/shop', source: 'cwd' },
		result_id: null,
		page: 1,
		pages: 1,
		outcome: 'ok',
		...overrides,
	},
});

const renderResult = (result: ReturnType<typeof reviewResult> | Record<string, unknown>): string =>
	renderView(toViewModel(result, isTestabilityPayload), renderTestability).html;

const count = (markup: string, needle: string): number => markup.split(needle).length - 1;

describe('testability view: review result', () => {
	test('REQ-001 c3: renders one criterion row per reviewed criterion, with its key, text and verdict', () => {
		const out = renderResult(reviewResult());
		assert.equal(count(out, 'data-testid="testability-criterion"'), 3, out);
		assert.equal(count(out, 'data-testid="testability-verdict"'), 3, out);
		for (const key of ['AC-1', 'AC-2', 'AC-3']) assert.ok(out.includes(`data-key="${key}"`), key);
		assert.ok(out.includes('data-verdict="not_verifiable"'), out);
		assert.ok(out.includes('Not verifiable'), out);
		assert.ok(out.includes('Partially verifiable'), out);
		assert.ok(out.includes('The cart shows the total in EUR.'), out);
	});

	test('REQ-001 c3: renders every rewrite addressed to the PO, with the reason', () => {
		const out = renderResult(reviewResult());
		assert.equal(count(out, 'data-testid="testability-rewrite"'), 2, out);
		assert.ok(out.includes('Checkout completes within 2 s at p95.'), out);
		assert.ok(out.includes('A declined card shows &quot;Card declined&quot;.'), out);
		assert.ok(out.includes('Rewrite for the PO'), out);
		assert.ok(out.includes('No bound on &quot;fast&quot;.'), out);
		assert.ok(out.includes('ambiguous term'), out);
		assert.ok(out.includes('data-testid="testability-suggestion"'), out);
	});

	test('REQ-001 c3: renders the counts by verdict', () => {
		const out = renderResult(reviewResult({ counts: { verifiable: 4, partially_verifiable: 0, not_verifiable: 2 } }));
		assert.equal(count(out, 'data-testid="testability-counts"'), 1, out);
		assert.match(out, /data-testid="testability-count" data-verdict="verifiable"[^>]*>[^<]*<strong>4<\/strong>/);
		assert.match(out, /data-testid="testability-count" data-verdict="not_verifiable"[^>]*>[^<]*<strong>2<\/strong>/);
	});

	test('REQ-001 c3: counts are derived from the rows when the result has none', () => {
		const view = testabilityViewOf(reviewResult({ counts: undefined }).structuredContent as TestabilityPayload);
		assert.deepEqual(view.counts, { verifiable: 1, partially_verifiable: 1, not_verifiable: 1 });
	});

	test('REQ-006 c1: criterion text is escaped, never markup', () => {
		const out = renderResult(reviewResult());
		assert.equal(out.includes('<b>shown</b>'), false, out);
		assert.ok(out.includes('&lt;b&gt;shown&lt;/b&gt;'), out);
	});

	test('REQ-006 c2: a paged result renders the pager after the criteria', () => {
		const out = renderResult(reviewResult({ result_id: 'res-9', page: 1, pages: 3 }));
		assert.ok(out.includes('data-testid="view-next-page-btn"'), out);
		assert.ok(out.indexOf('testability-criterion') < out.indexOf('view-pager'), out);
	});
});

/** Page `page` of a paged review result per ADR-006: header data on every page, only this page's `review` slice. */
const pagedReview = (page: number, rows: number, total: number) => ({
	content: [text(`Review rv-7, page ${page}`)],
	structuredContent: {
		stage: 'review',
		review_id: 'rv-7',
		scale: ['verifiable', 'partially_verifiable', 'not_verifiable'],
		rewrite_required_for: ['partially_verifiable', 'not_verifiable'],
		counts: { verifiable: 120, partially_verifiable: 50, not_verifiable: 30 },
		review: Array.from({ length: rows }, (_, i) => ({
			key: `AC-${(page - 1) * rows + i + 1}`,
			text: `Criterion ${(page - 1) * rows + i + 1}`,
			verdict: 'verifiable',
		})),
		page_lists: { review: { total } },
		project: { root: '/work/shop', source: 'cwd' },
		result_id: 'res-7',
		page,
		pages: 5,
		outcome: 'ok',
	},
});

describe('testability view: paged structuredContent (ADR-006)', () => {
	test('REQ-006 c2: page 2 renders exactly its 40 review rows, the total 200 from page_lists and the counts', () => {
		const out = renderResult(pagedReview(2, 40, 200));
		assert.equal(count(out, 'data-testid="testability-criterion"'), 40, out);
		assert.ok(out.includes('data-key="AC-41"'), out);
		assert.ok(out.includes('data-key="AC-80"'), out);
		assert.equal(out.includes('data-key="AC-1"'), false, out);
		assert.match(out, /data-testid="testability-shown"[^>]*>[^<]*<strong>40<\/strong>[^<]*<strong>200<\/strong>/);
		assert.match(out, /data-testid="testability-count" data-verdict="verifiable"[^>]*>[^<]*<strong>120<\/strong>/);
		assert.match(out, /data-testid="testability-count" data-verdict="not_verifiable"[^>]*>[^<]*<strong>30<\/strong>/);
		assert.ok(out.includes('Page 2 of 5'), out);
		assert.ok(out.includes('data-testid="view-next-page-btn"'), out);
	});

	test('REQ-006 c2: the criteria stage counts pending criteria from page_lists, not from the slice', () => {
		const out = renderResult({
			content: [text('AC-1')],
			structuredContent: {
				stage: 'criteria',
				criteria: [{ key: 'AC-51', text: 'Fifty-one' }],
				scale: ['verifiable', 'partially_verifiable', 'not_verifiable'],
				rewrite_required_for: ['partially_verifiable', 'not_verifiable'],
				page_lists: { criteria: { total: 60 } },
				project: null,
				result_id: 'res-8',
				page: 2,
				pages: 2,
				outcome: 'ok',
			},
		});
		assert.equal(count(out, 'data-testid="testability-criterion"'), 1, out);
		assert.match(out, /data-testid="testability-count" data-verdict="pending"[^>]*><strong>60<\/strong>/);
		assert.match(out, /data-testid="testability-shown"[^>]*>[^<]*<strong>1<\/strong>[^<]*<strong>60<\/strong>/);
	});

	test('REQ-006 c2: a one-page result without page_lists shows the slice length as the total', () => {
		const out = renderResult(reviewResult({ page_lists: undefined }));
		assert.match(out, /data-testid="testability-shown"[^>]*>[^<]*<strong>3<\/strong>[^<]*<strong>3<\/strong>/);
	});
});

describe('testability view: other results', () => {
	test('REQ-001 c3: the criteria call (no verdicts yet) lists the criteria as awaiting a verdict', () => {
		const out = renderResult({
			content: [text('AC-1\nAC-2')],
			structuredContent: {
				stage: 'criteria',
				criteria: [
					{ key: 'AC-1', text: 'One' },
					{ key: 'AC-2', text: 'Two' },
				],
				scale: ['verifiable', 'partially_verifiable', 'not_verifiable'],
				rewrite_required_for: ['partially_verifiable', 'not_verifiable'],
				page_lists: { criteria: { total: 2 } },
				project: null,
				result_id: null,
				page: 1,
				pages: 1,
				outcome: 'ok',
			},
		});
		assert.equal(count(out, 'data-testid="testability-criterion"'), 2, out);
		assert.equal(count(out, 'data-testid="testability-verdict" data-verdict="pending"'), 2, out);
		assert.equal(count(out, 'data-testid="testability-rewrite"'), 0, out);
	});

	test('REQ-006 c1: a payload that is not a testability result falls back to the text summary', () => {
		const out = renderResult({ content: [text('AC-1 verifiable')], structuredContent: { rows: [] } });
		assert.ok(out.includes('data-testid="view-summary"'), out);
		assert.ok(out.includes('AC-1 verifiable'), out);
	});

	test('the guard tolerates malformed rows by skipping them', () => {
		const out = renderResult(
			reviewResult({ review: [{ key: 'AC-1', text: 'ok', verdict: 'verifiable' }, 7, { text: 'no key' }] }),
		);
		assert.equal(count(out, 'data-testid="testability-criterion"'), 1, out);
	});

	test('the guard rejects a result without criteria rows', () => {
		assert.equal(isTestabilityPayload({ items: 'x' }), false);
		assert.equal(isTestabilityPayload({}), false);
		assert.equal(isTestabilityPayload({ items: [] }), true);
		assert.equal(isTestabilityPayload({ stage: 'review', review: [] }), true);
		assert.equal(isTestabilityPayload({ stage: 'review', criteria: [] }), false);
		assert.equal(isTestabilityPayload({ stage: 'criteria', criteria: [] }), true);
	});

	test('REQ-001 c5: a NO_CRITERIA result renders as the shared refusal, not as an empty table', () => {
		const out = renderResult({
			content: [text('No acceptance criteria found.')],
			structuredContent: { outcome: 'empty', code: 'NO_CRITERIA', message: 'No list item found.', named: [] },
		});
		assert.ok(out.includes('data-testid="view-refusal"'), out);
		assert.equal(out.includes('testability-criterion'), false, out);
	});

	test('an empty review shows an empty-state message', () => {
		const out = renderResult(reviewResult({ review: [], counts: undefined, page_lists: { review: { total: 0 } } }));
		assert.ok(out.includes('data-testid="testability-empty"'), out);
	});
});

describe('testability view: the real qa_review_testability output', () => {
	const STORY = [
		'## Acceptance criteria',
		'',
		'- The user can log in with email and password.',
		'- The page loads fast.',
		'- The order total is shown.',
	].join('\n');

	const realTool = () => {
		let n = 0;
		const sessions = new SessionStore({ newId: () => `id-${++n}` });
		const presenter = new ResultPresenter({
			project: { root: '/work/shop', source: 'env' },
			sessions,
			redactor: createRedactor({ env: {} }),
			logger: { event: () => {} },
		});
		return new TestabilityTools({ presenter, testability: new TestabilityReviewService(sessions) });
	};

	test('REQ-001 c3: the criteria stage renders a data view with one pending verdict per criterion', async () => {
		const result = await realTool().reviewTestability({ text: STORY });
		const model = toViewModel(result, isTestabilityPayload);
		assert.equal(model.kind, 'data');
		const out = renderView(model, renderTestability).html;
		assert.ok(out.includes('data-phase="criteria"'), out);
		assert.equal(count(out, 'data-testid="testability-verdict" data-verdict="pending"'), 3, out);
	});

	test('REQ-001 c3: the review stage renders a data view with verdict rows, rewrites for the PO and counts', async () => {
		const result = await realTool().reviewTestability({
			text: STORY,
			verdicts: [
				{ criterion: 'AC-1', verdict: 'verifiable' },
				{
					criterion: 'AC-2',
					verdict: 'not_verifiable',
					reason: '"fast" has no bound',
					reason_category: 'unbounded_quantity',
					rewrite: 'The page loads within 2 seconds at p95.',
				},
				{
					criterion: 'AC-3',
					verdict: 'partially_verifiable',
					reason: 'no format given',
					rewrite: 'The order total is shown with two decimals and the currency.',
				},
			],
		});
		const model = toViewModel(result, isTestabilityPayload);
		assert.equal(model.kind, 'data');
		const out = renderView(model, renderTestability).html;
		assert.ok(out.includes('data-phase="review"'), out);
		assert.equal(count(out, 'data-testid="testability-verdict"'), 3, out);
		assert.ok(out.includes('data-verdict="not_verifiable"'), out);
		assert.equal(count(out, 'data-testid="testability-rewrite"'), 2, out);
		assert.ok(out.includes('The page loads within 2 seconds at p95.'), out);
		assert.match(out, /data-testid="testability-count" data-verdict="verifiable"[^>]*>[^<]*<strong>1<\/strong>/);
	});
});
