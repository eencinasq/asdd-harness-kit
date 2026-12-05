import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
	assertNoCredentialLiterals,
	credentialLiteralRefusal,
	credentialSourceForPath,
	findCredentialLiteralsInCase,
	findCredentialLiteralsInContent,
	isEnvVarName,
	SENSITIVE_KEY_PATTERN,
} from './credential-literal.ts';
import { QaRefusal } from './errors.ts';

const approvedCase = {
	id: 'TC-007',
	title: 'Login rejects a wrong password',
	requirement_ref: 'PROJ-142',
	kind: 'negative',
	type: 'web',
	priority: 'high',
	preconditions: 'A registered account exists; its password is in env QA_LOGIN_PASSWORD',
	steps: ['Open the login page', 'Enter the account email and a wrong password', 'Submit the form'],
	expected: 'The page shows "Invalid credentials" and the session stays signed out',
	status: 'approved',
	credentials: ['QA_LOGIN_PASSWORD'],
};

describe('D06 credential literal detection: case files (design §4.3, §7)', () => {
	test('REQ-002 c6: a case that names its credential by environment variable passes', () => {
		assert.deepEqual(findCredentialLiteralsInCase(approvedCase), []);
	});

	test('REQ-002 c6: a password literal in a case field is refused, naming the field', () => {
		const findings = findCredentialLiteralsInCase({ ...approvedCase, preconditions: 'Log in with password: hunter2!' });
		assert.equal(findings.length, 1);
		assert.equal(findings[0]?.field, 'preconditions');
		assert.equal(findings[0]?.reason, 'sensitive_key');
		assert.throws(
			() => assertNoCredentialLiterals(findings),
			(error: unknown) =>
				error instanceof QaRefusal &&
				error.code === 'CREDENTIAL_LITERAL' &&
				error.named.some((item) => item.kind === 'field' && item.name === 'preconditions'),
		);
	});

	test('REQ-002 c6: a quoted password literal inside a step is refused, naming the list item', () => {
		const findings = findCredentialLiteralsInCase({
			...approvedCase,
			steps: ['Open the login page', 'Type the password "S3cr3t-Pa55" and submit'],
		});
		assert.deepEqual(
			findings.map((f) => f.field),
			['steps[1]'],
		);
	});

	test('REQ-002 c6: the refusal never carries the credential value', () => {
		const findings = findCredentialLiteralsInCase({ ...approvedCase, expected: 'api_key=abcd1234efgh' });
		const result = credentialLiteralRefusal(findings).toResult();
		assert.equal(result.code, 'CREDENTIAL_LITERAL');
		assert.equal(JSON.stringify(result).includes('abcd1234efgh'), false);
	});

	test('REQ-002 c6: a credentials entry that is not an environment variable name is refused', () => {
		const findings = findCredentialLiteralsInCase({ ...approvedCase, credentials: ['QA_LOGIN_PASSWORD', 'hunter2'] });
		assert.deepEqual(
			findings.map((f) => f.field),
			['credentials[1]'],
		);
	});

	test('REQ-002 c6: known token shapes are refused in any text field, also in nested maps', () => {
		const findings = findCredentialLiteralsInCase({
			...approvedCase,
			title: 'Use ghp_abcdefghijklmnopqrstuvwxyz0123456789 to call the API',
			flaky: { marked_at: '2026-11-25', failure_group: 'FG-3f9a1c2e', note: 'AKIAABCDEFGHIJKLMNOP leaked' },
		});
		assert.deepEqual(findings.map((f) => [f.field, f.token_shape]).sort(), [
			['flaky.note', 'aws_access_key'],
			['title', 'github_token'],
		]);
	});

	test('REQ-002 c6: env var names, process.env and {{process.env.NAME}} references in prose pass', () => {
		const findings = findCredentialLiteralsInCase({
			...approvedCase,
			preconditions:
				'Password: from env QA_LOGIN_PASSWORD; token = process.env.QA_TOKEN; secret: {{process.env.QA_SECRET}}',
		});
		assert.deepEqual(findings, []);
	});

	test('REQ-002 c6: isEnvVarName accepts upper snake case names only', () => {
		assert.equal(isEnvVarName('QA_LOGIN_PASSWORD'), true);
		assert.equal(isEnvVarName('TOKEN'), true);
		assert.equal(isEnvVarName('hunter2'), false);
		assert.equal(isEnvVarName('Pa55_word'), false);
		assert.equal(isEnvVarName(''), false);
	});
});

