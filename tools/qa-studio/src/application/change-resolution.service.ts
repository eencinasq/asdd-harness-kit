/**
 * A05 reviewable change, resolve half (design §2 A05, §3.5 "Accept", §5.3, §5.4, §6 `qa_resolve_change`; ADR-002;
 * REQ-003 c5, c6, c7). Application layer: depends on `src/ports` and `src/domain` only.
 *
 * `resolve` takes a pending change held by `ReviewableChangeService.submit` (TASK-088) and:
 * - `accept`: re-checks every target before writing anything.
 *   1. D07 (`assertWriteAllowed`) against the CURRENT write allowlist of the context: the config may have changed since
 *      the submit (`PATH_NOT_ALLOWED`, naming every refused path, REQ-003 c7).
 *   2. Staleness against the diff-time base: a modify needs the current content's SHA-256 to equal `base_sha256`; a
 *      create needs the target to be still absent (`CHANGE_STALE`, naming every stale path).
 *   3. P02 `FileWriter.writeAll`: all files or none, rolled back on a failure in the middle (REQ-003 c5). The files go
 *      to the paths the change holds, which D07 placed in the effective test location (detected or configured).
 * - `reject`: discards the change and writes nothing (REQ-003 c6).
 *
 * After an accept, a reject or a refusal at accept the change is gone: a second resolve of the same id gives QaFault
 * `RESULT_EXPIRED` (design §6). A fault (e.g. an I/O error after the writer's rollback) keeps the change so the engineer
 * can retry. While one resolve of an id runs, another resolve of the same id gives `RESULT_EXPIRED` as well.
 *
 * Events (design §8, REQ-006 c6): `change_accepted` (change id, written paths) after the atomic write;
 * `change_rejected` (change id) on reject, and (change id, code) on a refusal at accept; `allowlist_refusal` (code,
 * paths) for a `PATH_NOT_ALLOWED` at accept, from the re-check or the writer. Faults and expired ids log nothing. A
 * throwing event log never breaks the resolution.
 *
 * Wiring (binding): the composition root MUST construct the P02 writer (AD01 `AtomicFileWriter`) WITH the write
 * allowlist. This service checks each path itself (defence in depth), but only the writer's `realpath` check catches a
 * symlinked folder that leads out of the allowlist (or the root) between the check and the write.
 */

import { type NamedItem, QaFault, QaRefusal } from '../domain/errors.ts';
import { assertWriteAllowed, type WriteAllowlist } from '../domain/write-allowlist.ts';
import type { EventLog, FileWriter, ProjectFs, RelPath } from '../ports/index.ts';
import {
	allowlistRefusalPayload,
	type ContentHasher,
	discardPendingChange,
	emitEvent,
	getPendingChange,
	isAllowlistRefusal,
	type PendingChange,
	type PendingChangeFile,
} from './reviewable-change.service.ts';
import type { SessionStore } from './session-store.ts';

export type ChangeDecision = 'accept' | 'reject';

export interface ResolveChangeInput {
	readonly change_id: string;
	readonly decision: ChangeDecision;
}

/** The `qa_resolve_change` response payload (design §6): `status` and the `written` paths (empty on reject). */
export interface ResolveChangeResult {
	readonly change_id: string;
	readonly status: 'accepted' | 'rejected';
	readonly written: readonly RelPath[];
}

/** The slice of the project context this service needs (`ProjectContext` satisfies it). */
export interface ChangeResolutionContext {
	readonly writeAllowlist: WriteAllowlist;
}

export interface ChangeResolutionDeps {
	/** P01 over the project root of `context` (reads the current targets for the staleness check). */
	readonly fs: ProjectFs;
	/** P02. The composition root must construct it with the write allowlist (see the module comment). */
	readonly writer: FileWriter;
	/** The app-wide C10 store, shared with `ReviewableChangeService`. */
	readonly store: Pick<SessionStore, 'get' | 'delete'>;
	readonly context: ChangeResolutionContext;
	/** SHA-256 hex of UTF-8 content, the same hasher the submit used. */
	readonly hash: ContentHasher;
	/** Design §8 domain events (`change_accepted`, `change_rejected`, `allowlist_refusal`). Default: no-op. */
	readonly events?: EventLog;
}

const NO_EVENTS: EventLog = { event: () => {} };

function parentOf(path: RelPath): RelPath {
	const slash = path.lastIndexOf('/');
	return slash === -1 ? '.' : path.slice(0, slash);
}

