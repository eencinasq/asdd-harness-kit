import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
	buildQaReviewMessage,
	QA_REVIEW_PROMPT,
	QA_REVIEW_TOOL,
	QA_REVIEW_VERDICTS,
	QaReviewArgs,
} from './qa-review.prompt.ts';

const STORY = `## Acceptance criteria
- AC-1 The user can log in with a valid password
- AC-2 The page loads fast`;

const count = (text: string, needle: string): number => text.split(needle).length - 1;

describe('C04 qa-review prompt text (design §3.2, §4.3)', () => {
	test('REQ-001 c1: the definition is plain data named qa-review with a criteria argument', () => {
		assert.equal(QA_REVIEW_PROMPT.name, 'qa-review');
		assert.ok(QA_REVIEW_PROMPT.title.length > 0);
		assert.ok(QA_REVIEW_PROMPT.description.length > 0);
		assert.equal(QA_REVIEW_PROMPT.argsSchema, QaReviewArgs);
		assert.equal(QA_REVIEW_PROMPT.build, buildQaReviewMessage);
		assert.deepEqual(QaReviewArgs.parse({ criteria: STORY }), { criteria: STORY });
		assert.equal(QaReviewArgs.safeParse({}).success, false);
		assert.equal(QaReviewArgs.safeParse({ criteria: '   ' }).success, false);
	});

	test('REQ-001 c1: the message names qa_review_testability twice (extract, then submit verdicts)', () => {
		const message = buildQaReviewMessage({ criteria: STORY });
		assert.equal(QA_REVIEW_TOOL, 'qa_review_testability');
		assert.ok(count(message, QA_REVIEW_TOOL) >= 2);
		const extract = message.indexOf(`\`${QA_REVIEW_TOOL}\` with {text}`);
		const submit = message.indexOf(`\`${QA_REVIEW_TOOL}\` with {text, verdicts}`);
		assert.ok(extract >= 0, 'extract call present');
		assert.ok(submit > extract, 'submit call follows the extract call');
		assert.match(message, /exactly one verdict/i);
		assert.match(message, /refus/i);
	});

	test('REQ-001 c1: the message names the three verdict values', () => {
		assert.deepEqual([...QA_REVIEW_VERDICTS], ['verifiable', 'partially_verifiable', 'not_verifiable']);
		const message = buildQaReviewMessage({ criteria: STORY });
		for (const verdict of QA_REVIEW_VERDICTS) assert.ok(message.includes(`\`${verdict}\``), verdict);
	});

	test('REQ-001 c2: the rewrite rule: partially_verifiable and not_verifiable need a rewrite for the PO and a reason', () => {
		const message = buildQaReviewMessage({ criteria: STORY });
		assert.match(message, /`partially_verifiable` and `not_verifiable` need a `rewrite`/);
		assert.match(message, /addressed to the PO/);
		assert.match(message, /different from the original/);
		assert.match(message, /`reason`/);
		assert.match(message, /REWRITE_MISSING/);
		assert.match(message, /`verifiable`[^\n]*optional `suggestion`/);
	});

	test('REQ-001 c1: the message states the four rules of design §6', () => {
		const message = buildQaReviewMessage({ criteria: STORY });
		assert.match(message, /never invent a requirement reference/i);
		assert.match(message, /never write files/i);
		assert.match(message, /only allowlisted origins/i);
		assert.match(message, /environment variable names/i);
	});

	test('REQ-001 c1: the supplied criteria are carried verbatim to the tool', () => {
		const message = buildQaReviewMessage({ criteria: STORY });
		assert.ok(message.includes(STORY));
	});

	test('REQ-006 c5: the sequence is usable as plain chat when the host has no prompts', () => {
		const message = buildQaReviewMessage({ criteria: STORY });
		assert.equal(typeof message, 'string');
		// Plain text only: no template placeholders left, no prompt-only syntax.
		assert.doesNotMatch(message, /\$\{|\{\{|undefined|\[object Object\]/);
		// Self-contained: tells the model which tools to call, in order, without the prompt mechanism.
		assert.match(message, /1\. Call `qa_review_testability`/);
		assert.match(message, /2\. /);
		assert.match(message, /3\. Call `qa_review_testability`/);
		// REQ-001 c3, c7: the view is opened once, after the review is accepted.
		assert.match(message, /5\. Call `qa_show_review` with \{review_id\}/);
		assert.match(message, /Do not call `qa_show_review` before the review is accepted/);
		assert.match(message, /4\. /);
		// A refusal is an answer to act on, not an error.
		assert.match(message, /refusal is not an error/i);
	});

	test('REQ-006 c5: building is deterministic and does not depend on host capabilities', () => {
		assert.equal(buildQaReviewMessage({ criteria: STORY }), buildQaReviewMessage({ criteria: STORY }));
	});
});
