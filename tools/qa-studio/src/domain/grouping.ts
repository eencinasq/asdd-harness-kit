/**
 * D08 failure signature and grouping (ADR-005; REQ-004 c1, c15, c17, c18). Pure domain module: no I/O, no `node:`
 * imports. The SHA-256 function is injected because src/domain may not import node:crypto.
 *
 * Inputs are already redacted: the triage service applies D10 (ADR-006) before it calls this module.
 */
import { QaFault } from './errors.ts';

/** Ordered failure classes (ADR-005 decision 2). */
export const FAILURE_CLASSES = [
	'timeout',
	'assertion',
	'locator',
	'connection_refused',
	'dns',
	'tls',
	'navigation_timeout',
	'http_5xx',
	'http_4xx',
	'other',
] as const;

export type FailureClass = (typeof FAILURE_CLASSES)[number];

/** Connection-level classes whose failures merge per host (REQ-004 c18). */
export const CONNECTION_CLASSES: readonly FailureClass[] = [
	'connection_refused',
	'dns',
	'tls',
	'navigation_timeout',
	'http_5xx',
];

interface FailedResultBase {
	/** Stable key of the result inside one triage read; the caller's own identifier. */
	readonly id: string;
	/** The error message as the report holds it, already redacted (D10). */
	readonly message: string;
}

/** A failed Playwright result. `stack` is the trace text (one or more frames); `testPath` is the fallback location. */
export interface FailedPlaywrightResult extends FailedResultBase {
	readonly framework: 'playwright';
	readonly testPath: string;
	readonly stack?: string;
}

/** A failed Bruno result. `assertion` is the failing assertion or test name; absent for transport errors. */
export interface FailedBrunoResult extends FailedResultBase {
	readonly framework: 'bruno';
	readonly requestFile: string;
	readonly assertion?: string;
}

/** The minimal normalized failed-result input the grouping needs. Result readers map to it. */
export type FailedResultInput = FailedPlaywrightResult | FailedBrunoResult;

/** Hex digest of SHA-256 over the UTF-8 text (injected, e.g. node:crypto in an adapter). */
export type Sha256Hex = (text: string) => string;

export interface GroupingOptions {
	readonly sha256: Sha256Hex;
	/** Test locations relative to the project root (e.g. `tests`, `e2e`), used for Playwright stack frames. */
	readonly testLocations: readonly string[];
}

export interface FailureSignature {
	readonly failure_class: FailureClass;
	readonly message: string;
	readonly location: string;
}

export interface FailureGroup<R extends FailedResultInput = FailedResultInput> {
	readonly group_id: string;
	/** `signature`: equal signatures (c17); `host`: connection failures merged on one host (c18). */
	readonly kind: 'signature' | 'host';
	/** Default label: `<class> at <location>`, or `<class> on <host>` (`connection failure on <host>` when mixed). */
	readonly label: string;
	/** Distinct classes of the members, sorted. */
	readonly classes: readonly FailureClass[];
	readonly host?: string;
	readonly signature?: FailureSignature;
	/** Members in input order. */
	readonly results: readonly R[];
}

