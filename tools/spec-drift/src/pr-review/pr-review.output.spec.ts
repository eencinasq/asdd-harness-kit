/** spec-drift-apps REQ-005: what presentReview builds validates against the declared PR review output schemas. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PrReviewFileOutput, PrReviewMetricsOutput, PrReviewOutput, PrReviewSearchOutput } from './pr-review.output.ts';
import { presentReview } from './pr-review.presenter.ts';
import type { PrReviewView } from './pr-review.types.ts';

const view = {
	kind: 'pr-review',
	pr: 7,
	phase: 'reviewing',
	paths: { repoRoot: '/repo', project: 'demo', base: '/repo/.pr-review/7' },
	state: {
		pr: 7,
		repo: 'acme/demo',
		base: 'main',
		review_count: 1,
		current: { revision: 1, head_sha: 'abc', base_sha: 'def', date: '2026-12-04', published: false },
		history: [],
	},
	progress: {
		groups: [{ index: 0, label: 'src', status: 'active', findingCount: 0 }],
		findings: [],
		activeGroupIndex: 0,
		complete: false,
		doneCount: 0,
		totalCount: 2,
		verification: 'pending',
	},
	nextGroup: {
		index: 0,
		label: 'src',
		files: ['src/a.ts'],
		rightLinesByPath: { 'src/a.ts': [2, 3] },
		instruction: 'Review src/a.ts',
		ruleDocId: 'r',
		rulePattern: '**',
		ruleMarkdown: '# rules',
	},
	warnings: ['large diff'],
	message: 'Group 0 is active.',
} as unknown as PrReviewView;

test('spec-drift-apps REQ-005: the dashboard and loop forms of a review validate against PrReviewOutput', () => {
	for (const result of [
		presentReview(view),
		presentReview(view, { loop: true }),
		presentReview(view, { withRules: true }),
	]) {
		const parsed = PrReviewOutput.safeParse(result.structuredContent);
		assert.ok(parsed.success, parsed.success ? '' : parsed.error.message);
	}
});

test('spec-drift-apps REQ-005: a declined publish validates; a result without kind, pr or phase does not', () => {
	const declined = { kind: 'pr-review', pr: 7, phase: 'draft', published: false, message: 'Not published' };
	assert.ok(PrReviewOutput.safeParse(declined).success);
	assert.equal(PrReviewOutput.safeParse({ pr: 7, phase: 'draft' }).success, false);
	assert.equal(PrReviewOutput.safeParse({ kind: 'pr-review', pr: 7, phase: 'unknown' }).success, false);
});

test('spec-drift-apps REQ-005: text-only tools carry a typed structuredContent', () => {
	assert.ok(PrReviewFileOutput.safeParse({ kind: 'pr-review-file', pr: 7, path: 'a.ts', text: '1 x' }).success);
	assert.ok(PrReviewSearchOutput.safeParse({ kind: 'pr-review-search', pr: 7, pattern: 'x', text: '' }).success);
	assert.ok(PrReviewMetricsOutput.safeParse({ kind: 'pr-review-metrics', text: 'no reviews' }).success);
	assert.equal(PrReviewFileOutput.safeParse({ kind: 'pr-review-file', pr: 7, text: '' }).success, false);
});
