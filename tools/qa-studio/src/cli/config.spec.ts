/**
 * C07 `config --client` (REQ-010 c1, c2; REQ-007 c6, c8, c9; ADR-010 decision 5, which replaces ADR-007 decision 5).
 */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { after, describe, test } from 'node:test';
import { CLIENTS, type ConfigCommandDeps, clientConfig, DEFAULT_BIN_PATH, runConfig } from './config.ts';

const temps: string[] = [];
after(() => {
	for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

function tempProject(config?: string): string {
	const dir = realpathSync(mkdtempSync(join(tmpdir(), 'qa-studio-config-')));
	temps.push(dir);
	if (config !== undefined) {
		mkdirSync(join(dir, 'qa'));
		writeFileSync(join(dir, 'qa', 'qa-studio.yaml'), config);
	}
	return dir;
}

const NODE = '/opt/node/v24.22.2/bin/node';
const BIN = '/kit/tools/qa-studio/bin/qa-studio.mjs';
/** Cursor's own variable, built from parts so the literal placeholder text needs no lint suppression. */
const DOLLAR = '$';
const WORKSPACE_FOLDER = `${DOLLAR}{workspaceFolder}`;

type Entry = { command: string; args: string[]; env?: Record<string, string> };
const entryOf = (out: string): Entry => {
	const entry = (JSON.parse(out) as { mcpServers: Record<string, Entry> }).mcpServers['qa-studio'];
	assert.ok(entry, out);
	return entry;
};

interface Run {
	readonly code: number;
	readonly out: string;
	readonly err: string;
}

async function run(argv: readonly string[], overrides: Partial<ConfigCommandDeps> = {}): Promise<Run> {
	let out = '';
	let err = '';
	const deps: ConfigCommandDeps = {
		stdout: (text) => {
			out += text;
		},
		stderr: (text) => {
			err += text;
		},
		env: {},
		cwd: overrides.cwd ?? tempProject(),
		execPath: NODE,
		binPath: BIN,
		...overrides,
	};
	const code = await runConfig(argv, deps);
	return { code, out, err };
}

const ALLOWLIST_CONFIG = [
	'version: 1',
	'environment_allowlist:',
	'  - origin: http://localhost:3000',
	'    source: playwright.config.ts',
	'    reviewed: true',
	'  - origin: https://staging.shop.example',
	'    source: bruno/environments/staging.bru',
	'    reviewed: false',
	'',
].join('\n');

describe('C07 config --client: the three client shapes (REQ-010 c1)', () => {
	test('REQ-010 c1: exactly three clients are accepted: cursor, claude-code, claude-desktop', () => {
		assert.deepEqual([...CLIENTS], ['cursor', 'claude-code', 'claude-desktop']);
	});

	for (const client of ['cursor', 'claude-desktop'] as const) {
		test(`REQ-010 c1, REQ-007 c6: with --project, ${client} prints mcpServers with absolute node, bin and project root`, async () => {
			const project = tempProject();
			const r = await run(['--client', client, '--project', project]);
			assert.equal(r.code, 0, r.err);
			const parsed = JSON.parse(r.out) as {
				mcpServers: Record<string, { command: string; args: string[]; env: Record<string, string> }>;
			};
			const entry = parsed.mcpServers['qa-studio'];
			assert.ok(entry);
			assert.equal(entry.command, NODE);
			assert.deepEqual(entry.args, [BIN]);
			assert.deepEqual(entry.env, { QA_STUDIO_PROJECT_ROOT: project });
			for (const p of [entry.command, ...entry.args, project]) assert.ok(isAbsolute(p), p);
		});
	}

	test('REQ-010 c1, REQ-007 c6: with --project, claude-code prints a user-scope `claude mcp add` with absolute paths', async () => {
		const project = tempProject();
		const r = await run(['--client', 'claude-code', '--project', project]);
		assert.equal(r.code, 0, r.err);
		const line = r.out.replaceAll(' \\\n  ', ' ').trim();
		assert.equal(line, `claude mcp add --scope user qa-studio -e QA_STUDIO_PROJECT_ROOT=${project} -- ${NODE} ${BIN}`);
	});

	test('REQ-010 c1: claude-code shell-quotes paths with spaces', () => {
		const text = clientConfig({
			client: 'claude-code',
			node: '/Apps/My Node/node',
			bin: BIN,
			project: "/work/it's here",
		});
		assert.match(text, /-e 'QA_STUDIO_PROJECT_ROOT=\/work\/it'\\''s here'/);
		assert.match(text, /-- '\/Apps\/My Node\/node' /);
	});

	test('REQ-010 c1: a relative --project, node and bin are printed resolved to absolute paths', async () => {
		const cwd = tempProject();
		mkdirSync(join(cwd, 'app'));
		const r = await run(['--client=cursor', '--project=app'], { cwd, execPath: 'node', binPath: 'bin/qa-studio.mjs' });
		assert.equal(r.code, 0, r.err);
		const entry = (JSON.parse(r.out) as { mcpServers: Record<string, { command: string; args: string[] }> }).mcpServers[
			'qa-studio'
		];
		assert.ok(entry);
		assert.equal(entry.command, join(cwd, 'node'));
		assert.deepEqual(entry.args, [join(cwd, 'bin/qa-studio.mjs')]);
		assert.match(r.out, new RegExp(`"QA_STUDIO_PROJECT_ROOT": "${join(cwd, 'app')}"`));
	});

	test('REQ-010 c1, REQ-007 c9: without --project, cursor prints the workspaceFolder variable so the entry follows the open folder', async () => {
		const r = await run(['--client', 'cursor']);
		assert.equal(r.code, 0, r.err);
		const entry = entryOf(r.out);
		assert.equal(entry.command, NODE);
		assert.deepEqual(entry.args, [BIN]);
		assert.deepEqual(entry.env, { QA_STUDIO_PROJECT_ROOT: WORKSPACE_FOLDER });
	});

	test('REQ-010 c1, REQ-007 c8: without --project, claude-desktop prints no project root at all', async () => {
		const r = await run(['--client', 'claude-desktop']);
		assert.equal(r.code, 0, r.err);
		const entry = entryOf(r.out);
		assert.equal(entry.command, NODE);
		assert.deepEqual(entry.args, [BIN]);
		assert.equal('env' in entry, false, r.out);
		assert.doesNotMatch(r.out, /QA_STUDIO_PROJECT_ROOT/);
	});

	test('REQ-010 c1, REQ-007 c8: without --project, claude-code prints "$PWD" for the shell to expand, and no --scope user', async () => {
		const r = await run(['--client', 'claude-code']);
		assert.equal(r.code, 0, r.err);
		const line = r.out.replaceAll(' \\\n  ', ' ').trim();
		assert.equal(line, `claude mcp add qa-studio -e QA_STUDIO_PROJECT_ROOT="$PWD" -- ${NODE} ${BIN}`);
		// A user-scope entry would pin every project to the directory the command ran in (ADR-010 decision 5).
		assert.doesNotMatch(r.out, /--scope/);
	});

	test('REQ-010 c1: without --project nothing pins the entry, not even QA_STUDIO_PROJECT_ROOT or the working directory of the CLI', async () => {
		const cwd = tempProject();
		const envRoot = tempProject();
		for (const client of CLIENTS) {
			const r = await run(['--client', client], { cwd, env: { QA_STUDIO_PROJECT_ROOT: envRoot } });
			assert.equal(r.code, 0, r.err);
			assert.ok(!r.out.includes(cwd) && !r.out.includes(envRoot), r.out);
		}
	});

	test('REQ-010 c1: stderr says whether the entry follows the open project or pins one, and names qa_project', async () => {
		const follows = await run(['--client', 'claude-desktop']);
		assert.match(follows.err, /follows the project the client has open/);
		assert.match(follows.err, /qa_project/);
		assert.match(follows.err, /--project/);
		const project = tempProject();
		const pinned = await run(['--client', 'claude-desktop', '--project', project]);
		assert.ok(pinned.err.includes(`Project root: ${project} (from flag)`), pinned.err);
		assert.match(pinned.err, /pins/);
		assert.doesNotMatch(pinned.err, /follows the project the client has open/);
	});

	test('REQ-010 c1: no client is told to add one entry per project any more (ADR-010)', async () => {
		for (const client of CLIENTS) {
			const r = await run(['--client', client]);
			assert.doesNotMatch(r.err, /qa-studio-<project>/);
		}
	});

	test('REQ-010 c1: the default bin is the absolute tools/qa-studio/bin/qa-studio.mjs (it need not exist yet)', () => {
		assert.ok(isAbsolute(DEFAULT_BIN_PATH));
		assert.match(DEFAULT_BIN_PATH, /[\\/]qa-studio[\\/]bin[\\/]qa-studio\.mjs$/);
	});

	test('REQ-010 c1: config goes to stdout only; stderr names where to paste it', async () => {
		const r = await run(['--client', 'claude-desktop']);
		assert.match(r.err, /claude_desktop_config\.json/);
		assert.doesNotMatch(r.out, /Paste/);
	});
});

describe('C07 config --client: Playwright MCP origins guidance (REQ-007 c6, ADR-007 decision 6)', () => {
	test('REQ-007 c6: stderr gives --allowed-origins from the allowlist and marks unreviewed entries', async () => {
		const project = tempProject(ALLOWLIST_CONFIG);
		const r = await run(['--client', 'cursor', '--project', project]);
		assert.equal(r.code, 0, r.err);
		assert.match(r.err, /--allowed-origins "http:\/\/localhost:3000;https:\/\/staging\.shop\.example"/);
		assert.match(r.err, /https:\/\/staging\.shop\.example.*reviewed: false/);
		assert.doesNotMatch(r.err, /http:\/\/localhost:3000.*reviewed: false/);
		assert.doesNotMatch(r.out, /allowed-origins/);
	});

	test('REQ-007 c6: without --project the origins are read from the project the CLI resolves (variable, else working directory)', async () => {
		const project = tempProject(ALLOWLIST_CONFIG);
		const fromCwd = await run(['--client', 'cursor'], { cwd: project });
		assert.match(fromCwd.err, /--allowed-origins "http:\/\/localhost:3000;https:\/\/staging\.shop\.example"/);
		assert.ok(fromCwd.err.includes(project), fromCwd.err);
		const fromEnv = await run(['--client', 'cursor'], { env: { QA_STUDIO_PROJECT_ROOT: project } });
		assert.match(fromEnv.err, /--allowed-origins "http:\/\/localhost:3000;https:\/\/staging\.shop\.example"/);
	});

	test('REQ-007 c6: with no allowlist, stderr says so instead of printing an empty --allowed-origins', async () => {
		const r = await run(['--client', 'cursor']);
		assert.equal(r.code, 0);
		assert.doesNotMatch(r.err, /--allowed-origins "/);
		assert.match(r.err, /environment_allowlist/);
	});
});

describe('C07 config --client: unknown or missing client (REQ-010 c2)', () => {
	for (const value of ['vscode', 'windsurf', 'Cursor']) {
		test(`REQ-010 c2: --client ${value} lists the three accepted values and returns exit code 2`, async () => {
			const r = await run(['--client', value]);
			assert.equal(r.code, 2);
			assert.equal(r.out, '');
			assert.match(r.err, /cursor \| claude-code \| claude-desktop/);
		});
	}

	test('REQ-010 c2: a missing --client lists the accepted values and returns exit code 2', async () => {
		const r = await run([]);
		assert.equal(r.code, 2);
		assert.equal(r.out, '');
		assert.match(r.err, /cursor \| claude-code \| claude-desktop/);
	});

	test('REQ-010 c2: an invalid --project prints PROJECT_ROOT_INVALID and returns exit code 2', async () => {
		const r = await run(['--client', 'cursor', '--project', '/does/not/exist/qa-studio']);
		assert.equal(r.code, 2);
		assert.equal(r.out, '');
		assert.match(r.err, /PROJECT_ROOT_INVALID/);
	});
});
