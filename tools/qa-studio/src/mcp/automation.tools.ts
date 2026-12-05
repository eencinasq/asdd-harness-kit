/**
 * C03 MCP tools `qa_automate`, `qa_submit_change` and `qa_resolve_change` (design §3.2, §5.3, §5.4, §6; ADR-002 S4
 * Mode A; REQ-003 c1, c2, c4, c5, c6, c9, c12, c14).
 *
 * Handlers stay thin: zod input -> one application service -> the C06 presenter. Every result links the Cases view.
 * - `qa_automate` (model): A04 `AutomationService.automate`. `generator` defaults to `playwright-mcp` (c1; spec 1.2.5,
 *   sess-qa-studio-391); the result is a generation brief (c1), a Test Agents directive (explicit `test-agents`, c12,
 *   not verified by the P0 spike) or a Bruno directive (c2). `CASE_NOT_APPROVED` (c9) and `ENV_ALLOWLIST_EMPTY` (c14)
 *   are refusal results.
 * - `qa_submit_change` (model): A05 `ReviewableChangeService.submit` validates and holds the host's files; it returns
 *   the change with each target path, action and unified diff (c4) and writes nothing. The zod caps use the service's
 *   `MAX_CHANGE_FILES` and `MAX_CHANGE_FILE_BYTES`, so oversized input is a schema error.
 * - `qa_resolve_change` (model + app): A05 `ChangeResolutionService.resolve`. `reject` discards (c6). `accept` writes
 *   (c5) only once confirmed: `confirm: true` in the call (the host's tool-approval prompt guards that call), or the
 *   engineer's answer to an elicitation form when the client declares the capability. Without either, the result is a
 *   text confirmation step (`status: pending`, the files and diffs again) and nothing is written (S6-independent,
 *   `sess-qa-studio-236`).
 *
 * Composition (binding): {@link createAutomationServices} builds the resolution writer (AD01 `AtomicFileWriter`) WITH
 * the context's write allowlist, and ONE `ChangeResolutionService` per process (its double-resolve guard is per
 * instance). That instance reads the call's fs, writer and context through an `AsyncLocalStorage` binding, so
 * concurrent calls never see each other's context.
 *
 * Refusals are normal results; faults carry `isError` (C06).
 */

import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'node:crypto';

import {
	acceptedContent,
	type ElicitRequestFormParams,
	type InputRequiredResult,
	inputRequired,
} from '@modelcontextprotocol/server';
import { Inject, Injectable } from '@nestjs/common';
import type { McpContext } from '@nestjs/mcp';
import { Tool } from '@nestjs/mcp';
import * as z from 'zod';

import { AtomicFileWriter } from '../adapters/atomic-file-writer.ts';
import { NodeProjectFs } from '../adapters/node-project-fs.ts';
import { parseYaml } from '../adapters/yaml-codec.ts';
import {
	type AutomateInput,
	type AutomationResult,
	AutomationService,
	DEFAULT_GENERATOR,
	GENERATORS,
} from '../application/automation.service.ts';
import {
	type ChangeResolutionContext,
	ChangeResolutionService,
	type ResolveChangeInput,
	type ResolveChangeResult,
} from '../application/change-resolution.service.ts';
import type { ProjectContext } from '../application/project-context.ts';
import {
	type ContentHasher,
	getPendingChange,
	MAX_CHANGE_FILE_BYTES,
	MAX_CHANGE_FILES,
	type PendingChange,
	ReviewableChangeService,
	type SubmitChangeInput,
	type SubmitChangeResult,
} from '../application/reviewable-change.service.ts';
import type { SessionStore } from '../application/session-store.ts';
import type { HostWarning } from '../domain/content-policy.ts';
import { QaFault } from '../domain/errors.ts';
import { utf8ByteLength } from '../domain/text-summary.ts';
import type { EventLog, FileWriter, ProjectFs } from '../ports/index.ts';
import { canElicit } from './cases.tools.ts';
import { appToolMeta, viewResourceUri } from './mcp-app.util.ts';
import { QaAutomateOutput, QaResolveChangeOutput, QaSubmitChangeOutput } from './output-schemas.ts';
import type { ItemRef, PresentedResult, ResultPresenter, SummaryItem, ToolOutput } from './result-presenter.ts';

export const AUTOMATE_TOOL = 'qa_automate';
export const SUBMIT_CHANGE_TOOL = 'qa_submit_change';
export const RESOLVE_CHANGE_TOOL = 'qa_resolve_change';