const ESC = String.fromCharCode(27);
const ANSI = new RegExp(`${ESC}\\[[0-9;?]*[ -/]*[@-~]`, 'g');
const QUERY = /(?<=[\w/.~%-])\?[^\s"'`<>()[\]{}#]+/g;
const ISO_TS = /\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:[.,]\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?/g;
const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
/** 8+ hex characters with at least one letter and one digit (pure digits are numbers; pure letters are words). */
const HEX_ID = /\b(?=[0-9a-f]*[a-f])(?=[0-9a-f]*\d)[0-9a-f]{8,}\b/gi;
const NUMBER = /\d+(?:\.\d+)?/g;

function stripAnsi(text: string): string {
	return text.replace(ANSI, '');
}

/** REQ-004 c17: first line of the message with dynamic values replaced by fixed placeholders. */
export function normalizeFirstLine(message: string): string {
	const first = (stripAnsi(message).split(/\r?\n/)[0] ?? '').trim();
	return first
		.replace(QUERY, '?<q>')
		.replace(ISO_TS, '<ts>')
		.replace(UUID, '<uuid>')
		.replace(HEX_ID, '<hex>')
		.replace(NUMBER, '<n>');
}

const STATUS_PREFIX = String.raw`\b(?:status(?:\s*code)?|HTTP(?:\/\d(?:\.\d)?)?)\s*[:=]?\s*`;

/** Ordered rules: the first match wins (ADR-005 decision 2). */
const CLASS_RULES: ReadonlyArray<readonly [FailureClass, RegExp]> = [
	['tls', /ERR_CERT|ERR_SSL|\bSSL\b|\bTLS\b|certificate|UNABLE_TO_VERIFY|DEPTH_ZERO_SELF_SIGNED|CERT_HAS_EXPIRED/i],
	['dns', /ENOTFOUND|EAI_AGAIN|ERR_NAME_NOT_RESOLVED|getaddrinfo/i],
	['connection_refused', /ECONNREFUSED|ERR_CONNECTION_REFUSED|connection refused/i],
	[
		'navigation_timeout',
		/\b(?:page|frame)\.(?:goto|reload|goBack|goForward|waitForURL|waitForNavigation):\s*Timeout|navigation timeout|ERR_TIMED_OUT/i,
	],
	[
		'http_5xx',
		new RegExp(
			`${STATUS_PREFIX}5\\d\\d\\b|\\b5\\d\\d\\s+(?:Internal Server Error|Not Implemented|Bad Gateway|Service Unavailable|Gateway Time-?out)\\b`,
			'i',
		),
	],
	[
		'http_4xx',
		new RegExp(
			`${STATUS_PREFIX}4\\d\\d\\b|\\b4\\d\\d\\s+(?:Bad Request|Unauthorized|Forbidden|Not Found|Conflict|Too Many Requests)\\b`,
			'i',
		),
	],
	[
		'assertion',
		/\bexpect\(|AssertionError|\bexpected\b.*\b(?:to|received)\b|\bto(?:Be|Equal|Have|Contain|Match)\w*\(/i,
	],
	[
		'locator',
		/\blocator\b|\bgetBy\w+\(|waiting for (?:selector|locator)|strict mode violation|element is not (?:visible|attached|enabled|stable)/i,
	],
	['timeout', /\btime(?:d)?\s?out\b|ETIMEDOUT/i],
];

/** REQ-004 c17: the failure class is a function of the message alone. */
export function classifyFailure(message: string): FailureClass {
	const text = stripAnsi(message);
	for (const [failureClass, rule] of CLASS_RULES) {
		if (rule.test(text)) return failureClass;
	}
	return 'other';
}

const ERRNO_HOST = /\b(?:ECONNREFUSED|ENOTFOUND|EAI_AGAIN|ECONNRESET|ETIMEDOUT)\s+([A-Za-z0-9.\-[\]:]+)/;
const URL_HOST = /\b[a-z][a-z0-9+.-]*:\/\/(?:[^@\s/]*@)?([^\s/?#"'`<>]+)/i;

/** REQ-004 c18: the host the message names (`host` or `host:port`, lower-cased), or undefined. */
export function hostOf(message: string): string | undefined {
	const text = stripAnsi(message);
	const raw = ERRNO_HOST.exec(text)?.[1] ?? URL_HOST.exec(text)?.[1];
	if (raw === undefined) return undefined;
	const host = raw.replace(/[.,;:]+$/, '').toLowerCase();
	return host === '' ? undefined : host;
}

interface Frame {
	readonly file: string;
	readonly line: string;
}

function parseFrame(line: string): Frame | undefined {
	const match = /\(([^()]+?):(\d+)(?::\d+)?\)\s*$/.exec(line) ?? /\bat\s+(\S+?):(\d+)(?::\d+)?\s*$/.exec(line);
	if (!match?.[1] || !match[2]) return undefined;
	const file = match[1].replace(/^file:\/\//, '').replace(/\\/g, '/');
	return { file, line: match[2] };
}

function segments(path: string): string[] {
	return path.split('/').filter((s) => s !== '' && s !== '.');
}

/** The file path from the test location on, when the file is inside one. */
function insideTestLocation(file: string, testLocations: readonly string[]): string | undefined {
	const parts = segments(file);
	for (let i = 0; i < parts.length; i += 1) {
		for (const location of testLocations) {
			const loc = segments(location.replace(/\\/g, '/'));
			if (loc.length === 0 || i + loc.length >= parts.length) continue;
			if (loc.every((s, k) => parts[i + k] === s)) return parts.slice(i).join('/');
		}
	}
	return undefined;
}

/** REQ-004 c17: Playwright `path:line` of the first frame inside a test location; Bruno `requestFile#assertion`. */
export function failingLocation(result: FailedResultInput, testLocations: readonly string[]): string {
	if (result.framework === 'bruno') {
		const assertion = result.assertion?.trim();
		return `${result.requestFile}#${assertion ? assertion : 'request'}`;
	}
	for (const line of stripAnsi(result.stack ?? '').split(/\r?\n/)) {
		const frame = parseFrame(line);
		if (!frame) continue;
		const path = insideTestLocation(frame.file, testLocations);
		if (path !== undefined) return `${path}:${frame.line}`;
	}
	return result.testPath;
}

/** REQ-004 c17: (class, normalized first line, location). */
export function failureSignature(
	result: FailedResultInput,
	options: Pick<GroupingOptions, 'testLocations'>,
): FailureSignature {
	return {
		failure_class: classifyFailure(result.message),
		message: normalizeFirstLine(result.message),
		location: failingLocation(result, options.testLocations),
	};
}

/** REQ-004 c1: `FG-` plus the first 8 hex characters of SHA-256 of the group key. */
export function groupId(key: string, sha256: Sha256Hex): string {
	const digest = sha256(key);
	if (!/^[0-9a-f]{8}/i.test(digest)) {
		throw new QaFault('INTERNAL', 'the injected sha256 function must return a hex digest');
	}
	return `FG-${digest.slice(0, 8).toLowerCase()}`;
}

const SEP = '\u001f';

interface Bucket<R extends FailedResultInput> {
	readonly key: string;
	readonly kind: 'signature' | 'host';
	readonly host?: string;
	readonly signature?: FailureSignature;
	readonly classes: Set<FailureClass>;
	readonly results: R[];
}

/**
 * Places each failed result in exactly one group (REQ-004 c1). Equal signatures share a group (c15, c17); connection
 * failures naming the same host merge whatever their location (c18, takes precedence). Groups are ordered by size
 * descending, then by `group_id`.
 */
export function groupFailures<R extends FailedResultInput>(
	results: readonly R[],
	options: GroupingOptions,
): FailureGroup<R>[] {
	const buckets = new Map<string, Bucket<R>>();
	for (const result of results) {
		const signature = failureSignature(result, options);
		const host = CONNECTION_CLASSES.includes(signature.failure_class) ? hostOf(result.message) : undefined;
		const key =
			host !== undefined
				? ['host', host].join(SEP)
				: ['sig', signature.failure_class, signature.message, signature.location].join(SEP);
		let bucket = buckets.get(key);
		if (!bucket) {
			bucket =
				host !== undefined
					? { key, kind: 'host', host, classes: new Set(), results: [] }
					: { key, kind: 'signature', signature, classes: new Set(), results: [] };
			buckets.set(key, bucket);
		}
		bucket.classes.add(signature.failure_class);
		bucket.results.push(result);
	}

	const groups: FailureGroup<R>[] = [];
	for (const bucket of buckets.values()) {
		const classes = [...bucket.classes].sort();
		const group_id = groupId(bucket.key, options.sha256);
		if (bucket.kind === 'host' && bucket.host !== undefined) {
			const what = classes.length === 1 ? classes[0] : 'connection failure';
			groups.push({
				group_id,
				kind: 'host',
				label: `${what} on ${bucket.host}`,
				classes,
				host: bucket.host,
				results: bucket.results,
			});
		} else if (bucket.signature) {
			groups.push({
				group_id,
				kind: 'signature',
				label: `${bucket.signature.failure_class} at ${bucket.signature.location}`,
				classes,
				signature: bucket.signature,
				results: bucket.results,
			});
		}
	}
	return groups.sort(
		(a, b) => b.results.length - a.results.length || (a.group_id < b.group_id ? -1 : a.group_id > b.group_id ? 1 : 0),
	);
}
