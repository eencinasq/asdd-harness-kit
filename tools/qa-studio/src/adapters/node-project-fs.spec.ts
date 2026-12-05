import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import * as fsp from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { QaFault } from '../domain/errors.ts';
import { NodeProjectFs, type ProjectFsOps, type ReaddirFn } from './node-project-fs.ts';

/** The kit state folder of a target project. Spec files are not scanned by the boundary test. */
const KIT_STATE_DIR = '.harness';

let base: string;
let root: string;
let outside: string;

function put(rel: string, content = 'x'): void {
	const abs = join(root, rel);
	mkdirSync(dirname(abs), { recursive: true });
	writeFileSync(abs, content);
}

async function expectFault(fn: () => Promise<unknown>, detail?: RegExp): Promise<QaFault> {
	try {
		await fn();
	} catch (error) {
		assert.ok(error instanceof QaFault, `expected QaFault, got ${String(error)}`);
		if (detail) assert.match(`${error.message} ${JSON.stringify(error.named)}`, detail);
		return error;
	}
	assert.fail('expected a QaFault');
}

before(() => {
	base = realpathSync(mkdtempSync(join(tmpdir(), 'qa-studio-project-fs-')));
	root = join(base, 'project');
	outside = join(base, 'outside');
	mkdirSync(root);
	mkdirSync(outside);
	writeFileSync(join(outside, 'secret.txt'), 'outside the root');
	put('package.json', '{"name":"p"}');
	put('tests/e2e/login.spec.ts', 'test("a", () => {});');
	put('tests/e2e/deep/cart.spec.ts', 'test("b", () => {});');
	put('tests/e2e/helpers.ts', 'export {};');
	put('api/collection/get-user.bru', 'meta { name: get user }');
	put('qa/cases/x/TC-001.yaml', 'id: TC-001');
	put(`${KIT_STATE_DIR}/specs/s/requirements.md`, '### REQ-001: never read');
	put(`${KIT_STATE_DIR}/specs/s/hidden.spec.ts`, 'never');
	put('.git/HEAD', 'ref: refs/heads/main');
	put('.git/hooks/pre-commit.spec.ts', 'never');
	put('node_modules/pkg/index.spec.ts', 'never');
	put('tests/node_modules/nested/inner.spec.ts', 'never');
	put('tests/.cache/inner.spec.ts', 'never');
	symlinkSync(outside, join(root, 'escape-dir'));
	symlinkSync(join(outside, 'secret.txt'), join(root, 'escape.txt'));
	symlinkSync(join(root, 'tests/e2e/login.spec.ts'), join(root, 'tests/linked.spec.ts'));
});

after(() => {
	rmSync(base, { recursive: true, force: true });
});

function excluded(path: string): boolean {
	return path !== '.' && path.split('/').some((segment) => segment === 'node_modules' || segment.startsWith('.'));
}

