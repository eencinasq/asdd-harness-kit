/**
 * A06 triage read and grouping service (design §2 A06, §3.3, §3.5, §5.5, §6 `qa_triage`, §8, §9; ADR-005, ADR-006;
 * REQ-004 c1, c2, c3, c5, c6, c7, c15, c17, c18).
 *
 * Application layer: depends on ports P03 `ResultsReader` and P04 `ArtifactSource`, the C10 job runner and session
 * store, and the domain only. It never runs a test or any process (REQ-004 c8); it only reads results.
 *
 * - Source: local paths (routed to the reader of their format), the configured results locations, or a GitHub Actions
 *   run whose artifacts are fetched in memory (P04) and read with each reader's `readEntries` (c2).
 * - Budget: the read runs through `JobRunner.runWithBudget`. When it is still running at the budget (8 s) the answer
 *   is a `run_id`; polling it gives the status, then the triage result (c5, c6).
 * - Failed results (`failed`, `broken`) are deduplicated per (framework, test path, title), redacted (D10), and grouped
 *   with D08 `groupFailures` over the redacted text, with an injected SHA-256 (c1, c15, c17, c18).
 * - Unparseable files are named in `unparsed` and the rest is triaged (c7); missing locations and skipped artifacts are
 *   named too.
 * - The result is kept as a triage snapshot in the session store (kind `triage`, 1 h) for the triage actions
 *   (TASK-093/094/095): see {@link getTriageSnapshot} and {@link findTriageGroup}. The host model may set labels.
 * - Logs `triage_read` (design §8) when a read finishes.
 */
import {
	QA_FAULT_CODES,
	QA_REFUSAL_CODES,
	QaFault,
	type QaFaultCode,
	QaRefusal,
	type QaRefusalCode,
} from '../domain/errors.ts';
import {
	type FailedResultInput,
	type FailureClass,
	type FailureSignature,
	groupFailures,
	type Sha256Hex,
} from '../domain/grouping.ts';
import { createRedactor, type Redactor } from '../domain/redaction.ts';
import { isCaseId } from '../domain/tc-id.ts';
import type {
	ArtifactSource,
	AttachmentRef,
	EventLog,
	Framework,
	GithubRunRef,
	InMemoryEntry,
	RelPath,
	ResultsReader,
	ResultsReadOutcome,
	ScannedTest,
	TestResult,
	TestResultStatus,
	TestScanner,
	UnreadableFile,
} from '../ports/index.ts';
import { type JobRunner, SYNC_BUDGET_MS } from './job-runner.ts';
import type { ProjectContext } from './project-context.ts';
import type { SessionStore } from './session-store.ts';

/** Session store kind of a triage snapshot (design §10: 1 h, 20). */
export const TRIAGE_SESSION_KIND = 'triage' as const;

/** Maximum length of a group label submitted by the host model. */
export const MAX_LABEL_LENGTH = 200;

/** The parts of the A01 project context the service uses. */
export type TriageContext = Pick<ProjectContext, 'testLocations' | 'resultsLocations' | 'settings'>;

/** `qa_triage` source (design §6): local paths, or a GitHub run (URL, `owner/repo#id`, bare id, or a parsed ref). */
export interface TriageSourceInput {
	/** Project-relative files or folders. Absent or empty: the configured results locations. */
	readonly paths?: readonly string[];
	readonly github_run?: string | GithubRunRef;
}

export type TriageSourceRef =
	| { readonly kind: 'local'; readonly paths: readonly RelPath[] }
	| { readonly kind: 'github'; readonly run: string };

/** The evidence the report holds for one failed result, masked by D10 (REQ-004 c3, REQ-006 c8). */
export interface TriageEvidence {
	/** First line of the error or failing assertion message, masked and truncated to 1,000 characters. */
	readonly message: string;
	/** Playwright: the first trace frame, masked. */
	readonly trace_frame?: string;
	/** Bruno: the failing assertion or test name (`request` for a transport error). */
	readonly failing_check?: string;
	/** Attachments by name and type only; their content is never read. */
	readonly attachments: readonly AttachmentRef[];
}

