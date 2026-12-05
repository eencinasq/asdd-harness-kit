/**
 * C07 `qa-studio serve [--port 3013] [--host <loopback>] [--project <dir>]` (REQ-006 c3, c4; design §3.4, §6 CLI;
 * ADR-008).
 *
 * Starts the C08 loopback app (`startServe`, src/serve/serve.ts), prints its URL on stdout (serve is not the stdio MCP
 * channel, so stdout is free for it; logs stay on stderr), and runs until SIGINT or SIGTERM, then closes the app and
 * returns 0. Exit codes: 2 for a usage error, a non-loopback `--host` (refused before anything listens, REQ-006 c4)
 * or an invalid `--project` (fails closed, ADR-007); 1 when the app cannot start (for example the port is in use).
 *
 * Project root: `--project` is resolved like the other commands (relative to the working directory, must be an
 * existing directory) and handed to the server as `QA_STUDIO_PROJECT_ROOT`, its server-mode source (ADR-007). Without
 * the flag the server resolves `QA_STUDIO_PROJECT_ROOT`, else the kit checkout derived from `binPath`.
 *
 * Never calls `process.exit`: `runServe` resolves with the exit code once the server stopped.
 */
import 'reflect-metadata';

import { stat } from 'node:fs/promises';

import { PROJECT_ROOT_ENV, type ProjectRootProbe, resolveProjectRoot } from '../application/project-root.ts';
import type { LogSink } from '../common/logger.ts';
import { QaFault, QaRefusal } from '../domain/errors.ts';
import {
	assertLoopbackHost,
	DEFAULT_SERVE_PORT,
	SERVE_LISTEN_ADDRESS,
	type ServeHandle,
	type ServeOptions,
	startServe,
} from '../serve/serve.ts';

export const SERVE_USAGE = `usage: qa-studio serve [--port ${DEFAULT_SERVE_PORT}] [--host ${SERVE_LISTEN_ADDRESS}] [--project <dir>]`;

/** Resolves with the signal name that asked to stop, or `undefined` once `abort` fires. */
export type StopSource = (abort: AbortSignal) => Promise<string | undefined>;

export interface ServeCommandDeps {
	readonly stdout: (text: string) => void;
	readonly stderr: (text: string) => void;
	readonly env: Readonly<Record<string, string | undefined>>;
	/** Absolute working directory. */
	readonly cwd: string;
	/** The bin entry; the server derives the kit checkout from it (the bundled default is wrong, P1 carry-over). */
	readonly binPath?: string;
	/** Starts the app; defaults to C08 `startServe`. */
	readonly start?: (options: ServeOptions) => Promise<ServeHandle>;
	/** Waits for the stop request; defaults to {@link waitForProcessSignal}. */
	readonly waitForStop?: StopSource;
	/** Server log sink; defaults to stderr. */
	readonly logSink?: LogSink;
}

const STOP_SIGNALS = ['SIGINT', 'SIGTERM'] as const;

/** Default stop source: the first SIGINT or SIGTERM of this process. Removes its listeners when done or aborted. */
export function waitForProcessSignal(abort: AbortSignal): Promise<string | undefined> {
	return new Promise((resolve) => {
		const listeners = STOP_SIGNALS.map((name) => [name, () => finish(name)] as const);
		const finish = (signal: string | undefined): void => {
			for (const [name, listener] of listeners) process.off(name, listener);
			abort.removeEventListener('abort', onAbort);
			resolve(signal);
		};
		const onAbort = (): void => finish(undefined);
		if (abort.aborted) {
			resolve(undefined);
			return;
		}
		for (const [name, listener] of listeners) process.on(name, listener);
		abort.addEventListener('abort', onAbort, { once: true });
	});
}

interface ServeArgs {
	readonly port?: number;
	readonly host?: string;
	readonly project?: string;
}

const FLAGS = ['--port', '--host', '--project'] as const;
type Flag = (typeof FLAGS)[number];

