import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { AllureResultsReader } from '../adapters/allure-reader.ts';
import { BrunoReportReader } from '../adapters/bruno-report-reader.ts';
import { BrunoScanner } from '../adapters/bruno-scanner.ts';
import { GithubActionsArtifactSource } from '../adapters/github-actions.ts';
import { NodeProjectFs } from '../adapters/node-project-fs.ts';
import { QaFault, QaRefusal } from '../domain/errors.ts';
import { createRedactor } from '../domain/redaction.ts';
import type {
	ArtifactSource,
	DomainEventName,
	EventLog,
	InMemoryEntry,
	ResultsReader,
	ResultsReadOutcome,
	TestResult,
} from '../ports/index.ts';
import { JobRunner, SYNC_BUDGET_MS } from './job-runner.ts';
import { SessionStore } from './session-store.ts';
import {
	findTriageGroup,
	getTriageSnapshot,
	type TriageAnswer,
	type TriageContext,
	type TriageDone,
	TriageService,
	type TriageServiceDeps,
} from './triage.service.ts';

const FIXTURE_PROJECT = fileURLToPath(new URL('../../test/fixtures/project', import.meta.url));
const FIXTURE_RESULTS = fileURLToPath(new URL('../../test/fixtures/results', import.meta.url));
const ZIP = readFileSync(
	fileURLToPath(new URL('../../test/fixtures/results/github/artifact-allure-results.zip', import.meta.url)),
);
const MALFORMED = 'allure-results/0badf11e-0000-4000-8000-000000000000-result.json';
const TOKEN = 'ghp_TESTTOKENabcdefghijklmnopqrstuvwxyz0123';

const sha256 = (text: string): string => createHash('sha256').update(text, 'utf8').digest('hex');

function context(overrides: Partial<TriageContext['resultsLocations']> = {}, repository?: string): TriageContext {
	return {
		testLocations: {
			playwright: { origin: 'config', location: 'tests/e2e', source: 'test' },
			bruno: { origin: 'config', location: 'api-tests', source: 'test' },
		},
		resultsLocations: { configured: true, playwrightAllure: ['allure-results'], bruno: ['bruno'], ...overrides },
		settings:
			repository === undefined
				? undefined
				: { version: 1, github_actions: { repository, artifacts: ['allure-results'] } },
	} as TriageContext;
}

function recorder(): EventLog & { events: { name: DomainEventName; payload?: Readonly<Record<string, unknown>> }[] } {
	const events: { name: DomainEventName; payload?: Readonly<Record<string, unknown>> }[] = [];
	return { events, event: (name, payload) => events.push({ name, payload }) };
}

async function fixtureReaders(): Promise<ResultsReader[]> {
	const fs = await NodeProjectFs.open(FIXTURE_RESULTS);
	return [new AllureResultsReader(fs, { testDir: 'tests/e2e' }), new BrunoReportReader(fs)];
}

function service(deps: Partial<TriageServiceDeps> & Pick<TriageServiceDeps, 'readers'>) {
	const store = deps.store ?? new SessionStore();
	const jobs = deps.jobs ?? new JobRunner();
	return {
		store,
		svc: new TriageService({ context: context(), sha256, store, jobs, ...deps }),
	};
}

function done(answer: TriageAnswer): TriageDone {
	assert.equal(answer.status, 'done', `expected a done answer, got ${JSON.stringify(answer)}`);
	return answer as TriageDone;
}

function failed(title: string, message: string, extra: Partial<TestResult> = {}): TestResult {
	return {
		framework: 'playwright',
		format: 'allure',
		sourceFile: `allure-results/${title}-result.json`,
		testPath: 'tests/e2e/a.spec.ts',
		title,
		status: 'failed',
		message,
		traceFrame: 'at /w/tests/e2e/a.spec.ts:9:5',
		tags: [],
		timeSource: 'none',
		attachments: [],
		...extra,
	};
}

function fakeReader(outcome: Partial<ResultsReadOutcome>, gate?: Promise<void>): ResultsReader {
	const full: ResultsReadOutcome = { results: [], unparsed: [], missing: [], ...outcome };
	return {
		framework: 'playwright',
		readLocations: async () => {
			await gate;
			return full;
		},
		readEntries: async () => full,
	};
}

