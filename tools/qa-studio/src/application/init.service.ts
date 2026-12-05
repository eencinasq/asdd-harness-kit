/**
 * A08 init writer (design §2, §4.3, §5.7, ADR-009; REQ-008 c2, c3, c6, c8).
 *
 * Takes the init detection report and turns it into the QA Studio project config `qa/qa-studio.yaml`, version 1:
 * - `qa/` absent: creates `qa/`, `qa/cases/` and the config, even when no framework was detected (ADR-009). Hosts are
 *   recorded as allowlist entries `{origin, source, reviewed: false}` (RSK-004).
 * - `qa/` present: merges only the absent keys into the config through the injected codec (AD07 keeps comments and
 *   key order), writes only when a key was added, and reports the set values that differ from detection (c6). A
 *   missing config is created with an exclusive create, so an existing file is never overwritten.
 *
 * The FileWriter used by init has no allowlist (the D07 allowlist does not name the config), so this service confines
 * every target itself: each path handed to the port must be `qa` or under `qa/` (c3), or a `QaFault` is thrown before
 * the port is called. Application layer: depends on ports, domain and the config schema only; the YAML codec is
 * injected.
 */
import type { Detection } from '../domain/conventions.ts';
import { QaFault } from '../domain/errors.ts';
import type { FileWriter, ProjectFs, RelPath } from '../ports/index.ts';
import type { InitDetectionReport } from './init-detection.service.ts';
import { type ConfigIssue, PROJECT_CONFIG_PATH, validateProjectConfig } from './project-config.schema.ts';

/** The store folder (REQ-008 c2). */
export const INIT_STORE_DIR = 'qa';
/** The case store, created with the store folder. */
export const INIT_CASES_DIR = 'qa/cases';
/** The project config path. */
export const INIT_CONFIG_PATH = PROJECT_CONFIG_PATH;

const CONFIG_HEADER = [
	'# QA Studio project config, written by `qa-studio init` from static detection.',
	'# Set values win over detection; init only adds absent keys. Review each environment_allowlist entry and set',
	'# `reviewed: true` once checked.',
	'',
].join('\n');

/** A set value kept although detection found another one (REQ-008 c6). */
export interface ConfigDifference {
	/** Dotted key path, e.g. `frameworks.playwright.test_location`. */
	readonly key: string;
	readonly current: unknown;
	readonly detected: unknown;
}

export interface ConfigMergeOutcome {
	/** The document text after the merge (unchanged text when nothing was added). */
	readonly text: string;
	/** Dotted key paths added, in insertion order. */
	readonly added: readonly string[];
	readonly differing: readonly ConfigDifference[];
	/** True only when a key was added. */
	readonly changed: boolean;
}

/** The config codec port (wired to the AD07 YAML codec by the composition root). */
export interface InitConfigCodec {
	/** Serializes a plain config value to YAML text. */
	stringify(value: Readonly<Record<string, unknown>>): string;
	/**
	 * Adds the absent keys of `detected` to the document `text`, keeping set values, comments and key order. Throws
	 * `QaFault` `CONFIG_INVALID` naming `source` when the text cannot be parsed.
	 */
	mergeAbsent(text: string, detected: Readonly<Record<string, unknown>>, source: string): ConfigMergeOutcome;
}

/** Anything that yields the detection report (the `InitDetectionService`). */
export interface InitDetector {
	detect(): Promise<InitDetectionReport>;
}

export interface InitServiceDeps {
	readonly fs: ProjectFs;
	readonly detection: InitDetector;
	/** The P02 writer for the init route (no allowlist; this service confines targets to `qa/`). */
	readonly writer: FileWriter;
	readonly codec: InitConfigCodec;
}

