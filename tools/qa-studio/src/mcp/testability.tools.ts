/**
 * C03 MCP tools `qa_review_testability` and `qa_show_review` (design §5.1, §6; REQ-001 c1, c2, c3, c5, c6, c7;
 * REQ-006 c5).
 *
 * `qa_review_testability`: two calls over the same text, both through A02 and the C06 presenter:
 * 1. `{text}`: the criteria keys and the verdict scale for the host model to judge (`stage: 'criteria'`).
 * 2. `{text, verdicts}`: the validated, stored review rows with rewrites for the PO (`stage: 'review'`).
 *
 * A text without criteria is outcome `empty` (`NO_CRITERIA`, c5). The service returns it as a value; the handler
 * rethrows it as a `QaRefusal` so the presenter renders it like `REVIEW_INCOMPLETE` (c6) and `REWRITE_MISSING` (c2):
 * a normal result, never `isError`.
 *
 * The view opens once, with the finished review (c3, c7; sess-qa-studio-489). A host opens a tool's linked view on
 * every call of that tool, so `qa_review_testability` is linked to none: the criteria to judge and the refusals are
 * work in progress, not something to show. `qa_show_review {review_id}` is the one tool linked to the Testability
 * view; it returns the stored review. Same split as spec-drift's PR review (work tools without a view,
 * `pr_review_status` with the dashboard; tools/spec-drift/src/pr-review/pr-review.tools.ts), re-implemented, nothing
 * imported (ADR-001). The `serve` host page picks the view itself, so its Testability tab is not affected.
 *
 * Paging (ADR-006): the criteria stage pages `criteria`, the review stage pages `review`; every item refs the element
 * it shows. Header data (stage, scale, rewrite_required_for, review_id, counts) is repeated on every page.
 */
import { Inject, Injectable } from '@nestjs/common';
import { Tool } from '@nestjs/mcp';
import * as z from 'zod';

import type {
	CriteriaOutcome,
	EmptyOutcome,
	ReviewOutcome,
	TestabilityReviewService,
} from '../application/testability-review.service.ts';
import { QaRefusal } from '../domain/errors.ts';
import { REASON_CATEGORIES, TESTABILITY_VERDICTS } from '../domain/testability.ts';
import { utf8ByteLength } from '../domain/text-summary.ts';
import { appToolMeta, viewResourceUri } from './mcp-app.util.ts';
import { QaReviewTestabilityOutput } from './output-schemas.ts';
import type { ItemRef, PresentedResult, ResultPresenter, SummaryItem, ToolOutput } from './result-presenter.ts';

export const REVIEW_TESTABILITY_TOOL = 'qa_review_testability';
export const SHOW_REVIEW_TOOL = 'qa_show_review';

/** Largest accepted `text`, in UTF-8 bytes (design §6: ≤ 200 KB). */
export const TESTABILITY_TEXT_MAX_BYTES = 200 * 1024;

const VerdictSchema = z.object({
	criterion: z.string().min(1).describe('Criterion key from the first call, e.g. AC-2.'),
	verdict: z.enum(TESTABILITY_VERDICTS),
	reason: z.string().optional().describe('Why; required for partially_verifiable and not_verifiable.'),
	reason_category: z.enum(REASON_CATEGORIES).optional(),
	rewrite: z
		.string()
		.optional()
		.describe('Testable rewrite for the PO; required for partially_verifiable and not_verifiable.'),
	suggestion: z.string().optional().describe('Optional improvement for a verifiable criterion.'),
});

export const ReviewTestabilityInputSchema = z.object({
	text: z
		.string()
		// Characters never outnumber UTF-8 bytes, so maxLength is a sound JSON Schema hint; the refine is the real cap.
		.max(TESTABILITY_TEXT_MAX_BYTES)
		.refine((value) => utf8ByteLength(value) <= TESTABILITY_TEXT_MAX_BYTES, {
			message: `text must be at most ${TESTABILITY_TEXT_MAX_BYTES} bytes (200 KB) of UTF-8`,
		})
		.describe("The story's acceptance criteria as Markdown or plain text (at most 200 KB)."),
	verdicts: z
		.array(VerdictSchema)
		.optional()
		.describe('Omit on the first call. On the second call: exactly one verdict per criterion key.'),
});

export type ReviewTestabilityInput = z.input<typeof ReviewTestabilityInputSchema>;

export const ShowReviewInputSchema = z.object({
	review_id: z.string().min(1).describe('The review_id of an accepted qa_review_testability {text, verdicts} result.'),
});

export type ShowReviewInput = z.input<typeof ShowReviewInputSchema>;

export interface TestabilityToolDeps {
	/** The one app-wide presenter. */
	readonly presenter: ResultPresenter;
	/** A02; needs only the app-wide session store, so one instance serves every call. */
	readonly testability: TestabilityReviewService;
}

