import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, test } from 'node:test';
import {
	classifyFailure,
	type FailedResultInput,
	failingLocation,
	failureSignature,
	groupFailures,
	groupId,
	hostOf,
	normalizeFirstLine,
} from './grouping.ts';

const sha256 = (text: string): string => createHash('sha256').update(text, 'utf8').digest('hex');
const opts = { sha256, testLocations: ['tests', 'e2e'] };

function pw(id: string, message: string, stack: string, testPath = 'tests/cart.spec.ts'): FailedResultInput {
	return { id, framework: 'playwright', message, stack, testPath };
}

function bru(id: string, message: string, requestFile: string, assertion?: string): FailedResultInput {
	return { id, framework: 'bruno', message, requestFile, assertion };
}

describe('D08 failure signature and grouping (ADR-005)', () => {
	describe('REQ-004 c17: normalization of the first message line', () => {
		const cases: Array<[string, string, string]> = [
			['numbers', 'expected 3 items, received 2', 'expected <n> items, received <n>'],
			['decimals', 'Timeout 30000ms exceeded after 1.5s', 'Timeout <n>ms exceeded after <n>s'],
			['UUIDs', 'order 3f2b8c1e-9a7d-4e21-b6c3-0d4e5f6a7b8c not found', 'order <uuid> not found'],
			['hex ids of 8+ characters', 'commit a1b2c3d4e5f6 missing', 'commit <hex> missing'],
			['ISO timestamps', 'created at 2026-11-26T10:15:30.123Z expired', 'created at <ts> expired'],
			['ISO timestamps with offset', 'at 2026-11-26 10:15:30+01:00 x', 'at <ts> x'],
			[
				'URL query strings',
				'GET https://shop.example/api/items?page=2&sid=x9 failed',
				'GET https://shop.example/api/items?<q> failed',
			],
			['ANSI codes', '\u001b[31mexpected\u001b[39m 5', 'expected <n>'],
			['only the first line', 'Error: boom 1\n    at tests/a.spec.ts:3:1', 'Error: boom <n>'],
		];
		for (const [name, input, expected] of cases) {
			test(`REQ-004 c17: normalizes ${name}`, () => {
				assert.equal(normalizeFirstLine(input), expected);
			});
		}

		test('REQ-004 c17: a word made only of hex letters is not masked, and short hex stays a number mix', () => {
			assert.equal(normalizeFirstLine('deadbeef cafe12 failed'), 'deadbeef cafe<n> failed');
		});

		test('REQ-004 c17: results that differ only in dynamic values share one signature', () => {
			const a = failureSignature(pw('1', 'expected 3 items, received 2', 'at tests/cart.spec.ts:10:5'), opts);
			const b = failureSignature(pw('2', 'expected 3 items, received 0', 'at tests/cart.spec.ts:10:5'), opts);
			assert.deepEqual(a, b);
			const groups = groupFailures(
				[
					pw('1', 'expected 3 items, received 2', 'at tests/cart.spec.ts:10:5'),
					pw('2', 'expected 3 items, received 0', 'at tests/cart.spec.ts:10:5'),
				],
				opts,
			);
			assert.equal(groups.length, 1);
		});
	});

	describe('REQ-004 c17: failure class from the message alone', () => {
		const cases: Array<[string, string]> = [
			['page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:3000/', 'connection_refused'],
			['connect ECONNREFUSED 127.0.0.1:8080', 'connection_refused'],
			['getaddrinfo ENOTFOUND api.example.com', 'dns'],
			['page.goto: net::ERR_NAME_NOT_RESOLVED at https://shop.example/', 'dns'],
			['page.goto: net::ERR_CERT_AUTHORITY_INVALID at https://shop.example/', 'tls'],
			['self signed certificate in certificate chain', 'tls'],
			[
				'page.goto: Timeout 30000ms exceeded.\nnavigating to "https://shop.example/", waiting until "load"',
				'navigation_timeout',
			],
			['Request failed with status code 503', 'http_5xx'],
			['GET https://api.example.com/items returned HTTP 502 Bad Gateway', 'http_5xx'],
			['Request failed with status code 404', 'http_4xx'],
			['Error: expect(received).toBe(expected)', 'assertion'],
			['AssertionError: expected 200 to equal 201', 'assertion'],
			['locator.click: Timeout 5000ms exceeded.', 'locator'],
			["Error: strict mode violation: getByRole('button') resolved to 2 elements", 'locator'],
			['Test timeout of 30000ms exceeded.', 'timeout'],
			['TypeError: cannot read properties of undefined', 'other'],
		];
		for (const [message, expected] of cases) {
			test(`REQ-004 c17: classifies "${message.split('\n')[0]}" as ${expected}`, () => {
				assert.equal(classifyFailure(message), expected);
			});
		}
	});

	describe('REQ-004 c17: failing location', () => {
		test('REQ-004 c17: Playwright uses the first stack frame inside a test location', () => {
			const stack = [
				'Error: boom',
				'    at Object.helper (/repo/node_modules/lib/index.js:4:2)',
				'    at /repo/src/pages/cart.page.ts:20:3',
				'    at /repo/tests/cart.spec.ts:42:7',
				'    at /repo/tests/other.spec.ts:9:1',
			].join('\n');
			assert.equal(failingLocation(pw('1', 'boom', stack), opts.testLocations), 'tests/cart.spec.ts:42');
		});

		test('REQ-004 c17: Playwright accepts parenthesized and file:// frames', () => {
			const stack = 'at fn (file:///C:/w/e2e/login.spec.ts:7:9)';
			assert.equal(failingLocation(pw('1', 'x', stack), opts.testLocations), 'e2e/login.spec.ts:7');
		});

		test('REQ-004 c17: Playwright falls back to the test path when no frame is inside a test location', () => {
			assert.equal(
				failingLocation(pw('1', 'x', 'at /repo/lib/x.js:1:1', 'tests/a.spec.ts'), opts.testLocations),
				'tests/a.spec.ts',
			);
		});

		test('REQ-004 c17: Bruno uses the request file with the failing assertion, or request for transport errors', () => {
			assert.equal(
				failingLocation(bru('1', 'x', 'collection/users/get-user.bru', 'res.status: eq 200'), []),
				'collection/users/get-user.bru#res.status: eq 200',
			);
			assert.equal(
				failingLocation(bru('1', 'x', 'collection/users/get-user.bru'), []),
				'collection/users/get-user.bru#request',
			);
		});
	});

	describe('REQ-004 c15: equal message and location give one group (property)', () => {
		test('REQ-004 c15: for every generated pair with equal message and location, both land in the same group', () => {
			const messages = [
				'expected 3 items, received 2',
				'connect ECONNREFUSED 127.0.0.1:8080',
				'page.goto: Timeout 30000ms exceeded.\nnavigating to "https://shop.example/"',
				'Request failed with status code 503 at https://api.example.com/v1?x=1',
				'locator.click: Timeout 5000ms exceeded.',
				'ECONNREFUSED',
				'',
				'weird ? message 0xdeadbeef1',
			];
			const stacks = ['at tests/a.spec.ts:1:1', 'at /r/e2e/b.spec.ts:9:2', 'at /lib/c.js:3:3', ''];
			let seed = 7;
			const rand = (n: number): number => {
				seed = (seed * 1103515245 + 12345) % 2147483648;
				return seed % n;
			};
			for (let round = 0; round < 50; round += 1) {
				const inputs: FailedResultInput[] = [];
				for (let i = 0; i < 12; i += 1) {
					const message = messages[rand(messages.length)] as string;
					inputs.push(
						rand(2) === 0
							? pw(`r${i}`, message, stacks[rand(stacks.length)] as string, `tests/t${rand(2)}.spec.ts`)
							: bru(`r${i}`, message, `col/req${rand(2)}.bru`, rand(2) === 0 ? 'res.status: eq 200' : undefined),
					);
				}
				const groups = groupFailures(inputs, opts);
				const groupOf = new Map<string, string>();
				for (const group of groups) for (const r of group.results) groupOf.set(r.id, group.group_id);
				// c1: each failed result is in exactly one group.
				assert.equal(
					groups.reduce((n, g) => n + g.results.length, 0),
					inputs.length,
				);
				assert.equal(groupOf.size, inputs.length);
				for (const a of inputs) {
					for (const b of inputs) {
						const sameMessage = a.message === b.message;
						const sameLocation = failingLocation(a, opts.testLocations) === failingLocation(b, opts.testLocations);
						if (sameMessage && sameLocation) assert.equal(groupOf.get(a.id), groupOf.get(b.id));
					}
				}
			}
		});
	});

	describe('REQ-004 c18: connection failures merge per host', () => {
		test('REQ-004 c18: connection failures against one host are one group across locations, labelled with the host', () => {
			const groups = groupFailures(
				[
					pw('1', 'page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:3000/cart', 'at tests/cart.spec.ts:5:1'),
					pw(
						'2',
						'page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:3000/login',
						'at tests/login.spec.ts:8:1',
					),
					bru('3', 'connect ECONNREFUSED localhost:3000', 'col/users.bru'),
					pw('4', 'expected 1 to be 2', 'at tests/cart.spec.ts:5:1'),
				],
				opts,
			);
			assert.equal(groups.length, 2);
			const merged = groups[0];
			assert.ok(merged);
			assert.deepEqual(
				merged.results.map((r) => r.id),
				['1', '2', '3'],
			);
			assert.equal(merged.kind, 'host');
			assert.equal(merged.host, 'localhost:3000');
			assert.match(merged.label, /localhost:3000/);
			assert.equal(merged.label, 'connection_refused on localhost:3000');
		});

		test('REQ-004 c18: mixed connection classes on one host merge, different hosts stay apart', () => {
			const groups = groupFailures(
				[
					bru('1', 'Request failed with status code 503 at https://api.example.com/v1/users', 'col/a.bru'),
					pw(
						'2',
						'page.goto: Timeout 30000ms exceeded.\nnavigating to "https://api.example.com/", waiting until "load"',
						'at tests/x.spec.ts:1:1',
					),
					bru('3', 'getaddrinfo ENOTFOUND other.example.com', 'col/b.bru'),
				],
				opts,
			);
			assert.equal(groups.length, 2);
			const [first, second] = groups;
			assert.equal(first?.host, 'api.example.com');
			assert.equal(first?.label, 'connection failure on api.example.com');
			assert.deepEqual(first?.classes, ['http_5xx', 'navigation_timeout']);
			assert.equal(second?.host, 'other.example.com');
			assert.equal(second?.label, 'dns on other.example.com');
		});

		test('REQ-004 c18: a connection failure with no host falls back to the per-location signature', () => {
			assert.equal(hostOf('ECONNREFUSED'), undefined);
			const groups = groupFailures(
				[bru('1', 'ECONNREFUSED', 'col/a.bru'), bru('2', 'ECONNREFUSED', 'col/b.bru')],
				opts,
			);
			assert.equal(groups.length, 2);
			assert.ok(groups.every((g) => g.kind === 'signature'));
			assert.ok(groups.some((g) => g.label === 'connection_refused at col/a.bru#request'));
		});

		test('REQ-004 c18: host extraction covers URLs, ECONNREFUSED, ENOTFOUND and is lower-cased', () => {
			assert.equal(hostOf('at HTTPS://Shop.Example/a?b=1'), 'shop.example');
			assert.equal(hostOf('connect ECONNREFUSED 127.0.0.1:8080'), '127.0.0.1:8080');
			assert.equal(hostOf('getaddrinfo ENOTFOUND api.example.com'), 'api.example.com');
		});
	});

	describe('REQ-004 c1: deterministic group ids and order', () => {
		test('REQ-004 c1: group_id is FG- plus 8 hex of SHA-256 of the group key', () => {
			assert.equal(groupId('abc', sha256), 'FG-ba7816bf');
			assert.match(groupId('anything', sha256), /^FG-[0-9a-f]{8}$/);
		});

		test('REQ-004 c1: the same input gives the same groups and ids across calls and input orders', () => {
			const inputs = [
				pw('1', 'expected 1 to be 2', 'at tests/a.spec.ts:1:1'),
				pw('2', 'expected 1 to be 3', 'at tests/a.spec.ts:1:1'),
				pw('3', 'locator.click: Timeout 5000ms exceeded.', 'at tests/b.spec.ts:2:1'),
				bru('4', 'connect ECONNREFUSED localhost:3000', 'col/u.bru'),
			];
			const first = groupFailures(inputs, opts);
			const second = groupFailures([...inputs].reverse(), opts);
			assert.deepEqual(
				first.map((g) => g.group_id),
				second.map((g) => g.group_id),
			);
			assert.deepEqual(first, groupFailures(inputs, opts));
			// size descending, then group_id ascending
			assert.equal(first[0]?.results.length, 2);
			const rest = first.slice(1).map((g) => g.group_id);
			assert.deepEqual(rest, [...rest].sort());
		});

		test('REQ-004 c1: a hash function that does not return hex is a fault', () => {
			assert.throws(() => groupId('x', () => 'nothex!'), /INTERNAL|hex/);
		});

		test('REQ-004 c1: no failed results give no groups', () => {
			assert.deepEqual(groupFailures([], opts), []);
		});
	});
});
