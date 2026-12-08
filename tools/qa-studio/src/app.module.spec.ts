/** TASK-077, TASK-103: the app module wires every P2 and P3 tool, prompt and view; stdout stays the protocol channel. */
import 'reflect-metadata';

import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import type { INestApplication } from '@nestjs/common';
import { connectMcpClient } from '@nestjs/mcp/testing';
import { Test, type TestingModule } from '@nestjs/testing';

import { AppModule, QA_RUNTIME, type QaRuntime, SERVER_INSTRUCTIONS } from './app.module.ts';
import { bootstrap } from './main.ts';
import { QA_STUDIO_APP_VIEWS, viewResourceUri } from './mcp/mcp-app.util.ts';
import type { ToolOutput } from './mcp/result-presenter.ts';

const FIXTURE = realpathSync(fileURLToPath(new URL('../test/fixtures/project', import.meta.url)));
const FIXTURE_RESULTS = realpathSync(fileURLToPath(new URL('../test/fixtures/results', import.meta.url)));
/** An unexpanded host placeholder, built from parts so the literal needs no lint suppression. */
const DOLLAR = '$';
const WORKSPACE_FOLDER = `${DOLLAR}{workspaceFolder}`;

const P2_TOOLS = [
	'qa_review_testability',
	'qa_show_review',
	'qa_propose_cases',
	'qa_edit_proposed_case',
	'qa_approve_case',
	'qa_coverage',
	'qa_project',
	'qa_requirements',
	'qa_next_page',
];

const P3_TOOLS = ['qa_automate', 'qa_submit_change', 'qa_resolve_change', 'qa_triage', 'qa_triage_action'];

/** The 14 tools of design §6 (P2 + P3). */
const ALL_TOOLS = [...P2_TOOLS, ...P3_TOOLS];

const ALL_PROMPTS = ['qa-review', 'qa-cases', 'qa-automate', 'qa-triage'];

/** Node's test runner reports from the child process over stdout as v8-serialized frames (0xFF 0x0F header). */
const isRunnerFrame = (chunk: unknown): boolean =>
	chunk instanceof Uint8Array && chunk.length > 1 && chunk[0] === 0xff && chunk[1] === 0x0f;

/** Records every stdout write that is not the test runner's own frame, still passing all writes through. */
function watchStdout(): { readonly writes: string[]; restore(): void } {
	const writes: string[] = [];
	const original = process.stdout.write;
	process.stdout.write = function (this: typeof process.stdout, chunk: unknown, ...rest: unknown[]) {
		if (!isRunnerFrame(chunk)) writes.push(String(chunk));
		return (original as (...args: unknown[]) => boolean).call(this, chunk, ...rest);
	} as typeof process.stdout.write;
	return {
		writes,
		restore: () => {
			process.stdout.write = original;
		},
	};
}

const textOf = (result: { content?: unknown }): string => {
	const first = (result.content as { type?: string; text?: string }[] | undefined)?.[0];
	return first?.text ?? '';
};

async function boot(
	env: Record<string, string | undefined>,
	extra: { distUiDir?: string; cwd?: string } = {},
): Promise<{ moduleRef: TestingModule; client: Client; logs: string[] }> {
	const logs: string[] = [];
	const moduleRef = await Test.createTestingModule({
		imports: [AppModule.forRoot({ env, logSink: (line) => logs.push(line), ...extra })],
	}).compile();
	const client = await connectMcpClient(moduleRef);
	return { moduleRef, client, logs };
}

