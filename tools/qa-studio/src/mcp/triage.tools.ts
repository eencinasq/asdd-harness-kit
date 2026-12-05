/**
 * C03 MCP tools `qa_triage` and `qa_triage_action` (design §3.2, §5.5, §6; ADR-002, ADR-005, ADR-006; REQ-004 c1, c3,
 * c5, c6, c7, c12, c13, c14).
 *
 * Handlers stay thin: zod input -> one A06 service -> the C06 presenter. Every result links the Triage view.
 * - `qa_triage` (model + app) takes ONE of: `source` (local `paths` or a `github_run`; none = the configured results
 *   locations) -> `TriageService.read`; `run_id` -> `TriageService.poll` (c5); `triage_id` with optional `labels` ->
 *   `TriageService.setLabels`. A read still running at the 8 s budget answers `status: running` with the `run_id`
 *   (c5, c6); a done answer carries `triage_id`, the `groups` with each result's case link and masked evidence (c3) and
 *   the `unparsed` files (c7).
 * - `qa_triage_action` (model + app) routes `action` (c13, c14, c12): `report_bug` -> `ReportBugService.reportBug`
 *   (text only), `mark_flaky` -> `MarkFlakyService.markFlaky` (a reviewable change, unlinked results skipped and named),
 *   `fix_test` -> `TriageFixTestService.fixTest` with `healer` defaulting to `playwright-mcp` (REQ-004 c16; spec 1.2.5,
 *   sess-qa-studio-391); `test-agents` is explicit (c12). QA Studio runs nothing.
 *
 * Paging (ADR-006, `sess-qa-studio-207`): `qa_triage` pages `groups` and `unparsed`; `fix_test` pages `items`;
 * `mark_flaky` pages the change `files` (as `qa_submit_change` does). Every other key is header data.
 *
 * Composition (binding): {@link createTriageServices} shares ONE app-wide `JobRunner` (so a `run_id` survives between
 * calls) and the app-wide session store (triage snapshots, pending changes). Per call it builds P01 over the root, the
 * Allure reader WITH `testDir` = the effective Playwright test location, the Bruno reader, both scanners (case links
 * for untagged results), the GitHub artifact source with `resolveRunRef` over the project fs, and a node:crypto SHA-256.
 * Mark-flaky rewrites case files with {@link setFlakyInCaseYaml} (AD07 document API): only the `flaky` map changes,
 * comments, key order and every other byte are kept (TL sess-qa-studio-329).
 */

import { createHash } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import { Tool } from '@nestjs/mcp';
import * as z from 'zod';

import { AllureResultsReader } from '../adapters/allure-reader.ts';
import { BrunoReportReader } from '../adapters/bruno-report-reader.ts';
import { BrunoScanner } from '../adapters/bruno-scanner.ts';
import { GithubActionsArtifactSource, resolveRunRef } from '../adapters/github-actions.ts';
import { NodeProjectFs } from '../adapters/node-project-fs.ts';
import { PlaywrightScanner } from '../adapters/playwright-scanner.ts';
import { parseYaml, parseYamlDocument, stringifyYamlDocument } from '../adapters/yaml-codec.ts';
import { JobRunner } from '../application/job-runner.ts';
import type { ProjectContext } from '../application/project-context.ts';
import { MAX_CHANGE_FILES, ReviewableChangeService } from '../application/reviewable-change.service.ts';
import type { SessionStore } from '../application/session-store.ts';
import {
	type TriageAnswer,
	type TriageDone,
	type TriageGroup,
	type TriageResult,
	TriageService,
	type TriageSnapshot,
	type TriageSourceInput,
} from '../application/triage.service.ts';
import {
	DEFAULT_HEALER,
	type FixTestResult,
	HEALERS,
	type Healer,
	TriageFixTestService,
} from '../application/triage-fix-test.ts';
import {
	type FlakyMap,
	type MarkFlakyInput,
	type MarkFlakyResult,
	MarkFlakyService,
} from '../application/triage-mark-flaky.ts';
import { type ReportBugResult, ReportBugService } from '../application/triage-report-bug.ts';
import type { HostWarning } from '../domain/content-policy.ts';
import { createRedactor } from '../domain/redaction.ts';
import { TC_ID_PATTERN } from '../domain/tc-id.ts';
import type { ArtifactSource, EventLog } from '../ports/index.ts';
import { appToolMeta, viewResourceUri } from './mcp-app.util.ts';
import { QaTriageActionOutput, QaTriageOutput } from './output-schemas.ts';
import type { ItemRef, PresentedResult, ResultPresenter, SummaryItem, ToolOutput } from './result-presenter.ts';

