/**
 * AD01 node project fs (design §2 P01/AD01, §7; REQ-007 c2): read-only access to the target project over
 * `node:fs/promises`.
 *
 * - Every path is project-root-relative and POSIX. Absolute paths, `..` segments, backslashes and NUL are refused.
 * - Reads resolve `realpath` and must stay inside the root: a symlink that leads out of the root is refused
 *   (read throws, stat gives `null`, list gives `[]`, the walk skips it).
 * - The walk never enters a directory whose name starts with `.` (the kit state folder, `.git`, any hidden folder)
 *   or `node_modules`, and never follows a symlinked directory. A walk that starts in such a folder returns nothing.
 * - Reads are capped by size (`maxReadBytes`, default 10 MB; `readBytes` takes its own cap).
 *
 * Cost per read (design §9 synchronous budget): the real path of each DIRECTORY is resolved once per instance and
 * cached (an instance serves one tool call). A file is then opened inside its verified real directory with
 * `O_NOFOLLOW`, so a symlinked file is never followed blindly: it falls back to `realpath` and the containment check.
 * A regular file costs open, one `fstat` on the handle (type and size cap), one read and close; no per-file `realpath`
 * or `stat`.
 */
import { constants, type Dirent, type Stats } from 'node:fs';
import * as fsp from 'node:fs/promises';
import { join, sep } from 'node:path';
import { QaFault } from '../domain/errors.ts';
import type { FsStat, ProjectFs, RelPath, WalkOptions, WalkResult } from '../ports/index.ts';

/** Default read cap in bytes for `readText` and `readBytes` without an explicit cap. */
export const DEFAULT_MAX_READ_BYTES = 10 * 1024 * 1024;

/** Directory names the walk never enters, besides every name that starts with `.`. */
const SKIPPED_DIR_NAMES: ReadonlySet<string> = new Set(['node_modules']);

/** Reads the entries of an absolute directory path. Injectable so tests can observe which directories are opened. */
export type ReaddirFn = (absDir: string) => Promise<Dirent[]>;

export interface NodeProjectFsOptions {
	readonly maxReadBytes?: number;
	readonly readdir?: ReaddirFn;
	/** Overrides the fs primitives (tests count calls through it). */
	readonly fsOps?: Partial<ProjectFsOps>;
}

/** The open-file operations a read uses (a subset of `FileHandle`). */
export interface ProjectFileHandle {
	stat(): Promise<Stats>;
	read(
		buffer: Uint8Array,
		offset: number,
		length: number,
		position: number,
	): Promise<{ bytesRead: number; buffer: Uint8Array }>;
	close(): Promise<void>;
}

/** The `node:fs/promises` primitives behind reads and stats. Injectable so tests can count every call. */
export interface ProjectFsOps {
	realpath(abs: string): Promise<string>;
	stat(abs: string): Promise<Stats>;
	lstat(abs: string): Promise<Stats>;
	open(abs: string, flags: number): Promise<ProjectFileHandle>;
}

const defaultOps: ProjectFsOps = {
	realpath: (abs) => fsp.realpath(abs),
	stat: (abs) => fsp.stat(abs),
	lstat: (abs) => fsp.lstat(abs),
	open: (abs, flags) => fsp.open(abs, flags),
};

const defaultReaddir: ReaddirFn = (absDir) => fsp.readdir(absDir, { withFileTypes: true });

/** `O_NOFOLLOW` where the platform has it (not on Windows: there an `lstat` checks the last segment first). */
const O_NOFOLLOW: number | undefined = constants.O_NOFOLLOW;
/** `O_NONBLOCK` keeps a FIFO from blocking the open; it is then refused as not a file. No effect on regular files. */
const READ_FLAGS = constants.O_RDONLY | (constants.O_NONBLOCK ?? 0);

/** Outcome of resolving a directory: its real path inside the root, or why there is none. */
type DirResolution =
	| { readonly real: string }
	| { readonly missing: true }
	| { readonly outside: true }
	| { readonly unreadable: true };

