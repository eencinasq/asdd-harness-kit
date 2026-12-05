/**
 * C07 `init [--project <dir>]` (REQ-008 c1, c2, c3, c6, c7, c8; design §5.7, §6 CLI, ADR-009).
 *
 * Every run that writes works on a temp copy of the committed fixture (or an empty temp folder); the fixture itself is
 * never written.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
	cpSync,
	existsSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
	statSync,
	writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseYaml } from '../adapters/yaml-codec.ts';
import { type InitCommandDeps, runInit, yamlInitConfigCodec } from './init.ts';

const FIXTURE = realpathSync(fileURLToPath(new URL('../../test/fixtures/project', import.meta.url)));
const FIXTURE_CONFIG = join(FIXTURE, 'qa/qa-studio.yaml');

const temps: string[] = [];
after(() => {
	for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

function emptyTemp(): string {
	const dir = realpathSync(mkdtempSync(join(tmpdir(), 'qa-studio-init-')));
	temps.push(dir);
	return dir;
}

/** A temp copy of the fixture; `withStore: false` removes its `qa/` folder first. */
function fixtureCopy(withStore: boolean): string {
	const dir = emptyTemp();
	cpSync(FIXTURE, dir, { recursive: true });
	if (!withStore) rmSync(join(dir, 'qa'), { recursive: true, force: true });
	return dir;
}

function hashOf(path: string): string {
	return createHash('sha256').update(readFileSync(path)).digest('hex');
}

interface Run {
	readonly code: number;
	readonly out: string;
	readonly err: string;
}

async function run(argv: readonly string[], overrides: Partial<InitCommandDeps> = {}): Promise<Run> {
	let out = '';
	let err = '';
	const deps: InitCommandDeps = {
		stdout: (text) => {
			out += text;
		},
		stderr: (text) => {
			err += text;
		},
		env: {},
		cwd: emptyTemp(),
		...overrides,
	};
	const code = await runInit(argv, deps);
	return { code, out, err };
}

