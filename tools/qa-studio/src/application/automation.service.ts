/**
 * A04 automation service (design §2 A04, §4.3, §5.3, §5.4, §6 `qa_automate`; ADR-002 S4 Mode A; REQ-003 c1, c2, c9,
 * c12, c13, c14). Application layer: depends on `src/ports`, `src/domain` and other application modules only.
 *
 * QA Studio generates nothing and runs nothing (REQ-003 c11): this service returns what the MCP host must do.
 * 1. Gates, in order (§5.3):
 *    - the case must exist and be `approved`; otherwise `CASE_NOT_APPROVED` names the case and its status (c9);
 *    - the environment allowlist must be present and non-empty; otherwise `ENV_ALLOWLIST_EMPTY`, before any directive
 *      is built (c14). An allowlist that an invalid config made unreadable counts as absent (design §3.5).
 * 2. Builds one of three results, each carrying the allowlist with its unreviewed entries flagged (c13, design §4.3):
 *    - web, `generator` `playwright-mcp` or omitted (the default, c1; spec 1.2.5, sess-qa-studio-391): a generation
 *      brief with suggested locators and example paths, which also says the explicit `generator: test-agents` option
 *      exists for hosts with Playwright Test Agents;
 *    - web, `generator` `test-agents` (explicit, c12; not verified by the P0 spike S4): a Playwright Test Agents
 *      directive (plan, `@TC-NNN` tag rule, allowlist origins, the Mode A staging rule, submit with
 *      `qa_submit_change`), which tells the host to call again without `generator` (the default generation brief)
 *      when it has no Test Agents generator;
 *    - API: a Bruno directive (collection, environment names, meta tags rule, `process.env` credential rule) (c2).
 *    Both web branches are always available; no spike result is read (`sess-qa-studio-236`).
 *
 * Conventions (test id attribute, tag style, test suffix, page objects, Bruno environments) come from the config's
 * `conventions` section; an absent item is detected statically with D12 over the files P01 reads.
 * Events (design §8, REQ-006 c6, optional `events`, no-op by default): `allowlist_refusal` (code, case id, the config
 * path) on `ENV_ALLOWLIST_EMPTY`. A throwing event log never changes the result.
 */

import {
	detectBrunoEnvironmentNames,
	extractTestIdAttribute,
	joinRelative,
	type TagStyle,
} from '../domain/conventions.ts';
import { type NamedItem, QaRefusal } from '../domain/errors.ts';
import { isCaseId } from '../domain/tc-id.ts';
import { type TestCase, validateCaseFile } from '../domain/test-case.ts';
import { CASE_STORE_DIR, DEFAULT_PLAYWRIGHT_TEST_SUFFIXES } from '../domain/write-allowlist.ts';
import type { EventLog, ProjectFs, RelPath } from '../ports/index.ts';
import type { ProjectContext } from './project-context.ts';
import { emitEvent } from './reviewable-change.service.ts';

export const GENERATORS = ['test-agents', 'playwright-mcp'] as const;
export type Generator = (typeof GENERATORS)[number];
/** REQ-003 c1 (spec 1.2.5, sess-qa-studio-391): no generator means the generation brief for Playwright MCP. */
export const DEFAULT_GENERATOR: Generator = 'playwright-mcp';

export type AutomationMode = 'test_agents_directive' | 'generation_brief' | 'bruno_directive';

/** The project config that holds the environment allowlist (named by `ENV_ALLOWLIST_EMPTY`). */
const CONFIG_PATH = 'qa/qa-studio.yaml';

/** The Mode A staging root (ADR-002 §3). The host expands `$TMPDIR`; QA Studio never writes there. */
export const STAGING_ROOT = '$TMPDIR/qa-studio';
/** The tool the host submits generated files to. */
export const SUBMIT_TOOL = 'qa_submit_change';
/** Existing tests listed as style examples. */
export const MAX_EXAMPLE_PATHS = 3;
const EXAMPLE_WALK = { maxDepth: 8, maxFiles: 500 } as const;
const DEFAULT_TEST_SUFFIX = '.spec.ts';
const SAFE_STATUS = /^[A-Za-z0-9_-]{1,40}$/;

