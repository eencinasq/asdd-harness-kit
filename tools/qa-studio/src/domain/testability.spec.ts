import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { AcceptanceCriterion } from './criteria.ts';
import { extractCriteria } from './criteria.ts';
import { QaRefusal } from './errors.ts';
import {
	needsRewrite,
	REASON_CATEGORIES,
	type SubmittedVerdict,
	TESTABILITY_VERDICTS,
	validateReview,
} from './testability.ts';

const criteria: readonly AcceptanceCriterion[] = [
	{ key: 'AC-1', text: 'The user signs in with a valid password' },
	{ key: 'AC-2', text: 'The page loads fast' },
	{ key: 'AC-3', text: 'The system is user friendly' },
];

const complete: readonly SubmittedVerdict[] = [
	{ criterion: 'AC-1', verdict: 'verifiable', suggestion: 'Name the landing page' },
	{
		criterion: 'AC-2',
		verdict: 'partially_verifiable',
		reason: '"fast" has no bound',
		reason_category: 'unbounded_quantity',
		rewrite: 'The page shows its content within 2 s on the reference device',
	},
	{
		criterion: 'AC-3',
		verdict: 'not_verifiable',
		reason: '"user friendly" is not observable',
		rewrite: 'A first-time user completes checkout without help in under 3 minutes',
	},
];

function refusal(fn: () => unknown): QaRefusal {
	try {
		fn();
	} catch (error) {
		assert.ok(error instanceof QaRefusal, `expected QaRefusal, got ${String(error)}`);
		return error;
	}
	assert.fail('expected a refusal');
}

describe('D03 testability verdict scale (design §4.3, ADR-004)', () => {
	test('REQ-001 c2: the scale is verifiable | partially_verifiable | not_verifiable; the last two need a rewrite', () => {
		assert.deepEqual([...TESTABILITY_VERDICTS], ['verifiable', 'partially_verifiable', 'not_verifiable']);
		assert.equal(needsRewrite('verifiable'), false);
		assert.equal(needsRewrite('partially_verifiable'), true);
		assert.equal(needsRewrite('not_verifiable'), true);
		assert.deepEqual(
			[...REASON_CATEGORIES],
			['ambiguous_term', 'no_observable_outcome', 'unbounded_quantity', 'compound', 'external_dependency', 'other'],
		);
	});
});

