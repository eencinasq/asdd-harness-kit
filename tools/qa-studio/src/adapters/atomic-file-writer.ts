/**
 * AD01 atomic file writer, the P02 `FileWriter` adapter (design §2, §7; REQ-002 c4, REQ-003 c5, c7, REQ-008 c2).
 *
 * Every target is judged twice by D07 (`classifyWritePath`):
 * 1. lexically, on the path as given;
 * 2. on its real location: the `realpath` of the deepest existing ancestor of the target's parent, plus the segments
 *    still to be created. A parent that leaves the root, or the allowlist, through a symlink is refused
 *    (`PATH_NOT_ALLOWED`). The parent is checked again after missing directories are created.
 * With an `allowlist`, file targets must match it; without one (init), only containment and the generic rules apply
 * (inside the root, no reserved directory, no segment starting with `.`). `ensureDir` always uses the generic rules.
 *
 * Writes follow the temp-file-plus-rename pattern (tools/spec-drift/src/common/fs/atomic-write.ts:9-21, re-implemented):
 * - `createExclusive` opens the target with the `wx` flag and reports `exists` on `EEXIST`;
 * - `writeAll` validates every target first, writes all temp files, then renames each; on any failure it restores the
 *   previous content of the files already replaced, removes the ones it created, and removes the directories it made.
 */
import { randomBytes } from 'node:crypto';
import * as nodeFs from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { QaFault, QaRefusal } from '../domain/errors.ts';
import {
	classifyWritePath,
	resolveWithinRoot,
	type WriteAllowlist,
	type WritePathRefusalReason,
} from '../domain/write-allowlist.ts';
import type { CreateExclusiveResult, FileToWrite, FileWriter, RelPath, WriteAllResult } from '../ports/index.ts';

/** The file-system operations the writer uses; injectable so tests can force a failure in the middle of a write. */
export interface FileWriterFsOps {
	realpath(path: string): Promise<string>;
	lstat(path: string): Promise<{ isSymbolicLink(): boolean; isDirectory(): boolean }>;
	mkdir(path: string, options: { recursive: true }): Promise<string | undefined>;
	open(path: string, flags: string): Promise<nodeFs.FileHandle>;
	readFile(path: string): Promise<Buffer>;
	writeFile(path: string, data: string | Uint8Array, options: { flag: string }): Promise<void>;
	rename(from: string, to: string): Promise<void>;
	rm(path: string, options: { force: true }): Promise<void>;
	rmdir(path: string): Promise<void>;
}

const defaultOps: FileWriterFsOps = {
	realpath: (path) => nodeFs.realpath(path),
	lstat: (path) => nodeFs.lstat(path),
	mkdir: (path, options) => nodeFs.mkdir(path, options),
	open: (path, flags) => nodeFs.open(path, flags),
	readFile: (path) => nodeFs.readFile(path),
	writeFile: (path, data, options) => nodeFs.writeFile(path, data, options),
	rename: (from, to) => nodeFs.rename(from, to),
	rm: (path, options) => nodeFs.rm(path, options),
	rmdir: (path) => nodeFs.rmdir(path),
};

export interface AtomicFileWriterOptions {
	/** Absolute project root; resolved with `realpath` once, on first use. */
	readonly projectRoot: string;
	/** D07 policy for file targets. Absent (init route): containment and the generic rules only. */
	readonly allowlist?: Omit<WriteAllowlist, 'projectRoot'>;
	/** Test seam: replaces individual file-system operations. */
	readonly fs?: Partial<FileWriterFsOps>;
}

type Verdict =
	| { readonly ok: true; readonly relativePath: string }
	| { readonly ok: false; readonly reason: WritePathRefusalReason };

interface ResolvedTarget {
	/** The path as the caller gave it (named in refusals and returned in results). */
	readonly given: RelPath;
	/** Absolute target path under the real root. */
	readonly absolute: string;
}

interface StagedFile {
	readonly target: ResolvedTarget;
	readonly content: string;
	readonly temp: string;
	/** Previous bytes of the target, or undefined when it did not exist. */
	readonly previous: Uint8Array | undefined;
}

function errorCode(error: unknown): string | undefined {
	const code = (error as { code?: unknown } | null)?.code;
	return typeof code === 'string' ? code : undefined;
}

function refuse(given: string, detail: string): QaRefusal {
	return new QaRefusal('PATH_NOT_ALLOWED', `write refused: "${given}" ${detail}`, [
		{ kind: 'path', name: given, detail },
	]);
}

function tempNameFor(absolute: string): string {
	return join(dirname(absolute), `.${basename(absolute)}.${randomBytes(6).toString('hex')}.tmp`);
}

/** Directories from `dir` up to and including `firstCreated` (what `mkdir -p` created), deepest first. */
function createdChain(dir: string, firstCreated: string | undefined): string[] {
	if (firstCreated === undefined) return [];
	const chain: string[] = [];
	let current = dir;
	while (current.length >= firstCreated.length) {
		chain.push(current);
		if (current === firstCreated) break;
		const up = dirname(current);
		if (up === current) break;
		current = up;
	}
	return chain;
}

