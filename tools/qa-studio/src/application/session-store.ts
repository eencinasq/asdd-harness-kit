/**
 * C10 session store (design §4.1, §10 reliability). Transient work in progress lives only in process memory, keyed by
 * random handles ({@link newHandle}), and is never written to disk (REQ-002 c3). Each kind has a TTL and a cap. Expiry is lazy: no
 * timer keeps the process alive. Reading an expired or unknown handle throws QaFault `RESULT_EXPIRED`, never an empty
 * result (REQ-006 c2).
 */
import { QaFault } from '../domain/errors.ts';

export type SessionKind = 'proposal' | 'review' | 'change' | 'triage' | 'page';

export interface SessionLimits {
	readonly ttlMs: number;
	readonly cap: number;
}

const HOUR_MS = 60 * 60 * 1000;

/** Design §10: proposals, reviews and changes 24 h, 200 each; triage snapshots 1 h, 20; pages 1 h (cap 200). */
export const SESSION_LIMITS: Readonly<Record<SessionKind, SessionLimits>> = Object.freeze({
	proposal: Object.freeze({ ttlMs: 24 * HOUR_MS, cap: 200 }),
	review: Object.freeze({ ttlMs: 24 * HOUR_MS, cap: 200 }),
	change: Object.freeze({ ttlMs: 24 * HOUR_MS, cap: 200 }),
	triage: Object.freeze({ ttlMs: HOUR_MS, cap: 20 }),
	page: Object.freeze({ ttlMs: HOUR_MS, cap: 200 }),
});

/** Milliseconds since the epoch. Injected so tests are deterministic. */
export type Clock = () => number;

export interface SessionStoreOptions {
	readonly now?: Clock;
	readonly newId?: () => string;
	readonly limits?: Partial<Record<SessionKind, Partial<SessionLimits>>>;
}

interface Entry {
	value: unknown;
	readonly expiresAt: number;
}

const HANDLE_PREFIX = 'h';
const HANDLE_LETTERS = 26;
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz';

/**
 * Default handle: `h` and 26 random lowercase letters (about 122 bits). Handles pass through D10 redaction on the way
 * to the client, so they carry no digits, hyphens, `@` or upper-case token prefixes that a redaction rule could mask
 * (a UUID can hold a run of 9 or more digits and come back as `<number>`, which the next call cannot find).
 */
export function newHandle(): string {
	const bytes = new Uint8Array(HANDLE_LETTERS * 2);
	let out = HANDLE_PREFIX;
	while (out.length < HANDLE_PREFIX.length + HANDLE_LETTERS) {
		globalThis.crypto.getRandomValues(bytes);
		for (const byte of bytes) {
			// 234 = 9 * 26: reject the top bytes so every letter is equally likely.
			if (byte < 234 && out.length < HANDLE_PREFIX.length + HANDLE_LETTERS) out += ALPHABET[byte % 26];
		}
	}
	return out;
}

const KINDS: readonly SessionKind[] = ['proposal', 'review', 'change', 'triage', 'page'];

export class SessionStore {
	private readonly now: Clock;
	private readonly newId: () => string;
	private readonly limits: Record<SessionKind, SessionLimits>;
	private readonly entries = new Map<SessionKind, Map<string, Entry>>();

	constructor(options: SessionStoreOptions = {}) {
		this.now = options.now ?? Date.now;
		this.newId = options.newId ?? newHandle;
		const limits = {} as Record<SessionKind, SessionLimits>;
		for (const kind of KINDS) {
			limits[kind] = { ...SESSION_LIMITS[kind], ...options.limits?.[kind] };
			this.entries.set(kind, new Map());
		}
		this.limits = limits;
	}

	/** Stores a value and returns its handle. At the cap, the oldest live entry of that kind is evicted. */
	put<T>(kind: SessionKind, value: T): string {
		const bucket = this.bucket(kind);
		const now = this.now();
		this.purgeExpired(bucket, now);
		const { ttlMs, cap } = this.limits[kind];
		while (bucket.size >= cap) {
			const oldest = bucket.keys().next();
			if (oldest.done) break;
			bucket.delete(oldest.value);
		}
		const id = this.newId();
		bucket.set(id, { value, expiresAt: now + ttlMs });
		return id;
	}

	/** Returns the value of a live handle; throws QaFault `RESULT_EXPIRED` for an expired or unknown one. */
	get<T>(kind: SessionKind, id: string): T {
		return this.live(kind, id).value as T;
	}

	/** Replaces the value of a live handle, keeping its expiry; throws `RESULT_EXPIRED` like `get`. */
	update<T>(kind: SessionKind, id: string, value: T): void {
		this.live(kind, id).value = value;
	}

	/** Removes a handle. Returns whether a live entry was removed. */
	delete(kind: SessionKind, id: string): boolean {
		const bucket = this.bucket(kind);
		const entry = bucket.get(id);
		if (!entry) return false;
		bucket.delete(id);
		return entry.expiresAt > this.now();
	}

	/** Number of live entries of a kind. */
	size(kind: SessionKind): number {
		const bucket = this.bucket(kind);
		this.purgeExpired(bucket, this.now());
		return bucket.size;
	}

	private live(kind: SessionKind, id: string): Entry {
		const bucket = this.bucket(kind);
		const entry = bucket.get(id);
		if (entry && entry.expiresAt > this.now()) return entry;
		if (entry) bucket.delete(id);
		throw new QaFault('RESULT_EXPIRED', `The ${kind} ${id} has expired or is unknown; run the tool again.`, [
			{ kind: 'result', name: id, detail: kind },
		]);
	}

	private bucket(kind: SessionKind): Map<string, Entry> {
		const bucket = this.entries.get(kind);
		if (!bucket) throw new QaFault('INTERNAL', `Unknown session kind ${String(kind)}.`);
		return bucket;
	}

	private purgeExpired(bucket: Map<string, Entry>, now: number): void {
		for (const [id, entry] of bucket) {
			if (entry.expiresAt <= now) bucket.delete(id);
		}
	}
}
