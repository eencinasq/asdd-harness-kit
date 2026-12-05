/**
 * C07 `qa-studio coverage [--project <dir>] [--ref <requirement-ref>]` (REQ-005 c1, c10; design §5.6, §6 CLI).
 *
 * Runs A07 `CoverageService` on the project and prints its text summary on stdout: the project-root line first
 * (ADR-007, AMB-010), then one D11 summary item per coverage row, gap, orphan, invalid file and note, then the counts.
 * Every item is masked by D10 before it is rendered. The CLI has no paging tool (`qa_next_page` is MCP only), so the
 * full text is printed: the header once, then every item rendered with D11 `renderSummaryItem`, in order.
 *
 * Composition root: wires the adapters and services directly, without Nest (design §2 C07). Starts no process and
 * never exits; returns 0, or 2 for a usage error (bad root, unsafe reference). An invalid `qa/qa-studio.yaml` is not a
 * usage error: like every read tool it names the invalid keys on stderr and goes on with detection (design §3.5).
 */
import { stat } from 'node:fs/promises';
import { AllureResultsReader } from '../adapters/allure-reader.ts';
import { BrunoReportReader } from '../adapters/bruno-report-reader.ts';
import { BrunoScanner } from '../adapters/bruno-scanner.ts';
import { NodeProjectFs } from '../adapters/node-project-fs.ts';
import { PlaywrightScanner } from '../adapters/playwright-scanner.ts';
import { parseYaml } from '../adapters/yaml-codec.ts';
import { type CoverageAnswer, CoverageService } from '../application/coverage.service.ts';
import { PROJECT_CONFIG_PATH } from '../application/project-config.schema.ts';
import { openProjectContext, type ProjectContext } from '../application/project-context.ts';
import type { CoverageRowTest } from '../domain/coverage.ts';
import { QaFault, QaRefusal } from '../domain/errors.ts';
import { createRedactor, type Redactor } from '../domain/redaction.ts';
import { isRequirementRef } from '../domain/requirement-ref.ts';
import { renderSummaryItem, type SummaryItem } from '../domain/text-summary.ts';
import type { ProjectFs } from '../ports/index.ts';

const COMMAND = 'qa-studio coverage';

export interface CoverageCommandDeps {
	readonly stdout: (text: string) => void;
	readonly stderr: (text: string) => void;
	/** Root fallback (`QA_STUDIO_PROJECT_ROOT`) and the secret values D10 masks. */
	readonly env: Readonly<Record<string, string | undefined>>;
	/** Absolute working directory. */
	readonly cwd: string;
	/** Opens P01 over the root; defaults to AD01 `NodeProjectFs.open`. */
	readonly openFs?: (root: string) => ProjectFs | Promise<ProjectFs>;
}

/** Reads `--name value` or `--name=value`; `undefined` when absent, `''` when the value is missing. */
function option(argv: readonly string[], name: string): string | undefined {
	const flag = `--${name}`;
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i] as string;
		if (arg === flag) return argv[i + 1] ?? '';
		if (arg.startsWith(`${flag}=`)) return arg.slice(flag.length + 1);
	}
	return undefined;
}

const probe = {
	async isDirectory(absolutePath: string): Promise<boolean> {
		try {
			return (await stat(absolutePath)).isDirectory();
		} catch {
			return false;
		}
	},
};

const parseText = (text: string, source: string): unknown => parseYaml(text, { source });

/** A07 wired with the AD01, AD06 and AD04 adapters for this project context. */
function coverageService(fs: ProjectFs, context: ProjectContext, redactor: Redactor): CoverageService {
	const testDir = context.testLocations.playwright.location;
	return new CoverageService({
		fs,
		parseCase: parseText,
		scanners: [new PlaywrightScanner(fs), new BrunoScanner(fs)],
		readers: [
			new AllureResultsReader(fs, { redactor, ...(testDir === undefined ? {} : { testDir }) }),
			new BrunoReportReader(fs, { redactor }),
		],
	});
}

/**
 * The D11 summary items of a coverage answer, in print order (REQ-005 c1, c10). Every value read from the project
 * (titles, paths, messages, reasons) is masked by D10 one by one, before it is placed in the fixed item wording, so the
 * wording itself (`last result`, `token`-like labels) is never taken for a key and value.
 */