export const TRIAGE_TOOL = 'qa_triage';
export const TRIAGE_ACTION_TOOL = 'qa_triage_action';

/** `qa_triage_action` actions (design §6, the qa-triage prompt). */
export const TRIAGE_ACTIONS = ['fix_test', 'report_bug', 'mark_flaky'] as const;
export type TriageActionName = (typeof TRIAGE_ACTIONS)[number];

/** Paged lists (ADR-006): `qa_triage`, then the actions that return lists. */
export const TRIAGE_PAGED_LISTS = ['groups', 'unparsed'] as const;
export const FIX_TEST_PAGED_LISTS = ['items'] as const;
export const MARK_FLAKY_PAGED_LISTS = ['files', 'not_selected'] as const;

/** Most labels accepted in one call, and the longest label text accepted before the service trims it. */
export const MAX_LABELS = 200;
export const MAX_LABEL_INPUT = 1000;

// ---- services and dependencies ----

export type TriageReader = Pick<TriageService, 'read' | 'poll' | 'setLabels'>;
export type BugReporter = Pick<ReportBugService, 'reportBug'>;
export type FlakyMarker = Pick<MarkFlakyService, 'markFlaky'>;
export type TestFixer = Pick<TriageFixTestService, 'fixTest'>;

type Factory<T> = (ctx: ProjectContext) => T | Promise<T>;

/**
 * Dependencies of {@link TriageTools}. Production: `{ presenter, openContext, ...createTriageServices(...) }`.
 * Every factory must share the app-wide session store; `triage` must share ONE app-wide job runner.
 */
export interface TriageToolDeps {
	/** The one app-wide C06 presenter. */
	readonly presenter: ResultPresenter;
	/** Opens the project context for this call (root per ADR-007; throws `PROJECT_ROOT_INVALID`). */
	readonly openContext: () => Promise<ProjectContext>;
	/** A06 read, poll and labels over the context. */
	readonly triage: Factory<TriageReader>;
	/** A06 report-bug over the context. */
	readonly reportBug: Factory<BugReporter>;
	/** A06 mark-flaky over the context. */
	readonly markFlaky: Factory<FlakyMarker>;
	/** A06 fix-test over the context. */
	readonly fixTest: Factory<TestFixer>;
}

export const TRIAGE_TOOL_DEPS = Symbol('TRIAGE_TOOL_DEPS');

export interface TriageServicesOptions {
	/** The app-wide session store (triage snapshots and pending changes live here between calls). */
	readonly sessions: SessionStore;
	/** The app-wide job runner of triage reads; one is created for this composition when absent. */
	readonly jobs?: JobRunner<TriageSnapshot>;
	/** Environment for D10 (secret values) and the GitHub token; defaults to `process.env`. */
	readonly env?: Readonly<Record<string, string | undefined>>;
	/** P04 override (tests); defaults to the GitHub REST adapter over `env`. */
	readonly artifacts?: ArtifactSource;
	/** Synchronous read budget in ms; defaults to the service's 8 s. */
	readonly budgetMs?: number;
	/** Clock in ms (flaky `marked_at`, `read_at`); defaults to `Date.now`. */
	readonly now?: () => number;
	/** Design §8 domain events, passed to the services. */
	readonly events?: EventLog;
}

/** SHA-256 of the UTF-8 text as lower-case hex (node:crypto). */
export const sha256Hex = (text: string): string => createHash('sha256').update(text, 'utf8').digest('hex');

