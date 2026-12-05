/**
 * D07 write allowlist policy (design §7; REQ-003 c7, REQ-007 c2). Pure domain module: no I/O, no `node:` imports.
 *
 * The caller resolves the candidate with `realpath` of its existing parent first (AD01); this module only judges the
 * resulting POSIX path. A write target must be inside the project root and inside one of:
 * - the case store, `qa/cases/**\/*.yaml`;
 * - the effective Playwright test location, with a test suffix (defaults plus the detected one);
 * - the effective Bruno collection, with `*.bru` (requests and `environments/*.bru`).
 * It is never under `.git/` or `node_modules/`, and no segment may start with `.` (design §7). The dot-segment rule
 * refuses every dot-folder, including the one only AD05 reads (REQ-007 c2), so this module never names that folder.
 */

import { QaFault, QaRefusal } from './errors.ts';

/** The case store folder, relative to the project root. */
export const CASE_STORE_DIR = 'qa/cases';

/** Playwright test suffixes always accepted in the test location (design §7). */
export const DEFAULT_PLAYWRIGHT_TEST_SUFFIXES: readonly string[] = Object.freeze([
	'.spec.ts',
	'.spec.js',
	'.test.ts',
	'.test.js',
]);

/** Directory names (compared lower-case) that no write may pass through; checked before the dot-segment rule. */
const RESERVED_SEGMENTS: ReadonlySet<string> = new Set(['.git', 'node_modules']);

export interface WriteAllowlist {
	/** Absolute, already realpath-resolved POSIX project root. */
	readonly projectRoot: string;
	/** Effective Playwright test location, relative to the root or absolute. Absent: no Playwright route. */
	readonly playwrightTestLocation?: string;
	/** Extra suffixes (e.g. the detected one); the defaults always apply. */
	readonly playwrightTestSuffixes?: readonly string[];
	/** Effective Bruno collection, relative to the root or absolute. Absent: no Bruno route. */
	readonly brunoCollection?: string;
}

export type WriteTargetKind = 'case-file' | 'playwright-test' | 'bruno-file';

export interface AllowedWriteTarget {
	readonly kind: WriteTargetKind;
	/** Normalized POSIX path relative to the project root. */
	readonly relativePath: string;
}

export type WritePathRefusalReason =
	| 'invalid-path'
	| 'outside-root'
	| 'reserved-directory'
	| 'hidden-segment'
	| 'not-in-allowlist';

export type WritePathVerdict =
	| ({ readonly allowed: true } & AllowedWriteTarget)
	| { readonly allowed: false; readonly reason: WritePathRefusalReason };

const REASON_TEXT: Readonly<Record<WritePathRefusalReason, string>> = {
	'invalid-path': 'is not a valid relative POSIX path',
	'outside-root': 'is outside the project root',
	'reserved-directory': 'is under a reserved directory (.git or node_modules)',
	'hidden-segment': 'has a path segment that starts with "."',
	'not-in-allowlist': 'is not in the write allowlist (case store, Playwright test location, Bruno collection)',
};

/** POSIX normalization without `node:path`: collapses `//`, `.` and `..`; keeps a leading `/`; `..` never climbs above `/`. */
export function normalizePosixPath(path: string): string {
	const absolute = path.startsWith('/');
	const out: string[] = [];
	for (const segment of path.split('/')) {
		if (segment === '' || segment === '.') continue;
		if (segment === '..') {
			if (out.length > 0 && out[out.length - 1] !== '..') out.pop();
			else if (!absolute) out.push('..');
			continue;
		}
		out.push(segment);
	}
	const joined = out.join('/');
	if (absolute) return `/${joined}`;
	return joined === '' ? '.' : joined;
}

/**
 * Resolves `candidate` (relative to `root`, or absolute) and returns it relative to `root`: `.` for the root itself,
 * `undefined` when it falls outside. `root` must be absolute.
 */
