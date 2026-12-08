/**
 * C03 MCP tools `qa_project` and `qa_requirements` (design §2 C03, §6; ADR-007, ADR-010; REQ-007 c6, c8, c11;
 * REQ-009 c1, c3; REQ-003 c14).
 *
 * - `qa_project` reports the resolved project context: root and its source (env, client-roots or cwd), config
 *   state, effective test locations, the environment allowlist with its review state, results locations, and whether
 *   the harness requirements adapter has anything to offer. Model-visible, no view.
 * - `qa_requirements` lists harness requirements as slice-qualified references through A09. "Not available" is a
 *   normal answer; an unsafe slice filter is a `REQUIREMENT_REF_UNSAFE` refusal. Model-visible, no view.
 *
 * Handlers stay thin: zod input -> one application service -> C06 presenter. The context is opened per call, since the
 * config may change between calls.
 */
import { Inject, Injectable } from '@nestjs/common';
import { Tool } from '@nestjs/mcp';
import * as z from 'zod';
import { createHarnessRequirementsSource } from '../adapters/harness-requirements.ts';
import type { EffectiveLocation, ProjectContext } from '../application/project-context.ts';
import { type RequirementsAnswer, RequirementsService } from '../application/requirements.service.ts';
import { QaProjectOutput, QaRequirementsOutput } from './output-schemas.ts';
import type { PresentedResult, ResultPresenter, SummaryItem, ToolOutput } from './result-presenter.ts';

export const QA_PROJECT_TOOL = 'qa_project';
export const QA_REQUIREMENTS_TOOL = 'qa_requirements';

export interface ProjectToolDeps {
	/** The one app-wide C06 presenter. */
	readonly presenter: ResultPresenter;
	/** Opens the project context for this call (root per ADR-007; throws `PROJECT_ROOT_INVALID`). */
	readonly openContext: () => Promise<ProjectContext>;
	/** A09 over the context's root. Production: {@link harnessRequirementsService}. */
	readonly requirements: (ctx: ProjectContext) => RequirementsService;
}

export const PROJECT_TOOL_DEPS = Symbol('PROJECT_TOOL_DEPS');

/** Production factory for {@link ProjectToolDeps.requirements}: A09 over the AD05 adapter at the context root. */
export function harnessRequirementsService(ctx: ProjectContext): RequirementsService {
	return new RequirementsService(createHarnessRequirementsSource({ root: ctx.project.root }));
}

export const ProjectInputSchema = z.object({});

export const RequirementsInputSchema = z.object({
	slice: z
		.string()
		.max(128)
		.optional()
		.describe('Only this slice id (lowercase letters, digits and hyphens). Omit for every slice.'),
});
export type RequirementsInput = z.infer<typeof RequirementsInputSchema>;

@Injectable()
export class ProjectTools {
	constructor(@Inject(PROJECT_TOOL_DEPS) private readonly deps: ProjectToolDeps) {}

	@Tool({
		name: QA_PROJECT_TOOL,
		title: 'QA Studio project',
		description:
			'Show the project QA Studio works on: the project root and where it came from, the qa/qa-studio.yaml state, the effective Playwright and Bruno test locations, the environment allowlist with unreviewed origins, the results locations, and whether harness requirements are available.',
		inputSchema: ProjectInputSchema,
		outputSchema: QaProjectOutput,
		annotations: { readOnlyHint: true, openWorldHint: false },
	})
	project(): Promise<PresentedResult> {
		return this.deps.presenter.run(QA_PROJECT_TOOL, async () => {
			const ctx = await this.deps.openContext();
			const answer = await this.deps.requirements(ctx).list();
			return presentProject(ctx, answer);
		});
	}

	@Tool({
		name: QA_REQUIREMENTS_TOOL,
		title: 'Harness requirements',
		description:
			'List the harness requirements of the project as slice-qualified references (<slice-id>.REQ-NNN) with their title and criteria, to pick a requirement reference from. Says plainly when none are available; never invent a reference.',
		inputSchema: RequirementsInputSchema,
		outputSchema: QaRequirementsOutput,
		annotations: { readOnlyHint: true, openWorldHint: false },
	})
	requirements(args: RequirementsInput): Promise<PresentedResult> {
		return this.deps.presenter.run(QA_REQUIREMENTS_TOOL, async () => {
			const ctx = await this.deps.openContext();
			const answer = await this.deps.requirements(ctx).list(args?.slice);
			return presentRequirements(answer);
		});
	}
}

