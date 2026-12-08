import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { QaRefusal } from '../domain/errors.ts';
import type { TestabilityReview } from '../domain/testability.ts';
import { SessionStore } from './session-store.ts';
import { TestabilityReviewService } from './testability-review.service.ts';

const STORY = [
	'# Story',
	'',
	'## Acceptance criteria',
	'',
	'- The user can log in with email and password.',
	'- The page loads fast.',
	'- The order total is shown.',
].join('\n');

function setup() {
	let n = 0;
	const store = new SessionStore({ newId: () => `review-${++n}` });
	return { store, service: new TestabilityReviewService(store) };
}

const validVerdicts = [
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
];

function refusal(fn: () => unknown): QaRefusal {
	try {
		fn();
	} catch (err) {
		assert.ok(err instanceof QaRefusal, `expected QaRefusal, got ${String(err)}`);
		return err;
	}
	assert.fail('expected a refusal');
}

describe('TestabilityReviewService.extract', () => {
	test('REQ-001 c1: returns each criterion key once with the verdict scale', () => {
		const { service } = setup();
		const result = service.extract(STORY);
		assert.equal(result.outcome, 'criteria');
		if (result.outcome !== 'criteria') return;
		assert.deepEqual(
			result.criteria.map((c) => c.key),
			['AC-1', 'AC-2', 'AC-3'],
		);
		assert.deepEqual(result.scale, ['verifiable', 'partially_verifiable', 'not_verifiable']);
		assert.deepEqual(result.rewrite_required_for, ['partially_verifiable', 'not_verifiable']);
	});

	test('REQ-001 c5: text without a criterion returns outcome empty (NO_CRITERIA) and no verdict', () => {
		const { service, store } = setup();
		const result = service.extract('Just a paragraph, no list item.');
		assert.equal(result.outcome, 'empty');
		if (result.outcome !== 'empty') return;
		assert.equal(result.code, 'NO_CRITERIA');
		assert.ok(!('criteria' in result));
		assert.equal(store.size('review'), 0);
	});
});

describe('TestabilityReviewService.submit', () => {
	test('REQ-001 c1: stores a review with exactly one verdict per criterion', () => {
		const { service, store } = setup();
		const result = service.submit(STORY, validVerdicts);
		assert.equal(result.outcome, 'review');
		if (result.outcome !== 'review') return;
		assert.equal(result.review_id, 'review-1');
		assert.deepEqual(
			result.items.map((item) => [item.key, item.verdict]),
			[
				['AC-1', 'verifiable'],
				['AC-2', 'not_verifiable'],
				['AC-3', 'partially_verifiable'],
			],
		);
		assert.deepEqual(result.counts, { verifiable: 1, partially_verifiable: 1, not_verifiable: 1 });
		assert.equal(store.size('review'), 1);
		const stored = store.get<TestabilityReview>('review', result.review_id);
		assert.deepEqual(
			stored.items.map((item) => item.key),
			['AC-1', 'AC-2', 'AC-3'],
		);
		assert.deepEqual(service.get(result.review_id), stored);
	});

	test('REQ-001 c3: show returns the accepted review as it was returned on submit, for the view', () => {
		const { service } = setup();
		const result = service.submit(STORY, validVerdicts);
		assert.equal(result.outcome, 'review');
		if (result.outcome !== 'review') return;
		assert.deepEqual(service.show(result.review_id), result);
	});

	test('REQ-001 c3: show throws RESULT_EXPIRED for an unknown review', () => {
		const { service } = setup();
		assert.throws(
			() => service.show('no-such-review'),
			(error: unknown) => error instanceof Error && (error as { code?: string }).code === 'RESULT_EXPIRED',
		);
	});

	test('REQ-001 c2: not verifiable and partially verifiable rows carry a rewrite addressed to the PO', () => {
		const { service } = setup();
		const result = service.submit(STORY, validVerdicts);
		assert.equal(result.outcome, 'review');
		if (result.outcome !== 'review') return;
		const [ok, notOk, partial] = result.items;
		assert.equal(ok?.rewrite, undefined);
		assert.equal(ok?.rewrite_for, undefined);
		assert.equal(notOk?.rewrite, 'The page loads within 2 seconds at p95.');
		assert.equal(notOk?.rewrite_for, 'PO');
		assert.equal(partial?.rewrite, 'The order total is shown with two decimals and the currency.');
		assert.equal(partial?.rewrite_for, 'PO');
	});

	test('REQ-001 c2: a not_verifiable verdict without a rewrite is refused (REWRITE_MISSING) and nothing is stored', () => {
		const { service, store } = setup();
		const verdicts = validVerdicts.map((v) => (v.criterion === 'AC-2' ? { ...v, rewrite: undefined } : v));
		const err = refusal(() => service.submit(STORY, verdicts));
		assert.equal(err.code, 'REWRITE_MISSING');
		assert.deepEqual(
			err.named.map((item) => item.name),
			['AC-2'],
		);
		assert.equal(store.size('review'), 0);
	});

	test('REQ-001 c6: a review that leaves out a criterion is refused naming it, and nothing is stored', () => {
		const { service, store } = setup();
		const err = refusal(() => service.submit(STORY, validVerdicts.slice(0, 2)));
		assert.equal(err.code, 'REVIEW_INCOMPLETE');
		assert.equal(err.toResult().outcome, 'refused');
		assert.deepEqual(
			err.named.map((item) => item.name),
			['AC-3'],
		);
		assert.equal(store.size('review'), 0);
	});

	test('REQ-001 c6: a criterion judged twice is refused naming it', () => {
		const { service, store } = setup();
		const err = refusal(() => service.submit(STORY, [...validVerdicts, { criterion: 'AC-1', verdict: 'verifiable' }]));
		assert.equal(err.code, 'REVIEW_INCOMPLETE');
		assert.deepEqual(
			err.named.map((item) => [item.name, item.detail]),
			[['AC-1', 'more than one verdict']],
		);
		assert.equal(store.size('review'), 0);
	});

	test('REQ-001 c5: submitting verdicts for a text without criteria returns outcome empty and stores nothing', () => {
		const { service, store } = setup();
		const result = service.submit('No list here.', validVerdicts);
		assert.equal(result.outcome, 'empty');
		if (result.outcome !== 'empty') return;
		assert.equal(result.code, 'NO_CRITERIA');
		assert.equal(store.size('review'), 0);
	});
});