interface YamlRange {
	readonly range?: readonly [number, number, number] | null;
}

interface YamlPairLike {
	readonly key: unknown;
	readonly value: unknown;
}

function rangeOf(node: unknown): readonly [number, number, number] | undefined {
	const range = (node as YamlRange | null)?.range;
	return range ?? undefined;
}

function scalarValue(node: unknown): unknown {
	return node !== null && typeof node === 'object' && 'value' in node ? (node as { value: unknown }).value : node;
}

/** The `flaky:` block for `flaky`, as the AD07 document API stringifies it (`flaky:\n  marked_at: ...\n`). */
function flakyBlock(flaky: FlakyMap): string {
	const doc = parseYamlDocument('');
	doc.set('flaky', doc.createNode({ ...flaky }));
	return stringifyYamlDocument(doc);
}

/**
 * Returns the case file `text` with its `flaky` map set to `flaky`, keeping comments, key order and every other byte
 * (TL sess-qa-studio-329). The AD07 document locates the existing `flaky` pair (replaced in place) or the end of the
 * root mapping (the block is added there); only that span of the text changes. When the text cannot be spliced so
 * (e.g. a flow-style root mapping), it falls back to the document `set` and `stringifyYamlDocument`, which keeps the
 * comments and key order but may normalize formatting. Throws `CONFIG_INVALID` for text AD07 cannot parse.
 */
export function setFlakyInCaseYaml(text: string, flaky: FlakyMap): string {
	const doc = parseYamlDocument(text);
	const block = flakyBlock(flaky);
	const root = doc.contents as { items?: readonly YamlPairLike[] } | null;
	const items = root !== null && Array.isArray(root.items) ? root.items : undefined;
	let spliced: string | undefined;
	if (items !== undefined) {
		const pair = items.find((p) => scalarValue(p.key) === 'flaky');
		const keyRange = pair === undefined ? undefined : rangeOf(pair.key);
		const valueRange = pair === undefined ? undefined : rangeOf(pair.value);
		const mapRange = rangeOf(root);
		if (pair !== undefined && keyRange !== undefined && valueRange !== undefined) {
			spliced = text.slice(0, keyRange[0]) + block + text.slice(valueRange[2]);
		} else if (pair === undefined && mapRange !== undefined) {
			const head = text.slice(0, mapRange[2]);
			spliced = `${head}${head === '' || head.endsWith('\n') ? '' : '\n'}${block}${text.slice(mapRange[2])}`;
		}
	}
	if (spliced !== undefined && sameFlaky(spliced, flaky)) return spliced;
	doc.set('flaky', doc.createNode({ ...flaky }));
	return stringifyYamlDocument(doc);
}

function sameFlaky(text: string, flaky: FlakyMap): boolean {
	try {
		const data = parseYaml(text) as { flaky?: unknown } | null;
		return JSON.stringify(data?.flaky) === JSON.stringify({ ...flaky });
	} catch {
		return false;
	}
}

/**
 * Production factories for {@link TriageToolDeps} (see the module comment for the composition rules).
 */
