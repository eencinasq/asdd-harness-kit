import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
	buildQaAutomateMessage,
	QA_AUTOMATE_PROMPT,
	QA_AUTOMATE_STAGING_FOLDER,
	QaAutomateArgs,
} from './qa-automate.prompt.ts';

const order = (text: string, needles: readonly string[]): number[] => needles.map((n) => text.indexOf(n));

describe('C04 qa-automate prompt text (design §3.2, §5.3, §6)', () => {
	test('REQ-003 c1: the definition is plain data named qa-automate with a case_id argument', () => {
		assert.equal(QA_AUTOMATE_PROMPT.name, 'qa-automate');
		assert.ok(QA_AUTOMATE_PROMPT.title.length > 0);
		assert.ok(QA_AUTOMATE_PROMPT.description.length > 0);
		assert.equal(QA_AUTOMATE_PROMPT.argsSchema, QaAutomateArgs);
		assert.equal(QA_AUTOMATE_PROMPT.build, buildQaAutomateMessage);
		assert.deepEqual(QaAutomateArgs.parse({ case_id: ' TC-008 ' }), { case_id: 'TC-008' });
		assert.equal(QaAutomateArgs.safeParse({}).success, false);
		assert.equal(QaAutomateArgs.safeParse({ case_id: '   ' }).success, false);
		assert.equal(QaAutomateArgs.safeParse({ case_id: 'TC-8' }).success, false);
	});

	test('REQ-003 c1: the sequence is qa_automate, generate, qa_submit_change, engineer decides, qa_resolve_change', () => {
		const message = buildQaAutomateMessage({ case_id: 'TC-008' });
		const positions = order(message, [
			'Call `qa_automate` with case_id "TC-008"',
			'Generate the test as the result directs',
			'Call `qa_submit_change`',
			'The engineer decides',
			'call `qa_resolve_change`',
		]);
		for (const p of positions) assert.ok(p >= 0, `step present: ${positions.join(',')}`);
		assert.deepEqual(
			positions,
			[...positions].sort((a, b) => a - b),
		);
	});

	// Premise change by spec 1.2.5 (sess-qa-studio-391; checkpoint sess-qa-studio-390): the default generator is
	// playwright-mcp (the generation brief); test-agents is an explicit option the P0 spike did not verify.
	test('REQ-003 c1, c12: generator defaults to playwright-mcp (generation brief); test-agents is explicit and unverified', () => {
		const message = buildQaAutomateMessage({ case_id: 'TC-008' });
		assert.match(message, /omit `generator`[^\n]*`playwright-mcp`/i);
		assert.doesNotMatch(message, /defaults to `test-agents`/);
		assert.match(message, /Mode `generation_brief`[^\n]*Playwright MCP/);
		assert.match(message, /Mode `test_agents_directive`[^\n]*`test-agents`[^\n]*not verified by the P0 spike/);
		assert.match(message, /@TC-NNN|`@TC-008`/);
	});

	test('REQ-003 c4: staging and submit rule: write only under the staging folder, never in the project, then submit', () => {
		const message = buildQaAutomateMessage({ case_id: 'TC-008' });
		assert.equal(QA_AUTOMATE_STAGING_FOLDER, '$TMPDIR/qa-studio/<change-key>/');
		assert.ok(message.includes(QA_AUTOMATE_STAGING_FOLDER));
		assert.match(message, /only into the staging folder/i);
		assert.match(message, /never write files in the project/i);
		assert.match(message, /submit[^\n]*`qa_submit_change`/i);
		assert.match(message, /writes nothing until the engineer accepts/i);
	});

	test('REQ-003 c13: allowlist rule: open only allowlisted origins', () => {
		const message = buildQaAutomateMessage({ case_id: 'TC-008' });
		assert.match(message, /open only allowlisted origins/i);
		assert.match(message, /allowlist/);
	});

	test('REQ-003 c1: credentials by env var name, and QA Studio never runs tests', () => {
		const message = buildQaAutomateMessage({ case_id: 'TC-008' });
		assert.match(message, /environment variable names only, never their values/i);
		assert.match(message, /QA Studio never runs tests/);
		assert.match(message, /never invent a requirement reference/i);
	});
});
