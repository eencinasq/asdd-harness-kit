/**
 * QA Studio MCP server over stdio (TASK-077; design §2; ADR-007, ADR-010).
 *
 * `bootstrap()` builds a standalone Nest application context from {@link AppModule} and serves the MCP protocol on
 * stdin/stdout until the client closes stdin. Every log line goes to stderr through the structured logger: stdout is
 * the protocol channel and nothing else is written there.
 *
 * TASK-079 bundles this module as `dist/main.js`; the bin calls `bootstrap()` for a no-command invocation. The project
 * root is `QA_STUDIO_PROJECT_ROOT`, else the root the MCP client reports, else the working directory (REQ-007 c8,
 * ADR-010); where the server itself lives plays no part.
 */
import 'reflect-metadata';

import type { Readable, Writable } from 'node:stream';
import { pathToFileURL } from 'node:url';

import { NestFactory } from '@nestjs/core';
import { McpStdioServer } from '@nestjs/mcp';

import { AppModule, type AppModuleOptions } from './app.module.ts';
import { createLogger, type LogSink } from './common/logger.ts';
import { createRedactor } from './domain/redaction.ts';

export interface BootstrapOptions {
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