function locationItem(framework: string, loc: EffectiveLocation): SummaryItem {
	return {
		name: `${framework} test location`,
		detail: loc.origin === 'none' ? 'none' : `${loc.location} (${loc.origin}: ${loc.source})`,
	};
}

function locationData(loc: EffectiveLocation): Record<string, unknown> {
	return loc.origin === 'none'
		? { origin: 'none' }
		: { origin: loc.origin, location: loc.location, source: loc.source };
}

function presentProject(ctx: ProjectContext, answer: RequirementsAnswer): ToolOutput {
	const { project, config, allowlist, resultsLocations: results, testLocations } = ctx;
	const items: SummaryItem[] = [{ name: 'project root', detail: `${project.root} (source ${project.source})` }];

	const configData: Record<string, unknown> = { path: ctx.configPath, status: config.status };
	if (config.status === 'invalid') {
		configData.keys = [...config.keys];
		configData.message = config.fault.message;
		items.push({ name: `config ${ctx.configPath}`, detail: `invalid (${config.keys.join(', ')})` });
	} else {
		items.push({ name: `config ${ctx.configPath}`, detail: config.status });
	}

	items.push(locationItem('playwright', testLocations.playwright), locationItem('bruno', testLocations.bruno));
	if (ctx.playwrightConfig !== undefined) items.push({ name: 'playwright config', detail: ctx.playwrightConfig });
	if (ctx.brunoCollection !== undefined) items.push({ name: 'bruno collection', detail: ctx.brunoCollection });

	const allowlistDetail =
		allowlist.state === 'present'
			? `present (${allowlist.entries.length} entries, ${allowlist.unreviewed.length} unreviewed)`
			: `${allowlist.state} (generation and healing refuse)`;
	items.push({ name: 'environment allowlist', detail: allowlistDetail });
	for (const origin of allowlist.unreviewed) {
		items.push({ name: `unreviewed origin ${origin}`, detail: `effective, review it in ${ctx.configPath}` });
	}

	const resultsDetail = results.configured
		? [
				results.playwrightAllure.length > 0 ? `playwright_allure ${results.playwrightAllure.join(', ')}` : undefined,
				results.bruno.length > 0 ? `bruno ${results.bruno.join(', ')}` : undefined,
			]
				.filter((part): part is string => part !== undefined)
				.join('; ')
		: `none (${results.note ?? 'not configured'})`;
	items.push({ name: 'results locations', detail: resultsDetail });

	const harness = answer.available ? { available: true, references: answer.references.length } : { available: false };
	items.push({
		name: 'harness adapter',
		detail: answer.available ? `available (${answer.references.length} references)` : 'not available',
	});

	return {
		title: `Project: config ${config.status}, allowlist ${allowlist.state}.`,
		items,
		data: {
			project: { root: project.root, source: project.source },
			config: configData,
			test_locations: {
				playwright: locationData(testLocations.playwright),
				bruno: locationData(testLocations.bruno),
			},
			...(ctx.playwrightConfig === undefined ? {} : { playwright_config: ctx.playwrightConfig }),
			...(ctx.brunoCollection === undefined ? {} : { bruno_collection: ctx.brunoCollection }),
			allowlist: {
				state: allowlist.state,
				entries: allowlist.entries.map((e) => ({ origin: e.origin, source: e.source, reviewed: e.reviewed })),
				unreviewed: [...allowlist.unreviewed],
			},
			results_locations: {
				configured: results.configured,
				playwright_allure: [...results.playwrightAllure],
				bruno: [...results.bruno],
				...(results.note === undefined ? {} : { note: results.note }),
			},
			harness_adapter: harness,
		},
	};
}

function presentRequirements(answer: RequirementsAnswer): ToolOutput {
	if (!answer.available) {
		return { title: answer.message, items: [], data: { available: false, message: answer.message } };
	}
	const items: SummaryItem[] = answer.references.map((r) => ({
		name: r.ref,
		detail: `${r.title} (${r.criteria.map((c) => c.key).join(', ')})`,
	}));
	for (const u of answer.unreadable) items.push({ name: `unreadable ${u.path}`, detail: u.reason });
	return {
		title: `Requirements: ${answer.references.length} references.`,
		items,
		data: {
			available: true,
			...(answer.slice === undefined ? {} : { slice: answer.slice }),
			references: answer.references.map((r) => ({
				ref: r.ref,
				title: r.title,
				criteria: r.criteria.map((c) => ({ key: c.key, text: c.text })),
			})),
			unreadable: answer.unreadable.map((u) => ({ path: u.path, reason: u.reason })),
		},
	};
}