describe('qa-studio init', () => {
	const fixtureHash = hashOf(FIXTURE_CONFIG);

	test('REQ-008 c1: names each detected framework with its test location and the project line', async () => {
		const dir = fixtureCopy(false);
		const { code, out, err } = await run(['--project', dir]);
		assert.equal(code, 0, err);
		assert.match(out, new RegExp(`Project: ${dir} \\(source: flag\\)`));
		assert.match(out, /Playwright: playwright\.config\.ts, tests in tests\/e2e/);
		assert.match(out, /Bruno: collection api-tests/);
		assert.doesNotMatch(out, /no framework detected/);
	});

	test('REQ-008 c2: creates qa/, qa/cases/ and the config recording the detected frameworks', async () => {
		const dir = fixtureCopy(false);
		const { code, out, err } = await run([`--project=${dir}`]);
		assert.equal(code, 0, err);
		assert.ok(statSync(join(dir, 'qa')).isDirectory());
		assert.ok(statSync(join(dir, 'qa/cases')).isDirectory());
		const config = parseYaml(readFileSync(join(dir, 'qa/qa-studio.yaml'), 'utf8')) as Record<string, unknown>;
		assert.deepEqual(config.frameworks, {
			playwright: { config: 'playwright.config.ts', test_location: 'tests/e2e' },
			bruno: { collection: 'api-tests', test_location: 'api-tests' },
		});
		assert.match(out, /Created: qa\//);
		assert.match(out, /Created: qa\/qa-studio\.yaml/);
	});

	test('REQ-008 c2: the root falls back to the working directory', async () => {
		const dir = fixtureCopy(false);
		const { code, out, err } = await run([], { cwd: dir });
		assert.equal(code, 0, err);
		assert.match(out, /\(source: cwd\)/);
		assert.ok(existsSync(join(dir, 'qa/qa-studio.yaml')));
	});

	test('REQ-008 c7: an empty project reports "no framework detected" and still gets qa/', async () => {
		const dir = emptyTemp();
		const { code, out, err } = await run(['--project', dir]);
		assert.equal(code, 0, err);
		assert.match(out, /Frameworks: no framework detected/);
		assert.ok(statSync(join(dir, 'qa')).isDirectory());
		assert.ok(existsSync(join(dir, 'qa/qa-studio.yaml')));
	});

	test('REQ-008 c8: prints the detected hosts and records them with reviewed: false', async () => {
		const dir = fixtureCopy(false);
		const { code, out, err } = await run(['--project', dir]);
		assert.equal(code, 0, err);
		assert.match(out, /Hosts:\n {2}https:\/\/staging\.shop\.example/);
		assert.match(out, /recorded in qa\/qa-studio\.yaml environment_allowlist with reviewed: false/);
		const config = parseYaml(readFileSync(join(dir, 'qa/qa-studio.yaml'), 'utf8')) as {
			environment_allowlist: { origin: string; reviewed: boolean }[];
		};
		assert.ok(config.environment_allowlist.length > 0);
		for (const entry of config.environment_allowlist) assert.equal(entry.reviewed, false);
	});

	test('REQ-008 c5: prints the convention set', async () => {
		const dir = fixtureCopy(false);
		const { out } = await run(['--project', dir]);
		assert.match(out, /Conventions:\n/);
		assert.match(out, /playwright_test_id_attribute: /);
	});

	test('REQ-008 c6: an existing qa/ keeps set values, reports the differing ones and leaves case files alone', async () => {
		const dir = fixtureCopy(true);
		const caseFiles = readdirSync(join(dir, 'qa/cases'), { recursive: true, withFileTypes: true })
			.filter((e) => e.isFile())
			.map((e) => join(e.parentPath, e.name));
		const before = new Map(caseFiles.map((f) => [f, hashOf(f)]));
		const configBefore = readFileSync(join(dir, 'qa/qa-studio.yaml'), 'utf8');

		const { code, out, err } = await run(['--project', dir]);
		assert.equal(code, 0, err);
		assert.doesNotMatch(out, /Created: qa\/qa-studio\.yaml/);
		for (const [file, hash] of before) assert.equal(hashOf(file), hash, file);
		const configAfter = readFileSync(join(dir, 'qa/qa-studio.yaml'), 'utf8');
		// Comments and every set value survive; only absent keys may be appended.
		assert.ok(configAfter.startsWith(configBefore.split('\n').slice(0, 2).join('\n')));
		const plainBefore = parseYaml(configBefore) as Record<string, unknown>;
		const plainAfter = parseYaml(configAfter) as Record<string, unknown>;
		for (const key of Object.keys(plainBefore)) assert.deepEqual(plainAfter[key], plainBefore[key], key);
		assert.match(out, /Kept: environment_allowlist = /);
		assert.match(out, /not recorded: qa\/qa-studio\.yaml already sets environment_allowlist/);
	});

	test('REQ-008 c3: no test file of the project is modified', async () => {
		const dir = fixtureCopy(false);
		const files = ['playwright.config.ts', 'package.json'].map((f) => join(dir, f));
		const before = files.map(hashOf);
		const { code } = await run(['--project', dir]);
		assert.equal(code, 0);
		assert.deepEqual(files.map(hashOf), before);
	});

	test('design §3.5 (ADR-007): a --project that is not a directory fails closed with exit 2 (PROJECT_ROOT_INVALID)', async () => {
		const missing = join(emptyTemp(), 'nope');
		const { code, out, err } = await run(['--project', missing]);
		assert.equal(code, 2);
		assert.equal(out, '');
		assert.match(err, /PROJECT_ROOT_INVALID/);
		assert.ok(!existsSync(join(missing, 'qa')));
	});

	test('REQ-007 c6: an unexpanded root variable fails closed with exit 2, without falling back to cwd', async () => {
		const cwd = emptyTemp();
		const { code, err } = await run([], { cwd, env: { QA_STUDIO_PROJECT_ROOT: '$HOME/project' } });
		assert.equal(code, 2);
		assert.match(err, /PROJECT_ROOT_INVALID/);
		assert.ok(!existsSync(join(cwd, 'qa')));
	});

	test('design §6: an unknown argument is a usage error (exit 2)', async () => {
		const { code, err } = await run(['--force']);
		assert.equal(code, 2);
		assert.match(err, /usage: qa-studio init/);
	});

	test('REQ-008 c6: an unparseable existing config is a fault (exit 1) and is not rewritten', async () => {
		const dir = fixtureCopy(true);
		const path = join(dir, 'qa/qa-studio.yaml');
		writeFileSync(path, 'version: [1\n');
		const { code, out, err } = await run(['--project', dir]);
		assert.equal(code, 1);
		assert.match(err, /CONFIG_INVALID/);
		assert.match(out, /Frameworks:/);
		assert.equal(readFileSync(path, 'utf8'), 'version: [1\n');
	});

	test('REQ-008 c6: the codec merges only absent keys and lists the differing values', () => {
		const text = '# keep me\nversion: 1\nfoo: a\n';
		const merged = yamlInitConfigCodec.mergeAbsent(text, { version: 1, foo: 'b', bar: 2 }, 'qa/qa-studio.yaml');
		assert.equal(merged.changed, true);
		assert.deepEqual(merged.added, ['bar']);
		assert.deepEqual(merged.differing, [{ key: 'foo', current: 'a', detected: 'b' }]);
		assert.match(merged.text, /^# keep me\n/);
		assert.match(merged.text, /bar: 2/);
		assert.match(yamlInitConfigCodec.stringify({ version: 1 }), /version: 1/);
	});

	test('the committed fixture is never written', () => {
		assert.equal(hashOf(FIXTURE_CONFIG), fixtureHash);
	});
});