describe('A06 triage service (local results)', () => {
	test('REQ-004 c1, c15, c17: the Allure fixtures give 2 groups, each failed result in exactly one', async () => {
		const readers = await fixtureReaders();
		const { svc } = service({ readers: [readers[0] as ResultsReader] });
		const answer = done(await svc.read());
		assert.equal(answer.groups.length, 2);
		const tests = answer.groups.flatMap((g) => g.results.map((r) => r.test));
		assert.equal(tests.length, 5, 'the 5 failed results');
		assert.equal(new Set(tests).size, 5, 'no result in two groups');
		const [first] = answer.groups;
		assert.equal(first?.results.length, 3);
		assert.equal(first?.kind, 'signature');
		assert.equal(first?.signature?.location, 'tests/e2e/catalog.spec.ts:7');
		assert.match(first?.group_id ?? '', /^FG-[0-9a-f]{8}$/);
		assert.equal(answer.counts.failed, 5);
		assert.equal(answer.counts.groups, 2);
	});

	test('REQ-004 c18: connection failures on one host form one group whose label names the host', async () => {
		const readers = await fixtureReaders();
		const { svc } = service({ readers: [readers[0] as ResultsReader] });
		const answer = done(await svc.read());
		const host = answer.groups.find((g) => g.kind === 'host');
		assert.ok(host, 'a host group');
		assert.equal(host.host, '127.0.0.1:4599');
		assert.match(host.label, /127\.0\.0\.1:4599/);
		assert.equal(host.results.length, 2);
		assert.deepEqual(
			host.results.map((r) => r.test_path),
			['tests/e2e/inventory.spec.ts', 'tests/e2e/inventory.spec.ts'],
		);
	});

	test('REQ-004 c7: the malformed result file is named and the remaining files are triaged', async () => {
		const readers = await fixtureReaders();
		const { svc } = service({ readers });
		const answer = done(await svc.read());
		assert.deepEqual(
			answer.unparsed.map((u) => u.path),
			[MALFORMED],
		);
		assert.ok(answer.groups.length >= 2);
	});

	test('REQ-004 c1, c3: a Bruno report at a local path is triaged; its failing assertion is one group', async () => {
		const readers = await fixtureReaders();
		const scanners = [new BrunoScanner(await NodeProjectFs.open(FIXTURE_PROJECT))];
		const { svc } = service({ readers, scanners });
		const answer = done(await svc.read({ paths: ['bruno/bruno.json'] }));
		assert.equal(answer.groups.length, 1);
		const [group] = answer.groups;
		assert.equal(group?.results.length, 1);
		assert.equal(group?.results[0]?.framework, 'bruno');
		assert.equal(group?.results[0]?.case_link, 'TC-901', 'case link from the static scan of the .bru file');
		assert.equal(group?.results[0]?.test_path, 'api-tests/session.bru');
		assert.equal(group?.results[0]?.evidence.failing_check, 'res.status eq 401');
		assert.match(group?.results[0]?.evidence.message ?? '', /expected 200 to equal 401/);
		assert.deepEqual(answer.source, { kind: 'local', paths: ['bruno/bruno.json'] });
	});

	test('REQ-004 c1: the same Bruno result in the JSON and the JUnit report counts once', async () => {
		const readers = await fixtureReaders();
		const { svc } = service({ readers });
		const answer = done(await svc.read());
		const bruno = answer.groups.flatMap((g) => g.results).filter((r) => r.framework === 'bruno');
		assert.equal(bruno.length, 1);
		assert.equal(answer.groups.length, 3);
	});

	test('REQ-004 c3: each result shows the test, its case link and masked evidence', async () => {
		const reader = fakeReader({
			results: [
				failed('pays', 'Error: login as jane.doe@example.com with Bearer abcdefghijklmnop failed token=s3cr3tvalue', {
					tags: ['@TC-007', 'smoke'],
					attachments: [{ name: 'screenshot', type: 'image/png' }],
				}),
				failed('refunds', `Error: secret ${'hunter2-value'} rejected`),
			],
		});
		const redactor = createRedactor({ env: { SHOP_PASSWORD: 'hunter2-value' } });
		const { svc } = service({ readers: [reader], redactor });
		const answer = done(await svc.read());
		const results = answer.groups.flatMap((g) => g.results);
		const pays = results.find((r) => r.title === 'pays');
		assert.equal(pays?.case_link, 'TC-007');
		assert.equal(pays?.test, 'tests/e2e/a.spec.ts > pays');
		assert.deepEqual(pays?.evidence.attachments, [{ name: 'screenshot', type: 'image/png' }]);
		const text = JSON.stringify(answer);
		assert.ok(!text.includes('jane.doe@example.com'), 'e-mail masked');
		assert.ok(!text.includes('abcdefghijklmnop'), 'bearer token masked');
		assert.ok(!text.includes('s3cr3tvalue'), 'key value masked');
		assert.ok(!text.includes('hunter2-value'), 'environment secret masked');
		assert.match(text, /<secret:SHOP_PASSWORD>/);
		assert.equal(results.find((r) => r.title === 'refunds')?.case_link, undefined);
	});

	test('REQ-004 c3: evidence is truncated to the evidence limit', async () => {
		const reader = fakeReader({ results: [failed('long', `Error: ${'x'.repeat(5000)}`)] });
		const { svc } = service({ readers: [reader] });
		const answer = done(await svc.read());
		assert.ok((answer.groups[0]?.results[0]?.evidence.message.length ?? 0) <= 1000);
	});

	test('REQ-004 c1: passed, skipped and broken results are classified; broken counts as failed', async () => {
		const reader = fakeReader({
			results: [
				failed('a', 'Error: boom', { status: 'passed' }),
				failed('b', 'Error: boom', { status: 'skipped' }),
				failed('c', 'Error: boom', { status: 'broken' }),
			],
		});
		const { svc } = service({ readers: [reader] });
		const answer = done(await svc.read());
		assert.equal(answer.counts.results, 3);
		assert.equal(answer.counts.failed, 1);
		assert.equal(answer.groups[0]?.results[0]?.title, 'c');
	});

	test('REQ-004 c7: configured locations that do not exist are named', async () => {
		const readers = await fixtureReaders();
		const { svc } = service({ readers, context: context({ playwrightAllure: ['nope'], bruno: [] }) });
		const answer = done(await svc.read());
		assert.deepEqual(answer.missing, ['nope']);
		assert.equal(answer.groups.length, 0);
	});

	test('REQ-004 c1: with no results location configured the answer says why', async () => {
		const readers = await fixtureReaders();
		const ctx = context({ configured: false, playwrightAllure: [], bruno: [], note: 'no results location' });
		const { svc } = service({ readers, context: ctx });
		const answer = done(await svc.read());
		assert.equal(answer.groups.length, 0);
		assert.equal(answer.results_note, 'no results location');
	});

	test('REQ-004 c1: a path outside the project or in a dot folder is refused', async () => {
		const readers = await fixtureReaders();
		const { svc } = service({ readers });
		for (const path of ['../x', '/etc/passwd', 'a/.git/config', '.hidden/r.json']) {
			await assert.rejects(svc.read({ paths: [path] }), (error: unknown) => {
				assert.ok(error instanceof QaRefusal);
				assert.equal(error.code, 'PATH_NOT_ALLOWED');
				return true;
			});
		}
	});

	test('REQ-006 c6: a finished read logs triage_read with counts only', async () => {
		const readers = await fixtureReaders();
		const events = recorder();
		const { svc } = service({ readers, events });
		await svc.read();
		const logged = events.events.filter((e) => e.name === 'triage_read');
		assert.equal(logged.length, 1);
		const payload = logged[0]?.payload ?? {};
		assert.equal(payload.source, 'local');
		assert.equal(payload.unparsed, 1);
		assert.equal(payload.groups, 3);
		assert.equal(payload.async, false);
		assert.equal(typeof payload.duration_ms, 'number');
	});
});