export function createTriageServices(
	options: TriageServicesOptions,
): Pick<TriageToolDeps, 'triage' | 'reportBug' | 'markFlaky' | 'fixTest'> {
	const { sessions, events } = options;
	const env = options.env ?? process.env;
	const jobs = options.jobs ?? new JobRunner<TriageSnapshot>();
	const redactor = createRedactor({ env });
	const artifacts = options.artifacts ?? new GithubActionsArtifactSource({ env });
	const now = options.now ?? Date.now;
	const open = (ctx: ProjectContext) => NodeProjectFs.open(ctx.project.root);

	return {
		triage: async (ctx) => {
			const fs = await open(ctx);
			const testDir = ctx.testLocations.playwright.location;
			return new TriageService({
				readers: [
					new AllureResultsReader(fs, { redactor, ...(testDir === undefined ? {} : { testDir }) }),
					new BrunoReportReader(fs, { redactor }),
				],
				scanners: [new PlaywrightScanner(fs), new BrunoScanner(fs)],
				artifacts,
				resolveRun: (input) => resolveRunRef(input, fs),
				store: sessions,
				jobs,
				context: ctx,
				sha256: sha256Hex,
				redactor,
				now,
				...(options.budgetMs === undefined ? {} : { budgetMs: options.budgetMs }),
				...(events === undefined ? {} : { events }),
			});
		},
		reportBug: async (ctx) =>
			new ReportBugService({
				fs: await open(ctx),
				parseCase: (text, source) => parseYaml(text, { source }),
				store: sessions,
				env,
				...(events === undefined ? {} : { events }),
			}),
		markFlaky: async (ctx) => {
			const fs = await open(ctx);
			return new MarkFlakyService({
				fs,
				store: sessions,
				changes: new ReviewableChangeService({
					fs,
					store: sessions,
					context: ctx,
					hash: sha256Hex,
					...(events === undefined ? {} : { events }),
				}),
				parse: (text) => parseYaml(text),
				setFlaky: setFlakyInCaseYaml,
				now,
				redactor,
				...(events === undefined ? {} : { events }),
			});
		},
		fixTest: async (ctx) =>
			new TriageFixTestService({
				fs: await open(ctx),
				store: sessions,
				context: ctx,
				redactor,
				...(events === undefined ? {} : { events }),
			}),
	};
}

// ---- input schemas ----

const IdSchema = z.string().min(1).max(200);

export const TriageSourceSchema = z
	.object({
		paths: z
			.array(z.string().min(1).max(1024))
			.max(50)
			.optional()
			.describe('Project-relative results files or folders (Allure results, Bruno JSON or JUnit reports).'),
		github_run: z
			.string()
			.min(1)
			.max(500)
			.optional()
			.describe('A GitHub Actions run: its URL, owner/repo#id, or a bare id (github_actions.repository or origin).'),
	})
	.refine((s) => !(s.github_run !== undefined && (s.paths?.length ?? 0) > 0), {
		message: 'give paths or github_run, not both',
	});

export const TriageInputSchema = z
	.object({
		source: TriageSourceSchema.optional().describe(
			'What to read. Omit (with no run_id or triage_id) to read the configured results locations.',
		),
		run_id: IdSchema.optional().describe('Poll a read that answered status running (REQ-004 c5).'),
		triage_id: IdSchema.optional().describe('A triage to show again or to label.'),
		labels: z
			.array(z.object({ group_id: z.string().min(1).max(64), label: z.string().max(MAX_LABEL_INPUT) }))
			.max(MAX_LABELS)
			.optional()
			.describe('With triage_id: a short label per group; an empty label restores the default.'),
	})
	.superRefine((input, ctx) => {
		const modes = [input.source, input.run_id, input.triage_id].filter((v) => v !== undefined).length;
		if (modes > 1) ctx.addIssue({ code: 'custom', message: 'give only one of source, run_id or triage_id' });
		if (input.labels !== undefined && input.triage_id === undefined) {
			ctx.addIssue({ code: 'custom', path: ['labels'], message: 'labels need triage_id' });
		}
	});
export type TriageToolInput = z.input<typeof TriageInputSchema>;

/**
 * `case_ids` of `mark_flaky` (TL sess-qa-studio-358): 1 to {@link MAX_CHANGE_FILES} unique case ids. Given with any
 * other action it is refused (not ignored), so a caller never believes a subset was applied where it was not.
 */
export const CaseIdsSchema = z
	.array(z.string().regex(TC_ID_PATTERN))
	.min(1)
	.max(MAX_CHANGE_FILES)
	.refine((ids) => new Set(ids).size === ids.length, { message: 'case_ids must be unique' })
	.describe(
		`mark_flaky only: mark just these cases of the group (1-${MAX_CHANGE_FILES} unique ids such as TC-007, each linked by a failed result of the group). Omit to mark every linked case.`,
	);