export function resolveWithinRoot(root: string, candidate: string): string | undefined {
	const normalRoot = normalizePosixPath(root);
	const full = normalizePosixPath(candidate.startsWith('/') ? candidate : `${normalRoot}/${candidate}`);
	if (full === normalRoot) return '.';
	const prefix = normalRoot === '/' ? '/' : `${normalRoot}/`;
	return full.startsWith(prefix) ? full.slice(prefix.length) : undefined;
}

function isInside(relativePath: string, folder: string): boolean {
	return folder === '.' || relativePath.startsWith(`${folder}/`);
}

function basename(relativePath: string): string {
	return relativePath.slice(relativePath.lastIndexOf('/') + 1);
}

function hasNamedSuffix(relativePath: string, suffixes: readonly string[]): boolean {
	const name = basename(relativePath);
	return suffixes.some((suffix) => suffix !== '' && name.length > suffix.length && name.endsWith(suffix));
}

/** Route folder relative to the root, or undefined when it is absent or lies outside the root. */
function routeFolder(root: string, location: string | undefined): string | undefined {
	if (location === undefined || location.trim() === '') return undefined;
	return resolveWithinRoot(root, location);
}

function assertAbsoluteRoot(root: string): void {
	if (!root.startsWith('/')) {
		throw new QaFault('PROJECT_ROOT_INVALID', 'the project root must be an absolute path', [
			{ kind: 'path', name: root },
		]);
	}
}

/** Judges `candidate` against the allowlist without throwing a refusal. Throws QaFault for a relative root. */
export function classifyWritePath(policy: WriteAllowlist, candidate: string): WritePathVerdict {
	assertAbsoluteRoot(policy.projectRoot);
	if (candidate === '' || candidate.includes('\\') || candidate.includes('\u0000')) {
		return { allowed: false, reason: 'invalid-path' };
	}
	const relativePath = resolveWithinRoot(policy.projectRoot, candidate);
	if (relativePath === undefined || relativePath === '.') return { allowed: false, reason: 'outside-root' };

	const segments = relativePath.split('/');
	if (segments.some((segment) => RESERVED_SEGMENTS.has(segment.toLowerCase()))) {
		return { allowed: false, reason: 'reserved-directory' };
	}
	if (segments.some((segment) => segment.startsWith('.'))) return { allowed: false, reason: 'hidden-segment' };

	if (isInside(relativePath, CASE_STORE_DIR) && hasNamedSuffix(relativePath, ['.yaml'])) {
		return { allowed: true, kind: 'case-file', relativePath };
	}
	const testLocation = routeFolder(policy.projectRoot, policy.playwrightTestLocation);
	const suffixes = [...DEFAULT_PLAYWRIGHT_TEST_SUFFIXES, ...(policy.playwrightTestSuffixes ?? [])];
	if (testLocation !== undefined && isInside(relativePath, testLocation) && hasNamedSuffix(relativePath, suffixes)) {
		return { allowed: true, kind: 'playwright-test', relativePath };
	}
	const collection = routeFolder(policy.projectRoot, policy.brunoCollection);
	if (collection !== undefined && isInside(relativePath, collection) && hasNamedSuffix(relativePath, ['.bru'])) {
		return { allowed: true, kind: 'bruno-file', relativePath };
	}
	return { allowed: false, reason: 'not-in-allowlist' };
}

/** Returns the allowed target, or throws QaRefusal `PATH_NOT_ALLOWED` naming the path as given (REQ-003 c7). */
export function assertWriteAllowed(policy: WriteAllowlist, candidate: string): AllowedWriteTarget {
	const verdict = classifyWritePath(policy, candidate);
	if (verdict.allowed) return { kind: verdict.kind, relativePath: verdict.relativePath };
	throw new QaRefusal('PATH_NOT_ALLOWED', `write refused: "${candidate}" ${REASON_TEXT[verdict.reason]}`, [
		{ kind: 'path', name: candidate, detail: verdict.reason },
	]);
}

export function isWriteAllowed(policy: WriteAllowlist, candidate: string): boolean {
	return classifyWritePath(policy, candidate).allowed;
}
