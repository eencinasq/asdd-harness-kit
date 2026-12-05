import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
	caseLinks,
	checkSubmission,
	detectTestFormat,
	scanBrunoLinks,
	scanLinks,
	scanPlaywrightLinks,
} from './case-link.ts';
import { QaRefusal } from './errors.ts';
import { parseRequirementRef } from './requirement-ref.ts';

// Same shapes as test/fixtures/project/tests/e2e/login.spec.ts and api-tests/login.bru (inlined: no I/O in domain specs).
const PLAYWRIGHT_LOGIN = `import { expect, test } from '@playwright/test';

test.describe('login', () => {
  test('signs in with valid credentials', { tag: '@TC-001' }, async ({ page }) => {
    await page.goto('/');
  });

  test('rejects a wrong password', { tag: '@TC-002' }, async ({ page }) => {
    await page.goto('/');
  });

  // Deliberate orphan: no case link tag.
  test('shows the forgot-password link', async ({ page }) => {
    await page.goto('/');
  });
});
`;

const BRUNO_LOGIN = `meta {
  name: login returns a session token
  type: http
  seq: 1
  tags: [TC-003]
}

post {
  url: {{baseUrl}}/api/login
  body: json
  auth: none
}
`;

const REF = parseRequirementRef('login.REQ-001');

function refusalOf(fn: () => unknown): QaRefusal {
	try {
		fn();
	} catch (error) {
		assert.ok(error instanceof QaRefusal, `expected QaRefusal, got ${String(error)}`);
		return error;
	}
	assert.fail('expected a QaRefusal');
}

describe('D05 case link policy: Playwright (REQ-003 c1)', () => {
	test('REQ-003 c1: finds @TC-NNN in the tag option of each test, with its title', () => {
		const tests = scanPlaywrightLinks(PLAYWRIGHT_LOGIN);
		assert.deepEqual(
			tests.map((t) => [t.title, t.caseIds]),
			[
				['signs in with valid credentials', ['TC-001']],
				['rejects a wrong password', ['TC-002']],
				['shows the forgot-password link', []],
			],
		);
		assert.deepEqual(tests[0]?.titlePath, ['login', 'signs in with valid credentials']);
		assert.equal(tests[0]?.line, 4);
	});

	test('REQ-003 c1: finds @TC-NNN in a tag array and in the title (tag style "title")', () => {
		const content = [
			"test('checkout @TC-010 pays', async () => {});",
			"test.only(\"refund\", { tag: ['@smoke', '@TC-011'] }, async () => {});",
		].join('\n');
		const tests = scanPlaywrightLinks(content);
		assert.deepEqual(
			tests.map((t) => [t.title, t.caseIds]),
			[
				['checkout @TC-010 pays', ['TC-010']],
				['refund', ['TC-011']],
			],
		);
		assert.deepEqual(tests[1]?.tags, ['@smoke', '@TC-011']);
	});

	test('REQ-003 c1: a describe-level tag links every test inside it', () => {
		const content = `test.describe('cart', { tag: '@TC-020' }, () => {
  test('adds an item', async () => {});
});
test('outside', async () => {});`;
		assert.deepEqual(
			scanPlaywrightLinks(content).map((t) => [t.title, t.caseIds]),
			[
				['adds an item', ['TC-020']],
				['outside', []],
			],
		);
	});

	test('REQ-003 c1: tags in comments and in other strings are not links; @TC-1 is not a case id', () => {
		const content = `// test('commented', { tag: '@TC-030' }, async () => {});
/* test('block', { tag: '@TC-031' }) */
const note = "test('in a string', { tag: '@TC-032' })";
test('real', { tag: '@TC-1' }, async () => {});`;
		const tests = scanPlaywrightLinks(content);
		assert.deepEqual(
			tests.map((t) => [t.title, t.caseIds]),
			[['real', []]],
		);
	});
});

describe('D05 case link policy: Bruno (REQ-003 c2)', () => {
	test('REQ-003 c2: finds TC-NNN in meta { tags: [...] }, titled by the meta name', () => {
		const tests = scanBrunoLinks(BRUNO_LOGIN);
		assert.equal(tests.length, 1);
		assert.equal(tests[0]?.title, 'login returns a session token');
		assert.deepEqual(tests[0]?.caseIds, ['TC-003']);
		assert.deepEqual(tests[0]?.tags, ['TC-003']);
	});

	test('REQ-003 c2: reads a multi-line tag list and a comma list', () => {
		const multi = 'meta {\n  name: a\n  tags: [\n    smoke\n    TC-004\n  ]\n}\n';
		assert.deepEqual(scanBrunoLinks(multi)[0]?.caseIds, ['TC-004']);
		const comma = 'meta {\n  name: b\n  tags: [smoke, TC-005, TC-006]\n}\n';
		assert.deepEqual(scanBrunoLinks(comma)[0]?.caseIds, ['TC-005', 'TC-006']);
	});

	test('REQ-003 c2: tags outside the meta block are not links; no meta block gives no test', () => {
		assert.deepEqual(scanBrunoLinks('post {\n  url: http://x\n}\ndocs {\n  tags: [TC-007]\n}\n'), []);
		const tests = scanBrunoLinks('meta {\n  name: c\n}\ndocs {\n  tags: [TC-008]\n}\n');
		assert.deepEqual(tests[0]?.caseIds, []);
	});
});