/** The staging folder for one change key. */
export function stagingFolder(changeKey: string): string {
	return `${STAGING_ROOT}/${changeKey}/`;
}

/** The parts of the A01 project context the service reads. */
export type AutomationContext = Pick<
	ProjectContext,
	'allowlist' | 'testLocations' | 'brunoCollection' | 'playwrightConfig' | 'settings' | 'config'
>;

/** Parses YAML text into a plain value (AD07 `parseYaml`, injected). Throws for text it cannot parse. */
export type CaseTextParser = (text: string, source: string) => unknown;

export interface AutomationServiceDeps {
	readonly fs: ProjectFs;
	readonly parseCase: CaseTextParser;
	/** The current project context (built per call by the composition root). */
	readonly context: AutomationContext;
	/** Design §8 domain events (`allowlist_refusal`). Default: no-op. */
	readonly events?: EventLog;
}

export interface AutomateInput {
	readonly case_id: string;
	readonly generator?: Generator;
}

export interface AllowlistView {
	readonly origins: readonly string[];
	readonly entries: readonly { readonly origin: string; readonly source: string; readonly reviewed: boolean }[];
	/** Origins with `reviewed: false`: effective, but flagged (design §4.3). */
	readonly unreviewed: readonly string[];
}

export interface StagingRule {
	readonly folder: string;
	readonly text: string;
}

export interface SuggestedLocator {
	readonly strategy: 'role' | 'label' | 'test_id' | 'text';
	readonly example: string;
	readonly note: string;
}

export interface AutomationConventions {
	readonly test_suffix: string;
	readonly tag_style: TagStyle;
	readonly test_id_attribute?: string;
	readonly page_objects?: string;
}

export interface BrunoTarget {
	readonly collection?: string;
	readonly environments: readonly string[];
	readonly base_url_variable?: string;
}

export interface AutomationPlan {
	readonly title: string;
	readonly preconditions: readonly string[];
	readonly steps: readonly string[];
	readonly expected: readonly string[];
}

export interface AutomationResult {
	readonly mode: AutomationMode;
	readonly case: TestCase;
	/** The project-relative case file. */
	readonly case_path: RelPath;
	readonly plan: AutomationPlan;
	readonly allowlist: AllowlistView;
	readonly change_key: string;
	readonly staging_rule: StagingRule;
	readonly tag_rule: string;
	readonly credential_rule: string;
	/** The effective test location (Playwright test location or Bruno collection), when known. */
	readonly target_location?: RelPath;
	/** A suggested file path for the new test, inside the target location. */
	readonly target_path?: RelPath;
	/** Existing tests the host may read as style examples. */
	readonly example_paths: readonly RelPath[];
	readonly conventions: AutomationConventions;
	/** Brief only (REQ-003 c12). */
	readonly suggested_locators?: readonly SuggestedLocator[];
	/** API only. */
	readonly bruno?: BrunoTarget;
	/** The instructions for the host, one line each. */
	readonly directive: readonly string[];
	/** Unreviewed allowlist entries, missing locations, ignored arguments. */
	readonly warnings: readonly string[];
}

interface FoundCase {
	readonly path: RelPath;
	readonly case: TestCase;
}

export class AutomationService {
	readonly #deps: AutomationServiceDeps;

	constructor(deps: AutomationServiceDeps) {
		this.#deps = deps;
	}

	async automate(input: AutomateInput): Promise<AutomationResult> {
		const found = await this.#approvedCase(input.case_id);
		const allowlist = this.#gatedAllowlist(found.case.id);
		const tc = found.case;
		const conventions = await this.#conventions();
		const changeKey = `automate-${tc.id}`;
		const staging = stagingRule(changeKey, tc.id);
		const warnings = allowlist.unreviewed.map(
			(o) => `allowlist entry ${o} is unreviewed: review it in qa/qa-studio.yaml (set reviewed: true)`,
		);
		const base = {
			case: tc,
			case_path: found.path,
			plan: planOf(tc),
			allowlist,
			change_key: changeKey,
			staging_rule: staging,
			conventions,
		};

		if (tc.type === 'API') {
			if (input.generator !== undefined) {
				warnings.push(`generator ${input.generator} is ignored: it applies to web cases only`);
			}
			return this.#bruno(base, warnings);
		}
		return this.#web(base, input.generator ?? DEFAULT_GENERATOR, warnings);
	}

