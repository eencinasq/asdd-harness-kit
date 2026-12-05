/**
 * D04 TC-ID allocation and duplicate detection (design §4.3 "ID allocation", ADR-003 natural keys).
 * Pure domain module: no I/O, no `node:` imports. The exclusive-create retry on `EEXIST` lives in the approval
 * service (A03); this module only computes the next id from the ids it is given.
 */

/** A test case id: `TC-` followed by at least 3 digits (`TC-007`, `TC-1000`). */
export const TC_ID_PATTERN = /^TC-\d{3,}$/;

const MIN_DIGITS = 3;

export function isCaseId(value: string): boolean {
	return TC_ID_PATTERN.test(value);
}

/** The number of a valid case id (`TC-042` → 42), or `undefined` when the value is not a `TC-NNN` id. */
export function caseIdNumber(value: string): number | undefined {
	return isCaseId(value) ? Number.parseInt(value.slice(3), 10) : undefined;
}

/**
 * REQ-002 c5: `TC-` plus the highest number among `existingIds` plus one, zero-padded to 3 digits.
 * Values that are not `TC-NNN` ids are ignored; no existing id gives `TC-001`.
 */
export function nextCaseId(existingIds: Iterable<string>): string {
	let highest = 0;
	for (const id of existingIds) {
		const n = caseIdNumber(id);
		if (n !== undefined && n > highest) highest = n;
	}
	return `TC-${String(highest + 1).padStart(MIN_DIGITS, '0')}`;
}

/** A case file as read from the store: its path (relative to the project root) and the `id` it declares. */
export interface CaseIdFile {
	readonly path: string;
	readonly id: string;
}

/** Two files declaring the same `id` (reported as `duplicate id` in `invalid_cases[]` for both files). */
export interface DuplicateId {
	readonly id: string;
	readonly files: readonly [string, string];
}

/**
 * Every pair of files sharing an `id`. Pairs are ordered by id, then by the files' input order; n files sharing one
 * id give n·(n−1)/2 pairs.
 */
export function findDuplicateIds(files: Iterable<CaseIdFile>): DuplicateId[] {
	const pathsById = new Map<string, string[]>();
	for (const file of files) {
		const paths = pathsById.get(file.id);
		if (paths) paths.push(file.path);
		else pathsById.set(file.id, [file.path]);
	}
	const duplicates: DuplicateId[] = [];
	const ids = [...pathsById.keys()].sort();
	for (const id of ids) {
		const paths = pathsById.get(id) ?? [];
		for (let i = 0; i < paths.length; i++) {
			for (let j = i + 1; j < paths.length; j++) {
				duplicates.push({ id, files: [paths[i] as string, paths[j] as string] });
			}
		}
	}
	return duplicates;
}
