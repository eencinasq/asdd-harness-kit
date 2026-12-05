/**
 * AD05 harness requirements adapter, implementing P05 `RequirementsSource` (design §2, §7 "Harness boundary";
 * REQ-009 c1, c2, c3; REQ-007 c2). This is the only source file that names the `.harness` folder.
 *
 * Read rules:
 * - First `stat(<root>/.harness/specs)`. Unless it is a directory, nothing else is touched and the answer is
 *   `available: false` (REQ-009 c3).
 * - Then list `.harness/specs/` and open only `.harness/specs/<slice-id>/requirements.md` (REQ-009 c2). Folders whose
 *   name is not a slice id (`^[a-z0-9-]+$`) are skipped unread. A requirements file that is not a regular file, resolves
 *   outside the project root, is too large or cannot be read is named in `unreadable`; the rest is listed.
 * - Each `REQ-NNN` heading becomes the slice-qualified reference `<slice-id>.REQ-NNN` (REQ-009 c1, D01), with its title
 *   and its `cN` criteria, extracted by the D02 rule (design §4.3) from the requirement's section.
 *
 * Read only: no write, no process.
 */
import * as nodeFs from 'node:fs/promises';
import { join, sep } from 'node:path';
import { extractCriteria } from '../domain/criteria.ts';
import { QaRefusal } from '../domain/errors.ts';
import { formatHarnessRef, SLICE_ID_PATTERN } from '../domain/requirement-ref.ts';
import type {
	RequirementCriterion,
	RequirementEntry,
	RequirementsListing,
	RequirementsSource,
	UnreadableFile,
} from '../ports/index.ts';

/** The harness specs folder, relative to the project root. */
export const HARNESS_SPECS_DIR = '.harness/specs';
/** The only file read inside a slice folder. */
export const REQUIREMENTS_FILE = 'requirements.md';
/** Size cap of one requirements file (design §7: file 1 MB). */
export const REQUIREMENTS_MAX_BYTES = 1_048_576;

/** The stat fields this adapter uses. */
export interface HarnessStat {
	isDirectory(): boolean;
	isFile(): boolean;
	readonly size: number;
}

/** The subset of `node:fs/promises` this adapter calls; injectable so tests can spy every access. */
export interface HarnessFs {
	stat(path: string): Promise<HarnessStat>;
	lstat(path: string): Promise<HarnessStat>;
	readdir(path: string): Promise<string[]>;
	readFile(path: string): Promise<Uint8Array>;
	realpath(path: string): Promise<string>;
}

const defaultFs: HarnessFs = {
	stat: (path) => nodeFs.stat(path),
	lstat: (path) => nodeFs.lstat(path),
	readdir: (path) => nodeFs.readdir(path),
	readFile: (path) => nodeFs.readFile(path),
	realpath: (path) => nodeFs.realpath(path),
};

export interface HarnessRequirementsOptions {
	/** Absolute project root (ADR-007). */
	readonly root: string;
	readonly fs?: HarnessFs;
	/** Size cap per requirements file in bytes; defaults to `REQUIREMENTS_MAX_BYTES`. */
	readonly maxBytes?: number;
}

