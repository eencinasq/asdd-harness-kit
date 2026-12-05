/**
 * C07 CLI router: `qa-studio <init|coverage|check|config|serve> [flags]` (REQ-005 c5, REQ-006 c3, REQ-008 c1, REQ-010 c2;
 * design §6 CLI).
 *
 * Parses only the command name and hands the remaining arguments, `--project` included, to the command module,
 * which resolves its own root (`--project`, else `QA_STUDIO_PROJECT_ROOT`, else the working directory). Exit codes:
 * 0 success, 2 usage error (no command, unknown command). `serve` (TASK-084) runs until SIGINT or SIGTERM.
 * Never calls `process.exit`: `runCli` returns the exit code and the bin entry exits with it.
 */
import { runCheck } from './check.ts';
import { runConfig } from './config.ts';
import { runCoverage } from './coverage.ts';
import { runInit } from './init.ts';
import { runServe } from './serve.ts';

const PROGRAM = 'qa-studio';

export const CLI_USAGE = [
	`usage: ${PROGRAM} <command> [options]`,
	'',
	'commands:',
	'  init     [--project <dir>]                          detect frameworks and create the qa/ store folder',
	'  coverage [--project <dir>] [--ref <requirement>]   print requirement coverage',
	'  check    [--project <dir>]                          print coverage gaps and counts (always exit 0)',
	'  config   --client <cursor|claude-code|claude-desktop> [--project <dir>]   print the MCP client config',
	'  serve    [--port 3013] [--host 127.0.0.1] [--project <dir>]   serve the views on loopback until Ctrl+C',
	'',
	'The project root is --project, else QA_STUDIO_PROJECT_ROOT, else the working directory.',
].join('\n');

/** Dependencies the router injects into every command; `execPath` is used by `config`, `binPath` by `config` and `serve`. */
export interface CliDeps {
	readonly stdout: (text: string) => void;
	readonly stderr: (text: string) => void;
	readonly env: Readonly<Record<string, string | undefined>>;
	/** Absolute working directory. */
	readonly cwd: string;
	/** The running Node binary (`process.execPath`). */
	readonly execPath: string;
	/** The bin entry `config` prints; defaults to the config module's `DEFAULT_BIN_PATH`. */
	readonly binPath?: string;
	/** Test seam: replaces command modules by name. */
	readonly commands?: Partial<CommandTable>;
}

/** The common shape of the command modules: arguments after the command name, deps, exit code. */
export type CommandRunner = (argv: readonly string[], deps: CommandDeps) => Promise<number>;

/** The deps every command receives (a superset of each module's own deps interface). */
export interface CommandDeps {
	readonly stdout: (text: string) => void;
	readonly stderr: (text: string) => void;
	readonly env: Readonly<Record<string, string | undefined>>;
	readonly cwd: string;
	readonly execPath: string;
	readonly binPath?: string;
}

export const COMMANDS = ['init', 'coverage', 'check', 'config', 'serve'] as const;
export type CommandName = (typeof COMMANDS)[number];
export type CommandTable = Record<CommandName, CommandRunner>;

const DEFAULT_COMMANDS: CommandTable = {
	init: (argv, deps) => runInit(argv, deps),
	coverage: (argv, deps) => runCoverage(argv, deps),
	check: (argv, deps) => runCheck(argv, deps),
	config: (argv, deps) => runConfig(argv, deps),
	serve: (argv, deps) => runServe(argv, deps),
};

const HELP = new Set(['--help', '-h', 'help']);

function isCommand(value: string): value is CommandName {
	return (COMMANDS as readonly string[]).includes(value);
}

/** Routes `argv` (without the node and script paths) to a command. Returns the exit code; never exits. */
export async function runCli(argv: readonly string[], deps: CliDeps): Promise<number> {
	const [name, ...rest] = argv;
	if (name === undefined || name === '') {
		deps.stderr(`${PROGRAM}: a command is required.\n${CLI_USAGE}\n`);
		return 2;
	}
	if (HELP.has(name)) {
		deps.stdout(`${CLI_USAGE}\n`);
		return 0;
	}
	if (!isCommand(name)) {
		deps.stderr(`${PROGRAM}: unknown command ${JSON.stringify(name)}.\n${CLI_USAGE}\n`);
		return 2;
	}
	const command = deps.commands?.[name] ?? DEFAULT_COMMANDS[name];
	const commandDeps: CommandDeps = {
		stdout: deps.stdout,
		stderr: deps.stderr,
		env: deps.env,
		cwd: deps.cwd,
		execPath: deps.execPath,
		...(deps.binPath === undefined ? {} : { binPath: deps.binPath }),
	};
	return command(rest, commandDeps);
}

/** The subset of `process` the real deps read. */
export interface ProcessLike {
	readonly stdout: { write(text: string): unknown };
	readonly stderr: { write(text: string): unknown };
	readonly env: Readonly<Record<string, string | undefined>>;
	cwd(): string;
	readonly execPath: string;
}

/** Builds the real router deps from `process` (the bin passes `process`); reads it, never exits it. */
export function processDeps(proc: ProcessLike): CliDeps {
	return {
		stdout: (text) => {
			proc.stdout.write(text);
		},
		stderr: (text) => {
			proc.stderr.write(text);
		},
		env: proc.env,
		cwd: proc.cwd(),
		execPath: proc.execPath,
	};
}

/** Alias for the bundle entry: `process.exit(await main(process.argv.slice(2), processDeps(process)))`. */
export const main = runCli;
