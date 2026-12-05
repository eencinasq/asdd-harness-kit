/**
 * D04 test case schema (design §4.3 "Test case file"; REQ-002 c4, REQ-004 c14, REQ-005 c9). Pure domain module: no
 * I/O, no `node:` imports. The adapter parses the YAML; this module validates the plain value and gives the
 * canonical object to write.
 *
 * - The ten fields of REQ-002 c4 are required. A missing or invalid one makes the file invalid: it is named with its
 *   file and field and left out of the coverage rows (REQ-005 c9).
 * - `credentials` and `flaky` are optional and not listed in REQ-002 c4. An invalid value is a warning, the value is
 *   dropped, and the file is kept (REQ-004 c14, REQ-005 c9, CON-002).
 * - Unknown fields are allowed and ignored (design §4.2).
 */
import * as z from 'zod';
import { isEnvVarName } from './credential-literal.ts';
import { isRequirementRef, type RequirementRef } from './requirement-ref.ts';
import { TC_ID_PATTERN } from './tc-id.ts';

export const CASE_KINDS = ['positive', 'negative', 'boundary'] as const;
export const CASE_TYPES = ['web', 'API'] as const;
export const CASE_PRIORITIES = ['high', 'medium', 'low'] as const;
/** `proposed` lives only in server memory; `approved` is the only status written to disk. */
export const CASE_STATUSES = ['proposed', 'approved'] as const;
export const STORED_CASE_STATUS = 'approved';
/** Maximum length of the flaky `note` (the masked first error line). */
export const FLAKY_NOTE_MAX = 200;
/** `FG-` plus 8 lower-case hex characters (ADR-005). */
export const FAILURE_GROUP_ID_PATTERN = /^FG-[0-9a-f]{8}$/;

/** REQ-002 c4 fields, in canonical write order. */
export const REQUIRED_CASE_FIELDS = [
	'id',
	'title',
	'requirement_ref',
	'kind',
	'type',
	'priority',
	'preconditions',
	'steps',
	'expected',
	'status',
] as const;
export const OPTIONAL_CASE_FIELDS = ['credentials', 'flaky'] as const;
/** Canonical field order of a written case file. */
export const CASE_FIELD_ORDER = [...REQUIRED_CASE_FIELDS, ...OPTIONAL_CASE_FIELDS] as const;

export type CaseKind = (typeof CASE_KINDS)[number];
export type CaseType = (typeof CASE_TYPES)[number];
export type CasePriority = (typeof CASE_PRIORITIES)[number];
export type CaseStatus = (typeof CASE_STATUSES)[number];
export type CaseField = (typeof CASE_FIELD_ORDER)[number];
/** Text, possibly itemized: a string or a list of strings. */
export type CaseText = string | readonly string[];

export interface FlakyFlag {
	/** ISO date `YYYY-MM-DD`. */
	readonly marked_at: string;
	readonly failure_group: string;
	readonly note?: string;
}

/** A valid approved case, as read from or written to `qa/cases/<requirement_ref>/<id>.yaml`. */
export interface TestCase {
	readonly id: string;
	readonly title: string;
	readonly requirement_ref: RequirementRef;
	readonly kind: CaseKind;
	readonly type: CaseType;
	readonly priority: CasePriority;
	readonly preconditions: CaseText;
	/** Always a list once read (a string is read as a one-item list, design §4.3). */
	readonly steps: readonly string[];
	readonly expected: CaseText;
	readonly status: typeof STORED_CASE_STATUS;
	/** Environment variable names only (REQ-002 c6). */
	readonly credentials?: readonly string[];
	readonly flaky?: FlakyFlag;
}

export interface CaseFileIssue {
	/** The case file path as given (relative to the project root). */
	readonly file: string;
	/** A case field (`flaky.marked_at` for a part of the flaky map), or `(document)` for a non-mapping document. */
	readonly field: string;
	readonly problem: 'missing' | 'invalid';
	/** Names the file and the field. Never echoes a field value. */
	readonly message: string;
}

export type CaseFileValidation =
	| { readonly ok: true; readonly case: TestCase; readonly warnings: readonly CaseFileIssue[] }
	| {
			readonly ok: false;
			readonly file: string;
			readonly errors: readonly CaseFileIssue[];
			readonly warnings: readonly CaseFileIssue[];
	  };

// ---- field schemas (zod) ----

const nonBlank = z.string().refine((s) => s.trim().length > 0, 'must not be empty');
/** `preconditions`, `steps`, `expected` on read: a non-empty string or a non-empty list of non-empty strings. */
export const caseTextSchema = z.union([nonBlank, z.array(nonBlank).min(1)]);
/** `preconditions` may also be the empty string. */
export const preconditionsSchema = z.union([z.literal(''), caseTextSchema]);
export const caseIdSchema = z.string().regex(TC_ID_PATTERN);
export const caseKindSchema = z.enum(CASE_KINDS);
export const caseTypeSchema = z.enum(CASE_TYPES);
export const casePrioritySchema = z.enum(CASE_PRIORITIES);
export const storedStatusSchema = z.literal(STORED_CASE_STATUS);
export const requirementRefSchema = z.string().refine(isRequirementRef, 'not a safe requirement reference');
export const credentialsSchema = z.array(z.string().refine(isEnvVarName, 'not an environment variable name'));

