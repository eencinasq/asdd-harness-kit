/**
 * A03 case approval service (design §2 A03, §4.3 "ID allocation" and "Credentials", §5.2; REQ-002 c4, c5, c6).
 * Application layer: depends on `src/ports` and `src/domain` only.
 *
 * `approve` takes one held proposed case (TASK-049 `CaseProposalService`) and:
 * 1. Scans the case with its edits applied with D06 (`findCredentialLiteralsInCase`), strictly: any finding, including
 *    a `credentials` entry that is not an environment variable name, is refused with `CREDENTIAL_LITERAL` naming the
 *    field (REQ-002 c6). The scan runs before the edit is stored, so a refused value is never held either.
 * 2. Applies the edits through the proposal service, which re-validates the case (`PROPOSAL_INVALID`, REQ-002 c2).
 * 3. Under an in-process keyed mutex, allocates the next id with D04 (`nextCaseId`, the highest number among every
 *    `qa/cases/<ref>/TC-NNN.yaml` plus one), checks the target with D07 `assertWriteAllowed` against the context's
 *    write allowlist, and creates the file exclusively. When the writer reports `exists` (another process took the
 *    id), the id is recomputed and creation retried (REQ-002 c5).
 * 4. Writes `serializeCase` output (the §4.3 fields, `status: approved`, REQ-002 c4) through the injected `stringify`
 *    (the AD07 codec; the application never imports adapters).
 *
 * Events (design §8, REQ-006 c6, optional `events`, no-op by default): `case_approved` (id, requirement_ref) once the
 * file is created; `allowlist_refusal` (code, path) when D07 refuses the target. A throwing event log never breaks the
 * approval.
 *
 * Wiring: the composition root MUST construct the P02 writer (AD01 `AtomicFileWriter`) WITH the write allowlist. This
 * service checks the path itself and does not rely on it, but the writer's allowlist is the second line of defense
 * (its `realpath` check also catches a symlinked parent that leaves the allowlist).
 */

import { credentialLiteralRefusal, findCredentialLiteralsInCase } from '../domain/credential-literal.ts';
import { QaFault, QaRefusal } from '../domain/errors.ts';
import { parseRequirementRef, type RequirementRef } from '../domain/requirement-ref.ts';
import { nextCaseId } from '../domain/tc-id.ts';
import { STORED_CASE_STATUS, serializeCase, type TestCase, testCaseSchema } from '../domain/test-case.ts';
import { assertWriteAllowed, CASE_STORE_DIR, type WriteAllowlist } from '../domain/write-allowlist.ts';
import type { EventLog, FileWriter, ProjectFs, RelPath } from '../ports/index.ts';
import {
	type CaseProposalService,
	EDITABLE_CASE_FIELDS,
	type ProposedCase,
	type ProposedCaseEdit,
} from './case-proposal.service.ts';
import { allowlistRefusalPayload, emitEvent, isAllowlistRefusal } from './reviewable-change.service.ts';

/** How many ids are tried when the writer keeps reporting `exists` before approval fails with a fault. */
export const MAX_ID_ATTEMPTS = 10;

/** The mutex key of the case store: ids are unique across every reference folder, so one key serializes all. */
const CASE_STORE_LOCK = CASE_STORE_DIR;

const CASE_FILE_NAME = /^(TC-\d{3,})\.yaml$/;

/**
 * Serializes async work per key (in-process; pattern `tools/spec-drift/src/common/concurrency/keyed-mutex.ts`).
 * Calls with the same key run one at a time in arrival order; different keys run concurrently.
 */
export class KeyedMutex {
	private readonly tails = new Map<string, Promise<unknown>>();

	async run<T>(key: string, task: () => Promise<T>): Promise<T> {
		const previous = this.tails.get(key) ?? Promise.resolve();
		const current = previous.catch(() => undefined).then(task);
		this.tails.set(key, current);
		try {
			return await current;
		} finally {
			if (this.tails.get(key) === current) this.tails.delete(key);
		}
	}
}

/** Shared by every service instance in the process unless a test injects its own. */
const PROCESS_MUTEX = new KeyedMutex();

export interface CaseApprovalDeps {
	readonly fs: ProjectFs;
	/** P02. The composition root must construct it with the write allowlist (see the module comment). */
	readonly writer: FileWriter;
	readonly proposals: Pick<CaseProposalService, 'getCase' | 'edit'>;
	/** The D07 inputs of the current project context (`ProjectContext.writeAllowlist`), read per approval. */
	readonly writeAllowlist: () => WriteAllowlist | Promise<WriteAllowlist>;
	/** Turns the serialized case into file text (AD07 `stringifyYaml`, injected by the composition root). */
	readonly stringify: (value: unknown) => string;
	/** Defaults to one mutex shared by the process. */
	readonly mutex?: KeyedMutex;
	/** Design §8 domain events (`case_approved`, `allowlist_refusal`). Default: no-op. */
	readonly events?: EventLog;
}

const NO_EVENTS: EventLog = { event: () => {} };

export interface ApproveInput {
	readonly proposal_id: string;
	readonly key: string;
	/** Optional last edits (design §6 `qa_approve_case`), applied and validated before the write. */
	readonly edits?: ProposedCaseEdit;
}

export interface ApprovedCase {
	readonly id: string;
	/** The written file, relative to the project root. */
	readonly path: RelPath;
	readonly requirement_ref: RequirementRef;
	/** The case as written. */
	readonly case: TestCase;
}