describe('D05 submission check (REQ-003 c3)', () => {
	test('REQ-003 c3: accepts Playwright and Bruno content that carries the case link and not the reference', () => {
		assert.doesNotThrow(() => checkSubmission(PLAYWRIGHT_LOGIN, 'TC-002', REF));
		assert.doesNotThrow(() => checkSubmission(BRUNO_LOGIN, 'TC-003', REF));
	});

	test('REQ-003 c3: refuses CASE_LINK_INVALID naming the case when the case id is missing', () => {
		const refusal = refusalOf(() => checkSubmission(PLAYWRIGHT_LOGIN, 'TC-009', REF));
		assert.equal(refusal.code, 'CASE_LINK_INVALID');
		assert.deepEqual(
			refusal.named.map((n) => [n.kind, n.name]),
			[['case', 'TC-009']],
		);
		assert.equal(refusalOf(() => checkSubmission(BRUNO_LOGIN, 'TC-001', REF)).code, 'CASE_LINK_INVALID');
	});

	test('REQ-003 c3: refuses CASE_LINK_INVALID when the case id itself is malformed', () => {
		assert.equal(refusalOf(() => checkSubmission(PLAYWRIGHT_LOGIN, 'TC-1', REF)).code, 'CASE_LINK_INVALID');
	});

	test('REQ-003 c3: refuses REQUIREMENT_REF_IN_TEST when the requirement reference is a Playwright tag', () => {
		const content = "test('x', { tag: ['@TC-001', '@login.REQ-001'] }, async () => {});";
		const refusal = refusalOf(() => checkSubmission(content, 'TC-001', REF));
		assert.equal(refusal.code, 'REQUIREMENT_REF_IN_TEST');
		assert.deepEqual(
			refusal.named.map((n) => [n.kind, n.name]),
			[['value', '@login.REQ-001']],
		);
	});

	test('REQ-003 c3: refuses REQUIREMENT_REF_IN_TEST for the ref in a title tag, a Bruno tag, or the bare REQ id', () => {
		const title = "test('x @TC-001 @login.REQ-001', async () => {});";
		assert.equal(refusalOf(() => checkSubmission(title, 'TC-001', REF)).code, 'REQUIREMENT_REF_IN_TEST');
		const bru = 'meta {\n  name: y\n  tags: [TC-003, login.REQ-001]\n}\n';
		assert.equal(refusalOf(() => checkSubmission(bru, 'TC-003', REF)).code, 'REQUIREMENT_REF_IN_TEST');
		const bare = "test('z', { tag: ['@TC-001', '@REQ-001'] }, async () => {});";
		assert.equal(refusalOf(() => checkSubmission(bare, 'TC-001', REF)).code, 'REQUIREMENT_REF_IN_TEST');
	});

	test('REQ-003 c3: the requirement reference outside tags (e.g. in a comment) is not refused', () => {
		const content = "// covers login.REQ-001\ntest('x', { tag: '@TC-001' }, async () => {});";
		assert.doesNotThrow(() => checkSubmission(content, 'TC-001', REF));
	});

	test('REQ-003 c3: the format can be forced; detection picks Bruno only for a meta block', () => {
		assert.equal(detectTestFormat(BRUNO_LOGIN), 'bruno');
		assert.equal(detectTestFormat(PLAYWRIGHT_LOGIN), 'playwright');
		assert.equal(refusalOf(() => checkSubmission(BRUNO_LOGIN, 'TC-003', REF, 'playwright')).code, 'CASE_LINK_INVALID');
	});
});

describe('D05 scan of a test location (REQ-005 c3)', () => {
	test('REQ-005 c3: scanLinks returns every linked id with its test title, orphans with no ids', () => {
		assert.deepEqual(
			caseLinks(PLAYWRIGHT_LOGIN).map((l) => [l.caseId, l.title]),
			[
				['TC-001', 'signs in with valid credentials'],
				['TC-002', 'rejects a wrong password'],
			],
		);
		assert.deepEqual(
			caseLinks(BRUNO_LOGIN).map((l) => [l.caseId, l.title]),
			[['TC-003', 'login returns a session token']],
		);
		const orphans = scanLinks(PLAYWRIGHT_LOGIN).filter((t) => t.caseIds.length === 0);
		assert.deepEqual(
			orphans.map((t) => t.title),
			['shows the forgot-password link'],
		);
	});

	test('REQ-005 c3: a case with no linked test is absent from the scan (a gap for the coverage service)', () => {
		const linked = new Set(caseLinks(PLAYWRIGHT_LOGIN).map((l) => l.caseId));
		assert.equal(linked.has('TC-003'), false);
	});
});