/** Parses the flags (`--flag value` or `--flag=value`); a string is a usage error message. */
function parseArgs(argv: readonly string[]): ServeArgs | string {
	const values: Partial<Record<Flag, string>> = {};
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i] as string;
		const flag = FLAGS.find((f) => arg === f || arg.startsWith(`${f}=`));
		if (flag === undefined) return `unknown argument "${arg}"`;
		const value = arg === flag ? argv[++i] : arg.slice(flag.length + 1);
		if (value === undefined || value.trim() === '') return `${flag} needs a value`;
		if (values[flag] !== undefined) return `${flag} given twice`;
		values[flag] = value;
	}
	let port: number | undefined;
	if (values['--port'] !== undefined) {
		const raw = values['--port'];
		port = /^\d+$/.test(raw) ? Number(raw) : Number.NaN;
		if (!Number.isInteger(port) || port > 65_535) return `--port must be an integer from 0 to 65535, got "${raw}"`;
	}
	return {
		...(port === undefined ? {} : { port }),
		...(values['--host'] === undefined ? {} : { host: values['--host'] }),
		...(values['--project'] === undefined ? {} : { project: values['--project'] }),
	};
}

const probe: ProjectRootProbe = {
	async isDirectory(absolutePath: string): Promise<boolean> {
		try {
			return (await stat(absolutePath)).isDirectory();
		} catch {
			return false;
		}
	},
};

/** Usage-class failures exit 2; anything else that prevents the start exits 1. */
const USAGE_CODES: ReadonlySet<string> = new Set(['HOST_NOT_ALLOWED', 'PROJECT_ROOT_INVALID']);

function describeError(error: unknown): { message: string; exitCode: number } {
	if (error instanceof QaRefusal || error instanceof QaFault) {
		return { message: `${error.code}: ${error.message}`, exitCode: USAGE_CODES.has(error.code) ? 2 : 1 };
	}
	return { message: error instanceof Error ? error.message : String(error), exitCode: 1 };
}

/** Runs `serve` until a stop signal; resolves with the exit code. */
export async function runServe(argv: readonly string[], deps: ServeCommandDeps): Promise<number> {
	const args = parseArgs(argv);
	if (typeof args === 'string') {
		deps.stderr(`qa-studio serve: ${args}.\n${SERVE_USAGE}\n`);
		return 2;
	}
	const host = args.host ?? SERVE_LISTEN_ADDRESS;
	let env = deps.env;
	try {
		// Refused before anything listens (REQ-006 c4); startServe checks again.
		assertLoopbackHost(host);
		if (args.project !== undefined) {
			const project = await resolveProjectRoot({
				mode: 'cli',
				flag: args.project,
				env: deps.env,
				cwd: deps.cwd,
				probe,
			});
			env = { ...deps.env, [PROJECT_ROOT_ENV]: project.root };
		}
	} catch (error) {
		const { message, exitCode } = describeError(error);
		deps.stderr(`qa-studio serve: ${message}\n`);
		return exitCode;
	}

	// Listen for the stop request first, so a signal during start-up is not lost (or fatal).
	const abort = new AbortController();
	const stopped = (deps.waitForStop ?? waitForProcessSignal)(abort.signal);
	let handle: ServeHandle;
	try {
		handle = await (deps.start ?? startServe)({
			host,
			port: args.port ?? DEFAULT_SERVE_PORT,
			env,
			cwd: deps.cwd,
			...(deps.binPath === undefined ? {} : { binPath: deps.binPath }),
			...(deps.logSink === undefined ? {} : { logSink: deps.logSink }),
		});
	} catch (error) {
		abort.abort();
		await stopped;
		const { message, exitCode } = describeError(error);
		deps.stderr(`qa-studio serve: could not start: ${message}\n`);
		return exitCode;
	}
	deps.stdout(`${handle.url}\n`);
	await stopped;
	await handle.close();
	return 0;
}
