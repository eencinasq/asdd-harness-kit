/**
 * C07 `qa-studio check [--project <dir>]` (REQ-005 c5, c6, c8; design §5.6, §6 CLI, §8 `check` counts).
 *
 * Prints, on stdout:
 * - the project root line (ADR-007);
 * - the coverage gaps, the same ones the coverage tool returns for the same project state (A07 is shared, c5);
 * - the counts of c6: approved cases, approved cases automated with a case link, gaps, orphans, invalid case files;
 * - every orphan test and every invalid case file, then notes (no results location, warnings, unread files).
 *
 * Warn only in v1: it exits 0 whatever it finds, including invalid case files, orphans and an invalid config
 * (c5). It exits 2 only for a usage error: an unknown argument, or a project root that fails closed with
 * `PROJECT_ROOT_INVALID` (design §3.5, §6 "2 usage error"; ADR-007). There is no project state to report then, so
 * the exit code cannot be read as "no gaps".
 *
 * Wired directly, without Nest (design §2 C07): the CLI shell is a composition root and imports the adapters. The
 * project is opened once and the one `ProjectFs` is shared by the context and the coverage service, so no file is
 * read twice (c8). Every printed string goes through D10 with the injected environment.
 */
import { stat } from 'node:fs/promises';
import { AllureResultsReader } from '../adapters/allure-reader.ts';
import { BrunoReportReader } from '../adapters/bruno-report-reader.ts';
import { BrunoScanner } from '../adapters/bruno-scanner.ts';
import { NodeProjectFs } from '../adapters/node-project-fs.ts';
import { PlaywrightScanner } from '../adapters/playwright-scanner.ts';
import { parseYaml } from '../adapters/yaml-codec.ts';
import { type CaseParser, type CoverageAnswer, CoverageService } from '../application/coverage.service.ts';
import { PROJECT_CONFIG_PATH } from '../application/project-config.schema.ts';
import { type ConfigParser, openProjectContext, type ProjectContext } from '../application/project-context.ts';
import { QaFault } from '../domain/errors.ts';
import { createRedactor } from '../domain/redaction.ts';
import { renderSummaryItem } from '../domain/text-summary.ts';
import type { ProjectFs } from '../ports/index.ts';

export const CHECK_USAGE = 'usage: qa-studio check [--project <dir>]';

export interface CheckCommandDeps {
	readonly stdout: (text: string) => void;
	readonly stderr: (text: string) => void;
	readonly env: Readonly<Record<string, string | undefined>>;
	/** Absolute working directory. */
	readonly cwd: string;
	/** Opens P01 over the root; defaults to AD01 `NodeProjectFs.open`. Called once per run. */
	readonly openFs?: (root: string) => ProjectFs | Promise<ProjectFs>;
	/** Defaults to AD07 `parseYaml`. Used for the config and for case files. */
	readonly parseYaml?: ConfigParser & CaseParser;
}

const defaultParse = (text: string, source: string): unknown => parseYaml(text, { source });

const probe = {
	async isDirectory(absolutePath: string): Promise<boolean> {
		try {
			return (await stat(absolutePath)).isDirectory();
		} catch {
			return false;
		}
	},
};

/** Parses `[--project <dir>]` / `[--project=<dir>]`; a string is a usage error message. */
function parseArgs(argv: readonly string[]): { project?: string } | string {
	let project: string | undefined;
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i] as string;
		let value: string | undefined;
		if (arg === '--project') value = argv[++i];
		else if (arg.startsWith('--project=')) value = arg.slice('--project='.length);
		else return `unknown argument "${arg}"`;
		if (value === undefined || value === '') return '--project needs a directory';
		if (project !== undefined) return '--project given twice';
		project = value;
	}
	return project === undefined ? {} : { project };
}