	// ---- gates ------------------------------------------------------------------------------------------------------

	async #approvedCase(caseId: string): Promise<FoundCase> {
		if (!isCaseId(caseId)) throw notApproved(caseId, 'not_found', 'is not a case id (TC-NNN)');
		const { fs, parseCase } = this.#deps;
		const walk = await fs.walk(CASE_STORE_DIR, { suffixes: ['.yaml'] });
		const paths = walk.files.filter((p) => basename(p) === `${caseId}.yaml`);
		if (paths.length === 0) throw notApproved(caseId, 'not_found', `has no case file under ${CASE_STORE_DIR}`);
		if (paths.length > 1) {
			throw notApproved(
				caseId,
				'duplicate',
				'has more than one case file',
				paths.map((p) => ({ kind: 'file', name: p, detail: 'duplicate id' })),
			);
		}
		const path = paths[0] as RelPath;
		let data: unknown;
		try {
			data = parseCase(await fs.readText(path), path);
		} catch {
			throw notApproved(caseId, 'invalid', `${path} cannot be read or parsed as YAML`, [{ kind: 'file', name: path }]);
		}
		const raw = isRecord(data) ? data.status : undefined;
		if (raw !== 'approved') {
			const status = raw === undefined ? 'missing' : typeof raw === 'string' && SAFE_STATUS.test(raw) ? raw : 'invalid';
			throw notApproved(caseId, status, `has status ${status}`, [{ kind: 'file', name: path }]);
		}
		const v = validateCaseFile(path, data);
		if (!v.ok) {
			throw notApproved(caseId, 'invalid', `${path} is not a valid case file`, [
				{ kind: 'file', name: path },
				...v.errors.map((e): NamedItem => ({ kind: 'field', name: e.field, detail: e.message })),
			]);
		}
		return { path, case: v.case };
	}

	/** {@link #allowlist}, logging `allowlist_refusal` when it refuses. */
	#gatedAllowlist(caseId: string): AllowlistView {
		try {
			return this.#allowlist();
		} catch (error) {
			const { events } = this.#deps;
			if (events !== undefined && error instanceof QaRefusal) {
				emitEvent(events, 'allowlist_refusal', { code: error.code, case_id: caseId, paths: [CONFIG_PATH] });
			}
			throw error;
		}
	}

	#allowlist(): AllowlistView {
		const { allowlist, config } = this.#deps.context;
		if (allowlist.state !== 'present' || allowlist.entries.length === 0) {
			const why =
				config.status === 'invalid'
					? `cannot be read: qa/qa-studio.yaml is invalid (${config.keys.join(', ')})`
					: allowlist.state === 'empty'
						? 'is empty'
						: 'is absent';
			throw new QaRefusal(
				'ENV_ALLOWLIST_EMPTY',
				`The environment allowlist ${why}. Set environment_allowlist in qa/qa-studio.yaml with the origins the generator may open; no generation is directed until it is set.`,
				[{ kind: 'key', name: 'environment_allowlist', detail: CONFIG_PATH }],
			);
		}
		const entries = allowlist.entries.map((e) => ({ origin: e.origin, source: e.source, reviewed: e.reviewed }));
		return { origins: entries.map((e) => e.origin), entries, unreviewed: [...allowlist.unreviewed] };
	}

	// ---- conventions ------------------------------------------------------------------------------------------------

	async #conventions(): Promise<AutomationConventions> {
		const set = this.#deps.context.settings?.conventions;
		const testIdAttribute = set?.playwright_test_id_attribute ?? (await this.#detectTestIdAttribute());
		return {
			test_suffix: set?.playwright_test_suffix ?? DEFAULT_TEST_SUFFIX,
			tag_style: set?.playwright_tag_style ?? 'tag-option',
			...(testIdAttribute === undefined ? {} : { test_id_attribute: testIdAttribute }),
			...(set?.playwright_page_objects === undefined ? {} : { page_objects: set.playwright_page_objects }),
		};
	}

	async #detectTestIdAttribute(): Promise<string | undefined> {
		const config = this.#deps.context.playwrightConfig;
		if (config === undefined) return undefined;
		try {
			const d = extractTestIdAttribute(await this.#deps.fs.readText(config));
			return d.status === 'detected' ? d.value : undefined;
		} catch {
			return undefined;
		}
	}

	async #examples(location: RelPath, keep: (path: RelPath) => boolean, suffixes: readonly string[]) {
		try {
			const walk = await this.#deps.fs.walk(location, { ...EXAMPLE_WALK, suffixes });
			return walk.files.filter(keep).slice(0, MAX_EXAMPLE_PATHS);
		} catch {
			return [];
		}
	}

	// ---- web --------------------------------------------------------------------------------------------------------

	async #web(base: Base, generator: Generator, warnings: string[]): Promise<AutomationResult> {
		const tc = base.case;
		const location = this.#deps.context.testLocations.playwright.location;
		const { conventions } = base;
		const suffixes = [...new Set([conventions.test_suffix, ...DEFAULT_PLAYWRIGHT_TEST_SUFFIXES])];
		const examples = location === undefined ? [] : await this.#examples(location, () => true, suffixes);
		const target =
			location === undefined ? undefined : joinRelative(location, `${slug(tc.title)}${conventions.test_suffix}`);
		if (location === undefined) {
			warnings.push(
				'no Playwright test location is known: set frameworks.playwright.test_location in qa/qa-studio.yaml, or the change will be refused (PATH_NOT_ALLOWED)',
			);
		}
		const tagRule = webTagRule(tc, conventions.tag_style);
		const credentialRule = webCredentialRule(tc);
		const brief = generator === 'playwright-mcp';
		const locators = brief ? suggestedLocators(tc, conventions.test_id_attribute) : undefined;

		const lines: string[] = brief
			? [
					`Generation brief for ${tc.id}: write a Playwright test with Playwright MCP (QA Studio runs nothing; you drive the browser).`,
					'If this host has Playwright Test Agents, you may call qa_automate again with generator: test-agents instead (not verified by the P0 spike).',
				]
			: [
					`Test Agents directive for ${tc.id}: use the Playwright Test Agents planner and generator to write a Playwright test (QA Studio runs nothing; the agents run in your host).`,
					'You chose generator: test-agents explicitly; this option is not verified by the P0 spike.',
					'If you have no Test Agents generator, call qa_automate again without generator to get the default generation brief (generator: playwright-mcp).',
				];
		lines.push(...planLines(base.plan));
		lines.push(...allowlistLines(base.allowlist));
		lines.push(`Tag: ${tagRule}`);
		lines.push(`Credentials: ${credentialRule}`);
		if (target !== undefined) lines.push(`Target file: ${target} (test location ${location}).`);
		if (examples.length > 0) lines.push(`Follow the style of: ${examples.join(', ')}.`);
		if (conventions.page_objects !== undefined) lines.push(`Reuse page objects from ${conventions.page_objects}.`);
		if (locators !== undefined) {
			lines.push('Locators, in order of preference:');
			for (const l of locators) lines.push(`- ${l.example}: ${l.note}`);
		}
		lines.push(...base.staging_rule.text.split('\n'));

		return {
			mode: brief ? 'generation_brief' : 'test_agents_directive',
			...base,
			tag_rule: tagRule,
			credential_rule: credentialRule,
			...(location === undefined ? {} : { target_location: location }),
			...(target === undefined ? {} : { target_path: target }),
			example_paths: examples,
			...(locators === undefined ? {} : { suggested_locators: locators }),
			directive: lines,
			warnings,
		};
	}

	// ---- API (Bruno) ------------------------------------------------------------------------------------------------

	async #bruno(base: Base, warnings: string[]): Promise<AutomationResult> {
		const tc = base.case;
		const { context, fs } = this.#deps;
		const collection = context.brunoCollection ?? context.testLocations.bruno.location;
		const set = context.settings?.conventions;
		let environments: readonly string[] = set?.bruno_environments ?? [];
		let examples: RelPath[] = [];
		if (collection !== undefined) {
			const envDir = joinRelative(collection, 'environments');
			examples = await this.#examples(
				collection,
				(p) => !p.startsWith(`${envDir}/`) && !['collection.bru', 'folder.bru'].includes(basename(p)),
				['.bru'],
			);
			if (set?.bruno_environments === undefined) {
				try {
					const walk = await fs.walk(envDir, { maxDepth: 1, suffixes: ['.bru'] });
					const d = detectBrunoEnvironmentNames(walk.files, collection);
					if (d.status === 'detected') environments = d.value;
				} catch {
					// No environments folder: none detected.
				}
			}
		} else {
			warnings.push(
				'no Bruno collection is known: set frameworks.bruno.collection in qa/qa-studio.yaml, or the change will be refused (PATH_NOT_ALLOWED)',
			);
		}
		const baseUrlVariable = set?.bruno_base_url_variable;
		const target = collection === undefined ? undefined : joinRelative(collection, `${slug(tc.title)}.bru`);
		const tagRule = `The request's meta block carries tags: [${tc.id}] (for example meta { name: ${tc.title}, type: http, tags: [${tc.id}] }). Never tag it with the requirement reference ${tc.requirement_ref}, which lives only in the case file.`;
		const credentialRule = brunoCredentialRule(tc);

		const lines = [
			`Bruno directive for ${tc.id}: write one Bruno request (.bru) for this API case (QA Studio runs nothing; you run Bruno in your host).`,
			...planLines(base.plan),
			...allowlistLines(base.allowlist),
			`Collection: ${collection ?? '(unknown)'}. Environments: ${environments.length > 0 ? environments.join(', ') : '(none detected)'}.`,
			baseUrlVariable === undefined
				? 'Build request URLs from an environment variable whose value is an allowlisted origin.'
				: `Build request URLs from {{${baseUrlVariable}}} (for example url: {{${baseUrlVariable}}}/path).`,
			'Any host in a request url or an environment var must be in the allowlist.',
			`Tag: ${tagRule}`,
			`Credentials: ${credentialRule}`,
			...(target === undefined ? [] : [`Target file: ${target}.`]),
			...(examples.length > 0 ? [`Follow the style of: ${examples.join(', ')}.`] : []),
			...base.staging_rule.text.split('\n'),
		];

		return {
			mode: 'bruno_directive',
			...base,
			tag_rule: tagRule,
			credential_rule: credentialRule,
			...(collection === undefined ? {} : { target_location: collection }),
			...(target === undefined ? {} : { target_path: target }),
			example_paths: examples,
			bruno: {
				...(collection === undefined ? {} : { collection }),
				environments,
				...(baseUrlVariable === undefined ? {} : { base_url_variable: baseUrlVariable }),
			},
			directive: lines,
			warnings,
		};
	}
}

