import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { detectBrunoEnvironmentNames, extractBrunoEnvironmentHosts } from '../domain/conventions.ts';
import { QaFault } from '../domain/errors.ts';
import type { FsStat, ProjectFs, RelPath, WalkOptions, WalkResult } from '../ports/index.ts';
import { BrunoScanner } from './bruno-scanner.ts';
import { NodeProjectFs } from './node-project-fs.ts';

const FIXTURE = join(fileURLToPath(new URL('.', import.meta.url)), '../../test/fixtures/project');

async function fixtureScanner(): Promise<BrunoScanner> {
	return new BrunoScanner(await NodeProjectFs.open(FIXTURE));
}

/** A minimal in-memory ProjectFs for edge cases the fixture does not hold. */
class MemoryFs implements ProjectFs {
	readonly root = '/memory';
	constructor(
		private readonly files: Record<string, string | Error>,
		private readonly truncateAfter?: number,
	) {}
	async readText(path: RelPath): Promise<string> {
		const value = this.files[path];
		if (value === undefined) throw new QaFault('INTERNAL', `cannot read ${path}: not found`);
		if (value instanceof Error) throw value;
		return value;
	}
	async readBytes(path: RelPath): Promise<Uint8Array> {
		return new TextEncoder().encode(await this.readText(path));
	}
	async stat(path: RelPath): Promise<FsStat | null> {
		if (path in this.files) return { kind: 'file', size: 1, mtimeMs: 0 };
		const prefix = path === '' || path === '.' ? '' : `${path}/`;
		return Object.keys(this.files).some((f) => f.startsWith(prefix))
			? { kind: 'directory', size: 0, mtimeMs: 0 }
			: null;
	}
	async list(dir: RelPath): Promise<readonly string[]> {
		const prefix = dir === '' || dir === '.' ? '' : `${dir}/`;
		const names = Object.keys(this.files)
			.filter((f) => f.startsWith(prefix))
			.map((f) => f.slice(prefix.length).split('/')[0] ?? '');
		return [...new Set(names)].sort();
	}
	async walk(dir: RelPath, options: WalkOptions = {}): Promise<WalkResult> {
		const prefix = dir === '' || dir === '.' ? '' : `${dir}/`;
		let files = Object.keys(this.files)
			.filter((f) => f.startsWith(prefix))
			.filter((f) => !options.suffixes || options.suffixes.some((s) => f.endsWith(s)))
			.sort();
		let truncated = false;
		if (this.truncateAfter !== undefined && files.length > this.truncateAfter) {
			files = files.slice(0, this.truncateAfter);
			truncated = true;
		}
		return { files, truncated };
	}
}

