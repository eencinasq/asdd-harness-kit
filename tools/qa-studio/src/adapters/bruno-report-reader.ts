/**
 * AD03 Bruno report reader (design §2 P03/AD03, §7 SEC-09; REQ-004 c1, c7; REQ-005 c1; REQ-006 c8; ADR-005).
 *
 * Implements `ResultsReader` for the Bruno CLI JSON report (`--reporter-json`) and JUnit report (`--reporter-junit`).
 *
 * - Only allow-listed keys are copied: the request file, the request name, the assertion and test names, their status
 *   and error messages. Request and response bodies, headers, URLs and host names are never copied, so they cannot
 *   reach the output (REQ-006 c8).
 * - Messages and failing checks are first lines masked through D10 (`src/domain/redaction.ts`).
 * - `failingCheck` is the failing assertion (`res.status eq 401`) or test name, or `request` for a transport error
 *   (ADR-005 location). One result per request: JSON per request result, JUnit per test suite.
 * - JSON goes through a size-capped `JSON.parse`; XML through fast-xml-parser after validation, with entity
 *   processing disabled. A file that cannot be parsed is named in `unparsed` and the rest is read (REQ-004 c7).
 * - The result time is the report's mtime (REQ-005 c1: newest by report mtime).
 */
import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { QaFault } from '../domain/errors.ts';
import { createRedactor, type Redactor } from '../domain/redaction.ts';
import type {
	InMemoryEntry,
	ProjectFs,
	RelPath,
	ResultFormat,
	ResultsReader,
	ResultsReadOutcome,
	TestResult,
	TestResultStatus,
	UnreadableFile,
} from '../ports/index.ts';

/** Default size cap of one report, in bytes (design §7: 10 MB per artifact entry). */
export const BRUNO_REPORT_MAX_BYTES = 10 * 1024 * 1024;

/** Report suffixes looked for inside a configured folder. */
const REPORT_SUFFIXES = ['.json', '.xml'] as const;
/** Folder walk limits. */
const WALK_MAX_DEPTH = 1;
const WALK_MAX_FILES = 500;

/** Allure file names that a Bruno reader never owns. */
const ALLURE_NAME = /-(result|container|attachment)\.json$/;

/** `failingCheck` of a transport error (ADR-005). */
export const TRANSPORT_CHECK = 'request';

export interface BrunoReportReaderOptions {
	/** D10 redactor for messages; defaults to one without environment values (the caller should inject its own). */
	readonly redactor?: Redactor;
	/** Size cap per report in bytes. */
	readonly maxBytes?: number;
}

/** How strict a source is: a configured report file must be Bruno; a file found in a folder or an artifact may not. */
type Strictness = 'strict' | 'lenient';

interface Source {
	readonly name: string;
	readonly bytes: Uint8Array;
	readonly mtimeMs?: number;
}

/** Parse outcome of one report: results, a reason it cannot be read, or not owned by this reader. */
type ParsedReport =
	| { readonly kind: 'results'; readonly results: readonly TestResult[] }
	| { readonly kind: 'unparsed'; readonly reason: string }
	| { readonly kind: 'ignored' };

interface Check {
	readonly status: TestResultStatus;
	readonly failingCheck?: string;
	readonly message?: string;
}

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
	typeof value === 'object' && value !== null && !Array.isArray(value);
const str = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);
const firstLine = (text: string): string => text.split(/\r?\n/, 1)[0]?.trim() ?? '';

function formatOf(name: string): ResultFormat | undefined {
	const lower = name.toLowerCase();
	if (lower.endsWith('.xml')) return 'bruno_junit';
	if (lower.endsWith('.json') && !ALLURE_NAME.test(lower)) return 'bruno_json';
	return undefined;
}

/** The request file of a Bruno request name: `session` → `session.bru`. */
function requestFile(name: string): string {
	return name.endsWith('.bru') ? name : `${name}.bru`;
}

/** The five predefined XML entities and character references, decoded without any expansion of declared entities. */
function decodeXmlText(text: string): string {
	return text.replace(/&(lt|gt|quot|apos|amp|#\d+|#x[0-9a-fA-F]+);/g, (match, ref: string) => {
		switch (ref) {
			case 'lt':
				return '<';
			case 'gt':
				return '>';
			case 'quot':
				return '"';
			case 'apos':
				return "'";
			case 'amp':
				return '&';
			default: {
				const code = ref.startsWith('#x') ? Number.parseInt(ref.slice(2), 16) : Number.parseInt(ref.slice(1), 10);
				return Number.isFinite(code) && code <= 0x10ffff ? String.fromCodePoint(code) : match;
			}
		}
	});
}

const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : value === undefined ? [] : [value]);

