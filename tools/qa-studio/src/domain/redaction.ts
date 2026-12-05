/**
 * D10 redaction (ADR-006; REQ-006 c6, c8; REQ-004 c11). Pure domain module: no I/O, no `node:` imports, no
 * `process.env`. The caller injects the environment, so the same input always gives the same masked text.
 *
 * Masking order (ADR-006 §2):
 *   1. exact values of secret-named environment variables, and of the case's `credentials` variables → `<secret:NAME>`
 *   2. bearer and basic credentials, JWTs and known token prefixes → `<token>`
 *   3. values of sensitive keys in JSON, query, header or form syntax → `<redacted>`
 *   5. URL user information and query strings → `<redacted>@`, `?<redacted>`
 *   4. e-mail addresses → `<email>`
 *   6. runs of 9 or more digits, single spaces or hyphens allowed → `<number>`, except inside a file path or file
 *      name (TL sess-qa-studio-329; see {@link isPathLike}); URLs are not paths, only their file name segments are
 *      exempt; steps 1 to 5 still apply inside paths
 *   7. (evidence only) truncation to 1,000 characters
 * Step 5 runs before step 4 so that `user:pass@host` in a URL is masked as user information instead of being read as
 * an e-mail address; the set of masked shapes is the one ADR-006 lists.
 */

/** Environment variable names whose values are secrets (ADR-006 §2.1). */
export const SECRET_ENV_NAME = /(TOKEN|SECRET|PASSWORD|PASSWD|API_?KEY|PRIVATE|CREDENTIAL|COOKIE|SESSION)/i;

/** Keys whose values are secrets in content (design §7). */
export const SECRET_KEY = /(pass(word)?|secret|token|api[_-]?key|authorization|bearer|cookie|session)/i;

/** {@link SECRET_KEY} without capture groups, for embedding in larger patterns. */
const SECRET_KEY_ALTERNATION = 'pass(?:word)?|secret|token|api[_-]?key|authorization|bearer|cookie|session';

/** Maximum length, in characters (code points), of one evidence string (ADR-006 §2.7). */
export const MAX_EVIDENCE_LENGTH = 1000;

/** Secret values shorter than this are not masked by value, so values like `1` or `on` do not erase ordinary text. */
export const MIN_SECRET_VALUE_LENGTH = 4;

export const REDACTION_PLACEHOLDERS = {
	token: '<token>',
	redacted: '<redacted>',
	email: '<email>',
	number: '<number>',
} as const;

const secretPlaceholder = (name: string): string => `<secret:${name}>`;

export interface RedactionOptions {
	/** The environment to read secret values from (injected; the domain never reads `process.env`). */
	readonly env?: Readonly<Record<string, string | undefined>>;
	/** Variable names listed in a case's `credentials`: their values are masked whatever the name. */
	readonly credentialNames?: readonly string[];
}

export interface Redactor {
	/** Masking steps 1 to 6. Never truncates. */
	redact(text: string): string;
	/** Masking steps 1 to 7: masked, then truncated to {@link MAX_EVIDENCE_LENGTH} characters. */
	redactEvidence(text: string): string;
	/** Returns a copy of a JSON-like value with every string redacted; numbers, booleans and null are kept. */
	redactValue<T>(value: T): T;
}

interface SecretValue {
	readonly name: string;
	readonly value: string;
}

// Step 2: credential shapes.
const BEARER = /\b(Bearer)\s+[A-Za-z0-9\-._~+/]{8,}=*/gi;
const BASIC = /\b(Basic)\s+(?=[A-Za-z0-9+/]*[0-9+/=])[A-Za-z0-9+/]{8,}={0,2}/gi;
const TOKEN_SHAPES: readonly RegExp[] = [
	/\bgh[pousr]_[A-Za-z0-9_]{8,}/g,
	/\bgithub_pat_[A-Za-z0-9_]{8,}/g,
	/\bxox[abprs]-[A-Za-z0-9-]{8,}/g,
	/\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
	/\bsk-[A-Za-z0-9_-]{16,}/g,
	/\beyJ[A-Za-z0-9_-]{8,}(?:\.[A-Za-z0-9_-]+){0,2}/g,
];

