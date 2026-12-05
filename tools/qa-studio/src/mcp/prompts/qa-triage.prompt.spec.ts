import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
	buildQaTriageMessage,
	QA_TRIAGE_ACTION_TOOL,
	QA_TRIAGE_ACTIONS,
	QA_TRIAGE_PROMPT,
	QA_TRIAGE_SUBMIT_TOOL,
	QA_TRIAGE_TOOL,
	QaTriageArgs,
	triageSourceArgument,
} from './qa-triage.prompt.ts';

const at = (message: string, needle: string): number => {
	const index = message.indexOf(needle);
	assert.ok(index >= 0, `missing: ${needle}`);
	return index;
};

describe('C04 qa-triage prompt text (design §3.2, §5.5, §6)', () => {
	test('REQ-004 c1: the definition is plain data named qa-triage with an optional source argument', () => {
		assert.equal(QA_TRIAGE_PROMPT.name, 'qa-triage');
		assert.ok(QA_TRIAGE_PROMPT.title.length > 0);
		assert.ok(QA_TRIAGE_PROMPT.description.length > 0);
		assert.equal(QA_TRIAGE_PROMPT.argsSchema, QaTriageArgs);
		assert.equal(QA_TRIAGE_PROMPT.build, buildQaTriageMessage);
		assert.deepEqual(QaTriageArgs.parse({}), {});
		assert.deepEqual(QaTriageArgs.parse({ source: ' acme/shop#123 ' }), { source: 'acme/shop#123' });
		assert.equal(QaTriageArgs.safeParse({ source: '   ' }).success, false);
	});

	test('REQ-004 c1: the source maps to the qa_triage source shape (paths or github_run)', () => {
		assert.equal(triageSourceArgument(undefined), undefined);
		assert.deepEqual(triageSourceArgument('allure-results'), { paths: ['allure-results'] });
		assert.deepEqual(triageSourceArgument('acme/shop#123456'), { github_run: 'acme/shop#123456' });
		const url = 'https://github.com/acme/shop/actions/runs/123456';
		assert.deepEqual(triageSourceArgument(url), { github_run: url });
	});

	test('REQ-004 c1: the sequence is qa_triage, poll, labels, qa_triage_action, then qa_submit_change for fix-test', () => {
		assert.equal(QA_TRIAGE_TOOL, 'qa_triage');
		assert.equal(QA_TRIAGE_ACTION_TOOL, 'qa_triage_action');
		assert.equal(QA_TRIAGE_SUBMIT_TOOL, 'qa_submit_change');
		const message = buildQaTriageMessage({ source: 'acme/shop#123456' });
		const read = at(message, '1. Call `qa_triage` with {source:');
		const poll = at(message, '2. ');
		const labels = at(message, '{triage_id, labels}');
		const action = at(message, '`qa_triage_action` with {triage_id, group_id, action}');
		const submit = at(message, '`qa_submit_change`');
		assert.ok(read < poll && poll < labels && labels < action && action < submit, 'steps in order');
		assert.ok(message.includes('{"github_run":"acme/shop#123456"}'));
	});

	test('REQ-004 c1: the three actions and the healer choice are named', () => {
		assert.deepEqual([...QA_TRIAGE_ACTIONS], ['fix_test', 'report_bug', 'mark_flaky']);
		const message = buildQaTriageMessage({});
		for (const action of QA_TRIAGE_ACTIONS) assert.ok(message.includes(`\`${action}\``), action);
		assert.match(message, /`healer`/);
		assert.match(message, /`test-agents`/);
		assert.match(message, /`playwright-mcp`/);
		assert.match(message, /healing_brief/);
		assert.match(message, /\$TMPDIR\/qa-studio\/<change-key>\//);
		assert.match(message, /`purpose: "fix_test"`/);
	});

	// Premise change by spec 1.2.5 (sess-qa-studio-391; checkpoint sess-qa-studio-390): the default healer is
	// playwright-mcp (the healing brief, REQ-004 c16); test-agents is explicit and not verified by the P0 spike.
	test('REQ-004 c16, c12: the healer defaults to playwright-mcp; test-agents is explicit and unverified', () => {
		const message = buildQaTriageMessage({});
		assert.match(message, /`healer`: `playwright-mcp` \(default, a healing brief\)/);
		assert.doesNotMatch(message, /`test-agents` \(default\)/);
		assert.match(message, /`test-agents`[^\n]*not verified by the P0 spike/);
		assert.match(message, /`healer_directive`[^\n]*call `qa_triage_action` again without `healer`/);
	});

	test('REQ-004 c5: the message tells the host to poll qa_triage with run_id until the read is done', () => {
		const message = buildQaTriageMessage({ source: 'https://github.com/acme/shop/actions/runs/1' });
		assert.match(message, /`run_id`/);
		assert.match(message, /status `running`/);
		assert.match(message, /call `qa_triage` with \{run_id\}/);
		assert.match(message, /until (the )?status is `done`/);
	});

	test('REQ-004 c1: without a source, qa_triage reads the configured local results', () => {
		const message = buildQaTriageMessage({});
		assert.match(message, /1\. Call `qa_triage` with no source/);
		assert.doesNotMatch(message, /\{source: undefined/);
	});

	test('REQ-004 c1: QA Studio never runs tests, and the prompt states the four rules of design §6', () => {
		const message = buildQaTriageMessage({ source: 'test-results' });
		assert.match(message, /QA Studio never runs tests/i);
		assert.match(message, /never invent a requirement reference/i);
		assert.match(message, /never write files in the project/i);
		assert.match(message, /only allowlisted origins/i);
		assert.match(message, /environment variable names/i);
		assert.match(message, /refusal is not an error/i);
	});

	test('REQ-004 c1: building is deterministic plain text with no placeholders left', () => {
		const message = buildQaTriageMessage({ source: 'acme/shop#9' });
		assert.equal(message, buildQaTriageMessage({ source: 'acme/shop#9' }));
		assert.doesNotMatch(message, /\$\{|\{\{|undefined|\[object Object\]/);
	});
});
