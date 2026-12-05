/**
 * C03 tool `qa_coverage` (design §6; REQ-005 c1, c2, c3, c6, c9, c10; REQ-006 c1, c2).
 *
 * Thin: zod input → A07 {@link CoverageService} (built per call for the context opened for that call) → the C06
 * {@link ResultPresenter}. The summary items are the CLI's {@link coverageSummaryItems}, so `qa-studio coverage` and
 * this tool word every row, gap, orphan, invalid file and note the same way.
 *
 * `structuredContent` carries the design §6 keys `rows`, `gaps`, `orphans`, `counts`, `invalid_cases`, `results_note`
 * (null when results locations are configured) and `requirement_ref` (null when unfiltered), plus the read notes
 * `warnings`, `unparsed_results`, `missing_locations`, `unreadable_tests`, `truncated` and `config_invalid_keys`.
 * Inner objects keep the domain field names (`requirementRef`, `caseId`, `lastResult`, ...).
 *
 * Paging (ADR-006): `rows`, `gaps`, `orphans` and `invalid_cases` are paged lists; page p carries only the elements its
 * text names ({@link coverageItemRefs}), every other key is header data on every page, and `page_lists` gives the totals.
 *
 * An invalid `qa/qa-studio.yaml` is not a refusal: like the CLI, coverage goes on with the valid sections and
 * detection and names the invalid keys (design §3.5). An unsafe `requirement_ref` is refused with
 * `REQUIREMENT_REF_UNSAFE` before anything is read.
 */
import { Inject, Injectable } from '@nestjs/common';
import { Tool } from '@nestjs/mcp';
import { z } from 'zod';

import { AllureResultsReader } from '../adapters/allure-reader.ts';
import { BrunoReportReader } from '../adapters/bruno-report-reader.ts';
import { BrunoScanner } from '../adapters/bruno-scanner.ts';
import { PlaywrightScanner } from '../adapters/playwright-scanner.ts';
import { parseYaml } from '../adapters/yaml-codec.ts';
import { type CoverageAnswer, CoverageService } from '../application/coverage.service.ts';
import { PROJECT_CONFIG_PATH } from '../application/project-config.schema.ts';
import type { ProjectContext } from '../application/project-context.ts';
import { coverageSummaryItems } from '../cli/coverage.ts';
import type { Redactor } from '../domain/redaction.ts';
import { parseRequirementRef } from '../domain/requirement-ref.ts';
import type { ProjectFs } from '../ports/index.ts';
import { appToolMeta, viewResourceUri } from './mcp-app.util.ts';
import { QaCoverageOutput } from './output-schemas.ts';
import type { ItemRef, PresentedResult, ResultPresenter, SummaryItem, ToolOutput } from './result-presenter.ts';

export const QA_COVERAGE = 'qa_coverage';

export const QaCoverageInput = z.object({
	requirement_ref: z
		.string()
		.max(200)
		.optional()
		.describe(
			'Keep only the rows, gaps and invalid case files of this requirement reference (e.g. PROJ-142 or ' +
				'<slice>.REQ-005). Orphan tests stay project-wide. Omit for the whole project.',
		),
});

export type QaCoverageArgs = z.infer<typeof QaCoverageInput>;

export interface CoverageToolDeps {
	/** The one app-wide presenter. */
	readonly presenter: ResultPresenter;
	/** The one D10 redactor: masks every project value before it is placed in the summary wording. */
	readonly redactor: Redactor;
	/** Opens the project context for this call (config may change between calls; root per ADR-007). */
	readonly openContext: () => Promise<ProjectContext>;
	/** A07 for that context, e.g. {@link createCoverageService} over the context's project fs. */
	readonly coverage: (context: ProjectContext) => Pick<CoverageService, 'compute'>;
}

export const COVERAGE_TOOL_DEPS = Symbol('COVERAGE_TOOL_DEPS');

const parseCase = (text: string, source: string): unknown => parseYaml(text, { source });

/**
 * A07 wired with the AD01, AD06 and AD04 adapters for one project context (P2 composition rule: the Allure reader gets
 * `testDir` = the effective Playwright test location, so Allure `fullName` paths reach their scanned tests).
 */
export function createCoverageService(fs: ProjectFs, context: ProjectContext, redactor: Redactor): CoverageService {
	const testDir = context.testLocations.playwright.location;
	return new CoverageService({
		fs,
		parseCase,
		scanners: [new PlaywrightScanner(fs), new BrunoScanner(fs)],
		readers: [
			new AllureResultsReader(fs, { redactor, ...(testDir === undefined ? {} : { testDir }) }),
			new BrunoReportReader(fs, { redactor }),
		],
	});
}

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

