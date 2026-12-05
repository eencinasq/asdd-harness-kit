/**
 * TASK-083: synchronous tool budget over stdio (REQ-001 c4, REQ-002 c7, REQ-005 c7; requirements §Conventions
 * "Synchronous budget": 10 s on a project of at most 500 test cases and 5,000 test results; design §9).
 *
 * Generates, in a temp folder under `os.tmpdir()` (removed afterwards), the same target project as TASK-058
 * (test/perf.e2e-spec.ts): 500 case files and 5,000 Allure result files derived from the committed fixtures, with
 * `results_locations` pointing at the generated results so the Allure reader parses every one of them. The real server
 * (`node bin/qa-studio.mjs`, the built `dist/main.js`) is started over stdio with `QA_STUDIO_PROJECT_ROOT` set to that
 * project, and the MCP stdio client times, from request to result:
 * - `qa_coverage` on the whole project;
 * - `qa_propose_cases` holding 200 cases;
 * - `qa_review_testability` on 200 criteria, both stages (criteria, then verdicts).
 * Each call must take at most 10 s, and its result must show the work was done (rows, held cases, review rows).
 * The client-side time includes the stdio transport, so it is an upper bound of the server-side budget.
 * Only the first call of each tool is timed. `structuredContent` is paged with the text (ADR-006): after the timed call,
 * the remaining pages are fetched (untimed) with `qa_next_page`, and the work assertions run on the collected lists.
 */
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { getDefaultEnvironment, StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const BUDGET_MS = 10_000;
const REFS = 50;
const CASES_PER_REF = 10;
const LINKED_PER_REF = 7;
const CASES = REFS * CASES_PER_REF;
const LINKED = REFS * LINKED_PER_REF;
const ORPHANS = REFS;
const RESULTS = 5_000;
const RESULTS_DIR = 'allure-results';
const PROPOSED = 200;
const CRITERIA = 200;

const BIN = fileURLToPath(new URL('../bin/qa-studio.mjs', import.meta.url));
const DIST_MAIN = fileURLToPath(new URL('../dist/main.js', import.meta.url));
const FIXTURE_PROJECT = fileURLToPath(new URL('./fixtures/project', import.meta.url));
const FIXTURE_RESULTS = fileURLToPath(new URL('./fixtures/results/allure-results', import.meta.url));
const CASE_TEMPLATE = readFileSync(join(FIXTURE_PROJECT, 'qa/cases/PROJ-142/TC-001.yaml'), 'utf8');
const PASSED_TEMPLATE = JSON.parse(
	readFileSync(join(FIXTURE_RESULTS, '10d997b1-02f2-4307-be97-0df08658fd02-result.json'), 'utf8'),
) as Record<string, unknown>;
const FAILED_TEMPLATE = JSON.parse(
	readFileSync(join(FIXTURE_RESULTS, '2338e279-0e6c-4026-857e-dc81f0e495ef-result.json'), 'utf8'),
) as Record<string, unknown>;

const pad = (n: number, width: number): string => String(n).padStart(width, '0');
const refName = (r: number): string => `PROJ-${1000 + r}`;
const caseId = (r: number, c: number): string => `TC-${pad(r * CASES_PER_REF + c + 1, 3)}`;
const specName = (r: number): string => `perf-${pad(r, 2)}.spec.ts`;

interface GeneratedTest {
	readonly file: string;
	readonly title: string;
	readonly line: number;
	readonly linked: boolean;
}

/** Writes the project (as TASK-058); returns the generated Playwright tests, in result-assignment order. */
function generateProject(root: string): GeneratedTest[] {
	mkdirSync(join(root, 'qa'), { recursive: true });
	cpSync(join(FIXTURE_PROJECT, 'package.json'), join(root, 'package.json'));
	cpSync(join(FIXTURE_PROJECT, 'playwright.config.ts'), join(root, 'playwright.config.ts'));
	cpSync(join(FIXTURE_PROJECT, 'tests/pages'), join(root, 'tests/pages'), { recursive: true });
	mkdirSync(join(root, 'tests/e2e'), { recursive: true });
	mkdirSync(join(root, RESULTS_DIR), { recursive: true });
	writeFileSync(
		join(root, 'qa/qa-studio.yaml'),
		[
			'version: 1',
			'frameworks:',
			'  playwright:',
			'    config: playwright.config.ts',
			'    test_location: tests/e2e',
			'results_locations:',
			'  playwright_allure:',
			`    - ${RESULTS_DIR}`,
			'',
		].join('\n'),
	);

	const tests: GeneratedTest[] = [];
	for (let r = 0; r < REFS; r++) {
		const ref = refName(r);
		mkdirSync(join(root, 'qa/cases', ref), { recursive: true });
		const lines = [
			"import { expect, test } from '@playwright/test';",
			"import { LoginPage } from '../pages/login.page';",
			'',
			`test.describe('${ref}', () => {`,
		];
		for (let c = 0; c < CASES_PER_REF; c++) {
			const id = caseId(r, c);
			const title = `${ref} scenario ${c + 1}`;
			writeFileSync(
				join(root, 'qa/cases', ref, `${id}.yaml`),
				CASE_TEMPLATE.replace(/^id: .*$/m, `id: ${id}`)
					.replace(/^title: .*$/m, `title: ${title}`)
					.replace(/^requirement_ref: .*$/m, `requirement_ref: ${ref}`),
			);
			if (c < LINKED_PER_REF) {
				const testTitle = `checks ${ref} scenario ${c + 1}`;
				tests.push({ file: specName(r), title: testTitle, line: lines.length + 1, linked: true });
				lines.push(
					`  test('${testTitle}', { tag: '@${id}' }, async ({ page }) => {`,
					'    const login = new LoginPage(page);',
					'    await login.open();',
					'    await expect(login.accountMenu()).toBeVisible();',
					'  });',
					'',
				);
			}
		}
		const orphanTitle = `shows the ${ref} help link`;
		tests.push({ file: specName(r), title: orphanTitle, line: lines.length + 1, linked: false });
		lines.push(
			`  test('${orphanTitle}', async ({ page }) => {`,
			"    await expect(page.getByTestId('help')).toBeVisible();",
			'  });',
			'});',
			'',
		);
		writeFileSync(join(root, 'tests/e2e', specName(r)), lines.join('\n'));
	}

	const baseStop = 1_795_700_000_000;
	for (let i = 0; i < RESULTS; i++) {
		const t = tests[i % tests.length] as GeneratedTest;
		const uuid = `00000000-0000-4000-8000-${pad(i, 12)}`;
		const doc = {
			...(isFailed(i) ? FAILED_TEMPLATE : PASSED_TEMPLATE),
			uuid,
			name: t.title,
			fullName: `${t.file}:${t.line}:3`,
			start: baseStop + i * 1000 - 400,
			stop: baseStop + i * 1000,
		};
		writeFileSync(join(root, RESULTS_DIR, `${uuid}-result.json`), JSON.stringify(doc));
	}
	return tests;
}

const isFailed = (i: number): boolean => i % 7 === 0;

/** Expected last status per linked test title: the newest (highest index) result written for it. */
function expectedLastStatuses(tests: readonly GeneratedTest[]): Map<string, 'passed' | 'failed'> {
	const out = new Map<string, 'passed' | 'failed'>();
	for (let i = 0; i < RESULTS; i++) {
		const t = tests[i % tests.length] as GeneratedTest;
		if (t.linked) out.set(t.title, isFailed(i) ? 'failed' : 'passed');
	}
	return out;
}

function criteriaText(n: number): string {
	const lines = ['# Story PROJ-1000: checkout', '', '## Acceptance criteria', ''];
	for (let i = 1; i <= n; i++) {
		lines.push(`- AC-${i}: Given a cart with ${i} items, when the user pays, then order ${i} is confirmed.`);
	}
	return `${lines.join('\n')}\n`;
}

interface Timed<T> {
	readonly value: T;
	readonly ms: number;
}

async function timed<T>(label: string, log: (message: string) => void, fn: () => Promise<T>): Promise<Timed<T>> {
	const started = performance.now();
	const value = await fn();
	const ms = performance.now() - started;
	const message = `${label} elapsed: ${ms.toFixed(0)} ms (budget ${BUDGET_MS} ms) for ${CASES} cases, ${RESULTS} results`;
	log(message);
	console.log(message);
	return { value, ms };
}

type CallResult = Awaited<ReturnType<Client['callTool']>>;

function structured(result: CallResult): Record<string, unknown> {
	assert.notEqual(result.isError, true, `tool fault: ${JSON.stringify(result.content)}`);
	const sc = result.structuredContent as Record<string, unknown> | undefined;
	assert.ok(sc !== undefined, 'the result carries structuredContent');
	assert.equal(sc.outcome, 'ok', `outcome ok: ${JSON.stringify(result.content).slice(0, 500)}`);
	return sc;
}

/**
 * Untimed: collects each paged list across all pages of a result (page 1 is `first`; pages 2..pages come from
 * `qa_next_page`). Asserts every page is ok and of the same result, the collected size equals `page_lists.<list>.total`,
 * and each element appears exactly once across pages.
 */
async function collectPages(
	first: Record<string, unknown>,
	lists: readonly string[],
): Promise<Record<string, unknown[]>> {
	const pages = first.pages as number;
	assert.ok(Number.isInteger(pages) && pages >= 1, `pages is a positive integer: ${String(first.pages)}`);
	assert.equal(first.page, 1, 'the timed call returns page 1');
	const collected: Record<string, unknown[]> = {};
	for (const list of lists) {
		assert.ok(Array.isArray(first[list]), `page 1 carries the paged list "${list}"`);
		collected[list] = [...(first[list] as unknown[])];
	}
	if (pages > 1) {
		assert.equal(typeof first.result_id, 'string', 'a paged result carries its result_id');
		for (let page = 2; page <= pages; page++) {
			const sc = structured(
				await client.callTool({ name: 'qa_next_page', arguments: { result_id: first.result_id, page } }),
			);
			assert.equal(sc.result_id, first.result_id);
			assert.equal(sc.page, page);
			assert.equal(sc.pages, pages);
			for (const list of lists) {
				assert.ok(Array.isArray(sc[list]), `page ${page} carries the paged list "${list}"`);
				collected[list]?.push(...(sc[list] as unknown[]));
			}
		}
	}
	const pageLists = first.page_lists as Record<string, { total: number }> | undefined;
	assert.ok(pageLists !== undefined, 'the result carries page_lists');
	for (const list of lists) {
		const elements = collected[list] as unknown[];
		assert.equal(pageLists[list]?.total, elements.length, `page_lists.${list}.total equals the collected size`);
		const seen = new Set(elements.map((e) => JSON.stringify(e)));
		assert.equal(seen.size, elements.length, `each element of "${list}" appears exactly once across pages`);
	}
	return collected;
}

let root = '';
let tests: GeneratedTest[] = [];
let client: Client;
let transport: StdioClientTransport;
let serverStderr = '';

before(async () => {
	assert.ok(
		(() => {
			try {
				readFileSync(DIST_MAIN);
				return true;
			} catch {
				return false;
			}
		})(),
		`dist/main.js is built (${DIST_MAIN}); run pnpm build first`,
	);
	root = realpathSync(mkdtempSync(join(tmpdir(), 'qa-studio-perf-tools-')));
	tests = generateProject(root);
	assert.equal(tests.length, LINKED + ORPHANS);

	transport = new StdioClientTransport({
		command: process.execPath,
		args: [BIN],
		cwd: root,
		env: { ...getDefaultEnvironment(), QA_STUDIO_PROJECT_ROOT: root },
		stderr: 'pipe',
	});
	transport.stderr?.on('data', (chunk: Buffer) => {
		serverStderr += chunk.toString('utf8');
	});
	client = new Client({ name: 'qa-studio-perf-tools', version: '0' });
	await client.connect(transport);
});

after(async () => {
	await client?.close().catch(() => {});
	if (root !== '') rmSync(root, { recursive: true, force: true });
});

test('REQ-005 c7: qa_coverage returns within the 10 s synchronous budget on 500 cases and 5,000 results', {
	timeout: 60_000,
}, async (t) => {
	const { value, ms } = await timed(
		'qa_coverage',
		(m) => t.diagnostic(m),
		() => client.callTool({ name: 'qa_coverage', arguments: {} }),
	);
	const sc = structured(value);
	const all = await collectPages(sc, ['rows', 'gaps', 'orphans']);
	const pageLists = sc.page_lists as Record<string, { total: number }>;
	assert.equal(pageLists.rows?.total, CASES);
	assert.equal(pageLists.gaps?.total, CASES - LINKED);
	assert.equal(pageLists.orphans?.total, ORPHANS);
	const counts = sc.counts as Record<string, number>;
	assert.equal(counts.approved, CASES);
	assert.equal(counts.automatedWithLink, LINKED);
	assert.equal(counts.gaps, CASES - LINKED);
	assert.equal(counts.orphans, ORPHANS);
	assert.equal(counts.invalidFiles, 0);
	const rows = all.rows as { caseId: string; tests: { title: string; lastResult: { status: string } }[] }[];
	assert.equal(rows.length, CASES, 'one row per approved case');
	assert.equal(new Set(rows.map((row) => row.caseId)).size, CASES, 'each approved case has exactly one row');
	assert.equal((all.gaps as unknown[]).length, CASES - LINKED);
	assert.equal((all.orphans as unknown[]).length, ORPHANS);
	assert.equal(sc.results_note, null, 'results locations are configured');
	assert.deepEqual(sc.unparsed_results, []);
	assert.deepEqual(sc.missing_locations, []);

	// Every linked test's last result is the newest generated result: the 5,000 result files were read.
	const expected = expectedLastStatuses(tests);
	const rowTests = rows.flatMap((row) => row.tests);
	assert.equal(rowTests.length, LINKED);
	for (const rowTest of rowTests) {
		assert.equal(rowTest.lastResult.status, expected.get(rowTest.title), `last result of "${rowTest.title}"`);
	}
	assert.ok(ms <= BUDGET_MS, `qa_coverage took ${ms.toFixed(0)} ms, budget ${BUDGET_MS} ms`);
});

test('REQ-002 c7: qa_propose_cases holding 200 cases returns within the 10 s synchronous budget', {
	timeout: 60_000,
}, async (t) => {
	const ref = refName(0);
	const cases = Array.from({ length: PROPOSED }, (_, i) => ({
		title: `Checkout case ${i + 1}`,
		kind: (['positive', 'negative', 'boundary'] as const)[i % 3],
		type: i % 2 === 0 ? 'web' : 'API',
		priority: 'medium',
		preconditions: `A cart with ${i + 1} items`,
		steps: ['Open the cart', 'Pay'],
		expected: `Order ${i + 1} is confirmed`,
		credentials: ['QA_LOGIN_EMAIL'],
	}));
	const { value, ms } = await timed(
		'qa_propose_cases (200 cases)',
		(m) => t.diagnostic(m),
		() =>
			client.callTool({
				name: 'qa_propose_cases',
				arguments: { text: criteriaText(CRITERIA), requirement_ref: ref, cases },
			}),
	);
	const sc = structured(value);
	assert.equal(sc.stage, 'proposed');
	assert.equal(sc.requirement_ref, ref);
	assert.equal(typeof sc.proposal_id, 'string');
	const all = await collectPages(sc, ['proposed', 'criteria', 'approved_cases']);
	const pageLists = sc.page_lists as Record<string, { total: number }>;
	assert.equal(pageLists.proposed?.total, PROPOSED);
	assert.equal(pageLists.criteria?.total, CRITERIA);
	assert.equal(pageLists.approved_cases?.total, CASES_PER_REF);
	const proposed = all.proposed as { status: string; requirement_ref: string }[];
	assert.equal(proposed.length, PROPOSED, 'all 200 cases are held');
	assert.ok(proposed.every((c) => c.status === 'proposed' && c.requirement_ref === ref));
	assert.equal((all.criteria as unknown[]).length, CRITERIA);
	assert.equal(
		(all.approved_cases as unknown[]).length,
		CASES_PER_REF,
		'the approved cases of the reference were read',
	);
	assert.ok(ms <= BUDGET_MS, `qa_propose_cases took ${ms.toFixed(0)} ms, budget ${BUDGET_MS} ms`);
});

test('REQ-001 c4: qa_review_testability on 200 criteria returns within the 10 s synchronous budget (both stages)', {
	timeout: 60_000,
}, async (t) => {
	const text = criteriaText(CRITERIA);
	const first = await timed(
		'qa_review_testability criteria stage (200 criteria)',
		(m) => t.diagnostic(m),
		() => client.callTool({ name: 'qa_review_testability', arguments: { text } }),
	);
	const criteria = structured(first.value);
	assert.equal(criteria.stage, 'criteria');
	const allCriteria = await collectPages(criteria, ['criteria']);
	assert.equal((criteria.page_lists as Record<string, { total: number }>).criteria?.total, CRITERIA);
	const keys = (allCriteria.criteria as { key: string }[]).map((c) => c.key);
	assert.equal(keys.length, CRITERIA);
	assert.equal(new Set(keys).size, CRITERIA, 'each criterion key appears exactly once');

	const verdicts = keys.map((key, i) =>
		i % 4 === 0
			? {
					criterion: key,
					verdict: 'not_verifiable',
					reason: '"confirmed" has no observable signal',
					reason_category: 'no_observable_outcome',
					rewrite: `The confirmation page shows the order number for ${key}.`,
				}
			: { criterion: key, verdict: 'verifiable' },
	);
	const second = await timed(
		'qa_review_testability review stage (200 verdicts)',
		(m) => t.diagnostic(m),
		() => client.callTool({ name: 'qa_review_testability', arguments: { text, verdicts } }),
	);
	const review = structured(second.value);
	assert.equal(review.stage, 'review');
	const allReview = await collectPages(review, ['review']);
	assert.equal((review.page_lists as Record<string, { total: number }>).review?.total, CRITERIA);
	const reviewRows = allReview.review as { key: string }[];
	assert.equal(reviewRows.length, CRITERIA, 'one review row per criterion');
	assert.deepEqual(new Set(reviewRows.map((row) => row.key)), new Set(keys), 'each criterion is reviewed once');
	assert.deepEqual(review.counts, { verifiable: 150, partially_verifiable: 0, not_verifiable: 50 });

	assert.ok(first.ms <= BUDGET_MS, `criteria stage took ${first.ms.toFixed(0)} ms, budget ${BUDGET_MS} ms`);
	assert.ok(second.ms <= BUDGET_MS, `review stage took ${second.ms.toFixed(0)} ms, budget ${BUDGET_MS} ms`);
	assert.doesNotMatch(serverStderr, /budget_exceeded/, 'the server logged no budget_exceeded');
});
