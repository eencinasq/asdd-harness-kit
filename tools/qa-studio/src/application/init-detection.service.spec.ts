import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { BrunoScanner } from '../adapters/bruno-scanner.ts';
import { NodeProjectFs } from '../adapters/node-project-fs.ts';
import { PlaywrightScanner } from '../adapters/playwright-scanner.ts';
import { CONVENTION_ITEMS } from '../domain/conventions.ts';
import { QaFault } from '../domain/errors.ts';
import type {
	ConfigFileText,
	FsStat,
	ProjectFs,
	RelPath,
	TestScanner,
	TestScanOutcome,
	WalkOptions,
	WalkResult,
} from '../ports/index.ts';
import {
	formatInitDetection,
	type InitDetectionReport,
	InitDetectionService,
	NO_FRAMEWORK_DETECTED,
} from './init-detection.service.ts';

const FIXTURE = fileURLToPath(new URL('../../test/fixtures/project', import.meta.url));

/** The real adapters (AD01, AD06), wired only in this spec; the service takes them by injection. */
async function detectWithRealAdapters(root: string): Promise<InitDetectionReport> {
	const fs = await NodeProjectFs.open(root);
	const service = new InitDetectionService({
		fs,
		scanners: [new PlaywrightScanner(fs), new BrunoScanner(fs)],
		project: { root: fs.root, source: 'flag' },
	});
	return service.detect();
}

async function writeProject(root: string, files: Record<string, string>): Promise<void> {
	for (const [path, text] of Object.entries(files)) {
		await mkdir(dirname(join(root, path)), { recursive: true });
		await writeFile(join(root, path), text);
	}
}

/** In-memory P01: directories are implied by the file paths; `list` returns direct entry names. */
class MemoryFs implements ProjectFs {
	readonly root = '/memory/project';
	readonly reads: string[] = [];
	readonly #files: Map<string, string>;

	constructor(files: Record<string, string>) {
		this.#files = new Map(Object.entries(files));
	}

	async readText(path: RelPath): Promise<string> {
		this.reads.push(path);
		const text = this.#files.get(path);
		if (text === undefined) throw new QaFault('INTERNAL', `missing ${path}`, [{ kind: 'path', name: path }]);
		return text;
	}

	async readBytes(path: RelPath): Promise<Uint8Array> {
		return new TextEncoder().encode(await this.readText(path));
	}

