/**
 * A01 project context (design §2 A01, §3.5, §4.3; ADR-007).
 *
 * Resolves the project root (`resolveProjectRoot`), loads `qa/qa-studio.yaml` through the injected P01 `ProjectFs` and an
 * injected parse function (the AD07 codec is wired by the composition root: the application never imports adapters),
 * validates it with the §4.3 schema, and exposes:
 * - the effective test locations: a value set in the config wins over detection (REQ-008 c4);
 * - the environment allowlist with its state `absent | empty | present` and the unreviewed entries (REQ-003 c14);
 * - the inputs of the D07 write allowlist (REQ-003 c7);
 * - the results locations, or none with a note when none is configured (REQ-005 c10).
 *
 * The config is read on every call (no caching). An unreadable or invalid config never stops a read path: the context
 * says `config.status: 'invalid'` with the keys and a `CONFIG_INVALID` fault, valid sections are still used, and the
 * locations fall back to detection. An unreadable allowlist is reported as `absent`, so generation and healing refuse
 * (design §3.5, same as REQ-003 c14).
 */
import type { AllowlistEntry } from '../domain/content-policy.ts';
import { detectFrameworks, PLAYWRIGHT_CONFIG_FILES } from '../domain/conventions.ts';
import { QaFault } from '../domain/errors.ts';
import type { WriteAllowlist } from '../domain/write-allowlist.ts';
import type { ProjectFs, RelPath } from '../ports/index.ts';
import {
	type ConfigIssue,
	configInvalidFault,
	PROJECT_CONFIG_PATH,
	type ProjectConfig,
	validateProjectConfig,
} from './project-config.schema.ts';
import { type ProjectRoot, type ProjectRootInput, resolveProjectRoot } from './project-root.ts';

/**
 * Parses YAML text into a plain value. The real one is AD07 `parseYaml(text, { source })`, injected by the caller.
 * It throws `QaFault` `CONFIG_INVALID` (or any error) for text it cannot parse.
 */
export type ConfigParser = (text: string, source: string) => unknown;

export type ConfigState =
	| { readonly status: 'absent' }
	| { readonly status: 'valid' }
	| {
			readonly status: 'invalid';
			/** The invalid keys, dotted (`frameworks.playwright.test_location`), or the file for unparseable text. */
			readonly keys: readonly string[];
			readonly fault: QaFault;
	  };

/** Where an effective test location came from. */
export type LocationOrigin = 'config' | 'detected' | 'none';

export type EffectiveLocation =
	| { readonly origin: 'config' | 'detected'; readonly location: RelPath; readonly source: string }
	| { readonly origin: 'none'; readonly location?: undefined };

export type AllowlistState = 'absent' | 'empty' | 'present';

export interface EnvironmentAllowlist {
	/** `absent`: no config, no key, or an unreadable key. `empty`: the key has no entries (REQ-003 c14). */
	readonly state: AllowlistState;
	readonly entries: readonly Required<AllowlistEntry>[];
	/** Origins with `reviewed: false`: effective, but named as a warning (design §4.3). */
	readonly unreviewed: readonly string[];
}

export interface ResultsLocations {
	/** False when the config records no results location (REQ-005 c10). */
	readonly configured: boolean;
	readonly playwrightAllure: readonly RelPath[];
	readonly bruno: readonly RelPath[];
	/** Why every last result is none, when nothing is configured. */
	readonly note?: string;
}

export interface ProjectContext {
	readonly project: ProjectRoot;
	readonly configPath: typeof PROJECT_CONFIG_PATH;
	readonly config: ConfigState;
	/** The valid sections of the config (undefined when absent or unusable). */
	readonly settings: ProjectConfig | undefined;
	readonly testLocations: { readonly playwright: EffectiveLocation; readonly bruno: EffectiveLocation };
	/** The Playwright config file: set in the config, else detected. */
	readonly playwrightConfig?: RelPath;
	/** The Bruno collection: set in the config, else the Bruno test location. */
	readonly brunoCollection?: RelPath;
	readonly allowlist: EnvironmentAllowlist;
	readonly writeAllowlist: WriteAllowlist;
	readonly resultsLocations: ResultsLocations;
}

export interface LoadProjectContextInput {
	readonly project: ProjectRoot;
	readonly fs: ProjectFs;
	readonly parseConfig: ConfigParser;
}

export interface OpenProjectContextInput {
	readonly rootInput: ProjectRootInput;
	/** Opens P01 over the resolved root (AD01 `NodeProjectFs.open` in production). */
	readonly openFs: (root: string) => ProjectFs | Promise<ProjectFs>;
	readonly parseConfig: ConfigParser;
}

/** Caps for the detection walk: only config markers are listed, never test files. */
const DETECTION_WALK = { maxDepth: 6, maxFiles: 2000 } as const;
const DETECTION_MARKERS: readonly string[] = ['bruno.json', ...PLAYWRIGHT_CONFIG_FILES];

export const NO_RESULTS_LOCATION_NOTE = `no results location is configured in ${PROJECT_CONFIG_PATH} (results_locations)`;

/** Resolves the root (ADR-007; throws `PROJECT_ROOT_INVALID`), opens P01 over it and loads the context. */
export async function openProjectContext(input: OpenProjectContextInput): Promise<ProjectContext> {
	const project = await resolveProjectRoot(input.rootInput);
	const fs = await input.openFs(project.root);
	return loadProjectContext({ project, fs, parseConfig: input.parseConfig });
}

