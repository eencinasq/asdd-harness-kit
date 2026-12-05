/**
 * AD06 Playwright static scanner (design §2 P06/AD06; REQ-005 c1, c3; REQ-008 c1, c4, c5). Implements `TestScanner`
 * over a `ProjectFs`:
 *
 * - `scanTests` walks each location for test files by suffix (`.spec.ts`, `.test.js`...), reads each file once as
 *   text and finds its tests, titles and case links with D05 (`scanLinks(..., 'playwright')`). Untagged tests are
 *   returned with no case links, so coverage can count them as orphans. A file that cannot be read is named in
 *   `unreadable` and the rest is scanned; the file cap sets `truncated`.
 * - `readConfigs` finds `playwright.config.*` (D12 `detectPlaywrightConfigFile`) and returns its text, plus the root
 *   `package.json`, as inputs for the D12 extractors. The config is read as text only: it is never imported,
 *   required or evaluated (ADR-009).
 */

import { scanLinks } from '../domain/case-link.ts';
import {
	type Detection,
	detectPlaywrightConfigFile,
	detectTestSuffix,
	extractTestDir,
	joinRelative,
	NONE,
	PLAYWRIGHT_CONFIG_FILES,
} from '../domain/conventions.ts';
import { QaFault } from '../domain/errors.ts';
import type {
	ConfigFileText,
	FsStat,
	ProjectFs,
	RelPath,
	ScannedTest,
	TestScanner,
	TestScanOutcome,
	UnreadableFile,
} from '../ports/index.ts';

/** Test file suffixes Playwright picks up by default (`testMatch`), in every script extension. */
export const PLAYWRIGHT_TEST_SUFFIXES: readonly string[] = Object.freeze(
	['spec', 'test'].flatMap((kind) =>
		['ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs', 'mts', 'cts'].map((ext) => `.${kind}.${ext}`),
	),
);

export const DEFAULT_MAX_TEST_FILES = 10_000;
/** Depth below the root searched for a Playwright config (a config in `web/e2e/` is found). */
export const DEFAULT_CONFIG_SEARCH_DEPTH = 3;

export interface PlaywrightScannerOptions {
	/** Maximum test files scanned in one `scanTests` call; beyond it the outcome is `truncated`. */
	readonly maxFiles?: number;
	/** Directory depth below the root searched for `playwright.config.*`. */
	readonly configSearchDepth?: number;
}

/** The effective Playwright test location and test file suffix (REQ-008 c1, c4, c5). */
export interface PlaywrightTestLocation {
	readonly testLocation: Detection<string>;
	readonly testSuffix: Detection<string>;
}

function folderOf(path: RelPath): string {
	const at = path.lastIndexOf('/');
	return at === -1 ? '.' : path.slice(0, at);
}

/** A short reason for an unreadable file, without the file content or an absolute path. */
function reasonOf(error: unknown): string {
	const text = error instanceof Error ? error.message : '';
	if (/too large/i.test(text)) return 'too large';
	if (/not found/i.test(text)) return 'not found';
	if (/outside the project root/i.test(text)) return 'outside the project root';
	return 'unreadable';
}

export class PlaywrightScanner implements TestScanner {
	readonly framework = 'playwright' as const;
	readonly #fs: ProjectFs;
	readonly #maxFiles: number;
	readonly #configDepth: number;

	constructor(fs: ProjectFs, options: PlaywrightScannerOptions = {}) {
		this.#fs = fs;
		this.#maxFiles = options.maxFiles ?? DEFAULT_MAX_TEST_FILES;
		this.#configDepth = options.configSearchDepth ?? DEFAULT_CONFIG_SEARCH_DEPTH;
	}

	async scanTests(locations: readonly RelPath[]): Promise<TestScanOutcome> {
		const { files, truncated, unreadable } = await this.#testFiles(locations);
		const tests: ScannedTest[] = [];
		for (const path of files) {
			let content: string;
			try {
				content = await this.#fs.readText(path);
			} catch (error) {
				unreadable.push({ path, reason: reasonOf(error) });
				continue;
			}
			for (const found of scanLinks(content, 'playwright')) {
				tests.push({
					framework: 'playwright',
					path,
					title: found.title,
					line: found.line,
					caseLinks: [...found.caseIds],
					tags: [...found.tags],
				});
			}
		}
		return { tests, unreadable, truncated };
	}