type Base = Pick<
	AutomationResult,
	'case' | 'case_path' | 'plan' | 'allowlist' | 'change_key' | 'staging_rule' | 'conventions'
>;

// ---- helpers -----------------------------------------------------------------------------------------------------

function notApproved(caseId: string, status: string, why: string, more: readonly NamedItem[] = []): QaRefusal {
	return new QaRefusal(
		'CASE_NOT_APPROVED',
		`Case ${caseId} ${why}; status: ${status}. Only an approved case can be automated.`,
		[{ kind: 'case', name: caseId }, { kind: 'status', name: status, detail: caseId }, ...more],
	);
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function basename(path: string): string {
	const i = path.lastIndexOf('/');
	return i === -1 ? path : path.slice(i + 1);
}

function slug(title: string): string {
	const s = title
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 60)
		.replace(/-+$/, '');
	return s === '' ? 'test' : s;
}

function list(text: string | readonly string[]): string[] {
	const items = typeof text === 'string' ? [text] : [...text];
	return items.map((s) => s.trim()).filter((s) => s !== '');
}

function planOf(tc: TestCase): AutomationPlan {
	return {
		title: tc.title,
		preconditions: list(tc.preconditions),
		steps: [...tc.steps],
		expected: list(tc.expected),
	};
}

function planLines(plan: AutomationPlan): string[] {
	return [
		`Plan: ${plan.title}`,
		...(plan.preconditions.length > 0 ? [`Preconditions: ${plan.preconditions.join('; ')}`] : []),
		'Steps:',
		...plan.steps.map((s, i) => `${i + 1}. ${s}`),
		`Expected: ${plan.expected.join('; ')}`,
	];
}