/** Loads and validates the config, then derives the effective values. Never throws for a bad config. */
export async function loadProjectContext(input: LoadProjectContextInput): Promise<ProjectContext> {
	const { config, settings } = await readConfig(input.fs, input.parseConfig);
	const frameworks = settings?.frameworks;

	const setPlaywright = frameworks?.playwright?.test_location;
	const setBruno = frameworks?.bruno?.test_location ?? frameworks?.bruno?.collection;
	const detected = setPlaywright !== undefined && setBruno !== undefined ? undefined : await detect(input.fs);

	const playwright: EffectiveLocation =
		setPlaywright !== undefined
			? {
					origin: 'config',
					location: setPlaywright,
					source: `${PROJECT_CONFIG_PATH} frameworks.playwright.test_location`,
				}
			: (detected?.playwright ?? { origin: 'none' });
	const bruno: EffectiveLocation =
		setBruno !== undefined
			? {
					origin: 'config',
					location: setBruno,
					source: `${PROJECT_CONFIG_PATH} frameworks.bruno.${frameworks?.bruno?.test_location !== undefined ? 'test_location' : 'collection'}`,
				}
			: (detected?.bruno ?? { origin: 'none' });

	const playwrightConfig = frameworks?.playwright?.config ?? detected?.playwrightConfig;
	const brunoCollection = frameworks?.bruno?.collection ?? bruno.location;
	const suffix = settings?.conventions?.playwright_test_suffix;

	return {
		project: input.project,
		configPath: PROJECT_CONFIG_PATH,
		config,
		settings,
		testLocations: { playwright, bruno },
		...(playwrightConfig === undefined ? {} : { playwrightConfig }),
		...(brunoCollection === undefined ? {} : { brunoCollection }),
		allowlist: allowlistOf(settings),
		writeAllowlist: {
			projectRoot: input.project.root,
			...(playwright.location === undefined ? {} : { playwrightTestLocation: playwright.location }),
			...(suffix === undefined ? {} : { playwrightTestSuffixes: [suffix] }),
			...(brunoCollection === undefined ? {} : { brunoCollection }),
		},
		resultsLocations: resultsOf(settings),
	};
}

async function readConfig(
	fs: ProjectFs,
	parseConfig: ConfigParser,
): Promise<{ config: ConfigState; settings: ProjectConfig | undefined }> {
	const stat = await fs.stat(PROJECT_CONFIG_PATH);
	if (stat === null) return { config: { status: 'absent' }, settings: undefined };
	if (stat.kind !== 'file') return invalidConfig([{ key: PROJECT_CONFIG_PATH, message: 'is not a file' }]);

	let raw: unknown;
	try {
		raw = parseConfig(await fs.readText(PROJECT_CONFIG_PATH), PROJECT_CONFIG_PATH);
	} catch (error) {
		const reason = error instanceof QaFault ? error.message : 'cannot be read or parsed';
		return invalidConfig([{ key: PROJECT_CONFIG_PATH, message: reason }], error);
	}
	const { config, invalid } = validateProjectConfig(raw);
	if (invalid.length === 0) return { config: { status: 'valid' }, settings: config };
	return { ...invalidConfig(invalid), settings: config };
}

function invalidConfig(
	issues: readonly ConfigIssue[],
	cause?: unknown,
): { config: ConfigState; settings: ProjectConfig | undefined } {
	return {
		config: { status: 'invalid', keys: issues.map((i) => i.key), fault: configInvalidFault(issues, cause) },
		settings: undefined,
	};
}

interface Detected {
	readonly playwright: EffectiveLocation;
	readonly bruno: EffectiveLocation;
	readonly playwrightConfig?: RelPath;
}

/** Static detection (ADR-009, D12): lists config markers, reads the Playwright config as text only. */
async function detect(fs: ProjectFs): Promise<Detected> {
	const walk = await fs.walk('.', { ...DETECTION_WALK, suffixes: DETECTION_MARKERS });
	const paths = walk.files;
	const probe = detectFrameworks({ paths, files: {} });
	const files: Record<string, string> = {};
	if (probe.playwright.config !== undefined) {
		try {
			files[probe.playwright.config] = await fs.readText(probe.playwright.config);
		} catch {
			// Unreadable config: detection falls back to the config folder, as Playwright does without testDir.
		}
	}
	const found = detectFrameworks({ paths, files });
	const pwLocation = found.playwright.testLocation;
	return {
		playwright:
			pwLocation.status === 'detected'
				? { origin: 'detected', location: pwLocation.value, source: pwLocation.source }
				: { origin: 'none' },
		bruno:
			found.bruno.collection !== undefined
				? { origin: 'detected', location: found.bruno.collection, source: 'bruno.json' }
				: { origin: 'none' },
		...(found.playwright.config === undefined ? {} : { playwrightConfig: found.playwright.config }),
	};
}

function allowlistOf(settings: ProjectConfig | undefined): EnvironmentAllowlist {
	const list = settings?.environment_allowlist;
	if (list === undefined) return { state: 'absent', entries: [], unreviewed: [] };
	const entries = list.map((e) => ({ origin: e.origin, source: e.source, reviewed: e.reviewed }));
	return {
		state: entries.length === 0 ? 'empty' : 'present',
		entries,
		unreviewed: entries.filter((e) => !e.reviewed).map((e) => e.origin),
	};
}

function resultsOf(settings: ProjectConfig | undefined): ResultsLocations {
	const playwrightAllure = settings?.results_locations?.playwright_allure ?? [];
	const bruno = settings?.results_locations?.bruno ?? [];
	const configured = playwrightAllure.length + bruno.length > 0;
	return configured
		? { configured, playwrightAllure, bruno }
		: { configured, playwrightAllure, bruno, note: NO_RESULTS_LOCATION_NOTE };
}
