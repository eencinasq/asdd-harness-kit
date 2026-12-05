/**
 * A07 coverage service (design §2 A07, §5.6, §9; REQ-005 c1, c2, c3, c6, c9, c10).
 *
 * Application layer: depends on ports P01 `ProjectFs`, P03 `ResultsReader`, P06 `TestScanner` and on the domain only.
 * On every call (no cache, AMB-003) it:
 * - reads every case file under `qa/cases/` (concurrency cap {@link CASE_READ_CONCURRENCY}, design §9), parses it with
 *   the injected YAML parser and validates it with D03 `validateCaseFile`. Unreadable or invalid files, and both files
 *   of a duplicate id, are named in `invalidCases` and left out of the rows (c9);
 * - scans the effective test location of each framework with its injected scanner;
 * - reads the configured results locations with the injected reader of each framework, unless none is configured:
 *   then every last result is none and `resultsNote` says why (c10);
 * - matches result paths to scanned test paths relative to the project root (a reader may return a path relative to
 *   the framework's test location: Allure without `testDir`, Bruno request files), then joins all through D09.
 *
 * The coverage tool and the `check` CLI share it (TASK-055, TASK-056).
 */
import {
	type CoverageReport,
	type CoverageResult,
	type CoverageTest,
	computeCoverage,
	type InvalidCaseFile,
} from '../domain/coverage.ts';
import { findDuplicateIds } from '../domain/tc-id.ts';
import { type CaseFileIssue, type TestCase, validateCaseFile } from '../domain/test-case.ts';
import type {
	Framework,
	ProjectFs,
	RelPath,
	ResultsReader,
	ScannedTest,
	TestResult,
	TestScanner,
	UnreadableFile,
} from '../ports/index.ts';
import type { ProjectContext } from './project-context.ts';

/** Where approved case files live, relative to the project root (design §4.3). */
export const CASES_DIR = 'qa/cases';

/** Case file suffix (`qa/cases/<requirement_ref>/<id>.yaml`). */
export const CASE_FILE_SUFFIX = '.yaml';

/** Case files read in flight at once (design §9). */
export const CASE_READ_CONCURRENCY = 32;

/** Parses YAML text into a plain value (AD07 `parseYaml`, injected). Throws for text it cannot parse. */
export type CaseParser = (text: string, source: string) => unknown;

/** The parts of the A01 project context the service uses. */
export type CoverageContext = Pick<ProjectContext, 'testLocations' | 'resultsLocations'>;

export interface CoverageServiceDeps {
	readonly fs: ProjectFs;
	readonly parseCase: CaseParser;
	/** One scanner per framework (P06). */
	readonly scanners: readonly TestScanner[];
	/** One reader per framework (P03). */
	readonly readers: readonly ResultsReader[];
}

export interface CoverageOptions {
	/** Keep only rows, gaps and invalid files of this requirement reference. Orphans stay project-wide. */
	readonly requirementRef?: string;
}

export interface CoverageAnswer extends CoverageReport {
	/** Why every last result is none: no results location is configured (REQ-005 c10). */
	readonly resultsNote?: string;
	/** Case-file warnings that never exclude a case, such as an invalid flaky flag (CON-002). */
	readonly warnings: readonly CaseFileIssue[];
	/** Result files that could not be parsed; the rest was read. */
	readonly unparsedResults: readonly UnreadableFile[];
	/** Configured results locations that do not exist. */
	readonly missingLocations: readonly RelPath[];
	/** Test files that exist but could not be scanned. */
	readonly unreadableTests: readonly UnreadableFile[];
	/** True when a walk (cases or tests) stopped at its cap. */
	readonly truncated: boolean;
}

interface CaseRead {
	readonly cases: readonly { readonly path: string; readonly case: TestCase }[];
	readonly invalid: readonly InvalidCaseFile[];
	readonly warnings: readonly CaseFileIssue[];
	readonly truncated: boolean;
}

export class CoverageService {
	readonly #deps: CoverageServiceDeps;

	constructor(deps: CoverageServiceDeps) {
		this.#deps = deps;
	}

