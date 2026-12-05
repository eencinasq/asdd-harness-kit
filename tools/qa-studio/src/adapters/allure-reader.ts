/**
 * AD02 Allure results reader (design §2 P03/AD02, §9; ADR-005; REQ-004 c1, c7; REQ-005 c1, c2; REQ-006 c8).
 *
 * Reads Playwright `*-result.json` files written by `allure-playwright`, from project folders (through the P01
 * `ProjectFs`, so every read stays inside the root) or from in-memory GitHub artifact entries.
 *
 * - Only these keys are read (the keys present in the committed fixtures): `name`, `status`, `statusDetails.message`
 *   (first line), the first `at ...` frame of `statusDetails.trace`, `labels` named `tag`, `fullName`, `stop`, and the
 *   `name` and `type` of each top-level attachment. Steps, parameters, other labels and attachment files are never read.
 * - Each file costs one capped `readBytes` (no per-file stat); it is size-capped before `JSON.parse`; the few keys are copied out right after parsing so the parsed tree
 *   is dropped at once (early key extraction). At most {@link ALLURE_PARSE_CONCURRENCY} files are in flight.
 * - A file that cannot be read or parsed goes to `unparsed` by path; the rest is read (REQ-004 c7).
 * - Messages and trace frames are masked through D10 before they leave the adapter (REQ-006 c8).
 * - The newest result per (test path, title) wins by `stop` (REQ-005 c1).
 */
import { QaFault } from '../domain/errors.ts';
import { createRedactor, type Redactor } from '../domain/redaction.ts';
import type {
	AttachmentRef,
	InMemoryEntry,
	ProjectFs,
	RelPath,
	ResultsReader,
	ResultsReadOutcome,
	TestResult,
	TestResultStatus,
	UnreadableFile,
} from '../ports/index.ts';

/**
 * Maximum number of result files read and parsed at the same time (design §9). 128 rather than 32 because
 * on-access antivirus scanning makes each file open slow while CPU stays low, so more opens in flight hide that
 * latency (TL decision sess-qa-studio-438).
 */
export const ALLURE_PARSE_CONCURRENCY = 128;

/** Default size cap of one result file, in bytes. Larger files are named in `unparsed` as `too large`. */
export const DEFAULT_MAX_RESULT_BYTES = 5 * 1024 * 1024;

/** File name suffix of an Allure test result. */
export const ALLURE_RESULT_SUFFIX = '-result.json';

export interface AllureReaderOptions {
	/** D10 redactor for messages and trace frames; defaults to one without environment values. */
	readonly redactor?: Redactor;
	/**
	 * The Playwright `testDir` relative to the project root (e.g. `tests/e2e`). Allure `fullName` is relative to it, so
	 * when it is given `testPath` becomes root-relative.
	 */
	readonly testDir?: RelPath;
	readonly maxResultBytes?: number;
	readonly concurrency?: number;
}

const STATUSES: ReadonlySet<string> = new Set(['passed', 'failed', 'broken', 'skipped']);
const ESC = String.fromCharCode(27);
const ANSI = new RegExp(`${ESC}\\[[0-9;?]*[ -/]*[@-~]`, 'g');
const FRAME = /^\s*at\s/;

type Parsed = { readonly result: TestResult } | { readonly unparsed: UnreadableFile };

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function str(value: unknown): string | undefined {
	return typeof value === 'string' ? value : undefined;
}

function firstLine(text: string): string {
	return (text.replace(ANSI, '').split(/\r?\n/)[0] ?? '').trimEnd();
}

function firstFrame(trace: string): string | undefined {
	const line = trace
		.replace(ANSI, '')
		.split(/\r?\n/)
		.find((l) => FRAME.test(l));
	return line?.trim();
}

function normalizeDir(dir: RelPath | undefined): string {
	if (dir === undefined) return '';
	return dir
		.replace(/\\/g, '/')
		.split('/')
		.filter((s) => s !== '' && s !== '.')
		.join('/');
}

/** True for the P01 fault of a read over its size cap (AD01 names the path with a `too large` detail). */
function isTooLarge(error: unknown): boolean {
	return error instanceof QaFault && error.named.some((item) => item.detail?.startsWith('too large') === true);
}

function isResultName(name: string): boolean {
	return name.endsWith(ALLURE_RESULT_SUFFIX);
}

function joinPath(dir: string, name: string): string {
	return dir === '' ? name : `${dir}/${name}`;
}

/** Maps `items` through `fn` with at most `limit` calls in flight; `out[i]` is always `fn(items[i])`, whatever order they finish in. Exported for its spec. */
export async function mapCapped<T, R>(items: readonly T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
	const out = new Array<R>(items.length);
	let next = 0;
	const worker = async (): Promise<void> => {
		while (next < items.length) {
			const index = next;
			next += 1;
			out[index] = await fn(items[index] as T);
		}
	};
	await Promise.all(Array.from({ length: Math.min(Math.max(1, limit), items.length) }, worker));
	return out;
}

export class AllureResultsReader implements ResultsReader {
	readonly framework = 'playwright' as const;
	readonly #fs: ProjectFs;
	readonly #redactor: Redactor;
	readonly #testDir: string;
	readonly #maxBytes: number;
	readonly #concurrency: number;

	constructor(fs: ProjectFs, options: AllureReaderOptions = {}) {
		this.#fs = fs;
		this.#redactor = options.redactor ?? createRedactor();
		this.#testDir = normalizeDir(options.testDir);
		this.#maxBytes = options.maxResultBytes ?? DEFAULT_MAX_RESULT_BYTES;
		this.#concurrency = options.concurrency ?? ALLURE_PARSE_CONCURRENCY;
	}