export class AtomicFileWriter implements FileWriter {
	readonly #projectRoot: string;
	readonly #allowlist: AtomicFileWriterOptions['allowlist'];
	readonly #ops: FileWriterFsOps;
	#realRoot: Promise<string> | undefined;

	constructor(options: AtomicFileWriterOptions) {
		this.#projectRoot = options.projectRoot;
		this.#allowlist = options.allowlist;
		this.#ops = { ...defaultOps, ...options.fs };
	}

	async createExclusive(file: FileToWrite): Promise<CreateExclusiveResult> {
		const target = await this.#resolve(file.path, 'file');
		const created = await this.#makeParent(target);
		let handle: nodeFs.FileHandle;
		try {
			handle = await this.#ops.open(target.absolute, 'wx');
		} catch (error) {
			await this.#removeDirs(created);
			if (errorCode(error) === 'EEXIST') return { status: 'exists', path: file.path };
			throw this.#fault(file.path, error);
		}
		try {
			await handle.writeFile(file.content, 'utf8');
			await handle.close();
		} catch (error) {
			await handle.close().catch(() => undefined);
			await this.#ops.rm(target.absolute, { force: true }).catch(() => undefined);
			await this.#removeDirs(created);
			throw this.#fault(file.path, error);
		}
		return { status: 'created', path: file.path };
	}

	async writeAll(files: readonly FileToWrite[]): Promise<WriteAllResult> {
		const targets: ResolvedTarget[] = [];
		const seen = new Set<string>();
		for (const file of files) {
			const target = await this.#resolve(file.path, 'file');
			if (seen.has(target.absolute)) throw refuse(file.path, 'names a target already in this write');
			seen.add(target.absolute);
			targets.push(target);
		}

		const createdDirs: string[] = [];
		const staged: StagedFile[] = [];
		const replaced: StagedFile[] = [];
		let current: RelPath | undefined;
		try {
			for (const [index, target] of targets.entries()) {
				current = target.given;
				createdDirs.push(...(await this.#makeParent(target)));
				const previous = await this.#readPrevious(target);
				const temp = tempNameFor(target.absolute);
				const content = files[index]?.content ?? '';
				await this.#ops.writeFile(temp, content, { flag: 'wx' });
				staged.push({ target, content, temp, previous });
			}
			for (const file of staged) {
				current = file.target.given;
				await this.#ops.rename(file.temp, file.target.absolute);
				replaced.push(file);
			}
		} catch (error) {
			await this.#rollback(staged, replaced, createdDirs);
			if (error instanceof QaRefusal || error instanceof QaFault) throw error;
			throw this.#fault(current ?? '', error, 'no file was changed');
		}
		return { written: targets.map((target) => target.given) };
	}

	async ensureDir(dir: RelPath): Promise<void> {
		const target = await this.#resolve(dir, 'dir');
		try {
			await this.#ops.mkdir(target.absolute, { recursive: true });
		} catch (error) {
			throw this.#fault(dir, error);
		}
		await this.#verifyReal(target, target.absolute, 'dir');
	}

	// -------------------------------------------------------------------------------------------------------------

	#realRootOnce(): Promise<string> {
		this.#realRoot ??= (async () => {
			if (!this.#projectRoot.startsWith('/')) {
				throw new QaFault('PROJECT_ROOT_INVALID', 'the project root must be an absolute path', [
					{ kind: 'path', name: this.#projectRoot },
				]);
			}
			try {
				return await this.#ops.realpath(this.#projectRoot);
			} catch (error) {
				throw new QaFault('PROJECT_ROOT_INVALID', 'the project root cannot be resolved', [
					{ kind: 'path', name: this.#projectRoot, detail: errorCode(error) ?? 'unresolved' },
				]);
			}
		})();
		return this.#realRoot;
	}

	/** D07 verdict; without an allowlist (or for a directory) `not-in-allowlist` is accepted: containment only. */
	#classify(realRoot: string, candidate: string, kind: 'file' | 'dir'): Verdict {
		if (kind === 'file' && this.#allowlist !== undefined) {
			const verdict = classifyWritePath({ ...this.#allowlist, projectRoot: realRoot }, candidate);
			return verdict.allowed ? { ok: true, relativePath: verdict.relativePath } : { ok: false, reason: verdict.reason };
		}
		const verdict = classifyWritePath({ projectRoot: realRoot }, candidate);
		if (verdict.allowed) return { ok: true, relativePath: verdict.relativePath };
		if (verdict.reason !== 'not-in-allowlist') return { ok: false, reason: verdict.reason };
		const relativePath = resolveWithinRoot(realRoot, candidate);
		return relativePath === undefined ? { ok: false, reason: 'outside-root' } : { ok: true, relativePath };
	}

	/** Lexical check, then the real-location check of the target's parent (or of the directory itself). */
	async #resolve(given: RelPath, kind: 'file' | 'dir'): Promise<ResolvedTarget> {
		const realRoot = await this.#realRootOnce();
		const lexical = this.#classify(realRoot, given, kind);
		if (!lexical.ok) throw refuse(given, `is not allowed (${lexical.reason})`);
		const absolute = join(realRoot, lexical.relativePath);
		const target: ResolvedTarget = { given, absolute };
		await this.#verifyReal(target, kind === 'file' ? dirname(absolute) : absolute, kind);
		if (kind === 'file') await this.#refuseSymlinkTarget(target);
		return target;
	}

	/** Resolves the deepest existing ancestor of `start` with `realpath` and judges the resulting real target path. */
	async #verifyReal(target: ResolvedTarget, start: string, kind: 'file' | 'dir'): Promise<void> {
		const realRoot = await this.#realRootOnce();
		const pending: string[] = [];
		let existing = start;
		let realExisting: string | undefined;
		while (realExisting === undefined) {
			try {
				realExisting = await this.#ops.realpath(existing);
			} catch (error) {
				if (errorCode(error) !== 'ENOENT') throw this.#fault(target.given, error);
				const up = dirname(existing);
				if (up === existing) throw refuse(target.given, 'is not allowed (outside-root)');
				pending.unshift(basename(existing));
				existing = up;
			}
		}
		const tail = kind === 'file' ? [...pending, basename(target.absolute)] : pending;
		const realTarget = join(realExisting, ...tail);
		const verdict = this.#classify(realRoot, realTarget, kind);
		if (!verdict.ok) {
			throw refuse(target.given, `resolves through a symlink to a location that is not allowed (${verdict.reason})`);
		}
	}

