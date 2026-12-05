/**
 * D12 convention set and static extractors (design §2, ADR-009; REQ-008 c1, c5, c8).
 *
 * Pure domain module: every function works over file TEXT and project-relative paths that a caller (AD06 scanners,
 * A08 init) already read. Nothing here imports, requires or evaluates a config: values are taken from literals found
 * by targeted patterns. A value written as an expression (a variable, `process.env`, a template with `${}`) is reported
 * as `non-literal` with its source text, so the engineer can set it in `qa/qa-studio.yaml` (ADR-009 §1).
 */

/** One convention item: the value detected, nothing detected, or a value that is set but not a literal. */
export type Detection<T> =
	| { readonly status: 'detected'; readonly value: T; readonly source: string }
	| { readonly status: 'none' }
	| { readonly status: 'non-literal'; readonly expression: string; readonly source: string };

export type NoneDetected = { readonly status: 'none' };

/** "None detected". */
export const NONE: NoneDetected = Object.freeze({ status: 'none' });

/** The closed convention set of REQ-008 c5 (ADR-009 §2). */
export const CONVENTION_ITEMS = [
	'playwright_config',
	'playwright_test_dir',
	'playwright_test_suffix',
	'playwright_test_id_attribute',
	'playwright_base_url',
	'playwright_tag_style',
	'playwright_page_objects',
	'bruno_collection',
	'bruno_environments',
	'bruno_base_url_variable',
	'allure_results_dir',
	'bruno_report_paths',
	'github_artifacts',
] as const;

export type ConventionItem = (typeof CONVENTION_ITEMS)[number];

export type TagStyle = 'tag-option' | 'title';

export interface ConventionSet {
	readonly playwright_config: Detection<string>;
	readonly playwright_test_dir: Detection<string>;
	readonly playwright_test_suffix: Detection<string>;
	readonly playwright_test_id_attribute: Detection<string>;
	readonly playwright_base_url: Detection<string>;
	readonly playwright_tag_style: Detection<TagStyle>;
	readonly playwright_page_objects: Detection<string>;
	readonly bruno_collection: Detection<string>;
	readonly bruno_environments: Detection<readonly string[]>;
	readonly bruno_base_url_variable: Detection<string>;
	readonly allure_results_dir: Detection<string>;
	readonly bruno_report_paths: Detection<readonly string[]>;
	readonly github_artifacts: Detection<readonly string[]>;
}

/**
 * What the caller read from the project: every project-relative path it listed (POSIX separators), and the text of
 * the files the extractors need (Playwright config, `package.json`, Playwright test files, Bruno `.bru` files,
 * `.github/workflows/*.yml`). A file absent from `files` is treated as unread, never guessed.
 */
export interface ConventionInput {
	readonly paths: readonly string[];
	readonly files: Readonly<Record<string, string>>;
}

export interface PlaywrightFramework {
	readonly detected: boolean;
	readonly config?: string;
	readonly testLocation: Detection<string>;
}

export interface BrunoFramework {
	readonly detected: boolean;
	readonly collection?: string;
}

export interface DetectedFrameworks {
	readonly playwright: PlaywrightFramework;
	readonly bruno: BrunoFramework;
}

/** A detected host (REQ-008 c8): an origin `scheme://host[:port]` and where it was read. */
export interface DetectedHost {
	readonly origin: string;
	readonly source: string;
}

/** One `actions/upload-artifact` step. `literal` is false when the name holds a `${{ }}` expression. */
export interface UploadArtifact {
	readonly name: string;
	readonly literal: boolean;
	readonly paths: readonly string[];
}

export const PLAYWRIGHT_CONFIG_FILES = [
	'playwright.config.ts',
	'playwright.config.js',
	'playwright.config.mts',
	'playwright.config.mjs',
	'playwright.config.cts',
	'playwright.config.cjs',
] as const;

const TEST_SUFFIX = /\.(?:spec|test)\.(?:ts|tsx|js|jsx|mjs|cjs|mts|cts)$/;
const PAGE_OBJECT_SEGMENT = /^(?:pages|page-objects|page_objects|pageobjects|page-object|pom|poms)$/i;
const BASE_URL_VARIABLE = /^(?:base[_-]?url|api[_-]?url|base|host|url)$/i;