export const TriageActionInputSchema = z
	.object({
		triage_id: IdSchema.describe('The triage_id returned by qa_triage.'),
		group_id: z.string().min(1).max(64).describe('The failure group, e.g. FG-3f9a1c2e.'),
		action: z
			.enum(TRIAGE_ACTIONS)
			.describe(
				'fix_test: healing directions per failed test; report_bug: bug-report text; mark_flaky: a reviewable change flagging each linked case (or only case_ids) flaky.',
			),
		healer: z
			.enum(HEALERS)
			.optional()
			.describe(
				`fix_test on web tests only. ${DEFAULT_HEALER} (default): a healing brief for Playwright MCP. test-agents: a Playwright Test Agents healer directive, for hosts with Test Agents; this option is not verified by the P0 spike.`,
			),
		case_ids: CaseIdsSchema.optional(),
	})
	.superRefine((input, ctx) => {
		if (input.case_ids !== undefined && input.action !== 'mark_flaky') {
			ctx.addIssue({ code: 'custom', path: ['case_ids'], message: 'case_ids applies to action mark_flaky only' });
		}
	});
export type TriageActionToolInput = z.input<typeof TriageActionInputSchema>;

// ---- presentation ----

function json<T>(value: T): T {
	return JSON.parse(JSON.stringify(value)) as T;
}

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

function groupDetail(group: TriageGroup): string {
	const sig = group.signature;
	const what =
		group.kind === 'host'
			? `connection failures on ${group.host ?? 'one host'}`
			: sig === undefined
				? group.kind
				: `${sig.failure_class} | ${sig.message} | ${sig.location}`;
	const source = group.label_source === 'host' ? ` (default: ${group.default_label})` : '';
	return `${what}; ${plural(group.results.length, 'failed result')}${source}`;
}

function resultDetail(result: TriageResult): string {
	const e = result.evidence;
	return [
		`case: ${result.case_link ?? 'no case link'}; ${result.framework} ${result.status}`,
		`error: ${e.message}`,
		...(e.trace_frame === undefined ? [] : [`at: ${e.trace_frame}`]),
		...(e.failing_check === undefined ? [] : [`failing check: ${e.failing_check}`]),
		...(e.attachments.length === 0
			? []
			: [
					`attachments: ${e.attachments.map((a) => (a.type === undefined ? a.name : `${a.name} (${a.type})`)).join(', ')}`,
				]),
	].join('\n');
}

function runningOutput(runId: string): ToolOutput {
	return {
		title: `Triage is still reading results (run_id ${runId}). Call ${TRIAGE_TOOL} again with {"run_id": "${runId}"}.`,
		items: [{ name: 'run_id', detail: runId }],
		data: { status: 'running', run_id: runId },
		status: 'running',
	};
}

function doneOutput(answer: TriageDone): ToolOutput {
	const items: SummaryItem[] = [];
	const itemRefs: (ItemRef | null)[] = [];
	const header = (name: string, detail?: string): void => {
		items.push(detail === undefined ? { name } : { name, detail });
		itemRefs.push(null);
	};
	const c = answer.counts;
	header(
		'counts',
		`${plural(c.results, 'result')} read, ${plural(c.failed, 'failed result')} in ${plural(c.groups, 'group')}, ${plural(c.unparsed, 'unparsed file')}`,
	);
	if (answer.results_note !== undefined) header('results_note', answer.results_note);
	answer.groups.forEach((group, index) => {
		const ref: ItemRef = { list: 'groups', index };
		items.push({ name: `${group.group_id} ${group.label}`, detail: groupDetail(group) });
		itemRefs.push(ref);
		group.results.forEach((result, k) => {
			items.push({ name: `${group.group_id} result ${k + 1}: ${result.test}`, detail: resultDetail(result) });
			itemRefs.push(ref);
		});
	});
	answer.unparsed.forEach((u, index) => {
		items.push({ name: `unparsed ${u.path}`, detail: u.reason });
		itemRefs.push({ list: 'unparsed', index });
	});
	for (const m of answer.missing) header('missing location', m);
	for (const s of answer.skipped) header(`skipped artifact ${s.name}`, s.reason);
	for (const g of answer.unknown_groups ?? []) header('unknown group', g);
	if (answer.groups.length > 0) {
		header(
			'next',
			`Label groups with ${TRIAGE_TOOL} {triage_id, labels}; act on a group with ${TRIAGE_ACTION_TOOL} {triage_id: "${answer.triage_id}", group_id, action: fix_test | report_bug | mark_flaky}.`,
		);
	}
	return {
		title: `Triage ${answer.triage_id}: ${plural(c.groups, 'failure group')} from ${plural(c.failed, 'failed result')}, ${plural(c.unparsed, 'unparsed file')}.`,
		items,
		itemRefs,
		pagedLists: [...TRIAGE_PAGED_LISTS],
		data: json(answer) as unknown as Record<string, unknown>,
		budget: { results: c.results },
	};
}