// Step 3: `key: value`, `key=value`, `"key": "value"`, with an optional auth scheme before an unquoted value.
const KEY_VALUE = new RegExp(
	String.raw`(?<![\w.<-])(["']?)([\w.-]*(?:${SECRET_KEY_ALTERNATION})[\w.-]*)\1(\s*[:=]\s*)` +
		String.raw`("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|(?:(?:Bearer|Basic|Token|Digest)\s+)?(?:<token>|[^\s&,;"'<>{}()[\]]+))`,
	'gi',
);

// Step 5: URLs with optional user information, query and fragment.
const URL_PATTERN =
	/\b([a-zA-Z][a-zA-Z0-9+.-]*):\/\/([^\s/?#@"'<>]+@)?([^\s/?#"'<>]*)([^\s?#"'<>]*)(\?[^\s#"'<>]*)?(#[^\s"'<>]*)?/g;

// Step 4: e-mail addresses.
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;

// Step 6: 9 or more digits, single space or hyphen separators; not part of a word, a time or a decimal.
const LONG_NUMBER = /(?<![\w:]|\d\.)\d(?:[ -]?\d){8,}(?![\w:]|\.\d)/g;

/** File extensions that make a whitespace-free token a file name (step 6 exemption). */
const FILE_EXTENSIONS = [
	'json',
	'xml',
	'yaml',
	'yml',
	'ts',
	'tsx',
	'js',
	'mjs',
	'cjs',
	'jsx',
	'bru',
	'txt',
	'log',
	'md',
	'html',
	'csv',
	'png',
	'jpg',
	'jpeg',
	'webm',
	'zip',
	'trace',
] as const;

const FILE_NAME_END = new RegExp(String.raw`\.(?:${FILE_EXTENSIONS.join('|')})$`, 'i');

/** Trailing punctuation that closes a sentence or a quote, ignored when looking for a file extension. */
const TRAILING_PUNCTUATION = /[.,;:!?)\]}'"`]+$/;

/**
 * The start of a URL in a token: a scheme and `://` (group 1 is the scheme), or a leading protocol-relative `//`.
 * A URL is not a file path, so its digit runs are masked (TL sess-qa-studio-329 exempts paths and names only).
 */
const URL_START = /(?:^|[^A-Za-z0-9+.-])([A-Za-z][A-Za-z0-9+.-]*):\/\/|^[^\w/\\]*\/\//;

/**
 * A path or file name, for the step 6 exemption: a token without whitespace that contains `/` or `\`, or that ends
 * (trailing punctuation aside) with one of {@link FILE_EXTENSIONS}. A token with a URL scheme or a leading `//` is
 * not path-like, except a `file://` URL, which names a file path.
 */
export function isPathLike(token: string): boolean {
	if (/\s/.test(token)) return false;
	const url = URL_START.exec(token);
	if (url) return url[1]?.toLowerCase() === 'file';
	if (token.includes('/') || token.includes('\\')) return true;
	return FILE_NAME_END.test(token.replace(TRAILING_PUNCTUATION, ''));
}

/**
 * The ranges of a token kept as they are by step 6, as `[start, end)` offsets: the whole token when it is path-like;
 * in a URL, each path segment after the host that is a file name (trailing punctuation aside); otherwise none.
 */
