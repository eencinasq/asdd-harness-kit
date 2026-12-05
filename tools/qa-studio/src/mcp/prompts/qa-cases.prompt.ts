import * as z from 'zod';

/** Arguments of the `qa-cases` prompt (design §6, C04). */
export const QaCasesArgs = z.object({
	criteria: z.string().trim().min(1).describe("The story's acceptance criteria, as Markdown or plain text"),
	requirement_ref: z
		.string()
		.trim()
		.min(1)
		.optional()
		.describe('Requirement reference the cases verify, e.g. PROJ-142 (asked for when absent)'),
});

export type QaCasesArgsInput = z.infer<typeof QaCasesArgs>;

/**
 * Builds the `qa-cases` message: the tool sequence of design §3.2, the case format of §4.3,
 * the reference resolution order of REQ-002 c8 and the four prompt rules (design §6).
 */
export function buildQaCasesPrompt({ criteria, requirement_ref }: QaCasesArgsInput): string {
	const ref = requirement_ref?.trim();
	const firstCall = ref
		? `Call qa_propose_cases with the criteria below as text and requirement_ref ${JSON.stringify(ref)}.`
		: 'Call qa_propose_cases with the criteria below as text. Pass no requirement reference of your own.';
	return `Propose test cases for a story's acceptance criteria with QA Studio.

Tool sequence:
1. ${firstCall}
2. If the result has needs_requirement_ref or the code REQUIREMENT_REF_REQUIRED, ask the engineer for the requirement reference and wait for the answer. Never invent one, and propose no test case until the engineer supplies it. Then call qa_propose_cases again with that requirement_ref.
3. The result lists the extracted criteria and the cases already approved for that reference. Write cases that cover the criteria and do not repeat an approved case. Call qa_propose_cases with the same text, the requirement_ref and your cases. On PROPOSAL_INVALID, fix the named field of the named case and resubmit.
4. QA Studio holds the cases in status \`proposed\` and writes nothing yet. The engineer edits and approves each case in the Cases view, or tells you which case to approve; then call qa_approve_case for it.

Where the requirement reference comes from (first match wins):
1. the requirement_ref argument of the tool;
2. a front matter line in the text: \`requirement_ref: <value>\` or \`Requirement-Ref: <value>\`;
3. a reference the harness adapter supplied (picked from qa_requirements);
4. otherwise QA Studio answers REQUIREMENT_REF_REQUIRED and you ask the engineer.
A reference is one safe path segment matching ^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$, e.g. PROJ-142 or checkout.REQ-004.

Each proposed case has these fields:
- title: one line naming the behavior checked;
- kind: exactly one kind, positive, negative or boundary;
- type: exactly one type, web or API;
- priority: high, medium or low;
- preconditions: text (may be empty);
- steps: a list of steps (non-empty);
- expected: the observable outcome (non-empty);
- credentials (optional): the names of the environment variables that hold any secret the case needs.
Cover each criterion with a positive case, and add negative and boundary cases where the criterion has invalid inputs or limits.

Rules:
- Never invent a requirement reference; ask the engineer.
- Never write files in the project; submit content to the QA Studio tools instead.
- Open only allowlisted origins.
- For credentials, use environment variable names only, never their values.

Acceptance criteria:
${criteria}`;
}

/** The `qa-cases` prompt definition as plain data; the MCP prompts provider (TASK-071) registers it. */
export const QA_CASES_PROMPT = {
	name: 'qa-cases',
	title: 'Propose test cases',
	description:
		'Propose typed positive, negative and boundary test cases for acceptance criteria, traced to a requirement reference, and approve them into qa/cases.',
	argsSchema: QaCasesArgs,
	build: buildQaCasesPrompt,
} as const;