/** True for a directory name the walk must never enter. */
export function isWalkExcludedName(name: string): boolean {
	return name.startsWith('.') || SKIPPED_DIR_NAMES.has(name);
}

function pathFault(path: string, detail: string): QaFault {
	return new QaFault('INTERNAL', `cannot read ${JSON.stringify(path)}: ${detail}`, [
		{ kind: 'path', name: path, detail },
	]);
}

function errorCode(error: unknown): string | undefined {
	return typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : undefined;
}

function isMissing(error: unknown): boolean {
	const code = errorCode(error);
	return code === 'ENOENT' || code === 'ENOTDIR';
}

/** The error `open` gives with `O_NOFOLLOW` when the last segment is a symlink (`EMLINK` on some BSDs). */
function isSymlinkRefusal(error: unknown): boolean {
	const code = errorCode(error);
	return code === 'ELOOP' || code === 'EMLINK';
}

function kindOf(st: Stats): FsStat['kind'] {
	return st.isFile() ? 'file' : st.isDirectory() ? 'directory' : 'other';
}

/** Splits a project-relative POSIX path into segments (`[]` for the root). Throws for anything unsafe. */
function segmentsOf(path: RelPath): string[] {
	if (
		typeof path !== 'string' ||
		path.startsWith('/') ||
		path.includes('\\') ||
		path.includes('\0') ||
		/^[A-Za-z]:/.test(path)
	) {
		throw pathFault(String(path), 'not a valid project-relative path');
	}
	const segments = path.split('/').filter((segment) => segment !== '' && segment !== '.');
	if (segments.includes('..')) throw pathFault(path, 'not a valid project-relative path');
	return segments;
}

export class NodeProjectFs implements ProjectFs {
	readonly root: string;
	readonly #maxReadBytes: number;
	readonly #readdir: ReaddirFn;
	readonly #ops: ProjectFsOps;
	/**
	 * Verified real directories by project-relative key. Only successes are cached, so a folder created later in the
	 * same call is still found. An instance serves one tool call, so the cache never outlives it.
	 */
	readonly #realDirs = new Map<string, Promise<DirResolution>>();

	private constructor(realRoot: string, options: NodeProjectFsOptions) {
		this.root = realRoot;
		this.#maxReadBytes = options.maxReadBytes ?? DEFAULT_MAX_READ_BYTES;
		this.#readdir = options.readdir ?? defaultReaddir;
		this.#ops = { ...defaultOps, ...options.fsOps };
	}

	/** Opens a project root: resolves its real path and checks it is a directory (`PROJECT_ROOT_INVALID` otherwise). */
	static async open(root: string, options: NodeProjectFsOptions = {}): Promise<NodeProjectFs> {
		const ops = { ...defaultOps, ...options.fsOps };
		let real: string;
		try {
			real = await ops.realpath(root);
		} catch (error) {
			throw new QaFault('PROJECT_ROOT_INVALID', 'the project root does not exist', [{ kind: 'path', name: root }], {
				cause: error,
			});
		}
		const st = await ops.stat(real);
		if (!st.isDirectory()) {
			throw new QaFault('PROJECT_ROOT_INVALID', 'the project root is not a directory', [{ kind: 'path', name: root }]);
		}
		return new NodeProjectFs(real, options);
	}

