/**
 * TASK-082: coverage, project root and paging end to end over stdio (REQ-007 c3, c6, c8; REQ-005 c1; REQ-006 c2).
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
import { fileURLToPath } from 'node:url';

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

/** Starts the built server with only PATH, HOME and the given project root variable (when not undefined). */
async function startServer(projectRoot: string | undefined): Promise<Server> {
	const env: Record<string, string> = {};
	for (const key of ['PATH', 'HOME']) {
		const value = process.env[key];
		if (value !== undefined) env[key] = value;
	}
	if (projectRoot !== undefined) env['QA_STUDIO_PROJECT_ROOT'] = projectRoot;
	const client = new Client({ name: 'qa-studio-e2e', version: '0' });
	await client.connect(
		new StdioClientTransport({ command: process.execPath, args: [BIN], cwd: tmpdir(), env, stderr: 'ignore' }),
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

test('REQ-007 c8: with QA_STUDIO_PROJECT_ROOT unset the root is the kit checkout', async () => {
	const server = await startServer(undefined);
	try {
		const result = await server.call('qa_coverage');
		const match = /^Project root: (.+) \(from kit-checkout\)\.$/.exec(firstLine(result.text));
		assert.ok(match, firstLine(result.text));
		const root = match[1] ?? '';
		assert.ok(statSync(root).isDirectory(), `${root} is a directory`);
	} finally {
		await server.close();
	}
});

// biome-ignore lint/suspicious/noTemplateCurlyInString: the unexpanded host placeholder an MCP config may pass verbatim
const WORKSPACE_FOLDER_LITERAL = '${workspaceFolder}';

test(`REQ-007 c6: QA_STUDIO_PROJECT_ROOT=${WORKSPACE_FOLDER_LITERAL} is a PROJECT_ROOT_INVALID fault naming it; the server keeps running`, async () => {
	const literal = WORKSPACE_FOLDER_LITERAL;
	const server = await startServer(literal);
	try {
		const result = await server.call('qa_coverage');
		assert.equal(result.isError, true);
		assert.match(result.text, /PROJECT_ROOT_INVALID/);
		assert.ok(result.text.includes(literal), result.text);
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
