/**
 * Ports P01-P06 (design §2, §6). The application layer depends only on these interfaces and on `src/domain`;
 * adapters in `src/adapters` implement them (REQ-007 c1, c2: ports isolate every I/O).
 *
 * Conventions for every port:
 * - Paths are project-root-relative, POSIX-separated strings (`tests/e2e/login.spec.ts`), never absolute, never
 *   starting with `/` or `..`. Adapters resolve them against the project root and refuse anything outside it.
 * - DTOs are plain, readonly, primitive-valued records. They carry no class instances, so they can be frozen, paged
 *   and serialized as tool results.
 * - Expected outcomes (a file that cannot be parsed, an absent optional source) are values in the result. Unexpected
 *   failures are thrown as `QaFault` (`src/domain/errors.ts`, design §3.3) with a redacted message.
 * - No DTO carries request or response bodies, headers or attachment content (REQ-006 c8), nor any credential.
 */

// ---------------------------------------------------------------------------------------------------------------------
// Shared

/** A project-root-relative POSIX path. A plain string alias, documented for readability. */
export type RelPath = string;

/** The test frameworks QA Studio knows (REQ-008 c1). */
export type Framework = 'playwright' | 'bruno';

/** A file or archive entry held in memory: a local report file, or a GitHub artifact zip entry (REQ-004 c2). */
export interface InMemoryEntry {
	/** The entry name: the relative path for a local file, or the zip entry name. Never used as a file-system path. */
	readonly name: string;
	readonly bytes: Uint8Array;
	/** Modification time in epoch milliseconds, when known (a zip entry's date, a file's mtime). */
	readonly mtimeMs?: number;
}

/** A file that a reader could not read or parse. It is named and the rest is processed (REQ-004 c7, REQ-005 c9). */
export interface UnreadableFile {
	readonly path: RelPath;
	/** A short redacted reason, e.g. `invalid JSON`, `truncated XML`, `too large`, `not found`. */
	readonly reason: string;
}

// ---------------------------------------------------------------------------------------------------------------------
// P01 ProjectFs (AD01 node-project-fs): read, list and stat inside the project root

export interface FsStat {
	readonly kind: 'file' | 'directory' | 'other';
	readonly size: number;
	readonly mtimeMs: number;
}

export interface WalkOptions {
	/** Keep only files whose relative path ends with one of these suffixes, e.g. `['.spec.ts', '.bru']`. */
	readonly suffixes?: readonly string[];
	/** Maximum directory depth below the start directory (0 = only its direct entries). Unlimited when absent. */
	readonly maxDepth?: number;
	/** Stop after this many files; the result then has `truncated: true`. */
	readonly maxFiles?: number;
}

export interface WalkResult {
	/** Files found, relative to the project root, sorted. */
	readonly files: readonly RelPath[];
	readonly truncated: boolean;
}

/**
 * P01. Read-only access to the target project. The walk never enters the kit state folder, `.git/` or
 * `node_modules/`, and never follows a symlink out of the root (REQ-007 c2).
 */
export interface ProjectFs {
	/** The absolute, real path of the project root (ADR-007). Shown in result headers; not for path building. */
	readonly root: string;
	/** Reads a UTF-8 file. Throws `QaFault` when it is missing or outside the root. */
	readText(path: RelPath): Promise<string>;
	/** Reads raw bytes, capped at `maxBytes` when given (a larger file throws `QaFault`). */
	readBytes(path: RelPath, maxBytes?: number): Promise<Uint8Array>;
	/** Stat of a path, or `null` when it does not exist. */
	stat(path: RelPath): Promise<FsStat | null>;
	/** Direct entries of a directory (names only, sorted), or `[]` when it does not exist. */
	list(dir: RelPath): Promise<readonly string[]>;
	/** Recursive walk under `dir` with the exclusions above. A missing `dir` gives no files. */
	walk(dir: RelPath, options?: WalkOptions): Promise<WalkResult>;
}

// ---------------------------------------------------------------------------------------------------------------------
// P02 FileWriter (AD01 atomic-file-writer): exclusive create, atomic multi-file write with rollback

export interface FileToWrite {
	readonly path: RelPath;
	readonly content: string;
}

/** Outcome of an exclusive create. `exists` lets the caller recompute a TC id and retry (REQ-002 c5). */
export type CreateExclusiveResult =
	| { readonly status: 'created'; readonly path: RelPath }
	| { readonly status: 'exists'; readonly path: RelPath };

export interface WriteAllResult {
	/** Every path written, in input order. */
	readonly written: readonly RelPath[];
}

/**
 * P02. The only write path to the project (design §7, three routes: case approval, accepted change, init).
 * Every target is checked with `realpath` of its existing parent: a parent that resolves outside the root through a
 * symlink is refused (REQ-003 c7). Allowlist policy (D07) is the caller's job; the writer enforces containment.
 */
