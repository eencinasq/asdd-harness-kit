import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
	createRedactor,
	MAX_EVIDENCE_LENGTH,
	REDACTION_PLACEHOLDERS,
	redact,
	redactEvidence,
	SECRET_ENV_NAME,
	SECRET_KEY,
} from './redaction.ts';

// Fixture tokens are assembled at run time so no literal credential shape sits in the source.
const GHP = `ghp_${'a1B2c3D4e5'.repeat(4)}`;
const GHO = `gho_${'Z9y8X7w6V5'.repeat(4)}`;
const GITHUB_PAT = `github_pat_${'11ABCDEFG0'.repeat(3)}_${'xYz123'.repeat(5)}`;
const SLACK = `xoxb-${'1234567890'}-${'abcdefABCDEF1234'}`;
const AWS = `AKIA${'IOSFODNN7EXAMPLE'}`;
const OPENAI = `sk-${'proj'}-${'Ab12Cd34Ef56Gh78Ij90'}`;
const JWT = `eyJ${'hbGciOiJIUzI1NiJ9'}.${'eyJzdWIiOiIxMjM0In0'}.${'SflKxwRJSMeKKF2QT4fwpM'}`;

describe('D10 redaction (ADR-006)', () => {
	test('REQ-006 c6: the value of a secret-named environment variable is replaced by <secret:NAME>', () => {
		const r = createRedactor({ env: { API_TOKEN: 's3cr3t-value-42', HOME: '/home/ana' } });
		assert.equal(r.redact('login with s3cr3t-value-42 failed'), 'login with <secret:API_TOKEN> failed');
		// A non-secret variable name is not masked.
		assert.equal(r.redact('cwd is /home/ana'), 'cwd is /home/ana');
	});

	test('REQ-006 c6: every name of the secret env regex is recognized', () => {
		for (const name of [
			'GITHUB_TOKEN',
			'CLIENT_SECRET',
			'DB_PASSWORD',
			'PASSWD',
			'APIKEY',
			'API_KEY',
			'PRIVATE_PEM',
			'CREDENTIALS',
			'COOKIE_JAR',
			'SESSION_ID',
		]) {
			assert.ok(SECRET_ENV_NAME.test(name), name);
		}
		assert.equal(SECRET_ENV_NAME.test('BASE_URL'), false);
	});

	test('REQ-006 c6: variables named as credentials in the case are masked even with neutral names', () => {
		const r = createRedactor({ env: { QA_USER_PIN: 'pin-77-abc' }, credentialNames: ['QA_USER_PIN'] });
		assert.equal(r.redact('typed pin-77-abc'), 'typed <secret:QA_USER_PIN>');
	});

	test('REQ-006 c6: the longest secret value wins when one contains another', () => {
		const r = createRedactor({ env: { A_TOKEN: 'abcd1234', B_TOKEN: 'abcd1234-extended' } });
		assert.equal(r.redact('x abcd1234-extended y abcd1234'), 'x <secret:B_TOKEN> y <secret:A_TOKEN>');
	});

	test('REQ-006 c6: secret values with regex characters are matched literally', () => {
		const r = createRedactor({ env: { MY_PASSWORD: 'a.b*c(d)+$' } });
		assert.equal(r.redact('pw=a.b*c(d)+$ end'), 'pw=<secret:MY_PASSWORD> end');
		assert.equal(r.redact('aXbbc(d)+$'), 'aXbbc(d)+$');
	});

	test('REQ-004 c11: a GitHub token from GITHUB_TOKEN or GH_TOKEN never survives', () => {
		const r = createRedactor({ env: { GITHUB_TOKEN: GHP, GH_TOKEN: GHO } });
		const out = r.redact(`401 for token ${GHP} and ${GHO} at https://api.github.com/x?access_token=${GHP}`);
		assert.equal(out.includes(GHP), false);
		assert.equal(out.includes(GHO), false);
		assert.match(out, /<secret:GITHUB_TOKEN>/);
	});

	test('REQ-004 c11: GitHub token shapes are masked even when not in the environment', () => {
		for (const token of [GHP, GHO, GITHUB_PAT]) {
			const out = redact(`token=${token}`);
			assert.equal(out.includes(token), false, token);
			assert.equal(redact(`saw ${token} in log`), 'saw <token> in log');
		}
	});

	test('REQ-006 c6: bearer and basic credentials are masked', () => {
		assert.equal(redact('sent Bearer abc.DEF-123_xyz~+/='), 'sent Bearer <token>');
		assert.equal(redact('sent Basic dXNlcjpwYXNzd29yZA=='), 'sent Basic <token>');
		assert.equal(redact('the Basic authentication flow'), 'the Basic authentication flow');
	});

	test('REQ-006 c6: Slack, AWS, sk- and JWT token shapes are masked', () => {
		assert.equal(redact(`slack ${SLACK} done`), 'slack <token> done');
		assert.equal(redact(`xoxa-${'2222222222'}-abcdef and xoxp-${'3333333333'}-abcdef`), '<token> and <token>');
		assert.equal(redact(`aws ${AWS}.`), 'aws <token>.');
		assert.equal(redact(`key ${OPENAI}`), 'key <token>');
		assert.equal(redact(`jwt ${JWT} end`), 'jwt <token> end');
	});

	test('REQ-006 c6: values of sensitive keys in key=value, JSON, header and query syntax are masked', () => {
		assert.equal(redact('password=hunter2 next'), 'password=<redacted> next');
		assert.equal(redact('{"client_secret": "abc def", "id": 3}'), '{"client_secret": "<redacted>", "id": 3}');
		assert.equal(redact("{'apiKey': 'zz-9'}"), "{'apiKey': '<redacted>'}");
		assert.equal(redact('X-Api-Key: 0f0f0f'), 'X-Api-Key: <redacted>');
		assert.equal(redact('Cookie: sid=abc'), 'Cookie: <redacted>');
		assert.equal(redact('form user=ana&session_id=77xx&page=2'), 'form user=ana&session_id=<redacted>&page=2');
		assert.equal(redact('Authorization: Bearer abcdefghijk'), 'Authorization: <redacted>');
		assert.equal(redact('Authorization: Token abcdefghijk'), 'Authorization: <redacted>');
		for (const key of ['access_token', 'Authorization', 'pass', 'x-api-key', 'refresh-token']) {
			assert.ok(SECRET_KEY.test(key), key);
		}
		assert.equal(SECRET_KEY.test('username'), false);
	});

	test('REQ-006 c6: URL user information and query strings are masked, host and path kept', () => {
		assert.equal(
			redact('GET https://ana:pw1@shop.example.com/cart/7?coupon=X1&u=2#top failed'),
			'GET https://<redacted>@shop.example.com/cart/7?<redacted>#top failed',
		);
		assert.equal(redact('see http://localhost:3000/a/b'), 'see http://localhost:3000/a/b');
	});

	test('REQ-006 c8: e-mail addresses are masked', () => {
		assert.equal(redact("expected 'ana.perez+qa@mail.example.cl' to be visible"), "expected '<email>' to be visible");
		assert.equal(redact('mailto:ops@example.org'), 'mailto:<email>');
	});

	test('REQ-006 c8: runs of 9 or more digits (card, phone, ID) are masked, separators allowed', () => {
		assert.equal(redact('card 4111 1111 1111 1111 declined'), 'card <number> declined');
		assert.equal(redact('call +56 9 1234 5678.'), 'call +<number>.');
		assert.equal(redact('rut 12345678-9'), 'rut <number>');
		assert.equal(redact('id 123456789'), 'id <number>');
		// Short numbers, dates, times, decimals and identifiers are kept.
		assert.equal(redact('expected 12345678 got 42'), 'expected 12345678 got 42');
		assert.equal(redact('at 2026-11-26 10:00:00'), 'at 2026-11-26 10:00:00');
		assert.equal(redact('took 1234567890.5 ms'), 'took 1234567890.5 ms');
		assert.equal(redact('build abc123456789def'), 'build abc123456789def');
	});

	test('REQ-006 c8: file paths and file names are not masked as numbers (TL sess-qa-studio-329)', () => {
		const resultPath = 'results/allure-results/0badf11e-0000-4000-8000-000000000000-result.json';
		assert.equal(redact(resultPath), resultPath);
		assert.equal(
			redact(`malformed result ${resultPath}: unexpected token`),
			`malformed result ${resultPath}: unexpected token`,
		);
		assert.equal(redact('a/b/123456789012.json'), 'a/b/123456789012.json');
		assert.equal(redact('TC-0001234567.yaml'), 'TC-0001234567.yaml');
		assert.equal(
			redact("case 'TC-0001234567.yaml', see qa\\cases\\123456789.bru"),
			"case 'TC-0001234567.yaml', see qa\\cases\\123456789.bru",
		);
		for (const ext of ['xml', 'ts', 'bru', 'yml']) {
			assert.equal(redact(`run-123456789012.${ext}`), `run-123456789012.${ext}`);
		}
	});

	test('REQ-006 c8: plain numbers outside paths are still masked next to a path', () => {
		assert.equal(redact('card 4111111111111111'), 'card <number>');
		assert.equal(redact('call 555-123-4567-890'), 'call <number>');
		assert.equal(redact('customer 987654321 failed in a/b/c.json'), 'customer <number> failed in a/b/c.json');
		// A number that only looks like a file name because of an unknown suffix is masked.
		assert.equal(redact('ref 123456789012.Done'), 'ref <number>.Done');
		// A run that starts in a path and continues after a space keeps the path and judges the rest alone.
		assert.equal(redact('a/b/12345 987654321 x'), 'a/b/12345 <number> x');
	});

	test('REQ-006 c8: digit runs in URLs are masked; only a file name segment is exempt (TL sess-qa-studio-329)', () => {
		assert.equal(redact('https://api.example/users/123456789012/orders'), 'https://api.example/users/<number>/orders');
		assert.equal(redact('see http://x.test/555123456789 now'), 'see http://x.test/<number> now');
		assert.equal(redact('(//cdn.example/v/123456789012)'), '(//cdn.example/v/<number>)');
		assert.equal(redact('url=https://x.test/123456789012/a.json'), 'url=https://x.test/<number>/a.json');
		// The file name segment of a URL is a file name; a file:// URL is a file path.
		assert.equal(redact('https://h.io/f/123456789012.json.'), 'https://h.io/f/123456789012.json.');
		assert.equal(redact('file:///tmp/123456789012/out'), 'file:///tmp/123456789012/out');
		// Paths without a scheme are unchanged.
		const resultPath = 'results/allure-results/0badf11e-0000-4000-8000-000000000000-result.json';
		assert.equal(redact(resultPath), resultPath);
		assert.equal(redact('a/b/123456789012.json'), 'a/b/123456789012.json');
	});

	test('REQ-006 c6: every other rule still applies inside a path-like token', () => {
		assert.equal(redact(`logs/${GHP}/123456789012.json`), 'logs/<token>/123456789012.json');
		assert.equal(
			redact('https://h.io/files/123456789012.json?coupon=abc&u=1'),
			'https://h.io/files/123456789012.json?<redacted>',
		);
		assert.equal(redact('out/ana@mail.example.cl/123456789.json'), 'out/<email>/123456789.json');
		const r = createRedactor({ env: { API_TOKEN: 's3cr3t-value-42' } });
		assert.equal(r.redact('tmp/s3cr3t-value-42/1234567890.log'), 'tmp/<secret:API_TOKEN>/1234567890.log');
	});

	test('REQ-006 c8: ordinary assertion text is unchanged', () => {
		const samples = [
			"Error: expect(locator).toBeVisible() failed\n  Locator: getByRole('button', { name: 'Pay' })",
			'Timeout 5000ms exceeded while waiting for selector "#checkout"',
			'expected status 200 but received 404 at tests/cart.spec.ts:42:7',
			'Session expired message should be shown',
			'The token field is required',
			'Bearer of bad news',
		];
		for (const s of samples) {
			assert.equal(redact(s), s);
		}
	});

	test('REQ-006 c6: redaction is deterministic and idempotent', () => {
		const r = createRedactor({ env: { GITHUB_TOKEN: GHP } });
		const input = `user ana@x.io token ${GHP} https://h.io/?q=1 password=p 4111111111111111 ${JWT}`;
		const once = r.redact(input);
		assert.equal(r.redact(input), once);
		assert.equal(r.redact(once), once);
		for (const p of Object.values(REDACTION_PLACEHOLDERS)) {
			assert.equal(r.redact(p), p);
		}
	});

	test(`REQ-006 c8: evidence strings are truncated to ${MAX_EVIDENCE_LENGTH} characters after masking`, () => {
		const long = `${'x'.repeat(2000)}`;
		const out = redactEvidence(long);
		assert.equal(Array.from(out).length, MAX_EVIDENCE_LENGTH);
		assert.ok(out.endsWith('…'));
		assert.equal(redactEvidence('short ana@x.io'), 'short <email>');
		// A surrogate pair at the cut is not split.
		const emoji = `${'y'.repeat(998)}😀😀😀`;
		assert.equal(Array.from(redactEvidence(emoji)).length, MAX_EVIDENCE_LENGTH);
		// redact() alone never truncates.
		assert.equal(redact(long), long);
	});

	test('REQ-006 c6: redactValue masks every string in a nested payload and keeps its shape', () => {
		const r = createRedactor({ env: { GITHUB_TOKEN: GHP } });
		const payload = {
			msg: `failed with ${GHP}`,
			n: 3,
			ok: true,
			nil: null,
			list: ['ana@x.io', 7, { deep: `password=abc` }],
		};
		assert.deepEqual(r.redactValue(payload), {
			msg: 'failed with <secret:GITHUB_TOKEN>',
			n: 3,
			ok: true,
			nil: null,
			list: ['<email>', 7, { deep: 'password=<redacted>' }],
		});
		// The input is not mutated.
		assert.equal(payload.msg, `failed with ${GHP}`);
	});
});
