/**
 * D06 credential literal detection (design §7 "Secrets in content"; REQ-002 c6, REQ-003 c10).
 * Pure domain module: static text scanning only, no I/O, no `node:` imports.
 *
 * Flags string literals assigned to keys that match {@link SENSITIVE_KEY_PATTERN}, and known token shapes, in
 * Playwright content, `.bru` content and case-file text fields. Allowed forms:
 * - Playwright: `process.env.NAME`;
 * - Bruno: `{{process.env.NAME}}`, or a variable reference `{{name}}` (a `vars:secret` variable);
 * - case files: environment variable names.
 * Findings and the refusal name the field or the line, never the credential value.
 */
import { type NamedItem, QaRefusal } from './errors.ts';

/** The sensitive key pattern of design §7, applied to key names (object keys, headers, `.bru` dictionary keys). */
export const SENSITIVE_KEY_PATTERN = /(pass(word)?|secret|token|api[_-]?key|authorization|bearer|cookie|session)/i;

export type TokenShapeName = 'github_token' | 'github_pat' | 'slack_token' | 'aws_access_key' | 'jwt';

/** Known token shapes (design §7: `ghp_`, `github_pat_`, `xox[abp]-`, `AKIA`, JWT `eyJ…`). */
export const TOKEN_SHAPES: readonly { readonly name: TokenShapeName; readonly pattern: RegExp }[] = [
	{ name: 'github_token', pattern: /\bgh[pousr]_[A-Za-z0-9]{36,}/ },
	{ name: 'github_pat', pattern: /\bgithub_pat_[A-Za-z0-9_]{22,}/ },
	{ name: 'slack_token', pattern: /\bxox[abp]-[A-Za-z0-9-]{10,}/ },
	{ name: 'aws_access_key', pattern: /\bAKIA[0-9A-Z]{16}\b/ },
	{ name: 'jwt', pattern: /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}/ },
];

export type CredentialSource = 'playwright' | 'bruno';

export type CredentialFindingReason = 'sensitive_key' | 'token_shape' | 'not_env_var_name';

export interface CredentialFinding {
	readonly reason: CredentialFindingReason;
	/** The sensitive key (or the Playwright input method, e.g. `fill`) the literal is assigned to. */
	readonly key?: string;
	readonly token_shape?: TokenShapeName;
	/** Case files: the field path, e.g. `preconditions`, `steps[1]`, `flaky.note`. */
	readonly field?: string;
	/** Test content: the relative file path, when the caller gave one. */
	readonly file?: string;
	/** Test content: the 1-based line number. */
	readonly line?: number;
}

const ENV_VAR_NAME = /^[A-Z_][A-Z0-9_]*$/;
/** An env var name used as a value: at least one underscore, so a bare upper-case word is not taken for a name. */
const ENV_VAR_NAME_AS_VALUE = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+$/;
const ENV_VAR_NAME_IN_TEXT = /\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/;

/** True for an environment variable name in upper snake case (case-file `credentials` entries, REQ-002 c6). */
export function isEnvVarName(value: string): boolean {
	return ENV_VAR_NAME.test(value);
}

/** Chooses the content scanner from the file extension: `.bru` is Bruno, everything else Playwright. */
export function credentialSourceForPath(path: string): CredentialSource {
	return path.toLowerCase().endsWith('.bru') ? 'bruno' : 'playwright';
}

/** True when a literal value holds only references (env, template, Bruno variable), an auth scheme or a placeholder. */
function isAllowedLiteral(value: string): boolean {
	const rest = value
		.replace(/\$\{[^}]*\}/g, ' ')
		.replace(/\{\{[^}]*\}\}/g, ' ')
		.replace(/process\.env\.[A-Za-z_][A-Za-z0-9_]*/g, ' ')
		.trim()
		.replace(/^(?:bearer|basic|token|digest)\b/i, '')
		.trim();
	return rest === '' || ENV_VAR_NAME_AS_VALUE.test(rest) || /^<[^<>]+>$/.test(rest) || /^\*+$/.test(rest);
}

function tokenShapesIn(text: string): TokenShapeName[] {
	return TOKEN_SHAPES.filter((shape) => shape.pattern.test(text)).map((shape) => shape.name);
}

