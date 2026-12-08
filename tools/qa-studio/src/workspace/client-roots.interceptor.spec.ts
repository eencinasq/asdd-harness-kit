/**
 * C11 `ClientRootsSync` and `ClientRootsInterceptor` (ADR-010; REQ-007 c8). Cases follow
 * tools/spec-drift/src/workspace/client-roots.interceptor.spec.ts.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { firstValueFrom, of } from 'rxjs';

import { ClientRootsInterceptor, ClientRootsSync, type RootsRequestContext } from './client-roots.interceptor.ts';
import { WorkspaceRoot } from './workspace-root.ts';

type FakeContext = RootsRequestContext & { calls: number; timeouts: (number | undefined)[] };

const context = (
	overrides: Partial<RootsRequestContext> & { roots?: readonly { uri: string }[]; fail?: Error } = {},
): FakeContext => {
	const ctx: FakeContext = {
		transport: 'stdio',
		era: 'legacy',
		calls: 0,
		timeouts: [],
		server: {
			mcpReq: {
				send: async (_request, options) => {
					ctx.calls += 1;
					ctx.timeouts.push(options?.timeout);
					if (overrides.fail) throw overrides.fail;
					return { roots: overrides.roots ?? [] };
				},
			},
		},
		...(overrides.transport === undefined ? {} : { transport: overrides.transport }),
		...(overrides.era === undefined ? {} : { era: overrides.era }),
	};
	return ctx;
};

const setup = () => {
	const workspace = new WorkspaceRoot();
	const warnings: string[] = [];
	const resolved: (string | undefined)[] = [];
	const sync = new ClientRootsSync({
		workspace,
		warn: (message) => warnings.push(message),
		// Stands for the runtime's per-call root resolution: client root, else the working directory.
		resolveRoot: async () => {
			resolved.push(workspace.clientRoot());
			return workspace.clientRoot() === undefined ? '/cwd (from cwd)' : `${workspace.clientRoot()} (from client-roots)`;
		},
	});
	return { workspace, sync, warnings, resolved };
};

describe('C11 ClientRootsSync (ADR-010)', () => {
	test('REQ-007 c8: adopts the roots the client reports over stdio', async () => {
		const { workspace, sync } = setup();
		await sync.refresh(context({ roots: [{ uri: 'file:///Users/me/project-a' }] }));
		assert.equal(workspace.clientRoot(), '/Users/me/project-a');
	});

	test('REQ-007 c8: asks again on every call, so a newly opened project is picked up', async () => {
		const { workspace, sync } = setup();
		const first = context({ roots: [{ uri: 'file:///Users/me/project-a' }] });
		const second = context({ roots: [{ uri: 'file:///Users/me/project-b' }] });
		await sync.refresh(first);
		await sync.refresh(second);
		assert.equal(first.calls + second.calls, 2);
		assert.equal(workspace.clientRoot(), '/Users/me/project-b');
	});

	test('REQ-007 c8: waits at most 2 s for the client', async () => {
		const { sync } = setup();
		const ctx = context();
		await sync.refresh(ctx);
		assert.deepEqual(ctx.timeouts, [2_000]);
	});

	test('REQ-007 c8: does not ask over HTTP or in the modern era', async () => {
		const { workspace, sync } = setup();
		const http = context({ transport: 'http', roots: [{ uri: 'file:///x' }] });
		const modern = context({ era: 'modern', roots: [{ uri: 'file:///x' }] });
		await sync.refresh(http);
		await sync.refresh(modern);
		assert.equal(http.calls + modern.calls, 0);
		assert.equal(workspace.clientRoot(), undefined);
	});

	test('REQ-007 c8: the root of the call is resolved after the roots are adopted, on every transport', async () => {
		const { sync, resolved } = setup();
		await sync.refresh(context({ roots: [{ uri: 'file:///Users/me/project-a' }] }));
		await sync.refresh(context({ transport: 'http' }));
		assert.deepEqual(resolved, ['/Users/me/project-a', '/Users/me/project-a']);
	});

	test('REQ-007 c8: a client without roots keeps the fallback, warns once and is not asked again', async () => {
		const { workspace, sync, warnings } = setup();
		const failing = context({ fail: new Error('Method not found') });
		await sync.refresh(failing);
		await sync.refresh(failing);
		assert.equal(workspace.clientRoot(), undefined);
		assert.equal(failing.calls, 1);
		assert.equal(warnings.length, 1);
	});

	test('REQ-007 c8: the warning names the root in use and QA_STUDIO_PROJECT_ROOT as the way to pin a repo', async () => {
		const { sync, warnings } = setup();
		await sync.refresh(context({ fail: new Error('Request timed out') }));
		assert.match(warnings[0] ?? '', /roots\/list/);
		assert.match(warnings[0] ?? '', /Request timed out/);
		assert.match(warnings[0] ?? '', /using \/cwd \(from cwd\)/);
		assert.match(warnings[0] ?? '', /QA_STUDIO_PROJECT_ROOT/);
	});

	test('REQ-007 c8: a root adopted before the client stopped answering is kept', async () => {
		const { workspace, sync } = setup();
		await sync.refresh(context({ roots: [{ uri: 'file:///Users/me/project-a' }] }));
		await sync.refresh(context({ fail: new Error('Request timed out') }));
		assert.equal(workspace.clientRoot(), '/Users/me/project-a');
	});
});

describe('C11 ClientRootsInterceptor (ADR-010)', () => {
	test('REQ-007 c8: a call that is not an MCP call passes through without a roots request', async () => {
		const { sync, resolved } = setup();
		const interceptor = new ClientRootsInterceptor(sync);
		const http = { getType: () => 'http' } as unknown as ExecutionContext;
		const next: CallHandler = { handle: () => of('handled') };
		assert.equal(await firstValueFrom(interceptor.intercept(http, next)), 'handled');
		assert.deepEqual(resolved, []);
	});
});