function nameOf(path: RelPath): string {
	return path.slice(path.lastIndexOf('/') + 1);
}

export class ChangeResolutionService {
	readonly events: EventLog;
	private readonly fs: ProjectFs;
	private readonly writer: FileWriter;
	private readonly store: Pick<SessionStore, 'get' | 'delete'>;
	private readonly context: ChangeResolutionContext;
	private readonly hash: ContentHasher;
	/** Change ids whose resolution is running (per service instance; the composition shares one instance). */
	private readonly inFlight = new Set<string>();

	constructor(deps: ChangeResolutionDeps) {
		this.fs = deps.fs;
		this.writer = deps.writer;
		this.store = deps.store;
		this.context = deps.context;
		this.hash = deps.hash;
		this.events = deps.events ?? NO_EVENTS;
	}

	/**
	 * `qa_resolve_change`. Throws QaFault `RESULT_EXPIRED` for an unknown, expired, resolved or in-flight change; on
	 * accept, QaRefusal `PATH_NOT_ALLOWED` or `CHANGE_STALE` (nothing written, the change discarded).
	 */
	async resolve(input: ResolveChangeInput): Promise<ResolveChangeResult> {
		const { change_id } = input;
		if (this.inFlight.has(change_id)) {
			throw new QaFault('RESULT_EXPIRED', `the change ${change_id} is already being resolved`, [
				{ kind: 'result', name: change_id },
			]);
		}
		const change = getPendingChange(this.store, change_id);
		if (input.decision === 'reject') {
			discardPendingChange(this.store, change_id);
			emitEvent(this.events, 'change_rejected', { change_id });
			return { change_id, status: 'rejected', written: [] };
		}
		this.inFlight.add(change_id);
		try {
			const written = await this.accept(change);
			discardPendingChange(this.store, change_id);
			emitEvent(this.events, 'change_accepted', { change_id, paths: written });
			return { change_id, status: 'accepted', written };
		} catch (error) {
			if (error instanceof QaRefusal) {
				discardPendingChange(this.store, change_id);
				if (isAllowlistRefusal(error)) emitEvent(this.events, 'allowlist_refusal', allowlistRefusalPayload(error));
				emitEvent(this.events, 'change_rejected', { change_id, code: error.code });
			}
			throw error;
		} finally {
			this.inFlight.delete(change_id);
		}
	}

	private async accept(change: PendingChange): Promise<RelPath[]> {
		const policy = this.context.writeAllowlist;
		const refused: NamedItem[] = [];
		const allowed: { file: PendingChangeFile; path: RelPath }[] = [];
		for (const file of change.files) {
			try {
				allowed.push({ file, path: assertWriteAllowed(policy, file.path).relativePath });
			} catch (error) {
				if (!(error instanceof QaRefusal)) throw error;
				refused.push(...error.named);
			}
		}
		if (refused.length > 0) {
			const paths = refused.map((item) => `"${item.name}"${item.detail ? ` (${item.detail})` : ''}`).join(', ');
			throw new QaRefusal('PATH_NOT_ALLOWED', `accept refused, nothing written: ${paths}`, refused);
		}

		const stale: NamedItem[] = [];
		for (const { file, path } of allowed) {
			const reason = await this.staleness(file, path);
			if (reason !== undefined) stale.push({ kind: 'path', name: file.path, detail: reason });
		}
		if (stale.length > 0) {
			const paths = stale.map((item) => `"${item.name}" (${item.detail})`).join(', ');
			throw new QaRefusal(
				'CHANGE_STALE',
				`accept refused, nothing written: the target changed since the diff: ${paths}`,
				stale,
			);
		}

		const result = await this.writer.writeAll(allowed.map(({ file, path }) => ({ path, content: file.content })));
		return [...result.written];
	}

	/** `undefined` when the target is as it was at diff time; otherwise why it is stale. */
	private async staleness(file: PendingChangeFile, path: RelPath): Promise<string | undefined> {
		const st = await this.fs.stat(path);
		if (file.base_sha256 === null) {
			if (st !== null) return 'created since the diff';
			// `stat` answers null for an entry that resolves outside the root: listed but unresolvable is not absent.
			const siblings = await this.fs.list(parentOf(path));
			return siblings.includes(nameOf(path)) ? 'created since the diff' : undefined;
		}
		if (st === null) return 'deleted since the diff';
		if (st.kind !== 'file') return 'no longer a file';
		const current = await this.hash(await this.fs.readText(path));
		return current === file.base_sha256 ? undefined : 'modified since the diff';
	}
}
