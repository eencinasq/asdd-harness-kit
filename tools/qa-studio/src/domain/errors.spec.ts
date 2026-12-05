import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { QA_FAULT_CODES, QA_REFUSAL_CODES, QaFault, QaRefusal } from './errors.ts';

describe('D13 typed errors (design §3.3)', () => {
	test('REQ-006 c5: a refusal is a normal result with outcome refused, its code and the named items', () => {
		const refusal = new QaRefusal('HOST_NOT_ALLOWED', 'host is not in the allowlist', [
			{ kind: 'host', name: 'https://evil.example' },
		]);
		const result = refusal.toResult();
		assert.equal(result.outcome, 'refused');
		assert.equal(result.code, 'HOST_NOT_ALLOWED');
		assert.deepEqual(result.named, [{ kind: 'host', name: 'https://evil.example' }]);
		assert.equal('isError' in result, false);
		assert.equal(result.message, 'host is not in the allowlist');
	});

	test('REQ-006 c5: NO_CRITERIA is a result with outcome empty, not an error', () => {
		const result = new QaRefusal('NO_CRITERIA', 'no list item found').toResult();
		assert.equal(result.outcome, 'empty');
		assert.deepEqual(result.named, []);
		assert.equal('isError' in result, false);
	});

	test('REQ-006 c5: a fault carries isError true, its code and message', () => {
		const fault = new QaFault('PROJECT_ROOT_INVALID', 'project root is not a directory', [
			{ kind: 'value', name: '$QA_STUDIO_PROJECT_ROOT' },
		]);
		const result = fault.toResult();
		assert.equal(result.isError, true);
		assert.equal(result.outcome, 'fault');
		assert.equal(result.code, 'PROJECT_ROOT_INVALID');
		assert.deepEqual(result.named, [{ kind: 'value', name: '$QA_STUDIO_PROJECT_ROOT' }]);
	});

	test('REQ-006 c5: both are throwable Errors distinguishable by class', () => {
		const refusal = new QaRefusal('PATH_NOT_ALLOWED', 'x', [{ kind: 'path', name: '.harness/a' }]);
		const fault = new QaFault('INTERNAL', 'y');
		assert.ok(refusal instanceof Error && refusal instanceof QaRefusal && !(refusal instanceof QaFault));
		assert.ok(fault instanceof Error && fault instanceof QaFault && !(fault instanceof QaRefusal));
		assert.equal(refusal.name, 'QaRefusal');
		assert.equal(fault.name, 'QaFault');
		assert.throws(() => {
			throw refusal;
		}, QaRefusal);
	});

	test('REQ-006 c5: named items are copied and frozen', () => {
		const items = [{ kind: 'criterion' as const, name: 'AC-1', detail: 'missing verdict' }];
		const refusal = new QaRefusal('REVIEW_INCOMPLETE', 'missing verdicts', items);
		items.push({ kind: 'criterion', name: 'AC-2', detail: 'x' });
		assert.equal(refusal.named.length, 1);
		assert.ok(Object.isFrozen(refusal.named));
	});

	// Premise change by TL decision sess-qa-studio-329: TOO_MANY_LINKED_CASES (mark-flaky on a group linking more than
	// 5 cases) and UPSTREAM_UNAVAILABLE (GitHub rate limit or 5xx) join the lists; design §3.3 is updated to match.
	test('REQ-006 c5: the code unions match design §3.3', () => {
		assert.deepEqual([...QA_REFUSAL_CODES].sort(), [
			'CASE_LINK_INVALID',
			'CASE_NOT_APPROVED',
			'CHANGE_STALE',
			'CREDENTIAL_LITERAL',
			'ENV_ALLOWLIST_EMPTY',
			'HOST_NOT_ALLOWED',
			'NO_CRITERIA',
			'NO_LINKED_RESULT',
			'PATH_NOT_ALLOWED',
			'PROPOSAL_INVALID',
			'REQUIREMENT_REF_IN_TEST',
			'REQUIREMENT_REF_REQUIRED',
			'REQUIREMENT_REF_UNSAFE',
			'REVIEW_INCOMPLETE',
			'REWRITE_MISSING',
			'TOO_MANY_LINKED_CASES',
		]);
		assert.deepEqual([...QA_FAULT_CODES].sort(), [
			'CONFIG_INVALID',
			'GITHUB_AUTH_MISSING',
			'GITHUB_RUN_NOT_FOUND',
			'INTERNAL',
			'JOB_LIMIT',
			'PROJECT_ROOT_INVALID',
			'RESULT_EXPIRED',
			'UPSTREAM_UNAVAILABLE',
		]);
	});
});