function allowlistLines(allowlist: AllowlistView): string[] {
	return [
		`Open only these origins (environment allowlist): ${allowlist.origins.join(', ')}. Any other host is refused at ${SUBMIT_TOOL} (HOST_NOT_ALLOWED).`,
		...(allowlist.unreviewed.length > 0
			? [`Unreviewed allowlist entries (reviewed: false in qa/qa-studio.yaml): ${allowlist.unreviewed.join(', ')}.`]
			: []),
	];
}

function stagingRule(changeKey: string, caseId: string): StagingRule {
	const folder = stagingFolder(changeKey);
	return {
		folder,
		text: [
			`Write generated files only under ${folder} or return them inline; never write in the project.`,
			`Then submit with ${SUBMIT_TOOL} {purpose: "automate", case_id: "${caseId}", files: [{path, content}]}, where path is the project-relative target path. QA Studio validates the files and shows the diff; nothing is written before the engineer accepts.`,
		].join('\n'),
	};
}

function webTagRule(tc: TestCase, style: TagStyle): string {
	const example =
		style === 'title'
			? `test('${tc.title} @${tc.id}', async ({ page }) => { ... })`
			: `test('${tc.title}', { tag: ['@${tc.id}'] }, async ({ page }) => { ... })`;
	return `Tag the test @${tc.id}: ${example}. Never tag it with the requirement reference ${tc.requirement_ref}, which lives only in the case file.`;
}

