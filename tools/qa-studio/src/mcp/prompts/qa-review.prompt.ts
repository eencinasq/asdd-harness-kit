/**
 * C04 `qa-review {criteria}` prompt text (design §3.2, §4.3, §6; REQ-001 c1, c2; REQ-006 c5).
 *
 * Plain data only: no Nest decorator and no MCP SDK import. The prompts provider (TASK-071) registers it. The message
 * is a self-contained tool sequence, so a host without prompt support can paste it as a chat message (fallback S2).
 */
import * as z from 'zod';

/** The testability review tool the prompt drives (design §6). */
export const QA_REVIEW_TOOL = 'qa_review_testability';

/** Testability verdict scale (design §4.3, ADR-004). */
export const QA_REVIEW_VERDICTS = ['verifiable', 'partially_verifiable', 'not_verifiable'] as const;

export const QaReviewArgs = z.object({
	criteria: z.string().trim().min(1).describe("The story's acceptance criteria, as Markdown or plain text"),
});

export type QaReviewArgsInput = z.infer<typeof QaReviewArgs>;

/** Builds the `qa-review` message: the tool sequence, the verdict format and the rules. */
export function buildQaReviewMessage({ criteria }: QaReviewArgsInput): string {
	const [verifiable, partially, notVerifiable] = QA_REVIEW_VERDICTS;
	return `Review the testability of every acceptance criterion in the story below.

1. Call \`${QA_REVIEW_TOOL}\` with {text} set to the story text exactly as given. It returns the criteria, each with its key. If the outcome is \`empty\` (NO_CRITERIA), tell the engineer no criterion was found and stop.
2. Judge each returned criterion. Give exactly one verdict per criterion key, never skip one and never repeat one. Verdict scale:
   - \`${verifiable}\`: a test can observe the outcome as written. It may carry an optional \`suggestion\` (shown as a suggestion, not a rewrite).
   - \`${partially}\`: part of the outcome is observable, part is vague or unbounded.
   - \`${notVerifiable}\`: no test can decide pass or fail as written.
   Rewrite rule: \`${partially}\` and \`${notVerifiable}\` need a \`rewrite\` of the criterion, addressed to the PO and different from the original text, and a \`reason\`. Optional \`reason_category\`: ambiguous_term, no_observable_outcome, unbounded_quantity, compound, external_dependency or other.
3. Call \`${QA_REVIEW_TOOL}\` with {text, verdicts}: the same text, and verdicts as [{criterion, verdict, reason?, reason_category?, rewrite?, suggestion?}], where criterion is the key from step 1.
4. If the result is refused (REVIEW_INCOMPLETE or REWRITE_MISSING), fix only the named criteria and resubmit as in step 3. A refusal is not an error: it names what to fix.
5. Call \`qa_show_review\` with {review_id} from the accepted result, once. It opens the Testability view with the findings. Do not call \`qa_show_review\` before the review is accepted. Then summarize the counts by verdict and list the rewrites for the PO.

Rules:
- Never invent a requirement reference; use only what the engineer or the tools give you.
- Never write files in the project; submit content through the tools instead.
- Open only allowlisted origins.
- For credentials, use environment variable names only, never their values.

Story:
${criteria}`;
}

/** The `qa-review` prompt definition, as plain data (registered by the MCP prompts provider). */
export const QA_REVIEW_PROMPT = {
	name: 'qa-review',
	title: 'QA testability review',
	description:
		'Give each acceptance criterion of a story one testability verdict, with a rewrite for the PO where it is not verifiable.',
	argsSchema: QaReviewArgs,
	build: buildQaReviewMessage,
} as const;
