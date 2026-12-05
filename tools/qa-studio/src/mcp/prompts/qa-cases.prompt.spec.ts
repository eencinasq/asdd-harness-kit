import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildQaCasesPrompt, QA_CASES_PROMPT, QaCasesArgs } from './qa-cases.prompt.ts';

const CRITERIA = '## Acceptance criteria\n- AC-1: a wrong password shows "Invalid credentials"';

describe('C04 qa-cases prompt text (design §3.2, §4.3)', () => {
	test('REQ-002 c1: the prompt is named qa-cases and takes criteria and an optional requirement_ref', () => {
		assert.equal(QA_CASES_PROMPT.name, 'qa-cases');
		assert.equal(QA_CASES_PROMPT.argsSchema, QaCasesArgs);
		assert.equal(QaCasesArgs.safeParse({ criteria: CRITERIA }).success, true);
		assert.equal(QaCasesArgs.safeParse({ criteria: CRITERIA, requirement_ref: 'PROJ-142' }).success, true);
		assert.equal(QaCasesArgs.safeParse({ criteria: '  ' }).success, false);
		assert.equal(QaCasesArgs.safeParse({}).success, false);
	});

	test('REQ-002 c1: the text names the kinds positive, negative, boundary and the types web, API', () => {
		const text = buildQaCasesPrompt({ criteria: CRITERIA });
		for (const word of ['positive', 'negative', 'boundary']) assert.match(text, new RegExp(`\\b${word}\\b`));
		assert.match(text, /\bweb\b/);
		assert.match(text, /\bAPI\b/);
		assert.match(text, /exactly one kind/);
		assert.match(text, /exactly one type/);
		assert.match(text, /status `?proposed`?/);
	});

	test('REQ-002 c1: the text lists the case fields and the priority scale of §4.3', () => {
		const text = buildQaCasesPrompt({ criteria: CRITERIA });
		for (const field of ['title', 'kind', 'type', 'priority', 'preconditions', 'steps', 'expected', 'credentials']) {
			assert.match(text, new RegExp(`\\b${field}\\b`), field);
		}
		assert.match(text, /high.*medium.*low/);
	});

	test('REQ-002 c1: the text prescribes the tool sequence propose, propose with cases, approve', () => {
		const text = buildQaCasesPrompt({ criteria: CRITERIA });
		const first = text.indexOf('qa_propose_cases');
		const ask = text.indexOf('needs_requirement_ref');
		const withCases = text.indexOf('qa_propose_cases', ask);
		const approve = text.indexOf('qa_approve_case');
		assert.ok(first >= 0 && ask > first && withCases > ask && approve > withCases, 'sequence order');
		assert.ok(text.includes(CRITERIA), 'criteria are embedded');
	});

	test('REQ-002 c8: the text says never invent a requirement reference and ask the engineer', () => {
		const text = buildQaCasesPrompt({ criteria: CRITERIA });
		assert.match(text, /[Nn]ever invent a requirement reference/);
		assert.match(text, /ask the engineer/);
		assert.match(text, /REQUIREMENT_REF_REQUIRED/);
		assert.match(text, /propose no test case until/i);
	});

	test('REQ-002 c8: the resolution order is argument, front matter, harness adapter, then ask', () => {
		const text = buildQaCasesPrompt({ criteria: CRITERIA });
		const arg = text.indexOf('requirement_ref argument');
		const front = text.indexOf('front matter');
		const adapter = text.indexOf('qa_requirements');
		const ask = text.indexOf('REQUIREMENT_REF_REQUIRED', adapter);
		assert.ok(arg >= 0 && front > arg && adapter > front && ask > adapter, 'resolution order');
	});

	test('REQ-002 c8: a supplied requirement_ref is passed to the tool, an absent one is not made up', () => {
		const withRef = buildQaCasesPrompt({ criteria: CRITERIA, requirement_ref: 'PROJ-142' });
		assert.match(withRef, /requirement_ref "PROJ-142"/);
		const without = buildQaCasesPrompt({ criteria: CRITERIA });
		assert.doesNotMatch(without, /requirement_ref "/);
	});

	test('REQ-002 c6: the four rules are present (reference, no file writes, allowlisted origins, env var names)', () => {
		const text = buildQaCasesPrompt({ criteria: CRITERIA });
		assert.match(text, /[Nn]ever invent a requirement reference/);
		assert.match(text, /[Nn]ever write files in the project/);
		assert.match(text, /[Oo]pen only allowlisted origins/);
		assert.match(text, /environment variable names only/);
	});
});
