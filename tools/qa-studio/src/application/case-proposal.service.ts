/**
 * A03 case proposal service (design §2 A03, §4.3, §5.2; REQ-002 c1, c2, c3, c8, c9, c10). Application layer: depends
 * on `src/ports` and `src/domain` only.
 *
 * - Resolves the requirement reference, first match wins (REQ-002 c8, design §4.3): the `requirement_ref` argument,
 *   then a front-matter line of the text, then a reference the harness adapter supplied (the host picked it from
 *   `qa_requirements`; it counts only when the injected `RequirementsSource` lists it), otherwise QaRefusal
 *   `REQUIREMENT_REF_REQUIRED`, and no case is proposed or held.
 * - Checks the reference with D01 (`REQUIREMENT_REF_UNSAFE`, REQ-002 c9).
 * - Returns the criteria (D02) and the approved cases already on disk for that reference.
 * - Validates submitted cases (`PROPOSAL_INVALID` naming each case and field, REQ-002 c10) and holds them in the C10
 *   session store as `proposed`, keyed `P-n` under a `proposal_id`. Nothing is written (REQ-002 c3): this service has
 *   no `FileWriter`. Approval (TASK-050) writes.
 * - `edit` re-validates the edited case (REQ-002 c2). It keeps the proposal's original TTL: the store's `update` keeps
 *   the expiry, and refreshing it would need a new handle, which would break the `proposal_id` the views hold.
 * - `remove` drops an approved case from the held proposal so it cannot be approved twice (REQ-002 c5). The last
 *   removal leaves the proposal held with no cases until its TTL ends, so any key is then `PROPOSAL_INVALID`.
 */
import * as z from 'zod';
import { type AcceptanceCriterion, extractCriteria } from '../domain/criteria.ts';
import { type NamedItem, QaRefusal } from '../domain/errors.ts';
import { parseHarnessRef, parseRequirementRef, type RequirementRef } from '../domain/requirement-ref.ts';
import {
	type CaseFileIssue,
	type CaseKind,
	type CasePriority,
	type CaseText,
	type CaseType,
	caseKindSchema,
	casePrioritySchema,
	caseTextSchema,
	caseTypeSchema,
	credentialsSchema,
	preconditionsSchema,
	type TestCase,
	validateCaseFile,
} from '../domain/test-case.ts';
import type { ProjectFs, RequirementsSource } from '../ports/index.ts';
import type { SessionStore } from './session-store.ts';

/** Maximum number of cases in one submitted proposal. */
export const MAX_PROPOSED_CASES = 200;
/** Maximum number of case files read at once (design §9). */
export const CASE_READ_CONCURRENCY = 32;
/** The case store folder, relative to the project root. */
export const CASES_DIR = 'qa/cases';

/** A case as the host submits it (design §6 `qa_propose_cases`). Values are unchecked until validated. */
export interface SubmittedCase {
	readonly title?: unknown;
	readonly kind?: unknown;
	readonly type?: unknown;
	readonly priority?: unknown;
	readonly preconditions?: unknown;
	readonly steps?: unknown;
	readonly expected?: unknown;
	readonly credentials?: unknown;
	/** Optional; when present it must equal the resolved reference. */
	readonly requirement_ref?: unknown;
	readonly [field: string]: unknown;
}

/** A held case in status `proposed` (REQ-002 c1). It has no `id` until approval. */
export interface ProposedCase {
	readonly key: string;
	readonly status: 'proposed';
	readonly requirement_ref: RequirementRef;
	readonly title: string;
	readonly kind: CaseKind;
	readonly type: CaseType;
	readonly priority: CasePriority;
	readonly preconditions: CaseText;
	readonly steps: readonly string[];
	readonly expected: CaseText;
	readonly credentials?: readonly string[];
}

