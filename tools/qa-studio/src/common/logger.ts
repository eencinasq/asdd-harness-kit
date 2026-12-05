/**
 * Structured stderr logger (design §8; REQ-006 c6). One JSON line per event, written to stderr only: stdout is the
 * MCP stdio channel and must stay clean. Every string value goes through the D10 redactor (src/domain/redaction.ts),
 * and the value under any secret-named key (SECRET_KEY) is replaced whole, before the line is serialized.
 *
 * Shared layer: no Nest import. The class satisfies Nest's `LoggerService` structurally (log, error, warn, debug,
 * verbose, fatal with a trailing context), so `NestFactory.create(AppModule, { logger })` takes it as is (pattern of
 * spec-drift's McpStdioLogger), and the CLI uses it without booting Nest.
 */
import { createRedactor, REDACTION_PLACEHOLDERS, type Redactor, SECRET_KEY } from '../domain/redaction.ts';

/** The domain event log names of design §8 (closed list). */
export const LOG_EVENTS = [
	'tool_call',
	'budget_exceeded',
	'case_approved',
	'change_proposed',
	'change_accepted',
	'change_rejected',
	'allowlist_refusal',
	'triage_read',
] as const;

export type LogEventName = (typeof LOG_EVENTS)[number];

export type LogLevel = 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'verbose';

/** Receives one complete line, newline included. */
export type LogSink = (line: string) => void;

export type LogPayload = Readonly<Record<string, unknown>>;

export interface LoggerOptions {
	/** Where lines go. Defaults to `process.stderr.write`; never stdout. */
	readonly sink?: LogSink;
	/** The single redactor instance to use. Defaults to one built once from `process.env`. */
	readonly redactor?: Redactor;
	/** Injected clock for the `ts` field. */
	readonly clock?: () => Date;
}

/** What application code needs to emit a design §8 event (structural, so services can depend on a port shape). */
export interface EventLogger {
	event(name: LogEventName, payload?: LogPayload, level?: LogLevel): void;
}

const RESERVED = new Set(['ts', 'level', 'event', 'context', 'msg']);

const defaultSink: LogSink = (line) => {
	process.stderr.write(line);
};

export class StructuredLogger implements EventLogger {
	private readonly sink: LogSink;
	private readonly redactor: Redactor;
	private readonly clock: () => Date;

	constructor(options: LoggerOptions = {}) {
		this.sink = options.sink ?? defaultSink;
		this.redactor = options.redactor ?? createRedactor({ env: process.env });
		this.clock = options.clock ?? (() => new Date());
	}

	/** Emits a design §8 event: `{ ts, level, event, ...payload }`, redacted. */
	event(name: LogEventName, payload: LogPayload = {}, level: LogLevel = 'info'): void {
		this.write(level, { event: name }, payload);
	}

	// Nest LoggerService surface: (message, ...optionalParams), the last string param being the context.
	log(message: unknown, ...optionalParams: unknown[]): void {
		this.nest('info', message, optionalParams);
	}

	error(message: unknown, ...optionalParams: unknown[]): void {
		this.nest('error', message, optionalParams, true);
	}

	warn(message: unknown, ...optionalParams: unknown[]): void {
		this.nest('warn', message, optionalParams);
	}

	debug(message: unknown, ...optionalParams: unknown[]): void {
		this.nest('debug', message, optionalParams);
	}

	verbose(message: unknown, ...optionalParams: unknown[]): void {
		this.nest('verbose', message, optionalParams);
	}

	fatal(message: unknown, ...optionalParams: unknown[]): void {
		this.nest('fatal', message, optionalParams, true);
	}

	private nest(level: LogLevel, message: unknown, params: unknown[], withStack = false): void {
		const rest = [...params];
		const head: Record<string, unknown> = {};
		const body: Record<string, unknown> = {};
		if (rest.length > 0 && typeof rest[rest.length - 1] === 'string') head.context = rest.pop();
		if (withStack && rest.length > 0 && typeof rest[0] === 'string') body.stack = rest.shift();
		if (message instanceof Error) {
			head.msg = message.message;
			if (body.stack === undefined && message.stack) body.stack = message.stack;
		} else if (typeof message === 'string') {
			head.msg = message;
		} else {
			body.data = message;
		}
		if (rest.length > 0) body.params = rest;
		this.write(level, head, body);
	}

	private write(level: LogLevel, head: Record<string, unknown>, payload: LogPayload): void {
		try {
			const fields: Record<string, unknown> = { ts: this.clock().toISOString(), level, ...head };
			for (const [key, value] of Object.entries(payload)) {
				if (!RESERVED.has(key)) fields[key] = value;
			}
			const safe = this.redactor.redactValue(toJsonValue(fields, new WeakSet()));
			this.sink(`${JSON.stringify(safe)}\n`);
		} catch {
			// Logging never breaks the caller (a closed stderr, a throwing sink).
		}
	}
}

export function createLogger(options: LoggerOptions = {}): StructuredLogger {
	return new StructuredLogger(options);
}

/**
 * A JSON-safe copy: bigint as string, Error as name/message/stack, Date as ISO, cycles as `[Circular]`, functions and
 * undefined dropped, and the value under a secret-named key replaced by `<redacted>`.
 */
function toJsonValue(value: unknown, seen: WeakSet<object>): unknown {
	if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
	if (typeof value === 'number') return Number.isFinite(value) ? value : String(value);
	if (typeof value === 'bigint') return value.toString();
	if (typeof value !== 'object') return undefined;
	if (seen.has(value)) return '[Circular]';
	seen.add(value);
	try {
		if (value instanceof Date) return Number.isNaN(value.getTime()) ? String(value) : value.toISOString();
		if (value instanceof Error) return { name: value.name, message: value.message, stack: value.stack };
		if (Array.isArray(value)) return value.map((item) => toJsonValue(item, seen) ?? null);
		const out: Record<string, unknown> = {};
		for (const [key, item] of Object.entries(value)) {
			if (item === undefined || typeof item === 'function') continue;
			out[key] = SECRET_KEY.test(key) && item !== null ? REDACTION_PLACEHOLDERS.redacted : toJsonValue(item, seen);
		}
		return out;
	} finally {
		seen.delete(value);
	}
}