function caseFilePath(ref: RequirementRef, id: string): RelPath {
	return `${CASE_STORE_DIR}/${ref}/${id}.yaml`;
}

/** The editable fields of `current` with the defined `edits` laid over them (unknown edit keys are left out). */
function withEdits(current: ProposedCase, edits: ProposedCaseEdit | undefined): Record<string, unknown> {
	const merged: Record<string, unknown> = {};
	for (const field of EDITABLE_CASE_FIELDS) {
		const edited = edits?.[field];
		const value = edited === undefined ? current[field] : edited;
		if (value !== undefined) merged[field] = value;
	}
	return merged;
}

export class CaseApprovalService {
	private readonly fs: ProjectFs;
	private readonly writer: FileWriter;
	private readonly proposals: Pick<CaseProposalService, 'getCase' | 'edit'>;
	private readonly writeAllowlist: () => WriteAllowlist | Promise<WriteAllowlist>;
	private readonly stringify: (value: unknown) => string;
	private readonly mutex: KeyedMutex;
	private readonly events: EventLog;

	constructor(deps: CaseApprovalDeps) {
		this.fs = deps.fs;
		this.writer = deps.writer;
		this.proposals = deps.proposals;
		this.writeAllowlist = deps.writeAllowlist;
		this.stringify = deps.stringify;
		this.mutex = deps.mutex ?? PROCESS_MUTEX;
		this.events = deps.events ?? NO_EVENTS;
	}

	/**
	 * `qa_approve_case` (REQ-002 c4, c5, c6). Throws `RESULT_EXPIRED` (expired handle), `PROPOSAL_INVALID` (unknown key
	 * or invalid edit), `CREDENTIAL_LITERAL`, `REQUIREMENT_REF_UNSAFE` and `PATH_NOT_ALLOWED`; nothing is written then.
	 */
	async approve(input: ApproveInput): Promise<ApprovedCase> {
		const current = this.proposals.getCase(input.proposal_id, input.key);
		const findings = findCredentialLiteralsInCase(withEdits(current, input.edits));
		if (findings.length > 0) throw credentialLiteralRefusal(findings);

		const hasEdits = input.edits !== undefined && Object.values(input.edits).some((v) => v !== undefined);
		const proposed = hasEdits
			? await this.proposals.edit(input.proposal_id, input.key, input.edits as ProposedCaseEdit)
			: current;
		const ref = parseRequirementRef(proposed.requirement_ref);
		let approved: ApprovedCase;
		try {
			approved = await this.mutex.run(CASE_STORE_LOCK, () => this.write(ref, proposed));
		} catch (error) {
			if (isAllowlistRefusal(error)) emitEvent(this.events, 'allowlist_refusal', allowlistRefusalPayload(error));
			throw error;
		}
		emitEvent(this.events, 'case_approved', { id: approved.id, requirement_ref: approved.requirement_ref });
		return approved;
	}

	private async write(ref: RequirementRef, proposed: ProposedCase): Promise<ApprovedCase> {
		const allowlist = await this.writeAllowlist();
		const taken = new Set(await this.existingIds());
		for (let attempt = 0; attempt < MAX_ID_ATTEMPTS; attempt++) {
			const id = nextCaseId(taken);
			const path = caseFilePath(ref, id);
			assertWriteAllowed(allowlist, path);
			const tc = this.toTestCase(id, ref, proposed);
			const result = await this.writer.createExclusive({ path, content: this.stringify(serializeCase(tc)) });
			if (result.status === 'created') return { id, path, requirement_ref: ref, case: tc };
			taken.add(id);
		}
		throw new QaFault('INTERNAL', `No free test case id after ${MAX_ID_ATTEMPTS} attempts in ${CASE_STORE_DIR}.`, [
			{ kind: 'path', name: `${CASE_STORE_DIR}/${ref}` },
		]);
	}

	/** Ids of every `qa/cases/<ref>/TC-NNN.yaml` (file names; dot-folders are skipped). */
	private async existingIds(): Promise<string[]> {
		const folders = (await this.fs.list(CASE_STORE_DIR)).filter((name) => !name.startsWith('.'));
		const lists = await Promise.all(folders.map((folder) => this.fs.list(`${CASE_STORE_DIR}/${folder}`)));
		const ids: string[] = [];
		for (const names of lists) {
			for (const name of names) {
				const match = CASE_FILE_NAME.exec(name);
				if (match?.[1]) ids.push(match[1]);
			}
		}
		return ids;
	}

	/** The stored case (§4.3), validated with the D04 schema before anything is written. */
	private toTestCase(id: string, ref: RequirementRef, proposed: ProposedCase): TestCase {
		const candidate = {
			id,
			title: proposed.title,
			requirement_ref: ref,
			kind: proposed.kind,
			type: proposed.type,
			priority: proposed.priority,
			preconditions: proposed.preconditions,
			steps: [...proposed.steps],
			expected: proposed.expected,
			status: STORED_CASE_STATUS,
			...(proposed.credentials === undefined ? {} : { credentials: [...proposed.credentials] }),
		};
		const parsed = testCaseSchema.safeParse(candidate);
		if (!parsed.success) {
			const fields = [...new Set(parsed.error.issues.map((i) => String(i.path[0] ?? '(case)')))];
			throw new QaRefusal(
				'PROPOSAL_INVALID',
				`The case ${proposed.key} cannot be approved: invalid field(s) ${fields.join(', ')}.`,
				fields.map((name) => ({ kind: 'field' as const, name, detail: proposed.key })),
			);
		}
		return candidate as TestCase;
	}
}
