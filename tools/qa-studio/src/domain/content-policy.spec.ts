import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
	type AllowlistEntry,
	assertHostsAllowed,
	checkHosts,
	extractUrlReferences,
	matchesAllowlist,
	originOf,
} from './content-policy.ts';
import { QaRefusal } from './errors.ts';

const allowlist: AllowlistEntry[] = [
	{ origin: 'https://staging.shop.example', reviewed: true },
	{ origin: 'http://localhost:3000', reviewed: true },
];

const spec = (content: string) => ({ path: 'tests/e2e/checkout.spec.ts', content });
const bru = (content: string, path = 'api-tests/orders/create.bru') => ({ path, content });

describe('D06 content policy: hosts against the environment allowlist (design §4.3, §7)', () => {
	test('REQ-003 c8: an unlisted host in page.goto is refused and named', () => {
		const result = checkHosts(
			[spec('await page.goto(\'https://staging.shop.example/cart\');\nawait page.goto("https://evil.example/x");')],
			allowlist,
		);
		assert.deepEqual(
			result.refused.map((r) => r.name),
			['https://evil.example'],
		);
		assert.equal(result.refused[0]?.kind, 'host');
		assert.match(result.refused[0]?.detail ?? '', /tests\/e2e\/checkout\.spec\.ts:2/);
	});

	test('REQ-003 c8: assertHostsAllowed throws QaRefusal HOST_NOT_ALLOWED naming every refused host', () => {
		const files = [
			spec("await page.goto('https://evil.example/');\nawait request.get('http://other.example:8080/api');"),
		];
		assert.throws(
			() => assertHostsAllowed(files, allowlist),
			(error: unknown) => {
				assert.ok(error instanceof QaRefusal);
				assert.equal(error.code, 'HOST_NOT_ALLOWED');
				assert.deepEqual(
					error.named.map((n) => n.name),
					['https://evil.example', 'http://other.example:8080'],
				);
				assert.match(error.message, /https:\/\/evil\.example/);
				return true;
			},
		);
	});

	test('REQ-003 c8: a listed origin matches with its default port written out or omitted', () => {
		assert.equal(matchesAllowlist('https://staging.shop.example:443/cart', allowlist), true);
		assert.equal(matchesAllowlist('https://staging.shop.example/cart?x=1', allowlist), true);
		assert.equal(matchesAllowlist('http://localhost:3000/', allowlist), true);
		assert.equal(matchesAllowlist('http://LOCALHOST:3000/login', allowlist), true);
		const defaultPortEntry: AllowlistEntry[] = [{ origin: 'https://api.example:443' }];
		assert.equal(matchesAllowlist('https://api.example/v1', defaultPortEntry), true);
	});

	test('REQ-003 c8: scheme, host and effective port must all be equal', () => {
		assert.equal(matchesAllowlist('http://staging.shop.example/cart', allowlist), false);
		assert.equal(matchesAllowlist('https://staging.shop.example:8443/', allowlist), false);
		assert.equal(matchesAllowlist('http://localhost:3001/', allowlist), false);
		assert.equal(matchesAllowlist('http://localhost/', allowlist), false);
		assert.equal(matchesAllowlist('https://shop.example/', allowlist), false);
		assert.equal(matchesAllowlist('https://staging.shop.example.evil.example/', allowlist), false);
	});

	test('REQ-003 c8: originOf normalizes scheme, lower-case host and effective port', () => {
		assert.equal(originOf('HTTPS://Staging.Shop.Example:443/a'), 'https://staging.shop.example');
		assert.equal(originOf('http://localhost:3000/x'), 'http://localhost:3000');
		assert.equal(originOf('/relative'), undefined);
	});

	test('REQ-003 c8: a template or process.env URL is a warning only, not a refusal', () => {
		const result = checkHosts(
			[
				spec(
					[
						'await page.goto(process.env.BASE_URL);',
						`await page.goto(\`\${process.env.BASE_URL}/cart\`);`,
						`await request.get(\`https://\${host}/api\`);`,
						'await page.goto(target);',
					].join('\n'),
				),
			],
			allowlist,
		);
		assert.deepEqual(result.refused, []);
		assert.deepEqual(
			result.warnings.map((w) => [w.line, w.reason]),
			[
				[1, 'process_env'],
				[2, 'process_env'],
				[3, 'template'],
				[4, 'non_literal'],
			],
		);
		assert.doesNotThrow(() => assertHostsAllowed([spec('await page.goto(process.env.BASE_URL);')], allowlist));
	});

	test('REQ-003 c8: a template whose origin is static is still checked', () => {
		const result = checkHosts([spec(`await page.goto(\`https://evil.example/orders/\${id}\`);`)], allowlist);
		assert.deepEqual(
			result.refused.map((r) => r.name),
			['https://evil.example'],
		);
		assert.deepEqual(result.warnings, []);
	});

	test('REQ-003 c8: relative URLs resolve against baseURL and are not refused', () => {
		const result = checkHosts(
			[spec("await page.goto('/cart');\nawait request.post('api/orders', { data });")],
			allowlist,
		);
		assert.deepEqual(result.refused, []);
		assert.deepEqual(result.warnings, []);
	});

	test('REQ-003 c8: request.*, new URL (with a base), baseURL and an identifier bound to a literal are checked', () => {
		const content = [
			"const api = 'https://api.evil.example/v1';",
			'await page.request.post(api, { data: { site: "https://ignored.example" } });',
			"const u = new URL('/path', 'https://base.evil.example');",
			"const ctx = await request.newContext({ baseURL: 'https://ctx.evil.example' });",
			"await page.goto('https://staging.shop.example/');",
		].join('\n');
		const result = checkHosts([spec(content)], allowlist);
		assert.deepEqual(result.refused.map((r) => r.name).sort(), [
			'https://api.evil.example',
			'https://base.evil.example',
			'https://ctx.evil.example',
		]);
	});

	test('REQ-003 c8: a .bru request url outside the allowlist is refused; a {{var}} url is a warning', () => {
		const refused = checkHosts(
			[bru('meta {\n  name: create\n  type: http\n}\n\npost {\n  url: https://evil.example/orders\n  body: json\n}\n')],
			allowlist,
		);
		assert.deepEqual(
			refused.refused.map((r) => [r.name, r.detail]),
			[['https://evil.example', 'api-tests/orders/create.bru:7']],
		);

		const templated = checkHosts([bru('get {\n  url: {{baseUrl}}/orders\n}\n')], allowlist);
		assert.deepEqual(templated.refused, []);
		assert.deepEqual(
			templated.warnings.map((w) => [w.line, w.reason]),
			[[2, 'template']],
		);

		const allowed = checkHosts([bru('get {\n  url: http://localhost:3000/orders\n}\n')], allowlist);
		assert.deepEqual(allowed.refused, []);
	});

	test('REQ-003 c8: hosts in Bruno environment vars are checked; non-URL vars and vars:secret are ignored', () => {
		const env = bru(
			[
				'vars {',
				'  baseUrl: https://staging.shop.example',
				'  authUrl: https://auth.evil.example:8443/token',
				'  userId: 42',
				'  apiUrl: {{process.env.API_URL}}',
				'}',
				'vars:secret [',
				'  password',
				']',
			].join('\n'),
			'api-tests/environments/staging.bru',
		);
		const result = checkHosts([env], allowlist);
		assert.deepEqual(
			result.refused.map((r) => [r.name, r.detail]),
			[['https://auth.evil.example:8443', 'api-tests/environments/staging.bru:3']],
		);
		assert.deepEqual(
			result.warnings.map((w) => [w.line, w.reason]),
			[[5, 'process_env']],
		);
	});

	test('REQ-003 c8: the same refused host is named once per file', () => {
		const result = checkHosts(
			[spec("await page.goto('https://evil.example/a');\nawait page.goto('https://evil.example/b');")],
			allowlist,
		);
		assert.equal(result.refused.length, 1);
	});

	test('REQ-003 c8: an allowed host from an unreviewed entry is a warning, not a refusal', () => {
		const result = checkHosts(
			[spec("await page.goto('https://new.example/');")],
			[{ origin: 'https://new.example', reviewed: false }],
		);
		assert.deepEqual(result.refused, []);
		assert.deepEqual(
			result.warnings.map((w) => [w.reason, w.expression]),
			[['unreviewed_host', 'https://new.example']],
		);
	});

	test('REQ-003 c8: extractUrlReferences reports file, line and the literal or expression', () => {
		const refs = extractUrlReferences(spec("\nawait page.goto('https://staging.shop.example/');"));
		assert.deepEqual(refs, [
			{ path: 'tests/e2e/checkout.spec.ts', line: 2, kind: 'literal', value: 'https://staging.shop.example/' },
		]);
	});
});
