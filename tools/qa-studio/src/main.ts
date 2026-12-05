/**
 * QA Studio MCP server over stdio (TASK-077; design §2; ADR-007).
 *
 * `bootstrap()` builds a standalone Nest application context from {@link AppModule} and serves the MCP protocol on
 * stdin/stdout until the client closes stdin. Every log line goes to stderr through the structured logger: stdout is
 * the protocol channel and nothing else is written there.
 *
 * TASK-079 bundles this module as `dist/main.js`; the bin calls `bootstrap({ binPath })` for a no-command invocation.
 * The kit checkout (the root when `QA_STUDIO_PROJECT_ROOT` is unset, REQ-007 c8) is derived from the bin location:
 * `<kit>/tools/qa-studio/bin/qa-studio.mjs`.
 */
import 'reflect-metadata';

import { dirname, resolve } from 'node:path';
import type { Readable, Writable } from 'node:stream';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { NestFactory } from '@nestjs/core';
import { McpStdioServer } from '@nestjs/mcp';

import { AppModule, type AppModuleOptions } from './app.module.ts';
import { createLogger, type LogSink } from './common/logger.ts';
import { createRedactor } from './domain/redaction.ts';

/** `bin/qa-studio.mjs` next to this module's folder (`src/` in development, `dist/` once bundled). */
export const DEFAULT_SERVER_BIN_PATH = fileURLToPath(new URL('../bin/qa-studio.mjs', import.meta.url));

/** The kit checkout that holds `tools/qa-studio/bin/<bin>`. */
export const kitCheckoutOf = (binPath: string): string => resolve(dirname(binPath), '..', '..', '..');

export interface BootstrapOptions {
	/** The bin entry that started the server; the kit checkout is derived from it. */
	readonly binPath?: string;
	/** Overrides the derived kit checkout. */
	readonly kitCheckout?: string;
	readonly env?: Readonly<Record<string, string | undefined>>;
	readonly cwd?: string;
	/** Log sink; defaults to stderr. */
	readonly logSink?: LogSink;
	/** Protocol streams; default `process.stdin` and `process.stdout`. */
	readonly stdin?: Readable;
	readonly stdout?: Writable;
}

/** Serves the MCP server on stdio; resolves when the client closes stdin. */
export async function bootstrap(options: BootstrapOptions = {}): Promise<void> {
	const env = options.env ?? process.env;
	const moduleOptions: AppModuleOptions = {
		kitCheckout: options.kitCheckout ?? kitCheckoutOf(options.binPath ?? DEFAULT_SERVER_BIN_PATH),
		env,
		...(options.cwd === undefined ? {} : { cwd: options.cwd }),
		...(options.logSink === undefined ? {} : { logSink: options.logSink }),
	};
	const logger = createLogger({
		redactor: createRedactor({ env }),
		...(options.logSink === undefined ? {} : { sink: options.logSink }),
	});
	const app = await NestFactory.createApplicationContext(AppModule.forRoot(moduleOptions), { logger });
	try {
		await app.get(McpStdioServer).listen({
			...(options.stdin === undefined ? {} : { stdin: options.stdin }),
			...(options.stdout === undefined ? {} : { stdout: options.stdout }),
		});
	} finally {
		await app.close();
	}
}

const isEntryPoint = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isEntryPoint) {
	bootstrap().catch((error: unknown) => {
		process.stderr.write(`qa-studio: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`);
		process.exit(1);
	});
}
