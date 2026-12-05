/**
 * C04 `qa-automate {case_id}` prompt text (design §3.2, §5.3, §5.4, §6; REQ-003 c1, c4, c13).
 *
 * Plain data only: no Nest decorator and no MCP SDK import. The prompts provider (TASK-099) registers it. The message
 * is a self-contained tool sequence, so a host without prompt support can paste it as a chat message (fallback S2).
 * QA Studio never runs tests: the host agent generates and runs them (Q-5, ADR-002 Mode A).
 */
import * as z from 'zod';

/** Where the host writes generated content before it submits it (S4 Mode A, ADR-002). */
export const QA_AUTOMATE_STAGING_FOLDER = '$TMPDIR/qa-studio/<change-key>/';

export const QaAutomateArgs = z.object({
	case_id: z
		.string()
		.trim()
		.regex(/^TC-\d{3,}$/)
		.describe('ID of the approved test case to automate, e.g. TC-008'),
});

export type QaAutomateArgsInput = z.infer<typeof QaAutomateArgs>;

/** Builds the `qa-automate` message: the tool sequence of design §3.2, the staging rule and the rules of §6. */
export function buildQaAutomateMessage({ case_id }: QaAutomateArgsInput): string {
	const id = JSON.stringify(case_id);
	return `Automate the approved test case ${case_id} with QA Studio. QA Studio never runs tests, generated code or any process; you, the host, generate the test and run it when needed.

Tool sequence:
1. Call \`qa_automate\` with case_id ${id}. For a web case, omit \`generator\` (it defaults to \`playwright-mcp\`, a generation brief). If the case is not approved (CASE_NOT_APPROVED) or the environment allowlist is empty (ENV_ALLOWLIST_EMPTY), tell the engineer what the result names and stop.
   - Mode \`generation_brief\` (web, default): write the Playwright test yourself with Playwright MCP from the brief (steps, suggested locators, allowlist).
   - Mode \`test_agents_directive\` (web, only when the engineer asks for generator \`test-agents\`; this option is not verified by the P0 spike): run Playwright Test Agents as directed. If this host has no Playwright Test Agents, call \`qa_automate\` again without \`generator\` and follow the generation brief instead.
   - Mode \`bruno_directive\` (API case): write the Bruno request yourself, with \`tags: [${case_id}]\` in its meta block.
2. Generate the test as the result directs. Tag a Playwright test \`@${case_id}\` and never put the requirement reference in it. Write generated files only into the staging folder \`${QA_AUTOMATE_STAGING_FOLDER}\` (or keep the content inline); never write in the project.
3. Call \`qa_submit_change\` with purpose \`automate\`, case_id ${id} and the files (path relative to the project, content from the staging folder). On a refusal (PATH_NOT_ALLOWED, HOST_NOT_ALLOWED, CASE_LINK_INVALID, REQUIREMENT_REF_IN_TEST, CREDENTIAL_LITERAL), fix what it names and submit again.
4. The engineer decides: show the change_id and the diff, and wait. QA Studio writes nothing until the engineer accepts.
5. Then call \`qa_resolve_change\` with the change_id and the engineer's decision, \`accept\` or \`reject\`. Report the written paths, or that nothing was written.

Rules:
- Never invent a requirement reference; use only what the engineer or the tools give you.
- Never write files in the project; write only into the staging folder and submit the content with \`qa_submit_change\`.
- Open only allowlisted origins: the environment allowlist that \`qa_automate\` returns.
- For credentials, use environment variable names only, never their values.`;
}

/** The `qa-automate` prompt definition, as plain data (registered by the MCP prompts provider). */
export const QA_AUTOMATE_PROMPT = {
	name: 'qa-automate',
	title: 'Automate a test case',
	description:
		'Generate a Playwright test or Bruno request for an approved test case, submit it as a reviewable change, and write it only when the engineer accepts.',
	argsSchema: QaAutomateArgs,
	build: buildQaAutomateMessage,
} as const;