describe('A06 triage service (budget and run_id)', () => {
	test('REQ-004 c5: a read still running at the budget returns a run_id; polling gives status then groups', async () => {
		let release: () => void = () => {};
		const gate = new Promise<void>((resolve) => {
			release = resolve;
		});
		const reader = fakeReader({ results: [failed('slow', 'Error: boom')] }, gate);
		const events = recorder();
		const { svc } = service({ readers: [reader], budgetMs: 20, events });
		const first = await svc.read();
		assert.equal(first.status, 'running');
		assert.ok(first.status === 'running' && /^run[a-z]{26}$/.test(first.run_id));
		const runId = first.status === 'running' ? first.run_id : '';
		assert.deepEqual(svc.poll(runId), { status: 'running', run_id: runId });
		release();
		await new Promise((resolve) => setTimeout(resolve, 10));
		const polled = done(svc.poll(runId));
		assert.equal(polled.run_id, runId);
		assert.equal(polled.groups.length, 1);
		assert.equal(events.events.find((e) => e.name === 'triage_read')?.payload?.async, true);
	});

	test('REQ-004 c5: a failed background read is reported with its code when polled', async () => {
		let release: () => void = () => {};
		const gate = new Promise<void>((resolve) => {
			release = resolve;
		});
		const reader: ResultsReader = {
			framework: 'playwright',
			readLocations: async () => {
				await gate;
				throw new QaFault('GITHUB_RUN_NOT_FOUND', 'gone');
			},
			readEntries: async () => ({ results: [], unparsed: [], missing: [] }),
		};
		const { svc } = service({ readers: [reader], budgetMs: 5 });
		const first = await svc.read();
		const runId = first.status === 'running' ? first.run_id : '';
		release();
		await new Promise((resolve) => setTimeout(resolve, 10));
		assert.throws(
			() => svc.poll(runId),
			(error: unknown) => error instanceof QaFault && error.code === 'GITHUB_RUN_NOT_FOUND',
		);
	});

	test('REQ-004 c5: an unknown run_id is RESULT_EXPIRED', async () => {
		const { svc } = service({ readers: [] });
		assert.throws(
			() => svc.poll('runxxxxxxxxxxxxxxxxxxxxxxxxxx'),
			(error: unknown) => error instanceof QaFault && error.code === 'RESULT_EXPIRED',
		);
	});

	test('REQ-004 c6: a completed read answers with its groups within the synchronous budget', async () => {
		const readers = await fixtureReaders();
		const { svc } = service({ readers });
		const started = performance.now();
		const answer = done(await svc.read());
		const elapsed = performance.now() - started;
		assert.ok(elapsed < SYNC_BUDGET_MS, `answered in ${elapsed} ms`);
		assert.equal(answer.groups.length, 3);
		assert.equal(answer.run_id, undefined);
	});

	test('REQ-004 c6: polling a completed run answers at once from the snapshot', async () => {
		let release: () => void = () => {};
		const gate = new Promise<void>((resolve) => {
			release = resolve;
		});
		const reader = fakeReader({ results: [failed('slow', 'Error: boom')] }, gate);
		const { svc } = service({ readers: [reader], budgetMs: 5 });
		const first = await svc.read();
		const runId = first.status === 'running' ? first.run_id : '';
		release();
		await new Promise((resolve) => setTimeout(resolve, 10));
		const started = performance.now();
		const polled = done(svc.poll(runId));
		assert.ok(performance.now() - started < SYNC_BUDGET_MS);
		assert.equal(polled.groups.length, 1);
	});
});