// ---------------------------------------------------------------------------------------------------------------------
// Paths (POSIX strings only; no `node:path` in the domain)

function segments(path: string): string[] {
	return path.split('/').filter((s) => s !== '' && s !== '.');
}

/** True when a path is in `node_modules` or under a dot folder such as `.git`, which detection ignores. */
function isIgnored(path: string): boolean {
	const parts = segments(path);
	return parts.slice(0, -1).some((s) => s === 'node_modules' || s.startsWith('.'));
}

function dirname(path: string): string {
	const parts = segments(path);
	return parts.length <= 1 ? '.' : parts.slice(0, -1).join('/');
}

function basename(path: string): string {
	const parts = segments(path);
	return parts[parts.length - 1] ?? '';
}

/** Joins a relative path to a base folder and normalizes `.` and `..`. The result is `.` for the root. */
export function joinRelative(base: string, relative: string): string {
	const out: string[] = [];
	for (const part of [...segments(base), ...segments(relative)]) {
		if (part === '..') {
			if (out.length > 0 && out[out.length - 1] !== '..') out.pop();
			else out.push('..');
		} else {
			out.push(part);
		}
	}
	return out.length === 0 ? '.' : out.join('/');
}

function isUnder(path: string, folder: string): boolean {
	return folder === '.' || path === folder || path.startsWith(`${folder}/`);
}

function depth(path: string): number {
	return segments(path).length;
}

function byDepthThenName(a: string, b: string): number {
	return depth(a) - depth(b) || (a < b ? -1 : a > b ? 1 : 0);
}

// ---------------------------------------------------------------------------------------------------------------------
// TypeScript / JavaScript config text

/** Blanks `//` and `/* *\/` comments outside string literals, keeping offsets. */
function stripComments(text: string): string {
	let out = '';
	let i = 0;
	let quote: string | null = null;
	while (i < text.length) {
		const ch = text[i] as string;
		const next = text[i + 1];
		if (quote) {
			out += ch;
			if (ch === '\\' && i + 1 < text.length) {
				out += next;
				i += 2;
				continue;
			}
			if (ch === quote) quote = null;
			i++;
			continue;
		}
		if (ch === '"' || ch === "'" || ch === '`') {
			quote = ch;
			out += ch;
			i++;
		} else if (ch === '/' && next === '/') {
			while (i < text.length && text[i] !== '\n') {
				out += ' ';
				i++;
			}
		} else if (ch === '/' && next === '*') {
			const end = text.indexOf('*/', i + 2);
			const stop = end === -1 ? text.length : end + 2;
			out += text.slice(i, stop).replace(/[^\n]/g, ' ');
			i = stop;
		} else {
			out += ch;
			i++;
		}
	}
	return out;
}

type ValueRead =
	| { readonly literal: true; readonly value: string }
	| { readonly literal: false; readonly expression: string };

/** Reads the value that starts at `start`: a string literal, or the expression up to the end of the property. */
function readValue(text: string, start: number): ValueRead {
	const first = text[start];
	if (first === "'" || first === '"' || first === '`') {
		let i = start + 1;
		let raw = '';
		while (i < text.length && text[i] !== first) {
			if (text[i] === '\\' && i + 1 < text.length) {
				raw += text[i + 1];
				i += 2;
				continue;
			}
			raw += text[i];
			i++;
		}
		if (first === '`' && raw.includes('${')) return { literal: false, expression: text.slice(start, i + 1) };
		return { literal: true, value: raw };
	}
	let level = 0;
	let i = start;
	for (; i < text.length; i++) {
		const ch = text[i];
		if (ch === '(' || ch === '[' || ch === '{') level++;
		else if (ch === ')' || ch === ']' || ch === '}') {
			if (level === 0) break;
			level--;
		} else if ((ch === ',' || ch === '\n') && level === 0) break;
	}
	return { literal: false, expression: text.slice(start, i).trim() };
}

