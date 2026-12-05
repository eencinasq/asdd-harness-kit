/**
 * C07 CLI router: `init | coverage | check | config` (REQ-005 c5, REQ-008 c1, REQ-010 c2; design §6 CLI).
 */
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { CLI_USAGE, type CliDeps, type CommandDeps, type CommandRunner, processDeps, runCli } from './cli.ts';

const FIXTURE = realpathSync(fileURLToPath(new URL('../../test/fixtures/project', import.meta.url)));

const temps: string[] = [];
after(() => {
	for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

function fixtureCopy(withStore: boolean): string {
	const dir = realpathSync(mkdtempSync(join(tmpdir(), 'qa-studio-cli-')));
	temps.push(dir);
	cpSync(FIXTURE, dir, { recursive: true });
	if (!withStore) rmSync(join(dir, 'qa'), { recursive: true, force: true });
	return dir;
}

interface Run {
	readonly code: number;
	readonly out: string;
	readonly err: string;
}

async function run(argv: readonly string[], overrides: Partial<CliDeps> = {}): Promise<Run> {
	let out = '';
	let err = '';
	const deps: CliDeps = {
		stdout: (text) => {
			out += text;
		},
		stderr: (text) => {
			err += text;
		},
		env: {},
		cwd: FIXTURE,
		execPath: '/usr/local/bin/node',
		binPath: '/opt/qa-studio/bin/qa-studio.mjs',
		...overrides,
	};
	const code = await runCli(argv, deps);
	return { code, out, err };
}

/** A command stub that records what the router passed to it. */
function recorder(code = 0) {
	const calls: { argv: readonly string[]; deps: CommandDeps }[] = [];
	const runner: CommandRunner = async (argv, deps) => {
		calls.push({ argv, deps });
		return code;
	};
	return { calls, runner };
}

describe('qa-studio CLI router', () => {
	test('REQ-005 c5: check is routed and exits 0 on the fixture project', async () => {
		const { code, out, err } = await run(['check', '--project', FIXTURE]);
		assert.equal(code, 0, err);
		assert.match(out, /check is warn only in v1/);
	});

	test('REQ-005 c5: check with no flag resolves the root from the injected working directory', async () => {
		const { code, out, err } = await run(['check']);
		assert.equal(code, 0, err);
		assert.ok(out.includes(`Project root: ${FIXTURE} (from cwd).`), out);
	});

	test('REQ-010 c2: an unknown client returns 2 through the router with the accepted values', async () => {
		const { code, out, err } = await run(['config', '--client', 'vim']);
		assert.equal(code, 2);
		assert.equal(out, '');
		assert.match(err, /Accepted values: cursor \| claude-code \| claude-desktop/);
	});

	test('REQ-010 c1: config is routed with the injected execPath and bin path', async () => {
		const { code, out, err } = await run(['config', '--client', 'cursor', '--project', FIXTURE]);
		assert.equal(code, 0, err);
		assert.match(out, /\/usr\/local\/bin\/node/);
		assert.match(out, /\/opt\/qa-studio\/bin\/qa-studio\.mjs/);
	});

	test('REQ-008 c1: init is routed and reports the detected frameworks (temp copy)', async () => {
		const dir = fixtureCopy(false);
		const { code, out, err } = await run(['init', '--project', dir]);
		assert.equal(code, 0, err);
		assert.match(out, /Playwright: playwright\.config\.ts, tests in tests\/e2e/);
		assert.match(out, /Bruno: collection api-tests/);
	});

	test('REQ-005 c1: coverage is routed', async () => {
		const { code, err } = await run(['coverage', '--project', FIXTURE]);
		assert.equal(code, 0, err);
	});

	test('dispatches the arguments after the command name unchanged, --project included', async () => {
		const stubs = { init: recorder(), coverage: recorder(), check: recorder(7), config: recorder() };
		const commands = {
			init: stubs.init.runner,
			coverage: stubs.coverage.runner,
			check: stubs.check.runner,
			config: stubs.config.runner,
		};
		const { code } = await run(['check', '--project', 'some/dir', '--x'], { commands });
		assert.equal(code, 7);
		assert.deepEqual(stubs.check.calls[0]?.argv, ['--project', 'some/dir', '--x']);
		assert.equal(stubs.init.calls.length + stubs.coverage.calls.length + stubs.config.calls.length, 0);
		assert.equal(stubs.check.calls[0]?.deps.cwd, FIXTURE);

		await run(['coverage', '--ref', 'REQ-001'], { commands });
		assert.deepEqual(stubs.coverage.calls[0]?.argv, ['--ref', 'REQ-001']);
		await run(['init'], { commands });
		assert.deepEqual(stubs.init.calls[0]?.argv, []);
		await run(['config', '--client=cursor'], { commands });
		assert.deepEqual(stubs.config.calls[0]?.argv, ['--client=cursor']);
		assert.equal(stubs.config.calls[0]?.deps.execPath, '/usr/local/bin/node');
	});

	test('no command prints the usage on stderr and returns 2', async () => {
		const { code, out, err } = await run([]);
		assert.equal(code, 2);
		assert.equal(out, '');
		assert.ok(err.includes(CLI_USAGE));
	});

	test('an unknown command names it, prints the usage and returns 2', async () => {
		const { code, err } = await run(['deploy']);
		assert.equal(code, 2);
		assert.match(err, /unknown command "deploy"/);
		assert.ok(err.includes(CLI_USAGE));
	});

	test('REQ-006 c3: serve is routed to the serve command with its arguments and exit code', async () => {
		const serve = recorder(0);
		const { code, err } = await run(['serve', '--port', '3013'], { commands: { serve: serve.runner } });
		assert.equal(code, 0, err);
		assert.deepEqual(serve.calls[0]?.argv, ['--port', '3013']);
		assert.equal(serve.calls[0]?.deps.binPath, '/opt/qa-studio/bin/qa-studio.mjs');
	});

	test('REQ-006 c4: serve --host 0.0.0.0 through the router is refused with exit 2', async () => {
		const { code, out, err } = await run(['serve', '--host', '0.0.0.0']);
		assert.equal(code, 2);
		assert.equal(out, '');
		assert.match(err, /loopback only/);
	});

	test('--help prints the usage on stdout and returns 0', async () => {
		for (const flag of ['--help', '-h', 'help']) {
			const { code, out, err } = await run([flag]);
			assert.equal(code, 0);
			assert.equal(err, '');
			assert.ok(out.includes(CLI_USAGE));
		}
	});

	test('processDeps builds the real dependencies from a process-like object without exiting', () => {
		const written: string[] = [];
		const fake = {
			stdout: { write: (t: string) => written.push(`out:${t}`) },
			stderr: { write: (t: string) => written.push(`err:${t}`) },
			env: { A: '1' },
			cwd: () => '/work',
			execPath: '/bin/node',
		};
		const deps = processDeps(fake);
		deps.stdout('x');
		deps.stderr('y');
		assert.deepEqual(written, ['out:x', 'err:y']);
		assert.equal(deps.cwd, '/work');
		assert.equal(deps.execPath, '/bin/node');
		assert.equal(deps.env.A, '1');
	});
});
