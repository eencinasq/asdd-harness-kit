/**
 * D06 content policy, host part (design §2 D06, §4.3, §7 "Hosts"; REQ-003 c8). Pure domain module: no I/O, no `node:`
 * imports. Static scanning only: submitted content is never evaluated (REQ-003 c11).
 *
 * - Absolute URL literals are extracted from Playwright content (`.goto(`, `request.*(`, `new URL(`, `baseURL:`) and
 *   from `.bru` content (the `url` of a request block, and URL values in `vars` blocks).
 * - Each one must match an environment allowlist entry by scheme, lower-case host and effective port.
 * - A URL built at runtime (template, `{{var}}`, `process.env`, another expression) cannot be checked statically: it is
 *   returned as a warning and never blocks (the host-side restriction of REQ-003 c13 covers execution).
 *
 * Credential literal detection is a separate module (`credential-literal.ts`).
 */

import { type NamedItem, QaRefusal } from './errors.ts';

/** One `environment_allowlist` entry of `qa/qa-studio.yaml` (design §4.3). */
export interface AllowlistEntry {
	/** `scheme://host[:port]`, scheme `http` or `https`, no path. */
	readonly origin: string;
	readonly source?: string;
	/** `false` marks an entry recorded by `init` that the engineer has not reviewed yet. Still effective. */
	readonly reviewed?: boolean;
}

/** A submitted file (path relative to the project root). */
export interface PolicyFile {
	readonly path: string;
	readonly content: string;
}

export type DynamicUrlReason = 'template' | 'process_env' | 'non_literal';

/** A URL-bearing place in submitted content: an absolute literal, or a value only known at runtime. */
export type UrlReference =
	| { readonly path: string; readonly line: number; readonly kind: 'literal'; readonly value: string }
	| {
			readonly path: string;
			readonly line: number;
			readonly kind: 'dynamic';
			readonly value: string;
			readonly reason: DynamicUrlReason;
	  };

export interface HostWarning {
	readonly path: string;
	readonly line: number;
	readonly reason: DynamicUrlReason | 'unreviewed_host';
	/** The runtime expression, or the unreviewed origin. */
	readonly expression: string;
}

export interface HostPolicyResult {
	/** Refused hosts, one per origin and file: `{ kind: 'host', name: origin, detail: 'path:line' }`. */
	readonly refused: readonly NamedItem[];
	readonly warnings: readonly HostWarning[];
}

