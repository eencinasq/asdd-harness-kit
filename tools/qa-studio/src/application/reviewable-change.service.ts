/**
 * A05 reviewable change, submit half (design §2 A05, §5.3, §5.4, §6 `qa_submit_change`, §7; ADR-002 S4 Mode A;
 * REQ-003 c3, c4, c7, c8, c10; REQ-004 c9). Application layer: depends on `src/ports` and `src/domain` only (plus the
 * `diff` library, which is pure computation).
 *
 * `submit` validates the files the host agent produced and holds them as a pending change. It writes NOTHING (c4):
 * 1. Caps: 1 to {@link MAX_CHANGE_FILES} files, each at most {@link MAX_CHANGE_FILE_BYTES} UTF-8 bytes (design §7; the
 *    tool's zod schema enforces the same caps, so a breach here is a fault).
 * 2. D07 path policy (c7): `classifyWritePath` on each path, then the real path of every existing ancestor through P01
 *    (`ProjectFs.stat` resolves `realpath` and refuses what leaves the root; an entry that `list` shows but `stat`
 *    cannot resolve is a symlink leading outside). Every refused path is named (`PATH_NOT_ALLOWED`), none is offered.
 * 3. D05 case link (c3): each test file (Playwright test, Bruno request; not a Bruno environment file nor a case file)
 *    must carry the link to `case_id` and not the case's requirement reference, checked with the format of its write
 *    route. A modified test must also keep every case link it carries today (REQ-004 c9: a fix never unlinks).
 * 4. D06 hosts (c8): absolute URL literals must be in the environment allowlist; runtime-built URLs and unreviewed
 *    hosts are returned as `warnings` and do not block.
 * 5. D06 credentials (c10): no credential literal in any file.
 * Then it computes a unified diff (`diff`) against the current file (create or modify), records the SHA-256 of each
 * target at diff time (`base_sha256`, `null` for a create) for the accept-time staleness check (TASK-092), and stores
 * the change in the C10 session store (kind `change`).
 *
 * Events (design §8, REQ-006 c6): `change_proposed` (change id, purpose, paths) once the change is held, and
 * `allowlist_refusal` (code and the refused paths or origins) for `PATH_NOT_ALLOWED` and `HOST_NOT_ALLOWED`. Payloads
 * carry ids, codes and project-relative paths only; a throwing event log never breaks the submit.
 *
 * Accept and reject are TASK-092 (`change-resolution.service.ts`): it reads the change with {@link getPendingChange},
 * re-checks every target with D07 and its base hash, and writes atomically.
 */

import { createTwoFilesPatch } from 'diff';
import { checkSubmission, scanLinks, type TestFormat } from '../domain/case-link.ts';
import { type AllowlistEntry, assertHostsAllowed, type HostWarning } from '../domain/content-policy.ts';
import {
	type CredentialFinding,
	credentialLiteralRefusal,
	credentialSourceForPath,
	findCredentialLiteralsInContent,
} from '../domain/credential-literal.ts';
import { type NamedItem, QaFault, QaRefusal } from '../domain/errors.ts';
import { parseRequirementRef, type RequirementRef } from '../domain/requirement-ref.ts';
import { isCaseId } from '../domain/tc-id.ts';
import {
	CASE_STORE_DIR,
	classifyWritePath,
	resolveWithinRoot,
	type WriteAllowlist,
	type WriteTargetKind,
} from '../domain/write-allowlist.ts';
import type { DomainEventName, EventLog, ProjectFs, RelPath } from '../ports/index.ts';
import type { SessionStore } from './session-store.ts';

/** At most this many files per change (design §6, §7). */
export const MAX_CHANGE_FILES = 5;
/** At most this many UTF-8 bytes per submitted file (design §6, §7). */
export const MAX_CHANGE_FILE_BYTES = 1024 * 1024;
/** The C10 session kind that holds pending changes. */
export const CHANGE_SESSION_KIND = 'change';

