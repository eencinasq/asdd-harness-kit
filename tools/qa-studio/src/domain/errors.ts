/**
 * D13 typed errors (design §3.3). Pure domain module: no I/O, no `node:` imports.
 *
 * - `QaRefusal`: expected. The specified behavior when a requirement says reject, refuse or report. It maps to a
 *   normal tool result (`outcome: 'refused'`, or `'empty'` for `NO_CRITERIA`) carrying its code and named items
 *   (REQ-006 c5: a refusal is a result, not an error).
 * - `QaFault`: unexpected. It maps to a result with `isError: true`. The message must already be redacted.
 */

export const QA_REFUSAL_CODES = [
	'NO_CRITERIA',
	'REVIEW_INCOMPLETE',
	'REWRITE_MISSING',
	'REQUIREMENT_REF_REQUIRED',
	'REQUIREMENT_REF_UNSAFE',
	'PROPOSAL_INVALID',
	'CREDENTIAL_LITERAL',
	'CASE_NOT_APPROVED',
	'ENV_ALLOWLIST_EMPTY',
	'HOST_NOT_ALLOWED',
	'PATH_NOT_ALLOWED',
	'CASE_LINK_INVALID',
	'REQUIREMENT_REF_IN_TEST',
	'CHANGE_STALE',
	'NO_LINKED_RESULT',
	/** mark-flaky on a group linking more than 5 cases: mark the cases in parts (TL sess-qa-studio-329). */
	'TOO_MANY_LINKED_CASES',
] as const;

export type QaRefusalCode = (typeof QA_REFUSAL_CODES)[number];

export const QA_FAULT_CODES = [
	'PROJECT_ROOT_INVALID',
	'CONFIG_INVALID',
	'GITHUB_AUTH_MISSING',
	'GITHUB_RUN_NOT_FOUND',
	'JOB_LIMIT',
	'RESULT_EXPIRED',
	'INTERNAL',
	/** GitHub rate limit or 5xx (TL sess-qa-studio-329). */
	'UPSTREAM_UNAVAILABLE',
] as const;

export type QaFaultCode = (typeof QA_FAULT_CODES)[number];

/** What a named item identifies (design §3.3: criterion, field, path, host, case, status; plus the offending value). */
export type NamedItemKind =
	| 'criterion'
	| 'field'
	| 'path'
	| 'file'
	| 'host'
	| 'case'
	| 'status'
	| 'key'
	| 'value'
	| 'run'
	| 'result';

export interface NamedItem {
	readonly kind: NamedItemKind;
	/** The item itself: a criterion key, a field name, a relative path, an origin, a case id, a config key... */
	readonly name: string;
	/** Optional context, e.g. the file a field belongs to or why the item is named. Never a credential value. */
	readonly detail?: string;
}

export interface RefusalResult {
	readonly outcome: 'refused' | 'empty';
	readonly code: QaRefusalCode;
	readonly message: string;
	readonly named: readonly NamedItem[];
}

export interface FaultResult {
	readonly outcome: 'fault';
	readonly isError: true;
	readonly code: QaFaultCode;
	readonly message: string;
	readonly named: readonly NamedItem[];
}

function freezeItems(named: readonly NamedItem[]): readonly NamedItem[] {
	return Object.freeze(named.map((item) => Object.freeze({ ...item })));
}

/** Expected refusal: thrown by domain and application code, returned to the host as a normal result. */
export class QaRefusal extends Error {
	override readonly name = 'QaRefusal';
	readonly code: QaRefusalCode;
	readonly named: readonly NamedItem[];

	constructor(code: QaRefusalCode, message: string, named: readonly NamedItem[] = []) {
		super(message);
		this.code = code;
		this.named = freezeItems(named);
	}

	toResult(): RefusalResult {
		return {
			outcome: this.code === 'NO_CRITERIA' ? 'empty' : 'refused',
			code: this.code,
			message: this.message,
			named: this.named,
		};
	}
}

/** Unexpected fault: returned to the host with `isError: true`. */
export class QaFault extends Error {
	override readonly name = 'QaFault';
	readonly code: QaFaultCode;
	readonly named: readonly NamedItem[];

	constructor(code: QaFaultCode, message: string, named: readonly NamedItem[] = [], options?: { cause?: unknown }) {
		super(message, options);
		this.code = code;
		this.named = freezeItems(named);
	}

	toResult(): FaultResult {
		return { outcome: 'fault', isError: true, code: this.code, message: this.message, named: this.named };
	}
}