const ABSOLUTE_URL = /^[a-z][a-z0-9+.-]*:\/\//i;
/** A prefix whose authority is complete (terminated by `/`, `?` or `#`) before the runtime part starts. */
const STATIC_AUTHORITY_PREFIX = /^[a-z][a-z0-9+.-]*:\/\/[^/?#]+[/?#]/i;
const MAX_EXPRESSION_LENGTH = 200;

/**
 * The normalized origin of an absolute URL: lower-case scheme and host, port omitted when it is the scheme's default.
 * `undefined` for a relative or unparseable URL.
 */
export function originOf(url: string): string | undefined {
	const trimmed = url.trim();
	if (!ABSOLUTE_URL.test(trimmed)) return undefined;
	let parsed: URL;
	try {
		parsed = new URL(trimmed);
	} catch {
		return undefined;
	}
	if (parsed.host === '') return undefined;
	return `${parsed.protocol.toLowerCase()}//${parsed.host.toLowerCase()}`;
}

function findEntry(url: string, allowlist: readonly AllowlistEntry[]): AllowlistEntry | undefined {
	const origin = originOf(url);
	if (origin === undefined) return undefined;
	return allowlist.find((entry) => originOf(entry.origin) === origin);
}

/** True when the URL's scheme, host and effective port equal those of an allowlist entry (design §4.3). */
export function matchesAllowlist(url: string, allowlist: readonly AllowlistEntry[]): boolean {
	return findEntry(url, allowlist) !== undefined;
}

/** Extracts the URL references of one file: `.bru` files by Bruno rules, every other file as Playwright content. */
export function extractUrlReferences(file: PolicyFile): UrlReference[] {
	return file.path.toLowerCase().endsWith('.bru') ? extractBruno(file) : extractPlaywright(file);
}

/** Checks every absolute URL literal against the allowlist. Never throws. */
export function checkHosts(files: readonly PolicyFile[], allowlist: readonly AllowlistEntry[]): HostPolicyResult {
	const refused: NamedItem[] = [];
	const warnings: HostWarning[] = [];
	for (const file of files) {
		const seenRefused = new Set<string>();
		const seenUnreviewed = new Set<string>();
		for (const ref of extractUrlReferences(file)) {
			if (ref.kind === 'dynamic') {
				warnings.push({ path: ref.path, line: ref.line, reason: ref.reason, expression: ref.value });
				continue;
			}
			const entry = findEntry(ref.value, allowlist);
			const origin = originOf(ref.value) ?? ref.value;
			if (entry === undefined) {
				if (seenRefused.has(origin)) continue;
				seenRefused.add(origin);
				refused.push({ kind: 'host', name: origin, detail: `${ref.path}:${ref.line}` });
			} else if (entry.reviewed === false && !seenUnreviewed.has(origin)) {
				seenUnreviewed.add(origin);
				warnings.push({ path: ref.path, line: ref.line, reason: 'unreviewed_host', expression: origin });
			}
		}
	}
	return { refused, warnings };
}

/**
 * REQ-003 c8: throws `QaRefusal('HOST_NOT_ALLOWED')` naming every refused host. Otherwise returns the warnings
 * (runtime-built URLs, unreviewed hosts), which do not block.
 */
export function assertHostsAllowed(
	files: readonly PolicyFile[],
	allowlist: readonly AllowlistEntry[],
): HostPolicyResult {
	const result = checkHosts(files, allowlist);
	if (result.refused.length > 0) {
		const hosts = [...new Set(result.refused.map((item) => item.name))].join(', ');
		throw new QaRefusal(
			'HOST_NOT_ALLOWED',
			`Host not in the environment allowlist of qa/qa-studio.yaml: ${hosts}`,
			result.refused,
		);
	}
	return result;
}

// ---------------------------------------------------------------------------------------------------------------
// Classification of a URL-bearing value
// ---------------------------------------------------------------------------------------------------------------

type Classified =
	| { readonly kind: 'literal'; readonly value: string }
	| { readonly kind: 'dynamic'; readonly reason: DynamicUrlReason }
	| { readonly kind: 'ignore' };

/** A value with a static prefix and a runtime part: checked when the prefix already fixes the origin. */
function classifyPartial(prefix: string, whole: string, templateReason: DynamicUrlReason): Classified {
	if (STATIC_AUTHORITY_PREFIX.test(prefix)) return { kind: 'literal', value: prefix };
	const head = prefix.trim();
	// A relative prefix (`/orders/${id}`) resolves against baseURL, which `init` allowlisted.
	if (head !== '' && !/^[a-z][a-z0-9+.-]*:/i.test(head)) return { kind: 'ignore' };
	if (whole.includes('process.env')) return { kind: 'dynamic', reason: 'process_env' };
	return { kind: 'dynamic', reason: templateReason };
}

function classifyText(value: string): Classified {
	return ABSOLUTE_URL.test(value.trim()) ? { kind: 'literal', value: value.trim() } : { kind: 'ignore' };
}

// ---------------------------------------------------------------------------------------------------------------
// Playwright (TypeScript / JavaScript) scanning
// ---------------------------------------------------------------------------------------------------------------

const CALL_SITE = /\.goto\s*\(|\brequest\.[A-Za-z_$][\w$]*\s*\(|\bnew\s+URL\s*\(/g;
const BASE_URL_PROPERTY = /\bbaseURL\s*:\s*/g;
const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

function lineAt(source: string, index: number): number {
	let line = 1;
	for (let i = 0; i < index && i < source.length; i++) if (source[i] === '\n') line++;
	return line;
}

/** Skips a quoted string starting at `start` (the quote). Returns the index after the closing quote. */
function skipQuoted(source: string, start: number): number {
	const quote = source[start];
	let i = start + 1;
	while (i < source.length) {
		const ch = source[i];
		if (ch === '\\') i += 2;
		else if (ch === quote || ch === '\n') return i + 1;
		else i++;
	}
	return i;
}

/** Skips a template literal starting at `start` (the backtick). Returns the index after the closing backtick. */
function skipTemplate(source: string, start: number): number {
	let i = start + 1;
	while (i < source.length) {
		const ch = source[i];
		if (ch === '\\') i += 2;
		else if (ch === '`') return i + 1;
		else if (ch === '$' && source[i + 1] === '{') i = readExpression(source, i + 2, '}').end + 1;
		else i++;
	}
	return i;
}

/** Reads an expression up to a top-level stop character (or an unmatched closer). */
function readExpression(source: string, start: number, stops: string): { text: string; end: number } {
	let depth = 0;
	let i = start;
	while (i < source.length) {
		const ch = source[i] as string;
		if (ch === "'" || ch === '"') {
			i = skipQuoted(source, i);
			continue;
		}
		if (ch === '`') {
			i = skipTemplate(source, i);
			continue;
		}
		if (depth === 0 && stops.includes(ch)) break;
		if (ch === '(' || ch === '[' || ch === '{') depth++;
		else if (ch === ')' || ch === ']' || ch === '}') {
			if (depth === 0) break;
			depth--;
		}
		i++;
	}
	return { text: source.slice(start, i).trim(), end: i };
}

function readArguments(source: string, start: number, max: number): string[] {
	const args: string[] = [];
	let i = start;
	while (args.length < max && i < source.length) {
		const expression = readExpression(source, i, ',)');
		if (expression.text === '') break;
		args.push(expression.text);
		i = expression.end;
		if (source[i] !== ',') break;
		i++;
	}
	return args;
}

/** The leading string literal of an expression: its static text, and whether a runtime part follows or is embedded. */
function leadingString(text: string): { value: string; partial: boolean; template: boolean } | undefined {
	const quote = text[0];
	if (quote === "'" || quote === '"') {
		const end = skipQuoted(text, 0);
		const value = text.slice(1, end - 1);
		const rest = text.slice(end).trim();
		return { value, partial: rest !== '', template: false };
	}
	if (quote === '`') {
		const end = skipTemplate(text, 0);
		const body = text.slice(1, end - 1);
		const interpolation = body.indexOf('${');
		const rest = text.slice(end).trim();
		if (interpolation < 0) return { value: body, partial: rest !== '', template: false };
		return { value: body.slice(0, interpolation), partial: true, template: true };
	}
	return undefined;
}

function classifyExpression(text: string, source: string, depth = 0): Classified {
	if (text === '' || text.startsWith('{')) return { kind: 'ignore' };
	const literal = leadingString(text);
	if (literal !== undefined) {
		if (!literal.partial) return classifyText(literal.value);
		return classifyPartial(literal.value, text, 'template');
	}
	if (text.includes('process.env')) return { kind: 'dynamic', reason: 'process_env' };
	if (IDENTIFIER.test(text) && depth < 3) {
		const binding = new RegExp(`\\b(?:const|let|var)\\s+${text.replace(/\$/g, '\\$')}\\s*(?::[^=]+)?=\\s*`).exec(
			source,
		);
		if (binding !== null) {
			const bound = readExpression(source, binding.index + binding[0].length, ',;\n').text;
			return classifyExpression(bound, source, depth + 1);
		}
	}
	return { kind: 'dynamic', reason: 'non_literal' };
}

function toReference(file: PolicyFile, line: number, raw: string, classified: Classified): UrlReference | undefined {
	if (classified.kind === 'ignore') return undefined;
	if (classified.kind === 'literal') return { path: file.path, line, kind: 'literal', value: classified.value };
	return {
		path: file.path,
		line,
		kind: 'dynamic',
		value: raw.length > MAX_EXPRESSION_LENGTH ? `${raw.slice(0, MAX_EXPRESSION_LENGTH)}…` : raw,
		reason: classified.reason,
	};
}

function extractPlaywright(file: PolicyFile): UrlReference[] {
	const source = file.content;
	const found: { index: number; ref: UrlReference }[] = [];
	const add = (index: number, raw: string, classified: Classified) => {
		const ref = toReference(file, lineAt(source, index), raw, classified);
		if (ref !== undefined) found.push({ index, ref });
	};

	for (const match of source.matchAll(CALL_SITE)) {
		const isNewUrl = /^new/.test(match[0]);
		const args = readArguments(source, match.index + match[0].length, isNewUrl ? 2 : 1);
		const [first, base] = args;
		if (first === undefined) continue;
		const classified = classifyExpression(first, source);
		if (isNewUrl && classified.kind === 'ignore' && base !== undefined) {
			add(match.index, base, classifyExpression(base, source));
		} else {
			add(match.index, first, classified);
		}
	}

	for (const match of source.matchAll(BASE_URL_PROPERTY)) {
		const value = readExpression(source, match.index + match[0].length, ',;\n').text;
		add(match.index, value, classifyExpression(value, source));
	}

	return found.sort((a, b) => a.index - b.index).map((entry) => entry.ref);
}

// ---------------------------------------------------------------------------------------------------------------
// Bruno (.bru) scanning
// ---------------------------------------------------------------------------------------------------------------

const BRU_BLOCK_OPEN = /^([A-Za-z][\w:-]*)\s*[{[]\s*$/;
const BRU_BLOCK_CLOSE = /^[}\]]\s*$/;
const BRU_HTTP_METHODS = new Set(['get', 'post', 'put', 'delete', 'patch', 'options', 'head', 'connect', 'trace']);
const BRU_ENTRY = /^\s*~?([^:\s][^:]*?)\s*:\s*(.*?)\s*$/;
const URL_LIKE_KEY = /url|uri|host|origin|endpoint/i;

function classifyBruValue(value: string, urlField: boolean): Classified {
	const templateStart = value.indexOf('{{');
	if (templateStart < 0) return classifyText(value);
	const prefix = value.slice(0, templateStart);
	if (STATIC_AUTHORITY_PREFIX.test(prefix)) return { kind: 'literal', value: prefix };
	if (!urlField && !value.includes('://')) return { kind: 'ignore' };
	if (/\{\{\s*process\.env\./.test(value)) return { kind: 'dynamic', reason: 'process_env' };
	return { kind: 'dynamic', reason: 'template' };
}

function extractBruno(file: PolicyFile): UrlReference[] {
	const refs: UrlReference[] = [];
	let block: string | undefined;
	const lines = file.content.split(/\r?\n/);
	lines.forEach((text, index) => {
		const line = index + 1;
		if (block === undefined) {
			const open = BRU_BLOCK_OPEN.exec(text);
			if (open !== null && text.trimEnd().endsWith('{')) block = (open[1] as string).toLowerCase();
			else if (open !== null) block = `list:${(open[1] as string).toLowerCase()}`;
			return;
		}
		if (BRU_BLOCK_CLOSE.test(text)) {
			block = undefined;
			return;
		}
		const entry = BRU_ENTRY.exec(text);
		if (entry === null) return;
		const key = entry[1] as string;
		const value = entry[2] as string;
		let classified: Classified = { kind: 'ignore' };
		if (BRU_HTTP_METHODS.has(block) && key === 'url') classified = classifyBruValue(value, true);
		else if (block === 'vars' || block.startsWith('vars:'))
			classified = classifyBruValue(value, URL_LIKE_KEY.test(key));
		const ref = toReference(file, line, value, classified);
		if (ref !== undefined) refs.push(ref);
	});
	return refs;
}