	#isInside(abs: string): boolean {
		return abs === this.root || abs.startsWith(this.root.endsWith(sep) ? this.root : `${this.root}${sep}`);
	}

	/** Real path of the directory `segments` (cached on success), or why it has none. */
	#realDir(segments: readonly string[]): Promise<DirResolution> {
		if (segments.length === 0) return Promise.resolve({ real: this.root });
		const key = segments.join('/');
		const cached = this.#realDirs.get(key);
		if (cached !== undefined) return cached;
		const pending = this.#ops.realpath(join(this.root, ...segments)).then(
			(real): DirResolution => (this.#isInside(real) ? { real } : { outside: true }),
			(error: unknown): DirResolution => (isMissing(error) ? { missing: true } : { unreadable: true }),
		);
		this.#realDirs.set(key, pending);
		void pending.then((resolution) => {
			if (!('real' in resolution)) this.#realDirs.delete(key);
		});
		return pending;
	}

	/** Real absolute path of `path`, or `undefined` when it does not exist or resolves outside the root. */
	async #resolve(path: RelPath): Promise<string | undefined> {
		const resolution = await this.#realDir(segmentsOf(path));
		if ('real' in resolution) return resolution.real;
		if ('unreadable' in resolution) throw pathFault(path, 'unreadable');
		return undefined;
	}

	/** Real absolute path of a symlink's target inside the root; throws the read fault otherwise. */
	async #followInside(path: RelPath, abs: string): Promise<string> {
		let real: string;
		try {
			real = await this.#ops.realpath(abs);
		} catch (error) {
			throw pathFault(path, isMissing(error) ? 'not found' : 'unreadable');
		}
		if (!this.#isInside(real)) throw pathFault(path, 'outside the project root');
		return real;
	}

	/** Opens `path` for reading: inside its verified real directory, never following a symlink out of the root. */
	async #openInside(path: RelPath): Promise<ProjectFileHandle> {
		const segments = segmentsOf(path);
		const name = segments.at(-1);
		if (name === undefined) return this.#openReal(path, this.root);
		const dir = await this.#realDir(segments.slice(0, -1));
		if ('missing' in dir) throw pathFault(path, 'not found');
		if ('outside' in dir) throw pathFault(path, 'outside the project root');
		if ('unreadable' in dir) throw pathFault(path, 'unreadable');
		const abs = join(dir.real, name);
		if (O_NOFOLLOW === undefined) {
			// No O_NOFOLLOW: check the last segment first.
			const link = await this.#ops.lstat(abs).catch((error: unknown) => {
				throw pathFault(path, isMissing(error) ? 'not found' : 'unreadable');
			});
			return this.#openReal(path, link.isSymbolicLink() ? await this.#followInside(path, abs) : abs);
		}
		try {
			return await this.#ops.open(abs, READ_FLAGS | O_NOFOLLOW);
		} catch (error) {
			if (!isSymlinkRefusal(error)) throw pathFault(path, isMissing(error) ? 'not found' : 'unreadable');
		}
		// The last segment is a symlink: it counts only when its real target stays inside the root.
		return this.#openReal(path, await this.#followInside(path, abs));
	}

	#openReal(path: RelPath, real: string): Promise<ProjectFileHandle> {
		return this.#ops.open(real, READ_FLAGS).catch((error: unknown) => {
			throw pathFault(path, isMissing(error) ? 'not found' : 'unreadable');
		});
	}

	async #readCapped(path: RelPath, maxBytes: number): Promise<Uint8Array> {
		const handle = await this.#openInside(path);
		try {
			const st = await handle.stat();
			if (!st.isFile()) throw pathFault(path, 'not a file');
			if (st.size > maxBytes) throw pathFault(path, `too large (over ${maxBytes} bytes)`);
			return await readAll(handle, path, st.size, maxBytes);
		} finally {
			await handle.close();
		}
	}

	async readText(path: RelPath): Promise<string> {
		const bytes = await this.#readCapped(path, this.#maxReadBytes);
		return new TextDecoder('utf-8').decode(bytes);
	}

	readBytes(path: RelPath, maxBytes?: number): Promise<Uint8Array> {
		return this.#readCapped(path, maxBytes ?? this.#maxReadBytes);
	}

	async stat(path: RelPath): Promise<FsStat | null> {
		const segments = segmentsOf(path);
		const name = segments.at(-1);
		try {
			if (name === undefined) {
				const st = await this.#ops.stat(this.root);
				return { kind: kindOf(st), size: st.size, mtimeMs: st.mtimeMs };
			}
			const dir = await this.#realDir(segments.slice(0, -1));
			if ('unreadable' in dir) throw pathFault(path, 'unreadable');
			if (!('real' in dir)) return null;
			const abs = join(dir.real, name);
			let st = await this.#ops.lstat(abs);
			if (st.isSymbolicLink()) {
				// A symlink counts only when its real target stays inside the root.
				const real = await this.#ops.realpath(abs);
				if (!this.#isInside(real)) return null;
				st = await this.#ops.stat(real);
			}
			return { kind: kindOf(st), size: st.size, mtimeMs: st.mtimeMs };
		} catch (error) {
			if (error instanceof QaFault) throw error;
			if (isMissing(error)) return null;
			throw pathFault(path, 'unreadable');
		}
	}

	async list(dir: RelPath): Promise<readonly string[]> {
		const real = await this.#resolve(dir);
		if (real === undefined) return [];
		try {
			const entries = await this.#readdir(real);
			return entries.map((entry) => entry.name).sort();
		} catch (error) {
			if (isMissing(error)) return [];
			throw pathFault(dir, 'unreadable');
		}
	}

	async walk(dir: RelPath, options: WalkOptions = {}): Promise<WalkResult> {
		const startSegments = segmentsOf(dir);
		const empty: WalkResult = { files: [], truncated: false };
		if (startSegments.some(isWalkExcludedName)) return empty;
		const startReal = await this.#resolve(dir);
		if (startReal === undefined) return empty;
		// The start must itself be a real directory inside the root, not reached through a symlink.
		if (startReal !== join(this.root, ...startSegments)) return empty;

		const { suffixes, maxDepth, maxFiles } = options;
		const files: string[] = [];
		let truncated = false;

		const visit = async (absDir: string, relDir: string, depth: number): Promise<void> => {
			let entries: Dirent[];
			try {
				entries = await this.#readdir(absDir);
			} catch (error) {
				if (isMissing(error)) return;
				throw pathFault(relDir === '' ? '.' : relDir, 'unreadable');
			}
			entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
			for (const entry of entries) {
				if (truncated) return;
				const rel = relDir === '' ? entry.name : `${relDir}/${entry.name}`;
				const abs = join(absDir, entry.name);
				if (entry.isDirectory()) {
					if (isWalkExcludedName(entry.name)) continue;
					if (maxDepth !== undefined && depth >= maxDepth) continue;
					await visit(abs, rel, depth + 1);
					continue;
				}
				let isFile = entry.isFile();
				if (entry.isSymbolicLink()) {
					// A symlinked file counts only when it resolves to a file inside the root; symlinked dirs are skipped.
					try {
						const target = await this.#ops.realpath(abs);
						isFile = this.#isInside(target) && (await this.#ops.stat(target)).isFile();
					} catch {
						isFile = false;
					}
				}
				if (!isFile) continue;
				if (suffixes !== undefined && !suffixes.some((suffix) => rel.endsWith(suffix))) continue;
				if (maxFiles !== undefined && files.length >= maxFiles) {
					truncated = true;
					return;
				}
				files.push(rel);
			}
		};

		await visit(startReal, startSegments.join('/'), 0);
		files.sort();
		return { files, truncated };
	}
}

/**
 * Reads a regular file of `size` bytes (as `fstat` gave it) in one read when it did not grow; a file that grew is read
 * on until its end, and refused once it passes `maxBytes`.
 */
async function readAll(handle: ProjectFileHandle, path: RelPath, size: number, maxBytes: number): Promise<Uint8Array> {
	let buffer = new Uint8Array(Math.min(size, maxBytes) + 1);
	let length = 0;
	for (;;) {
		const { bytesRead } = await handle.read(buffer, length, buffer.byteLength - length, length);
		length += bytesRead;
		if (length > maxBytes) throw pathFault(path, `too large (over ${maxBytes} bytes)`);
		if (bytesRead === 0 || length < buffer.byteLength) return buffer.subarray(0, length);
		const grown = new Uint8Array(Math.min(buffer.byteLength * 2, maxBytes + 1));
		grown.set(buffer);
		buffer = grown;
	}
}