describe('AppModule (P2 MCP server)', () => {
	let stdout: ReturnType<typeof watchStdout>;
	let moduleRef: TestingModule;
	let client: Client;
	let logs: string[];
	let noViews: string;

	before(async () => {
		stdout = watchStdout();
		noViews = mkdtempSync(join(tmpdir(), 'qa-studio-no-views-'));
		({ moduleRef, client, logs } = await boot({ QA_STUDIO_PROJECT_ROOT: FIXTURE }, { distUiDir: noViews }));
	});

	after(async () => {
		await client?.close();
		await moduleRef?.close();
		stdout?.restore();
		rmSync(noViews, { recursive: true, force: true });
	});

	test('REQ-006 c5, REQ-003 c1, REQ-004 c1: tools/list has exactly the 14 tools of design §6', async () => {
		const { tools } = await client.listTools();
		assert.deepEqual(tools.map((t) => t.name).sort(), [...ALL_TOOLS].sort());
	});

	test('REQ-006 c5: prompts/list has exactly qa-review, qa-cases, qa-automate and qa-triage', async () => {
		const { prompts } = await client.listPrompts();
		assert.deepEqual(prompts.map((p) => p.name).sort(), [...ALL_PROMPTS].sort());
	});

	test('REQ-006 c5: resources/list has the four ui:// views (testability, cases, coverage, triage)', async () => {
		const { resources } = await client.listResources();
		const uris = resources.map((r) => r.uri).sort();
		assert.deepEqual(
			uris.filter((u) => u.startsWith('ui://')),
			QA_STUDIO_APP_VIEWS.map((view) => viewResourceUri(view)).sort(),
		);
	});

	test('REQ-006 c5: the server instructions name the tool sequence of each prompt (S2 fallback)', () => {
		const instructions = client.getInstructions() ?? '';
		assert.equal(instructions, SERVER_INSTRUCTIONS);
		for (const name of ALL_TOOLS) assert.match(instructions, new RegExp(name));
		for (const name of ALL_PROMPTS) assert.match(instructions, new RegExp(name));
	});

	test('REQ-001 c3, c7: the server instructions say the review runs first and qa_show_review opens the view once it is accepted', () => {
		assert.match(
			SERVER_INSTRUCTIONS,
			/qa_review_testability \{text, verdicts\}[^.]*accepted[^.]*qa_show_review \{review_id\}/,
		);
	});

	test('REQ-003 c1, REQ-004 c16: the server instructions name playwright-mcp as the default generator and healer, never test-agents', () => {
		assert.match(SERVER_INSTRUCTIONS, /qa_automate[^.]*generator playwright-mcp \(the default\)/);
		assert.match(SERVER_INSTRUCTIONS, /fix_test[^.]*healer playwright-mcp \(the default\)/);
		assert.doesNotMatch(SERVER_INSTRUCTIONS, /Test Agents directive \(default\)/i);
		assert.doesNotMatch(SERVER_INSTRUCTIONS, /test-agents[^,;.]*\(?(the )?default/i);
		assert.match(SERVER_INSTRUCTIONS, /generator test-agents[^;]*not verified/);
		assert.match(SERVER_INSTRUCTIONS, /healer test-agents[^;]*not verified/);
	});

	test('REQ-004 c1: qa_triage reads local results and its triage_read event reaches the stderr logger', async () => {
		const result = await client.callTool({ name: 'qa_triage', arguments: { source: { paths: ['tests'] } } });
		assert.notEqual(result.isError, true, textOf(result));
		assert.ok(
			logs.some((line) => JSON.parse(line).event === 'triage_read'),
			'expected a triage_read log line from the TriageService wired with events',
		);
	});

	test('REQ-003 c1: qa_automate is served (an unknown case is a result, not a protocol error)', async () => {
		const result = await client.callTool({ name: 'qa_automate', arguments: { case_id: 'TC-999' } });
		assert.ok(textOf(result).length > 0);
	});

	test('REQ-007 c3: qa_coverage on a project without the harness returns rows and names the root', async () => {
		const result = await client.callTool({ name: 'qa_coverage', arguments: {} });
		assert.notEqual(result.isError, true, textOf(result));
		const sc = result.structuredContent as { rows?: unknown[]; project?: { root?: string; source?: string } };
		assert.ok(Array.isArray(sc.rows) && sc.rows.length > 0, 'expected coverage rows');
		assert.deepEqual(sc.project, { root: FIXTURE, source: 'env' });
		assert.match(textOf(result), new RegExp(`^Project root: ${FIXTURE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
	});

	test('REQ-006 c5: a view that is not built reads as a protocol error naming the build, not "Internal server error"', async () => {
		await assert.rejects(client.readResource({ uri: 'ui://qa-studio/coverage.html' }), (error: Error) => {
			assert.match(error.message, /pnpm -C tools\/qa-studio build/);
			assert.doesNotMatch(error.message, /Internal server error/);
			return true;
		});
	});

	test('REQ-006 c5: logs go to the injected stderr sink and nothing reached stdout', () => {
		assert.ok(
			logs.some((line) => JSON.parse(line).event === 'tool_call'),
			'expected a tool_call log line',
		);
		assert.deepEqual(stdout.writes, []);
	});
});

/** An absolute path that does not exist: the one kind of variable value that still fails closed (REQ-007 c10). */
const MISSING_ROOT = join(tmpdir(), 'qa-studio-no-such-project-root');

describe('AppModule with an invalid project root', () => {
	let moduleRef: TestingModule;
	let client: Client;

	before(async () => {
		// Booting must not throw: the host shows the fault per call instead of a dead server.
		// Until ADR-010 this suite used the unexpanded `${workspaceFolder}` placeholder as the invalid value. A
		// placeholder now counts as unset (REQ-007 c9, next suites), so the fail-closed rule is pinned with a missing
		// absolute path instead.
		({ moduleRef, client } = await boot({ QA_STUDIO_PROJECT_ROOT: MISSING_ROOT }, { cwd: FIXTURE }));
	});

	after(async () => {
		await client?.close();
		await moduleRef?.close();
	});

	for (const [name, args] of [
		['qa_coverage', {}],
		['qa_project', {}],
		['qa_requirements', {}],
		['qa_propose_cases', { text: '- Given a cart, when the user pays, then the order is confirmed.' }],
		['qa_review_testability', { text: '- Given a cart, when the user pays, then the order is confirmed.' }],
		['qa_show_review', { review_id: 'any' }],
		['qa_automate', { case_id: 'TC-001' }],
		['qa_triage', {}],
	] as const) {
		test(`REQ-007 c10: ${name} returns the PROJECT_ROOT_INVALID fault naming the missing path, with no fallback to the working directory`, async () => {
			const result = await client.callTool({ name, arguments: args });
			assert.equal(result.isError, true);
			assert.equal((result.structuredContent as { code?: string }).code, 'PROJECT_ROOT_INVALID');
			assert.ok(textOf(result).includes(MISSING_ROOT), textOf(result));
			assert.equal(textOf(result).split('\n')[0], 'Project root: not resolved.');
		});
	}
});

describe('AppModule with an unexpanded placeholder and no client roots (ADR-010)', () => {
	let moduleRef: TestingModule;
	let client: Client;

	before(async () => {
		// The in-memory test client goes through the HTTP handler, which has no server→client roots/list.
		({ moduleRef, client } = await boot({ QA_STUDIO_PROJECT_ROOT: WORKSPACE_FOLDER }, { cwd: FIXTURE }));
	});

	after(async () => {
		await client?.close();
		await moduleRef?.close();
	});

	for (const name of ['qa_project', 'qa_coverage', 'qa_review_testability'] as const) {
		test(`REQ-007 c9: ${name} treats the placeholder as unset and works on the working directory`, async () => {
			const args =
				name === 'qa_review_testability' ? { text: '- Given a cart, when the user pays, then it is paid.' } : {};
			const result = await client.callTool({ name, arguments: args });
			assert.notEqual(result.isError, true, textOf(result));
			assert.equal(textOf(result).split('\n')[0], `Project root: ${FIXTURE} (from cwd).`);
			assert.deepEqual((result.structuredContent as { project?: unknown }).project, { root: FIXTURE, source: 'cwd' });
		});
	}
});

/** A minimal MCP client over the real stdio transport of `bootstrap`, in the 2025 (`initialize`) era a host uses. */
async function stdioHost(options: {
	readonly env: Record<string, string | undefined>;
	readonly cwd: string;
	/** The roots to answer `roots/list` with; `undefined` declares no roots capability and answers "Method not found". */
	readonly roots: (() => readonly string[]) | undefined;
}) {
	const stdin = new PassThrough();
	const out = new PassThrough();
	const logs: string[] = [];
	const running = bootstrap({
		env: options.env,
		cwd: options.cwd,
		stdin,
		stdout: out,
		logSink: (line) => logs.push(line),
	});
	const pending = new Map<number, (message: Record<string, unknown>) => void>();
	const send = (message: Record<string, unknown>) => stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
	let rootsRequests = 0;
	let buffer = '';
	out.on('data', (chunk: Buffer) => {
		buffer += chunk.toString();
		for (let end = buffer.indexOf('\n'); end >= 0; end = buffer.indexOf('\n')) {
			const line = buffer.slice(0, end).trim();
			buffer = buffer.slice(end + 1);
			if (line === '') continue;
			const message = JSON.parse(line) as Record<string, unknown>;
			if (message.method === 'roots/list') {
				rootsRequests += 1;
				if (options.roots === undefined) {
					send({ id: message.id, error: { code: -32601, message: 'Method not found' } });
				} else {
					const roots = options.roots().map((root) => ({ uri: pathToFileURL(root).href, name: 'project' }));
					send({ id: message.id, result: { roots } });
				}
			} else if (typeof message.id === 'number' && message.method === undefined) {
				pending.get(message.id)?.(message);
				pending.delete(message.id);
			}
		}
	});
	let nextId = 0;
	const request = (method: string, params: Record<string, unknown>) =>
		new Promise<Record<string, unknown>>((resolve) => {
			nextId += 1;
			pending.set(nextId, resolve);
			send({ id: nextId, method, params });
		});
	await request('initialize', {
		protocolVersion: '2025-06-18',
		capabilities: options.roots === undefined ? {} : { roots: { listChanged: true } },
		clientInfo: { name: 'app-module-stdio', version: '0' },
	});
	send({ method: 'notifications/initialized' });
	return {
		logs,
		rootsRequests: () => rootsRequests,
		callTool: async (name: string, args: Record<string, unknown> = {}) => {
			const response = await request('tools/call', { name, arguments: args });
			return response.result as { content?: unknown; structuredContent?: Record<string, unknown>; isError?: boolean };
		},
		close: async () => {
			stdin.end();
			await running;
		},
	};
}

describe('AppModule over stdio: the project root follows the MCP client roots (ADR-010)', () => {
	let other: string;

	before(() => {
		other = realpathSync(mkdtempSync(join(tmpdir(), 'qa-studio-other-project-')));
		cpSync(FIXTURE, other, { recursive: true });
	});

	after(() => {
		rmSync(other, { recursive: true, force: true });
	});

	test('REQ-007 c8, c9: with QA_STUDIO_PROJECT_ROOT left as the placeholder, qa_project reports the root the client has open, and follows it when it changes', async () => {
		// The existing user-level entry: the host did not expand the placeholder. Until ADR-010 this was
		// PROJECT_ROOT_INVALID on every tool; now the client's first file:// root decides.
		let open = FIXTURE;
		const host = await stdioHost({
			env: { QA_STUDIO_PROJECT_ROOT: WORKSPACE_FOLDER },
			cwd: tmpdir(),
			roots: () => [open],
		});
		try {
			const first = await host.callTool('qa_project');
			assert.notEqual(first.isError, true, textOf(first));
			assert.equal(textOf(first).split('\n')[0], `Project root: ${FIXTURE} (from client-roots).`);
			assert.deepEqual(first.structuredContent?.project, { root: FIXTURE, source: 'client-roots' });

			open = other;
			const second = await host.callTool('qa_coverage');
			assert.equal(textOf(second).split('\n')[0], `Project root: ${other} (from client-roots).`);
			assert.equal(host.rootsRequests(), 2, 'roots/list is asked before each call');
		} finally {
			await host.close();
		}
	});

	test('REQ-007 c8: qa_review_testability, which opens no project context, names the same client root', async () => {
		const host = await stdioHost({ env: {}, cwd: tmpdir(), roots: () => [FIXTURE] });
		try {
			const result = await host.callTool('qa_review_testability', {
				text: '- Given a cart, when the user pays, then the order is confirmed.',
			});
			assert.equal(textOf(result).split('\n')[0], `Project root: ${FIXTURE} (from client-roots).`);
		} finally {
			await host.close();
		}
	});

	test('REQ-007 c6: an explicit QA_STUDIO_PROJECT_ROOT wins over the client roots', async () => {
		const host = await stdioHost({ env: { QA_STUDIO_PROJECT_ROOT: other }, cwd: tmpdir(), roots: () => [FIXTURE] });
		try {
			const result = await host.callTool('qa_project');
			assert.equal(textOf(result).split('\n')[0], `Project root: ${other} (from env).`);
		} finally {
			await host.close();
		}
	});

	test('REQ-007 c8: a client without roots gets the working directory, is asked at most once, and one warning names the root and the variable', async () => {
		const host = await stdioHost({ env: {}, cwd: FIXTURE, roots: undefined });
		try {
			for (let i = 0; i < 3; i++) {
				const result = await host.callTool('qa_project');
				assert.equal(textOf(result).split('\n')[0], `Project root: ${FIXTURE} (from cwd).`);
			}
			assert.ok(host.rootsRequests() <= 1, `asked ${host.rootsRequests()} times`);
			const warnings = host.logs.filter((line) => /roots\/list/.test(line));
			assert.equal(warnings.length, 1, host.logs.join('\n'));
			assert.match(warnings[0] ?? '', /QA_STUDIO_PROJECT_ROOT/);
			assert.ok((warnings[0] ?? '').includes(FIXTURE), warnings[0]);
		} finally {
			await host.close();
		}
	});
});

describe('bootstrap (stdio)', () => {
	test('REQ-006 c5: serves stdio until stdin closes and writes nothing to stdout before a request', async () => {
		const stdin = new PassThrough();
		const out = new PassThrough();
		const written: string[] = [];
		out.on('data', (chunk: Buffer) => written.push(chunk.toString()));
		const errLines: string[] = [];
		const running = bootstrap({
			env: { QA_STUDIO_PROJECT_ROOT: FIXTURE },
			stdin,
			stdout: out,
			logSink: (line) => errLines.push(line),
		});
		setTimeout(() => stdin.end(), 50);
		await running;
		assert.deepEqual(written, []);
	});
});

describe('AppModule with an HTTP path (serve: one loopback process, ADR-008)', () => {
	let app: INestApplication;
	let base: string;
	const recorded: { tool: string; output: ToolOutput }[] = [];

	before(async () => {
		const moduleRef = await Test.createTestingModule({
			imports: [
				AppModule.forRoot({
					env: { QA_STUDIO_PROJECT_ROOT: FIXTURE },
					logSink: () => {},
					mcpHttpPath: '/mcp',
					onToolOutput: (tool, output) => recorded.push({ tool, output }),
				}),
			],
		}).compile();
		app = moduleRef.createNestApplication({ logger: false });
		await app.listen(0, '127.0.0.1');
		const { port } = app.getHttpServer().address() as AddressInfo;
		base = `http://127.0.0.1:${port}`;
	});

	after(async () => {
		await app?.close();
	});

	test('REQ-006 c5: /mcp serves the same tools over Streamable HTTP', async () => {
		const client = new Client({ name: 'app-module-http', version: '0' });
		await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`)));
		try {
			const names = (await client.listTools()).tools.map((t) => t.name);
			assert.deepEqual([...names].sort(), [...ALL_TOOLS].sort());
			const result = await client.callTool({ name: 'qa_coverage', arguments: {} });
			assert.notEqual(result.isError, true, textOf(result));
		} finally {
			await client.close();
		}
	});

	test('REQ-006 c4: /mcp refuses a foreign Host with a bare 403', async () => {
		const url = new URL(`${base}/mcp`);
		const status = await new Promise<number | undefined>((resolve, reject) => {
			const req = request(
				{
					host: url.hostname,
					port: url.port,
					path: url.pathname,
					method: 'POST',
					headers: {
						host: 'evil.example',
						'content-type': 'application/json',
						accept: 'application/json, text/event-stream',
					},
				},
				(res) => {
					res.resume();
					resolve(res.statusCode);
				},
			);
			req.on('error', reject);
			req.end('{}');
		});
		assert.equal(status, 403);
	});

	test('REQ-006 c7: onToolOutput receives each ok ToolOutput with its tool name (for /text latest views)', async () => {
		const ok = recorded.find((r) => r.tool === 'qa_coverage');
		assert.ok(ok, 'expected qa_coverage to be recorded');
		assert.ok(ok.output.items.length > 0);
		const before = recorded.length;
		const client = new Client({ name: 'app-module-http', version: '0' });
		await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`)));
		try {
			// An unknown page is the RESULT_EXPIRED fault; a text without a requirement ref is a refusal: neither is recorded.
			const fault = await client.callTool({ name: 'qa_next_page', arguments: { result_id: 'nope', page: 2 } });
			assert.equal(fault.isError, true);
			const refused = await client.callTool({
				name: 'qa_propose_cases',
				arguments: { text: '- Given a cart, when the user pays, then the order is confirmed.' },
			});
			assert.equal((refused.structuredContent as { outcome?: string }).outcome, 'refused', textOf(refused));
		} finally {
			await client.close();
		}
		assert.equal(recorded.length, before);
	});

	test('REQ-006 c7: QA_RUNTIME exposes the presenter, redactor, project and openContext for the /text deps', async () => {
		const runtime = app.get<QaRuntime>(QA_RUNTIME);
		assert.equal(runtime.project?.root, FIXTURE);
		assert.equal(typeof runtime.redactor.redact, 'function');
		const context = await runtime.openContext();
		assert.ok(runtime.fsOf(context));
	});
});