/**
 * Why a change is proposed. `automate` and `fix_test` come from the host through `qa_submit_change`; `mark_flaky` is
 * built server-side by the triage action mark-flaky (case files only, TL sess-qa-studio-329) and is not accepted from
 * the host.
 */
export type ChangePurpose = 'automate' | 'fix_test' | 'mark_flaky';
export type ChangeAction = 'create' | 'modify';

/** SHA-256 of the UTF-8 content as lower-case hex. Injected: the application layer has no `node:crypto`. */
export type ContentHasher = (content: string) => string | Promise<string>;

export interface SubmittedFile {
	/** Project-root-relative POSIX path, as the host sent it. */
	readonly path: string;
	readonly content: string;
}

export interface SubmitChangeInput {
	readonly purpose: ChangePurpose;
	/** Required for `automate`; for `fix_test` and `mark_flaky` it is checked when given. */
	readonly case_id?: string;
	readonly files: readonly SubmittedFile[];
}

/** One held file. `path` is normalized (relative to the root); `content` is what accept writes. */
export interface PendingChangeFile {
	readonly path: RelPath;
	readonly kind: WriteTargetKind;
	readonly action: ChangeAction;
	readonly content: string;
	/** SHA-256 of the current file at diff time; `null` for a create (the target must still be absent at accept). */
	readonly base_sha256: string | null;
	readonly diff: string;
}

/** A pending reviewable change, held in the session store until accepted or rejected (TASK-092). */
export interface PendingChange {
	readonly change_id: string;
	readonly purpose: ChangePurpose;
	readonly case_id?: string;
	readonly files: readonly PendingChangeFile[];
	readonly warnings: readonly HostWarning[];
}

/** The `qa_submit_change` response payload (design §6). */
export interface SubmitChangeResult {
	readonly change_id: string;
	readonly purpose: ChangePurpose;
	readonly case_id?: string;
	readonly files: readonly { readonly path: RelPath; readonly action: ChangeAction; readonly diff: string }[];
	/** Runtime-built URLs and unreviewed hosts (design §7 "Hosts"); they do not block. */
	readonly warnings: readonly HostWarning[];
}

/** The slice of the project context this service needs (`ProjectContext` satisfies it). */
export interface ReviewableChangeContext {
	readonly writeAllowlist: WriteAllowlist;
	readonly allowlist: { readonly entries: readonly AllowlistEntry[] };
}

export interface ReviewableChangeDeps {
	/** P01 over the project root of `context`. */
	readonly fs: ProjectFs;
	/** The app-wide C10 store, shared with the change resolution service. */
	readonly store: Pick<SessionStore, 'put' | 'get' | 'update' | 'delete'>;
	readonly context: ReviewableChangeContext;
	readonly hash: ContentHasher;
	/** Design §8 domain events (`change_proposed`, `allowlist_refusal`). Default: no-op. */
	readonly events?: EventLog;
}

/** Reads a live pending change; throws QaFault `RESULT_EXPIRED` for an expired or unknown id. */
export function getPendingChange(store: Pick<SessionStore, 'get'>, changeId: string): PendingChange {
	return store.get<PendingChange>(CHANGE_SESSION_KIND, changeId);
}

/** Drops a pending change (after accept or reject). Returns whether a live change was removed. */
export function discardPendingChange(store: Pick<SessionStore, 'delete'>, changeId: string): boolean {
	return store.delete(CHANGE_SESSION_KIND, changeId);
}

const NO_EVENTS: EventLog = { event: () => {} };

/** Shown in an event payload instead of a refused path that is absolute or leaves the project root. */
export const PATH_OUTSIDE_PROJECT = '(outside the project)';

/**
 * Emits one design §8 event. Logging is best effort: a throwing event log never breaks the operation (REQ-006 c6).
 * Callers pass ids, codes, counts and project-relative paths only (never content, diffs or secrets).
 */
export function emitEvent(events: EventLog, name: DomainEventName, payload: Readonly<Record<string, unknown>>): void {
	try {
		events.event(name, payload);
	} catch {
		// The event log is diagnostics only; the operation's result stands.
	}
}

