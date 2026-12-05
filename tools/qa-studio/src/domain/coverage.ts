/**
 * D09 coverage (design §2 D09, §4.1, §5.6; REQ-005 c1, c2, c3, c6, c9). Pure domain module: no I/O, no `node:`
 * imports, no ports. The coverage service (A07) reads the case files, scans the test locations and reads the results;
 * this module only joins them.
 *
 * - One row per valid approved case: requirement reference → case → each automated test carrying its case link →
 *   the newest result of that test, or none (c1, c2).
 * - A gap is an approved case with no linked test (c3).
 * - An orphan is an automated test whose case links name no approved case: no link at all, or links only to unknown or
 *   invalid cases (c6).
 * - Invalid case files are listed with their fields and left out of rows, gaps and counts (c9). The flaky flag is
 *   shown on its row and never excludes a case (CON-002).
 */

import type { ScannedTest } from './case-link.ts';
import { caseIdNumber } from './tc-id.ts';
import type { CaseFileIssue, FlakyFlag, TestCase } from './test-case.ts';

/** Result statuses as normalized by the result readers (structurally the port's `TestResultStatus`). */
export type CoverageResultStatus = 'passed' | 'failed' | 'broken' | 'skipped' | 'unknown';

/** One automated test found in a test location: its file path (relative to the project root) and its scan. */
export interface CoverageTest extends Pick<ScannedTest, 'title' | 'titlePath' | 'line' | 'caseIds'> {
	readonly path: string;
}

/** One test result, keyed by (`testPath`, `title`). The port's `TestResult` fits this shape. */
export interface CoverageResult {
	readonly testPath: string;
	readonly title: string;
	readonly status: CoverageResultStatus;
	/** Epoch ms (Allure `stop` or report mtime); the newest wins, a result without a time loses to one with it. */
	readonly timeMs?: number;
}

/** A case file that failed validation (the failing branch of `validateCaseFile`). */
export interface InvalidCaseFile {
	readonly file: string;
	readonly errors: readonly CaseFileIssue[];
}

export interface CoverageInput {
	readonly cases: readonly TestCase[];
	readonly invalid: readonly InvalidCaseFile[];
	readonly tests: readonly CoverageTest[];
	readonly results: readonly CoverageResult[];
}

export type LastResult =
	| { readonly status: 'none' }
	| { readonly status: CoverageResultStatus; readonly timeMs?: number };

/** REQ-005 c2: the last result of a test with no result in the results locations. */
export const NO_RESULT: LastResult = Object.freeze({ status: 'none' });

export interface CoverageRowTest {
	readonly path: string;
	readonly title: string;
	readonly titlePath: readonly string[];
	readonly line: number;
	readonly lastResult: LastResult;
}

export interface CoverageRow {
	readonly requirementRef: string;
	readonly caseId: string;
	readonly caseTitle: string;
	readonly flaky?: FlakyFlag;
	readonly tests: readonly CoverageRowTest[];
}

export interface CoverageGap {
	readonly requirementRef: string;
	readonly caseId: string;
	readonly caseTitle: string;
}

export interface OrphanTest {
	readonly path: string;
	readonly title: string;
	readonly titlePath: readonly string[];
	readonly line: number;
	/** The case ids the test names (none of them approved); empty when it carries no case link. */
	readonly caseIds: readonly string[];
}

export interface CoverageCounts {
	/** Valid approved cases. */
	readonly approved: number;
	/** Approved cases with at least one automated test carrying their case link. */
	readonly automatedWithLink: number;
	readonly gaps: number;
	readonly orphans: number;
	readonly invalidFiles: number;
}

export interface CoverageReport {
	readonly rows: readonly CoverageRow[];
	readonly gaps: readonly CoverageGap[];
	readonly orphans: readonly OrphanTest[];
	readonly invalidCases: readonly InvalidCaseFile[];
	readonly counts: CoverageCounts;
}

/** POSIX separators, no leading `./`, so a result path matches the scanned test path. */
function normalizePath(path: string): string {
	return path.replace(/\\/g, '/').replace(/^(\.\/)+/, '');
}

function resultKey(path: string, title: string): string {
	return `${normalizePath(path)}\u0000${title}`;
}

function isNewer(candidate: CoverageResult, current: CoverageResult): boolean {
	if (candidate.timeMs === undefined) return false;
	return current.timeMs === undefined || candidate.timeMs > current.timeMs;
}

function newestResults(results: readonly CoverageResult[]): Map<string, CoverageResult> {
	const newest = new Map<string, CoverageResult>();
	for (const r of results) {
		const key = resultKey(r.testPath, r.title);
		const current = newest.get(key);
		if (!current || isNewer(r, current)) newest.set(key, r);
	}
	return newest;
}

function lastResultOf(result: CoverageResult | undefined): LastResult {
	if (!result) return NO_RESULT;
	return result.timeMs === undefined ? { status: result.status } : { status: result.status, timeMs: result.timeMs };
}

function compareCases(a: TestCase, b: TestCase): number {
	if (a.requirement_ref !== b.requirement_ref) return a.requirement_ref < b.requirement_ref ? -1 : 1;
	const diff = (caseIdNumber(a.id) ?? 0) - (caseIdNumber(b.id) ?? 0);
	if (diff !== 0) return diff;
	return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Rows, gaps, orphans, invalid files and counts of REQ-005 from already-validated inputs. */
export function computeCoverage(input: CoverageInput): CoverageReport {
	const cases = [...input.cases].sort(compareCases);
	const approved = new Set(cases.map((c) => c.id));
	const newest = newestResults(input.results);

	const linked = new Map<string, CoverageRowTest[]>();
	const orphans: OrphanTest[] = [];
	for (const t of input.tests) {
		const ids = t.caseIds.filter((id) => approved.has(id));
		if (ids.length === 0) {
			orphans.push({
				path: t.path,
				title: t.title,
				titlePath: [...t.titlePath],
				line: t.line,
				caseIds: [...t.caseIds],
			});
			continue;
		}
		const rowTest: CoverageRowTest = {
			path: t.path,
			title: t.title,
			titlePath: [...t.titlePath],
			line: t.line,
			lastResult: lastResultOf(newest.get(resultKey(t.path, t.title))),
		};
		for (const id of new Set(ids)) {
			const list = linked.get(id) ?? [];
			list.push(rowTest);
			linked.set(id, list);
		}
	}

	const rows: CoverageRow[] = [];
	const gaps: CoverageGap[] = [];
	for (const c of cases) {
		const tests = linked.get(c.id) ?? [];
		const base = { requirementRef: c.requirement_ref, caseId: c.id, caseTitle: c.title };
		rows.push(c.flaky ? { ...base, flaky: c.flaky, tests } : { ...base, tests });
		if (tests.length === 0) gaps.push(base);
	}

	const invalidCases = [...input.invalid].sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
	return {
		rows,
		gaps,
		orphans,
		invalidCases,
		counts: {
			approved: rows.length,
			automatedWithLink: rows.length - gaps.length,
			gaps: gaps.length,
			orphans: orphans.length,
			invalidFiles: invalidCases.length,
		},
	};
}