	async compute(context: CoverageContext, options: CoverageOptions = {}): Promise<CoverageAnswer> {
		const [caseRead, scan, results] = await Promise.all([
			this.#readCases(),
			this.#scan(context),
			this.#readResults(context),
		]);

		const tests: CoverageTest[] = scan.tests.map((t) => ({
			path: t.path,
			title: t.title,
			titlePath: [t.title],
			line: t.line ?? 0,
			caseIds: t.caseLinks,
		}));
		const matched = matchResults(results.results, scan.tests, context);

		const report = computeCoverage({
			cases: caseRead.cases.map((c) => c.case),
			invalid: caseRead.invalid,
			tests,
			results: matched,
		});
		const filtered = options.requirementRef === undefined ? report : filterByRef(report, options.requirementRef);
		const ref = options.requirementRef;
		const warnings =
			ref === undefined ? caseRead.warnings : caseRead.warnings.filter((w) => caseFileRef(w.file) === ref);

		return {
			...filtered,
			...(context.resultsLocations.configured ? {} : { resultsNote: context.resultsLocations.note }),
			warnings,
			unparsedResults: results.unparsed,
			missingLocations: results.missing,
			unreadableTests: scan.unreadable,
			truncated: caseRead.truncated || scan.truncated,
		};
	}

	async #readCases(): Promise<CaseRead> {
		const { fs, parseCase } = this.#deps;
		const walk = await fs.walk(CASES_DIR, { suffixes: [CASE_FILE_SUFFIX] });
		const outcomes = await mapLimit(walk.files, CASE_READ_CONCURRENCY, async (path) => {
			let data: unknown;
			try {
				data = parseCase(await fs.readText(path), path);
			} catch {
				const errors = [documentIssue(path, 'cannot be read or parsed as YAML')];
				return { path, validation: { ok: false as const, file: path, errors, warnings: [] } };
			}
			return { path, validation: validateCaseFile(path, data) };
		});

		const valid: { path: string; case: TestCase }[] = [];
		const invalid: InvalidCaseFile[] = [];
		const warnings: CaseFileIssue[] = [];
		for (const { path, validation: v } of outcomes) {
			warnings.push(...v.warnings);
			if (v.ok) valid.push({ path, case: v.case });
			else invalid.push({ file: v.file, errors: v.errors });
		}

		const duplicates = new Map<string, string>();
		for (const d of findDuplicateIds(valid.map((c) => ({ path: c.path, id: c.case.id })))) {
			for (const file of d.files) duplicates.set(file, d.id);
		}
		for (const [file, id] of duplicates) {
			invalid.push({
				file,
				errors: [{ file, field: 'id', problem: 'invalid', message: `${file}: duplicate id ${id}` }],
			});
		}
		return {
			cases: valid.filter((c) => !duplicates.has(c.path)),
			invalid,
			warnings,
			truncated: walk.truncated,
		};
	}

	async #scan(
		context: CoverageContext,
	): Promise<{ tests: ScannedTest[]; unreadable: UnreadableFile[]; truncated: boolean }> {
		const tests: ScannedTest[] = [];
		const unreadable: UnreadableFile[] = [];
		let truncated = false;
		for (const scanner of this.#deps.scanners) {
			const location = context.testLocations[scanner.framework].location;
			if (location === undefined) continue;
			const outcome = await scanner.scanTests([location]);
			tests.push(...outcome.tests);
			unreadable.push(...outcome.unreadable);
			truncated ||= outcome.truncated;
		}
		return { tests, unreadable, truncated };
	}

	async #readResults(
		context: CoverageContext,
	): Promise<{ results: TestResult[]; unparsed: UnreadableFile[]; missing: RelPath[] }> {
		const results: TestResult[] = [];
		const unparsed: UnreadableFile[] = [];
		const missing: RelPath[] = [];
		const locations = context.resultsLocations;
		if (!locations.configured) return { results, unparsed, missing };
		for (const reader of this.#deps.readers) {
			const configured = reader.framework === 'playwright' ? locations.playwrightAllure : locations.bruno;
			if (configured.length === 0) continue;
			const outcome = await reader.readLocations(configured);
			results.push(...outcome.results);
			unparsed.push(...outcome.unparsed);
			missing.push(...outcome.missing);
		}
		return { results, unparsed, missing };
	}
}

