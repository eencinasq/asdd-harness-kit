import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { NodeProjectFs } from '../adapters/node-project-fs.ts';
import { parseYaml } from '../adapters/yaml-codec.ts';
import { QaFault } from '../domain/errors.ts';
import { classifyWritePath } from '../domain/write-allowlist.ts';
import type { FsStat, ProjectFs, RelPath, WalkOptions, WalkResult } from '../ports/index.ts';
import { PROJECT_CONFIG_PATH, parseProjectConfig, validateProjectConfig } from './project-config.schema.ts';
import { type ConfigParser, loadProjectContext, openProjectContext } from './project-context.ts';
import type { ProjectRootProbe } from './project-root.ts';

const FIXTURE = fileURLToPath(new URL('../../test/fixtures/project', import.meta.url));

/** The real AD07 codec, wired only here (the application takes it by injection). */
const realParser: ConfigParser = (text, source) => parseYaml(text, { source });

/** In-memory P01 over a map of project-relative files. Directories are implied by the file paths. */
class MemoryFs implements ProjectFs {
	readonly root: string;
	readonly reads: string[] = [];
	walks = 0;
	readonly #files: Map<string, string>;

	constructor(root: string, files: Record<string, string>) {
		this.root = root;
		this.#files = new Map(Object.entries(files));
	}

	async readText(path: RelPath): Promise<string> {
		this.reads.push(path);
		const text = this.#files.get(path);
		if (text === undefined) throw new QaFault('INTERNAL', `missing ${path}`);
		return text;
	}

	async readBytes(path: RelPath): Promise<Uint8Array> {
		return new TextEncoder().encode(await this.readText(path));
	}