	async readLocations(locations: readonly RelPath[]): Promise<ResultsReadOutcome> {
		const missing: RelPath[] = [];
		const files: RelPath[] = [];
		for (const location of locations) {
			const st = await this.#fs.stat(location);
			if (st === null || st.kind === 'other') {
				missing.push(location);
			} else if (st.kind === 'file') {
				if (isResultName(location)) files.push(location);
			} else {
				const dir = location.replace(/\/+$/, '');
				for (const name of await this.#fs.list(dir)) {
					if (isResultName(name)) files.push(joinPath(dir, name));
				}
			}
		}
		const parsed = await mapCapped([...new Set(files)], this.#concurrency, (path) => this.#readFile(path));
		return this.#outcome(parsed, missing);
	}

	async readEntries(entries: readonly InMemoryEntry[]): Promise<ResultsReadOutcome> {
		const owned = entries.filter((e) => isResultName(e.name));
		const parsed = await mapCapped(owned, this.#concurrency, async (e) => this.#parse(e.name, e.bytes));
		return this.#outcome(parsed, []);
	}

	/** One capped read per file: the cap is enforced by P01 on the open file, so no separate stat is made (design §9). */
	async #readFile(path: RelPath): Promise<Parsed> {
		let bytes: Uint8Array;
		try {
			bytes = await this.#fs.readBytes(path, this.#maxBytes);
		} catch (error) {
			return { unparsed: { path, reason: isTooLarge(error) ? 'too large' : 'unreadable' } };
		}
		return this.#parse(path, bytes);
	}

	#parse(source: string, bytes: Uint8Array): Parsed {
		if (bytes.byteLength > this.#maxBytes) return { unparsed: { path: source, reason: 'too large' } };
		let doc: unknown;
		try {
			doc = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
		} catch {
			return { unparsed: { path: source, reason: 'invalid JSON' } };
		}
		const result = this.#extract(source, doc);
		return result === undefined ? { unparsed: { path: source, reason: 'not an Allure result' } } : { result };
	}

	/** Copies the allowed keys out of the parsed document; nothing else is kept (early key extraction). */
	#extract(source: string, doc: unknown): TestResult | undefined {
		if (!isRecord(doc)) return undefined;
		const title = str(doc.name);
		if (title === undefined) return undefined;
		const rawStatus = str(doc.status);
		const status: TestResultStatus =
			rawStatus !== undefined && STATUSES.has(rawStatus) ? (rawStatus as TestResultStatus) : 'unknown';
		const fullName = str(doc.fullName);
		const file = fullName?.replace(/:\d+(?::\d+)?$/, '') ?? '';
		const testPath = file === '' ? '' : joinPath(this.#testDir, file);

		const details = isRecord(doc.statusDetails) ? doc.statusDetails : {};
		const rawMessage = str(details.message);
		const message = rawMessage === undefined ? undefined : this.#redactor.redact(firstLine(rawMessage));
		const rawTrace = str(details.trace);
		const frame = rawTrace === undefined ? undefined : firstFrame(rawTrace);
		const traceFrame = frame === undefined ? undefined : this.#redactor.redact(frame);

		const tags: string[] = [];
		if (Array.isArray(doc.labels)) {
			for (const label of doc.labels) {
				if (isRecord(label) && label.name === 'tag' && typeof label.value === 'string') tags.push(label.value);
			}
		}
		const attachments: AttachmentRef[] = [];
		if (Array.isArray(doc.attachments)) {
			for (const att of doc.attachments) {
				if (!isRecord(att) || typeof att.name !== 'string') continue;
				const type = str(att.type);
				attachments.push(type === undefined ? { name: att.name } : { name: att.name, type });
			}
		}
		const stop = typeof doc.stop === 'number' && Number.isFinite(doc.stop) ? doc.stop : undefined;

		return {
			framework: 'playwright',
			format: 'allure',
			sourceFile: source,
			testPath,
			title,
			...(fullName === undefined ? {} : { fullName }),
			status,
			...(message === undefined || message === '' ? {} : { message }),
			...(traceFrame === undefined ? {} : { traceFrame }),
			tags,
			...(stop === undefined ? {} : { timeMs: stop }),
			timeSource: stop === undefined ? 'none' : 'stop',
			attachments,
		};
	}

	/** Newest per (testPath, title) by `stop` (ties: the later source name), sorted; unparsed sorted by path. */
	#outcome(parsed: readonly Parsed[], missing: readonly RelPath[]): ResultsReadOutcome {
		const newest = new Map<string, TestResult>();
		const unparsed: UnreadableFile[] = [];
		for (const item of parsed) {
			if ('unparsed' in item) {
				unparsed.push(item.unparsed);
				continue;
			}
			const r = item.result;
			const key = `${r.testPath}\u001f${r.title}`;
			const prev = newest.get(key);
			const rt = r.timeMs ?? Number.NEGATIVE_INFINITY;
			const pt = prev?.timeMs ?? Number.NEGATIVE_INFINITY;
			if (prev === undefined || rt > pt || (rt === pt && r.sourceFile > prev.sourceFile)) newest.set(key, r);
		}
		const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
		const results = [...newest.values()].sort(
			(a, b) => cmp(a.testPath, b.testPath) || cmp(a.title, b.title) || cmp(a.sourceFile, b.sourceFile),
		);
		unparsed.sort((a, b) => cmp(a.path, b.path));
		return { results, unparsed, missing: [...missing] };
	}
}
