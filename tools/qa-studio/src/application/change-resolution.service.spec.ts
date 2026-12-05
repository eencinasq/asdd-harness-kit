import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
	statSync,
	symlinkSync,
	unlinkSync,
	writeFileSync,
} from 'node:fs';
import { rename } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { after, describe, test } from 'node:test';
import { AtomicFileWriter } from '../adapters/atomic-file-writer.ts';
import { NodeProjectFs } from '../adapters/node-project-fs.ts';
import { QaFault, type QaFaultCode, QaRefusal, type QaRefusalCode } from '../domain/errors.ts';
import type { WriteAllowlist } from '../domain/write-allowlist.ts';
import type { DomainEventName, EventLog, FileWriter } from '../ports/index.ts';
import { ChangeResolutionService } from './change-resolution.service.ts';
import { CHANGE_SESSION_KIND, type PendingChange, type PendingChangeFile } from './reviewable-change.service.ts';
import { SessionStore } from './session-store.ts';

const FIXTURE = join(import.meta.dirname, '../../test/fixtures/project');

const tempDirs: string[] = [];
after(() => {
	for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

const sha256 = (content: string): string => createHash('sha256').update(content, 'utf8').digest('hex');

/**
 * Every entry under `dir` (symlinks not followed) with its type, size, mtime and content: the file-system snapshot.
 * `dirTimes: false` leaves out directory mtimes (a rolled-back write creates and removes temp files in a folder).
 */
function snapshot(dir: string, dirTimes = true): Record<string, string> {
	const out: Record<string, string> = {};
	const walk = (abs: string) => {
		for (const entry of readdirSync(abs, { withFileTypes: true })) {
			const child = join(abs, entry.name);
			const rel = relative(dir, child);
			if (entry.isSymbolicLink()) out[rel] = 'symlink';
			else if (entry.isDirectory()) {
				out[rel] = dirTimes ? `dir ${statSync(child).mtimeMs}` : 'dir';
				walk(child);
			} else {
				const st = statSync(child);
				out[rel] = `file ${st.size} ${st.mtimeMs} ${readFileSync(child, 'utf8')}`;
			}
		}
	};
	walk(dir);
	return out;
}

/** A temp copy of the fixture project (Playwright at tests/e2e, Bruno at api-tests) plus a folder outside the root. */
function copyFixture(): { base: string; root: string; outside: string } {
	const base = realpathSync(mkdtempSync(join(tmpdir(), 'qa-studio-resolve-')));
	tempDirs.push(base);
	const root = join(base, 'project');
	const outside = join(base, 'outside');
	cpSync(FIXTURE, root, { recursive: true });
	mkdirSync(join(root, 'src'), { recursive: true });
	mkdirSync(outside, { recursive: true });
	return { base, root, outside };
}

const ALLOWLIST = { playwrightTestLocation: 'tests/e2e', brunoCollection: 'api-tests' } as const;

interface Harness {
	readonly root: string;
	readonly outside: string;
	readonly store: SessionStore;
	readonly service: ChangeResolutionService;
	readonly writeAllowlist: WriteAllowlist;
	/** What the service logged through its event log (design §8). */
	readonly events: { name: DomainEventName; payload?: Readonly<Record<string, unknown>> }[];
}

interface HarnessOptions {
	/** The allowlist of the context at accept time (defaults to the fixture's). */
	readonly allowlist?: Omit<WriteAllowlist, 'projectRoot'>;
	/** Replaces the composition-built writer. */
	readonly writer?: (root: string) => FileWriter;
	/** Replaces the recording event log. */
	readonly events?: EventLog;
}

/** Real adapters; the writer is built as the composition root must build it: WITH the write allowlist. */
async function harness(options: HarnessOptions = {}): Promise<Harness> {
	const { root, outside } = copyFixture();
	const fs = await NodeProjectFs.open(root);
	const store = new SessionStore();
	const writeAllowlist: WriteAllowlist = { projectRoot: fs.root, ...(options.allowlist ?? ALLOWLIST) };
	const writer =
		options.writer?.(fs.root) ??
		new AtomicFileWriter({ projectRoot: fs.root, allowlist: options.allowlist ?? ALLOWLIST });
	const events: Harness['events'] = [];
	const log: EventLog = options.events ?? { event: (name, payload) => events.push({ name, payload }) };
	const service = new ChangeResolutionService({
		fs,
		writer,
		store,
		context: { writeAllowlist },
		hash: sha256,
		events: log,
	});
	return { root: fs.root, outside, store, service, writeAllowlist, events };
}

type HeldFile = Pick<PendingChangeFile, 'path' | 'content'> & Partial<PendingChangeFile>;

/** Holds a pending change as `ReviewableChangeService.submit` does: the base hash of the current file, or null. */
function hold(h: Harness, files: readonly HeldFile[]): string {
	const held: PendingChangeFile[] = files.map((f) => {
		const abs = join(h.root, f.path);
		const current = existsSync(abs) ? readFileSync(abs, 'utf8') : undefined;
		return {
			kind: f.path.endsWith('.bru') ? 'bruno-file' : 'playwright-test',
			action: current === undefined ? 'create' : 'modify',
			base_sha256: current === undefined ? null : sha256(current),
			diff: '(diff)',
			...f,
		};
	});
	const value: Omit<PendingChange, 'change_id'> = { purpose: 'automate', case_id: 'TC-001', files: held, warnings: [] };
	const id = h.store.put(CHANGE_SESSION_KIND, value);
	h.store.update<PendingChange>(CHANGE_SESSION_KIND, id, { change_id: id, ...value });
	return id;
}

async function refusal(promise: Promise<unknown>, code: QaRefusalCode): Promise<QaRefusal> {
	try {
		await promise;
	} catch (error) {
		assert.ok(error instanceof QaRefusal, `expected QaRefusal ${code}, got ${String(error)}`);
		assert.equal(error.code, code, error.message);
		return error;
	}
	assert.fail(`expected QaRefusal ${code}, but the change was resolved`);
}

async function fault(promise: Promise<unknown>, code: QaFaultCode): Promise<QaFault> {
	try {
		await promise;
	} catch (error) {
		assert.ok(error instanceof QaFault, `expected QaFault ${code}, got ${String(error)}`);
		assert.equal(error.code, code, error.message);
		return error;
	}
	assert.fail(`expected QaFault ${code}, but the change was resolved`);
}

const NEW_TEST = "import { test } from '@playwright/test';\ntest('new', { tag: '@TC-001' }, async () => {});\n";
const NEW_BRU = 'meta {\n  name: new\n  type: http\n  tags: [TC-001]\n}\n';

describe('A05 ChangeResolutionService.resolve accept', () => {
	test('REQ-003 c5: accept writes every file into the effective test location and lists the written paths', async () => {
		const h = await harness();
		const modified = `${readFileSync(join(h.root, 'tests/e2e/login.spec.ts'), 'utf8')}// healed\n`;
		const id = hold(h, [
			{ path: 'tests/e2e/checkout.spec.ts', content: NEW_TEST },
			{ path: 'tests/e2e/login.spec.ts', content: modified },
			{ path: 'api-tests/orders/create.bru', content: NEW_BRU },
		]);

		const result = await h.service.resolve({ change_id: id, decision: 'accept' });

		assert.deepEqual(result, {
			change_id: id,
			status: 'accepted',
			written: ['tests/e2e/checkout.spec.ts', 'tests/e2e/login.spec.ts', 'api-tests/orders/create.bru'],
		});
		assert.equal(readFileSync(join(h.root, 'tests/e2e/checkout.spec.ts'), 'utf8'), NEW_TEST);
		assert.equal(readFileSync(join(h.root, 'tests/e2e/login.spec.ts'), 'utf8'), modified);
		assert.equal(readFileSync(join(h.root, 'api-tests/orders/create.bru'), 'utf8'), NEW_BRU);
	});

	test('REQ-003 c5: a location set by the QA Studio project config is the effective one', async () => {
		const configured = { playwrightTestLocation: 'e2e/configured', brunoCollection: 'api-tests' };
		const h = await harness({ allowlist: configured });
		const id = hold(h, [{ path: 'e2e/configured/flow.spec.ts', content: NEW_TEST }]);

		const result = await h.service.resolve({ change_id: id, decision: 'accept' });

		assert.deepEqual(result.written, ['e2e/configured/flow.spec.ts']);
		assert.equal(readFileSync(join(h.root, 'e2e/configured/flow.spec.ts'), 'utf8'), NEW_TEST);
	});

	test('REQ-003 c5: the base check uses the injected hasher', async () => {
		const { root } = copyFixture();
		const fs = await NodeProjectFs.open(root);
		const store = new SessionStore();
		const hashed: string[] = [];
		const hash = (content: string) => {
			hashed.push(content);
			return 'fixed-hash';
		};
		const service = new ChangeResolutionService({
			fs,
			writer: new AtomicFileWriter({ projectRoot: fs.root, allowlist: ALLOWLIST }),
			store,
			context: { writeAllowlist: { projectRoot: fs.root, ...ALLOWLIST } },
			hash,
		});
		const file: PendingChangeFile = {
			path: 'tests/e2e/login.spec.ts',
			kind: 'playwright-test',
			action: 'modify',
			content: NEW_TEST,
			base_sha256: 'fixed-hash',
			diff: '',
		};
		const id = store.put(CHANGE_SESSION_KIND, { purpose: 'fix_test', files: [file], warnings: [] });

		await service.resolve({ change_id: id, decision: 'accept' });

		assert.deepEqual(hashed, [readFileSync(join(FIXTURE, 'tests/e2e/login.spec.ts'), 'utf8')]);
		assert.equal(readFileSync(join(fs.root, 'tests/e2e/login.spec.ts'), 'utf8'), NEW_TEST);
	});

	test('REQ-003 c5: a failure in the middle of the write rolls back and writes none; the change stays for a retry', async () => {
		let renames = 0;
		const h = await harness({
			writer: (root) =>
				new AtomicFileWriter({
					projectRoot: root,
					allowlist: ALLOWLIST,
					fs: {
						rename: async (from, to) => {
							renames++;
							if (renames === 2) throw Object.assign(new Error('disk full'), { code: 'ENOSPC' });
							await rename(from, to);
						},
					},
				}),
		});
		const id = hold(h, [
			{ path: 'tests/e2e/a.spec.ts', content: NEW_TEST },
			{ path: 'tests/e2e/b.spec.ts', content: NEW_TEST },
		]);
		const before = snapshot(h.root, false);

		await fault(h.service.resolve({ change_id: id, decision: 'accept' }), 'INTERNAL');

		assert.equal(existsSync(join(h.root, 'tests/e2e/a.spec.ts')), false);
		assert.equal(existsSync(join(h.root, 'tests/e2e/b.spec.ts')), false);
		assert.deepEqual(snapshot(h.root, false), before);
		assert.equal(h.store.size(CHANGE_SESSION_KIND), 1, 'a fault keeps the change for a retry');
		const retry = await h.service.resolve({ change_id: id, decision: 'accept' });
		assert.equal(retry.status, 'accepted');
	});
});

describe('A05 ChangeResolutionService.resolve staleness (CHANGE_STALE)', () => {
	test('REQ-003 c5 CHANGE_STALE: a target modified since the diff refuses the whole change; nothing is written', async () => {
		const h = await harness();
		const id = hold(h, [
			{ path: 'tests/e2e/new.spec.ts', content: NEW_TEST },
			{ path: 'tests/e2e/login.spec.ts', content: NEW_TEST },
		]);
		writeFileSync(join(h.root, 'tests/e2e/login.spec.ts'), 'edited by someone else\n');
		const before = snapshot(h.root);

		const error = await refusal(h.service.resolve({ change_id: id, decision: 'accept' }), 'CHANGE_STALE');

		assert.deepEqual(error.named, [
			{ kind: 'path', name: 'tests/e2e/login.spec.ts', detail: 'modified since the diff' },
		]);
		assert.deepEqual(snapshot(h.root), before);
	});

	test('REQ-003 c5 CHANGE_STALE: a create whose target appeared since the diff is refused', async () => {
		const h = await harness();
		const id = hold(h, [{ path: 'tests/e2e/new.spec.ts', content: NEW_TEST }]);
		writeFileSync(join(h.root, 'tests/e2e/new.spec.ts'), 'someone was first\n');
		const before = snapshot(h.root);

		const error = await refusal(h.service.resolve({ change_id: id, decision: 'accept' }), 'CHANGE_STALE');

		assert.equal(error.named[0]?.name, 'tests/e2e/new.spec.ts');
		assert.deepEqual(snapshot(h.root), before);
	});

	test('REQ-003 c5 CHANGE_STALE: a modify whose target was deleted since the diff is refused', async () => {
		const h = await harness();
		const id = hold(h, [{ path: 'tests/e2e/login.spec.ts', content: NEW_TEST }]);
		unlinkSync(join(h.root, 'tests/e2e/login.spec.ts'));

		const error = await refusal(h.service.resolve({ change_id: id, decision: 'accept' }), 'CHANGE_STALE');

		assert.equal(error.named[0]?.detail, 'deleted since the diff');
		assert.equal(existsSync(join(h.root, 'tests/e2e/login.spec.ts')), false);
	});

	test('REQ-003 c5 CHANGE_STALE: the refused change is discarded (a second resolve gives RESULT_EXPIRED)', async () => {
		const h = await harness();
		const id = hold(h, [{ path: 'tests/e2e/login.spec.ts', content: NEW_TEST }]);
		writeFileSync(join(h.root, 'tests/e2e/login.spec.ts'), 'changed\n');

		await refusal(h.service.resolve({ change_id: id, decision: 'accept' }), 'CHANGE_STALE');

		await fault(h.service.resolve({ change_id: id, decision: 'accept' }), 'RESULT_EXPIRED');
	});
});

describe('A05 ChangeResolutionService.resolve path re-check (REQ-003 c7)', () => {
	test('REQ-003 c7: a path out of the current allowlist (config changed since submit) is refused and named; nothing written', async () => {
		const h = await harness({ allowlist: { playwrightTestLocation: 'e2e', brunoCollection: 'api-tests' } });
		const id = hold(h, [
			{ path: 'api-tests/orders/create.bru', content: NEW_BRU },
			{ path: 'tests/e2e/new.spec.ts', content: NEW_TEST },
		]);
		const before = snapshot(h.root);

		const error = await refusal(h.service.resolve({ change_id: id, decision: 'accept' }), 'PATH_NOT_ALLOWED');

		assert.deepEqual(
			error.named.map((item) => item.name),
			['tests/e2e/new.spec.ts'],
		);
		assert.match(error.message, /tests\/e2e\/new\.spec\.ts/);
		assert.deepEqual(snapshot(h.root), before);
		await fault(h.service.resolve({ change_id: id, decision: 'accept' }), 'RESULT_EXPIRED');
	});

	test('REQ-003 c7: a hidden or reserved segment is refused at accept', async () => {
		const h = await harness();
		const id = hold(h, [{ path: 'tests/e2e/.hidden/x.spec.ts', content: NEW_TEST }]);

		const error = await refusal(h.service.resolve({ change_id: id, decision: 'accept' }), 'PATH_NOT_ALLOWED');

		assert.equal(error.named[0]?.name, 'tests/e2e/.hidden/x.spec.ts');
		assert.equal(existsSync(join(h.root, 'tests/e2e/.hidden')), false);
	});

	test('REQ-003 c7: writer built WITH the allowlist refuses a target folder symlinked out of the allowlist after submit', async () => {
		const h = await harness();
		const id = hold(h, [{ path: 'tests/e2e/linked/escape.spec.ts', content: NEW_TEST }]);
		// After the submit, the target folder becomes a symlink to a folder inside the root but outside the allowlist.
		symlinkSync(join(h.root, 'src'), join(h.root, 'tests/e2e/linked'));
		const before = snapshot(h.root);

		const error = await refusal(h.service.resolve({ change_id: id, decision: 'accept' }), 'PATH_NOT_ALLOWED');

		assert.equal(error.named[0]?.name, 'tests/e2e/linked/escape.spec.ts');
		assert.equal(existsSync(join(h.root, 'src/escape.spec.ts')), false);
		assert.deepEqual(snapshot(h.root), before);
	});

	test('REQ-003 c7: writer built WITH the allowlist refuses a target folder symlinked out of the project root', async () => {
		const h = await harness();
		const id = hold(h, [{ path: 'tests/e2e/out/escape.spec.ts', content: NEW_TEST }]);
		symlinkSync(h.outside, join(h.root, 'tests/e2e/out'));

		await refusal(h.service.resolve({ change_id: id, decision: 'accept' }), 'PATH_NOT_ALLOWED');

		assert.deepEqual(readdirSync(h.outside), []);
	});

	test('REQ-003 c7: the allowlist in the writer is what stops the in-root symlink (without it the file lands in src/)', async () => {
		const h = await harness({ writer: (root) => new AtomicFileWriter({ projectRoot: root }) });
		const id = hold(h, [{ path: 'tests/e2e/linked/escape.spec.ts', content: NEW_TEST }]);
		symlinkSync(join(h.root, 'src'), join(h.root, 'tests/e2e/linked'));

		await h.service.resolve({ change_id: id, decision: 'accept' });

		assert.equal(readFileSync(join(h.root, 'src/escape.spec.ts'), 'utf8'), NEW_TEST);
	});
});

describe('A05 ChangeResolutionService.resolve reject and expiry', () => {
	test('REQ-003 c6: reject writes no file and discards the change', async () => {
		const h = await harness();
		const id = hold(h, [
			{ path: 'tests/e2e/new.spec.ts', content: NEW_TEST },
			{ path: 'api-tests/orders/create.bru', content: NEW_BRU },
		]);
		const before = snapshot(h.root);

		const result = await h.service.resolve({ change_id: id, decision: 'reject' });

		assert.deepEqual(result, { change_id: id, status: 'rejected', written: [] });
		assert.deepEqual(snapshot(h.root), before);
		assert.equal(h.store.size(CHANGE_SESSION_KIND), 0);
	});

	test('REQ-003 c6: a resolve after a reject gives RESULT_EXPIRED and writes nothing', async () => {
		const h = await harness();
		const id = hold(h, [{ path: 'tests/e2e/new.spec.ts', content: NEW_TEST }]);
		await h.service.resolve({ change_id: id, decision: 'reject' });
		const before = snapshot(h.root);

		await fault(h.service.resolve({ change_id: id, decision: 'accept' }), 'RESULT_EXPIRED');

		assert.deepEqual(snapshot(h.root), before);
	});

	test('REQ-003 c5: a second resolve after an accept gives RESULT_EXPIRED', async () => {
		const h = await harness();
		const id = hold(h, [{ path: 'tests/e2e/new.spec.ts', content: NEW_TEST }]);
		await h.service.resolve({ change_id: id, decision: 'accept' });

		await fault(h.service.resolve({ change_id: id, decision: 'accept' }), 'RESULT_EXPIRED');
		await fault(h.service.resolve({ change_id: id, decision: 'reject' }), 'RESULT_EXPIRED');
	});

	test('REQ-003 c5: two concurrent accepts of one change write once; the other gives RESULT_EXPIRED', async () => {
		const h = await harness();
		const id = hold(h, [{ path: 'tests/e2e/new.spec.ts', content: NEW_TEST }]);

		const outcomes = await Promise.allSettled([
			h.service.resolve({ change_id: id, decision: 'accept' }),
			h.service.resolve({ change_id: id, decision: 'accept' }),
		]);

		assert.equal(outcomes.filter((o) => o.status === 'fulfilled').length, 1);
		const rejected = outcomes.find((o) => o.status === 'rejected');
		assert.ok(rejected?.status === 'rejected' && rejected.reason instanceof QaFault);
		assert.equal(rejected.reason.code, 'RESULT_EXPIRED');
		assert.equal(readFileSync(join(h.root, 'tests/e2e/new.spec.ts'), 'utf8'), NEW_TEST);
	});

	test('an unknown change id gives RESULT_EXPIRED', async () => {
		const h = await harness();
		await fault(h.service.resolve({ change_id: 'hunknown', decision: 'reject' }), 'RESULT_EXPIRED');
	});
});

describe('A05 ChangeResolutionService domain event logs (REQ-006 c6)', () => {
	const SECRET_LIKE = 'Bearer abcdefghijklmnop';

	test('REQ-006 c6: an accept logs change_accepted once, after the atomic write, with the change id and paths', async () => {
		const h = await harness();
		const content = `${NEW_TEST}// ${SECRET_LIKE}\n`;
		const id = hold(h, [
			{ path: 'tests/e2e/checkout.spec.ts', content },
			{ path: 'api-tests/orders/create.bru', content: NEW_BRU },
		]);

		await h.service.resolve({ change_id: id, decision: 'accept' });

		assert.deepEqual(h.events, [
			{
				name: 'change_accepted',
				payload: { change_id: id, paths: ['tests/e2e/checkout.spec.ts', 'api-tests/orders/create.bru'] },
			},
		]);
		const text = JSON.stringify(h.events);
		for (const leaked of [SECRET_LIKE, '@playwright/test', 'meta {', '(diff)']) {
			assert.ok(!text.includes(leaked), `payload carries ${leaked}`);
		}
	});

	test('REQ-006 c6: change_accepted is logged only once the files exist', async () => {
		let root = '';
		const seen: boolean[] = [];
		const h = await harness({
			events: {
				event: (name) => {
					if (name === 'change_accepted') seen.push(existsSync(join(root, 'tests/e2e/checkout.spec.ts')));
				},
			},
		});
		root = h.root;
		const id = hold(h, [{ path: 'tests/e2e/checkout.spec.ts', content: NEW_TEST }]);
		await h.service.resolve({ change_id: id, decision: 'accept' });
		assert.deepEqual(seen, [true]);
	});

	test('REQ-006 c6: a reject logs change_rejected once with the change id only', async () => {
		const h = await harness();
		const id = hold(h, [{ path: 'tests/e2e/new.spec.ts', content: NEW_TEST }]);

		await h.service.resolve({ change_id: id, decision: 'reject' });

		assert.deepEqual(h.events, [{ name: 'change_rejected', payload: { change_id: id } }]);
	});

	test('REQ-006 c6: a CHANGE_STALE refusal at accept logs change_rejected with the code; no change_accepted', async () => {
		const h = await harness();
		const id = hold(h, [{ path: 'tests/e2e/login.spec.ts', content: NEW_TEST }]);
		writeFileSync(join(h.root, 'tests/e2e/login.spec.ts'), 'edited by someone else\n');

		await refusal(h.service.resolve({ change_id: id, decision: 'accept' }), 'CHANGE_STALE');

		assert.deepEqual(h.events, [{ name: 'change_rejected', payload: { change_id: id, code: 'CHANGE_STALE' } }]);
	});

	test('REQ-006 c6: a PATH_NOT_ALLOWED re-check at accept logs allowlist_refusal and change_rejected, once each', async () => {
		const h = await harness({ allowlist: { playwrightTestLocation: 'e2e', brunoCollection: 'api-tests' } });
		const id = hold(h, [
			{ path: 'api-tests/orders/create.bru', content: NEW_BRU },
			{ path: 'tests/e2e/new.spec.ts', content: NEW_TEST },
		]);

		await refusal(h.service.resolve({ change_id: id, decision: 'accept' }), 'PATH_NOT_ALLOWED');

		assert.deepEqual(h.events, [
			{ name: 'allowlist_refusal', payload: { code: 'PATH_NOT_ALLOWED', paths: ['tests/e2e/new.spec.ts'] } },
			{ name: 'change_rejected', payload: { change_id: id, code: 'PATH_NOT_ALLOWED' } },
		]);
	});

	test('REQ-006 c6: a PATH_NOT_ALLOWED from the writer (symlink after submit) logs the same two events', async () => {
		const h = await harness();
		const id = hold(h, [{ path: 'tests/e2e/linked/escape.spec.ts', content: NEW_TEST }]);
		symlinkSync(join(h.root, 'src'), join(h.root, 'tests/e2e/linked'));

		await refusal(h.service.resolve({ change_id: id, decision: 'accept' }), 'PATH_NOT_ALLOWED');

		assert.deepEqual(
			h.events.map((e) => [e.name, e.payload?.code]),
			[
				['allowlist_refusal', 'PATH_NOT_ALLOWED'],
				['change_rejected', 'PATH_NOT_ALLOWED'],
			],
		);
		assert.ok(!JSON.stringify(h.events).includes(h.root), 'paths stay project-relative');
	});

	test('REQ-006 c6: a fault at accept and an expired id log nothing', async () => {
		let renames = 0;
		const h = await harness({
			writer: (root) =>
				new AtomicFileWriter({
					projectRoot: root,
					allowlist: ALLOWLIST,
					fs: {
						rename: async (from, to) => {
							renames++;
							if (renames === 1) throw Object.assign(new Error('disk full'), { code: 'ENOSPC' });
							await rename(from, to);
						},
					},
				}),
		});
		const id = hold(h, [{ path: 'tests/e2e/a.spec.ts', content: NEW_TEST }]);
		await fault(h.service.resolve({ change_id: id, decision: 'accept' }), 'INTERNAL');
		await fault(h.service.resolve({ change_id: 'hunknown', decision: 'reject' }), 'RESULT_EXPIRED');
		assert.deepEqual(h.events, []);
	});

	test('REQ-006 c6: a throwing event log never breaks an accept, a reject or a refusal', async () => {
		const throwing: EventLog = {
			event: () => {
				throw new Error('logger down');
			},
		};
		const h = await harness({ events: throwing });
		const accepted = hold(h, [{ path: 'tests/e2e/new.spec.ts', content: NEW_TEST }]);
		assert.equal((await h.service.resolve({ change_id: accepted, decision: 'accept' })).status, 'accepted');
		const rejected = hold(h, [{ path: 'tests/e2e/other.spec.ts', content: NEW_TEST }]);
		assert.equal((await h.service.resolve({ change_id: rejected, decision: 'reject' })).status, 'rejected');
		const refused = hold(h, [{ path: 'src/app.spec.ts', content: NEW_TEST }]);
		await refusal(h.service.resolve({ change_id: refused, decision: 'accept' }), 'PATH_NOT_ALLOWED');
	});
});
