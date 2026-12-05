import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, realpath, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { QaRefusal } from '../domain/errors.ts';
import type { WriteAllowlist } from '../domain/write-allowlist.ts';
import { AtomicFileWriter } from './atomic-file-writer.ts';

let base: string;

before(async () => {
	base = await realpath(await mkdtemp(join(tmpdir(), 'qa-afw-')));
});

after(async () => {
	await rm(base, { recursive: true, force: true });
});

async function freshRoot(name: string): Promise<{ root: string; outside: string }> {
	const root = join(base, name, 'project');
	const outside = join(base, name, 'outside');
	await mkdir(root, { recursive: true });
	await mkdir(outside, { recursive: true });
	return { root, outside };
}

function policy(root: string): WriteAllowlist {
	return { projectRoot: root, playwrightTestLocation: 'tests', brunoCollection: 'bruno' };
}

function isRefusal(code: string) {
	return (error: unknown) => error instanceof QaRefusal && error.code === code;
}

async function listTree(dir: string): Promise<string[]> {
	const entries = await readdir(dir, { recursive: true });
	return entries.map(String).sort();
}

describe('AD01 AtomicFileWriter.createExclusive', () => {
	test('REQ-002 c4: creates a new case file and its missing parent directories', async () => {
		const { root } = await freshRoot('create-new');
		const writer = new AtomicFileWriter({ projectRoot: root, allowlist: policy(root) });
		const result = await writer.createExclusive({ path: 'qa/cases/REQ-001/TC-001.yaml', content: 'id: TC-001\n' });
		assert.deepEqual(result, { status: 'created', path: 'qa/cases/REQ-001/TC-001.yaml' });
		assert.equal(await readFile(join(root, 'qa/cases/REQ-001/TC-001.yaml'), 'utf8'), 'id: TC-001\n');
	});

	test('REQ-002 c4: exclusive create reports exists on an existing file and leaves it untouched', async () => {
		const { root } = await freshRoot('create-exists');
		await mkdir(join(root, 'qa/cases/REQ-001'), { recursive: true });
		await writeFile(join(root, 'qa/cases/REQ-001/TC-001.yaml'), 'original\n');
		const writer = new AtomicFileWriter({ projectRoot: root, allowlist: policy(root) });
		const result = await writer.createExclusive({ path: 'qa/cases/REQ-001/TC-001.yaml', content: 'other\n' });
		assert.deepEqual(result, { status: 'exists', path: 'qa/cases/REQ-001/TC-001.yaml' });
		assert.equal(await readFile(join(root, 'qa/cases/REQ-001/TC-001.yaml'), 'utf8'), 'original\n');
	});

	test('REQ-003 c7: refuses a target outside the write allowlist', async () => {
		const { root } = await freshRoot('create-not-allowed');
		const writer = new AtomicFileWriter({ projectRoot: root, allowlist: policy(root) });
		await assert.rejects(writer.createExclusive({ path: 'src/app.ts', content: 'x' }), isRefusal('PATH_NOT_ALLOWED'));
		await assert.rejects(
			writer.createExclusive({ path: '../outside/TC-001.yaml', content: 'x' }),
			isRefusal('PATH_NOT_ALLOWED'),
		);
		assert.deepEqual(await listTree(root), []);
	});

	test('REQ-003 c7: refuses a target whose parent leaves the root through a symlink', async () => {
		const { root, outside } = await freshRoot('create-symlink');
		await mkdir(join(root, 'qa'), { recursive: true });
		await symlink(outside, join(root, 'qa/cases'));
		const writer = new AtomicFileWriter({ projectRoot: root, allowlist: policy(root) });
		await assert.rejects(
			writer.createExclusive({ path: 'qa/cases/REQ-001/TC-001.yaml', content: 'x' }),
			isRefusal('PATH_NOT_ALLOWED'),
		);
		assert.deepEqual(await listTree(outside), []);
	});

	test('REQ-003 c7: refuses a symlinked parent that stays in the root but leaves the allowlist', async () => {
		const { root } = await freshRoot('create-symlink-inside');
		await mkdir(join(root, 'src'), { recursive: true });
		await mkdir(join(root, 'tests'), { recursive: true });
		await symlink(join(root, 'src'), join(root, 'tests/linked'));
		const writer = new AtomicFileWriter({ projectRoot: root, allowlist: policy(root) });
		await assert.rejects(
			writer.createExclusive({ path: 'tests/linked/login.spec.ts', content: 'x' }),
			isRefusal('PATH_NOT_ALLOWED'),
		);
		assert.deepEqual(await listTree(join(root, 'src')), []);
	});

	test('REQ-003 c7: without an allowlist it still enforces containment and the dot-segment rule', async () => {
		const { root, outside } = await freshRoot('create-containment-only');
		await symlink(outside, join(root, 'qa'));
		const writer = new AtomicFileWriter({ projectRoot: root });
		await assert.rejects(
			writer.createExclusive({ path: 'qa/qa-studio.yaml', content: 'x' }),
			isRefusal('PATH_NOT_ALLOWED'),
		);
		await assert.rejects(writer.createExclusive({ path: '.git/config', content: 'x' }), isRefusal('PATH_NOT_ALLOWED'));
		await assert.rejects(
			writer.createExclusive({ path: 'a/.hidden/b.yaml', content: 'x' }),
			isRefusal('PATH_NOT_ALLOWED'),
		);
		await assert.rejects(writer.createExclusive({ path: '/etc/passwd', content: 'x' }), isRefusal('PATH_NOT_ALLOWED'));
		assert.deepEqual(await listTree(outside), []);
	});
});

