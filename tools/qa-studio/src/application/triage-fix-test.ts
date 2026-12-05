/**
 * A06 triage action fix-test (design §2 A06, §5.5, §6 `qa_triage_action` `fix_test`; ADR-002 S4 Mode A; REQ-004 c9,
 * c12, c16; REQ-003 c13, c14). Application layer: depends on `src/ports`, `src/domain` and other application modules.
 *
 * QA Studio heals nothing and runs nothing (REQ-004 c8, REQ-003 c11): this service returns what the MCP host must do.
 * 1. Gate: the environment allowlist must be present and non-empty, else `ENV_ALLOWLIST_EMPTY` before anything is read
 *    or directed (REQ-003 c14). An allowlist that an invalid config made unreadable counts as absent (design §3.5).
 * 2. The group comes from the live triage snapshot (`findTriageGroup`; an unknown one is `RESULT_EXPIRED`).
 * 3. One item per failed result of the group, each with its own change key and the Mode A staging rule
 *    (`$TMPDIR/qa-studio/<change-key>/`), and each asking the host to submit through `qa_submit_change` (c9):
 *    - web, `healer` `playwright-mcp` or omitted (the default, c16; spec 1.2.5, sess-qa-studio-391): a
 *      `healing_brief` with the failed step, the error, the masked evidence and the allowlist; it also says the
 *      explicit `healer: test-agents` option exists for hosts with Playwright Test Agents;
 *    - web, `healer` `test-agents` (explicit, c12; not verified by the P0 spike S4): a `healer_directive` for the
 *      Playwright Test Agents healer, which tells the host to call again without `healer` (the default healing
 *      brief) when it has no Test Agents healer;
 *    - Bruno: a `bru_regeneration` naming the `.bru` path and the masked evidence (c12). The `.bru` content is NOT
 *      returned (TL sess-qa-studio-329): the directive tells the host to read the file from disk at that path. P01
 *      only checks that the path is a regular file of at most {@link MAX_BRU_BYTES} bytes.
 *    Both web branches are always available; no spike result is read (`sess-qa-studio-236`). Mode B is not built.
 * A result whose test path is unsafe (absolute, `..`, a segment starting with `.`) or whose `.bru` is not a readable
 * file is skipped and named. The optional `events` log is accepted; emitting events is TASK-107's job.
 */

import { QaRefusal } from '../domain/errors.ts';
import { createRedactor, type Redactor } from '../domain/redaction.ts';
import type { EventLog, Framework, ProjectFs, RelPath } from '../ports/index.ts';
import { type AllowlistView, type StagingRule, SUBMIT_TOOL, stagingFolder } from './automation.service.ts';
import type { ProjectContext } from './project-context.ts';
import type { SessionStore } from './session-store.ts';
import { findTriageGroup, type TriageEvidence, type TriageResult } from './triage.service.ts';

export const HEALERS = ['test-agents', 'playwright-mcp'] as const;
export type Healer = (typeof HEALERS)[number];
/** REQ-004 c16 (spec 1.2.5, sess-qa-studio-391): no healer means the healing brief for Playwright MCP. */
export const DEFAULT_HEALER: Healer = 'playwright-mcp';

/** Largest `.bru` directed for regeneration; matches the `qa_submit_change` content cap (design §6). */
export const MAX_BRU_BYTES = 1024 * 1024;

/** The parts of the A01 project context the service reads. */
export type FixTestContext = Pick<ProjectContext, 'allowlist' | 'config'>;

export interface TriageFixTestDeps {
	readonly fs: ProjectFs;
	/** The app-wide C10 store holding the triage snapshots. */
	readonly store: Pick<SessionStore, 'get'>;
	/** The current project context (built per call by the composition root). */
	readonly context: FixTestContext;
	/** D10 redactor with the environment injected; the evidence is masked again before output. */
	readonly redactor?: Redactor;
	/** Design §8 domain events; accepted now, emitted by TASK-107. */
	readonly events?: EventLog;
}