export interface FileWriter {
	/** Creates a new file with an exclusive-create flag, creating missing parent directories. */
	createExclusive(file: FileToWrite): Promise<CreateExclusiveResult>;
	/**
	 * Writes all files or none (REQ-003 c5): temp file plus rename per file, and on a failure in the middle restores
	 * the files already renamed. Creates missing parent directories. Throws `QaFault` / `QaRefusal` on failure, after
	 * the rollback.
	 */
	writeAll(files: readonly FileToWrite[]): Promise<WriteAllResult>;
	/** Creates a directory (and parents) inside the root; a no-op when it exists (init: `qa/`, `qa/cases/`). */
	ensureDir(dir: RelPath): Promise<void>;
}

// ---------------------------------------------------------------------------------------------------------------------
// P03 ResultsReader (AD02 allure-reader, AD03 bruno-report-reader)

export type ResultFormat = 'allure' | 'bruno_json' | 'bruno_junit';

/** Normalized status across Allure and Bruno. `broken` is Allure's non-assertion failure. */
export type TestResultStatus = 'passed' | 'failed' | 'broken' | 'skipped' | 'unknown';

/** An attachment kept by name and type only; its content is never read (REQ-006 c8). */
export interface AttachmentRef {
	readonly name: string;
	readonly type?: string;
	/** Where the engineer can open it locally, relative to the root; absent for in-memory artifacts. */
	readonly path?: RelPath;
}

/**
 * One normalized test result (design §4.1 TestResult). Keyed by (`testPath`, `title`). Every string is raw from the
 * report except that bodies and headers are dropped at parse time; masking (D10) happens before output.
 */
export interface TestResult {
	readonly framework: Framework;
	readonly format: ResultFormat;
	/** The result or report file this came from (relative path, or the artifact entry name). */
	readonly sourceFile: string;
	/** The test file: Playwright spec path, or the Bruno `.bru` request file. Relative to the root when resolvable. */
	readonly testPath: string;
	/** Playwright test title, or the Bruno request name. */
	readonly title: string;
	/** Allure `fullName`, when present. */
	readonly fullName?: string;
	readonly status: TestResultStatus;
	/** First line of the error or failing assertion message, when the result failed. */
	readonly message?: string;
	/** First trace frame (`path:line` or the raw frame line), Playwright only. */
	readonly traceFrame?: string;
	/** Bruno: the failing assertion or test name; `request` for a transport error (ADR-005 location). */
	readonly failingCheck?: string;
	/** Tags as written (Allure `tag` labels, Bruno tags), e.g. `@TC-007`, `TC-003`. */
	readonly tags: readonly string[];
	/** When the result happened, epoch ms: Allure `stop`, else the report file's mtime (newest wins, REQ-005 c1). */
	readonly timeMs?: number;
	readonly timeSource: 'stop' | 'mtime' | 'none';
	readonly attachments: readonly AttachmentRef[];
}

export interface ResultsReadOutcome {
	readonly results: readonly TestResult[];
	/** Files that could not be parsed; the rest was read (REQ-004 c7). */
	readonly unparsed: readonly UnreadableFile[];
	/** Configured locations that do not exist (named, REQ-005 c10). */
	readonly missing: readonly RelPath[];
}

/** P03. One adapter per framework; the application fans out over the configured results locations. */
export interface ResultsReader {
	readonly framework: Framework;
	/** Reads results from project locations (folders or report files, relative to the root). */
	readLocations(locations: readonly RelPath[]): Promise<ResultsReadOutcome>;
	/** Reads results from entries already in memory (GitHub artifacts, REQ-004 c2). Ignores entries it does not own. */
	readEntries(entries: readonly InMemoryEntry[]): Promise<ResultsReadOutcome>;
}

// ---------------------------------------------------------------------------------------------------------------------
// P04 ArtifactSource (AD04 github-actions): GitHub run artifacts, in memory only

export interface GithubRunRef {
	readonly owner: string;
	readonly repo: string;
	readonly runId: number;
}

export interface ArtifactFetchRequest {
	readonly run: GithubRunRef;
	/** Artifact names to download (config `github_actions.artifacts`); all artifacts of the run when empty. */
	readonly artifactNames: readonly string[];
	readonly signal?: AbortSignal;
}

export interface FetchedArtifact {
	readonly name: string;
	/** Only result and report entries are kept; entry names are never used as file-system paths. */
	readonly entries: readonly InMemoryEntry[];
}

export interface ArtifactFetchResult {
	readonly run: GithubRunRef;
	readonly artifacts: readonly FetchedArtifact[];
	/** Requested artifacts absent from the run, or skipped (expired, over a size cap), with a reason. */
	readonly skipped: readonly { readonly name: string; readonly reason: string }[];
}

