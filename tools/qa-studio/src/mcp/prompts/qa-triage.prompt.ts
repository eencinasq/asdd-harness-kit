/**
 * C04 `qa-triage {source?}` prompt text (design §3.2, §5.5, §6; REQ-004 c1, c5).
 *
 * Plain data only: no Nest decorator and no MCP SDK import. The prompts provider (TASK-099) registers it. The message
 * is a self-contained tool sequence, so a host without prompt support can paste it as a chat message (fallback S2).
 * QA Studio never runs tests: it reads results the host or CI produced.
 */
import * as z from 'zod';

/** The triage read tool: reads, polls a `run_id`, sets labels (design §6). */
export const QA_TRIAGE_TOOL = 'qa_triage';
/** The per-group action tool (design §6). */
export const QA_TRIAGE_ACTION_TOOL = 'qa_triage_action';
/** The tool the host submits a fix-test edit through (design §6, S4 Mode A). */
export const QA_TRIAGE_SUBMIT_TOOL = 'qa_submit_change';

/** Actions of `qa_triage_action` (design §6). */
export const QA_TRIAGE_ACTIONS = ['fix_test', 'report_bug', 'mark_flaky'] as const;

export const QaTriageArgs = z.object({
	source: z
		.string()
		.trim()
		.min(1)
		.optional()
		.describe(
			'Results to triage: a relative local path, a GitHub Actions run URL or owner/repo#run_id (configured local results when omitted)',
		),
});

export type QaTriageArgsInput = z.infer<typeof QaTriageArgs>;

/** `qa_triage {source}` shape of design §6: either `paths` or `github_run`. */
export type TriageSourceArgument = { paths: string[] } | { github_run: string };

const GITHUB_RUN_URL = /^https:\/\/github\.com\/[^/\s]+\/[^/\s]+\/actions\/runs\/\d+/;
const GITHUB_RUN_REF = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+#\d+$/;

/** Maps the prompt's free-text source to the `qa_triage` source argument; undefined means configured local results. */
export function triageSourceArgument(source: string | undefined): TriageSourceArgument | undefined {
	const value = source?.trim();
	if (!value) return undefined;
	if (GITHUB_RUN_URL.test(value) || GITHUB_RUN_REF.test(value)) return { github_run: value };
	return { paths: [value] };
}

/** Builds the `qa-triage` message: the tool sequence, the polling instruction, the actions and the rules. */
export function buildQaTriageMessage({ source }: QaTriageArgsInput): string {
	const arg = triageSourceArgument(source);
	const firstCall = arg
		? `Call \`${QA_TRIAGE_TOOL}\` with {source: ${JSON.stringify(arg)}}.`
		: `Call \`${QA_TRIAGE_TOOL}\` with no source: it reads the project's configured local results.`;
	const [fixTest, reportBug, markFlaky] = QA_TRIAGE_ACTIONS;
	return `Triage failed test results with QA Studio. QA Studio never runs tests: it reads results that CI or the engineer already produced.

Tool sequence:
1. ${firstCall} A GitHub run is read with the GitHub credential from the environment; on GITHUB_AUTH_MISSING or GITHUB_RUN_NOT_FOUND, tell the engineer and stop.
2. If the result has status \`running\` and a \`run_id\`, the read did not finish within the synchronous budget. Poll: call \`${QA_TRIAGE_TOOL}\` with {run_id} set to that \`run_id\`, and repeat until status is \`done\`. Only then use the \`triage_id\` and \`groups\`. Report each file in \`unparsed\` to the engineer; the other files are triaged.
3. Optional: give each failure group a short label. Call \`${QA_TRIAGE_TOOL}\` with {triage_id, labels} where labels is [{group_id, label}]. A group you do not label keeps its default label.
4. Show the groups with their tests, case links and evidence, and ask the engineer which action to take on which group. Then call \`${QA_TRIAGE_ACTION_TOOL}\` with {triage_id, group_id, action}, action one of:
   - \`${fixTest}\`: repair the automated tests of the group. Optional \`healer\`: \`playwright-mcp\` (default, a healing brief) or \`test-agents\` (only when the engineer asks for it; not verified by the P0 spike).
   - \`${reportBug}\`: returns a bug-report text for the engineer. Show it; QA Studio sends it to no tracker and writes no file.
   - \`${markFlaky}\`: returns a reviewable change (\`change_id\`, diffs) that flags each linked case as flaky; results without a case link are skipped and named.
5. For \`${fixTest}\`, act on each test as the result directs:
   - \`healing_brief\` (default): edit the test yourself with Playwright MCP from the brief (failed step, error, evidence, allowlist).
   - \`healer_directive\` (\`healer: "test-agents"\`): run the Playwright Test Agents healer in the host as directed. If the host has no Test Agents, call \`${QA_TRIAGE_ACTION_TOOL}\` again without \`healer\` to get the healing brief.
   - \`bru_regeneration\`: write the corrected \`.bru\` content from the current file and the evidence.
   Write the edited files only under the staging folder \`$TMPDIR/qa-studio/<change-key>/\` (or keep them inline), never in the project. Then call \`${QA_TRIAGE_SUBMIT_TOOL}\` with \`purpose: "fix_test"\` and files [{path, content}], path relative to the project. On a refusal (PATH_NOT_ALLOWED, HOST_NOT_ALLOWED, CASE_LINK_INVALID, CREDENTIAL_LITERAL), fix the named file and submit again.
6. QA Studio holds each change for review and writes nothing until the engineer accepts it in the Triage view or tells you to accept or reject it.

Rules:
- Never invent a requirement reference; use only what the engineer or the tools give you.
- Never write files in the project; submit content through the tools instead.
- Open only allowlisted origins.
- For credentials, use environment variable names only, never their values.
- A refusal is not an error: it names what to fix.`;
}

/** The `qa-triage` prompt definition, as plain data (registered by the MCP prompts provider). */
export const QA_TRIAGE_PROMPT = {
	name: 'qa-triage',
	title: 'QA failure triage',
	description:
		'Group failed test results from local reports or a GitHub Actions run, then fix the tests, report a bug or mark them flaky.',
	argsSchema: QaTriageArgs,
	build: buildQaTriageMessage,
} as const;