function webCredentialRule(tc: TestCase): string {
	const names = tc.credentials ?? [];
	const refs = names.map((n) => `process.env.${n}`).join(', ');
	return names.length > 0
		? `read credentials from ${refs}; never write a credential value in the test.`
		: 'read any credential from process.env.NAME; never write a credential value in the test.';
}

function brunoCredentialRule(tc: TestCase): string {
	const names = tc.credentials ?? [];
	const refs = names.map((n) => `{{process.env.${n}}}`).join(', ');
	return `${names.length > 0 ? `reference credentials as ${refs}` : 'reference any credential as {{process.env.NAME}}'} (or a vars:secret variable); never write a credential value in the request or an environment file.`;
}

function quoted(texts: readonly string[]): string[] {
	const out = new Set<string>();
	for (const text of texts) {
		for (const m of text.matchAll(/["“]([^"”\n]{1,80})["”]/g)) {
			if (m[1] !== undefined && m[1].trim() !== '') out.add(m[1].trim());
		}
	}
	return [...out];
}

function jsString(value: string): string {
	return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

function suggestedLocators(tc: TestCase, testIdAttribute: string | undefined): SuggestedLocator[] {
	const locators: SuggestedLocator[] = [
		{
			strategy: 'role',
			example: "page.getByRole('button', { name: 'Submit' })",
			note: 'prefer roles with accessible names, read from the page snapshot in Playwright MCP',
		},
		{
			strategy: 'label',
			example: "page.getByLabel('Email')",
			note: 'form fields by their label',
		},
		{
			strategy: 'test_id',
			example: "page.getByTestId('submit')",
			note:
				testIdAttribute === undefined
					? 'test ids use the Playwright default attribute data-testid'
					: `test ids use the project attribute ${testIdAttribute} (use.testIdAttribute)`,
		},
	];
	for (const text of quoted([...tc.steps, ...list(tc.expected)])) {
		locators.push({
			strategy: 'text',
			example: `page.getByText(${jsString(text)})`,
			note: 'text named in the case steps or expected result',
		});
	}
	return locators;
}