describe('AD01 node project fs: the walk', () => {
	test('REQ-007 c2: a walk of the root never returns or opens a path under the kit state folder, .git or node_modules', async () => {
		const opened: string[] = [];
		const realReaddir = (await import('node:fs/promises')).readdir;
		const readdir: ReaddirFn = (abs) => {
			opened.push(abs);
			return realReaddir(abs, { withFileTypes: true });
		};
		const fs = await NodeProjectFs.open(root, { readdir });
		const result = await fs.walk('.');
		assert.deepEqual(result.files, [
			'api/collection/get-user.bru',
			'package.json',
			'qa/cases/x/TC-001.yaml',
			'tests/e2e/deep/cart.spec.ts',
			'tests/e2e/helpers.ts',
			'tests/e2e/login.spec.ts',
			'tests/linked.spec.ts',
		]);
		assert.equal(result.truncated, false);
		assert.ok(opened.length > 0);
		for (const abs of opened) {
			const rel = abs === root ? '.' : abs.slice(root.length + 1);
			assert.ok(!excluded(rel), `walk opened an excluded directory: ${rel}`);
			assert.ok(!rel.startsWith('escape-dir'), `walk followed a symlink out of the root: ${rel}`);
		}
		for (const file of result.files) assert.ok(!excluded(file), `walk returned an excluded path: ${file}`);
	});

	test('REQ-007 c2: a walk that starts in an excluded folder returns nothing and opens nothing', async () => {
		const opened: string[] = [];
		const realReaddir = (await import('node:fs/promises')).readdir;
		const fs = await NodeProjectFs.open(root, {
			readdir: (abs) => {
				opened.push(abs);
				return realReaddir(abs, { withFileTypes: true });
			},
		});
		for (const dir of [KIT_STATE_DIR, `${KIT_STATE_DIR}/specs`, '.git', 'node_modules', 'tests/node_modules']) {
			assert.deepEqual(await fs.walk(dir), { files: [], truncated: false });
		}
		assert.deepEqual(opened, []);
	});

	test('REQ-007 c2: a walk never follows a symlinked directory out of the root', async () => {
		const fs = await NodeProjectFs.open(root);
		assert.deepEqual(await fs.walk('escape-dir'), { files: [], truncated: false });
		const all = await fs.walk('.');
		assert.ok(!all.files.some((f) => f.startsWith('escape')));
	});

	test('REQ-007 c2: suffix filter, depth limit and file cap', async () => {
		const fs = await NodeProjectFs.open(root);
		assert.deepEqual((await fs.walk('tests', { suffixes: ['.spec.ts'] })).files, [
			'tests/e2e/deep/cart.spec.ts',
			'tests/e2e/login.spec.ts',
			'tests/linked.spec.ts',
		]);
		assert.deepEqual((await fs.walk('tests/e2e', { maxDepth: 0 })).files, [
			'tests/e2e/helpers.ts',
			'tests/e2e/login.spec.ts',
		]);
		const capped = await fs.walk('.', { maxFiles: 2 });
		assert.equal(capped.files.length, 2);
		assert.equal(capped.truncated, true);
		assert.deepEqual(await fs.walk('does/not/exist'), { files: [], truncated: false });
	});
});

describe('AD01 node project fs: reads stay inside the root', () => {
	test('REQ-007 c2: the root is the real absolute path', async () => {
		const fs = await NodeProjectFs.open(`${root}/./tests/..`);
		assert.equal(fs.root, root);
	});

	test('REQ-007 c2: an invalid root is a PROJECT_ROOT_INVALID fault', async () => {
		const fault = await expectFault(() => NodeProjectFs.open(join(base, 'missing')));
		assert.equal(fault.code, 'PROJECT_ROOT_INVALID');
		const notDir = await expectFault(() => NodeProjectFs.open(join(root, 'package.json')));
		assert.equal(notDir.code, 'PROJECT_ROOT_INVALID');
	});

	test('REQ-007 c2: reads text and bytes, stats and lists inside the root', async () => {
		const fs = await NodeProjectFs.open(root);
		assert.equal(await fs.readText('package.json'), '{"name":"p"}');
		assert.deepEqual(Buffer.from(await fs.readBytes('qa/cases/x/TC-001.yaml')).toString(), 'id: TC-001');
		const st = await fs.stat('tests/e2e');
		assert.equal(st?.kind, 'directory');
		assert.equal((await fs.stat('package.json'))?.size, 12);
		assert.equal(await fs.stat('nope.txt'), null);
		assert.deepEqual(await fs.list('tests/e2e'), ['deep', 'helpers.ts', 'login.spec.ts']);
		assert.deepEqual(await fs.list('nope'), []);
		assert.equal(await fs.readText('tests/linked.spec.ts'), 'test("a", () => {});');
	});

	test('REQ-007 c2: a symlink that resolves outside the root is refused for read, stat and list', async () => {
		const fs = await NodeProjectFs.open(root);
		await expectFault(() => fs.readText('escape.txt'), /outside the project root/);
		await expectFault(() => fs.readBytes('escape-dir/secret.txt'), /outside the project root/);
		assert.equal(await fs.stat('escape.txt'), null);
		assert.equal(await fs.stat('escape-dir'), null);
		assert.deepEqual(await fs.list('escape-dir'), []);
	});

	test('REQ-007 c2: absolute paths and parent traversal are refused', async () => {
		const fs = await NodeProjectFs.open(root);
		for (const bad of [
			join(outside, 'secret.txt'),
			'../outside/secret.txt',
			'tests/../../outside/secret.txt',
			'a\0b',
		]) {
			await expectFault(() => fs.readText(bad), /not a valid project-relative path/);
		}
		await expectFault(() => fs.walk('../outside'));
		await expectFault(() => fs.stat('/etc'));
	});

	test('REQ-007 c2: a missing file and a file over the size cap are faults', async () => {
		const fs = await NodeProjectFs.open(root, { maxReadBytes: 5 });
		await expectFault(() => fs.readText('nope.txt'), /not found/);
		await expectFault(() => fs.readText('package.json'), /too large/);
		await expectFault(() => fs.readBytes('qa/cases/x/TC-001.yaml', 3), /too large/);
		assert.equal((await fs.readBytes('qa/cases/x/TC-001.yaml', 100)).byteLength, 10);
		await expectFault(() => fs.readText('tests'), /not a file/);
	});

	test('REQ-007 c2: the fixture tree still holds the excluded folders the walk skipped', () => {
		assert.ok(readdirSync(root).includes(KIT_STATE_DIR));
	});
});