/** The `inputRequests` key of the accept confirmation form. */
export const ACCEPT_CONFIRM_QUESTION = 'accept_confirm';

/** The paged list of a change payload (ADR-006). */
export const CHANGE_PAGED_LISTS = ['files'] as const;

// ---- services and dependencies ----

export type ChangeResolver = Pick<ChangeResolutionService, 'resolve'>;

/**
 * Dependencies of {@link AutomationTools}. Production: `{ presenter, openContext, ...createAutomationServices(...) }`.
 *
 * Composition (binding): `resolution(ctx)` must write through an AD01 writer built WITH `ctx.writeAllowlist` and must
 * resolve through one shared `ChangeResolutionService` (the double-resolve guard), as {@link createAutomationServices}
 * does. `changes`, `resolution` and `pendingChange` must share the app-wide session store.
 */
export interface AutomationToolDeps {
	/** The one app-wide C06 presenter. */
	readonly presenter: ResultPresenter;
	/** Opens the project context for this call (root per ADR-007; throws `PROJECT_ROOT_INVALID`). */
	readonly openContext: () => Promise<ProjectContext>;
	/** A04 over the context. */
	readonly automation: (
		ctx: ProjectContext,
	) => Pick<AutomationService, 'automate'> | Promise<Pick<AutomationService, 'automate'>>;
	/** A05 submit half over the context. */
	readonly changes: (
		ctx: ProjectContext,
	) => Pick<ReviewableChangeService, 'submit'> | Promise<Pick<ReviewableChangeService, 'submit'>>;
	/** A05 resolve half over the context. */
	readonly resolution: (ctx: ProjectContext) => ChangeResolver | Promise<ChangeResolver>;
	/** Reads a live pending change for the confirmation step; throws QaFault `RESULT_EXPIRED`. */
	readonly pendingChange: (changeId: string) => PendingChange;
}

export const AUTOMATION_TOOL_DEPS = Symbol('AUTOMATION_TOOL_DEPS');

export interface AutomationServicesOptions {
	/** The app-wide session store (pending changes live here between calls). */
	readonly sessions: SessionStore;
	/** SHA-256 hex of UTF-8 content. Defaults to node:crypto. */
	readonly hash?: ContentHasher;
	/** Design §8 domain events, passed to every service built here. Default: none. */
	readonly events?: EventLog;
}

/** SHA-256 of the UTF-8 content as lower-case hex (node:crypto). */
export const sha256Hex: ContentHasher = (content) => createHash('sha256').update(content, 'utf8').digest('hex');

interface ResolutionBinding {
	readonly fs: ProjectFs;
	readonly writer: FileWriter;
	readonly context: ChangeResolutionContext;
}

/**
 * Production factories for {@link AutomationToolDeps}: P01 over the root, the AD07 codec, a node:crypto SHA-256 hasher,
 * and ONE `ChangeResolutionService` for every call of this composition. Each resolve runs inside an `AsyncLocalStorage`
 * binding of the call's fs, its AD01 writer (built WITH `ctx.writeAllowlist`) and its context.
 */
export function createAutomationServices(
	options: AutomationServicesOptions,
): Pick<AutomationToolDeps, 'automation' | 'changes' | 'resolution' | 'pendingChange'> {
	const hash = options.hash ?? sha256Hex;
	const { sessions } = options;
	const events = options.events === undefined ? {} : { events: options.events };
	const binding = new AsyncLocalStorage<ResolutionBinding>();
	const bound = (): ResolutionBinding => {
		const current = binding.getStore();
		if (current === undefined) throw new QaFault('INTERNAL', 'change resolution ran outside a call binding');
		return current;
	};
	const fs: ProjectFs = {
		get root() {
			return bound().fs.root;
		},
		readText: (path) => bound().fs.readText(path),
		readBytes: (path, maxBytes) => bound().fs.readBytes(path, maxBytes),
		stat: (path) => bound().fs.stat(path),
		list: (dir) => bound().fs.list(dir),
		walk: (dir, walkOptions) => bound().fs.walk(dir, walkOptions),
	};
	const writer: FileWriter = {
		createExclusive: (file) => bound().writer.createExclusive(file),
		writeAll: (files) => bound().writer.writeAll(files),
		ensureDir: (dir) => bound().writer.ensureDir(dir),
	};
	const context: ChangeResolutionContext = {
		get writeAllowlist() {
			return bound().context.writeAllowlist;
		},
	};
	const shared = new ChangeResolutionService({ fs, writer, store: sessions, context, hash, ...events });

	return {
		automation: async (ctx) =>
			new AutomationService({
				fs: await NodeProjectFs.open(ctx.project.root),
				parseCase: (text, source) => parseYaml(text, { source }),
				context: ctx,
				...events,
			}),
		changes: async (ctx) =>
			new ReviewableChangeService({
				fs: await NodeProjectFs.open(ctx.project.root),
				store: sessions,
				context: ctx,
				hash,
				...events,
			}),
		resolution: async (ctx) => {
			const call: ResolutionBinding = {
				fs: await NodeProjectFs.open(ctx.project.root),
				writer: new AtomicFileWriter({ projectRoot: ctx.project.root, allowlist: ctx.writeAllowlist }),
				context: ctx,
			};
			return { resolve: (input) => binding.run(call, () => shared.resolve(input)) };
		},
		pendingChange: (changeId) => getPendingChange(sessions, changeId),
	};
}

