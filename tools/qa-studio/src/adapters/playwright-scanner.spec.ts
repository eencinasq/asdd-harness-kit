import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { extractTestDir } from '../domain/conventions.ts';
import { QaFault } from '../domain/errors.ts';
import type { FsStat, ProjectFs, RelPath, WalkOptions, WalkResult } from '../ports/index.ts';
import { NodeProjectFs } from './node-project-fs.ts';
import { PlaywrightScanner } from './playwright-scanner.ts';

const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'test', 'fixtures', 'project');

let fixtureFs: NodeProjectFs;
let base: string;

function tempProject(files: Record<string, string>): string {
	const root = mkdtempSync(join(base, 'p-'));
	for (const [rel, text] of Object.entries(files)) {
		const abs = join(root, rel);
		mkdirSync(dirname(abs), { recursive: true });
		writeFileSync(abs, text);
	}
	return root;
}

before(async () => {
	fixtureFs = await NodeProjectFs.open(FIXTURE);
	base = realpathSync(mkdtempSync(join(tmpdir(), 'qa-pw-scan-')));
});

after(() => {
	rmSync(base, { recursive: true, force: true });
});

describe('PlaywrightScanner.scanTests', () => {
	test('REQ-005 c3: on the fixture, login.spec.ts gives TC-001 and TC-002 linked plus one orphan', async () => {
		const scanner = new PlaywrightScanner(fixtureFs);
		assert.equal(scanner.framework, 'playwright');
		const outcome = await scanner.scanTests(['tests/e2e']);
		assert.equal(outcome.truncated, false);
		assert.deepEqual(outcome.unreadable, []);
		assert.equal(outcome.tests.length, 3);
		for (const t of outcome.tests) {
			assert.equal(t.framework, 'playwright');
			assert.equal(t.path, 'tests/e2e/login.spec.ts');
		}
		const linked = outcome.tests.filter((t) => t.caseLinks.length > 0);
		assert.deepEqual(
			linked.map((t) => [t.title, t.caseLinks]),
			[
				['signs in with valid credentials', ['TC-001']],
				['rejects a wrong password', ['TC-002']],
			],
		);
		assert.deepEqual(linked[0]?.tags, ['@TC-001']);
		assert.equal(linked[0]?.line, 8);
		const orphans = outcome.tests.filter((t) => t.caseLinks.length === 0);
		assert.deepEqual(
			orphans.map((t) => t.title),
			['shows the forgot-password link'],
		);
	});

	test('REQ-005 c1: scans only test files by suffix; a file location and a missing location are accepted', async () => {
		const scanner = new PlaywrightScanner(fixtureFs);
		const whole = await scanner.scanTests(['tests']);
		assert.deepEqual([...new Set(whole.tests.map((t) => t.path))], ['tests/e2e/login.spec.ts']);

		const file = await scanner.scanTests(['tests/e2e/login.spec.ts', 'tests/pages/login.page.ts', 'missing']);
		assert.equal(file.tests.length, 3);
		assert.deepEqual(file.unreadable, []);

		const none = await scanner.scanTests([]);
		assert.deepEqual(none, { tests: [], unreadable: [], truncated: false });
	});

	test('REQ-005 c1: overlapping locations scan each file once, in path order', async () => {
		const root = tempProject({
			'e2e/b.test.js': "test('b one', { tag: ['@TC-010', '@smoke'] }, async () => {});\n",
			'e2e/a.spec.ts': "test('a one @TC-011', async () => {});\n",
		});
		const scanner = new PlaywrightScanner(await NodeProjectFs.open(root));
		const outcome = await scanner.scanTests(['e2e', 'e2e/a.spec.ts', '.']);
		assert.deepEqual(
			outcome.tests.map((t) => [t.path, t.caseLinks]),
			[
				['e2e/a.spec.ts', ['TC-011']],
				['e2e/b.test.js', ['TC-010']],
			],
		);
		assert.deepEqual(outcome.tests[1]?.tags, ['@TC-010', '@smoke']);
	});

	test('REQ-005 c1: an unreadable test file is listed in unreadable and the rest is scanned', async () => {
		const files: Record<string, string> = {
			'tests/ok.spec.ts': "test('ok', { tag: '@TC-001' }, async () => {});\n",
			'tests/broken.spec.ts': '',
		};
		const fakeFs: ProjectFs = {
			root: '/fake',
			async readText(path: RelPath): Promise<string> {
				if (path === 'tests/broken.spec.ts') {
					throw new QaFault('INTERNAL', `cannot read "${path}": too large (over 10 bytes)`);
				}
				const text = files[path];
				if (text === undefined) throw new QaFault('INTERNAL', 'not found');
				return text;
			},
			async readBytes(): Promise<Uint8Array> {
				throw new Error('unused');
			},
			async stat(path: RelPath): Promise<FsStat | null> {
				if (path === 'tests') return { kind: 'directory', size: 0, mtimeMs: 0 };
				return files[path] === undefined ? null : { kind: 'file', size: 1, mtimeMs: 0 };
			},
			async list(): Promise<readonly string[]> {
				return [];
			},
			async walk(_dir: RelPath, _options?: WalkOptions): Promise<WalkResult> {
				return { files: Object.keys(files).sort(), truncated: false };
			},
		};
		const outcome = await new PlaywrightScanner(fakeFs).scanTests(['tests']);
		assert.deepEqual(outcome.unreadable, [{ path: 'tests/broken.spec.ts', reason: 'too large' }]);
		assert.deepEqual(
			outcome.tests.map((t) => t.caseLinks),
			[['TC-001']],
		);
	});

	test('REQ-005 c1: the file cap stops the scan and reports truncated', async () => {
		const root = tempProject({
			'tests/a.spec.ts': "test('a', async () => {});\n",
			'tests/b.spec.ts': "test('b', async () => {});\n",
			'tests/c.spec.ts': "test('c', async () => {});\n",
		});
		const scanner = new PlaywrightScanner(await NodeProjectFs.open(root), { maxFiles: 2 });
		const outcome = await scanner.scanTests(['tests']);
		assert.equal(outcome.truncated, true);
		assert.deepEqual(
			outcome.tests.map((t) => t.path),
			['tests/a.spec.ts', 'tests/b.spec.ts'],
		);
	});
});