describe('BrunoScanner.scanTests', () => {
	test('REQ-005 c3: links TC-003 from api-tests/login.bru and TC-901 from session.bru', async () => {
		const scanner = await fixtureScanner();
		assert.equal(scanner.framework, 'bruno');
		const outcome = await scanner.scanTests(['api-tests']);
		assert.deepEqual(outcome.unreadable, []);
		assert.equal(outcome.truncated, false);
		assert.deepEqual(
			outcome.tests.map((t) => [t.path, t.caseLinks]),
			[
				['api-tests/login.bru', ['TC-003']],
				['api-tests/session.bru', ['TC-901']],
			],
		);
	});

	test('REQ-005 c1: each test carries framework, path, meta name as title, line and tags', async () => {
		const outcome = await (await fixtureScanner()).scanTests(['api-tests']);
		assert.deepEqual(outcome.tests[0], {
			framework: 'bruno',
			path: 'api-tests/login.bru',
			title: 'login returns a session token',
			line: 1,
			caseLinks: ['TC-003'],
			tags: ['TC-003'],
		});
	});

	test('REQ-005 c3: environment files are config, never tests, even when the location is the environments folder', async () => {
		const scanner = await fixtureScanner();
		for (const location of ['api-tests', 'api-tests/environments', 'api-tests/environments/local.bru', '.']) {
			const outcome = await scanner.scanTests([location]);
			assert.ok(
				outcome.tests.every((t) => !t.path.includes('/environments/')),
				`environment listed as a test for ${location}`,
			);
		}
	});

	test('REQ-005 c3: a single .bru file location is scanned and duplicates across locations are listed once', async () => {
		const outcome = await (await fixtureScanner()).scanTests(['api-tests/login.bru', 'api-tests']);
		assert.deepEqual(
			outcome.tests.map((t) => t.path),
			['api-tests/login.bru', 'api-tests/session.bru'],
		);
	});

	test('REQ-005 c3: a missing location gives no tests and no error', async () => {
		const outcome = await (await fixtureScanner()).scanTests(['no-such-folder']);
		assert.deepEqual(outcome, { tests: [], unreadable: [], truncated: false });
	});

	test('REQ-005 c3: an unreadable file is named and the rest is scanned; folder.bru and collection.bru are skipped', async () => {
		const fs = new MemoryFs({
			'api/bruno.json': '{}',
			'api/collection.bru': 'meta {\n  name: collection\n}\n',
			'api/cart/folder.bru': 'meta {\n  name: cart\n  seq: 1\n}\n',
			'api/cart/add.bru': 'meta {\n  name: add to cart\n  tags: [\n    TC-010,\n    smoke\n  ]\n}\n',
			'api/cart/broken.bru': new QaFault('INTERNAL', 'cannot read: too large', [
				{ kind: 'path', name: 'api/cart/broken.bru', detail: 'too large (over 10 bytes)' },
			]),
			'api/cart/plain.bru': 'get {\n  url: {{baseUrl}}/x\n}\n',
		});
		const outcome = await new BrunoScanner(fs).scanTests(['api']);
		assert.deepEqual(
			outcome.tests.map((t) => [t.path, t.title, t.caseLinks, t.tags]),
			[
				['api/cart/add.bru', 'add to cart', ['TC-010'], ['TC-010', 'smoke']],
				['api/cart/plain.bru', 'plain', [], []],
			],
		);
		assert.equal(outcome.unreadable.length, 1);
		assert.equal(outcome.unreadable[0]?.path, 'api/cart/broken.bru');
		assert.match(outcome.unreadable[0]?.reason ?? '', /too large/);
	});

	test('REQ-005 c3: a truncated walk is reported', async () => {
		const fs = new MemoryFs({ 'a.bru': 'meta {\n  name: a\n}\n', 'b.bru': 'meta {\n  name: b\n}\n' }, 1);
		const outcome = await new BrunoScanner(fs).scanTests(['.']);
		assert.equal(outcome.truncated, true);
		assert.deepEqual(
			outcome.tests.map((t) => t.path),
			['a.bru'],
		);
	});
});

describe('BrunoScanner.readConfigs', () => {
	test('REQ-008 c1, c5: returns the collection file and each environment file with its kind', async () => {
		const configs = await (await fixtureScanner()).readConfigs();
		assert.deepEqual(
			configs.map((c) => [c.framework, c.kind, c.path]),
			[
				['bruno', 'bruno_collection', 'api-tests/bruno.json'],
				['bruno', 'bruno_environment', 'api-tests/environments/local.bru'],
				['bruno', 'bruno_environment', 'api-tests/environments/staging.bru'],
			],
		);
		const names = detectBrunoEnvironmentNames(
			configs.map((c) => c.path),
			'api-tests',
		);
		assert.deepEqual(names.status === 'detected' ? names.value : names, ['local', 'staging']);
	});

	test('REQ-008 c8: localhost:3000 is reported from environments/local.bru', async () => {
		const configs = await (await fixtureScanner()).readConfigs();
		const local = configs.find((c) => c.path === 'api-tests/environments/local.bru');
		assert.ok(local);
		assert.deepEqual(extractBrunoEnvironmentHosts(local.text), ['http://localhost:3000']);
	});

	test('REQ-008 c1: a project without bruno.json gives no config files', async () => {
		const dir = realpathSync(mkdtempSync(join(tmpdir(), 'qa-studio-bruno-empty-')));
		try {
			assert.deepEqual(await new BrunoScanner(await NodeProjectFs.open(dir)).readConfigs(), []);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	test('REQ-008 c1: a collection at the project root also returns collection.bru', async () => {
		const fs = new MemoryFs({
			'bruno.json': '{}',
			'collection.bru': 'auth {\n  mode: none\n}\n',
			'environments/dev.bru': 'vars {\n  host: https://dev.example\n}\n',
			'environments/notes.txt': 'x',
			'users.bru': 'meta {\n  name: users\n}\n',
		});
		const configs = await new BrunoScanner(fs).readConfigs();
		assert.deepEqual(
			configs.map((c) => [c.kind, c.path]),
			[
				['bruno_collection', 'bruno.json'],
				['bruno_collection', 'collection.bru'],
				['bruno_environment', 'environments/dev.bru'],
			],
		);
	});
});