describe('D06 credential literal detection: Playwright content (design §7)', () => {
	test('REQ-003 c10: a password literal in a test is refused, naming the line', () => {
		const content = [
			"import { test } from '@playwright/test';",
			"test('login', async ({ page }) => {",
			"  const password = 'hunter2';",
			'});',
		].join('\n');
		const findings = findCredentialLiteralsInContent(content, 'playwright', 'tests/login.spec.ts');
		assert.equal(findings.length, 1);
		assert.equal(findings[0]?.line, 3);
		assert.equal(findings[0]?.key, 'password');
		const refusal = credentialLiteralRefusal(findings);
		assert.equal(refusal.code, 'CREDENTIAL_LITERAL');
		assert.deepEqual(refusal.named[0], { kind: 'file', name: 'tests/login.spec.ts', detail: 'line 3 (key password)' });
	});

	test('REQ-003 c10: process.env references pass', () => {
		const content = [
			'const password = process.env.QA_LOGIN_PASSWORD;',
			"await page.getByLabel('Password').fill(process.env.QA_LOGIN_PASSWORD ?? '');",
			`const headers = { Authorization: \`Bearer ${'$'}{process.env.QA_TOKEN}\` };`,
			"const empty = { token: '' };",
		].join('\n');
		assert.deepEqual(findCredentialLiteralsInContent(content, 'playwright'), []);
	});

	test('REQ-003 c10: object keys, quoted header keys and fill() on a password locator are refused', () => {
		const content = [
			"await request.post('/login', { data: { user: 'a', password: 'hunter2' } });",
			"const headers = { 'x-api-key': 'abc123', Authorization: 'Bearer abc.def' };",
			"await page.getByLabel('Password').fill('hunter2');",
			"await page.fill('#password', 'hunter2');",
		].join('\n');
		const findings = findCredentialLiteralsInContent(content, 'playwright');
		assert.deepEqual(
			findings.map((f) => [f.line, f.key]),
			[
				[1, 'password'],
				[2, 'x-api-key'],
				[2, 'Authorization'],
				[3, 'fill'],
				[4, 'fill'],
			],
		);
	});

	test('REQ-003 c10: non-sensitive keys and comparisons are not flagged', () => {
		const content = [
			"const user = 'alice';",
			"if (token === 'x') {}",
			"await page.getByLabel('Email').fill('a@example.com');",
		].join('\n');
		assert.deepEqual(findCredentialLiteralsInContent(content, 'playwright'), []);
	});

	test('REQ-003 c10: a JWT-shaped literal is refused even under a neutral key', () => {
		const content =
			"const x = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U';";
		const findings = findCredentialLiteralsInContent(content, 'playwright');
		assert.deepEqual(
			findings.map((f) => [f.reason, f.token_shape]),
			[['token_shape', 'jwt']],
		);
	});
});

describe('D06 credential literal detection: Bruno content (design §7)', () => {
	test('REQ-003 c10: a literal header or auth value in a .bru file is refused', () => {
		const content = [
			'meta {',
			'  name: Login',
			'}',
			'auth:bearer {',
			'  token: abc123',
			'}',
			'headers {',
			'  x-api-key: s3cr3t',
			'}',
			'body:json {',
			'  { "password": "hunter2" }',
			'}',
		].join('\n');
		const findings = findCredentialLiteralsInContent(content, 'bruno', 'qa/bruno/login.bru');
		assert.deepEqual(
			findings.map((f) => [f.line, f.key]),
			[
				[5, 'token'],
				[8, 'x-api-key'],
				[11, 'password'],
			],
		);
	});

	test('REQ-003 c10: {{process.env.NAME}} and vars:secret variable references pass', () => {
		const content = [
			'auth:bearer {',
			'  token: {{process.env.QA_TOKEN}}',
			'}',
			'headers {',
			'  Authorization: Bearer {{apiToken}}',
			'  x-api-key: {{apiKey}}',
			'}',
			'vars:secret [',
			'  apiToken,',
			'  apiKey',
			']',
		].join('\n');
		assert.deepEqual(findCredentialLiteralsInContent(content, 'bruno'), []);
	});

	test('REQ-003 c10: the content source follows the file extension', () => {
		assert.equal(credentialSourceForPath('qa/bruno/login.bru'), 'bruno');
		assert.equal(credentialSourceForPath('tests/login.spec.ts'), 'playwright');
	});

	test('REQ-003 c10: the sensitive key pattern is the one of design §7', () => {
		assert.equal(
			SENSITIVE_KEY_PATTERN.source,
			'(pass(word)?|secret|token|api[_-]?key|authorization|bearer|cookie|session)',
		);
		assert.equal(SENSITIVE_KEY_PATTERN.flags, 'i');
	});

	test('REQ-003 c10: no findings means no refusal', () => {
		assert.doesNotThrow(() => assertNoCredentialLiterals([]));
	});
});