/** A marker inside every submitted file: no event line may carry it (design §8, REQ-006 c8: no content in events). */
const CONTENT_MARKER = 'qa-studio-content-marker-7f3a';

/** A Playwright test for TC-001 as a host would submit it (QA Studio never runs it). */
const hostTest = (url: string): string =>
	[
		"import { expect, test } from '@playwright/test';",
		'',
		`test('${CONTENT_MARKER}', { tag: ['@TC-001'] }, async ({ page }) => {`,
		`\tawait page.goto('${url}');`,
		"\tawait expect(page.getByTestId('account-menu')).toBeVisible();",
		'});',
		'',
	].join('\n');

const CASE_STORY = '- AC-1: A registered user signs in with a valid email and password and sees the account menu.';

describe('AppModule domain events (TASK-067, TASK-097, TASK-098, TASK-103; design §8)', () => {
	let projectRoot: string;
	let moduleRef: TestingModule;
	let client: Client;
	let logs: string[];

	const call = (name: string, args: Record<string, unknown>) => client.callTool({ name, arguments: args });
	const okOf = (result: Awaited<ReturnType<Client['callTool']>>): Record<string, unknown> => {
		const sc = (result.structuredContent ?? {}) as Record<string, unknown>;
		assert.notEqual(result.isError, true, textOf(result));
		assert.equal(sc['outcome'], 'ok', textOf(result));
		return sc;
	};
	const events = (): { event: string; [key: string]: unknown }[] =>
		logs.map((line) => JSON.parse(line)).filter((entry) => typeof entry.event === 'string');
	/** Runs `body` and returns the event lines named `name` it produced. */
	async function eventsDuring(name: string, body: () => Promise<void>): Promise<Record<string, unknown>[]> {
		const from = logs.length;
		await body();
		return logs
			.slice(from)
			.map((line) => JSON.parse(line) as Record<string, unknown>)
			.filter((entry) => entry['event'] === name);
	}
	const submit = (path: string, url = 'http://localhost:3000/login') =>
		call('qa_submit_change', {
			purpose: 'automate',
			case_id: 'TC-001',
			files: [{ path, content: hostTest(url) }],
		});

	before(async () => {
		projectRoot = realpathSync(mkdtempSync(join(tmpdir(), 'qa-studio-app-events-')));
		cpSync(FIXTURE, projectRoot, { recursive: true });
		cpSync(join(FIXTURE_RESULTS, 'allure-results'), join(projectRoot, 'results/allure-results'), { recursive: true });
		cpSync(join(FIXTURE_RESULTS, 'bruno'), join(projectRoot, 'results/bruno'), { recursive: true });
		({ moduleRef, client, logs } = await boot({ QA_STUDIO_PROJECT_ROOT: projectRoot }));
	});

	after(async () => {
		await client?.close();
		await moduleRef?.close();
		rmSync(projectRoot, { recursive: true, force: true });
	});

	test('REQ-006 c6, REQ-002 c4: qa_approve_case logs one case_approved line (id and ref, no case content)', async () => {
		const proposed = okOf(
			await call('qa_propose_cases', {
				text: CASE_STORY,
				requirement_ref: 'PROJ-142',
				cases: [
					{
						title: CONTENT_MARKER,
						kind: 'positive',
						type: 'web',
						priority: 'high',
						preconditions: 'A registered account; email in env QA_LOGIN_EMAIL',
						steps: ['Open the login page', 'Submit the form'],
						expected: 'The account menu is visible',
						credentials: ['QA_LOGIN_EMAIL'],
					},
				],
			}),
		);
		const lines = await eventsDuring('case_approved', async () => {
			okOf(await call('qa_approve_case', { proposal_id: proposed['proposal_id'], key: 'P-1' }));
		});
		assert.equal(lines.length, 1, JSON.stringify(lines));
		assert.equal(lines[0]?.['requirement_ref'], 'PROJ-142');
		assert.match(String(lines[0]?.['id']), /^TC-\d{3,}$/);
	});

	test('REQ-006 c6, REQ-003 c4, c5: qa_submit_change logs change_proposed and accept with confirm logs change_accepted', async () => {
		let changeId = '';
		const proposed = await eventsDuring('change_proposed', async () => {
			changeId = okOf(await submit('tests/e2e/login-events.spec.ts'))['change_id'] as string;
		});
		assert.equal(proposed.length, 1, JSON.stringify(proposed));
		assert.equal(proposed[0]?.['change_id'], changeId);
		const accepted = await eventsDuring('change_accepted', async () => {
			okOf(await call('qa_resolve_change', { change_id: changeId, decision: 'accept', confirm: true }));
		});
		assert.equal(accepted.length, 1, JSON.stringify(accepted));
		assert.equal(accepted[0]?.['change_id'], changeId);
	});

	test('REQ-006 c6, REQ-003 c6: qa_resolve_change reject logs change_rejected', async () => {
		const changeId = okOf(await submit('tests/e2e/login-rejected.spec.ts'))['change_id'] as string;
		const rejected = await eventsDuring('change_rejected', async () => {
			okOf(await call('qa_resolve_change', { change_id: changeId, decision: 'reject' }));
		});
		assert.equal(rejected.length, 1, JSON.stringify(rejected));
		assert.equal(rejected[0]?.['change_id'], changeId);
	});

	test('REQ-006 c6, REQ-004 c14: qa_triage_action mark_flaky logs change_proposed', async () => {
		const read = okOf(
			await call('qa_triage', {
				source: { paths: ['results/allure-results', 'results/bruno/bruno-junit.xml'] },
			}),
		);
		assert.equal(read['status'], 'done', JSON.stringify(read));
		const groups = read['groups'] as { group_id: string; results: { framework?: string }[] }[];
		const bruno = groups.find((g) => g.results.some((r) => r.framework === 'bruno'));
		assert.ok(bruno, JSON.stringify(groups.map((g) => g.group_id)));
		const proposed = await eventsDuring('change_proposed', async () => {
			okOf(
				await call('qa_triage_action', {
					triage_id: read['triage_id'],
					group_id: bruno.group_id,
					action: 'mark_flaky',
				}),
			);
		});
		assert.equal(proposed.length, 1, JSON.stringify(proposed));
	});

	test('REQ-006 c6, REQ-003 c8: an unlisted host is refused and logs allowlist_refusal naming the origin', async () => {
		const refusals = await eventsDuring('allowlist_refusal', async () => {
			const result = await submit('tests/e2e/evil-events.spec.ts', 'https://evil.example/login');
			assert.equal((result.structuredContent as { code?: string }).code, 'HOST_NOT_ALLOWED', textOf(result));
		});
		assert.equal(refusals.length, 1, JSON.stringify(refusals));
		assert.equal(refusals[0]?.['code'], 'HOST_NOT_ALLOWED');
		assert.deepEqual(refusals[0]?.['origins'], ['https://evil.example']);
	});

	test('REQ-006 c8: no event line carries submitted content, diffs or case text', () => {
		const domain = events().filter((e) =>
			['case_approved', 'change_proposed', 'change_accepted', 'change_rejected', 'allowlist_refusal'].includes(e.event),
		);
		assert.ok(domain.length >= 6, JSON.stringify(domain));
		for (const entry of domain) {
			const line = JSON.stringify(entry);
			assert.doesNotMatch(line, new RegExp(CONTENT_MARKER), line);
			assert.doesNotMatch(line, /page\.goto|@playwright\/test|account-menu/, line);
			for (const key of ['content', 'diff', 'files', 'case', 'text']) assert.equal(entry[key], undefined, line);
		}
	});
});