/**
 * P04. Downloads and unzips run artifacts in memory, with size caps, writing nothing to disk. The token comes from the
 * environment and never appears in a result or error (REQ-004 c11). Throws `QaFault` (`GITHUB_AUTH_MISSING`,
 * `GITHUB_RUN_NOT_FOUND`).
 */
export interface ArtifactSource {
	fetchRun(request: ArtifactFetchRequest): Promise<ArtifactFetchResult>;
}

// ---------------------------------------------------------------------------------------------------------------------
// P05 RequirementsSource (AD05 harness-requirements): optional, read only

export interface RequirementCriterion {
	/** The criterion key as written, e.g. `c1`. */
	readonly key: string;
	readonly text: string;
}

export interface RequirementEntry {
	/** Slice id, `^[a-z0-9-]+$`. */
	readonly sliceId: string;
	/** Requirement id, `REQ-NNN`. */
	readonly reqId: string;
	/** Slice-qualified reference `<slice-id>.REQ-NNN` (REQ-009 c1). */
	readonly ref: string;
	readonly title: string;
	readonly criteria: readonly RequirementCriterion[];
}

export type RequirementsListing =
	| { readonly available: false }
	| {
			readonly available: true;
			readonly entries: readonly RequirementEntry[];
			readonly unreadable: readonly UnreadableFile[];
	  };

/**
 * P05. Lists the harness requirements of the project when its specs folder exists; otherwise `available: false` and
 * nothing under it is read (REQ-009 c2, c3). Only the adapter knows where that folder is.
 */
export interface RequirementsSource {
	list(sliceId?: string): Promise<RequirementsListing>;
}

// ---------------------------------------------------------------------------------------------------------------------
// P06 TestScanner (AD06 playwright-scanner, bruno-scanner): static scan, never evaluates project code

/** One automated test found statically (design §4.1 AutomatedTest). */
export interface ScannedTest {
	readonly framework: Framework;
	/** The test file, relative to the root. */
	readonly path: RelPath;
	/** Playwright test title, or the Bruno request name (`meta { name }`, else the file name). */
	readonly title: string;
	/** 1-based line of the test declaration, when known (Playwright). */
	readonly line?: number;
	/** Case ids linked to this test (`@TC-NNN` tag, or Bruno `meta { tags: [TC-NNN] }`), without the `@`. */
	readonly caseLinks: readonly string[];
	/** Every tag as written, for checks such as a requirement reference in a tag (REQ-003 c3). */
	readonly tags: readonly string[];
}

export interface TestScanOutcome {
	readonly tests: readonly ScannedTest[];
	/** Test files that exist but could not be read or scanned. */
	readonly unreadable: readonly UnreadableFile[];
	readonly truncated: boolean;
}

export type ConfigFileKind = 'playwright_config' | 'package_json' | 'bruno_collection' | 'bruno_environment' | 'other';

/** A config file's text, input to the D12 static extractors (ADR-009). Read as text only, never imported. */
export interface ConfigFileText {
	readonly framework: Framework;
	readonly kind: ConfigFileKind;
	readonly path: RelPath;
	readonly text: string;
}

/** P06. One adapter per framework. */
export interface TestScanner {
	readonly framework: Framework;
	/** Scans test files under the given locations for tests, titles and case links (REQ-005 c3). */
	scanTests(locations: readonly RelPath[]): Promise<TestScanOutcome>;
	/** Finds and reads this framework's config files (init detection, REQ-008 c1, c5, c8). `[]` when none. */
	readConfigs(): Promise<readonly ConfigFileText[]>;
}

// ---------------------------------------------------------------------------------------------------------------------
// EventLog (design §8): domain event logs emitted by application services

/**
 * The domain event log names of design §8 (closed list). Kept equal to `LOG_EVENTS` in `src/common/logger.ts`; ports
 * import nothing, so `src/ports/index.spec.ts` pins the two lists together at compile time.
 */
export type DomainEventName =
	| 'tool_call'
	| 'budget_exceeded'
	| 'case_approved'
	| 'change_proposed'
	| 'change_accepted'
	| 'change_rejected'
	| 'allowlist_refusal'
	| 'triage_read';

/**
 * Emits one design §8 domain event (REQ-006 c6). Application services take it as an optional dependency
 * (`events?: EventLog`); a no-op default is the consumer's job.
 *
 * Payloads carry names, ids, counts, codes and project-relative paths only: never file contents, request or response
 * bodies, headers, tokens or any other secret (design §8, REQ-006 c8). Emitting never throws to the caller.
 *
 * The real implementation is the stderr `StructuredLogger` (`src/common/logger.ts`), which satisfies this shape
 * structurally and redacts every value (D10) before the line is written.
 */
export interface EventLog {
	event(name: DomainEventName, payload?: Readonly<Record<string, unknown>>): void;
}