describe('PlaywrightScanner.readConfigs', () => {
	test('REQ-008 c1, c5: reads playwright.config.ts and package.json as text; D12 extracts testDir', async () => {
		const configs = await new PlaywrightScanner(fixtureFs).readConfigs();
		assert.deepEqual(
			configs.map((c) => [c.framework, c.kind, c.path]),
			[
				['playwright', 'playwright_config', 'playwright.config.ts'],
				['playwright', 'package_json', 'package.json'],
			],
		);
		const config = configs[0];
		assert.ok(config);
		assert.match(config.text, /defineConfig\(/);
		assert.deepEqual(extractTestDir(config.text), {
			status: 'detected',
			value: './tests/e2e',
			source: 'testDir',
		});
	});

	test('REQ-008 c5: the config is never evaluated (a config that would throw on import is still read as text)', async () => {
		const marker = join(base, 'evaluated.marker');
		const root = tempProject({
			'e2e/playwright.config.mjs': [
				"import { writeFileSync } from 'node:fs';",
				`writeFileSync(${JSON.stringify(marker)}, 'x');`,
				"throw new Error('must not be evaluated');",
				'export default { testDir: process.env.DIR };',
			].join('\n'),
			'e2e/specs/x.spec.ts': "test('x', async () => {});\n",
		});
		const scanner = new PlaywrightScanner(await NodeProjectFs.open(root));
		const configs = await scanner.readConfigs();
		assert.deepEqual(
			configs.map((c) => [c.kind, c.path]),
			[['playwright_config', 'e2e/playwright.config.mjs']],
		);
		assert.equal(extractTestDir(configs[0]?.text ?? '').status, 'non-literal');
		assert.throws(() => realpathSync(marker));
	});

	test('REQ-008 c1: a project without a Playwright config gives no config files', async () => {
		const root = tempProject({ 'package.json': '{"name":"x","dependencies":{"@usebruno/cli":"1"}}', 'a/b.bru': '' });
		assert.deepEqual(await new PlaywrightScanner(await NodeProjectFs.open(root)).readConfigs(), []);
	});
});

describe('PlaywrightScanner.detectTestLocation', () => {
	test('REQ-008 c1, c5: the effective test location and suffix come from the config text and the file names', async () => {
		const detected = await new PlaywrightScanner(fixtureFs).detectTestLocation();
		assert.deepEqual(detected.testLocation, {
			status: 'detected',
			value: 'tests/e2e',
			source: 'playwright.config.ts testDir',
		});
		assert.deepEqual(detected.testSuffix, { status: 'detected', value: '.spec.ts', source: 'test file names' });
	});

	test('REQ-008 c1: without testDir the config folder is the location; without a config, none', async () => {
		const withConfig = tempProject({
			'web/playwright.config.ts': 'export default {};\n',
			'web/flows/a.test.ts': "test('a', async () => {});\n",
		});
		const found = await new PlaywrightScanner(await NodeProjectFs.open(withConfig)).detectTestLocation();
		assert.deepEqual(found.testLocation, {
			status: 'detected',
			value: 'web',
			source: 'web/playwright.config.ts default testDir',
		});
		assert.deepEqual(found.testSuffix, { status: 'detected', value: '.test.ts', source: 'test file names' });

		const empty = tempProject({ 'readme.md': '' });
		const none = await new PlaywrightScanner(await NodeProjectFs.open(empty)).detectTestLocation();
		assert.deepEqual(none, { testLocation: { status: 'none' }, testSuffix: { status: 'none' } });
	});
});