function documentIssue(file: string, reason: string): CaseFileIssue {
	return { file, field: '(document)', problem: 'invalid', message: `${file}: ${reason}` };
}

/** The requirement reference folder of a case file path, `qa/cases/<ref>/<id>.yaml`. */
function caseFileRef(file: string): string | undefined {
	const prefix = `${CASES_DIR}/`;
	if (!file.startsWith(prefix)) return undefined;
	const parts = file.slice(prefix.length).split('/');
	return parts.length === 2 ? parts[0] : undefined;
}

function normalizePath(path: string): string {
	return path.replace(/\\/g, '/').replace(/^(\.\/)+/, '');
}

function joinPath(dir: string, name: string): string {
	const d = normalizePath(dir).replace(/\/+$/, '');
	return d === '' || d === '.' ? name : `${d}/${name}`;
}

/**
 * Rewrites each result's `testPath` (and, for Bruno, its `title`) to the scanned test it belongs to, so D09 can key
 * them by (path, title):
 * - the path as given, else joined to the framework's test location (both root-relative candidates);
 * - a test at that path with the same title wins; for Bruno, whose reports name the request file rather than the
 *   `meta` name, the single request of that file is used.
 * Results that match no scanned test are passed through unchanged (they join nothing). D09 then keeps the newest result
 * per test, which also de-duplicates the Bruno JSON and JUnit reports of the same run.
 */
function matchResults(
	results: readonly TestResult[],
	tests: readonly ScannedTest[],
	context: CoverageContext,
): CoverageResult[] {
	const byPath = new Map<string, ScannedTest[]>();
	for (const t of tests) {
		const key = `${t.framework}\u0000${normalizePath(t.path)}`;
		const list = byPath.get(key) ?? [];
		list.push(t);
		byPath.set(key, list);
	}
	return results.map((r) => {
		const target = resolveResult(r, byPath, context.testLocations[r.framework].location);
		return {
			testPath: target?.path ?? r.testPath,
			title: target?.title ?? r.title,
			status: r.status,
			...(r.timeMs === undefined ? {} : { timeMs: r.timeMs }),
		};
	});
}

function resolveResult(
	r: TestResult,
	byPath: ReadonlyMap<string, readonly ScannedTest[]>,
	location: RelPath | undefined,
): { path: string; title: string } | undefined {
	if (r.testPath === '') return undefined;
	const candidates = [normalizePath(r.testPath)];
	if (location !== undefined) candidates.push(joinPath(location, normalizePath(r.testPath)));
	for (const path of candidates) {
		const atPath = byPath.get(`${r.framework}\u0000${path}`);
		if (atPath === undefined) continue;
		const same = atPath.find((t) => t.title === r.title);
		if (same) return { path: same.path, title: same.title };
		if (isBruno(r.framework) && atPath.length === 1) {
			const only = atPath[0] as ScannedTest;
			return { path: only.path, title: only.title };
		}
	}
	return undefined;
}

function isBruno(framework: Framework): boolean {
	return framework === 'bruno';
}

/** Rows, gaps and invalid files of one reference; orphans stay project-wide; counts follow. */
function filterByRef(report: CoverageReport, ref: string): CoverageReport {
	const rows = report.rows.filter((r) => r.requirementRef === ref);
	const gaps = report.gaps.filter((g) => g.requirementRef === ref);
	const invalidCases = report.invalidCases.filter((i) => caseFileRef(i.file) === ref);
	return {
		rows,
		gaps,
		orphans: report.orphans,
		invalidCases,
		counts: {
			approved: rows.length,
			automatedWithLink: rows.length - gaps.length,
			gaps: gaps.length,
			orphans: report.orphans.length,
			invalidFiles: invalidCases.length,
		},
	};
}

/** Maps with at most `limit` calls in flight; results keep the input order. */
async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
	const out = new Array<R>(items.length);
	let next = 0;
	const worker = async (): Promise<void> => {
		while (next < items.length) {
			const index = next++;
			out[index] = await fn(items[index] as T);
		}
	};
	await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
	return out;
}