// ---- input schemas ----

const CaseIdSchema = z.string().regex(/^TC-\d{3,}$/, 'a test case id such as TC-008');

export const AutomateInputSchema = z.object({
	case_id: CaseIdSchema.describe('The approved test case to automate, e.g. TC-008.'),
	generator: z
		.enum(GENERATORS)
		.optional()
		.describe(
			`Web cases only. ${DEFAULT_GENERATOR} (default): a generation brief for Playwright MCP. test-agents: a Playwright Test Agents directive, for hosts with Test Agents; this option is not verified by the P0 spike.`,
		),
});
export type AutomateToolInput = z.input<typeof AutomateInputSchema>;

const SubmittedFileSchema = z.object({
	path: z.string().min(1).max(1024).describe('Project-root-relative POSIX path of the target file.'),
	content: z
		.string()
		.max(MAX_CHANGE_FILE_BYTES)
		.refine((value) => utf8ByteLength(value) <= MAX_CHANGE_FILE_BYTES, {
			message: `content must be at most ${MAX_CHANGE_FILE_BYTES} bytes (1 MB) of UTF-8`,
		})
		.describe('The full file content (at most 1 MB).'),
});

export const SubmitChangeInputSchema = z.object({
	purpose: z.enum(['automate', 'fix_test']).describe('automate (from qa_automate) or fix_test (from triage).'),
	case_id: CaseIdSchema.optional().describe('The case the files automate; required for automate.'),
	files: z
		.array(SubmittedFileSchema)
		.min(1)
		.max(MAX_CHANGE_FILES)
		.describe(`1 to ${MAX_CHANGE_FILES} files, each staged outside the project (Mode A) and sent here inline.`),
});
export type SubmitChangeToolInput = z.input<typeof SubmitChangeInputSchema>;

export const ResolveChangeInputSchema = z.object({
	change_id: z.string().min(1).max(200).describe('The change_id returned by qa_submit_change.'),
	decision: z.enum(['accept', 'reject']).describe('accept writes the files; reject discards the change.'),
	confirm: z
		.boolean()
		.optional()
		.describe('Set true only after the engineer reviewed the diff and confirmed the accept.'),
});
export type ResolveChangeToolInput = z.input<typeof ResolveChangeInputSchema>;

// ---- elicitation (accept confirmation) ----

const CONFIRM_SCHEMA: ElicitRequestFormParams['requestedSchema'] = {
	type: 'object',
	properties: {
		confirm: {
			type: 'boolean',
			title: 'Write these files',
			description: 'Write the reviewed change into the project.',
			default: false,
		},
	},
	required: ['confirm'],
};

type ConfirmAnswer = 'none' | 'confirmed' | 'declined';

function confirmAnswer(ctx: McpContext | undefined): ConfirmAnswer {
	const responses = ctx?.server?.mcpReq?.inputResponses;
	if (!responses || !(ACCEPT_CONFIRM_QUESTION in responses)) return 'none';
	const content = acceptedContent<{ confirm?: unknown }>(responses, ACCEPT_CONFIRM_QUESTION);
	return content?.confirm === true ? 'confirmed' : 'declined';
}

function askToConfirm(change: PendingChange): InputRequiredResult {
	const paths = change.files.map((f) => `${f.action} ${f.path}`).join(', ');
	return inputRequired({
		inputRequests: {
			[ACCEPT_CONFIRM_QUESTION]: inputRequired.elicit({
				message: `Accept change ${change.change_id}? QA Studio will write: ${paths}.`,
				requestedSchema: CONFIRM_SCHEMA,
			}),
		},
	});
}