function triageOutput(answer: TriageAnswer): ToolOutput {
	return answer.status === 'running' ? runningOutput(answer.run_id) : doneOutput(answer);
}

function reportBugOutput(result: ReportBugResult): ToolOutput {
	const blocks = result.text.split(/\n{2,}/).filter((b) => b.trim() !== '');
	const items = blocks.map((block) => {
		const [first = '', ...rest] = block.split('\n');
		return rest.length === 0 ? { name: first } : { name: first, detail: rest.join('\n') };
	});
	return {
		title: `Bug report for ${result.group_id}: text only, nothing sent or written. Paste it into your tracker.`,
		items,
		data: { action: 'report_bug', triage_id: result.triage_id, group_id: result.group_id, text: result.text },
	};
}

function warningMessage(w: HostWarning): string {
	return w.reason === 'unreviewed_host'
		? `unreviewed host ${w.expression}`
		: `runtime-built URL (${w.reason}), not checked: ${w.expression}`;
}

function markFlakyOutput(result: MarkFlakyResult, triageId: string): ToolOutput {
	const items: SummaryItem[] = [];
	const itemRefs: (ItemRef | null)[] = [];
	result.files.forEach((f, index) => {
		items.push({ name: `${f.action} ${f.path}`, detail: f.diff });
		itemRefs.push({ list: 'files', index });
	});
	for (const s of result.skipped) {
		items.push({ name: `skipped ${s.test}`, detail: `${s.code}: ${s.reason}` });
		itemRefs.push(null);
	}
	// TL sess-qa-studio-369: linked cases left out by case_ids are named, never dropped silently.
	result.not_selected.forEach((n, index) => {
		items.push({ name: `not selected ${n.case_id}`, detail: `linked by ${n.test} (not marked)` });
		itemRefs.push({ list: 'not_selected', index });
	});
	for (const w of result.warnings) {
		items.push({ name: `warning ${w.path}:${w.line}`, detail: warningMessage(w) });
		itemRefs.push(null);
	}
	const notSelected =
		result.not_selected.length > 0 ? `, ${result.not_selected.length} linked case(s) not selected` : '';
	return {
		title: `Mark flaky ${result.group_id}: change ${result.change_id} flags ${plural(result.marked.length, 'case')}, ${result.skipped.length} result(s) skipped${notSelected}; nothing written. Accept or reject with qa_resolve_change.`,
		items,
		itemRefs,
		pagedLists: [...MARK_FLAKY_PAGED_LISTS],
		data: {
			action: 'mark_flaky',
			triage_id: triageId,
			group_id: result.group_id,
			change_id: result.change_id,
			purpose: result.purpose,
			status: 'pending',
			files: result.files.map((f) => ({ path: f.path, action: f.action, diff: f.diff })),
			warnings: result.warnings.map((w) => ({ ...w, message: warningMessage(w) })),
			marked: json(result.marked),
			skipped: json(result.skipped),
			not_selected: json(result.not_selected),
		},
	};
}