describe('D03 review validation (design §4.3; REQ-001 c1, c2, c6)', () => {
	test('REQ-001 c1: a complete review is accepted with one verdict per criterion, in criterion order', () => {
		const shuffled = [complete[2], complete[0], complete[1]] as SubmittedVerdict[];
		const review = validateReview(criteria, shuffled);
		assert.deepEqual(
			review.items.map((item) => [item.key, item.text, item.verdict]),
			[
				['AC-1', 'The user signs in with a valid password', 'verifiable'],
				['AC-2', 'The page loads fast', 'partially_verifiable'],
				['AC-3', 'The system is user friendly', 'not_verifiable'],
			],
		);
		assert.equal(review.items[0]?.suggestion, 'Name the landing page');
		assert.equal(review.items[0]?.rewrite, undefined);
		assert.equal(review.items[1]?.rewrite, 'The page shows its content within 2 s on the reference device');
		assert.equal(review.items[1]?.reason_category, 'unbounded_quantity');
		assert.equal(review.items[2]?.reason, '"user friendly" is not observable');
		assert.deepEqual(review.counts, { verifiable: 1, partially_verifiable: 1, not_verifiable: 1 });
		assert.ok(Object.isFrozen(review) && Object.isFrozen(review.items));
	});

	test('REQ-001 c1: keys re-extracted from the same text validate the same review', () => {
		const text = '## Acceptance criteria\n- AC-7: totals include VAT\n- shown in EUR\n';
		const review = validateReview(extractCriteria(text), [
			{ criterion: 'AC-7', verdict: 'verifiable' },
			{ criterion: 'AC-2', verdict: 'verifiable' },
		]);
		assert.deepEqual(
			review.items.map((item) => item.key),
			['AC-7', 'AC-2'],
		);
	});

	test('REQ-001 c6: a criterion left out is refused with REVIEW_INCOMPLETE naming its key', () => {
		const error = refusal(() => validateReview(criteria, [complete[0], complete[2]] as SubmittedVerdict[]));
		assert.equal(error.code, 'REVIEW_INCOMPLETE');
		assert.deepEqual(
			error.named.map((item) => [item.kind, item.name]),
			[['criterion', 'AC-2']],
		);
		assert.match(error.named[0]?.detail ?? '', /no verdict/);
		assert.match(error.message, /AC-2/);
	});

	test('REQ-001 c6: a criterion judged twice is refused with REVIEW_INCOMPLETE naming its key', () => {
		const twice = [...complete, { criterion: 'AC-1', verdict: 'not_verifiable', reason: 'x', rewrite: 'y' }];
		const error = refusal(() => validateReview(criteria, twice));
		assert.equal(error.code, 'REVIEW_INCOMPLETE');
		assert.deepEqual(
			error.named.map((item) => [item.kind, item.name]),
			[['criterion', 'AC-1']],
		);
		assert.match(error.named[0]?.detail ?? '', /more than one verdict/);
	});

	test('REQ-001 c6: missing, duplicated and unknown keys are all named in one refusal', () => {
		const error = refusal(() =>
			validateReview(criteria, [
				complete[0],
				complete[0],
				{ criterion: 'AC-9', verdict: 'verifiable' },
				complete[2],
			] as SubmittedVerdict[]),
		);
		assert.equal(error.code, 'REVIEW_INCOMPLETE');
		assert.deepEqual(
			error.named.map((item) => item.name),
			['AC-1', 'AC-2', 'AC-9'],
		);
		assert.match(error.named[2]?.detail ?? '', /not a criterion of the supplied text/);
	});

	test('REQ-001 c6: a verdict off the scale gives its criterion no valid verdict', () => {
		const bad = [complete[0], complete[1], { criterion: 'AC-3', verdict: 'maybe' }] as unknown[];
		const error = refusal(() => validateReview(criteria, bad));
		assert.equal(error.code, 'REVIEW_INCOMPLETE');
		assert.deepEqual(
			error.named.map((item) => item.name),
			['AC-3'],
		);
		assert.match(error.named[0]?.detail ?? '', /verdict/);
	});

	test('REQ-001 c6: an empty or non-array submission names every criterion', () => {
		for (const input of [[], undefined, 'verifiable']) {
			const error = refusal(() => validateReview(criteria, input));
			assert.equal(error.code, 'REVIEW_INCOMPLETE');
			assert.deepEqual(
				error.named.map((item) => item.name),
				['AC-1', 'AC-2', 'AC-3'],
			);
		}
	});

	test('REQ-001 c2: a non-verifiable verdict without a rewrite is refused with REWRITE_MISSING naming the key', () => {
		const noRewrite = [complete[0], complete[1], { criterion: 'AC-3', verdict: 'not_verifiable', reason: 'vague' }];
		const error = refusal(() => validateReview(criteria, noRewrite));
		assert.equal(error.code, 'REWRITE_MISSING');
		assert.deepEqual(
			error.named.map((item) => [item.kind, item.name]),
			[['criterion', 'AC-3']],
		);
		assert.match(error.named[0]?.detail ?? '', /rewrite/);
	});

	test('REQ-001 c2: a partially_verifiable verdict without a reason is refused with REWRITE_MISSING', () => {
		const noReason = [
			complete[0],
			{ criterion: 'AC-2', verdict: 'partially_verifiable', rewrite: 'Loads in 2 s' },
			complete[2],
		];
		const error = refusal(() => validateReview(criteria, noReason));
		assert.equal(error.code, 'REWRITE_MISSING');
		assert.deepEqual(
			error.named.map((item) => item.name),
			['AC-2'],
		);
		assert.match(error.named[0]?.detail ?? '', /reason/);
	});

	test('REQ-001 c2: a rewrite equal to the original text (ignoring case and spacing) is refused', () => {
		const same = [
			complete[0],
			{ criterion: 'AC-2', verdict: 'partially_verifiable', reason: 'vague', rewrite: '  the page   LOADS fast ' },
			{ criterion: 'AC-3', verdict: 'not_verifiable', reason: 'vague', rewrite: '   ' },
		];
		const error = refusal(() => validateReview(criteria, same));
		assert.equal(error.code, 'REWRITE_MISSING');
		assert.deepEqual(
			error.named.map((item) => item.name),
			['AC-2', 'AC-3'],
		);
		assert.match(error.named[0]?.detail ?? '', /differ/);
	});

	test('REQ-001 c2: a verifiable verdict needs no rewrite and keeps a suggestion as a suggestion', () => {
		const review = validateReview(
			[criteria[0] as AcceptanceCriterion],
			[{ criterion: 'AC-1', verdict: 'verifiable', suggestion: 'Name the page' }],
		);
		assert.equal(review.items[0]?.rewrite, undefined);
		assert.equal(review.items[0]?.suggestion, 'Name the page');
	});

	test('REQ-001 c2: an unknown reason_category is dropped, not refused', () => {
		const odd = [complete[0], { ...complete[1], reason_category: 'weird' }, complete[2]];
		const review = validateReview(criteria, odd);
		assert.equal(review.items[1]?.reason_category, undefined);
	});
});