// ---- presentation ----

function json<T>(value: T): T {
	return JSON.parse(JSON.stringify(value)) as T;
}

function warningMessage(w: HostWarning): string {
	return w.reason === 'unreviewed_host'
		? `unreviewed host ${w.expression}`
		: `runtime-built URL (${w.reason}), not checked: ${w.expression}`;
}

/** Warnings with a `message` the Cases view shows (`message (path)`). */
function warningData(warnings: readonly HostWarning[]): Record<string, unknown>[] {
	return warnings.map((w) => ({ ...w, message: warningMessage(w) }));
}

interface ChangeLike {
	readonly change_id: string;
	readonly purpose: string;
	readonly case_id?: string;
	readonly files: readonly { readonly path: string; readonly action: string; readonly diff: string }[];
	readonly warnings: readonly HostWarning[];
}

/** Header items, then one item per file (with its diff) referenced into `files`, then the warnings. */
function changeOutput(title: string, change: ChangeLike, extra: Record<string, unknown>, notes: string[]): ToolOutput {
	const items: SummaryItem[] = [];
	const itemRefs: (ItemRef | null)[] = [];
	for (const note of notes) {
		items.push({ name: 'note', detail: note });
		itemRefs.push(null);
	}
	change.files.forEach((f, index) => {
		items.push({ name: `${f.action} ${f.path}`, detail: f.diff });
		itemRefs.push({ list: 'files', index });
	});
	for (const w of change.warnings) {
		items.push({ name: `warning ${w.path}:${w.line}`, detail: warningMessage(w) });
		itemRefs.push(null);
	}
	return {
		title,
		items,
		itemRefs,
		pagedLists: [...CHANGE_PAGED_LISTS],
		data: {
			change_id: change.change_id,
			purpose: change.purpose,
			...(change.case_id === undefined ? {} : { case_id: change.case_id }),
			files: change.files.map((f) => ({ path: f.path, action: f.action, diff: f.diff })),
			warnings: warningData(change.warnings),
			...extra,
		},
	};
}

function submitOutput(result: SubmitChangeResult): ToolOutput {
	const n = result.files.length;
	return changeOutput(
		`Change ${result.change_id}: ${n} file${n === 1 ? '' : 's'} pending review, nothing written. Show the diff to the engineer; accept or reject with qa_resolve_change.`,
		result,
		{ status: 'pending' },
		[],
	);
}

function confirmationOutput(change: PendingChange, declined: boolean): ToolOutput {
	const note = declined
		? 'The engineer did not confirm. Nothing was written; the change stays pending.'
		: `Confirmation required. Show these diffs to the engineer; after they confirm, call ${RESOLVE_CHANGE_TOOL} again with {change_id: "${change.change_id}", decision: "accept", confirm: true}. Nothing was written.`;
	return changeOutput(
		`Change ${change.change_id}: accept not confirmed, nothing written.`,
		change,
		{ status: 'pending', confirmation_required: true },
		[note],
	);
}

function resolveOutput(result: ResolveChangeResult): ToolOutput {
	const title =
		result.status === 'accepted'
			? `Change ${result.change_id} accepted: ${result.written.length} file(s) written.`
			: `Change ${result.change_id} rejected: no file written.`;
	return {
		title,
		items: result.written.map((path) => ({ name: 'written', detail: path })),
		data: { change_id: result.change_id, status: result.status, written: [...result.written] },
	};
}

function automateOutput(result: AutomationResult): ToolOutput {
	const items: SummaryItem[] = [
		{ name: 'mode', detail: result.mode },
		{ name: 'case', detail: `${result.case.id} ${result.case.type}: ${result.case.title} (${result.case_path})` },
		...result.directive.map((line, index) => ({ name: `directive ${index + 1}`, detail: line })),
		{ name: 'allowlist', detail: result.allowlist.origins.join(', ') },
		...result.allowlist.unreviewed.map((origin) => ({ name: 'unreviewed origin', detail: origin })),
		{ name: 'staging_rule', detail: result.staging_rule.text },
		{ name: 'tag_rule', detail: result.tag_rule },
		{ name: 'credential_rule', detail: result.credential_rule },
		...(result.target_location === undefined ? [] : [{ name: 'target_location', detail: result.target_location }]),
		...(result.target_path === undefined ? [] : [{ name: 'target_path', detail: result.target_path }]),
		...result.example_paths.map((path) => ({ name: 'example', detail: path })),
		...(result.suggested_locators ?? []).map((l) => ({
			name: `locator ${l.strategy}`,
			detail: `${l.example}: ${l.note}`,
		})),
		...result.warnings.map((w) => ({ name: 'warning', detail: w })),
	];
	return {
		title: `Automate ${result.case.id}: ${result.mode}. QA Studio runs nothing; submit the files with ${SUBMIT_CHANGE_TOOL}.`,
		items,
		data: json(result) as unknown as Record<string, unknown>,
	};
}