export class BrunoReportReader implements ResultsReader {
	readonly framework = 'bruno' as const;
	readonly #fs: ProjectFs;
	readonly #redactor: Redactor;
	readonly #maxBytes: number;
	readonly #xml = new XMLParser({
		ignoreAttributes: false,
		attributeNamePrefix: '@_',
		processEntities: false,
		htmlEntities: false,
		parseTagValue: false,
		parseAttributeValue: false,
		ignoreDeclaration: true,
		ignorePiTags: true,
		isArray: (name) => ['testsuite', 'testcase', 'failure', 'error', 'skipped'].includes(name),
	});

	constructor(fs: ProjectFs, options: BrunoReportReaderOptions = {}) {
		this.#fs = fs;
		this.#redactor = options.redactor ?? createRedactor();
		this.#maxBytes = options.maxBytes ?? BRUNO_REPORT_MAX_BYTES;
	}

	async readLocations(locations: readonly RelPath[]): Promise<ResultsReadOutcome> {
		const results: TestResult[] = [];
		const unparsed: UnreadableFile[] = [];
		const missing: RelPath[] = [];
		for (const location of locations) {
			const st = await this.#fs.stat(location);
			if (st === null) {
				missing.push(location);
				continue;
			}
			if (st.kind === 'directory') {
				const walk = await this.#fs.walk(location, {
					suffixes: REPORT_SUFFIXES,
					maxDepth: WALK_MAX_DEPTH,
					maxFiles: WALK_MAX_FILES,
				});
				for (const file of walk.files) await this.#readFile(file, 'lenient', results, unparsed);
				continue;
			}
			await this.#readFile(location, 'strict', results, unparsed);
		}
		return { results, unparsed, missing };
	}

	async readEntries(entries: readonly InMemoryEntry[]): Promise<ResultsReadOutcome> {
		const results: TestResult[] = [];
		const unparsed: UnreadableFile[] = [];
		for (const entry of entries) {
			if (formatOf(entry.name) === undefined) continue;
			if (entry.bytes.byteLength > this.#maxBytes) {
				unparsed.push({ path: entry.name, reason: 'too large' });
				continue;
			}
			this.#collect(this.#parse(entry, 'lenient'), entry.name, results, unparsed);
		}
		return { results, unparsed, missing: [] };
	}

	async #readFile(path: RelPath, strictness: Strictness, results: TestResult[], unparsed: UnreadableFile[]) {
		if (formatOf(path) === undefined) {
			if (strictness === 'strict') unparsed.push({ path, reason: 'not a Bruno report' });
			return;
		}
		const st = await this.#fs.stat(path);
		if (st === null || st.kind !== 'file') {
			unparsed.push({ path, reason: 'not a file' });
			return;
		}
		if (st.size > this.#maxBytes) {
			unparsed.push({ path, reason: 'too large' });
			return;
		}
		let bytes: Uint8Array;
		try {
			bytes = await this.#fs.readBytes(path, this.#maxBytes);
		} catch (error) {
			if (!(error instanceof QaFault)) throw error;
			const tooLarge = error.named.some((item) => item.detail?.startsWith('too large'));
			unparsed.push({ path, reason: tooLarge ? 'too large' : 'unreadable' });
			return;
		}
		this.#collect(this.#parse({ name: path, bytes, mtimeMs: st.mtimeMs }, strictness), path, results, unparsed);
	}

	#collect(parsed: ParsedReport, name: string, results: TestResult[], unparsed: UnreadableFile[]): void {
		if (parsed.kind === 'results') results.push(...parsed.results);
		else if (parsed.kind === 'unparsed') unparsed.push({ path: name, reason: parsed.reason });
	}

	#parse(source: Source, strictness: Strictness): ParsedReport {
		const format = formatOf(source.name);
		if (format === undefined) return { kind: 'ignored' };
		let text: string;
		try {
			text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(source.bytes);
		} catch {
			return { kind: 'unparsed', reason: 'not UTF-8' };
		}
		const parsed = format === 'bruno_json' ? this.#parseJson(source, text) : this.#parseJunit(source, text);
		if (parsed.kind === 'unparsed' && parsed.reason === 'not a Bruno report' && strictness === 'lenient') {
			return { kind: 'ignored' };
		}
		return parsed;
	}

	#parseJson(source: Source, text: string): ParsedReport {
		let doc: unknown;
		try {
			doc = JSON.parse(text);
		} catch {
			return { kind: 'unparsed', reason: 'invalid JSON' };
		}
		// The CLI writes one entry per iteration; a single iteration object is accepted too.
		const iterations = Array.isArray(doc) ? doc : [doc];
		if (iterations.length === 0 || !iterations.every((it) => isObject(it) && Array.isArray(it.results))) {
			return { kind: 'unparsed', reason: 'not a Bruno report' };
		}
		const results: TestResult[] = [];
		for (const iteration of iterations as Json[]) {
			for (const item of iteration.results as unknown[]) {
				if (!isObject(item)) continue;
				const filename = isObject(item.test) ? str(item.test.filename) : undefined;
				const suite = str(item.suitename);
				const title = suite ?? filename?.replace(/\.bru$/, '');
				if (title === undefined) continue;
				results.push(this.#result(source, 'bruno_json', filename ?? requestFile(title), title, jsonCheck(item)));
			}
		}
		return { kind: 'results', results };
	}

	#parseJunit(source: Source, text: string): ParsedReport {
		if (XMLValidator.validate(text) !== true) return { kind: 'unparsed', reason: 'invalid XML' };
		let doc: unknown;
		try {
			doc = this.#xml.parse(text);
		} catch {
			return { kind: 'unparsed', reason: 'invalid XML' };
		}
		if (!isObject(doc)) return { kind: 'unparsed', reason: 'not a Bruno report' };
		const root = isObject(doc.testsuites) ? doc.testsuites : doc;
		if (!('testsuite' in root)) return { kind: 'unparsed', reason: 'not a Bruno report' };
		const results: TestResult[] = [];
		for (const suite of asArray(root.testsuite)) {
			if (!isObject(suite)) continue;
			const name = str(suite['@_name']);
			if (name === undefined) continue;
			const title = decodeXmlText(name);
			results.push(this.#result(source, 'bruno_junit', requestFile(title), title, junitCheck(suite)));
		}
		return { kind: 'results', results };
	}

	#result(source: Source, format: ResultFormat, testPath: string, title: string, check: Check): TestResult {
		const message = check.message === undefined ? undefined : this.#redactor.redact(firstLine(check.message));
		const failingCheck = check.failingCheck === undefined ? undefined : this.#redactor.redact(check.failingCheck);
		return {
			framework: 'bruno',
			format,
			sourceFile: source.name,
			testPath,
			title,
			status: check.status,
			...(message ? { message } : {}),
			...(failingCheck ? { failingCheck } : {}),
			tags: [],
			...(source.mtimeMs === undefined ? {} : { timeMs: source.mtimeMs }),
			timeSource: source.mtimeMs === undefined ? 'none' : 'mtime',
			attachments: [],
		};
	}
}