export function coverageSummaryItems(answer: CoverageAnswer, redactor: Redactor): SummaryItem[] {
	const m = (text: string): string => redactor.redact(text);
	const testLine = (t: CoverageRowTest): string =>
		`${m(t.path)}:${t.line} ${m(t.title)} (last result ${t.lastResult.status})`;
	const items: SummaryItem[] = [];
	if (answer.resultsNote !== undefined) items.push({ name: 'results', detail: m(answer.resultsNote) });
	for (const row of answer.rows) {
		const lines = [m(row.caseTitle)];
		if (row.flaky !== undefined) lines.push(`flaky since ${row.flaky.marked_at} (${m(row.flaky.failure_group)})`);
		if (row.tests.length === 0) lines.push('no automated test carries this case link');
		for (const t of row.tests) lines.push(testLine(t));
		items.push({ name: `${row.requirementRef} ${row.caseId}`, detail: lines.join('\n') });
	}
	for (const gap of answer.gaps) {
		items.push({ name: `gap ${gap.requirementRef} ${gap.caseId}`, detail: m(gap.caseTitle) });
	}
	for (const o of answer.orphans) {
		const links = o.caseIds.length === 0 ? 'no case link' : `links ${o.caseIds.map(m).join(', ')}`;
		items.push({ name: `orphan ${m(o.path)}:${o.line} ${m(o.title)}`, detail: links });
	}
	for (const invalid of answer.invalidCases) {
		items.push({ name: `invalid ${m(invalid.file)}`, detail: invalid.errors.map((e) => m(e.message)).join('\n') });
	}
	for (const w of answer.warnings) items.push({ name: `warning ${m(w.file)}`, detail: m(w.message) });
	for (const path of answer.missingLocations) items.push({ name: `missing results location ${m(path)}` });
	for (const f of answer.unparsedResults) items.push({ name: `unparsed result ${m(f.path)}`, detail: m(f.reason) });
	for (const f of answer.unreadableTests) items.push({ name: `unreadable test ${m(f.path)}`, detail: m(f.reason) });
	if (answer.truncated) items.push({ name: 'truncated', detail: 'a walk stopped at its file cap; counts may be low' });
	const c = answer.counts;
	items.push({
		name: 'counts',
		detail: `approved ${c.approved}, automated with link ${c.automatedWithLink}, gaps ${c.gaps}, orphans ${c.orphans}, invalid files ${c.invalidFiles}`,
	});
	return items;
}

/** Runs `coverage` with the arguments after the command name. Returns 0, or 2 for a usage error (root, `--ref`). */
export async function runCoverage(argv: readonly string[], deps: CoverageCommandDeps): Promise<number> {
	const ref = option(argv, 'ref');
	if (ref !== undefined && !isRequirementRef(ref)) {
		deps.stderr(
			`${COMMAND}: REQUIREMENT_REF_UNSAFE: --ref ${JSON.stringify(ref)} is not a safe requirement reference.\n`,
		);
		return 2;
	}

	const redactor = createRedactor({ env: deps.env });
	let fs: ProjectFs | undefined;
	let context: ProjectContext;
	try {
		const flag = option(argv, 'project');
		context = await openProjectContext({
			rootInput: { mode: 'cli', env: deps.env, cwd: deps.cwd, probe, ...(flag === undefined ? {} : { flag }) },
			openFs: async (root) => {
				fs = await (deps.openFs ?? NodeProjectFs.open)(root);
				return fs;
			},
			parseConfig: parseText,
		});
	} catch (error) {
		if (!(error instanceof QaFault || error instanceof QaRefusal)) throw error;
		deps.stderr(`${COMMAND}: ${error.code}: ${redactor.redact(error.message)}\n`);
		return 2;
	}
	if (context.config.status === 'invalid') {
		// Design §3.5: a read tool goes on with the valid sections and detection, and names the invalid keys.
		deps.stderr(
			redactor.redact(
				`${COMMAND}: CONFIG_INVALID: ${PROJECT_CONFIG_PATH} is invalid (${context.config.keys.join(', ')}); using detection.\n`,
			),
		);
	}

	const answer = await coverageService(fs as ProjectFs, context, redactor).compute(
		context,
		ref === undefined ? {} : { requirementRef: ref },
	);
	const header = `Project root: ${context.project.root} (from ${context.project.source}).`;
	const items = coverageSummaryItems(answer, redactor);
	deps.stdout(`${[header, ...items.map(renderSummaryItem)].join('\n')}\n`);
	return 0;
}
