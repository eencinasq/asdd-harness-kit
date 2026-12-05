/**
 * C03 MCP tools `qa_propose_cases`, `qa_edit_proposed_case` and `qa_approve_case` (design §3.2, §5.2, §6; REQ-002 c1,
 * c2, c4, c8, c9, c10; REQ-006 c5).
 *
 * Handlers stay thin: zod input -> one A03 service -> the C06 presenter. Every result renders the Cases view.
 * - `qa_propose_cases` (model + app): `CaseProposalService.propose`. Without `cases` it returns the criteria and the
 *   approved cases of the resolved reference; with `cases` it validates and holds them as `proposed` (c1, c10).
 *   On `REQUIREMENT_REF_REQUIRED` (c8) a client that declares the elicitation capability gets a form asking for the
 *   reference; the call is retried with the answer. Every other client, and a declined form, gets the refusal text
 *   that asks the engineer (the text question), so the handler does not depend on elicitation support (S6).
 * - `qa_edit_proposed_case` (app only, REQ-006 c5): `CaseProposalService.edit` (c2).
 * - `qa_approve_case` (model + app): `CaseApprovalService.approve` writes the case file and returns its id and path
 *   (c4). The approved case is then removed from the held proposal with `CaseProposalService.remove`, so it cannot be
 *   approved twice; the remaining proposal is returned so the Cases view updates. Approvals of the same proposal key
 *   are serialized, so a concurrent second call also finds the key gone. A failed removal after a successful write
 *   does not undo or fault the approval: the write stands and the result reports the removal failure.
 *
 * Refusals are normal results; faults carry `isError` (C06).
 */

import {
	acceptedContent,
	CLIENT_CAPABILITIES_META_KEY,
	type ElicitRequestFormParams,
	type InputRequiredResult,
	inputRequired,
} from '@modelcontextprotocol/server';
import { Inject, Injectable } from '@nestjs/common';
import type { McpContext } from '@nestjs/mcp';
import { Tool } from '@nestjs/mcp';
import * as z from 'zod';

import { AtomicFileWriter } from '../adapters/atomic-file-writer.ts';
import { createHarnessRequirementsSource } from '../adapters/harness-requirements.ts';
import { NodeProjectFs } from '../adapters/node-project-fs.ts';
import { parseYaml, stringifyYaml } from '../adapters/yaml-codec.ts';
import { type ApprovedCase, CaseApprovalService, KeyedMutex } from '../application/case-approval.service.ts';
import {
	CaseProposalService,
	EDITABLE_CASE_FIELDS,
	type HeldProposal,
	MAX_PROPOSED_CASES,
	type ProposedCase,
	type ProposedCaseEdit,
	type ProposeResult,
	type SubmittedCase,
} from '../application/case-proposal.service.ts';
import type { ProjectContext } from '../application/project-context.ts';
import type { SessionStore } from '../application/session-store.ts';
import { QaFault, QaRefusal } from '../domain/errors.ts';
import { utf8ByteLength } from '../domain/text-summary.ts';
import type { EventLog, RequirementsSource } from '../ports/index.ts';
import { appToolMeta, viewResourceUri } from './mcp-app.util.ts';
import { QaApproveCaseOutput, QaEditProposedCaseOutput, QaProposeCasesOutput } from './output-schemas.ts';
import type { ItemRef, PresentedResult, ResultPresenter, SummaryItem, ToolOutput } from './result-presenter.ts';

export const PROPOSE_CASES_TOOL = 'qa_propose_cases';
export const EDIT_PROPOSED_CASE_TOOL = 'qa_edit_proposed_case';
export const APPROVE_CASE_TOOL = 'qa_approve_case';

/** Largest accepted `text`, in UTF-8 bytes (same cap as the testability review). */
export const CASES_TEXT_MAX_BYTES = 200 * 1024;

/** The `inputRequests` key of the requirement reference question (REQ-002 c8). */
export const REQUIREMENT_REF_QUESTION = 'requirement_ref';

// ---- services and dependencies ----

/** The two A03 services of one call. `approval` must read and edit through the same `proposals` instance. */
export interface CaseServices {
	readonly proposals: CaseProposalService;
	readonly approval: CaseApprovalService;
}

/**
 * Dependencies of {@link CasesTools}.
 *
 * Composition (binding, P1 carry-over): `cases(ctx)` MUST build the approval writer (AD01 `AtomicFileWriter`) WITH the
 * context's write allowlist (`ProjectContext.writeAllowlist`), as {@link createCaseServices} does. The service also
 * checks the path, but the writer's `realpath` check is the second line of defense: it refuses a case folder that is a
 * symlink leaving the allowlist. `cases(ctx)` must also share the app-wide session store, so a `proposal_id` held by one
 * call is found by the next.
 */