describe('A06 triage service (GitHub run)', () => {
	const API = 'https://api.github.com';
	const BLOB = 'https://pipelines.actions.githubusercontent.com/blob/zip?sig=abc';
	const fakeFetch = (async (input: string | URL | Request) => {
		const url = String(input);
		if (url.startsWith(`${API}/repos/acme/shop/actions/runs/123456/artifacts`)) {
			return new Response(
				JSON.stringify({
					total_count: 1,
					artifacts: [
						{
							id: 7,
							name: 'allure-results',
							size_in_bytes: 1000,
							expired: false,
							archive_download_url: `${API}/repos/acme/shop/actions/artifacts/7/zip`,
						},
					],
				}),
				{ status: 200, headers: { 'content-type': 'application/json' } },
			);
		}
		if (url.endsWith('/actions/artifacts/7/zip')) {
			return new Response(null, { status: 302, headers: { location: `${BLOB}&id=7` } });
		}
		if (url.startsWith(BLOB)) return new Response(new Uint8Array(ZIP));
		return new Response('unexpected', { status: 500 });
	}) as typeof fetch;

	test('REQ-004 c2: a GitHub Actions run is downloaded and triaged as local results are', async () => {
		const readers = await fixtureReaders();
		const artifacts = new GithubActionsArtifactSource({ fetch: fakeFetch, env: { GITHUB_TOKEN: TOKEN } });
		const events = recorder();
		const { svc } = service({ readers, artifacts, events, context: context({}, 'acme/shop') });
		const answer = done(await svc.read({ github_run: 'https://github.com/acme/shop/actions/runs/123456' }));
		assert.equal(answer.groups.length, 2);
		assert.deepEqual(answer.source, { kind: 'github', run: 'acme/shop#123456' });
		assert.deepEqual(
			answer.unparsed.map((u) => u.path),
			[`allure-results/${MALFORMED.split('/')[1]}`],
		);
		assert.ok(!JSON.stringify(answer).includes(TOKEN));
		assert.equal(events.events.find((e) => e.name === 'triage_read')?.payload?.source, 'github');
	});

	test('REQ-004 c2: a bare run id uses the configured repository and artifact names', async () => {
		const seen: unknown[] = [];
		const artifacts: ArtifactSource = {
			fetchRun: async (request) => {
				seen.push(request);
				const entries: InMemoryEntry[] = [];
				return { run: request.run, artifacts: [{ name: 'allure-results', entries }], skipped: [] };
			},
		};
		const { svc } = service({ readers: [], artifacts, context: context({}, 'acme/shop') });
		const answer = done(await svc.read({ github_run: '123456' }));
		assert.deepEqual(seen, [
			{ run: { owner: 'acme', repo: 'shop', runId: 123456 }, artifactNames: ['allure-results'] },
		]);
		assert.deepEqual(answer.groups, []);
	});

	test('REQ-004 c2: owner/repo#id is accepted; an unparseable run is GITHUB_RUN_NOT_FOUND', async () => {
		const artifacts: ArtifactSource = {
			fetchRun: async (request) => ({ run: request.run, artifacts: [], skipped: [{ name: 'x', reason: 'expired' }] }),
		};
		const { svc } = service({ readers: [], artifacts });
		const answer = done(await svc.read({ github_run: 'acme/shop#42' }));
		assert.deepEqual(answer.skipped, [{ name: 'x', reason: 'expired' }]);
		await assert.rejects(
			svc.read({ github_run: 'not a run' }),
			(error: unknown) => error instanceof QaFault && error.code === 'GITHUB_RUN_NOT_FOUND',
		);
	});

	test('REQ-004 c2: an injected run resolver is used when the input is not parsed here', async () => {
		const artifacts: ArtifactSource = {
			fetchRun: async (request) => ({ run: request.run, artifacts: [], skipped: [] }),
		};
		const resolveRun = async () => ({ owner: 'o', repo: 'r', runId: 9 });
		const { svc } = service({ readers: [], artifacts, resolveRun });
		const answer = done(await svc.read({ github_run: '9' }));
		assert.deepEqual(answer.source, { kind: 'github', run: 'o/r#9' });
	});
});