function keptRanges(token: string): Array<readonly [number, number]> {
	if (isPathLike(token)) return [[0, token.length]];
	const url = URL_START.exec(token);
	if (!url) return [];
	const afterSlashes = url.index + url[0].length;
	const queryAt = token.slice(afterSlashes).search(/[?#]/);
	const pathEnd = queryAt < 0 ? token.length : afterSlashes + queryAt;
	const ranges: Array<readonly [number, number]> = [];
	let segmentStart = token.indexOf('/', afterSlashes);
	while (segmentStart >= 0 && segmentStart < pathEnd) {
		const start = segmentStart + 1;
		const next = token.indexOf('/', start);
		const end = next < 0 || next > pathEnd ? pathEnd : next;
		const name = token.slice(start, end).replace(TRAILING_PUNCTUATION, '');
		if (FILE_NAME_END.test(name)) ranges.push([start, start + name.length]);
		segmentStart = next < 0 || next > pathEnd ? -1 : next;
	}
	return ranges;
}

/** Step 6 on the text outside the kept ranges of each token (see {@link keptRanges}); kept text is not changed. */
function maskLongNumbers(text: string): string {
	let out = '';
	let last = 0;
	for (const match of text.matchAll(/\S+/g)) {
		for (const [start, end] of keptRanges(match[0])) {
			const from = match.index + start;
			const to = match.index + end;
			out += text.slice(last, from).replace(LONG_NUMBER, REDACTION_PLACEHOLDERS.number) + text.slice(from, to);
			last = to;
		}
	}
	return out + text.slice(last).replace(LONG_NUMBER, REDACTION_PLACEHOLDERS.number);
}

function collectSecrets(options: RedactionOptions): SecretValue[] {
	const env = options.env ?? {};
	const named = new Set(options.credentialNames ?? []);
	const byValue = new Map<string, string>();
	for (const name of Object.keys(env).sort()) {
		const value = env[name];
		if (value === undefined || value.length < MIN_SECRET_VALUE_LENGTH) continue;
		if (!SECRET_ENV_NAME.test(name) && !named.has(name)) continue;
		if (!byValue.has(value)) byValue.set(value, name);
	}
	// Longest first, so a value that contains another is masked whole.
	return [...byValue]
		.map(([value, name]) => ({ name, value }))
		.sort((a, b) => b.value.length - a.value.length || a.name.localeCompare(b.name));
}

function maskSecrets(text: string, secrets: readonly SecretValue[]): string {
	let out = text;
	for (const { name, value } of secrets) {
		if (out.includes(value)) out = out.split(value).join(secretPlaceholder(name));
	}
	return out;
}

function maskTokens(text: string): string {
	let out = text.replace(BEARER, `$1 ${REDACTION_PLACEHOLDERS.token}`);
	out = out.replace(BASIC, `$1 ${REDACTION_PLACEHOLDERS.token}`);
	for (const shape of TOKEN_SHAPES) out = out.replace(shape, REDACTION_PLACEHOLDERS.token);
	return out;
}

function maskKeyValues(text: string): string {
	return text.replace(KEY_VALUE, (_match, quote: string, key: string, sep: string, value: string) => {
		const q = value.startsWith('"') ? '"' : value.startsWith("'") ? "'" : '';
		return `${quote}${key}${quote}${sep}${q}${REDACTION_PLACEHOLDERS.redacted}${q}`;
	});
}

function maskUrls(text: string): string {
	return text.replace(
		URL_PATTERN,
		(
			_match,
			scheme: string,
			userinfo: string | undefined,
			host: string,
			path: string,
			query: string | undefined,
			fragment: string | undefined,
		) => {
			const user = userinfo ? `${REDACTION_PLACEHOLDERS.redacted}@` : '';
			const q = query && query.length > 1 ? `?${REDACTION_PLACEHOLDERS.redacted}` : (query ?? '');
			return `${scheme}://${user}${host}${path}${q}${fragment ?? ''}`;
		},
	);
}

function truncate(text: string, max: number): string {
	const chars = Array.from(text);
	if (chars.length <= max) return text;
	return `${chars.slice(0, max - 1).join('')}…`;
}

export function createRedactor(options: RedactionOptions = {}): Redactor {
	const secrets = collectSecrets(options);

	const redactText = (text: string): string => {
		let out = maskSecrets(text, secrets);
		out = maskTokens(out);
		out = maskKeyValues(out);
		out = maskUrls(out);
		out = out.replace(EMAIL, REDACTION_PLACEHOLDERS.email);
		out = maskLongNumbers(out);
		return out;
	};

	const redactAny = (value: unknown): unknown => {
		if (typeof value === 'string') return redactText(value);
		if (Array.isArray(value)) return value.map(redactAny);
		if (value !== null && typeof value === 'object') {
			const out: Record<string, unknown> = {};
			for (const [k, v] of Object.entries(value)) out[k] = redactAny(v);
			return out;
		}
		return value;
	};

	return {
		redact: redactText,
		redactEvidence: (text) => truncate(redactText(text), MAX_EVIDENCE_LENGTH),
		redactValue: <T>(value: T): T => redactAny(value) as T,
	};
}

/** Steps 1 to 6 with the given options (no environment by default). */
export function redact(text: string, options?: RedactionOptions): string {
	return createRedactor(options).redact(text);
}

/** Steps 1 to 7 with the given options (no environment by default). */
export function redactEvidence(text: string, options?: RedactionOptions): string {
	return createRedactor(options).redactEvidence(text);
}