/**
 * A path as it may appear in an event payload: project-relative POSIX paths pass; an absolute path, a drive or UNC
 * path, a backslash path or one with a `..` segment (as a host may submit) becomes {@link PATH_OUTSIDE_PROJECT}.
 */
export function loggablePath(path: string): string {
	const outside =
		path === '' ||
		path.startsWith('/') ||
		path.includes('\\') ||
		path.includes('\u0000') ||
		/^[A-Za-z]:/.test(path) ||
		path.split('/').includes('..');
	return outside ? PATH_OUTSIDE_PROJECT : path;
}

/** The `allowlist_refusal` payload of a refusal (design §8): the code plus the named paths or origins. */
export function allowlistRefusalPayload(error: QaRefusal): Readonly<Record<string, unknown>> {
	if (error.code === 'HOST_NOT_ALLOWED') {
		const origins = [...new Set(error.named.filter((n) => n.kind === 'host').map((n) => n.name))];
		return { code: error.code, origins };
	}
	return { code: error.code, paths: error.named.filter((n) => n.kind === 'path').map((n) => loggablePath(n.name)) };
}

const ALLOWLIST_REFUSAL_CODES: ReadonlySet<string> = new Set([
	'HOST_NOT_ALLOWED',
	'ENV_ALLOWLIST_EMPTY',
	'PATH_NOT_ALLOWED',
]);

/** Whether the error is one of the design §8 `allowlist_refusal` codes. */
export function isAllowlistRefusal(error: unknown): error is QaRefusal {
	return error instanceof QaRefusal && ALLOWLIST_REFUSAL_CODES.has(error.code);
}

interface ResolvedTarget {
	readonly given: string;
	readonly path: RelPath;
	readonly kind: WriteTargetKind;
	readonly content: string;
	/** The current file text, or `undefined` for a create. */
	readonly current?: string;
}

type Resolution = { readonly ok: true; readonly current?: string } | { readonly ok: false; readonly reason: string };

const utf8 = new TextEncoder();

function capsFault(message: string, named: readonly NamedItem[] = []): QaFault {
	return new QaFault('INTERNAL', `qa_submit_change input out of bounds: ${message}`, named);
}

function parentOf(path: RelPath): RelPath {
	const slash = path.lastIndexOf('/');
	return slash === -1 ? '.' : path.slice(0, slash);
}

function nameOf(path: RelPath): string {
	return path.slice(path.lastIndexOf('/') + 1);
}

export class ReviewableChangeService {
	readonly events: EventLog;
	private readonly fs: ProjectFs;
	private readonly store: Pick<SessionStore, 'put' | 'get' | 'update' | 'delete'>;
	private readonly context: ReviewableChangeContext;
	private readonly hash: ContentHasher;

	constructor(deps: ReviewableChangeDeps) {
		this.fs = deps.fs;
		this.store = deps.store;
		this.context = deps.context;
		this.hash = deps.hash;
		this.events = deps.events ?? NO_EVENTS;
	}

	/**
	 * `qa_submit_change`. Throws QaRefusal `PATH_NOT_ALLOWED`, `CASE_LINK_INVALID`, `REQUIREMENT_REF_IN_TEST`,
	 * `HOST_NOT_ALLOWED` or `CREDENTIAL_LITERAL` (nothing is held then), and QaFault for an input over the caps.
	 */
	async submit(input: SubmitChangeInput): Promise<SubmitChangeResult> {
		try {
			return await this.hold(input);
		} catch (error) {
			if (isAllowlistRefusal(error)) emitEvent(this.events, 'allowlist_refusal', allowlistRefusalPayload(error));
			throw error;
		}
	}

