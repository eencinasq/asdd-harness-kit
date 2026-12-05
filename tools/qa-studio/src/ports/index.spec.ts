import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLogger, LOG_EVENTS, type LogEventName, type StructuredLogger } from '../common/logger.ts';
import type { DomainEventName, EventLog } from './index.ts';

// Compile-time checks (tsc --noEmit): a mismatch is a type error, not a runtime failure.
type Equals<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const sameNames: Equals<DomainEventName, LogEventName> = true;
const loggerIsEventLog: StructuredLogger extends EventLog ? true : false = true;

test('REQ-006 c6: the stderr logger satisfies the EventLog port', () => {
	const lines: string[] = [];
	const events: EventLog = createLogger({ sink: (line) => lines.push(line) });
	events.event('case_approved', { id: 'TC-001', requirement_ref: 'qa-studio.REQ-002' });
	assert.equal(loggerIsEventLog, true);
	assert.equal(lines.length, 1);
	assert.equal((JSON.parse(lines[0] ?? '{}') as Record<string, unknown>).event, 'case_approved');
});

test('REQ-006 c6: the EventLog port names the same design §8 events as the logger', () => {
	assert.equal(sameNames, true);
	const names: readonly DomainEventName[] = LOG_EVENTS;
	assert.equal(names.length, 8);
});
