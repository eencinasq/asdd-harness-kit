import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { type ExecutionContext, ForbiddenException } from '@nestjs/common';
import { checkLoopbackRequest, LoopbackGuard } from './loopback.guard.ts';

type Headers = Record<string, string | string[] | undefined>;

/** A minimal HTTP ExecutionContext carrying only the request headers the guard reads. */
const httpContext = (headers: Headers, type = 'http'): ExecutionContext =>
	({
		getType: () => type,
		switchToHttp: () => ({ getRequest: () => ({ headers }) }),
	}) as unknown as ExecutionContext;

const allowed = (headers: Headers): boolean => checkLoopbackRequest(headers).ok;

describe('C08 serve loopback guard: Host header (design §3.4, ADR-008)', () => {
	test('REQ-006 c4: loopback Host names pass with or without a port', () => {
		for (const host of ['127.0.0.1', '127.0.0.1:3013', 'localhost', 'localhost:3013', '[::1]', '[::1]:3013']) {
			assert.equal(allowed({ host }), true, host);
		}
	});

	test('REQ-006 c4: loopback Host names pass in mixed case', () => {
		for (const host of ['LocalHost:3013', 'LOCALHOST', '[::1]:3013']) {
			assert.equal(allowed({ host }), true, host);
		}
	});

	test('REQ-006 c4: a rebinding Host evil.example is refused', () => {
		assert.equal(allowed({ host: 'evil.example' }), false);
		assert.equal(allowed({ host: 'evil.example:3013' }), false);
	});

	test('REQ-006 c4: DNS-rebinding hosts that merely start with a loopback name are refused', () => {
		for (const host of [
			'127.0.0.1.evil.example',
			'127.0.0.1.evil.example:3013',
			'localhost.evil',
			'localhost.evil:3013',
			'LOCALHOST.EVIL',
			'localhost@evil.example',
			'evil.example#localhost',
		]) {
			assert.equal(allowed({ host }), false, host);
		}
	});

	test('REQ-006 c4: non-loopback addresses, including the wildcard and IPv6 others, are refused', () => {
		for (const host of ['0.0.0.0:3013', '192.168.1.10:3013', '[::]:3013', '[fe80::1]:3013', '[::ffff:7f00:1]', '::1']) {
			assert.equal(allowed({ host }), false, host);
		}
	});

	test('REQ-006 c4: a missing, empty, malformed or repeated Host is refused', () => {
		assert.equal(allowed({}), false);
		assert.equal(allowed({ host: '' }), false);
		assert.equal(allowed({ host: '[::1' }), false);
		assert.equal(allowed({ host: 'localhost:notaport' }), false);
		assert.equal(allowed({ host: ['localhost', 'evil.example'] }), false);
	});
});

describe('C08 serve loopback guard: Origin header (design §3.4, ADR-008)', () => {
	test('REQ-006 c4: a request without an Origin (curl, the MCP client) passes when the Host is loopback', () => {
		assert.equal(allowed({ host: '127.0.0.1:3013' }), true);
		assert.equal(allowed({ host: '127.0.0.1:3013', origin: '' }), true);
	});

	test('REQ-006 c4: the page own Origin passes', () => {
		assert.equal(allowed({ host: '127.0.0.1:3013', origin: 'http://127.0.0.1:3013' }), true);
		assert.equal(allowed({ host: 'localhost:3013', origin: 'http://localhost:3013' }), true);
		assert.equal(allowed({ host: 'LocalHost:3013', origin: 'http://localhost:3013' }), true);
		assert.equal(allowed({ host: '[::1]:3013', origin: 'http://[::1]:3013' }), true);
		assert.equal(allowed({ host: 'localhost', origin: 'http://localhost' }), true);
	});

	test('REQ-006 c4: a foreign Origin is refused even when the Host is loopback', () => {
		for (const origin of [
			'https://evil.example',
			'http://evil.example:3013',
			'http://127.0.0.1.evil.example:3013',
			'http://localhost.evil:3013',
		]) {
			assert.equal(allowed({ host: '127.0.0.1:3013', origin }), false, origin);
		}
	});

	test('REQ-006 c4: an Origin that is not the page own (other port, other loopback name, other scheme) is refused', () => {
		assert.equal(allowed({ host: 'localhost:3013', origin: 'http://localhost:5173' }), false);
		assert.equal(allowed({ host: 'localhost:3013', origin: 'http://127.0.0.1:3013' }), false);
		assert.equal(allowed({ host: 'localhost:3013', origin: 'https://localhost:3013' }), false);
		assert.equal(allowed({ host: 'localhost:3013', origin: 'moz-extension://localhost:3013' }), false);
	});

	test('REQ-006 c4: an opaque, malformed or repeated Origin is refused', () => {
		assert.equal(allowed({ host: 'localhost:3013', origin: 'null' }), false);
		assert.equal(allowed({ host: 'localhost:3013', origin: 'not a url' }), false);
		assert.equal(
			allowed({ host: 'localhost:3013', origin: ['http://localhost:3013', 'http://localhost:3013'] }),
			false,
		);
	});

	test('REQ-006 c4: a loopback Origin does not rescue a rebinding Host', () => {
		assert.equal(allowed({ host: 'evil.example:3013', origin: 'http://localhost:3013' }), false);
	});
});

describe('C08 LoopbackGuard (Nest CanActivate)', () => {
	const guard = new LoopbackGuard();

	test('REQ-006 c4: lets a loopback request through', () => {
		assert.equal(guard.canActivate(httpContext({ host: '127.0.0.1:3013' })), true);
		assert.equal(guard.canActivate(httpContext({ host: '127.0.0.1:3013', origin: 'http://127.0.0.1:3013' })), true);
	});

	test('REQ-006 c4: answers a rebinding Host with 403 and no detail in the body', () => {
		assert.throws(
			() => guard.canActivate(httpContext({ host: 'evil.example' })),
			(error: unknown) => {
				assert.ok(error instanceof ForbiddenException);
				assert.equal(error.getStatus(), 403);
				assert.doesNotMatch(JSON.stringify(error.getResponse()), /evil/);
				return true;
			},
		);
	});

	test('REQ-006 c4: answers a foreign Origin with 403 and no detail in the body', () => {
		assert.throws(
			() => guard.canActivate(httpContext({ host: 'localhost:3013', origin: 'https://evil.example' })),
			(error: unknown) => {
				assert.ok(error instanceof ForbiddenException);
				assert.doesNotMatch(JSON.stringify(error.getResponse()), /evil/);
				return true;
			},
		);
	});

	test('REQ-006 c4: leaves non-HTTP contexts alone, like the reference guard', () => {
		assert.equal(guard.canActivate(httpContext({ host: 'evil.example' }, 'rpc')), true);
	});
});