/** The one-line title of a coverage result, e.g. `Coverage of PROJ-142: 3 cases, 1 gap, 0 orphans, 0 invalid files.` */
export function coverageTitle(answer: CoverageAnswer, ref: string | undefined): string {
	const c = answer.counts;
	const scope = ref === undefined ? 'Coverage' : `Coverage of ${ref}`;
	return `${scope}: ${plural(c.approved, 'case')}, ${plural(c.gaps, 'gap')}, ${plural(c.orphans, 'orphan')}, ${plural(c.invalidFiles, 'invalid file')}.`;
}

/** The coverage lists split across pages (ADR-006); every other payload key is header data repeated on each page. */
export const COVERAGE_PAGED_LISTS = ['rows', 'gaps', 'orphans', 'invalid_cases'] as const;

/**
 * The {@link ItemRef}s parallel to {@link coverageSummaryItems}`(answer)`: one per item, in its print order (results
 * note, rows, gaps, orphans, invalid files, then warnings, notes and counts). Row, gap, orphan and invalid-file items
 * point at their element; every other item is `null`. Coupled to that order on purpose (the text must stay identical
 * to the CLI's); the spec pins each ref against the item it is placed beside.
 */
export function coverageItemRefs(answer: CoverageAnswer): (ItemRef | null)[] {
	const refs: (ItemRef | null)[] = [];
	if (answer.resultsNote !== undefined) refs.push(null);
	const lists: readonly [string, number][] = [
		['rows', answer.rows.length],
		['gaps', answer.gaps.length],
		['orphans', answer.orphans.length],
		['invalid_cases', answer.invalidCases.length],
	];
	for (const [list, length] of lists) {
		for (let index = 0; index < length; index++) refs.push({ list, index });
	}
	const trailing =
		answer.warnings.length +
		answer.missingLocations.length +
		answer.unparsedResults.length +
		answer.unreadableTests.length +
		(answer.truncated ? 1 : 0) +
		1; // counts
	for (let i = 0; i < trailing; i++) refs.push(null);
	return refs;
}

function configInvalidKeys(context: ProjectContext): readonly string[] {
	return context.config.status === 'invalid' ? context.config.keys : [];
}

@Injectable()
export class CoverageTools {
	constructor(@Inject(COVERAGE_TOOL_DEPS) private readonly deps: CoverageToolDeps) {}

	@Tool({
		name: QA_COVERAGE,
		title: 'Requirement coverage',
		description:
			'Show requirement coverage: one row per approved test case (requirement reference -> case -> automated tests ' +
			'-> last result), gaps (approved cases with no linked test), orphan tests (no approved case link), counts, ' +
			'and invalid case files. Last results are read fresh from the configured results locations; with none ' +
			'configured every last result is none and results_note says why. Optional requirement_ref filters the rows.',
		inputSchema: QaCoverageInput,
		outputSchema: QaCoverageOutput,
		annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
		_meta: appToolMeta(viewResourceUri('coverage')),
	})
	async coverage(args: QaCoverageArgs): Promise<PresentedResult> {
		return this.deps.presenter.run(QA_COVERAGE, () => this.handle(args));
	}

	private async handle(args: QaCoverageArgs): Promise<ToolOutput> {
		const ref = args.requirement_ref === undefined ? undefined : parseRequirementRef(args.requirement_ref);
		const context = await this.deps.openContext();
		const answer = await this.deps.coverage(context).compute(context, ref === undefined ? {} : { requirementRef: ref });

		const invalidKeys = configInvalidKeys(context);
		const items: SummaryItem[] = [];
		const itemRefs: (ItemRef | null)[] = [];
		if (invalidKeys.length > 0) {
			// Design §3.5: same wording as the CLI's stderr line.
			items.push({
				name: 'CONFIG_INVALID',
				detail: `${PROJECT_CONFIG_PATH} is invalid (${invalidKeys.join(', ')}); using detection.`,
			});
			itemRefs.push(null);
		}
		items.push(...coverageSummaryItems(answer, this.deps.redactor));
		itemRefs.push(...coverageItemRefs(answer));

		return {
			title: coverageTitle(answer, ref),
			items,
			itemRefs,
			pagedLists: COVERAGE_PAGED_LISTS,
			data: {
				requirement_ref: ref ?? null,
				rows: answer.rows,
				gaps: answer.gaps,
				orphans: answer.orphans,
				counts: answer.counts,
				invalid_cases: answer.invalidCases,
				results_note: answer.resultsNote ?? null,
				warnings: answer.warnings,
				unparsed_results: answer.unparsedResults,
				missing_locations: answer.missingLocations,
				unreadable_tests: answer.unreadableTests,
				truncated: answer.truncated,
				config_invalid_keys: invalidKeys,
			},
			budget: { cases: answer.counts.approved + answer.counts.invalidFiles },
		};
	}
}