/** Fields an edit may change before approval (REQ-002 c2: the c4 fields; `id` and `status` are set by approval). */
export const EDITABLE_CASE_FIELDS = [
	'title',
	'requirement_ref',
	'kind',
	'type',
	'priority',
	'preconditions',
	'steps',
	'expected',
	'credentials',
] as const;
export type EditableCaseField = (typeof EDITABLE_CASE_FIELDS)[number];
export type ProposedCaseEdit = { readonly [K in EditableCaseField]?: unknown };

/** The value held in the session store under a `proposal_id`. */
export interface HeldProposal {
	readonly requirement_ref: RequirementRef;
	readonly cases: readonly ProposedCase[];
}

export type RequirementRefSource = 'argument' | 'front_matter' | 'harness';

export interface ProposeInput {
	/** The story's acceptance criteria, Markdown or plain text. */
	readonly text: string;
	/** The tool argument (resolution step 1). */
	readonly requirement_ref?: string;
	/** A reference the host picked from the harness adapter's listing (resolution step 3). */
	readonly adapter_ref?: string;
	/** The host's cases; absent on the first call, which returns the criteria and approved cases. */
	readonly cases?: readonly SubmittedCase[];
}

export interface ProposeResult {
	readonly requirement_ref: RequirementRef;
	readonly requirement_ref_source: RequirementRefSource;
	readonly criteria: readonly AcceptanceCriterion[];
	readonly approved_cases: readonly TestCase[];
	/** Case files of this reference that are invalid, named with their fields (never their values). */
	readonly invalid_case_files: readonly { readonly file: string; readonly errors: readonly CaseFileIssue[] }[];
	readonly proposal_id?: string;
	readonly proposed?: readonly ProposedCase[];
}

export interface CaseProposalDeps {
	readonly fs: ProjectFs;
	readonly sessions: SessionStore;
	/** Parses a case file's text (the YAML codec adapter, injected by the composition root). */
	readonly parseCaseText: (text: string) => unknown;
	/** The harness adapter (REQ-009); absent where the project has none. */
	readonly requirements?: RequirementsSource;
}

const FRONT_MATTER_BLOCK = /^﻿?---[ \t]*\n([\s\S]*?)\n(?:---|\.\.\.)[ \t]*(?:\n|$)/;
const FRONT_MATTER_KEY = /^[ \t]*(?:requirement_ref|Requirement-Ref)[ \t]*:[ \t]*(.*?)[ \t]*$/m;
const REF_LINE = /^[ \t]*Requirement-Ref[ \t]*:[ \t]*(.*?)[ \t]*$/m;

