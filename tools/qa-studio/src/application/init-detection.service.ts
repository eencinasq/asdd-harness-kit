/**
 * A08 init detection report (design §2, §5.7, ADR-009; REQ-008 c1, c5, c7, c8).
 *
 * Application layer: composes the P06 `TestScanner` ports (`readConfigs`), P01 `ProjectFs` and the D12 extractors
 * (`detectConventionSet`, `detectFrameworks`, `detectHosts`). It writes nothing: creating or merging `qa/` is the init
 * writer's job, which takes this report as its input.
 *
 * What is read, all as text, never imported, required or evaluated:
 * - the config texts the scanners return (Playwright config, `package.json`, Bruno collection and environments),
 *   de-duplicated by path (both scanners may return the root `package.json`; the first one wins);
 * - every project path from one walk of the root (the walk skips dot folders and `node_modules`);
 * - the Playwright test files under the detected test location (tag style);
 * - the request `.bru` files of the Bruno collection (base-URL variable), which `readConfigs` does not return;
 * - `.github/workflows/*.yml|yaml`, listed and read by explicit paths, since the walk skips dot folders.
 * A file that cannot be read is named in `unreadable`; its items are reported as detected from the rest, or none.
 */
import {
	CONVENTION_ITEMS,
	type ConventionInput,
	type ConventionSet,
	type DetectedFrameworks,
	type DetectedHost,
	type Detection,
	detectConventionSet,
	detectFrameworks,
	detectHosts,
	joinRelative,
} from '../domain/conventions.ts';
import { QaFault } from '../domain/errors.ts';
import type { ProjectFs, RelPath, TestScanner, UnreadableFile } from '../ports/index.ts';
import type { ProjectRoot } from './project-root.ts';

/** Shown when neither Playwright nor Bruno is found (REQ-008 c7). */
export const NO_FRAMEWORK_DETECTED = 'no framework detected';

/** Cap on the project walk; a larger project is reported as truncated, and detection uses what was listed. */
export const INIT_MAX_WALK_FILES = 20_000;
/** Cap on the Playwright test files and Bruno request files read for tag style and base-URL variable. */
export const INIT_MAX_SAMPLED_FILES = 200;

const WORKFLOWS_DIR = '.github/workflows';
const WORKFLOW_FILE = /\.ya?ml$/;
const TEST_FILE = /\.(?:spec|test)\.(?:ts|tsx|js|jsx|mjs|cjs|mts|cts)$/;
const BRU = '.bru';

export interface InitDetectionDeps {
	readonly fs: ProjectFs;
	/** One P06 adapter per framework (Playwright, Bruno). */
	readonly scanners: readonly TestScanner[];
	/** The resolved project root and its source (ADR-007), named in the first line of the text report. */
	readonly project?: ProjectRoot;
}

/** The init detection report (design §5.7): input to the init writer and to the text shown to the engineer. */
export interface InitDetectionReport {
	readonly project?: ProjectRoot;
	/** Each framework with its test location (REQ-008 c1). */
	readonly frameworks: DetectedFrameworks;
	/** True when neither Playwright nor Bruno was found (REQ-008 c7). */
	readonly noFrameworkDetected: boolean;
	/** Every item of the closed convention set: detected with its source, `none`, or `non-literal` (REQ-008 c5). */
	readonly conventions: ConventionSet;
	/** Literal Playwright `baseURL` and Bruno environment hosts, each with its source (REQ-008 c8). */
	readonly hosts: readonly DetectedHost[];
	/** The config files the scanners returned, sorted, each once. */
	readonly configFiles: readonly RelPath[];
	/** Files that exist but could not be read. */
	readonly unreadable: readonly UnreadableFile[];
	/** True when the project walk stopped at `INIT_MAX_WALK_FILES`. */
	readonly truncated: boolean;
}

function reasonOf(error: QaFault): string {
	return error.named.find((n) => n.detail !== undefined)?.detail ?? 'unreadable';
}

function isUnder(path: string, folder: string): boolean {
	return folder === '.' || path.startsWith(`${folder}/`);
}

export class InitDetectionService {
	readonly #fs: ProjectFs;
	readonly #scanners: readonly TestScanner[];
	readonly #project: ProjectRoot | undefined;

	constructor(deps: InitDetectionDeps) {
		this.#fs = deps.fs;
		this.#scanners = deps.scanners;
		this.#project = deps.project;
	}

