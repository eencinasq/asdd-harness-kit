/**
 * TASK-106: triage performance over stdio (REQ-004 c5, c6; requirements §Conventions "Synchronous budget": 10 s on a
 * project of at most 5,000 test results; design §9).
 *
 * Generates, in a temp folder under `os.tmpdir()` (removed afterwards), a target project with 50 Playwright spec files
 * of 100 tests each and 5,000 Allure result files derived from the committed fixtures (one result per test, so none is
 * deduplicated away), with `results_locations` pointing at the generated results (as TASK-083,
 * test/perf-tools.e2e-spec.ts). Every 7th result is failed (715): a connection refusal on one of 10 hosts, so the
 * failures fall into 10 host groups (REQ-004 c18). The real server (`node bin/qa-studio.mjs`, the built `dist/main.js`)
 * is started over stdio with `QA_STUDIO_PROJECT_ROOT` set to that project, and the client times `qa_triage` on the
 * configured results locations, from request to result. Either path passes:
 * - sync (c6): the completed read answers within 10 s with the failure groups;
 * - run_id (c5): the read is still running at the 8 s service budget, a `run_id` is returned within 10 s, and polling
 *   it with `qa_triage {run_id}` completes with the failure groups.
 * The work assertions (results read, failed results grouped, `page_lists.groups.total`) run on the collected pages.
 * The timing, the path taken and the host load average are printed.
 */
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { loadavg, tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { after, before, test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { getDefaultEnvironment, StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const BUDGET_MS = 10_000;
const POLL_INTERVAL_MS = 250;
const POLL_LIMIT_MS = 60_000;
const FILES = 50;
const TESTS_PER_FILE = 100;
const RESULTS = FILES * TESTS_PER_FILE;
const HOSTS = 10;
const RESULTS_DIR = 'allure-results';
const FIXTURE_HOST = '127.0.0.1:4599';

const BIN = fileURLToPath(new URL('../bin/qa-studio.mjs', import.meta.url));
const DIST_MAIN = fileURLToPath(new URL('../dist/main.js', import.meta.url));
const FIXTURE_PROJECT = fileURLToPath(new URL('./fixtures/project', import.meta.url));
const FIXTURE_RESULTS = fileURLToPath(new URL('./fixtures/results/allure-results', import.meta.url));
const PASSED_TEMPLATE = JSON.parse(
	readFileSync(join(FIXTURE_RESULTS, '10d997b1-02f2-4307-be97-0df08658fd02-result.json'), 'utf8'),
) as Record<string, unknown>;
const FAILED_TEXT = readFileSync(join(FIXTURE_RESULTS, '2338e279-0e6c-4026-857e-dc81f0e495ef-result.json'), 'utf8');

const pad = (n: number, width: number): string => String(n).padStart(width, '0');
const specName = (f: number): string => `triage-${pad(f, 2)}.spec.ts`;
const hostName = (h: number): string => `svc-${h}.internal:4599`;
const isFailed = (i: number): boolean => i % 7 === 0;
const FAILED = Array.from({ length: RESULTS }, (_, i) => i).filter(isFailed).length;

/** The failed fixture with its connection-refused host replaced, one template per host. */
const FAILED_TEMPLATES = Array.from({ length: HOSTS }, (_, h) => {
	assert.ok(FAILED_TEXT.includes(FIXTURE_HOST), 'the failed fixture names its host');
	return JSON.parse(FAILED_TEXT.replaceAll(FIXTURE_HOST, hostName(h))) as Record<string, unknown>;
});

/** Writes the project: config, 50 spec files of 100 tests, and one Allure result per test. */
function generateProject(root: string): void {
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

	const baseStop = 1_795_700_000_000;
	for (let f = 0; f < FILES; f++) {
		const lines = ["import { expect, test } from '@playwright/test';", '', `test.describe('area ${f}', () => {`];
		for (let k = 0; k < TESTS_PER_FILE; k++) {
			const i = f * TESTS_PER_FILE + k;
			const title = `lists stock ${i}`;
			const line = lines.length + 1;
			lines.push(
				`  test('${title}', async ({ page }) => {`,
				`    await page.goto('/stock/${i}');`,
				"    await expect(page.getByTestId('stock')).toBeVisible();",
				'  });',
				'',
			);
			const uuid = `00000000-0000-4000-8000-${pad(i, 12)}`;
			const template = isFailed(i) ? (FAILED_TEMPLATES[i % HOSTS] as Record<string, unknown>) : PASSED_TEMPLATE;
			const doc = {
				...template,
				uuid,
				name: title,
				fullName: `${specName(f)}:${line}:3`,
				start: baseStop + i * 1000 - 400,
				stop: baseStop + i * 1000,
			};
			writeFileSync(join(root, RESULTS_DIR, `${uuid}-result.json`), JSON.stringify(doc));
		}
		lines.push('});', '');
		writeFileSync(join(root, 'tests/e2e', specName(f)), lines.join('\n'));
	}
}

type CallResult = Awaited<ReturnType<Client['callTool']>>;

function structured(result: CallResult, outcome: 'ok' | 'running' = 'ok'): Record<string, unknown> {
	assert.notEqual(result.isError, true, `tool fault: ${JSON.stringify(result.content)}`);
	const sc = result.structuredContent as Record<string, unknown> | undefined;
	assert.ok(sc !== undefined, 'the result carries structuredContent');
	assert.equal(sc.outcome, outcome, `outcome ${outcome}: ${JSON.stringify(result.content).slice(0, 500)}`);
	return sc;
}

/**
 * Untimed (as TASK-083): collects each paged list across all pages of a result (page 1 is `first`; pages 2..pages come
 * from `qa_next_page`). Asserts every page is ok and of the same result. A list element is repeated on every page with
 * an item that references it (ADR-006: a failure group with many results spans pages), so elements are collected by
 * `key`; a repeat must be identical, and the number of distinct elements equals `page_lists.<list>.total`.
 */
async function collectPages(
	first: Record<string, unknown>,
	lists: readonly string[],
	key: (element: unknown) => string,
): Promise<Record<string, unknown[]>> {
	const pages = first.pages as number;
	assert.ok(Number.isInteger(pages) && pages >= 1, `pages is a positive integer: ${String(first.pages)}`);
	assert.equal(first.page, 1, 'the answer is page 1');
	const collected: Record<string, Map<string, unknown>> = {};
	const add = (list: string, elements: readonly unknown[], page: number): void => {
		const seen = collected[list] ?? new Map<string, unknown>();
		collected[list] = seen;
		for (const element of elements) {
			const k = key(element);
			if (seen.has(k))
				assert.deepEqual(element, seen.get(k), `"${list}" element ${k} repeats identically on page ${page}`);
			else seen.set(k, element);
		}
	};
	for (const list of lists) {
		assert.ok(Array.isArray(first[list]), `page 1 carries the paged list "${list}"`);
		add(list, first[list] as unknown[], 1);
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
				add(list, sc[list] as unknown[], page);
			}
		}
	}
	const pageLists = first.page_lists as Record<string, { total: number }> | undefined;
	assert.ok(pageLists !== undefined, 'the result carries page_lists');
	const out: Record<string, unknown[]> = {};
	for (const list of lists) {
		const elements = [...(collected[list]?.values() ?? [])];
		assert.equal(
			pageLists[list]?.total,
			elements.length,
			`page_lists.${list}.total equals the distinct collected size`,
		);
		out[list] = elements;
	}
	return out;
}

const load = (): string =>
	loadavg()
		.map((l) => l.toFixed(2))
		.join(' ');

let root = '';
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
	root = realpathSync(mkdtempSync(join(tmpdir(), 'qa-studio-perf-triage-')));
	generateProject(root);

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
	client = new Client({ name: 'qa-studio-perf-triage', version: '0' });
	await client.connect(transport);
});