export interface FixTestInput {
	readonly triage_id: string;
	readonly group_id: string;
	readonly healer?: Healer;
}

export interface FixTestSubmit {
	readonly tool: typeof SUBMIT_TOOL;
	readonly purpose: 'fix_test';
	readonly case_id?: string;
	/** The project-relative paths the host submits. */
	readonly paths: readonly RelPath[];
}

interface FixTestItemBase {
	/** Display name of the failed result: `<test path> > <title>`. */
	readonly test: string;
	readonly framework: Framework;
	readonly test_path: RelPath;
	readonly title: string;
	/** The case the test is linked to, when it carries a link. */
	readonly case_id?: string;
	readonly change_key: string;
	readonly staging_rule: StagingRule;
	/** Masked evidence (D10, REQ-006 c8): message, trace frame or failing check, attachments by name only. */
	readonly evidence: TriageEvidence;
	readonly submit: FixTestSubmit;
	/** The instructions for the host, one line each. */
	readonly directive: readonly string[];
}

export interface HealerDirective extends FixTestItemBase {
	readonly kind: 'healer_directive';
}

export interface HealingBrief extends FixTestItemBase {
	readonly kind: 'healing_brief';
	readonly failed_step: { readonly title: string; readonly location?: string };
	/** The masked error message. */
	readonly error: string;
	readonly allowlist: AllowlistView;
}

/** The `.bru` at `test_path` is regenerated by the host, which reads it from disk; its content is not returned. */
export interface BruRegeneration extends FixTestItemBase {
	readonly kind: 'bru_regeneration';
}

export type FixTestItem = HealerDirective | HealingBrief | BruRegeneration;

export interface FixTestSkipped {
	readonly test: string;
	readonly test_path: string;
	readonly reason: string;
}

export interface FixTestResult {
	readonly action: 'fix_test';
	readonly triage_id: string;
	readonly group_id: string;
	readonly group_label: string;
	/** The effective healer for web results. */
	readonly healer: Healer;
	readonly allowlist: AllowlistView;
	readonly items: readonly FixTestItem[];
	/** Results with no item: unsafe path, or a `.bru` that is not a readable file. */
	readonly skipped: readonly FixTestSkipped[];
	readonly submit_tool: typeof SUBMIT_TOOL;
	readonly next_step: string;
	readonly warnings: readonly string[];
}

export class TriageFixTestService {
	readonly #deps: TriageFixTestDeps;
	readonly #redactor: Redactor;

	constructor(deps: TriageFixTestDeps) {
		this.#deps = deps;
		this.#redactor = deps.redactor ?? createRedactor();
	}