	private async hold(input: SubmitChangeInput): Promise<SubmitChangeResult> {
		this.checkCaps(input.files);
		const targets = await this.resolveTargets(input.files);
		await this.checkCaseLinks(input, targets);
		const testFiles = targets.filter((t) => t.kind !== 'case-file').map((t) => ({ path: t.path, content: t.content }));
		const { warnings } = assertHostsAllowed(testFiles, this.context.allowlist.entries);
		const findings: CredentialFinding[] = targets.flatMap((t) =>
			findCredentialLiteralsInContent(t.content, credentialSourceForPath(t.path), t.path),
		);
		if (findings.length > 0) throw credentialLiteralRefusal(findings);

		const files: PendingChangeFile[] = [];
		for (const t of targets) {
			const action: ChangeAction = t.current === undefined ? 'create' : 'modify';
			const diff = createTwoFilesPatch(
				action === 'create' ? '/dev/null' : `a/${t.path}`,
				`b/${t.path}`,
				t.current ?? '',
				t.content,
			);
			const base_sha256 = t.current === undefined ? null : await this.hash(t.current);
			files.push({ path: t.path, kind: t.kind, action, content: t.content, base_sha256, diff });
		}
		const held = {
			purpose: input.purpose,
			...(input.case_id === undefined ? {} : { case_id: input.case_id }),
			files,
			warnings,
		};
		const change_id = this.store.put<Omit<PendingChange, 'change_id'>>(CHANGE_SESSION_KIND, held);
		this.store.update<PendingChange>(CHANGE_SESSION_KIND, change_id, { change_id, ...held });
		emitEvent(this.events, 'change_proposed', {
			change_id,
			purpose: input.purpose,
			paths: files.map((f) => f.path),
		});
		return {
			change_id,
			...held,
			files: files.map((f) => ({ path: f.path, action: f.action, diff: f.diff })),
		};
	}

	/** The live pending change (RESULT_EXPIRED otherwise), for `qa_resolve_change` (TASK-092). */
	get(changeId: string): PendingChange {
		return getPendingChange(this.store, changeId);
	}

	private checkCaps(files: readonly SubmittedFile[]): void {
		if (files.length === 0) throw capsFault('no file submitted');
		if (files.length > MAX_CHANGE_FILES) throw capsFault(`${files.length} files (at most ${MAX_CHANGE_FILES})`);
		for (const file of files) {
			if (utf8.encode(file.content).byteLength > MAX_CHANGE_FILE_BYTES) {
				throw capsFault(`a file is over ${MAX_CHANGE_FILE_BYTES} bytes`, [{ kind: 'path', name: file.path }]);
			}
		}
	}

	/** D07 per path, then the real path of its ancestors; names every refused path (REQ-003 c7). */
	private async resolveTargets(files: readonly SubmittedFile[]): Promise<ResolvedTarget[]> {
		const refused: NamedItem[] = [];
		const targets: ResolvedTarget[] = [];
		const seen = new Set<string>();
		for (const file of files) {
			const verdict = classifyWritePath(this.context.writeAllowlist, file.path);
			if (!verdict.allowed) {
				refused.push({ kind: 'path', name: file.path, detail: verdict.reason });
				continue;
			}
			if (seen.has(verdict.relativePath)) {
				refused.push({ kind: 'path', name: file.path, detail: 'duplicate' });
				continue;
			}
			seen.add(verdict.relativePath);
			const resolution = await this.resolveOnDisk(verdict.relativePath);
			if (!resolution.ok) {
				refused.push({ kind: 'path', name: file.path, detail: resolution.reason });
				continue;
			}
			targets.push({
				given: file.path,
				path: verdict.relativePath,
				kind: verdict.kind,
				content: file.content,
				...(resolution.current === undefined ? {} : { current: resolution.current }),
			});
		}
		if (refused.length > 0) {
			const paths = refused.map((item) => `"${item.name}" (${item.detail})`).join(', ');
			throw new QaRefusal('PATH_NOT_ALLOWED', `write refused, not offered for acceptance: ${paths}`, refused);
		}
		return targets;
	}