export interface CasesToolDeps {
	/** The one app-wide C06 presenter. */
	readonly presenter: ResultPresenter;
	/** Opens the project context for this call (root per ADR-007; throws `PROJECT_ROOT_INVALID`). */
	readonly openContext: () => Promise<ProjectContext>;
	/** The A03 services over the context. Production: {@link createCaseServices}. */
	readonly cases: (ctx: ProjectContext) => CaseServices | Promise<CaseServices>;
}

export const CASES_TOOL_DEPS = Symbol('CASES_TOOL_DEPS');

export interface CaseServicesOptions {
	/** The app-wide session store (proposals live here between calls). */
	readonly sessions: SessionStore;
	/** The harness adapter (REQ-009) over the context. Defaults to AD05 at the context root. */
	readonly requirements?: (ctx: ProjectContext) => RequirementsSource;
	/** Design §8 domain events (`case_approved`, `allowlist_refusal`), passed to the approval service. Default: none. */
	readonly events?: EventLog;
}

/**
 * Production factory for {@link CasesToolDeps.cases}: P01 over the root, the AD05 harness adapter, the AD07 codec, and
 * the AD01 writer built WITH `ctx.writeAllowlist` (case approval writes only `qa/cases/<ref>/TC-NNN.yaml`).
 */
export function createCaseServices(options: CaseServicesOptions): (ctx: ProjectContext) => Promise<CaseServices> {
	return async (ctx) => {
		const fs = await NodeProjectFs.open(ctx.project.root);
		const requirements = options.requirements
			? options.requirements(ctx)
			: createHarnessRequirementsSource({ root: ctx.project.root });
		const proposals = new CaseProposalService({
			fs,
			sessions: options.sessions,
			parseCaseText: (text) => parseYaml(text),
			requirements,
		});
		const writer = new AtomicFileWriter({ projectRoot: ctx.project.root, allowlist: ctx.writeAllowlist });
		const approval = new CaseApprovalService({
			fs,
			writer,
			proposals,
			writeAllowlist: () => ctx.writeAllowlist,
			stringify: stringifyYaml,
			...(options.events === undefined ? {} : { events: options.events }),
		});
		return { proposals, approval };
	};
}

// ---- input schemas ----

/**
 * Case fields are passed through unchecked: the service validates them so a refusal names each case and field
 * (`PROPOSAL_INVALID`, REQ-002 c10) instead of a protocol error.
 */
const caseFieldShape = {
	title: z.unknown().optional().describe('Short title (string).'),
	kind: z.unknown().optional().describe('Exactly one of positive, negative, boundary.'),
	type: z.unknown().optional().describe('Exactly one of web, API.'),
	priority: z.unknown().optional().describe('Priority, e.g. high, medium, low.'),
	preconditions: z.unknown().optional().describe('Preconditions (string or list of strings).'),
	steps: z.unknown().optional().describe('Steps (list of strings).'),
	expected: z.unknown().optional().describe('Expected result (string or list of strings).'),
	credentials: z.unknown().optional().describe('Environment variable NAMES only, never a credential value.'),
};

const SubmittedCaseSchema = z.looseObject(caseFieldShape);

const CaseEditSchema = z
	.looseObject({
		...caseFieldShape,
		requirement_ref: z.unknown().optional().describe('The requirement reference (a single safe path segment).'),
	})
	.describe(`Partial case: any of ${EDITABLE_CASE_FIELDS.join(', ')}.`);

export const ProposeCasesInputSchema = z.object({
	text: z
		.string()
		.max(CASES_TEXT_MAX_BYTES)
		.refine((value) => utf8ByteLength(value) <= CASES_TEXT_MAX_BYTES, {
			message: `text must be at most ${CASES_TEXT_MAX_BYTES} bytes (200 KB) of UTF-8`,
		})
		.describe("The story's acceptance criteria as Markdown or plain text (at most 200 KB)."),
	requirement_ref: z
		.string()
		.max(256)
		.optional()
		.describe('The requirement reference the engineer gave, e.g. PROJ-142. Never invent one.'),
	adapter_ref: z
		.string()
		.max(256)
		.optional()
		.describe('A reference picked from qa_requirements (<slice-id>.REQ-NNN); used when the text has none.'),
	cases: z
		.array(SubmittedCaseSchema)
		.max(MAX_PROPOSED_CASES)
		.optional()
		.describe('Omit on the first call. Then the proposed cases, each with exactly one kind and one type.'),
});
export type ProposeCasesInput = z.input<typeof ProposeCasesInputSchema>;