	async fixTest(input: FixTestInput): Promise<FixTestResult> {
		const allowlist = allowlistView(this.#deps.context);
		const group = findTriageGroup(this.#deps.store, input.triage_id, input.group_id);
		const healer = input.healer ?? DEFAULT_HEALER;
		const items: FixTestItem[] = [];
		const skipped: FixTestSkipped[] = [];

		for (const result of group.results) {
			const path = safePath(result.test_path);
			if (path === undefined) {
				skipped.push(skip(result, 'the test path is not a safe project-relative path'));
				continue;
			}
			const base = this.#base(result, path, `fix-${group.group_id}-${items.length + 1}`);
			if (result.framework === 'bruno') {
				if (!(await this.#isBruFile(path))) {
					skipped.push(skip(result, `${path} is not a readable file (missing, not a file, or over 1 MB)`));
					continue;
				}
				items.push(bruRegeneration(base, allowlist));
			} else if (healer === 'playwright-mcp') {
				items.push(healingBrief(base, allowlist));
			} else {
				items.push(healerDirective(base, allowlist));
			}
		}

		return {
			action: 'fix_test',
			triage_id: input.triage_id,
			group_id: group.group_id,
			group_label: group.label,
			healer,
			allowlist,
			items,
			skipped,
			submit_tool: SUBMIT_TOOL,
			next_step: `For each item, edit the test as directed, write only under its staging folder, then call ${SUBMIT_TOOL} with purpose fix_test; the engineer accepts or rejects each change.`,
			warnings: allowlist.unreviewed.map(
				(o) => `allowlist entry ${o} is unreviewed: review it in qa/qa-studio.yaml (set reviewed: true)`,
			),
		};
	}

	#base(result: TriageResult, path: RelPath, changeKey: string): Base {
		const r = this.#redactor;
		const ev = result.evidence;
		const evidence: TriageEvidence = {
			message: r.redactEvidence(ev.message),
			...(ev.trace_frame === undefined ? {} : { trace_frame: r.redactEvidence(ev.trace_frame) }),
			...(ev.failing_check === undefined ? {} : { failing_check: r.redactEvidence(ev.failing_check) }),
			attachments: ev.attachments.map((a) => r.redactValue({ ...a })),
		};
		const caseId = result.case_link;
		return {
			test: r.redact(result.test),
			framework: result.framework,
			test_path: path,
			title: r.redact(result.title),
			...(caseId === undefined ? {} : { case_id: caseId }),
			change_key: changeKey,
			staging_rule: stagingRule(changeKey, path, caseId),
			evidence,
			submit: {
				tool: SUBMIT_TOOL,
				purpose: 'fix_test',
				...(caseId === undefined ? {} : { case_id: caseId }),
				paths: [path],
			},
		};
	}

	/** Whether `path` is a regular file inside the root of at most {@link MAX_BRU_BYTES} bytes (stat only). */
	async #isBruFile(path: RelPath): Promise<boolean> {
		try {
			const st = await this.#deps.fs.stat(path);
			return st !== null && st.kind === 'file' && st.size <= MAX_BRU_BYTES;
		} catch {
			return false;
		}
	}
}

type Base = Omit<FixTestItemBase, 'directive'>;

// ---- helpers -----------------------------------------------------------------------------------------------------

function allowlistView(context: FixTestContext): AllowlistView {
	const { allowlist, config } = context;
	if (allowlist.state !== 'present' || allowlist.entries.length === 0) {
		const why =
			config.status === 'invalid'
				? `cannot be read: qa/qa-studio.yaml is invalid (${config.keys.join(', ')})`
				: allowlist.state === 'empty'
					? 'is empty'
					: 'is absent';
		throw new QaRefusal(
			'ENV_ALLOWLIST_EMPTY',
			`The environment allowlist ${why}. Set environment_allowlist in qa/qa-studio.yaml with the origins the healer may open; no healing is directed until it is set.`,
			[{ kind: 'key', name: 'environment_allowlist', detail: 'qa/qa-studio.yaml' }],
		);
	}
	const entries = allowlist.entries.map((e) => ({ origin: e.origin, source: e.source, reviewed: e.reviewed }));
	return { origins: entries.map((e) => e.origin), entries, unreviewed: [...allowlist.unreviewed] };
}

/** Design §7: relative, no `..`, no segment starting with `.`, no backslash or drive letter. */
function safePath(raw: string): RelPath | undefined {
	const segments = raw.split('/');
	const bad =
		raw === '' ||
		raw.startsWith('/') ||
		raw.includes('\\') ||
		/^[A-Za-z]:/.test(raw) ||
		segments.some((s) => s === '' || s.startsWith('.'));
	return bad ? undefined : raw;
}

function skip(result: TriageResult, reason: string): FixTestSkipped {
	return { test: result.test, test_path: result.test_path.slice(0, 300), reason };
}

function stagingRule(changeKey: string, path: RelPath, caseId: string | undefined): StagingRule {
	const folder = stagingFolder(changeKey);
	const link = caseId === undefined ? '' : `case_id: "${caseId}", `;
	return {
		folder,
		text: [
			`Write the edited file only under ${folder} or return it inline; never write in the project.`,
			`Then submit with ${SUBMIT_TOOL} {purpose: "fix_test", ${link}files: [{path: "${path}", content}]} with the whole edited file. QA Studio validates it and shows the diff; nothing is written before the engineer accepts.`,
		].join('\n'),
	};
}

function allowlistLines(allowlist: AllowlistView): string[] {
	return [
		`Open only these origins (environment allowlist): ${allowlist.origins.join(', ')}. Any other host is refused at ${SUBMIT_TOOL} (HOST_NOT_ALLOWED).`,
		...(allowlist.unreviewed.length > 0
			? [`Unreviewed allowlist entries (reviewed: false in qa/qa-studio.yaml): ${allowlist.unreviewed.join(', ')}.`]
			: []),
	];
}

function evidenceLines(e: TriageEvidence): string[] {
	return [
		`Error: ${e.message}`,
		...(e.trace_frame === undefined ? [] : [`At: ${e.trace_frame}`]),
		...(e.failing_check === undefined ? [] : [`Failing check: ${e.failing_check}`]),
		...(e.attachments.length > 0
			? [`Attachments (by name; open them locally): ${e.attachments.map((a) => a.path ?? a.name).join(', ')}`]
			: []),
	];
}

function linkLine(base: Base): string[] {
	return base.case_id === undefined
		? []
		: [`Keep the case link @${base.case_id}; never add a requirement reference to the test.`];
}

function healerDirective(base: Base, allowlist: AllowlistView): HealerDirective {
	return {
		kind: 'healer_directive',
		...base,
		directive: [
			`Healer directive for ${base.test}: use the Playwright Test Agents healer to fix ${base.test_path} (QA Studio runs nothing; the healer runs in your host).`,
			'You chose healer: test-agents explicitly; this option is not verified by the P0 spike.',
			'If you have no Test Agents healer, call qa_triage_action again without healer to get the default healing brief for Playwright MCP.',
			...evidenceLines(base.evidence),
			...allowlistLines(allowlist),
			...linkLine(base),
			'Credentials: read any credential from process.env.NAME; never write a credential value in the test.',
			...base.staging_rule.text.split('\n'),
		],
	};
}

function healingBrief(base: Base, allowlist: AllowlistView): HealingBrief {
	const location = base.evidence.trace_frame;
	return {
		kind: 'healing_brief',
		...base,
		failed_step: { title: base.title, ...(location === undefined ? {} : { location }) },
		error: base.evidence.message,
		allowlist,
		directive: [
			`Healing brief for ${base.test}: fix ${base.test_path} with Playwright MCP (QA Studio runs nothing; you drive the browser).`,
			'If this host has the Playwright Test Agents healer, you may call qa_triage_action again with healer: test-agents instead (not verified by the P0 spike).',
			`Failed step: ${base.title}${location === undefined ? '' : ` at ${location}`}`,
			...evidenceLines(base.evidence),
			...allowlistLines(allowlist),
			'Reproduce the step in the browser, read the page snapshot, and fix the locator, wait or assertion; prefer roles, labels and test ids.',
			...linkLine(base),
			'Credentials: read any credential from process.env.NAME; never write a credential value in the test.',
			...base.staging_rule.text.split('\n'),
		],
	};
}

function bruRegeneration(base: Base, allowlist: AllowlistView): BruRegeneration {
	const tag =
		base.case_id === undefined
			? 'Keep the meta block as it is; never add a requirement reference.'
			: `Keep tags: [${base.case_id}] in the meta block; never add a requirement reference.`;
	return {
		kind: 'bru_regeneration',
		...base,
		directive: [
			`Bruno regeneration for ${base.test}: regenerate ${base.test_path} from its current content and the evidence (QA Studio runs nothing; you run Bruno in your host).`,
			`Read the current file from disk at ${base.test_path} (project-relative); QA Studio does not return its content.`,
			...evidenceLines(base.evidence),
			...allowlistLines(allowlist),
			'Any host in the request url or an environment var must be in the allowlist.',
			tag,
			'Credentials: reference any credential as {{process.env.NAME}} (or a vars:secret variable); never write a credential value in the request or an environment file.',
			...base.staging_rule.text.split('\n'),
		],
	};
}