/** One failed test result shown in a group (REQ-004 c3). */
export interface TriageResult {
	/** Display name: `<test path> > <title>`. */
	readonly test: string;
	readonly framework: Framework;
	/** The Playwright spec or Bruno `.bru` file, root-relative when the reader could resolve it. */
	readonly test_path: string;
	/** The test title or Bruno request name, masked. */
	readonly title: string;
	readonly status: TestResultStatus;
	/**
	 * The case id the test carries, without `@`: from the result's tags (Allure), else from the static scan of the test
	 * file (a Bruno `meta { tags }`), when it carries one.
	 */
	readonly case_link?: string;
	/** The result or report file (or `<artifact>/<entry>`) this result came from. */
	readonly source_file: string;
	readonly evidence: TriageEvidence;
}

export interface TriageGroup {
	/** `FG-` plus 8 hex characters, stable for the same input (ADR-005). */
	readonly group_id: string;
	/** The host model's label when it set one, else the deterministic default. */
	readonly label: string;
	readonly label_source: 'default' | 'host';
	readonly default_label: string;
	/** `signature`: equal failure signatures (c17); `host`: connection failures on one host (c18). */
	readonly kind: 'signature' | 'host';
	readonly classes: readonly FailureClass[];
	readonly host?: string;
	readonly signature?: FailureSignature;
	readonly results: readonly TriageResult[];
}

export interface TriageCounts {
	/** Distinct results read (all statuses). */
	readonly results: number;
	/** Failed or broken results placed in groups. */
	readonly failed: number;
	readonly groups: number;
	readonly unparsed: number;
}

/** The triage snapshot kept in the session store and read by the triage actions (TASK-093/094/095). */
export interface TriageSnapshot {
	readonly triage_id: string;
	readonly source: TriageSourceRef;
	/** ISO time the read finished. */
	readonly read_at: string;
	readonly groups: readonly TriageGroup[];
	/** Files that could not be parsed; the rest was triaged (REQ-004 c7). */
	readonly unparsed: readonly UnreadableFile[];
	/** Locations that do not exist. */
	readonly missing: readonly RelPath[];
	/** GitHub artifacts that were requested but absent, expired or over a cap. */
	readonly skipped: readonly { readonly name: string; readonly reason: string }[];
	readonly counts: TriageCounts;
	/** Why nothing was read: no results location is configured (REQ-005 c10). */
	readonly results_note?: string;
}

export interface TriageRunning {
	readonly status: 'running';
	readonly run_id: string;
}

export interface TriageDone extends TriageSnapshot {
	readonly status: 'done';
	/** The run id, when the answer comes from polling a background read. */
	readonly run_id?: string;
	/** Group ids in a label request that are not in this triage. */
	readonly unknown_groups?: readonly string[];
}

/** `qa_triage` response (design §6): `status` running with `run_id`, or done with the groups. */
export type TriageAnswer = TriageRunning | TriageDone;

export interface GroupLabel {
	readonly group_id: string;
	readonly label: string;
}

/** Parses a GitHub run reference the service did not recognize (AD04 `resolveRunRef` bound to P01). */
export type RunResolver = (input: string) => Promise<GithubRunRef>;

export interface TriageServiceDeps {
	/** One reader per framework (P03): AllureResultsReader with testDir, BrunoReportReader. */
	readonly readers: readonly ResultsReader[];
	/** P04, for GitHub runs. */
	readonly artifacts?: ArtifactSource;
	/** Fallback parser for run references (e.g. a bare id against the origin remote). */
	readonly resolveRun?: RunResolver;
	/**
	 * P06 scanners: when given, a failed result without a tag link gets the case link of its test file from a static
	 * scan (Bruno reports carry no tags), and a Bruno request file becomes root-relative.
	 */
	readonly scanners?: readonly TestScanner[];
	/** The app-wide C10 store, shared with the triage actions. */
	readonly store: Pick<SessionStore, 'put' | 'get' | 'update'>;
	/** The app-wide C10 job runner, so a `run_id` can be polled by a later call. */
	readonly jobs: Pick<JobRunner<TriageSnapshot>, 'runWithBudget' | 'poll'>;
	readonly context: TriageContext;
	readonly sha256: Sha256Hex;
	/** D10 redactor with the environment injected; defaults to one without environment values. */
	readonly redactor?: Redactor;
	/** Design §8 domain events (`triage_read`). */
	readonly events?: EventLog;
	readonly now?: () => number;
	/** Synchronous budget in ms; defaults to {@link SYNC_BUDGET_MS}. */
	readonly budgetMs?: number;
}