function fixTestOutput(result: FixTestResult): ToolOutput {
	const items: SummaryItem[] = [];
	const itemRefs: (ItemRef | null)[] = [];
	const header = (name: string, detail?: string): void => {
		items.push(detail === undefined ? { name } : { name, detail });
		itemRefs.push(null);
	};
	header('healer', result.healer);
	header('allowlist', result.allowlist.origins.join(', '));
	result.items.forEach((item, index) => {
		items.push({ name: `${item.kind} ${item.test}`, detail: item.directive.join('\n') });
		itemRefs.push({ list: 'items', index });
	});
	for (const s of result.skipped) header(`skipped ${s.test}`, s.reason);
	for (const w of result.warnings) header('warning', w);
	header('next', result.next_step);
	return {
		title: `Fix test ${result.group_id}: ${plural(result.items.length, 'item')} for the host (healer ${result.healer}). QA Studio runs nothing; submit edits with ${result.submit_tool}.`,
		items,
		itemRefs,
		pagedLists: [...FIX_TEST_PAGED_LISTS],
		data: json(result) as unknown as Record<string, unknown>,
	};
}

const TRIAGE_VIEW = viewResourceUri('triage');

@Injectable()
export class TriageTools {
	constructor(@Inject(TRIAGE_TOOL_DEPS) private readonly deps: TriageToolDeps) {}

	@Tool({
		name: TRIAGE_TOOL,
		title: 'Triage test results',
		description:
			'Read Playwright (Allure) and Bruno results and group the failures by signature, each result with its case link and masked evidence; unparseable files are named. Give ONE of: source (paths, or github_run as a URL or owner/repo#id; omit everything to read the configured results locations), run_id (poll a read that answered status running), or triage_id with labels (label groups). QA Studio never runs tests.',
		inputSchema: TriageInputSchema,
		outputSchema: QaTriageOutput,
		annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
		_meta: appToolMeta(TRIAGE_VIEW),
	})
	triage(args: TriageToolInput): Promise<PresentedResult> {
		return this.deps.presenter.run(TRIAGE_TOOL, async () => {
			const service = await this.deps.triage(await this.deps.openContext());
			if (args.run_id !== undefined) return triageOutput(service.poll(args.run_id));
			if (args.triage_id !== undefined) return triageOutput(service.setLabels(args.triage_id, args.labels ?? []));
			const source: TriageSourceInput = {
				...(args.source?.paths === undefined ? {} : { paths: args.source.paths }),
				...(args.source?.github_run === undefined ? {} : { github_run: args.source.github_run }),
			};
			return triageOutput(await service.read(source));
		});
	}

	@Tool({
		name: TRIAGE_ACTION_TOOL,
		title: 'Act on a failure group',
		description: `Act on one failure group of a triage. fix_test: per failed test, a healing brief for Playwright MCP (healer playwright-mcp, the default), a Test Agents healer directive (healer test-agents, explicit, not verified by the P0 spike) or a Bruno regeneration, to submit with qa_submit_change. report_bug: bug-report text from the case files and evidence (nothing is sent). mark_flaky: a reviewable change flagging each linked case flaky (at most ${MAX_CHANGE_FILES}; give case_ids to mark a subset); unlinked results are skipped and named. Nothing is written until the engineer accepts.`,
		inputSchema: TriageActionInputSchema,
		outputSchema: QaTriageActionOutput,
		annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: false },
		_meta: appToolMeta(TRIAGE_VIEW),
	})
	triageAction(args: TriageActionToolInput): Promise<PresentedResult> {
		return this.deps.presenter.run(TRIAGE_ACTION_TOOL, async () => {
			const ctx = await this.deps.openContext();
			const { triage_id, group_id } = args;
			switch (args.action) {
				case 'report_bug':
					return reportBugOutput(await (await this.deps.reportBug(ctx)).reportBug(triage_id, group_id));
				case 'mark_flaky': {
					const input: MarkFlakyInput = {
						triage_id,
						group_id,
						...(args.case_ids === undefined ? {} : { case_ids: args.case_ids }),
					};
					return markFlakyOutput(await (await this.deps.markFlaky(ctx)).markFlaky(input), triage_id);
				}
				case 'fix_test': {
					const healer: Healer = args.healer ?? DEFAULT_HEALER;
					return fixTestOutput(await (await this.deps.fixTest(ctx)).fixTest({ triage_id, group_id, healer }));
				}
			}
		});
	}
}
