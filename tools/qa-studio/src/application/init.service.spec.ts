import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cp, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { AtomicFileWriter } from '../adapters/atomic-file-writer.ts';
import { BrunoScanner } from '../adapters/bruno-scanner.ts';
import { NodeProjectFs } from '../adapters/node-project-fs.ts';
import { PlaywrightScanner } from '../adapters/playwright-scanner.ts';
import {
	mergeAbsent,
	parseYaml,
	parseYamlDocument,
	stringifyYaml,
	stringifyYamlDocument,
} from '../adapters/yaml-codec.ts';
import { QaFault } from '../domain/errors.ts';
import type { CreateExclusiveResult, FileToWrite, FileWriter, RelPath, WriteAllResult } from '../ports/index.ts';
import {
	assertInitWritePath,
	buildInitConfig,
	formatInitWrite,
	INIT_CASES_DIR,
	INIT_CONFIG_PATH,
	INIT_STORE_DIR,
	type InitConfigCodec,
	InitService,
} from './init.service.ts';
import { InitDetectionService } from './init-detection.service.ts';
import { validateProjectConfig } from './project-config.schema.ts';

const FIXTURE = fileURLToPath(new URL('../../test/fixtures/project', import.meta.url));

/** The AD07 codec behind the application's codec port; wired here only (the application never imports adapters). */
const yamlCodec: InitConfigCodec = {
	stringify: (value) => stringifyYaml(value),
	mergeAbsent: (text, detected, source) => {
		const doc = parseYamlDocument(text, { source });
		const outcome = mergeAbsent(doc, detected, { source });
		return { ...outcome, text: stringifyYamlDocument(doc) };
	},
};

const temps: string[] = [];
after(async () => {
	for (const dir of temps) await rm(dir, { recursive: true, force: true });
});

async function tempDir(): Promise<string> {
	const dir = await mkdtemp(join(tmpdir(), 'qa-init-'));
	temps.push(dir);
	return dir;
}

/** A temp copy of the fixture project, optionally without its `qa/` folder. */
async function fixtureCopy(options: { withStore: boolean }): Promise<string> {
	const dir = await tempDir();
	await cp(FIXTURE, dir, { recursive: true });
	if (!options.withStore) await rm(join(dir, 'qa'), { recursive: true, force: true });
	return dir;
}

/** sha256 of every file under `root`, keyed by POSIX relative path. */
async function hashTree(root: string): Promise<Map<string, string>> {
	const out = new Map<string, string>();
	const visit = async (dir: string): Promise<void> => {
		for (const entry of await readdir(dir, { withFileTypes: true })) {
			const full = join(dir, entry.name);
			if (entry.isDirectory()) await visit(full);
			else if (entry.isFile()) {
				const key = relative(root, full).split(sep).join('/');
				out.set(
					key,
					createHash('sha256')
						.update(await readFile(full))
						.digest('hex'),
				);
			}
		}
	};
	await visit(root);
	return out;
}

function service(root: string, fs: NodeProjectFs, writer?: FileWriter): InitService {
	return new InitService({
		fs,
		detection: new InitDetectionService({ fs, scanners: [new PlaywrightScanner(fs), new BrunoScanner(fs)] }),
		// No allowlist: the init route; the service itself confines every target to qa/.
		writer: writer ?? new AtomicFileWriter({ projectRoot: root }),
		codec: yamlCodec,
	});
}

async function runInit(root: string, writer?: FileWriter) {
	const fs = await NodeProjectFs.open(root);
	return service(root, fs, writer).init();
}

async function readConfig(root: string): Promise<string> {
	return readFile(join(root, INIT_CONFIG_PATH), 'utf8');
}

/** Records every path handed to the port, then delegates. */
class RecordingWriter implements FileWriter {
	readonly paths: string[] = [];
	readonly #inner: FileWriter;
	constructor(inner: FileWriter) {
		this.#inner = inner;
	}
	createExclusive(file: FileToWrite): Promise<CreateExclusiveResult> {
		this.paths.push(file.path);
		return this.#inner.createExclusive(file);
	}
	writeAll(files: readonly FileToWrite[]): Promise<WriteAllResult> {
		for (const file of files) this.paths.push(file.path);
		return this.#inner.writeAll(files);
	}
	ensureDir(dir: RelPath): Promise<void> {
		this.paths.push(dir);
		return this.#inner.ensureDir(dir);
	}
}