/** Reads a live triage snapshot; throws QaFault `RESULT_EXPIRED` for an expired or unknown id. */
export function getTriageSnapshot(store: Pick<SessionStore, 'get'>, triageId: string): TriageSnapshot {
	return store.get<TriageSnapshot>(TRIAGE_SESSION_KIND, triageId);
}

/** One group of a live triage; throws QaFault `RESULT_EXPIRED` when the triage or the group is unknown. */
export function findTriageGroup(store: Pick<SessionStore, 'get'>, triageId: string, groupId: string): TriageGroup {
	const group = getTriageSnapshot(store, triageId).groups.find((g) => g.group_id === groupId);
	if (!group) {
		throw new QaFault('RESULT_EXPIRED', `The group ${groupId} is not in triage ${triageId}; run the triage again.`, [
			{ kind: 'result', name: groupId, detail: triageId },
		]);
	}
	return group;
}

const FAILED: ReadonlySet<TestResultStatus> = new Set(['failed', 'broken']);
const NO_MESSAGE = '(no error message)';
const RUN_URL = /^https?:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/actions\/runs\/(\d+)(?:[/?#].*)?$/;
const OWNER_REPO_ID = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)#(\d+)$/;
const BARE_ID = /^#?(\d+)$/;

type Route = 'playwright' | 'bruno' | 'both';

interface Collected {
	readonly results: TestResult[];
	readonly unparsed: UnreadableFile[];
	readonly missing: RelPath[];
	readonly skipped: { readonly name: string; readonly reason: string }[];
	note?: string;
}

/** A refusal or fault rebuilt from a failed job's code, so polling reports what the read threw. */
function rebuildError(error: { readonly code?: string; readonly message: string } | undefined): Error {
	const code = error?.code;
	const message = error?.message ?? 'the read failed';
	if (code !== undefined && (QA_REFUSAL_CODES as readonly string[]).includes(code)) {
		return new QaRefusal(code as QaRefusalCode, message);
	}
	if (code !== undefined && (QA_FAULT_CODES as readonly string[]).includes(code)) {
		return new QaFault(code as QaFaultCode, message);
	}
	return new QaFault('INTERNAL', message);
}

/** Checks a project-relative path (design §7): no absolute path, no `..`, no segment starting with `.`. */
function checkPath(raw: string): RelPath {
	const path = raw.trim().replace(/\/+$/, '');
	const segments = path.split('/');
	const bad =
		path === '' ||
		path.startsWith('/') ||
		path.includes('\\') ||
		/^[A-Za-z]:/.test(path) ||
		segments.some((s) => s === '' || s.startsWith('.'));
	if (bad) {
		throw new QaRefusal(
			'PATH_NOT_ALLOWED',
			'A results path must be relative to the project root, without dot folders.',
			[{ kind: 'path', name: raw.slice(0, 200) }],
		);
	}
	return path;
}

function routeOf(path: RelPath): Route {
	const lower = path.toLowerCase();
	if (lower.endsWith('-result.json')) return 'playwright';
	if (lower.endsWith('.json') || lower.endsWith('.xml')) return 'bruno';
	return 'both';
}

function caseLinkOf(tags: readonly string[]): string | undefined {
	for (const tag of tags) {
		const id = tag.trim().replace(/^@/, '');
		if (isCaseId(id)) return id;
	}
	return undefined;
}

function uniqueSorted<T>(items: readonly T[], key: (item: T) => string): T[] {
	const map = new Map<string, T>();
	for (const item of items) if (!map.has(key(item))) map.set(key(item), item);
	return [...map.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, v]) => v);
}

