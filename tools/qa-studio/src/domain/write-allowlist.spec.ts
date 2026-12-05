import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { QaFault, QaRefusal } from './errors.ts';
import {
	assertWriteAllowed,
	CASE_STORE_DIR,
	classifyWritePath,
	DEFAULT_PLAYWRIGHT_TEST_SUFFIXES,
	isWriteAllowed,
	normalizePosixPath,
	resolveWithinRoot,
	type WriteAllowlist,
} from './write-allowlist.ts';

const ROOT = '/work/shop';

const policy: WriteAllowlist = {
	projectRoot: ROOT,
	playwrightTestLocation: 'tests/e2e',
	playwrightTestSuffixes: ['.e2e.ts'],
	brunoCollection: 'api-tests',
};

function refusalOf(fn: () => unknown): QaRefusal {
	try {
		fn();
	} catch (error) {
		assert.ok(error instanceof QaRefusal, `expected QaRefusal, got ${String(error)}`);
		return error;
	}
	assert.fail('expected a QaRefusal');
}

describe('D07 normalizePosixPath (pure, no node:path)', () => {
	test('collapses ., .. and repeated slashes', () => {
		assert.equal(normalizePosixPath('/a//b/./c/../d/'), '/a/b/d');
		assert.equal(normalizePosixPath('a/./b/../../c'), 'c');
		assert.equal(normalizePosixPath('/../a'), '/a');
		assert.equal(normalizePosixPath('../a/b'), '../a/b');
		assert.equal(normalizePosixPath('.'), '.');
		assert.equal(normalizePosixPath('/'), '/');
		assert.equal(normalizePosixPath('a/..'), '.');
	});

	test('resolveWithinRoot returns the root-relative path or undefined when outside', () => {
		assert.equal(resolveWithinRoot(ROOT, 'qa/cases/x.yaml'), 'qa/cases/x.yaml');
		assert.equal(resolveWithinRoot(ROOT, '/work/shop/qa/cases/x.yaml'), 'qa/cases/x.yaml');
		assert.equal(resolveWithinRoot(ROOT, '.'), '.');
		assert.equal(resolveWithinRoot(ROOT, '../other/x.yaml'), undefined);
		assert.equal(resolveWithinRoot(ROOT, '/work/shopping/x.yaml'), undefined);
		assert.equal(resolveWithinRoot(`${ROOT}/`, 'a/b'), 'a/b');
	});
});

describe('D07 write allowlist: allowed classes (REQ-003 c7)', () => {
	test('REQ-003 c7: a case file qa/cases/**/*.yaml is allowed', () => {
		assert.equal(CASE_STORE_DIR, 'qa/cases');
		assert.deepEqual(assertWriteAllowed(policy, 'qa/cases/REQ-003/TC-001.yaml'), {
			kind: 'case-file',
			relativePath: 'qa/cases/REQ-003/TC-001.yaml',
		});
		assert.equal(isWriteAllowed(policy, 'qa/cases/TC-002.yaml'), true);
		assert.equal(isWriteAllowed(policy, `${ROOT}/qa/cases/a/b/TC-003.yaml`), true);
	});

	test('REQ-003 c7: a Playwright test file with a default suffix inside the test location is allowed', () => {
		for (const suffix of DEFAULT_PLAYWRIGHT_TEST_SUFFIXES) {
			const path = `tests/e2e/checkout/pay${suffix}`;
			assert.deepEqual(assertWriteAllowed(policy, path), { kind: 'playwright-test', relativePath: path });
		}
		assert.deepEqual([...DEFAULT_PLAYWRIGHT_TEST_SUFFIXES], ['.spec.ts', '.spec.js', '.test.ts', '.test.js']);
	});

	test('REQ-003 c7: the detected Playwright suffix is allowed too', () => {
		assert.equal(isWriteAllowed(policy, 'tests/e2e/login.e2e.ts'), true);
	});

	test('REQ-003 c7: a .bru request and an environments/*.bru file in the Bruno collection are allowed', () => {
		assert.deepEqual(assertWriteAllowed(policy, 'api-tests/orders/create.bru'), {
			kind: 'bruno-file',
			relativePath: 'api-tests/orders/create.bru',
		});
		assert.deepEqual(assertWriteAllowed(policy, 'api-tests/environments/staging.bru'), {
			kind: 'bruno-file',
			relativePath: 'api-tests/environments/staging.bru',
		});
	});

	test('REQ-003 c7: absolute test location and collection inside the root are honored', () => {
		const absolute: WriteAllowlist = {
			projectRoot: ROOT,
			playwrightTestLocation: `${ROOT}/e2e`,
			brunoCollection: `${ROOT}/bruno/`,
		};
		assert.equal(isWriteAllowed(absolute, 'e2e/a.spec.ts'), true);
		assert.equal(isWriteAllowed(absolute, 'bruno/a.bru'), true);
	});

	test('REQ-003 c7: a test location equal to the root allows test files at the root', () => {
		assert.equal(isWriteAllowed({ projectRoot: ROOT, playwrightTestLocation: '.' }, 'smoke.spec.ts'), true);
	});
});

