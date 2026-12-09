/**
 * REQ-008: knowledge follows the client project. Root order (HARNESS_ROOT → first `file://` client root → working
 * directory), the roots interceptor contract, per-call `.env` isolation, and one stdio round trip where the client
 * answers `roots/list`.
 */
import 'reflect-metadata';

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { pathToFileURL } from 'node:url';

import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { validateEnv } from '../src/config/env.schema.ts';
import {
	ClientRootsSync,
	ROOTS_TIMEOUT_MS,
	type RootsRequestContext,
} from '../src/workspace/client-roots.interceptor.ts';
import { IsolatedEnv } from '../src/workspace/isolated-env.ts';
import { WorkspaceRoot } from '../src/workspace/workspace-root.ts';

const MAIN = path.resolve(import.meta.dirname, '../src/main.ts');
/** The tsx loader by URL: the server runs from a directory where the bare `tsx` specifier does not resolve. */
const TSX = import.meta.resolve('tsx');

const { loadEnv } = (await import('../src/harness/env-loader.mjs')) as { loadEnv(root: string): void };

const temps: string[] = [];
const tempDir = (prefix: string): string => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
	temps.push(dir);
	return dir;
};
after(() => {
	for (const dir of temps) fs.rmSync(dir, { recursive: true, force: true });
});

const context = (
	overrides: Partial<RootsRequestContext> & { roots?: readonly { uri: string }[]; fail?: Error } = {},
): RootsRequestContext & { calls: number; timeouts: (number | undefined)[] } => {
	const ctx = {
		transport: 'stdio' as const,
		era: 'legacy' as const,
		calls: 0,
		timeouts: [] as (number | undefined)[],
		server: {
			mcpReq: {
				send: async (_request: { method: 'roots/list' }, options?: { timeout?: number }) => {
					ctx.calls += 1;
					ctx.timeouts.push(options?.timeout);
					if (overrides.fail) throw overrides.fail;
					return { roots: overrides.roots ?? [] };
				},
			},
		},
		...overrides,
	};
	return ctx;
};

const syncFor = (workspace: WorkspaceRoot) => {
	const warnings: string[] = [];
	return { sync: new ClientRootsSync(workspace, { warn: (message: string) => warnings.push(message) }), warnings };
};

describe('WorkspaceRoot (REQ-008 order)', () => {
	test('AC3: without HARNESS_ROOT or client roots, the working directory', () => {
		const workspace = new WorkspaceRoot(undefined, '/cwd');
		assert.equal(workspace.root(), '/cwd');
		assert.equal(workspace.source(), 'cwd');
	});

	test('AC1: the first file:// client root wins over the working directory', () => {
		const workspace = new WorkspaceRoot(undefined, '/cwd');
		workspace.adoptClientRoots([{ uri: 'https://example.com/x' }, { uri: 'file:///Users/me/a' }, { uri: 'file:///b' }]);
		assert.equal(workspace.root(), '/Users/me/a');
		assert.equal(workspace.source(), 'client-roots');
	});

	test('AC3: client roots without a file:// root fall back to the working directory', () => {
		const workspace = new WorkspaceRoot(undefined, '/cwd');
		workspace.adoptClientRoots([{ uri: 'file:///Users/me/a' }]);
		workspace.adoptClientRoots([{ uri: 'https://example.com/x' }]);
		assert.equal(workspace.root(), '/cwd');
	});

	test('AC2: HARNESS_ROOT wins and client roots are not used', () => {
		const workspace = new WorkspaceRoot('/pinned', '/cwd');
		workspace.adoptClientRoots([{ uri: 'file:///Users/me/a' }]);
		assert.equal(workspace.root(), '/pinned');
		assert.equal(workspace.source(), 'harness-root');
		assert.equal(workspace.pinned(), true);
	});
});

describe('ClientRootsSync (REQ-008 AC1–AC3)', () => {
	test('asks roots/list with a 2 s timeout on every stdio call and follows the client', async () => {
		const workspace = new WorkspaceRoot(undefined, '/cwd');
		const { sync } = syncFor(workspace);
		const a = context({ roots: [{ uri: 'file:///Users/me/project-a' }] });
		await sync.refresh(a);
		assert.equal(workspace.root(), '/Users/me/project-a');
		await sync.refresh(context({ roots: [{ uri: 'file:///Users/me/project-b' }] }));
		assert.equal(workspace.root(), '/Users/me/project-b');
		assert.deepEqual(a.timeouts, [ROOTS_TIMEOUT_MS]);
		assert.equal(ROOTS_TIMEOUT_MS, 2_000);
	});

	test('AC2: with HARNESS_ROOT the client is never asked', async () => {
		const workspace = new WorkspaceRoot('/pinned', '/cwd');
		const { sync } = syncFor(workspace);
		const ctx = context({ roots: [{ uri: 'file:///Users/me/a' }] });
		await sync.refresh(ctx);
		assert.equal(ctx.calls, 0);
		assert.equal(workspace.root(), '/pinned');
	});

	test('does not ask over HTTP or on the 2026-07-28 era', async () => {
		const { sync } = syncFor(new WorkspaceRoot(undefined, '/cwd'));
		const http = context({ transport: 'http', roots: [{ uri: 'file:///x' }] });
		const modern = context({ era: 'modern', roots: [{ uri: 'file:///x' }] });
		await sync.refresh(http);
		await sync.refresh(modern);
		assert.equal(http.calls + modern.calls, 0);
	});

	test('AC3: a client that fails roots/list keeps the working directory, warns once, is not asked again', async () => {
		const workspace = new WorkspaceRoot(undefined, '/cwd');
		const { sync, warnings } = syncFor(workspace);
		const failing = context({ fail: new Error('Request timed out') });
		await sync.refresh(failing);
		await sync.refresh(failing);
		assert.equal(workspace.root(), '/cwd');
		assert.equal(failing.calls, 1);
		assert.equal(warnings.length, 1);
		assert.match(warnings[0]!, /HARNESS_ROOT/);
	});
});