/** Real fs primitives wrapped so every call (path and handle level) is counted by name. */
function countingOps(): { ops: ProjectFsOps; calls: Map<string, number>; total: () => number } {
	const calls = new Map<string, number>();
	const hit = (name: string): void => {
		calls.set(name, (calls.get(name) ?? 0) + 1);
	};
	const ops: ProjectFsOps = {
		realpath: (p) => {
			hit('realpath');
			return fsp.realpath(p);
		},
		stat: (p) => {
			hit('stat');
			return fsp.stat(p);
		},
		lstat: (p) => {
			hit('lstat');
			return fsp.lstat(p);
		},
		open: async (p, flags) => {
			hit('open');
			const handle = await fsp.open(p, flags);
			return {
				stat: () => {
					hit('fstat');
					return handle.stat();
				},
				read: (buffer, offset, length, position) => {
					hit('read');
					return handle.read(buffer, offset, length, position);
				},
				close: () => {
					hit('close');
					return handle.close();
				},
			};
		},
	};
	return { ops, calls, total: () => [...calls.values()].reduce((a, b) => a + b, 0) };
}

describe('AD01 node project fs: fs calls per read (design §9 synchronous budget)', () => {
	const FILES = 1000;
	const DIR = 'reports/run-1/allure-results';

	before(() => {
		for (let i = 0; i < FILES; i++) put(`${DIR}/${String(i).padStart(4, '0')}-result.json`, `{"i":${i}}`);
	});

	test('REQ-007 c2: reading 1,000 files of one folder costs one open, one fstat, one read and one close each, no per-file realpath or stat', async () => {
		const { ops, calls, total } = countingOps();
		const fs = await NodeProjectFs.open(root, { fsOps: ops });
		calls.clear();
		const names = (await fs.list(DIR)).filter((n) => n.endsWith('-result.json'));
		assert.equal(names.length, FILES);
		for (const name of names) {
			const text = new TextDecoder().decode(await fs.readBytes(`${DIR}/${name}`, 1024));
			assert.match(text, /^\{"i":\d+\}$/);
		}
		const perFile = total() / FILES;
		assert.equal(calls.get('open'), FILES);
		assert.equal(calls.get('stat') ?? 0, 0, 'no path stat per file');
		assert.equal(calls.get('lstat') ?? 0, 0, 'no lstat per file');
		assert.ok((calls.get('realpath') ?? 0) <= 4, `realpath once per directory, got ${calls.get('realpath')}`);
		assert.ok(perFile <= 4.01, `at most 4 fs calls per file (open, fstat, read, close), got ${perFile}`);
	});

	test('REQ-007 c2: with the folder already verified, a symlink in it that escapes the root is still refused', async () => {
		symlinkSync(join(outside, 'secret.txt'), join(root, DIR, 'zz-escape-result.json'));
		symlinkSync(join(root, 'package.json'), join(root, DIR, 'zz-inside-result.json'));
		const fs = await NodeProjectFs.open(root, { fsOps: countingOps().ops });
		assert.equal(new TextDecoder().decode(await fs.readBytes(`${DIR}/0000-result.json`)), '{"i":0}');
		await expectFault(() => fs.readBytes(`${DIR}/zz-escape-result.json`), /outside the project root/);
		assert.equal(await fs.stat(`${DIR}/zz-escape-result.json`), null);
		assert.equal(await fs.readText(`${DIR}/zz-inside-result.json`), '{"name":"p"}');
		await expectFault(() => fs.readText('escape-dir/secret.txt'), /outside the project root/);
		await expectFault(() => fs.readText(`${DIR}/nope-result.json`), /not found/);
		await expectFault(() => fs.readText('package.json/x'), /not found/);
		await expectFault(() => fs.readText(DIR), /not a file/);
		await expectFault(() => fs.readText('.'), /not a file/);
	});
});
