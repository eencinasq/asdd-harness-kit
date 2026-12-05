import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { QaFault } from '../domain/errors.ts';
import { createRedactor } from '../domain/redaction.ts';
import { SESSION_LIMITS, SessionStore } from './session-store.ts';

const HOUR = 60 * 60 * 1000;

/** Default handle: `h` and 26 random lowercase letters (no digits or hyphens, which D10 redaction could mask). */
const HANDLE_FORMAT = /^h[a-z]{26}$/;

function fakeClock(start = 1_000_000) {
	let now = start;
	return {
		now: () => now,
		advance: (ms: number) => {
			now += ms;
		},
	};
}

function sequentialIds() {
	let n = 0;
	return () => `id-${++n}`;
}

function assertExpired(fn: () => unknown, id: string) {
	assert.throws(fn, (err: unknown) => {
		assert.ok(err instanceof QaFault);
		assert.equal(err.code, 'RESULT_EXPIRED');
		assert.deepEqual(
			err.named.map((item) => item.name),
			[id],
		);
		return true;
	});
}

describe('C10 session store (design §4.1, §10 reliability)', () => {
	test('REQ-002 c3: a proposal lives only in process memory and is gone for a new store (restart)', () => {
		const store = new SessionStore({ now: fakeClock().now });
		const proposal = { cases: [{ id: 'TC-001', status: 'proposed' }] };
		const id = store.put('proposal', proposal);
		assert.equal(store.get('proposal', id), proposal);
		const restarted = new SessionStore({ now: fakeClock().now });
		assertExpired(() => restarted.get('proposal', id), id);
	});

	test('REQ-002 c3: default handles are random, redaction-safe letter strings', () => {
		const store = new SessionStore();
		const a = store.put('proposal', {});
		const b = store.put('proposal', {});
		assert.match(a, HANDLE_FORMAT);
		assert.notEqual(a, b);
	});

	test('REQ-006 c2: D10 redaction never alters a default handle, so it round-trips to the next call', () => {
		const store = new SessionStore({ limits: { page: { cap: 30_000 } } });
		const redactor = createRedactor({});
		const seen = new Set<string>();
		for (let i = 0; i < 20_000; i++) {
			const handle = store.put('page', i);
			assert.equal(redactor.redact(handle), handle, `redaction altered handle ${handle}`);
			assert.match(handle, HANDLE_FORMAT);
			seen.add(handle);
		}
		assert.equal(seen.size, 20_000);
	});

	test('REQ-006 c2: a page past its 1 h TTL answers RESULT_EXPIRED, never an empty result', () => {
		const clock = fakeClock();
		const store = new SessionStore({ now: clock.now, newId: sequentialIds() });
		const id = store.put('page', { pages: ['p1', 'p2'] });
		clock.advance(HOUR - 1);
		assert.deepEqual(store.get('page', id), { pages: ['p1', 'p2'] });
		clock.advance(1);
		assertExpired(() => store.get('page', id), id);
		assert.equal(store.size('page'), 0);
	});

	test('REQ-006 c2: an unknown handle answers RESULT_EXPIRED', () => {
		const store = new SessionStore({ now: fakeClock().now });
		assertExpired(() => store.get('page', 'nope'), 'nope');
	});

	test('REQ-006 c2: a handle of one kind is not readable as another kind', () => {
		const store = new SessionStore({ now: fakeClock().now, newId: sequentialIds() });
		const id = store.put('review', { verdicts: [] });
		assertExpired(() => store.get('page', id), id);
	});

	test('REQ-002 c3: proposals, reviews and changes live 24 h; triage snapshots and pages 1 h', () => {
		assert.deepEqual(SESSION_LIMITS, {
			proposal: { ttlMs: 24 * HOUR, cap: 200 },
			review: { ttlMs: 24 * HOUR, cap: 200 },
			change: { ttlMs: 24 * HOUR, cap: 200 },
			triage: { ttlMs: HOUR, cap: 20 },
			page: { ttlMs: HOUR, cap: 200 },
		});
		const clock = fakeClock();
		const store = new SessionStore({ now: clock.now, newId: sequentialIds() });
		const proposal = store.put('proposal', 'p');
		const triage = store.put('triage', 't');
		clock.advance(HOUR);
		assert.equal(store.get('proposal', proposal), 'p');
		assertExpired(() => store.get('triage', triage), triage);
		clock.advance(23 * HOUR);
		assertExpired(() => store.get('proposal', proposal), proposal);
	});

	test('REQ-002 c3: at the cap, storing a new entry evicts the oldest entry of that kind', () => {
		const clock = fakeClock();
		const store = new SessionStore({ now: clock.now, newId: sequentialIds() });
		const ids: string[] = [];
		for (let i = 0; i < 20; i++) {
			ids.push(store.put('triage', i));
			clock.advance(1);
		}
		const other = store.put('proposal', 'kept');
		const newest = store.put('triage', 20);
		assert.equal(store.size('triage'), 20);
		assertExpired(() => store.get('triage', ids[0] as string), ids[0] as string);
		assert.equal(store.get('triage', ids[1] as string), 1);
		assert.equal(store.get('triage', newest), 20);
		assert.equal(store.get('proposal', other), 'kept');
	});

	test('REQ-002 c3: expired entries are purged before the cap evicts a live one', () => {
		const clock = fakeClock();
		const store = new SessionStore({ now: clock.now, newId: sequentialIds(), limits: { triage: { cap: 2 } } });
		const old = store.put('triage', 'old');
		clock.advance(HOUR);
		const live = store.put('triage', 'live');
		store.put('triage', 'new');
		assert.equal(store.size('triage'), 2);
		assert.equal(store.get('triage', live), 'live');
		assertExpired(() => store.get('triage', old), old);
	});

	test('REQ-002 c2: update replaces a live value and keeps its expiry; expired update answers RESULT_EXPIRED', () => {
		const clock = fakeClock();
		const store = new SessionStore({ now: clock.now, newId: sequentialIds() });
		const id = store.put('proposal', { title: 'a' });
		clock.advance(23 * HOUR);
		store.update('proposal', id, { title: 'b' });
		assert.deepEqual(store.get('proposal', id), { title: 'b' });
		clock.advance(HOUR);
		assertExpired(() => store.update('proposal', id, { title: 'c' }), id);
	});

	test('REQ-003 c6: delete removes a pending change; reading it afterwards answers RESULT_EXPIRED', () => {
		const store = new SessionStore({ now: fakeClock().now, newId: sequentialIds() });
		const id = store.put('change', { diff: '' });
		assert.equal(store.delete('change', id), true);
		assert.equal(store.delete('change', id), false);
		assertExpired(() => store.get('change', id), id);
	});
});