function keyPattern(key: string): RegExp {
	return new RegExp(`(?<![\\w$.])['"]?${key}['"]?\\s*:\\s*`, 'g');
}

/** Every value set for `key` in an object literal (`key: value`), plus a shorthand `{ key }` as non-literal. */
function readAll(text: string, key: string): ValueRead[] {
	const code = stripComments(text);
	const found: ValueRead[] = [];
	for (const match of code.matchAll(keyPattern(key))) {
		found.push(readValue(code, (match.index ?? 0) + match[0].length));
	}
	if (found.length === 0 && new RegExp(`[{,]\\s*${key}\\s*(?=[,}])`).test(code)) {
		found.push({ literal: false, expression: key });
	}
	return found;
}

function toDetection(read: ValueRead | undefined, source: string): Detection<string> {
	if (!read) return NONE;
	return read.literal
		? { status: 'detected', value: read.value, source }
		: { status: 'non-literal', expression: read.expression, source };
}

/** The Playwright config file: at the root first, else the shallowest one (REQ-008 c5). */
export function detectPlaywrightConfigFile(paths: readonly string[]): Detection<string> {
	const names: readonly string[] = PLAYWRIGHT_CONFIG_FILES;
	const candidates = paths
		.filter((p) => names.includes(basename(p)) && !isIgnored(p))
		.map((p) => segments(p).join('/'));
	candidates.sort((a, b) => byDepthThenName(a, b) || names.indexOf(basename(a)) - names.indexOf(basename(b)));
	const config = candidates[0];
	return config ? { status: 'detected', value: config, source: config } : NONE;
}

/** `testDir` as written in the config (relative to the config's folder). */
export function extractTestDir(configText: string): Detection<string> {
	return toDetection(readAll(configText, 'testDir')[0], 'testDir');
}

/** `use.testIdAttribute`. */
export function extractTestIdAttribute(configText: string): Detection<string> {
	return toDetection(readAll(configText, 'testIdAttribute')[0], 'use.testIdAttribute');
}

/** `use.baseURL` (the first one set). */
export function extractBaseUrl(configText: string): Detection<string> {
	return toDetection(readAll(configText, 'baseURL')[0], 'use.baseURL');
}

/** Every literal `baseURL` of the config (top level and projects), for the hosts of REQ-008 c8. */
export function extractBaseUrls(configText: string): string[] {
	return readAll(configText, 'baseURL').flatMap((r) => (r.literal ? [r.value] : []));
}

function hasAllureDependency(packageJsonText: string | undefined): boolean {
	const pkg = parsePackageJson(packageJsonText);
	if (!pkg) return false;
	return ['dependencies', 'devDependencies', 'optionalDependencies'].some((field) => {
		const deps = pkg[field];
		return typeof deps === 'object' && deps !== null && 'allure-playwright' in deps;
	});
}

