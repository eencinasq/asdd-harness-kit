import * as z from 'zod';

/**
 * Output schemas of the PR review tools (spec-drift-apps REQ-005, the REQ-001 contract extended to pr_review_*).
 * Loose objects over the known fields, so an added field never turns a result into an error. A loop step carries only
 * kind, pr, phase and the progress (presenter `forLoop`); a dashboard result carries the review view without the diff.
 */

const PhaseOutput = z
	.enum(['prepared', 'reviewing', 'draft', 'needsConfirmation', 'published'])
	.describe('Where the review is: prepared → reviewing → draft (needsConfirmation) → published');

const GroupStatusOutput = z.looseObject({
	index: z.number(),
	label: z.string(),
	status: z.string(),
	findingCount: z.number(),
});

const ProgressOutput = z.looseObject({
	groups: z.array(GroupStatusOutput),
	activeGroupIndex: z.number().nullable(),
	complete: z.boolean().describe('Every group, the verification and the ticket step are done'),
	doneCount: z.number(),
	totalCount: z.number(),
	verification: z.enum(['pending', 'done']).optional(),
	requirements: z.enum(['pending', 'done']).optional(),
});

/** Every result built by presentReview, in its loop or dashboard form. */
export const PrReviewOutput = z.looseObject({
	kind: z.literal('pr-review'),
	pr: z.number(),
	phase: PhaseOutput,
	message: z.string().optional().describe('What happened and the next step (dashboard form)'),
	paths: z
		.looseObject({ repoRoot: z.string(), project: z.string(), base: z.string() })
		.optional()
		.describe('Where the review artifacts are'),
	state: z.looseObject({ pr: z.number(), repo: z.string(), base: z.string(), review_count: z.number() }).optional(),
	progress: ProgressOutput.optional(),
	nextGroup: z
		.looseObject({ index: z.number(), label: z.string(), files: z.array(z.string()) })
		.optional()
		.describe('The group to review next; pr_review_next_group hands out its diff and rules'),
	requirements: z
		.looseObject({ status: z.string() })
		.optional()
		.describe('Ticket criteria and their verification, when the review has a ticket'),
	architecture: z.looseObject({ status: z.string() }).optional(),
	reviewUrl: z.string().optional().describe('The pending GitHub review, once published'),
	warnings: z.array(z.string()).optional(),
	prompt: z.string().optional().describe('The review prompt (pr_review_start)'),
	published: z.boolean().optional().describe('false when the user declined creating the pending review'),
});

/** pr_review_read_file: an excerpt of one file at the PR head, with line numbers. */
export const PrReviewFileOutput = z.looseObject({
	kind: z.literal('pr-review-file'),
	pr: z.number(),
	path: z.string(),
	text: z.string().describe('The numbered excerpt, as in the text content'),
});

/** pr_review_search: git grep at the PR head. */
export const PrReviewSearchOutput = z.looseObject({
	kind: z.literal('pr-review-search'),
	pr: z.number(),
	pattern: z.string(),
	text: z.string().describe('path:line:text matches, as in the text content'),
});

/** pr_review_metrics: acceptance of drafted comments across published reviews. */
export const PrReviewMetricsOutput = z.looseObject({
	kind: z.literal('pr-review-metrics'),
	text: z.string().describe('The metrics summary, as in the text content'),
});