const ProposalKeyShape = {
	proposal_id: z.string().min(1).max(200).describe('The proposal_id returned by qa_propose_cases.'),
	key: z.string().min(1).max(32).describe('The proposed case key, e.g. P-2.'),
};

export const EditProposedCaseInputSchema = z.object({
	...ProposalKeyShape,
	fields: CaseEditSchema,
});
export type EditProposedCaseInput = z.input<typeof EditProposedCaseInputSchema>;

export const ApproveCaseInputSchema = z.object({
	...ProposalKeyShape,
	edits: CaseEditSchema.optional().describe('Optional last edits, validated before the case is written.'),
});
export type ApproveCaseInput = z.input<typeof ApproveCaseInputSchema>;

// ---- elicitation (REQ-002 c8; pattern tools/spec-drift/src/common/mcp/elicitation.ts:23-46, re-implemented) ----

type Answer<T> =
	| { readonly kind: 'accepted'; readonly content: T }
	| { readonly kind: 'declined' }
	/** Not asked yet on this call. */
	| { readonly kind: 'none' };

/** Whether this call's client declared the `elicitation` capability (2026-07-28 request envelope). */
export function canElicit(ctx: McpContext | undefined): boolean {
	if (ctx?.era !== 'modern') return false;
	const envelope = ctx.server?.mcpReq?.envelope as Record<string, unknown> | undefined;
	const capabilities = envelope?.[CLIENT_CAPABILITIES_META_KEY] as { elicitation?: unknown } | undefined;
	return Boolean(capabilities?.elicitation);
}

function answerOf<T extends Record<string, unknown>>(ctx: McpContext | undefined, key: string): Answer<T> {
	const responses = ctx?.server?.mcpReq?.inputResponses;
	if (!responses || !(key in responses)) return { kind: 'none' };
	const content = acceptedContent<T>(responses, key);
	return content ? { kind: 'accepted', content } : { kind: 'declined' };
}

const REF_QUESTION_SCHEMA: ElicitRequestFormParams['requestedSchema'] = {
	type: 'object',
	properties: {
		requirement_ref: {
			type: 'string',
			title: 'Requirement reference',
			description: 'The story or requirement this test case verifies, e.g. PROJ-142.',
			minLength: 1,
			maxLength: 256,
		},
	},
	required: ['requirement_ref'],
};

function askForRef(refusal: QaRefusal): InputRequiredResult {
	return inputRequired({
		inputRequests: {
			[REQUIREMENT_REF_QUESTION]: inputRequired.elicit({
				message: `${refusal.message} Which requirement reference do these test cases verify?`,
				requestedSchema: REF_QUESTION_SCHEMA,
			}),
		},
	});
}