/** The `allure-playwright` reporter options window: from the reporter name to the end of its tuple. */
function allureReporterWindow(code: string): string | undefined {
	const at = code.search(/['"]allure-playwright['"]/);
	if (at === -1) return undefined;
	let level = 0;
	let i = at + 'allure-playwright'.length + 2;
	for (; i < code.length; i++) {
		const ch = code[i];
		if (ch === '(' || ch === '[' || ch === '{') level++;
		else if (ch === ')' || ch === ']' || ch === '}') {
			if (level === 0) break;
			level--;
		}
	}
	return code.slice(at, i);
}

/**
 * The Allure results directory: the `allure-playwright` reporter `resultsDir` (or `resultsFolder`, `outputFolder`) as
 * written (relative to the config folder); else `allure-results` when `allure-playwright` is a reporter or a dependency
 * (ADR-009 §3). The default's source is `allure-playwright default`.
 */
export function extractAllureResultsDir(
	configText: string | undefined,
	packageJsonText: string | undefined,
): Detection<string> {
	const window = configText === undefined ? undefined : allureReporterWindow(stripComments(configText));
	if (window !== undefined) {
		for (const key of ['resultsDir', 'resultsFolder', 'outputFolder']) {
			const read = readAll(window, key)[0];
			if (read) return toDetection(read, `allure-playwright ${key}`);
		}
	}
	if (window !== undefined || hasAllureDependency(packageJsonText)) {
		return { status: 'detected', value: 'allure-results', source: ALLURE_DEFAULT_SOURCE };
	}
	return NONE;
}

const ALLURE_DEFAULT_SOURCE = 'allure-playwright default';

// ---------------------------------------------------------------------------------------------------------------------
// Playwright test files

/** The most frequent test file suffix (`.spec.ts`, `.test.js`...) among the given paths. */
export function detectTestSuffix(paths: readonly string[]): Detection<string> {
	const counts = new Map<string, number>();
	for (const path of paths) {
		const suffix = TEST_SUFFIX.exec(path)?.[0];
		if (suffix) counts.set(suffix, (counts.get(suffix) ?? 0) + 1);
	}
	const best = mostFrequent(counts);
	return best ? { status: 'detected', value: best, source: 'test file names' } : NONE;
}

function mostFrequent(counts: ReadonlyMap<string, number>): string | undefined {
	return [...counts.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0];
}

const TAG_OPTION = /\btag\s*:\s*['"`[]/g;
const TITLE_CALL =
	/\b(?:test|it)(?:\.(?:describe|only|skip|fixme|fail|slow|serial|parallel))*\s*\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/g;
const TITLE_TAG = /(?:^|\s)@[\w-]+/;

/** The tag style of the test files: the `tag` option (`{ tag: '@x' }`) or a tag in the title (`'title @x'`). */
export function detectTagStyle(testTexts: readonly string[]): Detection<TagStyle> {
	let option = 0;
	let title = 0;
	for (const text of testTexts) {
		const code = stripComments(text);
		option += [...code.matchAll(TAG_OPTION)].length;
		title += [...code.matchAll(TITLE_CALL)].filter((m) => TITLE_TAG.test(m[2] ?? '')).length;
	}
	if (option === 0 && title === 0) return NONE;
	return { status: 'detected', value: option >= title ? 'tag-option' : 'title', source: 'test files' };
}

/**
 * The page-object folder (`pages`, `page-objects`, `pom`...): one under the test location first; otherwise one outside
 * application source folders (`src/`, `app/`), so a web app's own `pages/` is not taken.
 */
export function detectPageObjectFolder(paths: readonly string[], testLocation: string | undefined): Detection<string> {
	const folders = new Set<string>();
	for (const path of paths) {
		if (isIgnored(path)) continue;
		const parts = segments(path);
		const at = parts.slice(0, -1).findIndex((s) => PAGE_OBJECT_SEGMENT.test(s));
		if (at !== -1) folders.add(parts.slice(0, at + 1).join('/'));
	}
	const all = [...folders].sort(byDepthThenName);
	const underTests =
		testLocation && testLocation !== '.' ? all.filter((f) => isUnder(f, testLocation) && f !== testLocation) : [];
	const chosen = underTests[0] ?? all.find((f) => !/^(?:src|app)(?:\/|$)/.test(f) && !f.includes('/src/'));
	return chosen ? { status: 'detected', value: chosen, source: 'project folders' } : NONE;
}

// ---------------------------------------------------------------------------------------------------------------------
// Bruno

/** The Bruno collection root: the shallowest folder holding `bruno.json`, outside `node_modules` and dot folders. */
export function detectBrunoCollectionRoot(paths: readonly string[]): Detection<string> {
	const roots = paths.filter((p) => basename(p) === 'bruno.json' && !isIgnored(p)).map(dirname);
	roots.sort(byDepthThenName);
	const root = roots[0];
	return root ? { status: 'detected', value: root, source: root === '.' ? 'bruno.json' : `${root}/bruno.json` } : NONE;
}

function environmentFiles(paths: readonly string[], collectionRoot: string): string[] {
	const folder = joinRelative(collectionRoot, 'environments');
	return paths
		.map((p) => segments(p).join('/'))
		.filter((p) => dirname(p) === folder && p.endsWith('.bru'))
		.sort();
}

function environmentName(path: string): string {
	return basename(path).replace(/\.bru$/, '');
}

/** The Bruno environment names: `<collection>/environments/*.bru`, sorted. */
export function detectBrunoEnvironmentNames(
	paths: readonly string[],
	collectionRoot: string,
): Detection<readonly string[]> {
	const names = environmentFiles(paths, collectionRoot).map(environmentName);
	return names.length > 0
		? { status: 'detected', value: names, source: joinRelative(collectionRoot, 'environments') }
		: NONE;
}

/** The enabled variables of a Bruno environment's `vars { }` block (`~` marks a disabled one). */
export function extractBrunoEnvironmentVars(envText: string): Record<string, string> {
	const vars: Record<string, string> = {};
	const lines = envText.split(/\r?\n/);
	const start = lines.findIndex((l) => /^\s*vars\s*\{\s*$/.test(l));
	if (start === -1) return vars;
	for (const line of lines.slice(start + 1)) {
		if (/^\s*\}\s*$/.test(line)) break;
		const match = /^\s*([^\s:~][^:]*?)\s*:\s*(.*?)\s*$/.exec(line);
		if (match?.[1] !== undefined) vars[match[1]] = match[2] ?? '';
	}
	return vars;
}

/**
 * The base-URL variable name: the variable the request URLs start with (`url: {{baseUrl}}/cart`); else an environment
 * variable named like a base URL or host; else the first environment variable holding an absolute URL.
 */
export function detectBrunoBaseUrlVariable(
	envTexts: readonly string[],
	requestTexts: readonly string[],
): Detection<string> {
	const counts = new Map<string, number>();
	for (const text of requestTexts) {
		const name = /^\s*url\s*:\s*\{\{\s*([\w.-]+)\s*\}\}/m.exec(text)?.[1];
		if (name && !name.startsWith('process.env.')) counts.set(name, (counts.get(name) ?? 0) + 1);
	}
	const fromRequests = mostFrequent(counts);
	if (fromRequests) return { status: 'detected', value: fromRequests, source: 'bruno request urls' };
	const vars = envTexts.flatMap((t) => Object.entries(extractBrunoEnvironmentVars(t)));
	const named = vars.find(([name]) => BASE_URL_VARIABLE.test(name));
	const chosen = named ?? vars.find(([, value]) => toOrigin(value) !== undefined);
	return chosen ? { status: 'detected', value: chosen[0], source: 'bruno environments' } : NONE;
}

/** The origins of the absolute `http(s)` URL values of a Bruno environment (REQ-008 c8). */
export function extractBrunoEnvironmentHosts(envText: string): string[] {
	const origins = Object.values(extractBrunoEnvironmentVars(envText)).flatMap((v) => toOrigin(v) ?? []);
	return [...new Set(origins)];
}

/** `scheme://host[:port]` of an absolute `http`/`https` URL, the host in lower case; `undefined` otherwise. */
export function toOrigin(value: string): string | undefined {
	const text = value.trim().replace(/^['"]|['"]$/g, '');
	if (!/^https?:\/\//i.test(text) || text.includes('{{') || text.includes('${')) return undefined;
	try {
		const url = new URL(text);
		return url.protocol === 'http:' || url.protocol === 'https:' ? `${url.protocol}//${url.host}` : undefined;
	} catch {
		return undefined;
	}
}

// ---------------------------------------------------------------------------------------------------------------------
// package.json (read as JSON data, never run)

function parsePackageJson(text: string | undefined): Record<string, unknown> | undefined {
	if (text === undefined) return undefined;
	try {
		const parsed: unknown = JSON.parse(text);
		return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
			? (parsed as Record<string, unknown>)
			: undefined;
	} catch {
		return undefined;
	}
}

const BRUNO_REPORTER_FLAG = /--reporter-(?:json|junit)(?:=|\s+)(['"]?)([^\s'"]+)\1/g;

/**
 * The Bruno report paths: the `--reporter-json` and `--reporter-junit` targets of `bru run` in `package.json`
 * scripts, resolved against a preceding `cd <dir> &&` of the same script. Sorted, unique.
 */
export function extractBrunoReportPaths(packageJsonText: string | undefined): Detection<readonly string[]> {
	const scripts = parsePackageJson(packageJsonText)?.['scripts'];
	if (typeof scripts !== 'object' || scripts === null) return NONE;
	const found = new Set<string>();
	for (const script of Object.values(scripts)) {
		if (typeof script !== 'string') continue;
		let cwd = '.';
		for (const command of script.split(/&&|\|\||;/)) {
			const cd = /^\s*cd\s+(['"]?)([^\s'"]+)\1\s*$/.exec(command);
			if (cd?.[2]) cwd = joinRelative(cwd, cd[2]);
			if (!/\bbru\s+run\b/.test(command)) continue;
			for (const match of command.matchAll(BRUNO_REPORTER_FLAG)) {
				if (match[2]) found.add(joinRelative(cwd, match[2]));
			}
		}
	}
	return found.size > 0 ? { status: 'detected', value: [...found].sort(), source: 'package.json scripts' } : NONE;
}

// ---------------------------------------------------------------------------------------------------------------------
// GitHub Actions workflow text (line-based; the YAML is not loaded)

function indentOf(line: string): number {
	return /^\s*/.exec(line)?.[0].length ?? 0;
}

function isBlank(line: string): boolean {
	return /^\s*(?:#.*)?$/.test(line);
}

/** A scalar's text: quotes removed, or a trailing ` # comment` removed when unquoted. */
function scalar(raw: string): string {
	const text = raw.trim();
	const quoted = /^(['"])(.*)\1$/.exec(text);
	if (quoted) return quoted[2] ?? '';
	const quotedWithComment = /^(['"])(.*?)\1\s+#.*$/.exec(text);
	if (quotedWithComment) return quotedWithComment[2] ?? '';
	return text.replace(/\s+#.*$/, '');
}

/** The `key: value` of a line at a given key column (after an optional `- `), or undefined. */
function keyAt(line: string, column: number, key: string): string | undefined {
	const match = new RegExp(`^(\\s*(?:-\\s+)?)${key}\\s*:(.*)$`).exec(line);
	return match && match[1]?.length === column ? (match[2] ?? '') : undefined;
}

/** Every `actions/upload-artifact` step of a workflow: its artifact name and `path` entries. */
export function extractUploadArtifacts(workflowText: string): UploadArtifact[] {
	const lines = workflowText.split(/\r?\n/);
	const artifacts: UploadArtifact[] = [];
	lines.forEach((line, i) => {
		const uses = /^(\s*(?:-\s+)?)uses\s*:\s*['"]?actions\/upload-artifact@/.exec(line);
		if (!uses) return;
		const column = uses[1]?.length ?? 0;
		let start = i;
		if (!/-\s+$/.test(uses[1] ?? '')) {
			for (let j = i - 1; j >= 0; j--) {
				const prev = lines[j] ?? '';
				if (isBlank(prev)) continue;
				const dash = /^(\s*)-\s+/.exec(prev);
				if (dash && (dash[0].length === column || indentOf(prev) < column)) {
					start = j;
					break;
				}
				if (indentOf(prev) < column) break;
			}
		}
		let end = i + 1;
		while (end < lines.length && (isBlank(lines[end] ?? '') || indentOf(lines[end] ?? '') >= column)) end++;
		const step = lines.slice(start, end);
		const withAt = step.findIndex((l) => keyAt(l, column, 'with') !== undefined);
		if (withAt === -1) return;
		const block: string[] = [];
		for (const l of step.slice(withAt + 1)) {
			if (!isBlank(l) && indentOf(l) <= column) break;
			block.push(l);
		}
		const child = indentOf(block.find((l) => !isBlank(l)) ?? '');
		let name = 'artifact';
		const paths: string[] = [];
		block.forEach((l, k) => {
			const nameValue = keyAt(l, child, 'name');
			if (nameValue !== undefined) name = scalar(nameValue);
			const pathValue = keyAt(l, child, 'path');
			if (pathValue === undefined) return;
			const inline = scalar(pathValue);
			if (/^[|>][-+]?$/.test(inline)) {
				for (const sub of block.slice(k + 1)) {
					if (!isBlank(sub) && indentOf(sub) <= child) break;
					if (!isBlank(sub)) paths.push(scalar(sub));
				}
			} else if (inline !== '') {
				paths.push(inline);
			}
		});
		artifacts.push({ name, literal: !name.includes('${{'), paths });
	});
	return artifacts;
}

function normalizeArtifactPath(path: string): string {
	const beforeGlob = path.split('*')[0] ?? '';
	return joinRelative('.', beforeGlob.replace(/^!/, ''));
}

function overlaps(a: string, b: string): boolean {
	return a !== '.' && b !== '.' && (isUnder(a, b) || isUnder(b, a));
}

/**
 * The names of the artifacts that upload test results: an artifact whose `path` overlaps a results location, or names
 * an `allure` or `bruno` folder or file.
 */
export function detectResultsArtifactNames(
	workflows: readonly { readonly path: string; readonly text: string }[],
	resultsLocations: readonly string[],
): Detection<readonly string[]> {
	const locations = resultsLocations.map((l) => joinRelative('.', l));
	const names: string[] = [];
	const expressions: string[] = [];
	const sources: string[] = [];
	for (const workflow of workflows) {
		for (const artifact of extractUploadArtifacts(workflow.text)) {
			const matches = artifact.paths.some((raw) => {
				const path = normalizeArtifactPath(raw);
				return locations.some((l) => overlaps(path, l)) || /(?:^|[/_.-])(?:allure|bruno)/i.test(path);
			});
			if (!matches) continue;
			const target = artifact.literal ? names : expressions;
			if (!target.includes(artifact.name)) target.push(artifact.name);
			if (!sources.includes(workflow.path)) sources.push(workflow.path);
		}
	}
	const source = sources.join(', ');
	if (names.length > 0) return { status: 'detected', value: names, source };
	if (expressions.length > 0) return { status: 'non-literal', expression: expressions.join(', '), source };
	return NONE;
}

// ---------------------------------------------------------------------------------------------------------------------
// Aggregates for A08 init (REQ-008 c1, c5, c8)

function qualify<T>(detection: Detection<T>, file: string): Detection<T> {
	return detection.status === 'none' ? detection : { ...detection, source: `${file} ${detection.source}` };
}

function resolveDetected(detection: Detection<string>, base: string): Detection<string> {
	return detection.status === 'detected' ? { ...detection, value: joinRelative(base, detection.value) } : detection;
}

interface PlaywrightFacts {
	readonly config: Detection<string>;
	readonly configText: string | undefined;
	readonly configDir: string;
	/** The testDir as detected, resolved to the project root (or none / non-literal). */
	readonly testDir: Detection<string>;
}

function playwrightFacts(input: ConventionInput): PlaywrightFacts {
	const config = detectPlaywrightConfigFile(input.paths);
	if (config.status !== 'detected') return { config, configText: undefined, configDir: '.', testDir: NONE };
	const configText = input.files[config.value];
	const configDir = dirname(config.value);
	const testDir =
		configText === undefined ? NONE : resolveDetected(qualify(extractTestDir(configText), config.value), configDir);
	return { config, configText, configDir, testDir };
}

function brunoTexts(input: ConventionInput, collection: string): { env: string[]; requests: string[] } {
	const envFiles = environmentFiles(input.paths, collection);
	const env = envFiles.flatMap((p) => input.files[p] ?? []);
	const requests = Object.keys(input.files)
		.filter((p) => p.endsWith('.bru') && isUnder(p, collection) && !envFiles.includes(p) && !isIgnored(p))
		.sort()
		.flatMap((p) => input.files[p] ?? []);
	return { env, requests };
}

/** Every item of the closed convention set, each with its value, `none` or `non-literal` (REQ-008 c5). */
export function detectConventionSet(input: ConventionInput): ConventionSet {
	const pw = playwrightFacts(input);
	const text = pw.configText;
	const configFile = pw.config.status === 'detected' ? pw.config.value : undefined;
	const location = pw.testDir.status === 'detected' ? pw.testDir.value : pw.configDir;
	const testPaths =
		configFile === undefined
			? []
			: input.paths.filter((p) => isUnder(p, location) && !isIgnored(p) && TEST_SUFFIX.test(p));
	const testTexts = testPaths.flatMap((p) => input.files[p] ?? []);

	const collection = detectBrunoCollectionRoot(input.paths);
	const bruno = collection.status === 'detected' ? brunoTexts(input, collection.value) : undefined;

	const packageJson = input.files['package.json'];
	const allureRaw = extractAllureResultsDir(text, packageJson);
	const allure =
		allureRaw.status === 'detected' && allureRaw.source !== ALLURE_DEFAULT_SOURCE && configFile !== undefined
			? qualify(resolveDetected(allureRaw, pw.configDir), configFile)
			: allureRaw;
	const reports = extractBrunoReportPaths(packageJson);
	const resultsLocations = [
		...(allure.status === 'detected' ? [allure.value] : []),
		...(reports.status === 'detected' ? reports.value : []),
	];
	const workflows = Object.keys(input.files)
		.filter((p) => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(p))
		.sort()
		.map((p) => ({ path: p, text: input.files[p] ?? '' }));

	const fromConfig = (extract: (t: string) => Detection<string>): Detection<string> =>
		text === undefined || configFile === undefined ? NONE : qualify(extract(text), configFile);

	return {
		playwright_config: pw.config,
		playwright_test_dir: pw.testDir,
		playwright_test_suffix: detectTestSuffix(testPaths),
		playwright_test_id_attribute: fromConfig(extractTestIdAttribute),
		playwright_base_url: fromConfig(extractBaseUrl),
		playwright_tag_style: detectTagStyle(testTexts),
		playwright_page_objects: configFile === undefined ? NONE : detectPageObjectFolder(input.paths, location),
		bruno_collection: collection,
		bruno_environments:
			collection.status === 'detected' ? detectBrunoEnvironmentNames(input.paths, collection.value) : NONE,
		bruno_base_url_variable: bruno ? detectBrunoBaseUrlVariable(bruno.env, bruno.requests) : NONE,
		allure_results_dir: allure,
		bruno_report_paths: reports,
		github_artifacts: detectResultsArtifactNames(workflows, resultsLocations),
	};
}

/**
 * The detected frameworks and their test locations (REQ-008 c1). A Playwright config without `testDir` uses its own
 * folder, as Playwright does.
 */
export function detectFrameworks(input: ConventionInput): DetectedFrameworks {
	const pw = playwrightFacts(input);
	const playwright: PlaywrightFramework =
		pw.config.status === 'detected'
			? {
					detected: true,
					config: pw.config.value,
					testLocation:
						pw.testDir.status === 'none'
							? { status: 'detected', value: pw.configDir, source: `${pw.config.value} default testDir` }
							: pw.testDir,
				}
			: { detected: false, testLocation: NONE };
	const collection = detectBrunoCollectionRoot(input.paths);
	const bruno: BrunoFramework =
		collection.status === 'detected' ? { detected: true, collection: collection.value } : { detected: false };
	return { playwright, bruno };
}

/**
 * The hosts detected (REQ-008 c8): each literal Playwright `baseURL`, then the absolute URL values of each Bruno
 * environment, in environment-name order. An origin is listed once, with its first source.
 */
export function detectHosts(input: ConventionInput): DetectedHost[] {
	const hosts: DetectedHost[] = [];
	const add = (origin: string | undefined, source: string): void => {
		if (origin !== undefined && !hosts.some((h) => h.origin === origin)) hosts.push({ origin, source });
	};
	const pw = playwrightFacts(input);
	if (pw.config.status === 'detected' && pw.configText !== undefined) {
		for (const url of extractBaseUrls(pw.configText)) add(toOrigin(url), `${pw.config.value} use.baseURL`);
	}
	const collection = detectBrunoCollectionRoot(input.paths);
	if (collection.status === 'detected') {
		for (const path of environmentFiles(input.paths, collection.value)) {
			const text = input.files[path];
			if (text === undefined) continue;
			for (const origin of extractBrunoEnvironmentHosts(text))
				add(origin, `bruno environment "${environmentName(path)}"`);
		}
	}
	return hosts;
}