describe('InitService: qa/ absent (REQ-008 c2)', () => {
	test('REQ-008 c2: creates qa/, qa/cases/ and qa/qa-studio.yaml recording the detected frameworks and locations', async () => {
		const root = await fixtureCopy({ withStore: false });
		const result = await runInit(root);

		assert.equal(result.storeFolder, 'created');
		assert.equal(result.configAction, 'created');
		assert.equal((await stat(join(root, INIT_STORE_DIR))).isDirectory(), true);
		assert.equal((await stat(join(root, INIT_CASES_DIR))).isDirectory(), true);

		const raw = parseYaml(await readConfig(root));
		const { config, invalid } = validateProjectConfig(raw);
		assert.deepEqual(invalid, []);
		assert.equal(config?.version, 1);
		assert.deepEqual(config?.frameworks, {
			playwright: { config: 'playwright.config.ts', test_location: 'tests/e2e' },
			bruno: { collection: 'api-tests', test_location: 'api-tests' },
		});
		assert.deepEqual(config?.results_locations, {
			playwright_allure: ['allure-results'],
			bruno: ['reports/bruno-junit.xml', 'reports/bruno.json'],
		});
		assert.deepEqual(config?.github_actions, { artifacts: ['allure-results', 'bruno-report'] });
		assert.equal(config?.conventions?.playwright_test_suffix, '.spec.ts');
		assert.deepEqual(config?.conventions?.bruno_environments, ['local', 'staging']);
	});

	test('REQ-008 c2, c8: every recorded host is an allowlist entry {origin, source, reviewed: false}', async () => {
		const root = await fixtureCopy({ withStore: false });
		await runInit(root);
		const { config } = validateProjectConfig(parseYaml(await readConfig(root)));
		assert.deepEqual(config?.environment_allowlist, [
			{ origin: 'https://staging.shop.example', source: 'playwright.config.ts use.baseURL', reviewed: false },
			{ origin: 'http://localhost:3000', source: 'bruno environment "local"', reviewed: false },
			{ origin: 'https://api.staging.shop.example', source: 'bruno environment "staging"', reviewed: false },
		]);
	});

	test('REQ-008 c2, c7: creates qa/ and a valid version-1 config even when no framework is detected', async () => {
		const root = await tempDir();
		await writeFile(join(root, 'README.md'), '# empty project\n');
		const result = await runInit(root);

		assert.equal(result.report.noFrameworkDetected, true);
		assert.equal(result.storeFolder, 'created');
		assert.equal((await stat(join(root, INIT_CASES_DIR))).isDirectory(), true);
		const { config, invalid } = validateProjectConfig(parseYaml(await readConfig(root)));
		assert.deepEqual(invalid, []);
		assert.equal(config?.version, 1);
		assert.equal(config?.frameworks, undefined);
		assert.equal(config?.environment_allowlist, undefined);
	});

	test('REQ-008 c3: every test file is byte-identical after init creates qa/ (hash)', async () => {
		const root = await fixtureCopy({ withStore: false });
		const before = await hashTree(root);
		await runInit(root);
		const afterInit = await hashTree(root);
		for (const [path, hash] of before) assert.equal(afterInit.get(path), hash, `${path} changed`);
		const added = [...afterInit.keys()].filter((path) => !before.has(path));
		assert.deepEqual(added, [INIT_CONFIG_PATH]);
	});
});