	/**
	 * Walks the ancestors of `path` through P01, whose `stat` follows `realpath` and answers `null` outside the root.
	 * An ancestor or target that `list` shows but `stat` cannot resolve leads outside the root (or nowhere): refused.
	 * The first missing ancestor ends the walk: everything below it is created.
	 */
	private async resolveOnDisk(path: RelPath): Promise<Resolution> {
		const segments = path.split('/');
		for (let depth = 1; depth <= segments.length; depth++) {
			const prefix = segments.slice(0, depth).join('/');
			const isTarget = depth === segments.length;
			const st = await this.fs.stat(prefix);
			if (st === null) {
				const siblings = await this.fs.list(parentOf(prefix));
				if (siblings.includes(nameOf(prefix))) return { ok: false, reason: 'outside-root' };
				return { ok: true };
			}
			if (!isTarget && st.kind !== 'directory') return { ok: false, reason: 'parent-not-a-directory' };
			if (isTarget && st.kind !== 'file') return { ok: false, reason: 'not-a-file' };
		}
		return { ok: true, current: await this.fs.readText(path) };
	}

	/** D05 (REQ-003 c3) on each test file, with the format of its write route. */
	private async checkCaseLinks(input: SubmitChangeInput, targets: readonly ResolvedTarget[]): Promise<void> {
		const tests = targets.filter((t) => this.isLinkedTest(t));
		if (input.purpose === 'automate' && input.case_id === undefined) {
			throw new QaRefusal('CASE_LINK_INVALID', 'an automated test change needs the case_id it automates', [
				{ kind: 'field', name: 'case_id' },
			]);
		}
		const caseId = input.case_id;
		const ref = caseId === undefined ? undefined : await this.requirementRefOf(caseId);
		for (const t of tests) {
			const format: TestFormat = t.kind === 'bruno-file' ? 'bruno' : 'playwright';
			if (caseId !== undefined && ref !== undefined) checkSubmission(t.content, caseId, ref, format);
			const links = new Set(scanLinks(t.content, format).flatMap((s) => s.caseIds));
			if (t.current !== undefined) {
				const dropped = [...new Set(scanLinks(t.current, format).flatMap((s) => s.caseIds))].filter(
					(id) => !links.has(id),
				);
				if (dropped.length > 0) {
					throw new QaRefusal(
						'CASE_LINK_INVALID',
						`the change removes the case link(s) ${dropped.join(', ')} from ${t.given}`,
						dropped.map((id) => ({ kind: 'case', name: id, detail: t.path })),
					);
				}
			} else if (caseId === undefined && links.size === 0) {
				throw new QaRefusal('CASE_LINK_INVALID', `the new test ${t.given} carries no case link`, [
					{ kind: 'file', name: t.given },
				]);
			}
		}
	}

	/** Playwright tests and Bruno requests; Bruno environment files and case files carry no case link. */
	private isLinkedTest(target: ResolvedTarget): boolean {
		if (target.kind === 'playwright-test') return true;
		if (target.kind !== 'bruno-file') return false;
		const { projectRoot, brunoCollection } = this.context.writeAllowlist;
		const collection = brunoCollection === undefined ? undefined : resolveWithinRoot(projectRoot, brunoCollection);
		const envDir = collection === undefined || collection === '.' ? 'environments' : `${collection}/environments`;
		return parentOf(target.path) !== envDir;
	}

	/** The requirement reference of an approved case: the folder of `qa/cases/<ref>/<id>.yaml`. */
	private async requirementRefOf(caseId: string): Promise<RequirementRef> {
		const unknown = () =>
			new QaRefusal('CASE_LINK_INVALID', `no case file for ${caseId} under ${CASE_STORE_DIR}`, [
				{ kind: 'case', name: caseId },
			]);
		if (!isCaseId(caseId)) throw unknown();
		const { files } = await this.fs.walk(CASE_STORE_DIR, { suffixes: [`/${caseId}.yaml`], maxDepth: 1 });
		const prefix = `${CASE_STORE_DIR}/`;
		const match = files.find((f) => f.startsWith(prefix) && f.slice(prefix.length).split('/').length === 2);
		if (match === undefined) throw unknown();
		return parseRequirementRef(match.slice(prefix.length).split('/')[0]);
	}
}