function isIsoDate(value: string): boolean {
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
	if (!m) return false;
	const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
	const date = new Date(Date.UTC(y, mo - 1, d));
	return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

/** A YAML 1.1 parser may give a `Date`; it is kept as its ISO date. */
const markedAtSchema = z
	.union([z.string(), z.date()])
	.transform((v) => (typeof v === 'string' ? v : Number.isNaN(v.getTime()) ? '' : v.toISOString().slice(0, 10)))
	.refine(isIsoDate, 'must be an ISO date YYYY-MM-DD');

export const flakyFlagSchema = z.object({
	marked_at: markedAtSchema,
	failure_group: z.string().regex(FAILURE_GROUP_ID_PATTERN),
	note: z.string().max(FLAKY_NOTE_MAX).optional(),
});

const REQUIRED_SCHEMAS: Record<(typeof REQUIRED_CASE_FIELDS)[number], z.ZodType> = {
	id: caseIdSchema,
	title: nonBlank,
	requirement_ref: requirementRefSchema,
	kind: caseKindSchema,
	type: caseTypeSchema,
	priority: casePrioritySchema,
	preconditions: preconditionsSchema,
	steps: caseTextSchema,
	expected: caseTextSchema,
	status: storedStatusSchema,
};

/** Whole-object schema of a stored case (no path checks; unknown keys stripped). */
export const testCaseSchema = z.object({
	...REQUIRED_SCHEMAS,
	credentials: credentialsSchema.optional(),
	flaky: flakyFlagSchema.optional(),
});

// ---- validation ----

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value) && !(value instanceof Date);
}

function issue(file: string, field: string, problem: CaseFileIssue['problem'], why: string): CaseFileIssue {
	return { file, field, problem, message: `${file}: field \`${field}\` ${why}` };
}

/** The file name without `.yaml`/`.yml` and its parent folder, from a POSIX or Windows path. */
function pathParts(path: string): { name: string; folder: string | undefined } {
	const segments = path.split(/[\\/]/).filter((s) => s.length > 0);
	const base = segments.at(-1) ?? '';
	return { name: base.replace(/\.ya?ml$/i, ''), folder: segments.at(-2) };
}

function firstMessage(error: z.ZodError): string {
	return error.issues[0]?.message ?? 'invalid value';
}

/**
 * Validates one parsed case file (REQ-005 c9). `path` is the file path relative to the project root, e.g.
 * `qa/cases/PROJ-142/TC-007.yaml`: `id` must equal the file name and `requirement_ref` the folder name. Errors and
 * warnings name the file and the field, never the value.
 */
export function validateCaseFile(path: string, data: unknown): CaseFileValidation {
	if (!isRecord(data)) {
		const errors = [issue(path, '(document)', 'invalid', 'the document is not a mapping of case fields')];
		return { ok: false, file: path, errors, warnings: [] };
	}
	const errors: CaseFileIssue[] = [];
	const warnings: CaseFileIssue[] = [];
	const values: Record<string, unknown> = {};
	const { name, folder } = pathParts(path);

	for (const field of REQUIRED_CASE_FIELDS) {
		const raw = data[field];
		if (raw === undefined) {
			errors.push(issue(path, field, 'missing', 'is missing'));
			continue;
		}
		const parsed = REQUIRED_SCHEMAS[field].safeParse(raw);
		if (!parsed.success) {
			errors.push(issue(path, field, 'invalid', `is invalid (${firstMessage(parsed.error)})`));
			continue;
		}
		if (field === 'id' && parsed.data !== name) {
			errors.push(issue(path, field, 'invalid', 'does not equal the file name'));
			continue;
		}
		if (field === 'requirement_ref' && parsed.data !== folder) {
			errors.push(issue(path, field, 'invalid', 'does not equal the folder name'));
			continue;
		}
		values[field] = parsed.data;
	}

	if (data.credentials !== undefined) {
		const parsed = credentialsSchema.safeParse(data.credentials);
		if (parsed.success) values.credentials = parsed.data;
		else warnings.push(issue(path, 'credentials', 'invalid', 'is ignored: it must list environment variable names'));
	}

	if (data.flaky !== undefined) {
		const parsed = flakyFlagSchema.safeParse(data.flaky);
		if (parsed.success) {
			const { marked_at, failure_group, note } = parsed.data;
			values.flaky = note === undefined ? { marked_at, failure_group } : { marked_at, failure_group, note };
		} else {
			const first = parsed.error.issues[0];
			const part = first?.path[0];
			const field = typeof part === 'string' ? `flaky.${part}` : 'flaky';
			warnings.push(
				issue(path, field, 'invalid', `is ignored (${first?.message ?? 'invalid value'}); the case is kept`),
			);
		}
	}

	if (errors.length > 0) return { ok: false, file: path, errors, warnings };
	if (typeof values.steps === 'string') values.steps = [values.steps];
	return { ok: true, case: values as unknown as TestCase, warnings };
}

/**
 * The plain object to write for a case (REQ-002 c4): fields in canonical order, `steps` as a list, absent optional
 * fields omitted, `status` always `approved`. The adapter stringifies it.
 */
export function serializeCase(tc: TestCase): Record<string, unknown> {
	const out: Record<string, unknown> = {
		id: tc.id,
		title: tc.title,
		requirement_ref: tc.requirement_ref,
		kind: tc.kind,
		type: tc.type,
		priority: tc.priority,
		preconditions: copyText(tc.preconditions),
		steps: typeof tc.steps === 'string' ? [tc.steps] : [...tc.steps],
		expected: copyText(tc.expected),
		status: STORED_CASE_STATUS,
	};
	if (tc.credentials !== undefined) out.credentials = [...tc.credentials];
	if (tc.flaky !== undefined) {
		const { marked_at, failure_group, note } = tc.flaky;
		out.flaky = note === undefined ? { marked_at, failure_group } : { marked_at, failure_group, note };
	}
	return out;
}

function copyText(text: CaseText): string | string[] {
	return typeof text === 'string' ? text : [...text];
}