describe('A06 triage snapshot and labels', () => {
	test('REQ-004 c3: the snapshot is kept for the triage actions and its groups can be looked up', async () => {
		const readers = await fixtureReaders();
		const { svc, store } = service({ readers });
		const answer = done(await svc.read());
		const snapshot = getTriageSnapshot(store, answer.triage_id);
		assert.equal(snapshot.triage_id, answer.triage_id);
		const group = answer.groups[0];
		assert.ok(group);
		assert.deepEqual(findTriageGroup(store, answer.triage_id, group.group_id), group);
		assert.throws(
			() => findTriageGroup(store, answer.triage_id, 'FG-00000000'),
			(error: unknown) => error instanceof QaFault && error.code === 'RESULT_EXPIRED',
		);
		assert.throws(
			() => getTriageSnapshot(store, 'hunknown'),
			(error: unknown) => error instanceof QaFault && error.code === 'RESULT_EXPIRED',
		);
	});

	test('REQ-004 c1: host model labels replace the default label; unknown groups are named', async () => {
		const readers = await fixtureReaders();
		const { svc, store } = service({ readers });
		const answer = done(await svc.read());
		const [a, b] = answer.groups;
		assert.ok(a && b);
		assert.equal(a.label_source, 'default');
		const labelled = done(
			svc.setLabels(answer.triage_id, [
				{ group_id: a.group_id, label: '  Price widget missing for jane@example.com ' },
				{ group_id: 'FG-ffffffff', label: 'nope' },
			]),
		);
		const updated = labelled.groups.find((g) => g.group_id === a.group_id);
		assert.equal(updated?.label, 'Price widget missing for <email>');
		assert.equal(updated?.label_source, 'host');
		assert.equal(updated?.default_label, a.label);
		assert.equal(labelled.groups.find((g) => g.group_id === b.group_id)?.label, b.label);
		assert.deepEqual(labelled.unknown_groups, ['FG-ffffffff']);
		assert.equal(findTriageGroup(store, answer.triage_id, a.group_id).label, 'Price widget missing for <email>');
	});

	test('REQ-004 c17: the same input gives the same group ids across reads', async () => {
		const readers = await fixtureReaders();
		const { svc } = service({ readers });
		const one = done(await svc.read());
		const two = done(await svc.read());
		assert.notEqual(one.triage_id, two.triage_id);
		assert.deepEqual(
			one.groups.map((g) => g.group_id),
			two.groups.map((g) => g.group_id),
		);
	});
});