export const TESTABILITY_TOOL_DEPS = Symbol('TESTABILITY_TOOL_DEPS');

function rethrowEmpty(outcome: EmptyOutcome): never {
	throw new QaRefusal(outcome.code, outcome.message, outcome.named);
}

function criteriaOutput(result: CriteriaOutcome): ToolOutput {
	const n = result.criteria.length;
	return {
		title: `Testability: ${n} ${n === 1 ? 'criterion' : 'criteria'} to judge; scale ${result.scale.join(', ')}; rewrite and reason required for ${result.rewrite_required_for.join(', ')}.`,
		items: result.criteria.map((c): SummaryItem => ({ name: c.key, detail: c.text })),
		itemRefs: result.criteria.map((_, index): ItemRef => ({ list: 'criteria', index })),
		pagedLists: ['criteria'],
		data: {
			stage: 'criteria',
			criteria: result.criteria.map((c) => ({ key: c.key, text: c.text })),
			scale: [...result.scale],
			rewrite_required_for: [...result.rewrite_required_for],
		},
	};
}

function reviewItem(row: ReviewOutcome['items'][number]): SummaryItem {
	const lines = [row.text];
	if (row.reason !== undefined) lines.push(`Reason: ${row.reason}`);
	if (row.rewrite !== undefined) lines.push(`Rewrite for the PO: ${row.rewrite}`);
	if (row.suggestion !== undefined) lines.push(`Suggestion: ${row.suggestion}`);
	return { name: `${row.key} ${row.verdict}`, detail: lines.join('\n') };
}

/**
 * The review payload. `accepted` is the result of the submitting call: it has no view, so its title tells the model how
 * to open one. The shown review carries the same rows without that note.
 */
function reviewOutput(result: ReviewOutcome, accepted: boolean): ToolOutput {
	const { counts } = result;
	const summary = `Testability review ${result.review_id}: ${counts.verifiable} verifiable, ${counts.partially_verifiable} partially_verifiable, ${counts.not_verifiable} not_verifiable.`;
	return {
		title: accepted
			? `${summary} Accepted. Call ${SHOW_REVIEW_TOOL} {review_id: "${result.review_id}"} once to open the Testability view with these findings.`
			: summary,
		items: result.items.map(reviewItem),
		itemRefs: result.items.map((_, index): ItemRef => ({ list: 'review', index })),
		pagedLists: ['review'],
		data: {
			stage: 'review',
			review_id: result.review_id,
			review: result.items.map((row) => ({ ...row })),
			counts: { ...counts },
		},
	};
}

@Injectable()
export class TestabilityTools {
	constructor(@Inject(TESTABILITY_TOOL_DEPS) private readonly deps: TestabilityToolDeps) {}

	@Tool({
		name: REVIEW_TESTABILITY_TOOL,
		title: 'Review testability',
		description:
			"Testability review of a story's acceptance criteria. It shows no view: run it to the end first. Call with {text} to get the criterion keys and the verdict scale; judge each criterion, then call again with {text, verdicts} (exactly one verdict per key; partially_verifiable and not_verifiable need a reason and a rewrite for the PO). A refusal names the criteria to fix: fix them and resubmit. Once the review is accepted, call qa_show_review {review_id} to open the Testability view with the findings.",
		inputSchema: ReviewTestabilityInputSchema,
		outputSchema: QaReviewTestabilityOutput,
		annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
	})
	reviewTestability(args: ReviewTestabilityInput): Promise<PresentedResult> {
		return this.deps.presenter.run(REVIEW_TESTABILITY_TOOL, () => {
			const { testability } = this.deps;
			if (args.verdicts === undefined) {
				const result = testability.extract(args.text);
				return result.outcome === 'empty' ? rethrowEmpty(result) : criteriaOutput(result);
			}
			const result = testability.submit(args.text, args.verdicts);
			return result.outcome === 'empty' ? rethrowEmpty(result) : reviewOutput(result, true);
		});
	}

	@Tool({
		name: SHOW_REVIEW_TOOL,
		title: 'Show testability review',
		description:
			'Opens the Testability view with a finished testability review: every criterion with its verdict, reason and rewrite for the PO, and the counts. Call it once, after qa_review_testability {text, verdicts} was accepted, with the review_id of that result. Not for a review still in progress or refused.',
		inputSchema: ShowReviewInputSchema,
		outputSchema: QaReviewTestabilityOutput,
		annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
		_meta: appToolMeta(viewResourceUri('testability')),
	})
	showReview(args: ShowReviewInput): Promise<PresentedResult> {
		return this.deps.presenter.run(SHOW_REVIEW_TOOL, () =>
			reviewOutput(this.deps.testability.show(args.review_id), false),
		);
	}
}