after(async () => {
	await client?.close().catch(() => {});
	if (root !== '') rmSync(root, { recursive: true, force: true });
});

test('REQ-004 c5, c6: qa_triage on 5,000 results answers within 10 s (groups, or a run_id whose poll completes)', {
	timeout: 120_000,
}, async (t) => {
	const report = (message: string): void => {
		t.diagnostic(message);
		console.log(message);
	};
	const loadBefore = load();
	const started = performance.now();
	const first = await client.callTool({ name: 'qa_triage', arguments: {} });
	const ms = performance.now() - started;
	const firstSc = first.structuredContent as Record<string, unknown> | undefined;

	let done: Record<string, unknown>;
	if (firstSc?.outcome === 'running') {
		// c5: the read did not complete within the service budget: a run_id within the 10 s budget, then the poll.
		const running = structured(first, 'running');
		assert.equal(running.status, 'running');
		const runId = running.run_id;
		assert.equal(typeof runId, 'string', 'a running answer carries its run_id');
		let polls = 0;
		const pollStarted = performance.now();
		for (;;) {
			polls++;
			const answer = await client.callTool({ name: 'qa_triage', arguments: { run_id: runId } });
			const sc = answer.structuredContent as Record<string, unknown> | undefined;
			if (sc?.outcome !== 'running') {
				done = structured(answer);
				break;
			}
			assert.ok(
				performance.now() - pollStarted < POLL_LIMIT_MS,
				`the poll of ${String(runId)} completes within ${POLL_LIMIT_MS} ms`,
			);
			await delay(POLL_INTERVAL_MS);
		}
		const totalMs = performance.now() - started;
		assert.equal(done.status, 'done');
		assert.equal(done.run_id, runId, 'the polled answer is of the same run');
		report(
			`qa_triage path: run_id; run_id after ${ms.toFixed(0)} ms (budget ${BUDGET_MS} ms), poll completed after ${polls} polls, ${totalMs.toFixed(0)} ms total, for ${RESULTS} results; loadavg ${loadBefore} -> ${load()}`,
		);
	} else {
		// c6: the completed read answers with the groups.
		done = structured(first);
		assert.equal(done.status, 'done');
		report(
			`qa_triage path: sync; elapsed ${ms.toFixed(0)} ms (budget ${BUDGET_MS} ms) for ${RESULTS} results; loadavg ${loadBefore} -> ${load()}`,
		);
	}

	// The work happened: every result read, every failed result placed in one of the 10 host groups.
	assert.equal(typeof done.triage_id, 'string');
	assert.deepEqual(done.counts, { results: RESULTS, failed: FAILED, groups: HOSTS, unparsed: 0 });
	const pageLists = done.page_lists as Record<string, { total: number }>;
	assert.equal(pageLists.groups?.total, HOSTS, 'page_lists.groups.total');
	assert.equal(pageLists.unparsed?.total, 0);
	const all = await collectPages(done, ['groups', 'unparsed'], (e) => {
		const id = (e as { group_id?: unknown; path?: unknown }).group_id ?? (e as { path?: unknown }).path;
		return typeof id === 'string' ? id : JSON.stringify(e);
	});
	const groups = all.groups as { kind: string; host?: string; results: { status: string }[] }[];
	assert.equal(groups.length, HOSTS);
	assert.deepEqual(
		new Set(groups.map((g) => g.host)),
		new Set(Array.from({ length: HOSTS }, (_, h) => hostName(h))),
		'one group per refused host',
	);
	assert.ok(groups.every((g) => g.kind === 'host'));
	assert.equal(
		groups.reduce((n, g) => n + g.results.length, 0),
		FAILED,
		'every failed result is in exactly one group',
	);
	assert.ok(groups.every((g) => g.results.every((r) => r.status === 'failed')));
	assert.deepEqual(done.missing, []);
	assert.equal(done.results_note, undefined, 'results locations are configured');

	assert.ok(ms <= BUDGET_MS, `qa_triage answered after ${ms.toFixed(0)} ms, budget ${BUDGET_MS} ms`);
	assert.doesNotMatch(serverStderr, /budget_exceeded/, 'the server logged no budget_exceeded');
});