/** The reference from an accepted form, or undefined (unanswered, declined or empty). */
function answeredRef(ctx: McpContext | undefined): string | undefined {
	if (!canElicit(ctx)) return undefined;
	const answer = answerOf<{ requirement_ref?: unknown }>(ctx, REQUIREMENT_REF_QUESTION);
	if (answer.kind !== 'accepted') return undefined;
	const value = answer.content.requirement_ref;
	return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

// ---- presentation ----

function proposedItem(c: ProposedCase): SummaryItem {
	return { name: `${c.key} ${c.status}`, detail: `${c.kind} ${c.type} ${c.priority}: ${c.title}` };
}

function proposedData(c: ProposedCase): Record<string, unknown> {
	return { ...c, steps: [...c.steps] };
}

/** The paged lists of the Cases view (ADR-006): those present in a payload are split across pages by `itemRefs`. */
export const CASES_PAGED_LISTS = ['criteria', 'approved_cases', 'invalid_case_files', 'proposed'] as const;

/** Collects summary items with their paged-list refs (`null` for header items), kept parallel. */
class ItemsBuilder {
	readonly items: SummaryItem[] = [];
	readonly itemRefs: (ItemRef | null)[] = [];

	header(item: SummaryItem): void {
		this.items.push(item);
		this.itemRefs.push(null);
	}

	list<T>(list: string, elements: readonly T[], render: (element: T) => SummaryItem): void {
		elements.forEach((element, index) => {
			this.items.push(render(element));
			this.itemRefs.push({ list, index });
		});
	}
}

/** `items`, `itemRefs` and the `pagedLists` present in `data` (header keys repeat on every page). */
function pagedOutput(
	title: string,
	builder: ItemsBuilder,
	data: Record<string, unknown>,
	budget?: ToolOutput['budget'],
): ToolOutput {
	return {
		title,
		items: builder.items,
		itemRefs: builder.itemRefs,
		pagedLists: CASES_PAGED_LISTS.filter((list) => Array.isArray(data[list])),
		data,
		...(budget === undefined ? {} : { budget }),
	};
}

function proposeOutput(result: ProposeResult): ToolOutput {
	const ref = result.requirement_ref;
	const proposed = result.proposed ?? [];
	const builder = new ItemsBuilder();
	builder.header({ name: 'requirement_ref', detail: `${ref} (from ${result.requirement_ref_source})` });
	builder.list('criteria', result.criteria, (c) => ({ name: c.key, detail: c.text }));
	builder.list('approved_cases', result.approved_cases, (c) => ({ name: `${c.id} approved`, detail: c.title }));
	builder.list('invalid_case_files', result.invalid_case_files, (f) => ({
		name: `invalid ${f.file}`,
		detail: f.errors.map((e) => e.field).join(', '),
	}));
	if (result.proposal_id !== undefined) builder.list('proposed', proposed, proposedItem);
	const title =
		result.proposal_id === undefined
			? `Cases for ${ref}: ${result.criteria.length} criteria, ${result.approved_cases.length} approved. Submit cases with {text, requirement_ref, cases}.`
			: `Cases for ${ref}: proposal ${result.proposal_id}, ${proposed.length} proposed (not written until approved), ${result.approved_cases.length} approved.`;
	return pagedOutput(
		title,
		builder,
		{
			stage: result.proposal_id === undefined ? 'criteria' : 'proposed',
			requirement_ref: ref,
			requirement_ref_source: result.requirement_ref_source,
			criteria: result.criteria.map((c) => ({ key: c.key, text: c.text })),
			approved_cases: result.approved_cases.map((c) => ({ ...c })),
			invalid_case_files: result.invalid_case_files.map((f) => ({
				file: f.file,
				errors: f.errors.map((e) => ({ ...e })),
			})),
			...(result.proposal_id === undefined
				? {}
				: { proposal_id: result.proposal_id, proposed: proposed.map(proposedData) }),
		},
		{ cases: proposed.length + result.approved_cases.length },
	);
}

function editOutput(proposalId: string, edited: ProposedCase, proposal: HeldProposal | undefined): ToolOutput {
	const cases = proposal?.cases ?? [edited];
	const builder = new ItemsBuilder();
	builder.list('proposed', cases, proposedItem);
	return pagedOutput(`Edited ${edited.key} of proposal ${proposalId} (still proposed, not written).`, builder, {
		stage: 'proposed',
		proposal_id: proposalId,
		requirement_ref: edited.requirement_ref,
		case: proposedData(edited),
		proposed: cases.map(proposedData),
	});
}

/** What remains of the proposal after the approved case is removed, or why the removal failed. */
type Removal = { readonly ok: true; readonly remaining: HeldProposal } | { readonly ok: false; readonly error: string };

function approveOutput(proposalId: string, key: string, approved: ApprovedCase, removal: Removal): ToolOutput {
	const builder = new ItemsBuilder();
	builder.header({ name: `${approved.id} approved`, detail: `${approved.path} (${approved.case.title})` });
	let removalData: Record<string, unknown>;
	if (removal.ok) {
		builder.list('proposed', removal.remaining.cases, proposedItem);
		// The service keeps an emptied proposal as a tombstone: it is open only while cases remain.
		removalData = {
			proposed: removal.remaining.cases.map(proposedData),
			proposal_open: removal.remaining.cases.length > 0,
		};
	} else {
		builder.header({ name: `warning ${key}`, detail: `written, but not removed from the proposal: ${removal.error}` });
		removalData = { removal_error: removal.error };
	}
	return pagedOutput(`Approved ${key} of proposal ${proposalId} as ${approved.id}: ${approved.path}.`, builder, {
		stage: 'approved',
		id: approved.id,
		path: approved.path,
		requirement_ref: approved.requirement_ref,
		case: { ...approved.case },
		proposal_id: proposalId,
		approved_key: key,
		...removalData,
	});
}

function messageOf(error: unknown): string {
	if (error instanceof QaRefusal || error instanceof QaFault) return `${error.code}: ${error.message}`;
	return error instanceof Error ? error.message : String(error);
}

/** Serializes approvals of one proposal key in this process (no double approval under concurrency). */
const APPROVAL_LOCK = new KeyedMutex();

const CASES_VIEW_META = appToolMeta(viewResourceUri('cases'));
const CASES_APP_ONLY_META = appToolMeta(viewResourceUri('cases'), ['app']);

@Injectable()
export class CasesTools {
	constructor(@Inject(CASES_TOOL_DEPS) private readonly deps: CasesToolDeps) {}

	@Tool({
		name: PROPOSE_CASES_TOOL,
		title: 'Propose test cases',
		description:
			"Propose typed test cases for a story's acceptance criteria. Call with {text, requirement_ref?} to get the criteria and the cases already approved for that reference; then call with {text, requirement_ref, cases} (each case: title, exactly one kind positive|negative|boundary, exactly one type web|API, priority, preconditions, steps, expected, credentials as environment variable names). Cases are held as proposed and nothing is written until the engineer approves. If the reference is missing, ask the engineer; never invent one.",
		inputSchema: ProposeCasesInputSchema,
		outputSchema: QaProposeCasesOutput,
		annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
		_meta: CASES_VIEW_META,
	})
	async proposeCases(args: ProposeCasesInput, ctx?: McpContext): Promise<PresentedResult | InputRequiredResult> {
		const answered = args.requirement_ref === undefined ? answeredRef(ctx) : undefined;
		const input = answered === undefined ? args : { ...args, requirement_ref: answered };
		const askable = canElicit(ctx) && answerOf(ctx, REQUIREMENT_REF_QUESTION).kind === 'none';
		let refRequired: QaRefusal | undefined;
		const result = await this.deps.presenter.run(PROPOSE_CASES_TOOL, async () => {
			const { proposals } = await this.services();
			try {
				return proposeOutput(
					await proposals.propose({
						text: input.text,
						requirement_ref: input.requirement_ref,
						adapter_ref: input.adapter_ref,
						cases: input.cases as readonly SubmittedCase[] | undefined,
					}),
				);
			} catch (error) {
				if (error instanceof QaRefusal && error.code === 'REQUIREMENT_REF_REQUIRED') refRequired = error;
				throw error;
			}
		});
		// The refusal text is the fallback question; a capable client is asked through a form instead.
		return refRequired !== undefined && askable ? askForRef(refRequired) : result;
	}

	@Tool({
		name: EDIT_PROPOSED_CASE_TOOL,
		title: 'Edit a proposed test case',
		description:
			'Edit fields of a proposed test case before approval (Cases view only). The whole case is validated again.',
		inputSchema: EditProposedCaseInputSchema,
		outputSchema: QaEditProposedCaseOutput,
		annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
		_meta: CASES_APP_ONLY_META,
	})
	editProposedCase(args: EditProposedCaseInput): Promise<PresentedResult> {
		return this.deps.presenter.run(EDIT_PROPOSED_CASE_TOOL, async () => {
			const { proposals } = await this.services();
			const edited = await proposals.edit(args.proposal_id, args.key, args.fields as ProposedCaseEdit);
			return editOutput(args.proposal_id, edited, proposals.get(args.proposal_id));
		});
	}

	@Tool({
		name: APPROVE_CASE_TOOL,
		title: 'Approve a proposed test case',
		description:
			'Approve one proposed test case: QA Studio allocates the next TC-NNN id and writes qa/cases/<requirement_ref>/TC-NNN.yaml with status approved. Optional last edits are validated first. A credential value is refused: use environment variable names. A case can be approved once.',
		inputSchema: ApproveCaseInputSchema,
		outputSchema: QaApproveCaseOutput,
		annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
		_meta: CASES_VIEW_META,
	})
	approveCase(args: ApproveCaseInput): Promise<PresentedResult> {
		return this.deps.presenter.run(APPROVE_CASE_TOOL, async () => {
			const { proposals, approval } = await this.services();
			return APPROVAL_LOCK.run(`${args.proposal_id}\u0000${args.key}`, async () => {
				const approved = await approval.approve({
					proposal_id: args.proposal_id,
					key: args.key,
					edits: args.edits as ProposedCaseEdit | undefined,
				});
				let removal: Removal;
				try {
					removal = { ok: true, remaining: proposals.remove(args.proposal_id, args.key) };
				} catch (error) {
					removal = { ok: false, error: messageOf(error) };
				}
				return approveOutput(args.proposal_id, args.key, approved, removal);
			});
		});
	}

	private async services(): Promise<CaseServices> {
		return this.deps.cases(await this.deps.openContext());
	}
}