describe('AD01 AtomicFileWriter.writeAll', () => {
	test('REQ-003 c5: writes every file, replacing existing ones and creating new ones', async () => {
		const { root } = await freshRoot('write-ok');
		await mkdir(join(root, 'tests'), { recursive: true });
		await writeFile(join(root, 'tests/a.spec.ts'), 'old a');
		const writer = new AtomicFileWriter({ projectRoot: root, allowlist: policy(root) });
		const result = await writer.writeAll([
			{ path: 'tests/a.spec.ts', content: 'new a' },
			{ path: 'bruno/login/login.bru', content: 'new bru' },
		]);
		assert.deepEqual(result, { written: ['tests/a.spec.ts', 'bruno/login/login.bru'] });
		assert.equal(await readFile(join(root, 'tests/a.spec.ts'), 'utf8'), 'new a');
		assert.equal(await readFile(join(root, 'bruno/login/login.bru'), 'utf8'), 'new bru');
		assert.deepEqual(await listTree(root), [
			'bruno',
			'bruno/login',
			'bruno/login/login.bru',
			'tests',
			'tests/a.spec.ts',
		]);
	});

	test('REQ-003 c5: all or none under an injected rename failure (replaced files restored, new files removed)', async () => {
		const { root } = await freshRoot('write-rollback');
		await mkdir(join(root, 'tests'), { recursive: true });
		await writeFile(join(root, 'tests/a.spec.ts'), 'old a');
		await writeFile(join(root, 'tests/c.spec.ts'), 'old c');
		const failing = join(root, 'tests/c.spec.ts');
		const writer = new AtomicFileWriter({
			projectRoot: root,
			allowlist: policy(root),
			fs: {
				rename: async (from: string, to: string) => {
					if (to === failing) throw Object.assign(new Error('injected rename failure'), { code: 'EIO' });
					await rename(from, to);
				},
			},
		});
		await assert.rejects(
			writer.writeAll([
				{ path: 'tests/a.spec.ts', content: 'new a' },
				{ path: 'bruno/new/req.bru', content: 'new bru' },
				{ path: 'tests/c.spec.ts', content: 'new c' },
			]),
			(error: unknown) => error instanceof Error && /tests\/c\.spec\.ts/.test(error.message),
		);
		assert.equal(await readFile(join(root, 'tests/a.spec.ts'), 'utf8'), 'old a');
		assert.equal(await readFile(join(root, 'tests/c.spec.ts'), 'utf8'), 'old c');
		assert.deepEqual(await listTree(root), ['tests', 'tests/a.spec.ts', 'tests/c.spec.ts']);
	});

	test('REQ-003 c7: refuses the whole set before writing anything when one target is not allowed', async () => {
		const { root, outside } = await freshRoot('write-refuse');
		await mkdir(join(root, 'tests'), { recursive: true });
		await symlink(outside, join(root, 'bruno'));
		const writer = new AtomicFileWriter({ projectRoot: root, allowlist: policy(root) });
		await assert.rejects(
			writer.writeAll([
				{ path: 'tests/a.spec.ts', content: 'new a' },
				{ path: 'bruno/req.bru', content: 'escape' },
			]),
			isRefusal('PATH_NOT_ALLOWED'),
		);
		assert.deepEqual(await listTree(join(root, 'tests')), []);
		assert.deepEqual(await listTree(outside), []);
	});

	test('REQ-003 c5: refuses a set that names the same target twice', async () => {
		const { root } = await freshRoot('write-duplicate');
		const writer = new AtomicFileWriter({ projectRoot: root, allowlist: policy(root) });
		await assert.rejects(
			writer.writeAll([
				{ path: 'tests/a.spec.ts', content: '1' },
				{ path: 'tests/./a.spec.ts', content: '2' },
			]),
			isRefusal('PATH_NOT_ALLOWED'),
		);
		assert.deepEqual(await listTree(root), []);
	});
});

describe('AD01 AtomicFileWriter.ensureDir', () => {
	test('REQ-008 c2: creates qa/ and qa/cases/ and is a no-op when they exist', async () => {
		const { root } = await freshRoot('ensure-dir');
		const writer = new AtomicFileWriter({ projectRoot: root });
		await writer.ensureDir('qa/cases');
		await writer.ensureDir('qa/cases');
		await writer.ensureDir('qa');
		assert.deepEqual(await listTree(root), ['qa', 'qa/cases']);
	});

	test('REQ-003 c7: refuses a directory whose parent leaves the root through a symlink', async () => {
		const { root, outside } = await freshRoot('ensure-dir-symlink');
		await symlink(outside, join(root, 'qa'));
		const writer = new AtomicFileWriter({ projectRoot: root });
		await assert.rejects(writer.ensureDir('qa/cases'), isRefusal('PATH_NOT_ALLOWED'));
		await assert.rejects(writer.ensureDir('../escape'), isRefusal('PATH_NOT_ALLOWED'));
		assert.deepEqual(await listTree(outside), []);
	});
});