export interface InitWriteResult {
	readonly report: InitDetectionReport;
	readonly configPath: RelPath;
	/** Whether `qa/` was created by this run or already existed. */
	readonly storeFolder: 'created' | 'existing';
	/** `created`: new config; `merged`: absent keys added; `unchanged`: nothing written. */
	readonly configAction: 'created' | 'merged' | 'unchanged';
	/** Directories created by this run. */
	readonly createdDirs: readonly RelPath[];
	/** Keys added to an existing config (dotted paths); empty when the config was created or unchanged. */
	readonly added: readonly string[];
	/** Set values kept that differ from detection (REQ-008 c6). */
	readonly differing: readonly ConfigDifference[];
	/** Detected values left out of the config because they would make it invalid. */
	readonly skipped: readonly ConfigIssue[];
}

export interface InitConfig {
	/** The plain config value built from detection; valid against the version-1 schema. */
	readonly config: Readonly<Record<string, unknown>>;
	readonly skipped: readonly ConfigIssue[];
}

/**
 * Refuses, with a `QaFault`, any write target that is not `qa` or a path under `qa/`: absolute paths, backslashes,
 * `.` or `..` segments, empty segments and segments that start with `.` are refused too (REQ-008 c3).
 */
export function assertInitWritePath(path: RelPath): RelPath {
	const segments = path.split('/');
	const valid =
		path !== '' &&
		!path.includes('\\') &&
		!path.includes('\u0000') &&
		segments[0] === INIT_STORE_DIR &&
		segments.every((segment) => segment !== '' && !segment.startsWith('.'));
	if (!valid) {
		throw new QaFault('INTERNAL', `init writes only under ${INIT_STORE_DIR}/: "${path}" refused`, [
			{ kind: 'path', name: path, detail: `not under ${INIT_STORE_DIR}/` },
		]);
	}
	return path;
}

function detected<T>(detection: Detection<T>): T | undefined {
	return detection.status === 'detected' ? detection.value : undefined;
}

/** Drops keys whose value is undefined or an empty object, recursively. */
function compact(value: Record<string, unknown>): Record<string, unknown> | undefined {
	const out: Record<string, unknown> = {};
	for (const [key, item] of Object.entries(value)) {
		if (item === undefined) continue;
		if (typeof item === 'object' && item !== null && !Array.isArray(item)) {
			const inner = compact(item as Record<string, unknown>);
			if (inner !== undefined) out[key] = inner;
			continue;
		}
		if (Array.isArray(item) && item.length === 0) continue;
		out[key] = item;
	}
	return Object.keys(out).length === 0 ? undefined : out;
}

/**
 * Builds the version-1 config from the detection report (design §4.3). Absent detections leave their keys out. A
 * section that would be invalid (a path outside the root, a malformed origin) is left out and named in `skipped`.
 */
export function buildInitConfig(report: InitDetectionReport): InitConfig {
	const { playwright, bruno } = report.frameworks;
	const c = report.conventions;

	const byOrigin = new Map<string, { origin: string; source: string; reviewed: false }>();
	for (const host of report.hosts) {
		if (!byOrigin.has(host.origin))
			byOrigin.set(host.origin, { origin: host.origin, source: host.source, reviewed: false });
	}
	const allowlist = [...byOrigin.values()];

	const allureDir = detected(c.allure_results_dir);
	const candidate =
		compact({
			frameworks: {
				playwright: playwright.detected
					? { config: playwright.config, test_location: detected(playwright.testLocation) }
					: undefined,
				bruno: bruno.detected ? { collection: bruno.collection, test_location: bruno.collection } : undefined,
			},
			environment_allowlist: allowlist,
			results_locations: {
				playwright_allure: allureDir === undefined ? undefined : [allureDir],
				bruno: detected(c.bruno_report_paths),
			},
			github_actions: { artifacts: detected(c.github_artifacts) },
			conventions: {
				playwright_test_suffix: detected(c.playwright_test_suffix),
				playwright_test_id_attribute: detected(c.playwright_test_id_attribute),
				playwright_tag_style: detected(c.playwright_tag_style),
				playwright_page_objects: detected(c.playwright_page_objects),
				bruno_environments: detected(c.bruno_environments),
				bruno_base_url_variable: detected(c.bruno_base_url_variable),
			},
		}) ?? {};

	const config: Record<string, unknown> = { version: 1, ...candidate };
	const { invalid } = validateProjectConfig(config);
	for (const issue of invalid) {
		const section = issue.key.split('.')[0] ?? issue.key;
		delete config[section];
	}
	return { config, skipped: invalid };
}