describe('D07 write allowlist: refused classes, each named (REQ-003 c7)', () => {
	const refusedCases: ReadonlyArray<readonly [string, string, string]> = [
		['outside the root via ..', '../other/qa/cases/x.yaml', 'outside-root'],
		['outside the root as an absolute path', '/etc/passwd', 'outside-root'],
		['a sibling folder sharing the root prefix', '/work/shopping/qa/cases/x.yaml', 'outside-root'],
		['the root itself', '.', 'outside-root'],
		['under .git/', '.git/hooks/pre-commit', 'reserved-directory'],
		['under node_modules/', 'node_modules/pkg/a.spec.ts', 'reserved-directory'],
		['node_modules nested in the test location', 'tests/e2e/node_modules/a.spec.ts', 'reserved-directory'],
		['a hidden segment', 'tests/e2e/.cache/a.spec.ts', 'hidden-segment'],
		['a hidden file', 'qa/cases/.TC-001.yaml', 'hidden-segment'],
		['a case file with the wrong extension', 'qa/cases/TC-001.yml', 'not-in-allowlist'],
		['a case-store sibling', 'qa/qa-studio.yaml', 'not-in-allowlist'],
		['a Playwright file outside the test location', 'src/app.spec.ts', 'not-in-allowlist'],
		['a non-test file in the test location', 'tests/e2e/helpers.ts', 'not-in-allowlist'],
		['a bare suffix with no name', 'tests/e2e/.spec.ts', 'hidden-segment'],
		['a .bru file outside the collection', 'other/create.bru', 'not-in-allowlist'],
		['a non-.bru file in the collection', 'api-tests/bruno.json', 'not-in-allowlist'],
		['a backslash path', 'qa\\cases\\x.yaml', 'invalid-path'],
		['an empty path', '', 'invalid-path'],
		['a NUL byte', 'qa/cases/x\u0000.yaml', 'invalid-path'],
	];

	for (const [label, path, reason] of refusedCases) {
		test(`REQ-003 c7: refuses ${label} with PATH_NOT_ALLOWED naming the path`, () => {
			const refusal = refusalOf(() => assertWriteAllowed(policy, path));
			assert.equal(refusal.code, 'PATH_NOT_ALLOWED');
			assert.deepEqual(refusal.named, [{ kind: 'path', name: path, detail: reason }]);
			assert.ok(refusal.message.includes(path) || path === '', 'the message names the path');
			assert.equal(isWriteAllowed(policy, path), false);
			const verdict = classifyWritePath(policy, path);
			assert.equal(verdict.allowed, false);
			assert.equal(verdict.allowed ? undefined : verdict.reason, reason);
		});
	}

	test('REQ-003 c7: without a configured test location or collection, those routes allow nothing', () => {
		const bare: WriteAllowlist = { projectRoot: ROOT };
		assert.equal(isWriteAllowed(bare, 'tests/e2e/a.spec.ts'), false);
		assert.equal(isWriteAllowed(bare, 'api-tests/a.bru'), false);
		assert.equal(isWriteAllowed(bare, 'qa/cases/a.yaml'), true);
	});

	test('REQ-003 c7: a test location or collection outside the root contributes no allowed path', () => {
		const escaping: WriteAllowlist = {
			projectRoot: ROOT,
			playwrightTestLocation: '../elsewhere',
			brunoCollection: '/tmp/bruno',
		};
		assert.equal(isWriteAllowed(escaping, '../elsewhere/a.spec.ts'), false);
		assert.equal(isWriteAllowed(escaping, '/tmp/bruno/a.bru'), false);
	});

	test('a relative project root is a fault, not a refusal', () => {
		assert.throws(
			() => assertWriteAllowed({ projectRoot: 'work/shop' }, 'qa/cases/a.yaml'),
			(error: unknown) => error instanceof QaFault && error.code === 'PROJECT_ROOT_INVALID',
		);
	});
});

describe('D07 write allowlist: harness boundary (REQ-007 c2)', () => {
	const harnessPaths = [
		'.harness/specs/x/requirements.md',
		'.harness/features/x.features.json',
		'.harness/cases/TC-001.yaml',
		`${ROOT}/.harness/PROGRESS.md`,
		'qa/cases/../../.harness/specs/x.yaml',
		'.HARNESS/specs/x.yaml',
	];

	for (const path of harnessPaths) {
		test(`REQ-007 c2: never allows a path under .harness/, refused as a dot segment (${path})`, () => {
			const refusal = refusalOf(() => assertWriteAllowed(policy, path));
			assert.equal(refusal.code, 'PATH_NOT_ALLOWED');
			assert.equal(refusal.named[0]?.name, path);
			assert.equal(refusal.named[0]?.detail, 'hidden-segment');
		});
	}

	test('REQ-007 c2: no .harness/ path is allowed even when the config points the routes inside it', () => {
		const hostile: WriteAllowlist = {
			projectRoot: ROOT,
			playwrightTestLocation: '.harness/specs',
			brunoCollection: '.harness',
		};
		assert.equal(isWriteAllowed(hostile, '.harness/specs/a.spec.ts'), false);
		assert.equal(isWriteAllowed(hostile, '.harness/a.bru'), false);
		assert.equal(isWriteAllowed(hostile, '.harness/environments/local.bru'), false);
	});
});