/** The c5/c6 report lines (unredacted). Pure; exported for reuse by tests and the router. */
export function renderCheckReport(context: Pick<ProjectContext, 'project'>, answer: CoverageAnswer): string {
	const { counts } = answer;
	const lines: string[] = [`Project root: ${context.project.root} (from ${context.project.source}).`, ''];

	lines.push(`Coverage gaps (${answer.gaps.length}):`);
	for (const g of answer.gaps)
		lines.push(renderSummaryItem({ name: `${g.requirementRef} ${g.caseId}`, detail: g.caseTitle }));
	lines.push('');

	lines.push('Counts:');
	lines.push(renderSummaryItem({ name: 'approved test cases', detail: String(counts.approved) }));
	lines.push(renderSummaryItem({ name: 'automated with a case link', detail: String(counts.automatedWithLink) }));
	lines.push(renderSummaryItem({ name: 'coverage gaps', detail: String(counts.gaps) }));
	lines.push(renderSummaryItem({ name: 'orphan tests', detail: String(counts.orphans) }));
	lines.push(renderSummaryItem({ name: 'invalid case files', detail: String(counts.invalidFiles) }));
	lines.push('');

	lines.push(`Orphan tests (${answer.orphans.length}):`);
	for (const o of answer.orphans) {
		const links = o.caseIds.length === 0 ? 'no case link' : `names ${o.caseIds.join(', ')}`;
		lines.push(renderSummaryItem({ name: `${o.path}:${o.line} ${o.title}`, detail: links }));
	}
	lines.push('');

	lines.push(`Invalid case files (${answer.invalidCases.length}):`);
	for (const i of answer.invalidCases) {
		lines.push(renderSummaryItem({ name: i.file, detail: i.errors.map((e) => e.message).join('; ') }));
	}
	lines.push('');

	const notes: string[] = [];
	if (answer.resultsNote !== undefined) notes.push(`every last result is none: ${answer.resultsNote}`);
	for (const w of answer.warnings) notes.push(`warning: ${w.message}`);
	for (const u of answer.unparsedResults) notes.push(`result file not parsed: ${u.path} (${u.reason})`);
	for (const m of answer.missingLocations) notes.push(`results location not found: ${m}`);
	for (const u of answer.unreadableTests) notes.push(`test file not scanned: ${u.path} (${u.reason})`);
	if (answer.truncated) notes.push('a walk stopped at its cap; the counts may be incomplete');
	if (notes.length > 0) {
		lines.push('Notes:');
		for (const n of notes) lines.push(renderSummaryItem({ name: n }));
		lines.push('');
	}

	lines.push('check is warn only in v1: exit code 0 whatever is found (REQ-005 c5).');
	return `${lines.join('\n')}\n`;
}

/** Runs `check` with the arguments after the command name. Returns 0 (warn only), or 2 for a usage error. */
export async function runCheck(argv: readonly string[], deps: CheckCommandDeps): Promise<number> {
	const redactor = createRedactor({ env: deps.env });
	const args = parseArgs(argv);
	if (typeof args === 'string') {
		deps.stderr(redactor.redact(`qa-studio check: ${args}. ${CHECK_USAGE}\n`));
		return 2;
	}

	const parse = deps.parseYaml ?? defaultParse;
	const open = deps.openFs ?? NodeProjectFs.open;
	let fs: ProjectFs | undefined;
	let context: ProjectContext;
	try {
		context = await openProjectContext({
			rootInput: {
				mode: 'cli',
				env: deps.env,
				cwd: deps.cwd,
				probe,
				...(args.project === undefined ? {} : { flag: args.project }),
			},
			openFs: async (root) => {
				fs = await open(root);
				return fs;
			},
			parseConfig: parse,
		});
	} catch (error) {
		if (!(error instanceof QaFault)) throw error;
		deps.stderr(redactor.redact(`qa-studio check: ${error.code}: ${error.message}\n`));
		return error.code === 'PROJECT_ROOT_INVALID' ? 2 : 0;
	}
	if (fs === undefined) throw new QaFault('INTERNAL', 'the project file system was not opened');

	if (context.config.status === 'invalid') {
		deps.stderr(
			redactor.redact(
				`qa-studio check: ${PROJECT_CONFIG_PATH} is invalid (${context.config.keys.join(', ')}); using detection.\n`,
			),
		);
	}

	const service = new CoverageService({
		fs,
		parseCase: parse,
		scanners: [new PlaywrightScanner(fs), new BrunoScanner(fs)],
		readers: [
			new AllureResultsReader(fs, { redactor, testDir: context.testLocations.playwright.location }),
			new BrunoReportReader(fs, { redactor }),
		],
	});

	let answer: CoverageAnswer;
	try {
		answer = await service.compute(context);
	} catch (error) {
		if (!(error instanceof QaFault)) throw error;
		deps.stderr(redactor.redact(`qa-studio check: ${error.code}: ${error.message} (warn only, exit 0)\n`));
		return 0;
	}
	deps.stdout(redactor.redact(renderCheckReport(context, answer)));
	return 0;
}