const REQ_HEADING = /^ {0,3}(#{1,6})[ ]+(REQ-[0-9]{3,})(?![0-9A-Za-z])[ ]*(?:[:—–-][ ]*)?(.*)$/;
const ANY_HEADING = /^ {0,3}(#{1,6})(?:[ ]|$)/;
const FENCE = /^ *(```|~~~)/;
const CRITERION_KEY = /^c[0-9]+$/;

const NOT_REGULAR = 'not a regular file inside the project';

function isMissing(error: unknown): boolean {
	const code = (error as { code?: unknown } | null)?.code;
	return code === 'ENOENT' || code === 'ENOTDIR';
}

/**
 * Parses one `requirements.md` text into entries for `sliceId`, in file order. A heading `REQ-NNN: title` (or
 * `REQ-NNN — title`) at any level opens a section that ends at the next heading of the same or a higher level. Only
 * criteria keyed `cN` are kept. A repeated REQ id keeps its first section.
 */
export function parseRequirementsMarkdown(sliceId: string, markdown: string): readonly RequirementEntry[] {
	const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
	const sections: { reqId: string; title: string; level: number; body: string[] }[] = [];
	let current: (typeof sections)[number] | undefined;
	let fence: string | undefined;
	for (const line of lines) {
		const fenceMatch = FENCE.exec(line);
		if (fence !== undefined) {
			if (fenceMatch?.[1] === fence) fence = undefined;
			current?.body.push(line);
			continue;
		}
		if (fenceMatch) {
			fence = fenceMatch[1];
			current?.body.push(line);
			continue;
		}
		const heading = ANY_HEADING.exec(line);
		if (heading) {
			const level = heading[1]?.length ?? 1;
			if (current && level <= current.level) current = undefined;
			const req = REQ_HEADING.exec(line);
			if (req) {
				const title = (req[3] ?? '').replace(/[ ]+#+[ ]*$/, '').trim();
				current = { reqId: req[2] ?? '', title, level, body: [] };
				sections.push(current);
				continue;
			}
		}
		current?.body.push(line);
	}

	const seen = new Set<string>();
	const entries: RequirementEntry[] = [];
	for (const section of sections) {
		if (seen.has(section.reqId)) continue;
		seen.add(section.reqId);
		const ref = formatHarnessRef(sliceId, section.reqId);
		const criteria: RequirementCriterion[] = extractCriteria(section.body.join('\n'))
			.filter((criterion) => CRITERION_KEY.test(criterion.key))
			.map((criterion) => Object.freeze({ key: criterion.key, text: criterion.text }));
		entries.push(
			Object.freeze({
				sliceId,
				reqId: section.reqId,
				ref,
				title: section.title,
				criteria: Object.freeze(criteria),
			}),
		);
	}
	return Object.freeze(entries);
}

/** P05 over a project's `.harness/specs` folder. */
export class HarnessRequirementsSource implements RequirementsSource {
	private readonly maxBytes: number;

	constructor(
		private readonly root: string,
		private readonly fs: HarnessFs = defaultFs,
		maxBytes: number = REQUIREMENTS_MAX_BYTES,
	) {
		this.maxBytes = maxBytes;
	}

	async list(sliceId?: string): Promise<RequirementsListing> {
		if (sliceId !== undefined && !SLICE_ID_PATTERN.test(sliceId)) {
			throw new QaRefusal('REQUIREMENT_REF_UNSAFE', `slice id ${JSON.stringify(sliceId)} is not ^[a-z0-9-]+$`, [
				{ kind: 'value', name: sliceId },
			]);
		}
		const specsDir = join(this.root, ...HARNESS_SPECS_DIR.split('/'));
		if (!(await this.isDirectory(specsDir))) return { available: false };

		const rootReal = await this.fs.realpath(this.root);
		const specsReal = await this.fs.realpath(specsDir);
		if (!isInside(rootReal, specsReal)) return { available: false };

		const names =
			sliceId === undefined
				? (await this.fs.readdir(specsDir)).filter((name) => SLICE_ID_PATTERN.test(name)).sort()
				: [sliceId];

		const entries: RequirementEntry[] = [];
		const unreadable: UnreadableFile[] = [];
		for (const name of names) {
			const relPath = `${HARNESS_SPECS_DIR}/${name}/${REQUIREMENTS_FILE}`;
			const text = await this.readRequirements(rootReal, join(specsDir, name, REQUIREMENTS_FILE), relPath, unreadable);
			if (text !== undefined) entries.push(...parseRequirementsMarkdown(name, text));
		}
		return { available: true, entries: Object.freeze(entries), unreadable: Object.freeze(unreadable) };
	}

	private async isDirectory(path: string): Promise<boolean> {
		try {
			return (await this.fs.stat(path)).isDirectory();
		} catch (error) {
			if (isMissing(error)) return false;
			throw error;
		}
	}

	/** Reads one requirements file, or records why not; `undefined` also when the slice has no such file. */
	private async readRequirements(
		rootReal: string,
		path: string,
		relPath: string,
		unreadable: UnreadableFile[],
	): Promise<string | undefined> {
		const fail = (reason: string): undefined => {
			unreadable.push(Object.freeze({ path: relPath, reason }));
			return undefined;
		};
		let info: HarnessStat;
		try {
			info = await this.fs.lstat(path);
		} catch (error) {
			if (isMissing(error)) return undefined;
			return fail('not readable');
		}
		if (!info.isFile()) return fail(NOT_REGULAR);
		try {
			if (!isInside(rootReal, await this.fs.realpath(path))) return fail(NOT_REGULAR);
		} catch {
			return fail('not readable');
		}
		if (info.size > this.maxBytes) return fail('too large');
		try {
			const bytes = await this.fs.readFile(path);
			if (bytes.byteLength > this.maxBytes) return fail('too large');
			return new TextDecoder('utf-8').decode(bytes);
		} catch {
			return fail('not readable');
		}
	}
}

function isInside(rootReal: string, path: string): boolean {
	return path === rootReal || path.startsWith(rootReal.endsWith(sep) ? rootReal : rootReal + sep);
}

/** Factory used by the composition root. */
export function createHarnessRequirementsSource(options: HarnessRequirementsOptions): RequirementsSource {
	return new HarnessRequirementsSource(options.root, options.fs, options.maxBytes);
}