export class InitService {
	readonly #fs: ProjectFs;
	readonly #detection: InitDetector;
	readonly #writer: FileWriter;
	readonly #codec: InitConfigCodec;

	constructor(deps: InitServiceDeps) {
		this.#fs = deps.fs;
		this.#detection = deps.detection;
		this.#writer = deps.writer;
		this.#codec = deps.codec;
	}

	/** Detects, then creates or merges the store folder and its config (design §5.7). */
	async init(): Promise<InitWriteResult> {
		return this.apply(await this.#detection.detect());
	}

	/** Creates or merges the store folder and its config from a detection report already computed. */
	async apply(report: InitDetectionReport): Promise<InitWriteResult> {
		const { config, skipped } = buildInitConfig(report);
		const store = await this.#fs.stat(INIT_STORE_DIR);
		if (store !== null && store.kind !== 'directory') {
			throw new QaFault('CONFIG_INVALID', `${INIT_STORE_DIR} exists and is not a directory`, [
				{ kind: 'path', name: INIT_STORE_DIR, detail: 'not a directory' },
			]);
		}

		const createdDirs: RelPath[] = [];
		const base = {
			report,
			configPath: INIT_CONFIG_PATH,
			skipped,
			storeFolder: store === null ? 'created' : 'existing',
		} as const;
		if (store === null) {
			await this.#ensureDir(INIT_STORE_DIR);
			createdDirs.push(INIT_STORE_DIR);
		}
		if ((await this.#fs.stat(INIT_CASES_DIR)) === null) {
			await this.#ensureDir(INIT_CASES_DIR);
			createdDirs.push(INIT_CASES_DIR);
		}

		if ((await this.#fs.stat(INIT_CONFIG_PATH)) === null) {
			const created = await this.#writer.createExclusive({
				path: assertInitWritePath(INIT_CONFIG_PATH),
				content: `${CONFIG_HEADER}${this.#codec.stringify(config)}`,
			});
			if (created.status === 'created') {
				return { ...base, configAction: 'created', createdDirs, added: [], differing: [] };
			}
		}

		const text = await this.#fs.readText(INIT_CONFIG_PATH);
		const merged = this.#codec.mergeAbsent(text, config, INIT_CONFIG_PATH);
		if (merged.changed) {
			await this.#writer.writeAll([{ path: assertInitWritePath(INIT_CONFIG_PATH), content: merged.text }]);
		}
		return {
			...base,
			configAction: merged.changed ? 'merged' : 'unchanged',
			createdDirs,
			added: merged.added,
			differing: merged.differing,
		};
	}

	async #ensureDir(dir: RelPath): Promise<void> {
		await this.#writer.ensureDir(assertInitWritePath(dir));
	}
}

function show(value: unknown): string {
	return JSON.stringify(value) ?? String(value);
}

/** The write part of the `init` text report: what was created or added, and the kept values that differ. */
export function formatInitWrite(result: InitWriteResult): string[] {
	const lines: string[] = [];
	for (const dir of result.createdDirs) lines.push(`Created: ${dir}/`);
	switch (result.configAction) {
		case 'created':
			lines.push(`Created: ${result.configPath}`);
			break;
		case 'merged':
			lines.push(`Updated: ${result.configPath} (added ${result.added.join(', ')})`);
			break;
		case 'unchanged':
			lines.push(`Unchanged: ${result.configPath} (no absent key)`);
			break;
	}
	for (const diff of result.differing) {
		lines.push(`Kept: ${diff.key} = ${show(diff.current)} (detected ${show(diff.detected)})`);
	}
	for (const issue of result.skipped) lines.push(`Not recorded: ${issue.key} (${issue.message})`);
	return lines;
}