	async detect(): Promise<InitDetectionReport> {
		const files: Record<string, string> = {};
		const unreadable: UnreadableFile[] = [];
		const read = async (path: RelPath): Promise<void> => {
			if (path in files) return;
			try {
				files[path] = await this.#fs.readText(path);
			} catch (error) {
				if (!(error instanceof QaFault)) throw error;
				unreadable.push({ path, reason: reasonOf(error) });
			}
		};

		for (const scanner of this.#scanners) {
			for (const config of await scanner.readConfigs()) {
				if (!(config.path in files)) files[config.path] = config.text;
			}
		}
		const configFiles = Object.keys(files).sort();

		const walk = await this.#fs.walk('.', { maxFiles: INIT_MAX_WALK_FILES });
		const paths = new Set<string>([...walk.files, ...configFiles]);

		const workflows = (await this.#fs.list(WORKFLOWS_DIR))
			.filter((name) => WORKFLOW_FILE.test(name))
			.map((name) => joinRelative(WORKFLOWS_DIR, name));
		for (const path of workflows) {
			paths.add(path);
			await read(path);
		}

		const firstPass: ConventionInput = { paths: [...paths].sort(), files };
		const frameworks = detectFrameworks(firstPass);

		if (frameworks.playwright.detected && frameworks.playwright.config !== undefined) {
			const location = frameworks.playwright.testLocation;
			const folder = location.status === 'detected' ? location.value : configFolder(frameworks.playwright.config);
			const tests = firstPass.paths.filter((p) => isUnder(p, folder) && TEST_FILE.test(p));
			for (const path of tests.slice(0, INIT_MAX_SAMPLED_FILES)) await read(path);
		}

		const collection = frameworks.bruno.collection;
		if (frameworks.bruno.detected && collection !== undefined) {
			const environments = joinRelative(collection, 'environments');
			const { files: bru } = await this.#fs.walk(collection, { suffixes: [BRU] });
			// Environment files come from the scanner; the rest are requests (and folder/collection settings).
			const requests = bru.filter((p) => configFolder(p) !== environments);
			for (const path of bru) paths.add(path);
			for (const path of requests.slice(0, INIT_MAX_SAMPLED_FILES)) await read(path);
		}

		const input: ConventionInput = { paths: [...paths].sort(), files };
		return {
			...(this.#project ? { project: this.#project } : {}),
			frameworks,
			noFrameworkDetected: !frameworks.playwright.detected && !frameworks.bruno.detected,
			conventions: detectConventionSet(input),
			hosts: detectHosts(input),
			configFiles,
			unreadable,
			truncated: walk.truncated,
		};
	}
}

function configFolder(config: string): string {
	const at = config.lastIndexOf('/');
	return at === -1 ? '.' : config.slice(0, at);
}

function describeDetection(detection: Detection<string | readonly string[]>): string {
	switch (detection.status) {
		case 'none':
			return 'none';
		case 'non-literal':
			return `non-literal ${detection.expression} (${detection.source})`;
		case 'detected': {
			const value = typeof detection.value === 'string' ? detection.value : detection.value.join(', ');
			return `${value} (${detection.source})`;
		}
	}
}

/** The text report shown by `qa-studio init` (REQ-008 c1, c5, c7, c8): one line per framework, item and host. */
export function formatInitDetection(report: InitDetectionReport): string[] {
	const lines: string[] = [];
	if (report.project) lines.push(`Project: ${report.project.root} (source: ${report.project.source})`);

	const { playwright, bruno } = report.frameworks;
	if (report.noFrameworkDetected) {
		lines.push(`Frameworks: ${NO_FRAMEWORK_DETECTED}`);
	} else {
		lines.push('Frameworks:');
		if (playwright.detected) {
			const location = playwright.testLocation;
			const tests =
				location.status === 'detected'
					? `tests in ${location.value} (${location.source})`
					: `tests in ${describeDetection(location)}`;
			lines.push(`  Playwright: ${playwright.config}, ${tests}`);
		}
		if (bruno.detected) lines.push(`  Bruno: collection ${bruno.collection}`);
	}

	lines.push('Conventions:');
	for (const item of CONVENTION_ITEMS) lines.push(`  ${item}: ${describeDetection(report.conventions[item])}`);

	if (report.hosts.length === 0) {
		lines.push('Hosts: none');
	} else {
		lines.push('Hosts:');
		for (const host of report.hosts) lines.push(`  ${host.origin} (${host.source})`);
	}

	for (const file of report.unreadable) lines.push(`Unreadable: ${file.path} (${file.reason})`);
	if (report.truncated) lines.push(`Truncated: the project walk stopped at ${INIT_MAX_WALK_FILES} files`);
	return lines;
}