function unquote(value: string): string {
	const m = /^(['"])(.*)\1$/.exec(value);
	return m ? (m[2] ?? '') : value;
}

/**
 * The front-matter reference of a text (design §4.3 step 2): `requirement_ref: <value>` in a leading YAML front-matter
 * block, or a `Requirement-Ref: <value>` line. The value is returned unchecked, so an unsafe one is refused (c9).
 */
export function readFrontMatterRef(text: string): string | undefined {
	const normalized = text.replace(/\r\n?/g, '\n');
	const block = FRONT_MATTER_BLOCK.exec(normalized);
	const inBlock = block ? FRONT_MATTER_KEY.exec(block[1] ?? '') : null;
	const match = inBlock ?? REF_LINE.exec(normalized);
	return match ? unquote(match[1] ?? '') : undefined;
}

function refRequired(reason: string): QaRefusal {
	return new QaRefusal(
		'REQUIREMENT_REF_REQUIRED',
		`A requirement reference is required before any test case is proposed: ${reason}. Ask the engineer for it.`,
		[{ kind: 'field', name: 'requirement_ref' }],
	);
}

// ---- case validation ----

interface CaseIssue {
	readonly field: string;
	readonly why: string;
}

const editableSchemas: Record<Exclude<EditableCaseField, 'requirement_ref'>, z.ZodType> = {
	title: z.string().refine((s) => s.trim().length > 0, 'must not be empty'),
	kind: caseKindSchema,
	type: caseTypeSchema,
	priority: casePrioritySchema,
	preconditions: preconditionsSchema,
	steps: caseTextSchema,
	expected: caseTextSchema,
	credentials: credentialsSchema,
};

const REQUIRED_SUBMITTED = ['title', 'kind', 'type', 'priority', 'preconditions', 'steps', 'expected'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fieldIssue(field: string, value: unknown): CaseIssue | undefined {
	if (value === undefined) return { field, why: 'is missing' };
	if ((field === 'kind' || field === 'type') && Array.isArray(value)) {
		return { field, why: `must be exactly one ${field}` };
	}
	const schema = editableSchemas[field as keyof typeof editableSchemas];
	const parsed = schema.safeParse(value);
	if (parsed.success) return undefined;
	return { field, why: `is invalid (${parsed.error.issues[0]?.message ?? 'invalid value'})` };
}

/** Validates a full candidate case; returns the held case or the issues (fields named, values never echoed). */
function checkCase(
	key: string,
	candidate: unknown,
	ref: RequirementRef,
): { ok: true; value: ProposedCase } | { ok: false; issues: CaseIssue[] } {
	if (!isRecord(candidate)) return { ok: false, issues: [{ field: '(case)', why: 'is not an object of case fields' }] };
	const issues: CaseIssue[] = [];
	for (const field of ['id', 'status'] as const) {
		if (candidate[field] !== undefined) {
			issues.push({ field, why: 'is set by approval and cannot be proposed' });
		}
	}
	if (candidate.requirement_ref !== undefined && candidate.requirement_ref !== ref) {
		issues.push({ field: 'requirement_ref', why: `must equal the resolved requirement reference ${ref}` });
	}
	for (const field of REQUIRED_SUBMITTED) {
		const found = fieldIssue(field, candidate[field]);
		if (found) issues.push(found);
	}
	if (candidate.credentials !== undefined) {
		const found = fieldIssue('credentials', candidate.credentials);
		if (found) issues.push({ field: 'credentials', why: 'must list environment variable names only' });
	}
	if (issues.length > 0) return { ok: false, issues };
	const steps = candidate.steps as CaseText;
	const value: ProposedCase = {
		key,
		status: 'proposed',
		requirement_ref: ref,
		title: candidate.title as string,
		kind: candidate.kind as CaseKind,
		type: candidate.type as CaseType,
		priority: candidate.priority as CasePriority,
		preconditions: copyText(candidate.preconditions as CaseText),
		steps: typeof steps === 'string' ? [steps] : [...steps],
		expected: copyText(candidate.expected as CaseText),
		...(candidate.credentials === undefined ? {} : { credentials: [...(candidate.credentials as string[])] }),
	};
	return { ok: true, value: Object.freeze(value) };
}

function copyText(text: CaseText): CaseText {
	return typeof text === 'string' ? text : [...text];
}

function invalidProposal(problems: readonly { key: string; issues: readonly CaseIssue[] }[]): QaRefusal {
	const named: NamedItem[] = [];
	const lines: string[] = [];
	for (const { key, issues } of problems) {
		named.push({ kind: 'case', name: key });
		for (const { field, why } of issues) {
			named.push({ kind: 'field', name: field, detail: key });
			lines.push(`${key}: field \`${field}\` ${why}`);
		}
	}
	return new QaRefusal('PROPOSAL_INVALID', `The proposal has invalid cases. ${lines.join('; ')}.`, named);
}

function unknownCase(proposalId: string, key: string): QaRefusal {
	return new QaRefusal('PROPOSAL_INVALID', `The proposal ${proposalId} has no case ${key}.`, [
		{ kind: 'key', name: key, detail: proposalId },
	]);
}

// ---- the service ----

export class CaseProposalService {
	private readonly fs: ProjectFs;
	private readonly sessions: SessionStore;
	private readonly parseCaseText: (text: string) => unknown;
	private readonly requirements: RequirementsSource | undefined;

	constructor(deps: CaseProposalDeps) {
		this.fs = deps.fs;
		this.sessions = deps.sessions;
		this.parseCaseText = deps.parseCaseText;
		this.requirements = deps.requirements;
	}

	/**
	 * `qa_propose_cases` (REQ-002 c1, c8, c9, c10). Without `cases`: the criteria and approved cases for the resolved
	 * reference. With `cases`: also validates and holds them, returning `proposal_id` and the `proposed` cases.
	 */
	async propose(input: ProposeInput): Promise<ProposeResult> {
		const { ref, source } = await this.resolveRef(input);
		let held: { id: string; cases: readonly ProposedCase[] } | undefined;
		if (input.cases !== undefined) held = this.hold(ref, input.cases);
		const criteria = extractCriteria(input.text);
		const { approved, invalid } = await this.readApproved(ref);
		return {
			requirement_ref: ref,
			requirement_ref_source: source,
			criteria,
			approved_cases: approved,
			invalid_case_files: invalid,
			...(held ? { proposal_id: held.id, proposed: held.cases } : {}),
		};
	}

	/** `qa_edit_proposed_case` (REQ-002 c2): applies a partial edit and re-validates the whole case. */
	async edit(proposalId: string, key: string, fields: ProposedCaseEdit): Promise<ProposedCase> {
		const proposal = this.get(proposalId);
		const index = proposal.cases.findIndex((c) => c.key === key);
		if (index === -1) throw unknownCase(proposalId, key);
		const current = proposal.cases[index] as ProposedCase;
		const unknown = Object.keys(fields).filter(
			(f) => !(EDITABLE_CASE_FIELDS as readonly string[]).includes(f) && fields[f as EditableCaseField] !== undefined,
		);
		if (unknown.length > 0) {
			throw invalidProposal([
				{ key, issues: unknown.map((field) => ({ field, why: 'cannot be edited before approval' })) },
			]);
		}
		const ref =
			fields.requirement_ref === undefined ? current.requirement_ref : parseRequirementRef(fields.requirement_ref);
		const { key: _key, status: _status, requirement_ref: _ref, ...rest } = current;
		const defined = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined));
		const checked = checkCase(key, { ...rest, ...defined, requirement_ref: ref }, ref);
		if (!checked.ok) throw invalidProposal([{ key, issues: checked.issues }]);
		const cases = proposal.cases.map((c, i) => (i === index ? checked.value : c));
		this.sessions.update<HeldProposal>('proposal', proposalId, { ...proposal, cases });
		return checked.value;
	}

	/** The held proposal; throws QaFault `RESULT_EXPIRED` for an expired or unknown handle (C10). */
	get(proposalId: string): HeldProposal {
		return this.sessions.get<HeldProposal>('proposal', proposalId);
	}

	/** One held case; throws `RESULT_EXPIRED` for the handle and `PROPOSAL_INVALID` naming an unknown key. */
	getCase(proposalId: string, key: string): ProposedCase {
		const found = this.get(proposalId).cases.find((c) => c.key === key);
		if (!found) throw unknownCase(proposalId, key);
		return found;
	}

	/**
	 * Drops an approved case from the held proposal so it cannot be approved twice (REQ-002 c5) and returns what
	 * remains. The same faults as `getCase`: `RESULT_EXPIRED` for the handle, `PROPOSAL_INVALID` naming an unknown key.
	 * The proposal is updated in place, keeping its TTL as `edit` does. Removing the last case keeps it held with
	 * `cases: []` (a tombstone) until that TTL ends, so a second approval of the last case is the same `PROPOSAL_INVALID`
	 * refusal naming the key, not a `RESULT_EXPIRED` fault (REQ-002 c5, TL decision sess-qa-studio-207).
	 */
	remove(proposalId: string, key: string): HeldProposal {
		const proposal = this.get(proposalId);
		if (!proposal.cases.some((c) => c.key === key)) throw unknownCase(proposalId, key);
		const remaining: HeldProposal = {
			...proposal,
			cases: Object.freeze(proposal.cases.filter((c) => c.key !== key)),
		};
		this.sessions.update<HeldProposal>('proposal', proposalId, remaining);
		return remaining;
	}

	private async resolveRef(input: ProposeInput): Promise<{ ref: RequirementRef; source: RequirementRefSource }> {
		if (input.requirement_ref !== undefined) {
			return { ref: parseRequirementRef(input.requirement_ref), source: 'argument' };
		}
		const fromText = readFrontMatterRef(input.text);
		if (fromText !== undefined) return { ref: parseRequirementRef(fromText), source: 'front_matter' };
		if (input.adapter_ref === undefined) {
			throw refRequired('the text has no front-matter reference and no harness reference was supplied');
		}
		const ref = parseRequirementRef(input.adapter_ref);
		const parts = parseHarnessRef(ref);
		if (!parts || !this.requirements) {
			throw refRequired(`the harness adapter did not supply ${ref}`);
		}
		const listing = await this.requirements.list(parts.sliceId);
		if (!listing.available || !listing.entries.some((e) => e.ref === ref)) {
			throw refRequired(`the harness adapter did not supply ${ref}`);
		}
		return { ref, source: 'harness' };
	}

	private hold(ref: RequirementRef, cases: readonly SubmittedCase[]): { id: string; cases: readonly ProposedCase[] } {
		if (!Array.isArray(cases) || cases.length === 0 || cases.length > MAX_PROPOSED_CASES) {
			throw new QaRefusal('PROPOSAL_INVALID', `The proposal must have between 1 and ${MAX_PROPOSED_CASES} cases.`, [
				{ kind: 'field', name: 'cases' },
			]);
		}
		const held: ProposedCase[] = [];
		const problems: { key: string; issues: CaseIssue[] }[] = [];
		cases.forEach((candidate, i) => {
			const key = `P-${i + 1}`;
			const checked = checkCase(key, candidate, ref);
			if (checked.ok) held.push(checked.value);
			else problems.push({ key, issues: checked.issues });
		});
		if (problems.length > 0) throw invalidProposal(problems);
		const frozen = Object.freeze(held);
		const id = this.sessions.put<HeldProposal>('proposal', { requirement_ref: ref, cases: frozen });
		return { id, cases: frozen };
	}

	/** Reads `qa/cases/<ref>/*.yaml` with at most CASE_READ_CONCURRENCY reads in flight. */
	private async readApproved(ref: RequirementRef): Promise<{
		approved: TestCase[];
		invalid: { file: string; errors: readonly CaseFileIssue[] }[];
	}> {
		const dir = `${CASES_DIR}/${ref}`;
		const names = (await this.fs.list(dir)).filter((n) => /\.ya?ml$/i.test(n));
		const outcomes: ({ ok: true; case: TestCase } | { ok: false; file: string; errors: readonly CaseFileIssue[] })[] =
			new Array(names.length);
		let next = 0;
		const worker = async (): Promise<void> => {
			while (next < names.length) {
				const i = next++;
				const file = `${dir}/${names[i]}`;
				outcomes[i] = await this.readCase(file);
			}
		};
		await Promise.all(Array.from({ length: Math.min(CASE_READ_CONCURRENCY, names.length) }, worker));
		const approved: TestCase[] = [];
		const invalid: { file: string; errors: readonly CaseFileIssue[] }[] = [];
		for (const o of outcomes) {
			if (o.ok) approved.push(o.case);
			else invalid.push({ file: o.file, errors: o.errors });
		}
		return { approved, invalid };
	}

	private async readCase(
		file: string,
	): Promise<{ ok: true; case: TestCase } | { ok: false; file: string; errors: readonly CaseFileIssue[] }> {
		let data: unknown;
		try {
			data = this.parseCaseText(await this.fs.readText(file));
		} catch {
			const message = `${file}: the file cannot be read or parsed`;
			return { ok: false, file, errors: [{ file, field: '(document)', problem: 'invalid', message }] };
		}
		const result = validateCaseFile(file, data);
		return result.ok ? { ok: true, case: result.case } : { ok: false, file, errors: result.errors };
	}
}