	async #refuseSymlinkTarget(target: ResolvedTarget): Promise<void> {
		try {
			const stat = await this.#ops.lstat(target.absolute);
			if (stat.isSymbolicLink()) throw refuse(target.given, 'is a symbolic link');
			if (stat.isDirectory()) throw refuse(target.given, 'is a directory');
		} catch (error) {
			if (error instanceof QaRefusal) throw error;
			if (errorCode(error) !== 'ENOENT') throw this.#fault(target.given, error);
		}
	}

	/** Creates the target's missing parents, then re-checks the real parent (a symlink may have appeared). */
	async #makeParent(target: ResolvedTarget): Promise<string[]> {
		const parent = dirname(target.absolute);
		let created: string[];
		try {
			created = createdChain(parent, await this.#ops.mkdir(parent, { recursive: true }));
		} catch (error) {
			throw this.#fault(target.given, error);
		}
		try {
			await this.#verifyReal(target, parent, 'file');
		} catch (error) {
			await this.#removeDirs(created);
			throw error;
		}
		return created;
	}

	async #readPrevious(target: ResolvedTarget): Promise<Uint8Array | undefined> {
		try {
			return await this.#ops.readFile(target.absolute);
		} catch (error) {
			if (errorCode(error) === 'ENOENT') return undefined;
			throw error;
		}
	}

	async #rollback(
		staged: readonly StagedFile[],
		replaced: readonly StagedFile[],
		createdDirs: string[],
	): Promise<void> {
		for (const file of staged) {
			if (!replaced.includes(file)) await this.#ops.rm(file.temp, { force: true }).catch(() => undefined);
		}
		for (const file of [...replaced].reverse()) {
			if (file.previous === undefined) {
				await this.#ops.rm(file.target.absolute, { force: true }).catch(() => undefined);
			} else {
				await this.#restore(file.target.absolute, file.previous);
			}
		}
		await this.#removeDirs(createdDirs);
	}

	/** Puts the previous bytes back: temp plus rename first, a direct overwrite if that fails. */
	async #restore(absolute: string, previous: Uint8Array): Promise<void> {
		const temp = tempNameFor(absolute);
		try {
			await this.#ops.writeFile(temp, previous, { flag: 'wx' });
			await this.#ops.rename(temp, absolute);
		} catch {
			await this.#ops.rm(temp, { force: true }).catch(() => undefined);
			await this.#ops.writeFile(absolute, previous, { flag: 'w' }).catch(() => undefined);
		}
	}

	/** Removes directories this writer created, deepest first; a non-empty one is left in place. */
	async #removeDirs(dirs: readonly string[]): Promise<void> {
		const ordered = [...new Set(dirs)].sort((a, b) => b.length - a.length);
		for (const dir of ordered) await this.#ops.rmdir(dir).catch(() => undefined);
	}

	#fault(given: string, error: unknown, suffix?: string): QaFault {
		const code = errorCode(error) ?? 'unknown error';
		const tail = suffix === undefined ? '' : `; ${suffix}`;
		return new QaFault('INTERNAL', `write failed for "${given}" (${code})${tail}`, [{ kind: 'path', name: given }], {
			cause: error,
		});
	}
}