describe('InitService: qa/ present (REQ-008 c3, c6)', () => {
	test('REQ-008 c3, c6: every test file and every existing qa/ case file is byte-identical after init (hash)', async () => {
		const root = await fixtureCopy({ withStore: true });
		const before = await hashTree(root);
		const result = await runInit(root);
		const afterInit = await hashTree(root);

		assert.equal(result.storeFolder, 'existing');
		for (const [path, hash] of before) {
			if (path === INIT_CONFIG_PATH) continue;
			assert.equal(afterInit.get(path), hash, `${path} changed`);
		}
		assert.deepEqual([...afterInit.keys()].sort(), [...before.keys()].sort());
	});

	test('REQ-008 c6: only absent keys are added; set values and comments are kept', async () => {
		const root = await fixtureCopy({ withStore: true });
		const beforeText = await readConfig(root);
		const result = await runInit(root);
		const afterText = await readConfig(root);

		assert.equal(result.configAction, 'merged');
		assert.deepEqual(result.added, ['results_locations']);
		// Comments kept.
		for (const line of beforeText.split('\n').filter((l) => l.trimStart().startsWith('#'))) {
			assert.ok(afterText.includes(line), `comment lost: ${line}`);
		}
		// Every set value kept as it was.
		const beforeValue = parseYaml(beforeText) as Record<string, unknown>;
		const afterValue = parseYaml(afterText) as Record<string, unknown>;
		for (const [key, value] of Object.entries(beforeValue)) assert.deepEqual(afterValue[key], value, key);
		assert.deepEqual(afterValue.results_locations, {
			playwright_allure: ['allure-results'],
			bruno: ['reports/bruno-junit.xml', 'reports/bruno.json'],
		});
		assert.deepEqual(validateProjectConfig(afterValue).invalid, []);
	});

	test('REQ-008 c6: set values that differ from detection are reported and kept', async () => {
		const root = await fixtureCopy({ withStore: true });
		const result = await runInit(root);
		const allowlist = result.differing.find((d) => d.key === 'environment_allowlist');
		assert.ok(allowlist, 'the allowlist differs from detection (extra host, reviewed flags)');
		assert.equal((allowlist.current as unknown[]).length, 2);
		assert.equal((allowlist.detected as unknown[]).length, 3);
		assert.ok(formatInitWrite(result).some((line) => line.includes('environment_allowlist')));
	});

	test('REQ-008 c6: nothing is written when no key is absent; the config stays byte-identical', async () => {
		const root = await fixtureCopy({ withStore: true });
		const configFile = join(root, INIT_CONFIG_PATH);
		const text = await readFile(configFile, 'utf8');
		await writeFile(
			configFile,
			`${text}results_locations:   # set by hand\n  playwright_allure: [custom-allure]\n  bruno: []\n`,
		);
		const before = await hashTree(root);
		const writer = new RecordingWriter(new AtomicFileWriter({ projectRoot: root }));
		const result = await runInit(root, writer);

		assert.equal(result.configAction, 'unchanged');
		assert.deepEqual(result.added, []);
		assert.deepEqual(writer.paths, []);
		assert.deepEqual(await hashTree(root), before);
		assert.ok(result.differing.some((d) => d.key === 'results_locations.playwright_allure'));
	});

	test('REQ-008 c6: qa/ without a config gets one by exclusive create; case files stay byte-identical', async () => {
		const root = await fixtureCopy({ withStore: true });
		await rm(join(root, INIT_CONFIG_PATH));
		const before = await hashTree(root);
		const result = await runInit(root);
		const afterInit = await hashTree(root);

		assert.equal(result.storeFolder, 'existing');
		assert.equal(result.configAction, 'created');
		for (const [path, hash] of before) assert.equal(afterInit.get(path), hash, `${path} changed`);
		assert.deepEqual(validateProjectConfig(parseYaml(await readConfig(root))).invalid, []);
	});

	test('REQ-008 c6: an unparseable config is a CONFIG_INVALID fault and nothing is written', async () => {
		const root = await fixtureCopy({ withStore: true });
		await writeFile(join(root, INIT_CONFIG_PATH), 'version: 1\nversion: 2\n');
		const before = await hashTree(root);
		await assert.rejects(
			runInit(root),
			(error: unknown) => error instanceof QaFault && error.code === 'CONFIG_INVALID',
		);
		assert.deepEqual(await hashTree(root), before);
	});
});

describe('InitService: writes only under qa/ (REQ-008 c3)', () => {
	test('REQ-008 c3: every path handed to the FileWriter port is under qa/', async () => {
		for (const withStore of [false, true]) {
			const root = await fixtureCopy({ withStore });
			if (withStore) await rm(join(root, INIT_CASES_DIR), { recursive: true });
			const writer = new RecordingWriter(new AtomicFileWriter({ projectRoot: root }));
			await runInit(root, writer);
			assert.ok(writer.paths.length > 0);
			for (const path of writer.paths) assert.ok(path === 'qa' || path.startsWith('qa/'), path);
		}
	});

	test('REQ-008 c3: a target outside qa/ is refused with a fault before the port is called', () => {
		for (const path of [
			'tests/e2e/login.spec.ts',
			'api-tests/login.bru',
			'qa/../tests/e2e/login.spec.ts',
			'../qa/qa-studio.yaml',
			'/qa/qa-studio.yaml',
			'qa/.hidden',
			'qa\\cases',
			'qa-other/x.yaml',
			'',
		]) {
			assert.throws(
				() => assertInitWritePath(path),
				(error: unknown) => error instanceof QaFault && error.named.some((n) => n.name === path),
				path,
			);
		}
		for (const path of ['qa', 'qa/cases', 'qa/qa-studio.yaml']) assert.equal(assertInitWritePath(path), path);
	});
});

describe('buildInitConfig', () => {
	test('REQ-008 c2: leaves out a detected value that would make the config invalid and names it', async () => {
		const root = await fixtureCopy({ withStore: false });
		const fs = await NodeProjectFs.open(root);
		const report = await new InitDetectionService({
			fs,
			scanners: [new PlaywrightScanner(fs), new BrunoScanner(fs)],
		}).detect();
		const tampered = {
			...report,
			frameworks: {
				...report.frameworks,
				playwright: {
					...report.frameworks.playwright,
					testLocation: { status: 'detected' as const, value: '../outside', source: 'test' },
				},
			},
		};
		const { config, skipped } = buildInitConfig(tampered);
		assert.equal(config.frameworks, undefined);
		assert.ok(skipped.some((issue) => issue.key.startsWith('frameworks')));
		assert.deepEqual(validateProjectConfig(config).invalid, []);
	});
});