	async stat(path: RelPath): Promise<FsStat | null> {
		if (this.#files.has(path)) return { kind: 'file', size: this.#files.get(path)?.length ?? 0, mtimeMs: 0 };
		const prefix = `${path}/`;
		return [...this.#files.keys()].some((p) => p.startsWith(prefix))
			? { kind: 'directory', size: 0, mtimeMs: 0 }
			: null;
	}

	async list(): Promise<readonly string[]> {
		return [];
	}

	async walk(dir: RelPath, options: WalkOptions = {}): Promise<WalkResult> {
		this.walks += 1;
		const prefix = dir === '.' || dir === '' ? '' : `${dir}/`;
		const files = [...this.#files.keys()]
			.filter((p) => p.startsWith(prefix))
			.filter((p) => !p.split('/').some((s) => s.startsWith('.') || s === 'node_modules'))
			.filter((p) => options.suffixes === undefined || options.suffixes.some((s) => p.endsWith(s)))
			.sort();
		return { files, truncated: false };
	}
}

const PLAYWRIGHT_CONFIG = "export default defineConfig({ testDir: './tests/e2e' });\n";

function project(config: string | undefined, extra: Record<string, string> = {}): MemoryFs {
	return new MemoryFs('/work/shop', {
		'playwright.config.ts': PLAYWRIGHT_CONFIG,
		'tests/e2e/login.spec.ts': "test('x', () => {});\n",
		'api-tests/bruno.json': '{"version":"1"}',
		'api-tests/login.bru': 'meta { name: login }\n',
		...(config === undefined ? {} : { [PROJECT_CONFIG_PATH]: config }),
		...extra,
	});
}

async function load(fs: ProjectFs) {
	return loadProjectContext({ project: { root: fs.root, source: 'env' }, fs, parseConfig: realParser });
}

function assertConfigInvalid(error: unknown, key: string): true {
	assert.ok(error instanceof QaFault, `expected QaFault, got ${String(error)}`);
	assert.equal(error.code, 'CONFIG_INVALID');
	assert.ok(
		error.named.some((item) => item.kind === 'key' && item.name === key),
		`key ${key} not named in ${JSON.stringify(error.named)}`,
	);
	return true;
}

describe('A01 project context on the fixture project (design §2 A01, §4.3)', () => {
	test('REQ-008 c4: the configured test locations are effective, with their source', async () => {
		const fs = await NodeProjectFs.open(FIXTURE);
		const ctx = await load(fs);
		assert.equal(ctx.config.status, 'valid');
		assert.deepEqual(ctx.testLocations.playwright, {
			location: 'tests/e2e',
			origin: 'config',
			source: `${PROJECT_CONFIG_PATH} frameworks.playwright.test_location`,
		});
		assert.equal(ctx.testLocations.bruno.location, 'api-tests');
		assert.equal(ctx.testLocations.bruno.origin, 'config');
	});

	test('REQ-003 c14: the fixture allowlist is present, and the unreviewed entry is flagged', async () => {
		const ctx = await load(await NodeProjectFs.open(FIXTURE));
		assert.equal(ctx.allowlist.state, 'present');
		assert.deepEqual(
			ctx.allowlist.entries.map((e) => [e.origin, e.reviewed]),
			[
				['https://staging.shop.example', false],
				['http://localhost:3000', true],
			],
		);
		assert.deepEqual(ctx.allowlist.unreviewed, ['https://staging.shop.example']);
	});

	test('REQ-005 c10: the fixture configures no results location, so it is reported as none with a reason', async () => {
		const ctx = await load(await NodeProjectFs.open(FIXTURE));
		assert.equal(ctx.resultsLocations.configured, false);
		assert.deepEqual(ctx.resultsLocations.playwrightAllure, []);
		assert.deepEqual(ctx.resultsLocations.bruno, []);
		assert.match(ctx.resultsLocations.note ?? '', /no results location is configured/);
	});

	test('REQ-003 c7: the write allowlist covers the case store and the effective locations', async () => {
		const ctx = await load(await NodeProjectFs.open(FIXTURE));
		const allow = ctx.writeAllowlist;
		assert.equal(allow.projectRoot, ctx.project.root);
		assert.equal(allow.playwrightTestLocation, 'tests/e2e');
		assert.equal(allow.brunoCollection, 'api-tests');
		assert.deepEqual(allow.playwrightTestSuffixes, ['.spec.ts']);
		assert.equal(classifyWritePath(allow, 'tests/e2e/new.spec.ts').allowed, true);
		assert.equal(classifyWritePath(allow, 'api-tests/new.bru').allowed, true);
		assert.equal(classifyWritePath(allow, 'src/app.ts').allowed, false);
	});

	test('REQ-007 c6: openProjectContext resolves the root through resolveProjectRoot', async () => {
		const probe: ProjectRootProbe = { isDirectory: async () => true };
		const opened: string[] = [];
		const ctx = await openProjectContext({
			rootInput: { mode: 'server', env: { QA_STUDIO_PROJECT_ROOT: FIXTURE }, cwd: '/', kitCheckout: '/kit', probe },
			openFs: (root) => {
				opened.push(root);
				return NodeProjectFs.open(root);
			},
			parseConfig: realParser,
		});
		assert.deepEqual(opened, [FIXTURE]);
		assert.equal(ctx.project.source, 'env');
		assert.equal(ctx.config.status, 'valid');
	});
});

describe('A01 effective test locations (REQ-008 c4)', () => {
	test('REQ-008 c4: a set test location wins over the detected one', async () => {
		const fs = project(
			['version: 1', 'frameworks:', '  playwright:', '    test_location: e2e-custom', 'environment_allowlist: []'].join(
				'\n',
			),
		);
		const ctx = await load(fs);
		assert.equal(ctx.testLocations.playwright.location, 'e2e-custom');
		assert.equal(ctx.testLocations.playwright.origin, 'config');
		assert.equal(ctx.writeAllowlist.playwrightTestLocation, 'e2e-custom');
		// Bruno is not set in the config: detection fills it.
		assert.equal(ctx.testLocations.bruno.location, 'api-tests');
		assert.equal(ctx.testLocations.bruno.origin, 'detected');
	});

	test('REQ-008 c4: without a set value the detected location is used', async () => {
		const ctx = await load(project('version: 1\n'));
		assert.equal(ctx.testLocations.playwright.location, 'tests/e2e');
		assert.equal(ctx.testLocations.playwright.origin, 'detected');
		assert.equal(ctx.testLocations.bruno.location, 'api-tests');
	});

	test('REQ-008 c4: detection is skipped when every location is set', async () => {
		const fs = project(
			[
				'version: 1',
				'frameworks:',
				'  playwright: { test_location: e2e }',
				'  bruno: { collection: api, test_location: api }',
			].join('\n'),
		);
		await load(fs);
		assert.equal(fs.walks, 0);
	});

	test('REQ-008 c4: a framework neither set nor detected has no location', async () => {
		const fs = new MemoryFs('/work/empty', { [PROJECT_CONFIG_PATH]: 'version: 1\n' });
		const ctx = await load(fs);
		assert.deepEqual(ctx.testLocations.playwright, { origin: 'none' });
		assert.deepEqual(ctx.testLocations.bruno, { origin: 'none' });
		assert.equal(ctx.writeAllowlist.playwrightTestLocation, undefined);
	});
});

describe('A01 environment allowlist state (REQ-003 c14)', () => {
	test('REQ-003 c14: a config without environment_allowlist reports the allowlist absent', async () => {
		const ctx = await load(project('version: 1\n'));
		assert.equal(ctx.allowlist.state, 'absent');
		assert.deepEqual(ctx.allowlist.entries, []);
	});

	test('REQ-003 c14: a missing config file reports the config and the allowlist absent', async () => {
		const ctx = await load(project(undefined));
		assert.equal(ctx.config.status, 'absent');
		assert.equal(ctx.allowlist.state, 'absent');
		assert.equal(ctx.testLocations.playwright.origin, 'detected');
	});

	test('REQ-003 c14: an empty list and an empty key both report the allowlist empty', async () => {
		for (const text of ['version: 1\nenvironment_allowlist: []\n', 'version: 1\nenvironment_allowlist:\n']) {
			const ctx = await load(project(text));
			assert.equal(ctx.config.status, 'valid', text);
			assert.equal(ctx.allowlist.state, 'empty', text);
		}
	});
});

describe('A01 config validation (design §4.3, §3.3 CONFIG_INVALID)', () => {
	test('REQ-008 c4: a test location outside the root is CONFIG_INVALID naming the key', () => {
		assert.throws(
			() => parseProjectConfig({ version: 1, frameworks: { playwright: { test_location: '../elsewhere' } } }),
			(e) => assertConfigInvalid(e, 'frameworks.playwright.test_location'),
		);
		assert.throws(
			() => parseProjectConfig({ version: 1, frameworks: { bruno: { collection: '/abs/api' } } }),
			(e) => assertConfigInvalid(e, 'frameworks.bruno.collection'),
		);
		assert.throws(
			() => parseProjectConfig({ version: 1, results_locations: { bruno: ['ok.json', 'a/../../x.json'] } }),
			(e) => assertConfigInvalid(e, 'results_locations.bruno.1'),
		);
	});

	test('REQ-008 c4: read paths go on with detection when a path key is invalid, and the key is named', async () => {
		const fs = project(
			[
				'version: 1',
				'frameworks:',
				'  playwright:',
				'    test_location: ../../etc',
				'environment_allowlist:',
				'  - { origin: "https://a.example", source: hand, reviewed: true }',
			].join('\n'),
		);
		const ctx = await load(fs);
		assert.equal(ctx.config.status, 'invalid');
		assert.ok(ctx.config.status === 'invalid');
		assert.deepEqual(ctx.config.keys, ['frameworks.playwright.test_location']);
		assertConfigInvalid(ctx.config.fault, 'frameworks.playwright.test_location');
		assert.equal(ctx.testLocations.playwright.location, 'tests/e2e');
		assert.equal(ctx.testLocations.playwright.origin, 'detected');
		// The other, valid sections are still read.
		assert.equal(ctx.allowlist.state, 'present');
	});

	test('REQ-003 c14: an invalid allowlist entry makes the allowlist unreadable, reported as absent', async () => {
		const ctx = await load(
			project(
				'version: 1\nenvironment_allowlist:\n  - { origin: "https://a.example/path", source: x, reviewed: true }\n',
			),
		);
		assert.equal(ctx.config.status, 'invalid');
		assert.ok(ctx.config.status === 'invalid');
		assert.deepEqual(ctx.config.keys, ['environment_allowlist.0.origin']);
		assert.equal(ctx.allowlist.state, 'absent');
	});

	test('allowlist entries need origin, source and reviewed; origins are scheme://host[:port] in lower case', () => {
		const bad = [
			{ origin: 'https://A.example', source: 's', reviewed: true },
			{ origin: 'ftp://a.example', source: 's', reviewed: true },
			{ origin: 'https://*.example', source: 's', reviewed: true },
			{ origin: 'https://a.example', reviewed: true },
			{ origin: 'https://a.example', source: 's' },
		];
		for (const entry of bad) {
			const { invalid } = validateProjectConfig({ version: 1, environment_allowlist: [entry] });
			assert.ok(invalid.length > 0, JSON.stringify(entry));
		}
		const ok = validateProjectConfig({
			version: 1,
			environment_allowlist: [{ origin: 'http://localhost:3000', source: 's', reviewed: false }],
		});
		assert.deepEqual(ok.invalid, []);
	});

	test('a wrong version is CONFIG_INVALID naming version, and nothing in the config is used', async () => {
		const ctx = await load(project('version: 2\nframeworks:\n  playwright:\n    test_location: custom\n'));
		assert.ok(ctx.config.status === 'invalid');
		assert.deepEqual(ctx.config.keys, ['version']);
		assert.equal(ctx.testLocations.playwright.origin, 'detected');
	});

	test('an unparseable config lets read paths go on with detection and names the file', async () => {
		const ctx = await load(project('version: 1\nframeworks: [unclosed\n'));
		assert.ok(ctx.config.status === 'invalid');
		assert.equal(ctx.config.fault.code, 'CONFIG_INVALID');
		assert.ok(ctx.config.keys.length > 0);
		assert.equal(ctx.testLocations.playwright.location, 'tests/e2e');
		assert.equal(ctx.allowlist.state, 'absent');
		assert.equal(ctx.resultsLocations.configured, false);
	});

	test('REQ-005 c10: configured results locations are exposed per framework', async () => {
		const ctx = await load(
			project(
				[
					'version: 1',
					'results_locations:',
					'  playwright_allure: [allure-results]',
					'  bruno: [reports/bruno.json]',
				].join('\n'),
			),
		);
		assert.equal(ctx.resultsLocations.configured, true);
		assert.deepEqual(ctx.resultsLocations.playwrightAllure, ['allure-results']);
		assert.deepEqual(ctx.resultsLocations.bruno, ['reports/bruno.json']);
		assert.equal(ctx.resultsLocations.note, undefined);
	});
});
