/**
 * TASK-082, TASK-117: coverage, project root and paging end to end over stdio (REQ-007 c3, c6, c8, c9, c10;
 * REQ-005 c1; REQ-006 c2; ADR-010).
 *
 * Every test spawns the built server (`node bin/qa-studio.mjs`, no command = MCP on stdio) through the
 * `@modelcontextprotocol/client` stdio transport, with only the environment given here, and works on a temp copy of
 * `test/fixtures/project` (removed afterwards). The fixture has no harness folder, so coverage runs on a plain project.
 */
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const PACKAGE_ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const BIN = join(PACKAGE_ROOT, 'bin/qa-studio.mjs');
const FIXTURE_PROJECT = join(PACKAGE_ROOT, 'test/fixtures/project');
const PAGE_LIMIT_BYTES = 8192;

const temps: string[] = [];
after(() => {
	for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

/** A temp copy of the fixture project (real path, so the reported root compares equal). */
function fixtureCopy(): string {
	const root = realpathSync(mkdtempSync(join(tmpdir(), 'qa-studio-e2e-coverage-')));
	temps.push(root);
	cpSync(FIXTURE_PROJECT, root, { recursive: true });
	return root;
}

interface ToolResult {
	readonly text: string;
	readonly structured: Record<string, unknown>;
	readonly isError: boolean;
}

interface Server {
	readonly call: (name: string, args?: Record<string, unknown>) => Promise<ToolResult>;
	readonly close: () => Promise<void>;
}

/** Where every test server is started: an empty directory that is no project (removed afterwards). */
const LAUNCH_DIR = realpathSync(mkdtempSync(join(tmpdir(), 'qa-studio-e2e-launch-')));
temps.push(LAUNCH_DIR);

/**
 * Starts the built server with only PATH, HOME and the given project root variable (when not undefined). With
 * `openRoots` the client declares the roots capability and answers `roots/list` with them, as a host with an open
 * project does; without it the client has no roots.
 */
async function startServer(projectRoot: string | undefined, openRoots?: () => readonly string[]): Promise<Server> {
	const env: Record<string, string> = {};
	for (const key of ['PATH', 'HOME']) {
		const value = process.env[key];
		if (value !== undefined) env[key] = value;
	}
	if (projectRoot !== undefined) env['QA_STUDIO_PROJECT_ROOT'] = projectRoot;
	const client = new Client(
		{ name: 'qa-studio-e2e', version: '0' },
		openRoots === undefined ? {} : { capabilities: { roots: {} } },
	);
	if (openRoots !== undefined) {
		client.setRequestHandler('roots/list', () => ({
			roots: openRoots().map((root) => ({ uri: pathToFileURL(root).href })),
		}));
	}
	await client.connect(
		new StdioClientTransport({ command: process.execPath, args: [BIN], cwd: LAUNCH_DIR, env, stderr: 'ignore' }),
	);
	return {
		call: async (name, args = {}) => {
			const result = (await client.callTool({ name, arguments: args })) as {
				content: { type: string; text?: string }[];
				structuredContent?: Record<string, unknown>;
				isError?: boolean;
			};
			const first = result.content[0];
			assert.equal(first?.type, 'text');
			return { text: first.text ?? '', structured: result.structuredContent ?? {}, isError: result.isError === true };
		},
		close: () => client.close(),
	};
}

const firstLine = (text: string): string => text.split('\n')[0] ?? '';
const bytes = (text: string): number => Buffer.byteLength(text, 'utf8');

test('REQ-007 c3, REQ-005 c1: qa_coverage on a project without the harness folder returns coverage rows', async () => {
	const root = fixtureCopy();
	const server = await startServer(root);
	try {
		const result = await server.call('qa_coverage');
		assert.equal(result.isError, false, result.text);
		assert.equal(result.structured['outcome'], 'ok');
		const rows = result.structured['rows'] as { requirementRef: string; caseId: string }[];
		assert.ok(Array.isArray(rows) && rows.length > 0, 'coverage has rows');
		const ids = rows.map((r) => `${r.requirementRef} ${r.caseId}`);
		assert.ok(ids.includes('PROJ-142 TC-001'), ids.join(', '));
		assert.match(result.text, /^- PROJ-142 TC-001: /m);
	} finally {
		await server.close();
	}
});

test('REQ-007 c6: the first text line names the project root and its source', async () => {
	const root = fixtureCopy();
	const server = await startServer(root);
	try {
		const result = await server.call('qa_coverage');
		assert.equal(firstLine(result.text), `Project root: ${root} (from env).`);
	} finally {
		await server.close();
	}
});

test('REQ-007 c8: with QA_STUDIO_PROJECT_ROOT unset and a client without roots, the root is the working directory', async () => {
	const server = await startServer(undefined);
	try {
		const result = await server.call('qa_project');
		assert.equal(firstLine(result.text), `Project root: ${LAUNCH_DIR} (from cwd).`);
		assert.ok(statSync(LAUNCH_DIR).isDirectory());
	} finally {
		await server.close();
	}
});

test('REQ-007 c8: with QA_STUDIO_PROJECT_ROOT unset the root is the project the client has open, and follows it', async () => {
	const first = fixtureCopy();
	const second = fixtureCopy();
	let open = first;
	const server = await startServer(undefined, () => [open]);
	try {
		assert.equal(firstLine((await server.call('qa_project')).text), `Project root: ${first} (from client-roots).`);
		open = second;
		const coverage = await server.call('qa_coverage');
		assert.equal(coverage.isError, false, coverage.text);
		assert.equal(firstLine(coverage.text), `Project root: ${second} (from client-roots).`);
		assert.deepEqual(coverage.structured['project'], { root: second, source: 'client-roots' });
	} finally {
		await server.close();
	}
});

// biome-ignore lint/suspicious/noTemplateCurlyInString: the unexpanded host placeholder an MCP config may pass verbatim
const WORKSPACE_FOLDER_LITERAL = '${workspaceFolder}';

// Until ADR-010 this value was a PROJECT_ROOT_INVALID fault on every tool: a host that does not expand the placeholder
// (Claude Desktop) could not use a user-level entry at all. It now counts as unset (REQ-007 c9).
test(`REQ-007 c9: QA_STUDIO_PROJECT_ROOT=${WORKSPACE_FOLDER_LITERAL} counts as unset: the project the client has open is used`, async () => {
	const root = fixtureCopy();
	const server = await startServer(WORKSPACE_FOLDER_LITERAL, () => [root]);
	try {
		const result = await server.call('qa_coverage');
		assert.equal(result.isError, false, result.text);
		assert.equal(firstLine(result.text), `Project root: ${root} (from client-roots).`);
	} finally {
		await server.close();
	}
});

test(`REQ-007 c9: QA_STUDIO_PROJECT_ROOT=${WORKSPACE_FOLDER_LITERAL} with a client without roots falls to the working directory`, async () => {
	const server = await startServer(WORKSPACE_FOLDER_LITERAL);
	try {
		const result = await server.call('qa_project');
		assert.equal(result.isError, false, result.text);
		assert.equal(firstLine(result.text), `Project root: ${LAUNCH_DIR} (from cwd).`);
	} finally {
		await server.close();
	}
});

test('REQ-007 c10: QA_STUDIO_PROJECT_ROOT naming a missing absolute path is a PROJECT_ROOT_INVALID fault, even with an open project; the server keeps running', async () => {
	const missing = join(LAUNCH_DIR, 'qa-studio-e2e-no-such-project');
	const server = await startServer(missing, () => [fixtureCopy()]);
	try {
		const result = await server.call('qa_coverage');
		assert.equal(result.isError, true);
		assert.match(result.text, /PROJECT_ROOT_INVALID/);
		assert.ok(result.text.includes(missing), result.text);
		// Still serving: a second call answers the same fault instead of a closed transport.
		const again = await server.call('qa_coverage');
		assert.equal(again.isError, true);
		assert.match(again.text, /PROJECT_ROOT_INVALID/);
	} finally {
		await server.close();
	}
});

test('REQ-006 c2: a coverage result over 8 KB pages through qa_next_page, every item once, each page <= 8 KB', async () => {
	const root = fixtureCopy();
	const template = readFileSync(join(root, 'qa/cases/PROJ-142/TC-001.yaml'), 'utf8');
	const ref = 'PROJ-777';
	mkdirSync(join(root, 'qa/cases', ref), { recursive: true });
	const generated: string[] = [];
	for (let n = 100; n < 400; n++) {
		const id = `TC-${n}`;
		generated.push(id);
		writeFileSync(
			join(root, 'qa/cases', ref, `${id}.yaml`),
			template
				.replace(/^id: .*$/m, `id: ${id}`)
				.replace(/^title: .*$/m, `title: Generated scenario ${n} keeps the checkout consistent`)
				.replace(/^requirement_ref: .*$/m, `requirement_ref: ${ref}`),
		);
	}

	const server = await startServer(root);
	try {
		const first = await server.call('qa_coverage');
		assert.equal(first.isError, false, first.text);
		const pages = first.structured['pages'] as number;
		const resultId = first.structured['result_id'] as string;
		assert.ok(pages > 1, `paged into ${pages} pages`);
		assert.equal(typeof resultId, 'string');

		const texts = [first.text];
		for (let page = 2; page <= pages; page++) {
			const next = await server.call('qa_next_page', { result_id: resultId, page });
			assert.equal(next.isError, false, next.text);
			assert.equal(next.structured['page'], page);
			texts.push(next.text);
		}
		for (const [i, text] of texts.entries()) {
			assert.ok(bytes(text) <= PAGE_LIMIT_BYTES, `page ${i + 1} is ${bytes(text)} bytes`);
			assert.equal(firstLine(text), `Project root: ${root} (from env).`);
		}

		const itemNames = texts.flatMap((text) =>
			text
				.split('\n')
				.filter((line) => line.startsWith('- '))
				.map((line) => line.replace(/^- /, '').split(': ')[0] ?? ''),
		);
		assert.equal(new Set(itemNames).size, itemNames.length, 'no item appears on two pages');
		const count = (name: string): number => itemNames.filter((n) => n === name).length;
		for (const id of generated) {
			assert.equal(count(`${ref} ${id}`), 1, `row ${ref} ${id}`);
			assert.equal(count(`gap ${ref} ${id}`), 1, `gap ${ref} ${id}`);
		}
		assert.equal(count('PROJ-142 TC-001'), 1);
		assert.equal(count('counts'), 1);
	} finally {
		await server.close();
	}
});
