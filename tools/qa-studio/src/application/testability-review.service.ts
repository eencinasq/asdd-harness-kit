/**
 * A02 testability review service (design §5.1; REQ-001 c1, c2, c3, c5, c6). Application layer: depends on the domain and
 * the session store only.
 *
 * Two calls over the same text:
 * 1. `extract(text)`: the criteria keys (D02) and the verdict scale (D03) for the host model to judge, or outcome
 *    `empty` (`NO_CRITERIA`, c5) when the text has no list item.
 * 2. `submit(text, verdicts)`: re-extracts the same keys, validates the untrusted verdicts (D03) and keeps the review
 *    in the session store (kind `review`). A text without criteria again gives outcome `empty` and no verdict (c5).
 *    `REVIEW_INCOMPLETE` (c6) and `REWRITE_MISSING` (c2) are thrown as `QaRefusal`; the tool maps them with
 *    `toResult()` (design §3.3). Nothing is stored on a refusal.
 *
 * `show(reviewId)` reads a kept review back in the shape `submit` returned, for the tool that opens the Testability
 * view once the review is accepted (REQ-001 c3).
 */
import { type AcceptanceCriterion, requireCriteria } from '../domain/criteria.ts';
import { QaRefusal, type RefusalResult } from '../domain/errors.ts';
import {
	needsRewrite,
	type ReviewItem,
	TESTABILITY_VERDICTS,
	type TestabilityReview,
	type TestabilityVerdict,
	type VerdictCounts,
	validateReview,
} from '../domain/testability.ts';
import type { SessionStore } from './session-store.ts';

/** NO_CRITERIA as a result: no criterion was found, so no verdict is returned (REQ-001 c5). */
export type EmptyOutcome = RefusalResult & { readonly outcome: 'empty'; readonly code: 'NO_CRITERIA' };

export interface CriteriaOutcome {
	readonly outcome: 'criteria';
	readonly criteria: readonly AcceptanceCriterion[];
	readonly scale: readonly TestabilityVerdict[];
	/** Verdicts that need a `rewrite` for the PO and a `reason` (REQ-001 c2). */
	readonly rewrite_required_for: readonly TestabilityVerdict[];
}

/** A review row; `rewrite_for: 'PO'` marks the rewrite's addressee (REQ-001 c2). */
export interface ReviewRow extends ReviewItem {
	readonly rewrite_for?: 'PO';
}

export interface ReviewOutcome {
	readonly outcome: 'review';
	/** Session-store handle (kind `review`) of the kept review. */
	readonly review_id: string;
	readonly items: readonly ReviewRow[];
	readonly counts: VerdictCounts;
}

const SCALE: readonly TestabilityVerdict[] = Object.freeze([...TESTABILITY_VERDICTS]);
const REWRITE_REQUIRED: readonly TestabilityVerdict[] = Object.freeze(SCALE.filter(needsRewrite));

export class TestabilityReviewService {
	constructor(private readonly sessions: SessionStore) {}

	/** First call: the criteria to judge and the scale, or outcome `empty` (REQ-001 c1, c5). */
	extract(text: string): CriteriaOutcome | EmptyOutcome {
		const criteria = criteriaOrEmpty(text);
		if (!Array.isArray(criteria)) return criteria as EmptyOutcome;
		return Object.freeze({
			outcome: 'criteria',
			criteria,
			scale: SCALE,
			rewrite_required_for: REWRITE_REQUIRED,
		});
	}

	/**
	 * Second call: validates and keeps the review (REQ-001 c1, c2). Throws `QaRefusal` `REVIEW_INCOMPLETE` (c6) or
	 * `REWRITE_MISSING` (c2); returns outcome `empty` for a text without criteria (c5).
	 */
	submit(text: string, verdicts: unknown): ReviewOutcome | EmptyOutcome {
		const criteria = criteriaOrEmpty(text);
		if (!Array.isArray(criteria)) return criteria as EmptyOutcome;
		const review = validateReview(criteria as readonly AcceptanceCriterion[], verdicts);
		const reviewId = this.sessions.put<TestabilityReview>('review', review);
		return toOutcome(reviewId, review);
	}

	/** A kept review as `submit` returned it (REQ-001 c3); throws QaFault `RESULT_EXPIRED` like {@link get}. */
	show(reviewId: string): ReviewOutcome {
		return toOutcome(reviewId, this.get(reviewId));
	}

	/** A kept review; throws QaFault `RESULT_EXPIRED` for an expired or unknown handle. */
	get(reviewId: string): TestabilityReview {
		return this.sessions.get<TestabilityReview>('review', reviewId);
	}
}

function criteriaOrEmpty(text: string): readonly AcceptanceCriterion[] | EmptyOutcome {
	try {
		return requireCriteria(text);
	} catch (err) {
		if (err instanceof QaRefusal && err.code === 'NO_CRITERIA') return err.toResult() as EmptyOutcome;
		throw err;
	}
}

function toOutcome(reviewId: string, review: TestabilityReview): ReviewOutcome {
	return Object.freeze({
		outcome: 'review',
		review_id: reviewId,
		items: Object.freeze(review.items.map(toRow)),
		counts: review.counts,
	});
}

function toRow(item: ReviewItem): ReviewRow {
	return item.rewrite === undefined ? item : Object.freeze({ ...item, rewrite_for: 'PO' as const });
}