const CASES_VIEW = viewResourceUri('cases');

@Injectable()
export class AutomationTools {
	constructor(@Inject(AUTOMATION_TOOL_DEPS) private readonly deps: AutomationToolDeps) {}

	@Tool({
		name: AUTOMATE_TOOL,
		title: 'Automate an approved test case',
		description:
			'Direct the generation of an automated test for an approved test case. Web: a generation brief for Playwright MCP (generator playwright-mcp, the default) or a Playwright Test Agents directive (generator test-agents, explicit, not verified by the P0 spike). API: a Bruno directive. Every result carries the environment allowlist (open only those hosts) and the staging rule: write generated files only under the staging folder, never in the project, then submit them with qa_submit_change. QA Studio runs nothing.',
		inputSchema: AutomateInputSchema,
		outputSchema: QaAutomateOutput,
		annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
		_meta: appToolMeta(CASES_VIEW, ['model']),
	})
	automate(args: AutomateToolInput): Promise<PresentedResult> {
		return this.deps.presenter.run(AUTOMATE_TOOL, async () => {
			const automation = await this.deps.automation(await this.deps.openContext());
			const input: AutomateInput = { case_id: args.case_id, generator: args.generator ?? DEFAULT_GENERATOR };
			return automateOutput(await automation.automate(input));
		});
	}

	@Tool({
		name: SUBMIT_CHANGE_TOOL,
		title: 'Submit a reviewable change',
		description:
			'Submit the files the host produced (from the staging folder or inline) as a reviewable change: at most 5 files of 1 MB, project-relative paths. QA Studio checks the write allowlist, the case link (@TC-NNN, never the requirement reference), the hosts and credential literals, then returns each target path with its action and unified diff. Nothing is written until the engineer accepts with qa_resolve_change.',
		inputSchema: SubmitChangeInputSchema,
		outputSchema: QaSubmitChangeOutput,
		annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: false },
		_meta: appToolMeta(CASES_VIEW, ['model']),
	})
	submitChange(args: SubmitChangeToolInput): Promise<PresentedResult> {
		return this.deps.presenter.run(SUBMIT_CHANGE_TOOL, async () => {
			const changes = await this.deps.changes(await this.deps.openContext());
			const input: SubmitChangeInput = { purpose: args.purpose, case_id: args.case_id, files: args.files };
			return submitOutput(await changes.submit(input));
		});
	}

	@Tool({
		name: RESOLVE_CHANGE_TOOL,
		title: 'Accept or reject a reviewable change',
		description:
			'Accept (write the files into the test location) or reject (write nothing) a pending change. Accept only after the engineer reviewed the diff and confirmed: pass confirm: true. Without it, QA Studio asks the engineer (elicitation) or returns a confirmation step and writes nothing.',
		inputSchema: ResolveChangeInputSchema,
		outputSchema: QaResolveChangeOutput,
		annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
		_meta: appToolMeta(CASES_VIEW),
	})
	async resolveChange(args: ResolveChangeToolInput, ctx?: McpContext): Promise<PresentedResult | InputRequiredResult> {
		const input: ResolveChangeInput = { change_id: args.change_id, decision: args.decision };
		const elicit = canElicit(ctx);
		const answer = elicit ? confirmAnswer(ctx) : 'none';
		if (input.decision === 'reject' || args.confirm === true || answer === 'confirmed') {
			return this.deps.presenter.run(RESOLVE_CHANGE_TOOL, async () => {
				const resolver = await this.deps.resolution(await this.deps.openContext());
				return resolveOutput(await resolver.resolve(input));
			});
		}
		let pending: PendingChange | undefined;
		const step = await this.deps.presenter.run(RESOLVE_CHANGE_TOOL, async () => {
			pending = this.deps.pendingChange(input.change_id);
			return confirmationOutput(pending, answer === 'declined');
		});
		// A capable client not yet asked gets the form; the text step is the fallback (and the answer to a decline).
		return pending !== undefined && elicit && answer === 'none' ? askToConfirm(pending) : step;
	}
}