	async stat(path: RelPath): Promise<FsStat | null> {
		if (this.#files.has(path)) return { kind: 'file', size: 1, mtimeMs: 0 };
		return [...this.#files.keys()].some((p) => p.startsWith(`${path}/`))
			? { kind: 'directory', size: 0, mtimeMs: 0 }
			: null;
	}

	async list(dir: RelPath): Promise<readonly string[]> {
		const prefix = dir === '.' || dir === '' ? '' : `${dir}/`;
		const names = new Set<string>();
		for (const p of this.#files.keys()) {
			if (p.startsWith(prefix)) names.add(p.slice(prefix.length).split('/')[0] as string);
		}
		return [...names].sort();
	}

	async walk(dir: RelPath, options: WalkOptions = {}): Promise<WalkResult> {
		const prefix = dir === '.' || dir === '' ? '' : `${dir}/`;
		const files = [...this.#files.keys()]
			.filter((p) => p.startsWith(prefix))
			.filter((p) => !p.split('/').some((s) => s.startsWith('.') || s === 'node_modules'))
			.filter((p) => !options.suffixes || options.suffixes.some((s) => p.endsWith(s)))
			.sort();
		return { files, truncated: false };
	}
}

class StubScanner implements TestScanner {
	constructor(
		readonly framework: 'playwright' | 'bruno',
		readonly configs: readonly ConfigFileText[],
	) {}

	async scanTests(): Promise<TestScanOutcome> {
		return { tests: [], unreadable: [], truncated: false };
	}

	async readConfigs(): Promise<readonly ConfigFileText[]> {
		return this.configs;
	}
}

describe('A08 init detection on the fixture project (real AD01 and AD06 adapters)', () => {
	let report: InitDetectionReport;

	before(async () => {
		report = await detectWithRealAdapters(FIXTURE);
	});

	test('REQ-008 c1: reports Playwright with its testDir and Bruno with its collection', () => {
		assert.equal(report.noFrameworkDetected, false);
		assert.equal(report.frameworks.playwright.detected, true);
		assert.equal(report.frameworks.playwright.config, 'playwright.config.ts');
		assert.deepEqual(report.frameworks.playwright.testLocation, {
			status: 'detected',
			value: 'tests/e2e',
			source: 'playwright.config.ts testDir',
		});
		assert.deepEqual(report.frameworks.bruno, { detected: true, collection: 'api-tests' });
		const text = formatInitDetection(report).join('\n');
		assert.match(text, /Playwright: playwright\.config\.ts, tests in tests\/e2e \(playwright\.config\.ts testDir\)/);
		assert.match(text, /Bruno: collection api-tests/);
		assert.doesNotMatch(text, new RegExp(NO_FRAMEWORK_DETECTED));
	});

	test('REQ-008 c5: reports every convention item of the closed set with its value and source', () => {
		assert.deepEqual(Object.keys(report.conventions).sort(), [...CONVENTION_ITEMS].sort());
		const c = report.conventions;
		assert.deepEqual(c.playwright_config, {
			status: 'detected',
			value: 'playwright.config.ts',
			source: 'playwright.config.ts',
		});
		assert.equal(c.playwright_test_dir.status === 'detected' && c.playwright_test_dir.value, 'tests/e2e');
		assert.equal(c.playwright_test_suffix.status === 'detected' && c.playwright_test_suffix.value, '.spec.ts');
		assert.equal(
			c.playwright_test_id_attribute.status === 'detected' && c.playwright_test_id_attribute.value,
			'data-testid',
		);
		assert.equal(
			c.playwright_base_url.status === 'detected' && c.playwright_base_url.value,
			'https://staging.shop.example',
		);
		// Tag style needs the test file texts: read through ProjectFs under the detected testDir.
		assert.equal(c.playwright_tag_style.status === 'detected' && c.playwright_tag_style.value, 'tag-option');
		assert.equal(c.playwright_page_objects.status === 'detected' && c.playwright_page_objects.value, 'tests/pages');
		assert.equal(c.bruno_collection.status === 'detected' && c.bruno_collection.value, 'api-tests');
		assert.deepEqual(c.bruno_environments.status === 'detected' && c.bruno_environments.value, ['local', 'staging']);
		// The base-URL variable comes from the request `.bru` texts, which readConfigs does not return.
		assert.deepEqual(c.bruno_base_url_variable, {
			status: 'detected',
			value: 'baseUrl',
			source: 'bruno request urls',
		});
		assert.equal(c.allure_results_dir.status === 'detected' && c.allure_results_dir.value, 'allure-results');
		assert.deepEqual(c.bruno_report_paths.status === 'detected' && c.bruno_report_paths.value, [
			'reports/bruno-junit.xml',
			'reports/bruno.json',
		]);
		// The workflows sit under a dot folder the walk skips; they are read by explicit paths.
		assert.deepEqual(c.github_artifacts.status === 'detected' && c.github_artifacts.value, [
			'allure-results',
			'bruno-report',
		]);
	});

	test('REQ-008 c5: the text report names each convention item with its value and source', () => {
		const lines = formatInitDetection(report);
		for (const item of CONVENTION_ITEMS) {
			assert.ok(
				lines.some((l) => l.startsWith(`  ${item}: `)),
				`missing line for ${item}`,
			);
		}
		assert.ok(lines.includes('  playwright_test_id_attribute: data-testid (playwright.config.ts use.testIdAttribute)'));
		assert.ok(lines.includes('  bruno_environments: local, staging (api-tests/environments)'));
		assert.match(lines[0] ?? '', /^Project: .+ \(source: flag\)$/);
	});

	test('REQ-008 c8: reports the Playwright baseURL and the Bruno environment hosts with their sources', () => {
		assert.deepEqual(report.hosts, [
			{ origin: 'https://staging.shop.example', source: 'playwright.config.ts use.baseURL' },
			{ origin: 'http://localhost:3000', source: 'bruno environment "local"' },
			{ origin: 'https://api.staging.shop.example', source: 'bruno environment "staging"' },
		]);
		const text = formatInitDetection(report).join('\n');
		assert.match(text, /https:\/\/staging\.shop\.example \(playwright\.config\.ts use\.baseURL\)/);
		assert.match(text, /http:\/\/localhost:3000 \(bruno environment "local"\)/);
		assert.deepEqual(report.unreadable, []);
	});
});

describe('A08 init detection on an empty project', () => {
	let root: string;

	before(async () => {
		root = await mkdtemp(join(tmpdir(), 'qa-studio-init-empty-'));
	});

	after(async () => {
		await rm(root, { recursive: true, force: true });
	});

	test('REQ-008 c7: reports that no framework was detected', async () => {
		const report = await detectWithRealAdapters(root);
		assert.equal(report.noFrameworkDetected, true);
		assert.equal(report.frameworks.playwright.detected, false);
		assert.equal(report.frameworks.bruno.detected, false);
		assert.ok(formatInitDetection(report).includes(`Frameworks: ${NO_FRAMEWORK_DETECTED}`));
	});

	test('REQ-008 c5, c8: reports none for every convention item and no hosts', async () => {
		const report = await detectWithRealAdapters(root);
		for (const item of CONVENTION_ITEMS) assert.deepEqual(report.conventions[item], { status: 'none' }, item);
		assert.deepEqual(report.hosts, []);
		const lines = formatInitDetection(report);
		for (const item of CONVENTION_ITEMS) assert.ok(lines.includes(`  ${item}: none`), item);
		assert.ok(lines.includes('Hosts: none'));
	});
});

describe('A08 init detection: static reads only', () => {
	let root: string;

	before(async () => {
		root = await mkdtemp(join(tmpdir(), 'qa-studio-init-nonliteral-'));
		await writeProject(root, {
			'playwright.config.ts': [
				'(globalThis as Record<string, unknown>).__qaStudioInitEvaluated = true;',
				"throw new Error('evaluated');",
				'export default defineConfig({',
				'  testDir: process.env.E2E_DIR,',
				'  use: { baseURL: process.env.BASE_URL },',
				'});',
			].join('\n'),
		});
	});

	after(async () => {
		await rm(root, { recursive: true, force: true });
	});

	test('REQ-008 c5: an expression is reported as non-literal with its source, and the config is never evaluated', async () => {
		const report = await detectWithRealAdapters(root);
		assert.equal((globalThis as Record<string, unknown>)['__qaStudioInitEvaluated'], undefined);
		assert.deepEqual(report.conventions.playwright_test_dir, {
			status: 'non-literal',
			expression: 'process.env.E2E_DIR',
			source: 'playwright.config.ts testDir',
		});
		assert.equal(report.conventions.playwright_base_url.status, 'non-literal');
		assert.deepEqual(report.hosts, []);
		const lines = formatInitDetection(report);
		assert.ok(lines.includes('  playwright_test_dir: non-literal process.env.E2E_DIR (playwright.config.ts testDir)'));
	});
});

describe('A08 init detection: composition over the ports', () => {
	const files = {
		'package.json': '{"scripts":{"api":"bru run api --reporter-json out/api.json"}}',
		'playwright.config.ts': "export default { testDir: 'e2e', use: { baseURL: 'https://app.example' } };",
		'e2e/home.spec.ts': "test('home @smoke', async () => {});",
		'api/bruno.json': '{"name":"api"}',
		'api/environments/dev.bru': 'vars {\n  host: https://api.dev.example\n}\n',
		'api/items/list.bru': 'get {\n  url: {{host}}/items\n}\n',
		'.github/workflows/ci.yaml':
			'jobs:\n  t:\n    steps:\n      - uses: actions/upload-artifact@v4\n        with:\n          name: api-report\n          path: out/api.json\n',
		'.github/workflows/notes.txt': 'not a workflow',
	};

	test('REQ-008 c5: de-duplicates config texts by path when both scanners return package.json', async () => {
		const fs = new MemoryFs(files);
		const pkg = (framework: 'playwright' | 'bruno'): ConfigFileText => ({
			framework,
			kind: 'package_json',
			path: 'package.json',
			text: files['package.json'],
		});
		const service = new InitDetectionService({
			fs,
			scanners: [
				new StubScanner('playwright', [
					{
						framework: 'playwright',
						kind: 'playwright_config',
						path: 'playwright.config.ts',
						text: files['playwright.config.ts'],
					},
					pkg('playwright'),
				]),
				new StubScanner('bruno', [
					pkg('bruno'),
					{ framework: 'bruno', kind: 'bruno_collection', path: 'api/bruno.json', text: files['api/bruno.json'] },
					{
						framework: 'bruno',
						kind: 'bruno_environment',
						path: 'api/environments/dev.bru',
						text: files['api/environments/dev.bru'],
					},
				]),
			],
		});
		const report = await service.detect();
		assert.deepEqual(report.configFiles, [
			'api/bruno.json',
			'api/environments/dev.bru',
			'package.json',
			'playwright.config.ts',
		]);
		const c = report.conventions;
		assert.equal(c.playwright_tag_style.status === 'detected' && c.playwright_tag_style.value, 'title');
		assert.deepEqual(c.bruno_base_url_variable, { status: 'detected', value: 'host', source: 'bruno request urls' });
		assert.deepEqual(c.bruno_report_paths.status === 'detected' && c.bruno_report_paths.value, ['out/api.json']);
		assert.deepEqual(c.github_artifacts.status === 'detected' && c.github_artifacts.value, ['api-report']);
		assert.deepEqual(
			report.hosts.map((h) => h.origin),
			['https://app.example', 'https://api.dev.example'],
		);
		// Config texts come from the scanners; ProjectFs is read only for tests, requests and workflows.
		assert.ok(!fs.reads.includes('package.json'));
		assert.ok(!fs.reads.includes('.github/workflows/notes.txt'));
		assert.ok(fs.reads.includes('.github/workflows/ci.yaml'));
		assert.ok(fs.reads.includes('api/items/list.bru'));
		assert.ok(fs.reads.includes('e2e/home.spec.ts'));
	});

	test('REQ-008 c5: an unreadable file is named and the rest is still reported', async () => {
		class FailingFs extends MemoryFs {
			override async readText(path: RelPath): Promise<string> {
				if (path === '.github/workflows/ci.yaml') {
					throw new QaFault('INTERNAL', 'cannot read', [{ kind: 'path', name: path, detail: 'unreadable' }]);
				}
				return super.readText(path);
			}
		}
		const fs = new FailingFs(files);
		const service = new InitDetectionService({ fs, scanners: [new PlaywrightScanner(fs), new BrunoScanner(fs)] });
		const report = await service.detect();
		assert.deepEqual(report.unreadable, [{ path: '.github/workflows/ci.yaml', reason: 'unreadable' }]);
		assert.deepEqual(report.conventions.github_artifacts, { status: 'none' });
		assert.equal(report.frameworks.playwright.detected, true);
		assert.match(formatInitDetection(report).join('\n'), /Unreadable: \.github\/workflows\/ci\.yaml \(unreadable\)/);
	});
});