describe('IsolatedEnv (REQ-008 AC4)', () => {
	const URL_KEY = 'KNOWLEDGE_EMBEDDINGS_URL';
	const MODEL_KEY = 'KNOWLEDGE_EMBEDDINGS_MODEL';
	const LAUNCH_KEY = 'KNOWLEDGE_TEST_LAUNCH_ONLY';

	test('a .env value read for one root never applies to a call for another; launch env wins', async () => {
		const a = tempDir('knowledge-env-a-');
		const b = tempDir('knowledge-env-b-');
		fs.writeFileSync(
			path.join(a, '.env'),
			`${URL_KEY}=http://a.example/v1\n${MODEL_KEY}=model-a\n${LAUNCH_KEY}=from-a\n`,
		);
		fs.writeFileSync(path.join(b, '.env.local'), `${MODEL_KEY}=model-b\n${LAUNCH_KEY}=from-b\n`);

		const saved = Object.fromEntries([URL_KEY, MODEL_KEY, LAUNCH_KEY].map((key) => [key, process.env[key]]));
		delete process.env[URL_KEY];
		delete process.env[MODEL_KEY];
		process.env[LAUNCH_KEY] = 'from-launch';
		try {
			const isolated = new IsolatedEnv();
			const read = (root: string) =>
				isolated.run(() => {
					loadEnv(root);
					return { url: process.env[URL_KEY], model: process.env[MODEL_KEY], launch: process.env[LAUNCH_KEY] };
				});

			assert.deepEqual(await read(a), { url: 'http://a.example/v1', model: 'model-a', launch: 'from-launch' });
			assert.deepEqual(await read(b), { url: undefined, model: 'model-b', launch: 'from-launch' });
			assert.deepEqual(await read(a), { url: 'http://a.example/v1', model: 'model-a', launch: 'from-launch' });
		} finally {
			for (const [key, value] of Object.entries(saved)) {
				if (value === undefined) delete process.env[key];
				else process.env[key] = value;
			}
		}
	});

	test('runs calls one at a time, in order, and a failing call does not block the next', async () => {
		const isolated = new IsolatedEnv({});
		const order: string[] = [];
		const slow = isolated.run(async () => {
			order.push('slow:start');
			await new Promise((resolve) => setTimeout(resolve, 20));
			order.push('slow:end');
		});
		const failing = isolated.run(() => {
			order.push('failing');
			throw new Error('boom');
		});
		const fast = isolated.run(() => {
			order.push('fast');
			return 42;
		});
		await slow;
		await assert.rejects(failing, /boom/);
		assert.equal(await fast, 42);
		assert.deepEqual(order, ['slow:start', 'slow:end', 'failing', 'fast']);
	});
});

describe('knowledge (stdio, client roots)', () => {
	test('AC1: without HARNESS_ROOT, answers for the root the client reports, not the working directory', async () => {
		const project = tempDir('knowledge-roots-');
		const registry = path.join(project, '.harness/state/registry.json');
		fs.mkdirSync(path.dirname(registry), { recursive: true });
		const slices = ['a', 'b', 'c'].map((id) => ({ slice_id: `roots-${id}`, status: 'in_progress', mode: 'lite' }));
		fs.writeFileSync(registry, JSON.stringify({ slices }));
		const { HARNESS_ROOT: _drop, ...env } = process.env as Record<string, string>;

		const client = new Client({ name: 'e2e', version: '0' }, { capabilities: { roots: {} } });
		let asked = 0;
		client.setRequestHandler('roots/list', async () => {
			asked += 1;
			return { roots: [{ uri: pathToFileURL(project).href, name: 'project' }] };
		});
		await client.connect(
			new StdioClientTransport({
				command: process.execPath,
				args: ['--import', TSX, MAIN, '--stdio'],
				cwd: tempDir('knowledge-cwd-'),
				env: { ...env, TSX_TSCONFIG_PATH: path.resolve(MAIN, '../../tsconfig.json') },
				stderr: 'ignore',
			}),
		);
		try {
			const result = await client.callTool({ name: 'pipeline_status', arguments: {} });
			assert.notEqual(result.isError, true);
			assert.ok(asked >= 1, 'the server asked the client for its roots');
			const text = (result.content as Array<{ text?: string }>)[0]?.text ?? '';
			assert.equal(JSON.parse(text).slices.total, 3, 'read from the client root, not the empty working directory');
		} finally {
			await client.close();
		}
	});
});

describe('REQ-008 AC4: a HARNESS_ROOT that names no folder counts as unset (as spec-drift)', () => {
	// biome-ignore lint/suspicious/noTemplateCurlyInString: the unexpanded host placeholders an MCP config may pass verbatim
	for (const value of ['', '   ', '${workspaceFolder}', '${env:HOME}/repo']) {
		test(`HARNESS_ROOT=${JSON.stringify(value)} falls back to client roots`, () => {
			assert.equal(validateEnv({ HARNESS_ROOT: value }).HARNESS_ROOT, undefined);
		});
	}

	test('a real path is still pinned, resolved to absolute', () => {
		assert.equal(validateEnv({ HARNESS_ROOT: 'repo' }).HARNESS_ROOT, path.resolve('repo'));
	});
});
