import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createRedactor, REDACTION_PLACEHOLDERS } from '../domain/redaction.ts';
import { createLogger, LOG_EVENTS, type LogSink } from './logger.ts';

// Fixture credentials are assembled at run time so no literal credential shape sits in the source.
const GHP = `ghp_${'a1B2c3D4e5'.repeat(4)}`;
const ENV_SECRET = `s3cr3t-${'value'}-42`;
const EMAIL = `ana.perez@${'example'}.com`;
const FIXED = new Date('2026-11-26T10:00:00.000Z');

function capture(): { sink: LogSink; lines: string[]; parsed: () => Record<string, unknown>[] } {
	const lines: string[] = [];
	return {
		sink: (line) => {
			lines.push(line);
		},
		lines,
		parsed: () => lines.map((l) => JSON.parse(l) as Record<string, unknown>),
	};
}

function newLogger(sink: LogSink, env: Record<string, string> = {}) {
	return createLogger({ sink, redactor: createRedactor({ env }), clock: () => FIXED });
}

describe('C common logger: one redacted JSON line per event on stderr (design §8)', () => {
	test('REQ-006 c6: a logged payload containing a token or an e-mail is masked', () => {
		const out = capture();
		const logger = newLogger(out.sink);
		logger.event('tool_call', { tool: 'check', outcome: 'ok', note: `called by ${EMAIL} with ${GHP}`, items: 3 });
		const text = out.lines.join('');
		assert.ok(!text.includes(GHP), text);
		assert.ok(!text.includes(EMAIL), text);
		const [line] = out.parsed();
		assert.equal(line?.note, `called by ${REDACTION_PLACEHOLDERS.email} with ${REDACTION_PLACEHOLDERS.token}`);
		assert.equal(line?.items, 3);
	});

	test('REQ-006 c6: the value of a credential read from the environment never reaches a log line', () => {
		const out = capture();
		const logger = newLogger(out.sink, { API_TOKEN: ENV_SECRET });
		logger.event('allowlist_refusal', { code: 'HOST_NOT_ALLOWED', origin: `https://api.test/x?k=${ENV_SECRET}` });
		logger.log(`plain message with ${ENV_SECRET}`);
		logger.error(new Error(`boom ${ENV_SECRET}`), `stack at ${ENV_SECRET}`, 'Ctx');
		assert.ok(!out.lines.join('').includes(ENV_SECRET), out.lines.join(''));
	});

	test('REQ-006 c6: nested strings and values under secret-named keys are masked', () => {
		const out = capture();
		const logger = newLogger(out.sink);
		logger.event('change_proposed', {
			change_id: 'chg-1',
			paths: ['tests/a.spec.ts', `mail ${EMAIL}`],
			headers: { password: 'hunter2-long', apiKey: 12345, ok: true },
		});
		const [line] = out.parsed();
		assert.deepEqual(line?.paths, ['tests/a.spec.ts', `mail ${REDACTION_PLACEHOLDERS.email}`]);
		assert.deepEqual(line?.headers, {
			password: REDACTION_PLACEHOLDERS.redacted,
			apiKey: REDACTION_PLACEHOLDERS.redacted,
			ok: true,
		});
	});

	test('REQ-006 c6: nothing is written to stdout, also with the default stderr sink', () => {
		const stdoutWrite = process.stdout.write;
		const stderrWrite = process.stderr.write;
		const stdout: string[] = [];
		const stderr: string[] = [];
		process.stdout.write = ((chunk: string | Uint8Array) => {
			stdout.push(String(chunk));
			return true;
		}) as typeof process.stdout.write;
		process.stderr.write = ((chunk: string | Uint8Array) => {
			stderr.push(String(chunk));
			return true;
		}) as typeof process.stderr.write;
		try {
			const logger = createLogger({ redactor: createRedactor(), clock: () => FIXED });
			logger.event('triage_read', { source: 'allure', files: 2 });
			logger.log('hello');
			logger.warn('careful');
			logger.error('bad');
			logger.debug?.('dbg');
			logger.verbose?.('verbose');
			logger.fatal?.('fatal');
		} finally {
			process.stdout.write = stdoutWrite;
			process.stderr.write = stderrWrite;
		}
		assert.deepEqual(stdout, []);
		assert.equal(stderr.length, 7);
		for (const chunk of stderr) assert.ok(chunk.endsWith('\n') && chunk.indexOf('\n') === chunk.length - 1);
	});

	test('REQ-006 c6: each event is exactly one JSON line with ts, level and event name first', () => {
		const out = capture();
		const logger = newLogger(out.sink);
		logger.event('case_approved', { id: 'TC-001', requirement_ref: 'REQ-002 c5', note: 'line1\nline2' });
		assert.equal(out.lines.length, 1);
		assert.ok(out.lines[0]?.endsWith('\n'));
		assert.equal(out.lines[0]?.split('\n').length, 2);
		const [line] = out.parsed();
		assert.deepEqual(Object.keys(line ?? {}).slice(0, 3), ['ts', 'level', 'event']);
		assert.equal(line?.ts, FIXED.toISOString());
		assert.equal(line?.level, 'info');
		assert.equal(line?.event, 'case_approved');
		assert.equal(line?.id, 'TC-001');
	});

	test('REQ-006 c6: a payload cannot overwrite ts, level or event', () => {
		const out = capture();
		const logger = newLogger(out.sink);
		logger.event('change_rejected', { change_id: 'c', event: 'spoof', level: 'debug', ts: 'x' }, 'warn');
		const [line] = out.parsed();
		assert.equal(line?.event, 'change_rejected');
		assert.equal(line?.level, 'warn');
		assert.equal(line?.ts, FIXED.toISOString());
	});

	test('REQ-006 c6: the design §8 event names are the closed list', () => {
		assert.deepEqual(
			[...LOG_EVENTS],
			[
				'tool_call',
				'budget_exceeded',
				'case_approved',
				'change_proposed',
				'change_accepted',
				'change_rejected',
				'allowlist_refusal',
				'triage_read',
			],
		);
	});

	test('REQ-006 c6: Nest LoggerService calls take a trailing context and redact messages and stacks', () => {
		const out = capture();
		const logger = newLogger(out.sink);
		logger.log(`started for ${EMAIL}`, 'Bootstrap');
		logger.error(`failed with ${GHP}`, `Error: x\n    at ${GHP}`, 'Svc');
		logger.warn({ user: EMAIL, count: 2 });
		const [a, b, c] = out.parsed();
		assert.deepEqual(a, {
			ts: FIXED.toISOString(),
			level: 'info',
			context: 'Bootstrap',
			msg: `started for ${REDACTION_PLACEHOLDERS.email}`,
		});
		assert.equal(b?.level, 'error');
		assert.equal(b?.context, 'Svc');
		assert.equal(b?.msg, `failed with ${REDACTION_PLACEHOLDERS.token}`);
		assert.equal(b?.stack, `Error: x\n    at ${REDACTION_PLACEHOLDERS.token}`);
		assert.equal(c?.level, 'warn');
		assert.deepEqual(c?.data, { user: REDACTION_PLACEHOLDERS.email, count: 2 });
	});

	test('REQ-006 c6: an Error message and stack are redacted; unserializable values do not throw', () => {
		const out = capture();
		const logger = newLogger(out.sink);
		const err = new Error(`token ${GHP}`);
		logger.error(err);
		const cyclic: Record<string, unknown> = { name: EMAIL };
		cyclic.self = cyclic;
		logger.event('tool_call', { tool: 'x', big: 10n, cyclic });
		const text = out.lines.join('');
		assert.ok(!text.includes(GHP) && !text.includes(EMAIL), text);
		const [a, b] = out.parsed();
		assert.equal(a?.msg, `token ${REDACTION_PLACEHOLDERS.token}`);
		assert.equal(typeof a?.stack, 'string');
		assert.equal(b?.big, '10');
		assert.deepEqual(b?.cyclic, { name: REDACTION_PLACEHOLDERS.email, self: '[Circular]' });
	});

	test('REQ-006 c6: a failing sink never throws into the caller', () => {
		const logger = createLogger({
			sink: () => {
				throw new Error('EPIPE');
			},
			redactor: createRedactor(),
		});
		assert.doesNotThrow(() => logger.event('tool_call', { tool: 'x' }));
		assert.doesNotThrow(() => logger.log('x'));
	});
});
