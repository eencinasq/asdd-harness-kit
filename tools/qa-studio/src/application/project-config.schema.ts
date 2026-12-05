/**
 * Schema of the QA Studio project config `qa/qa-studio.yaml`, version 1 (design §4.3; OI-4).
 *
 * Pure validation over the plain value the YAML codec returned: no I/O. Every path in the config is relative to the
 * project root and must resolve inside it; otherwise the key is invalid. Each top-level section is validated on its own,
 * so an invalid key does not hide the valid sections (design §3.5: read tools go on and name the key).
 */
import { z } from 'zod';
import { type NamedItem, QaFault } from '../domain/errors.ts';
import { resolveWithinRoot } from '../domain/write-allowlist.ts';

/** Where the config lives, relative to the project root. */
export const PROJECT_CONFIG_PATH = 'qa/qa-studio.yaml';

/** A probe root for judging relative paths; any absolute path works, nothing is read. */
const PROBE_ROOT = '/project-root';

/** True when `value` is a relative POSIX path that resolves inside the project root (the root itself included). */
export function isPathInsideRoot(value: string): boolean {
	if (value.trim() === '' || value.startsWith('/') || value.includes('\\') || value.includes('\u0000')) return false;
	if (/^[A-Za-z]:/.test(value)) return false;
	return resolveWithinRoot(PROBE_ROOT, value) !== undefined;
}

const configPath = z.string().refine(isPathInsideRoot, {
	message: 'must be a relative path that resolves inside the project root',
});

/** `scheme://host[:port]`: http or https, lower-case host, no path, no wildcard (design §4.3). */
const ORIGIN =
	/^https?:\/\/(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*|\[[0-9a-f:.]+\])(?::\d{1,5})?$/;

export const AllowlistEntrySchema = z.object({
	origin: z.string().regex(ORIGIN, 'must be scheme://host[:port] with scheme http or https, lower-case host, no path'),
	source: z.string().min(1),
	reviewed: z.boolean(),
});

export type ConfigAllowlistEntry = z.infer<typeof AllowlistEntrySchema>;

export const FrameworksSchema = z.object({
	playwright: z
		.object({ config: configPath.optional(), test_location: configPath.optional() })
		.nullish()
		.transform((v) => v ?? undefined),
	bruno: z
		.object({ collection: configPath.optional(), test_location: configPath.optional() })
		.nullish()
		.transform((v) => v ?? undefined),
});

/** `environment_allowlist:` with no value is read as an empty list ("absent or empty", REQ-003 c14). */
export const EnvironmentAllowlistSchema = z
	.array(AllowlistEntrySchema)
	.nullable()
	.transform((v) => v ?? []);

export const ResultsLocationsSchema = z.object({
	playwright_allure: z
		.array(configPath)
		.nullish()
		.transform((v) => v ?? []),
	bruno: z
		.array(configPath)
		.nullish()
		.transform((v) => v ?? []),
});

export const GithubActionsSchema = z.object({
	repository: z
		.string()
		.regex(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/, 'must be owner/repo')
		.optional(),
	artifacts: z.array(z.string().min(1)).optional(),
});

export const ConventionsSchema = z.object({
	playwright_test_suffix: z.string().min(1).optional(),
	playwright_test_id_attribute: z.string().min(1).optional(),
	playwright_tag_style: z.enum(['tag-option', 'title']).optional(),
	playwright_page_objects: configPath.optional(),
	bruno_environments: z.array(z.string().min(1)).optional(),
	bruno_base_url_variable: z.string().min(1).optional(),
});

/** The whole config, strict form (every section valid). Unknown keys are ignored. */
export const ProjectConfigSchema = z.object({
	version: z.literal(1),
	frameworks: FrameworksSchema.optional(),
	environment_allowlist: EnvironmentAllowlistSchema.optional(),
	results_locations: ResultsLocationsSchema.optional(),
	github_actions: GithubActionsSchema.optional(),
	conventions: ConventionsSchema.optional(),
});

export type ProjectConfig = z.infer<typeof ProjectConfigSchema>;

const SECTIONS = {
	frameworks: FrameworksSchema,
	environment_allowlist: EnvironmentAllowlistSchema,
	results_locations: ResultsLocationsSchema,
	github_actions: GithubActionsSchema,
	conventions: ConventionsSchema,
} as const;

type SectionName = keyof typeof SECTIONS;

/** One invalid key: the dotted path (`frameworks.playwright.test_location`, `results_locations.bruno.1`) and why. */
export interface ConfigIssue {
	readonly key: string;
	readonly message: string;
}

export interface ConfigValidation {
	/** The valid sections; an invalid section is left out. Empty (version only) when `version` is invalid. */
	readonly config: ProjectConfig | undefined;
	readonly invalid: readonly ConfigIssue[];
}

function issuesOf(prefix: string, error: z.ZodError): ConfigIssue[] {
	return error.issues.map((issue) => ({
		key: [prefix, ...issue.path.map(String)].filter((s) => s !== '').join('.') || prefix,
		message: issue.message,
	}));
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Validates section by section. A wrong or missing `version`, or a document that is not a map, makes the whole config
 * unusable (`config: undefined`); otherwise each invalid section is dropped and its keys are listed.
 */
export function validateProjectConfig(raw: unknown): ConfigValidation {
	if (!isRecord(raw)) return { config: undefined, invalid: [{ key: '(document)', message: 'must be a YAML map' }] };
	const version = z.literal(1).safeParse(raw.version);
	if (!version.success) return { config: undefined, invalid: [{ key: 'version', message: 'must be 1' }] };

	const config: Record<string, unknown> = { version: 1 };
	const invalid: ConfigIssue[] = [];
	for (const name of Object.keys(SECTIONS) as SectionName[]) {
		// An empty key (`frameworks:`) is absent; for the allowlist it means "empty" (REQ-003 c14), handled by its schema.
		if (raw[name] === undefined || (raw[name] === null && name !== 'environment_allowlist')) continue;
		const parsed = SECTIONS[name].safeParse(raw[name]);
		if (parsed.success) config[name] = parsed.data;
		else invalid.push(...issuesOf(name, parsed.error));
	}
	return { config: config as ProjectConfig, invalid };
}

/** The `CONFIG_INVALID` fault naming every invalid key (design §3.3). */
export function configInvalidFault(issues: readonly ConfigIssue[], cause?: unknown): QaFault {
	const named: NamedItem[] = issues.map((issue) => ({ kind: 'key', name: issue.key, detail: issue.message }));
	const keys = issues.map((issue) => issue.key).join(', ');
	return new QaFault(
		'CONFIG_INVALID',
		`${PROJECT_CONFIG_PATH} is invalid at ${keys}`,
		named,
		cause === undefined ? undefined : { cause },
	);
}

/** Strict parse: the whole config, or `QaFault` `CONFIG_INVALID` naming every invalid key. */
export function parseProjectConfig(raw: unknown): ProjectConfig {
	const { config, invalid } = validateProjectConfig(raw);
	if (config === undefined || invalid.length > 0) throw configInvalidFault(invalid);
	return config;
}