	async readConfigs(): Promise<readonly ConfigFileText[]> {
		const config = await this.#configPath();
		if (config === undefined) return [];
		const out: ConfigFileText[] = [];
		const text = await this.#readOptional(config);
		if (text !== undefined) out.push({ framework: 'playwright', kind: 'playwright_config', path: config, text });
		const pkg = await this.#readOptional('package.json');
		if (pkg !== undefined) out.push({ framework: 'playwright', kind: 'package_json', path: 'package.json', text: pkg });
		return out;
	}

	/**
	 * The effective test location: the config's `testDir` resolved against the config's folder, else the config's
	 * folder (as Playwright does), else none. The suffix is the most frequent one among the test files found there.
	 */
	async detectTestLocation(): Promise<PlaywrightTestLocation> {
		const config = await this.#configPath();
		if (config === undefined) return { testLocation: NONE, testSuffix: NONE };
		const configDir = folderOf(config);
		const text = await this.#readOptional(config);
		const testDir = text === undefined ? NONE : extractTestDir(text);
		let testLocation: Detection<string>;
		if (testDir.status === 'detected') {
			testLocation = {
				status: 'detected',
				value: joinRelative(configDir, testDir.value),
				source: `${config} testDir`,
			};
		} else if (testDir.status === 'non-literal') {
			return {
				testLocation: { status: 'non-literal', expression: testDir.expression, source: `${config} testDir` },
				testSuffix: NONE,
			};
		} else {
			testLocation = { status: 'detected', value: configDir, source: `${config} default testDir` };
		}
		const { files } = await this.#fs.walk(testLocation.value, {
			suffixes: PLAYWRIGHT_TEST_SUFFIXES,
			maxFiles: this.#maxFiles,
		});
		return { testLocation, testSuffix: detectTestSuffix(files) };
	}

	async #configPath(): Promise<RelPath | undefined> {
		const { files } = await this.#fs.walk('.', {
			suffixes: PLAYWRIGHT_CONFIG_FILES,
			maxDepth: this.#configDepth,
		});
		const detected = detectPlaywrightConfigFile(files);
		return detected.status === 'detected' ? detected.value : undefined;
	}

	async #readOptional(path: RelPath): Promise<string | undefined> {
		const st = await this.#fs.stat(path);
		if (st?.kind !== 'file') return undefined;
		try {
			return await this.#fs.readText(path);
		} catch (error) {
			if (error instanceof QaFault) return undefined;
			throw error;
		}
	}

	/** The test files under the locations, each once, sorted, capped at `maxFiles`. */
	async #testFiles(
		locations: readonly RelPath[],
	): Promise<{ files: RelPath[]; truncated: boolean; unreadable: UnreadableFile[] }> {
		const found = new Set<RelPath>();
		const unreadable: UnreadableFile[] = [];
		let truncated = false;
		for (const location of locations) {
			let st: FsStat | null;
			try {
				st = await this.#fs.stat(location);
			} catch (error) {
				unreadable.push({ path: location, reason: reasonOf(error) });
				continue;
			}
			if (st === null) continue;
			if (st.kind === 'file') {
				if (PLAYWRIGHT_TEST_SUFFIXES.some((s) => location.endsWith(s))) found.add(location);
				continue;
			}
			if (st.kind !== 'directory') continue;
			try {
				const walked = await this.#fs.walk(location, {
					suffixes: PLAYWRIGHT_TEST_SUFFIXES,
					maxFiles: this.#maxFiles + 1,
				});
				for (const file of walked.files) found.add(file);
				if (walked.truncated) truncated = true;
			} catch (error) {
				unreadable.push({ path: location, reason: reasonOf(error) });
			}
		}
		const files = [...found].sort();
		if (files.length > this.#maxFiles) {
			truncated = true;
			files.length = this.#maxFiles;
		}
		return { files, truncated, unreadable };
	}
}