/** Newest result per (framework, test path, title); a JSON and a JUnit report of one Bruno run count once. */
function dedupe(results: readonly TestResult[]): TestResult[] {
	const newest = new Map<string, TestResult>();
	for (const r of results) {
		const key = [r.framework, r.testPath, r.title].join('\u001f');
		const prev = newest.get(key);
		if (prev === undefined || (r.timeMs ?? Number.NEGATIVE_INFINITY) > (prev.timeMs ?? Number.NEGATIVE_INFINITY)) {
			newest.set(key, r);
		}
	}
	return [...newest.values()];
}

type GroupInput = FailedResultInput & { readonly view: TriageResult };

export class TriageService {
	readonly #deps: TriageServiceDeps;
	readonly #redactor: Redactor;
	readonly #now: () => number;

	constructor(deps: TriageServiceDeps) {
		this.#deps = deps;
		this.#redactor = deps.redactor ?? createRedactor();
		this.#now = deps.now ?? Date.now;
	}

	/**
	 * Reads and groups (REQ-004 c1, c2). Answers with the groups when the read completes within the budget (c6), else
	 * with a `run_id` to poll (c5). Throws QaRefusal `PATH_NOT_ALLOWED` for an unsafe path, QaFault `JOB_LIMIT`,
	 * `GITHUB_*` faults, or a reader's fault when it fails within the budget.
	 */
	async read(source: TriageSourceInput = {}): Promise<TriageAnswer> {
		const paths = (source.paths ?? []).map(checkPath);
		const started = this.#now();
		const state = { async: false };
		const outcome = await this.#deps.jobs.runWithBudget(
			() => this.#run(source.github_run, paths, started, state),
			this.#deps.budgetMs ?? SYNC_BUDGET_MS,
		);
		if (outcome.status === 'running') {
			state.async = true;
			return { status: 'running', run_id: outcome.runId };
		}
		return { status: 'done', ...outcome.result };
	}

	/** The status of a background read, then its triage result (REQ-004 c5). Unknown runs are `RESULT_EXPIRED`. */
	poll(runId: string): TriageAnswer {
		const view = this.#deps.jobs.poll(runId);
		if (view.status === 'running') return { status: 'running', run_id: runId };
		if (view.status === 'failed' || view.result === undefined) throw rebuildError(view.error);
		const snapshot = getTriageSnapshot(this.#deps.store, view.result.triage_id);
		return { status: 'done', run_id: runId, ...snapshot };
	}

	/** Sets host model labels on groups; an empty label restores the default. Unknown group ids are named. */
	setLabels(triageId: string, labels: readonly GroupLabel[]): TriageDone {
		const snapshot = getTriageSnapshot(this.#deps.store, triageId);
		const known = new Set(snapshot.groups.map((g) => g.group_id));
		const unknown = uniqueSorted(
			labels.filter((l) => !known.has(l.group_id)).map((l) => l.group_id.slice(0, 64)),
			(id) => id,
		);
		const byGroup = new Map(labels.map((l) => [l.group_id, l.label]));
		const groups = snapshot.groups.map((group): TriageGroup => {
			const raw = byGroup.get(group.group_id);
			if (raw === undefined) return group;
			const label = Array.from(this.#redactor.redact(raw.trim())).slice(0, MAX_LABEL_LENGTH).join('').trim();
			return label === ''
				? { ...group, label: group.default_label, label_source: 'default' }
				: { ...group, label, label_source: 'host' };
		});
		const updated: TriageSnapshot = { ...snapshot, groups };
		this.#deps.store.update(TRIAGE_SESSION_KIND, triageId, updated);
		return { status: 'done', ...updated, ...(unknown.length > 0 ? { unknown_groups: unknown } : {}) };
	}

	async #run(
		githubRun: string | GithubRunRef | undefined,
		paths: readonly RelPath[],
		started: number,
		state: { async: boolean },
	): Promise<TriageSnapshot> {
		let sourceRef: TriageSourceRef;
		let collected: Collected;
		if (githubRun !== undefined) {
			const run = await this.#resolveRun(githubRun);
			sourceRef = { kind: 'github', run: `${run.owner}/${run.repo}#${run.runId}` };
			collected = await this.#readGithub(run);
		} else {
			sourceRef = { kind: 'local', paths: [...paths] };
			collected = await this.#readLocal(paths);
		}
		const snapshot = await this.#snapshot(sourceRef, collected);
		this.#deps.events?.event('triage_read', {
			source: sourceRef.kind,
			files: new Set(collected.results.map((r) => r.sourceFile)).size + snapshot.unparsed.length,
			unparsed: snapshot.unparsed.length,
			failed: snapshot.counts.failed,
			groups: snapshot.counts.groups,
			duration_ms: Math.max(0, this.#now() - started),
			async: state.async,
		});
		return snapshot;
	}

	async #readLocal(paths: readonly RelPath[]): Promise<Collected> {
		const collected: Collected = { results: [], unparsed: [], missing: [], skipped: [] };
		const byFramework: Record<Framework, RelPath[]> = { playwright: [], bruno: [] };
		if (paths.length > 0) {
			for (const path of paths) {
				const route = routeOf(path);
				if (route !== 'bruno') byFramework.playwright.push(path);
				if (route !== 'playwright') byFramework.bruno.push(path);
			}
		} else {
			const locations = this.#deps.context.resultsLocations;
			if (!locations.configured && locations.note !== undefined) collected.note = locations.note;
			byFramework.playwright.push(...locations.playwrightAllure);
			byFramework.bruno.push(...locations.bruno);
		}
		for (const reader of this.#deps.readers) {
			const locations = byFramework[reader.framework];
			if (locations.length === 0) continue;
			this.#add(collected, await reader.readLocations(locations));
		}
		return collected;
	}

	async #readGithub(run: GithubRunRef): Promise<Collected> {
		const source = this.#deps.artifacts;
		if (!source) throw new QaFault('INTERNAL', 'No GitHub artifact source is configured.');
		const fetched = await source.fetchRun({
			run,
			artifactNames: this.#deps.context.settings?.github_actions?.artifacts ?? [],
		});
		const entries: InMemoryEntry[] = fetched.artifacts.flatMap((artifact) =>
			artifact.entries.map((entry) => ({ ...entry, name: `${artifact.name}/${entry.name}` })),
		);
		const collected: Collected = { results: [], unparsed: [], missing: [], skipped: [...fetched.skipped] };
		for (const reader of this.#deps.readers) this.#add(collected, await reader.readEntries(entries));
		return collected;
	}

	#add(collected: Collected, outcome: ResultsReadOutcome): void {
		collected.results.push(...outcome.results);
		collected.unparsed.push(...outcome.unparsed);
		collected.missing.push(...outcome.missing);
	}

	async #resolveRun(input: string | GithubRunRef): Promise<GithubRunRef> {
		if (typeof input !== 'string') return input;
		const text = input.trim();
		const match = RUN_URL.exec(text) ?? OWNER_REPO_ID.exec(text);
		if (match) return { owner: match[1] as string, repo: match[2] as string, runId: Number(match[3]) };
		const bare = BARE_ID.exec(text);
		const repository = this.#deps.context.settings?.github_actions?.repository;
		if (bare && repository !== undefined) {
			const [owner, repo] = repository.split('/');
			if (owner && repo) return { owner, repo, runId: Number(bare[1]) };
		}
		if (this.#deps.resolveRun) return this.#deps.resolveRun(text);
		throw new QaFault(
			'GITHUB_RUN_NOT_FOUND',
			'not a GitHub Actions run: give a run URL, owner/repo#id, or an id with github_actions.repository configured',
			[{ kind: 'run', name: this.#redactor.redact(text.slice(0, 200)) }],
		);
	}

	async #snapshot(source: TriageSourceRef, collected: Collected): Promise<TriageSnapshot> {
		const results = dedupe(collected.results);
		const failed = results.filter((r) => FAILED.has(r.status));
		const scanned = failed.some((r) => caseLinkOf(r.tags) === undefined) ? await this.#scan() : [];
		const inputs = failed.map((result, index) => this.#groupInput(String(index), this.#link(result, scanned)));
		const ctx = this.#deps.context.testLocations;
		const testLocations = [ctx.playwright.location, ctx.bruno.location].filter((l): l is string => l !== undefined);
		const groups = groupFailures(inputs, { sha256: this.#deps.sha256, testLocations }).map(
			(group): TriageGroup => ({
				group_id: group.group_id,
				label: group.label,
				label_source: 'default',
				default_label: group.label,
				kind: group.kind,
				classes: group.classes,
				...(group.host === undefined ? {} : { host: group.host }),
				...(group.signature === undefined ? {} : { signature: group.signature }),
				results: group.results.map((r) => r.view),
			}),
		);
		const unparsed = uniqueSorted(collected.unparsed, (u) => u.path);
		const snapshot: Omit<TriageSnapshot, 'triage_id'> = {
			source,
			read_at: new Date(this.#now()).toISOString(),
			groups,
			unparsed,
			missing: uniqueSorted(collected.missing, (m) => m),
			skipped: collected.skipped,
			counts: { results: results.length, failed: inputs.length, groups: groups.length, unparsed: unparsed.length },
			...(collected.note === undefined ? {} : { results_note: collected.note }),
		};
		const triageId = this.#deps.store.put<TriageSnapshot | null>(TRIAGE_SESSION_KIND, null);
		const stored: TriageSnapshot = { triage_id: triageId, ...snapshot };
		this.#deps.store.update(TRIAGE_SESSION_KIND, triageId, stored);
		return stored;
	}

	/** Static scan of the effective test locations (never runs a test); a scanner that fails gives no links. */
	async #scan(): Promise<ScannedTest[]> {
		const out: ScannedTest[] = [];
		const ctx = this.#deps.context.testLocations;
		for (const scanner of this.#deps.scanners ?? []) {
			const location = ctx[scanner.framework].location;
			if (location === undefined) continue;
			try {
				out.push(...(await scanner.scanTests([location])).tests);
			} catch {
				// Case links are optional evidence: the triage goes on without them.
			}
		}
		return out;
	}

	/** Adds the scanned case link and the root-relative Bruno request file to a result that has no tag link. */
	#link(result: TestResult, scanned: readonly ScannedTest[]): TestResult {
		if (caseLinkOf(result.tags) !== undefined || scanned.length === 0) return result;
		const location = this.#deps.context.testLocations[result.framework].location;
		const candidates = new Set([result.testPath]);
		if (location !== undefined) candidates.add(`${location.replace(/\/+$/, '')}/${result.testPath}`);
		const match = scanned.find(
			(t) =>
				t.framework === result.framework &&
				candidates.has(t.path) &&
				(result.framework === 'bruno' || t.title === result.title),
		);
		if (!match) return result;
		return {
			...result,
			testPath: match.path,
			tags: [...result.tags, ...match.caseLinks],
		};
	}

	/** Masks the result (D10) and maps it to the D08 input, so the signature is computed over redacted text. */
	#groupInput(id: string, result: TestResult): GroupInput {
		const r = this.#redactor;
		const message = r.redact(result.message ?? '') || NO_MESSAGE;
		const traceFrame = result.traceFrame === undefined ? undefined : r.redact(result.traceFrame);
		const failingCheck = result.failingCheck === undefined ? undefined : r.redact(result.failingCheck);
		const title = r.redact(result.title);
		const caseLink = caseLinkOf(result.tags);
		const view: TriageResult = {
			test: `${result.testPath} > ${title}`,
			framework: result.framework,
			test_path: result.testPath,
			title,
			status: result.status,
			...(caseLink === undefined ? {} : { case_link: caseLink }),
			source_file: result.sourceFile,
			evidence: {
				message: r.redactEvidence(result.message ?? '') || NO_MESSAGE,
				...(traceFrame === undefined ? {} : { trace_frame: traceFrame }),
				...(failingCheck === undefined ? {} : { failing_check: failingCheck }),
				attachments: result.attachments.map((a) => r.redactValue({ ...a })),
			},
		};
		if (result.framework === 'bruno') {
			return {
				id,
				framework: 'bruno',
				message,
				requestFile: result.testPath,
				...(failingCheck === undefined ? {} : { assertion: failingCheck }),
				view,
			};
		}
		return {
			id,
			framework: 'playwright',
			message,
			testPath: result.testPath,
			...(traceFrame === undefined ? {} : { stack: traceFrame }),
			view,
		};
	}
}