/** `key: 'value'`, `key = 'value'`, `'key': "value"` (object literals, assignments, JSON bodies). */
const CODE_ASSIGNMENT =
	/(?:(["'])([\w$.-]+)\1|([A-Za-z_$][\w$]*))\s*(?::|=(?![=>]))\s*(["'`])((?:\\.|(?!\4)[^\\])*)\4/g;
/** `.fill('literal')` or `.fill('#selector', 'literal')`: a literal typed into an input. */
const CODE_INPUT =
	/\.(fill|type|pressSequentially)\(\s*(?:(["'`])([^"'`]*)\2\s*,\s*)?(["'`])((?:\\.|(?!\4)[^\\])*)\4\s*[,)]/g;
/** `.bru` dictionary entry: `key: value` with an unquoted value. */
const BRU_ENTRY = /^\s*~?([A-Za-z0-9_.-]+)\s*:\s*(.*?)\s*$/;

function scanCodeLine(text: string): { key: string }[] {
	const hits: { key: string }[] = [];
	for (const match of text.matchAll(CODE_ASSIGNMENT)) {
		const key = match[2] ?? match[3] ?? '';
		const value = match[5] ?? '';
		if (SENSITIVE_KEY_PATTERN.test(key) && !isAllowedLiteral(value)) hits.push({ key });
	}
	for (const match of text.matchAll(CODE_INPUT)) {
		const method = match[1] ?? 'fill';
		const context = `${text.slice(0, match.index)} ${match[3] ?? ''}`;
		const value = match[5] ?? '';
		if (SENSITIVE_KEY_PATTERN.test(context) && !isAllowedLiteral(value)) hits.push({ key: method });
	}
	return hits;
}

function scanBruEntry(text: string): { key: string } | undefined {
	const match = BRU_ENTRY.exec(text);
	if (!match) return undefined;
	const key = match[1] ?? '';
	const value = match[2] ?? '';
	if (value === '' || /^["'`]/.test(value) || /[{[]$/.test(value)) return undefined;
	return SENSITIVE_KEY_PATTERN.test(key) && !isAllowedLiteral(value) ? { key } : undefined;
}

/**
 * Scans Playwright or `.bru` content line by line (REQ-003 c10). Each finding names the line (and the file when
 * given) and the key; the value is never kept.
 */
export function findCredentialLiteralsInContent(
	content: string,
	source: CredentialSource,
	file?: string,
): CredentialFinding[] {
	const findings: CredentialFinding[] = [];
	const where = file === undefined ? {} : { file };
	content.split(/\r?\n/).forEach((text, index) => {
		const line = index + 1;
		const seen = new Set<string>();
		const keyHits = scanCodeLine(text);
		if (source === 'bruno') {
			const entry = scanBruEntry(text);
			if (entry) keyHits.push(entry);
		}
		for (const { key } of keyHits) {
			if (seen.has(key)) continue;
			seen.add(key);
			findings.push({ reason: 'sensitive_key', key, line, ...where });
		}
		for (const token_shape of tokenShapesIn(text)) {
			findings.push({ reason: 'token_shape', token_shape, line, ...where });
		}
	});
	return findings;
}

const SENSITIVE_WORD = `[\\w-]*${SENSITIVE_KEY_PATTERN.source}[\\w-]*`;
/** Prose: a sensitive word, a separator (`:`, `=`, a space, or `is`/`of`/`as`/`was`), then a quoted literal. */
const PROSE_QUOTED = new RegExp(
	`\\b(?<word>${SENSITIVE_WORD})(?:\\s*[:=]\\s*|\\s+(?:(?:is|of|as|was)\\s+)?)["'\`\\u201c\\u2018](?<value>[^"'\`\\u201d\\u2019\\n]+)["'\`\\u201d\\u2019]`,
	'gi',
);
/** Prose: a sensitive word, `:` or `=`, then an unquoted value up to the end of the clause. */
const PROSE_ASSIGNED = new RegExp(
	`\\b(?<word>${SENSITIVE_WORD})\\s*[:=]\\s*(?<value>[^\\s"'\`][^,;\\n]*?)(?=[,;\\n]|\\.\\s|\\.?$)`,
	'gi',
);

function isAllowedProseValue(value: string): boolean {
	return (
		isAllowedLiteral(value) ||
		ENV_VAR_NAME_IN_TEXT.test(value) ||
		/process\.env\.[A-Za-z_]/.test(value) ||
		/\{\{[^}]+\}\}/.test(value)
	);
}

function scanCaseText(field: string, text: string, fieldKey: string): CredentialFinding[] {
	const findings: CredentialFinding[] = [];
	const keys = new Set<string>();
	if (SENSITIVE_KEY_PATTERN.test(fieldKey) && !isAllowedLiteral(text)) keys.add(fieldKey);
	for (const match of text.matchAll(PROSE_QUOTED)) {
		if (!isAllowedLiteral(match.groups?.value ?? '')) keys.add((match.groups?.word ?? '').toLowerCase());
	}
	for (const match of text.matchAll(PROSE_ASSIGNED)) {
		if (!isAllowedProseValue(match.groups?.value ?? '')) keys.add((match.groups?.word ?? '').toLowerCase());
	}
	for (const key of keys) findings.push({ reason: 'sensitive_key', key, field });
	for (const token_shape of tokenShapesIn(text)) findings.push({ reason: 'token_shape', token_shape, field });
	return findings;
}

function walkCaseValue(field: string, fieldKey: string, value: unknown, out: CredentialFinding[]): void {
	if (typeof value === 'string') {
		out.push(...scanCaseText(field, value, fieldKey));
	} else if (Array.isArray(value)) {
		value.forEach((item, index) => {
			walkCaseValue(`${field}[${index}]`, fieldKey, item, out);
		});
	} else if (value !== null && typeof value === 'object') {
		for (const [key, child] of Object.entries(value)) walkCaseValue(`${field}.${key}`, key, child, out);
	}
}

/**
 * Scans every text field of a case (REQ-002 c6), including list items and nested maps. `credentials` entries must
 * be environment variable names. Each finding names the field path.
 */
export function findCredentialLiteralsInCase(fields: Readonly<Record<string, unknown>>): CredentialFinding[] {
	const findings: CredentialFinding[] = [];
	for (const [key, value] of Object.entries(fields)) {
		if (key === 'credentials' && Array.isArray(value)) {
			value.forEach((entry, index) => {
				const field = `credentials[${index}]`;
				if (typeof entry !== 'string' || !isEnvVarName(entry)) {
					findings.push({ reason: 'not_env_var_name', field });
				}
			});
			continue;
		}
		walkCaseValue(key, key, value, findings);
	}
	return findings;
}

function describe(finding: CredentialFinding): string {
	if (finding.reason === 'token_shape') return `token shape ${finding.token_shape}`;
	if (finding.reason === 'not_env_var_name') return 'not an environment variable name';
	return `key ${finding.key}`;
}

function toNamedItem(finding: CredentialFinding): NamedItem {
	if (finding.field !== undefined) return { kind: 'field', name: finding.field, detail: describe(finding) };
	const line = finding.line === undefined ? '' : `line ${finding.line}`;
	if (finding.file !== undefined) return { kind: 'file', name: finding.file, detail: `${line} (${describe(finding)})` };
	return { kind: 'key', name: finding.key ?? finding.token_shape ?? 'credential', detail: line };
}

/** The `CREDENTIAL_LITERAL` refusal naming each field or line (REQ-002 c6, REQ-003 c10). Carries no value. */
export function credentialLiteralRefusal(findings: readonly CredentialFinding[]): QaRefusal {
	return new QaRefusal(
		'CREDENTIAL_LITERAL',
		`Credential literal found in ${findings.length} place(s). Reference an environment variable instead: ` +
			'process.env.NAME (Playwright), {{process.env.NAME}} or a vars:secret variable (Bruno), ' +
			'or the variable name in `credentials` (case files).',
		findings.map(toNamedItem),
	);
}

/** Throws the `CREDENTIAL_LITERAL` refusal when there is any finding. */
export function assertNoCredentialLiterals(findings: readonly CredentialFinding[]): void {
	if (findings.length > 0) throw credentialLiteralRefusal(findings);
}