/** Status of one Bruno JSON request result: transport error, then the first failing assertion, then failing test. */
function jsonCheck(item: Json): Check {
	const error = str(item.error);
	if (error !== undefined && error.trim() !== '') {
		return { status: 'failed', failingCheck: TRANSPORT_CHECK, message: error };
	}
	for (const a of asArray(item.assertionResults)) {
		if (!isObject(a) || a.status !== 'fail') continue;
		const check = [str(a.lhsExpr), str(a.rhsExpr)].filter((s) => s !== undefined && s !== '').join(' ');
		return { status: 'failed', failingCheck: check || undefined, message: str(a.error) };
	}
	for (const t of asArray(item.testResults)) {
		if (!isObject(t) || t.status !== 'fail') continue;
		return { status: 'failed', failingCheck: str(t.description), message: str(t.error) };
	}
	return { status: 'passed' };
}

/** Text of a JUnit `<failure>`/`<error>` element: its `message` attribute, else its text. */
function elementMessage(element: unknown): string | undefined {
	if (typeof element === 'string') return decodeXmlText(element);
	if (!isObject(element)) return undefined;
	const message = str(element['@_message']) ?? str(element['#text']);
	return message === undefined ? undefined : decodeXmlText(message);
}

/** Status of one JUnit test suite (one Bruno request): the first failing test case names the check. */
function junitCheck(suite: Json): Check {
	const cases = asArray(suite.testcase).filter(isObject);
	for (const tc of cases) {
		const failures = asArray(tc.failure);
		const errors = asArray(tc.error);
		if (failures.length === 0 && errors.length === 0 && tc['@_status'] !== 'fail') continue;
		const name = str(tc['@_name']);
		if (failures.length > 0 || errors.length === 0) {
			return {
				status: 'failed',
				failingCheck: name === undefined ? undefined : decodeXmlText(name),
				message: elementMessage(failures[0]),
			};
		}
		// An `<error>` without a `<failure>` is a request that did not complete (transport error).
		return { status: 'failed', failingCheck: TRANSPORT_CHECK, message: elementMessage(errors[0]) };
	}
	if (cases.length > 0 && cases.every((tc) => asArray(tc.skipped).length > 0)) return { status: 'skipped' };
	return { status: 'passed' };
}
