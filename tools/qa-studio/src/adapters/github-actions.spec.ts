import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';
import { QaFault } from '../domain/errors.ts';
import type { FsStat, ProjectFs } from '../ports/index.ts';
import { AllureResultsReader } from './allure-reader.ts';
import {
	GithubActionsArtifactSource,
	isResultEntryName,
	MAX_ARTIFACT_BYTES,
	MAX_ENTRIES,
	MAX_ENTRY_BYTES,
	parseRemoteRepository,
	parseRunRef,
	readDefaultRepository,
	resolveRunRef,
} from './github-actions.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ZIP = readFileSync(
	join(HERE, '..', '..', 'test', 'fixtures', 'results', 'github', 'artifact-allure-results.zip'),
);
const SOURCE = readFileSync(join(HERE, 'github-actions.ts'), 'utf8');
const TOKEN = 'ghp_TESTTOKENabcdefghijklmnopqrstuvwxyz0123';
const RUN = { owner: 'acme', repo: 'shop', runId: 123456 } as const;
const API = 'https://api.github.com';
const BLOB = 'https://pipelines.actions.githubusercontent.com/blob/zip?sig=abc';

interface Call {
	readonly url: string;
	readonly auth: string | null;
	readonly redirect: string | undefined;
}

type Route = (url: string) => Response | Promise<Response>;

function fakeFetch(route: Route): { fetch: typeof fetch; calls: Call[] } {
	const calls: Call[] = [];
	const fn = (async (input: string | URL | Request, init?: RequestInit) => {
		const url = String(input);
		const headers = new Headers(init?.headers);
		calls.push({ url, auth: headers.get('authorization'), redirect: init?.redirect });
		return route(url);
	}) as typeof fetch;
	return { fetch: fn, calls };
}

const json = (body: unknown, status = 200): Response =>
	new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const artifact = (id: number, name: string, extra: Record<string, unknown> = {}) => ({
	id,
	name,
	size_in_bytes: 1000,
	expired: false,
	archive_download_url: `${API}/repos/acme/shop/actions/artifacts/${id}/zip`,
	...extra,
});

/** A run with the given artifacts; each artifact zip redirects to the blob host, which serves `zips[id]`. */
function runRoutes(artifacts: unknown[], zips: Record<number, Uint8Array>): Route {
	return (url) => {
		if (url.startsWith(`${API}/repos/acme/shop/actions/runs/123456/artifacts`)) {
			return json({ total_count: artifacts.length, artifacts });
		}
		const m = /\/actions\/artifacts\/(\d+)\/zip$/.exec(url);
		if (m) return new Response(null, { status: 302, headers: { location: `${BLOB}&id=${m[1]}` } });
		const b = /[?&]id=(\d+)$/.exec(url);
		if (b && url.startsWith(BLOB)) {
			const zip = zips[Number(b[1])];
			return zip ? new Response(new Uint8Array(zip)) : new Response('missing', { status: 404 });
		}
		return new Response('unexpected', { status: 500 });
	};
}

function source(route: Route, env: Record<string, string | undefined> = { GITHUB_TOKEN: TOKEN }, extra = {}) {
	const fake = fakeFetch(route);
	return { src: new GithubActionsArtifactSource({ fetch: fake.fetch, env, ...extra }), calls: fake.calls };
}

async function fault(promise: Promise<unknown>): Promise<QaFault> {
	try {
		await promise;
	} catch (error) {
		assert.ok(error instanceof QaFault, `expected QaFault, got ${String(error)}`);
		return error;
	}
	assert.fail('expected a fault');
}

function assertNoToken(value: unknown): void {
	const text =
		value instanceof Error
			? JSON.stringify({ m: value.message, s: value.stack, n: (value as QaFault).named, c: String(value.cause) })
			: JSON.stringify(value);
	assert.ok(!text.includes(TOKEN), 'the token appears in the output');
	assert.ok(!text.includes(TOKEN.slice(4, 20)), 'part of the token appears in the output');
}

function fakeFs(files: Record<string, string>): ProjectFs {
	return {
		root: '/project',
		readText: async (path) => {
			const text = files[path];
			if (text === undefined) throw new QaFault('INTERNAL', 'not found', [{ kind: 'path', name: path }]);
			return text;
		},
		readBytes: async () => new Uint8Array(),
		stat: async (path): Promise<FsStat | null> =>
			files[path] === undefined ? null : { kind: 'file', size: files[path].length, mtimeMs: 0 },
		list: async () => [],
		walk: async () => ({ files: [], truncated: false }),
	};
}

describe('AD04 GitHub Actions artifact source', () => {
	test('REQ-004 c2: downloads the run artifact and extracts its results in memory', async () => {
		const { src, calls } = source(runRoutes([artifact(7, 'allure-results')], { 7: ZIP }));
		const result = await src.fetchRun({ run: RUN, artifactNames: [] });
		assert.deepEqual(result.run, RUN);
		assert.deepEqual(result.skipped, []);
		assert.equal(result.artifacts.length, 1);
		const [fetched] = result.artifacts;
		assert.equal(fetched?.name, 'allure-results');
		assert.equal(fetched?.entries.length, 8);
		for (const entry of fetched?.entries ?? []) {
			assert.match(entry.name, /-result\.json$/);
			assert.ok(entry.bytes.length > 0);
		}
		assert.equal(calls[0]?.url, `${API}/repos/acme/shop/actions/runs/123456/artifacts?per_page=100&page=1`);
		assert.equal(calls[1]?.redirect, 'manual');
	});

	test('REQ-004 c2: the extracted entries triage like local results (allure reader reads them)', async () => {
		const { src } = source(runRoutes([artifact(7, 'allure-results')], { 7: ZIP }));
		const result = await src.fetchRun({ run: RUN, artifactNames: ['allure-results'] });
		const outcome = await new AllureResultsReader(fakeFs({})).readEntries(result.artifacts[0]?.entries ?? []);
		assert.equal(outcome.results.length, 7);
		assert.equal(outcome.unparsed.length, 1);
	});

	test('REQ-004 c2: writes nothing (no fs module, no write call in the adapter)', () => {
		assert.doesNotMatch(SOURCE, /from\s+['"](?:node:)?fs(?:\/promises)?['"]/);
		assert.doesNotMatch(SOURCE, /\b(?:writeFile|createWriteStream|mkdir|appendFile|FileWriter)\b/);
	});

	test('REQ-004 c2: keeps only result and report entries; attachments and other files are dropped', async () => {
		const zip = zipSync({
			'a-result.json': new TextEncoder().encode('{}'),
			'a-container.json': new TextEncoder().encode('{}'),
			'b-attachment.json': new TextEncoder().encode('{"secret":1}'),
			'c-attachment.png': new Uint8Array([1, 2, 3]),
			'trace.zip': new Uint8Array([1]),
			'bruno/report.xml': new TextEncoder().encode('<testsuites/>'),
			'bruno/results.json': new TextEncoder().encode('[]'),
			'dir/': new Uint8Array(),
		});
		const { src } = source(runRoutes([artifact(1, 'mixed')], { 1: zip }));
		const result = await src.fetchRun({ run: RUN, artifactNames: [] });
		assert.deepEqual(result.artifacts[0]?.entries.map((e) => e.name).sort(), [
			'a-result.json',
			'bruno/report.xml',
			'bruno/results.json',
		]);
		assert.equal(isResultEntryName('x-attachment.json'), false);
		assert.equal(isResultEntryName('x-result.json'), true);
	});

	test('REQ-004 c2: entry names are never used as paths (a traversal name stays a plain name)', async () => {
		const zip = zipSync({ '../../etc/evil-result.json': new TextEncoder().encode('{}') });
		const { src } = source(runRoutes([artifact(1, 'evil')], { 1: zip }));
		const result = await src.fetchRun({ run: RUN, artifactNames: [] });
		assert.equal(result.artifacts[0]?.entries[0]?.name, '../../etc/evil-result.json');
		assert.doesNotMatch(SOURCE, /from\s+['"](?:node:)?path['"]/);
	});

	test('REQ-004 c2: filters by artifact name and names the requested artifacts absent from the run', async () => {
		const { src, calls } = source(
			runRoutes([artifact(1, 'allure-results'), artifact(2, 'other'), artifact(3, 'old', { expired: true })], {
				1: ZIP,
			}),
		);
		const result = await src.fetchRun({ run: RUN, artifactNames: ['allure-results', 'old', 'nope'] });
		assert.deepEqual(
			result.artifacts.map((a) => a.name),
			['allure-results'],
		);
		assert.deepEqual(result.skipped, [
			{ name: 'old', reason: 'expired' },
			{ name: 'nope', reason: 'not in the run' },
		]);
		assert.ok(!calls.some((c) => c.url.includes('/artifacts/2/')));
	});

	test('REQ-004 c11: reads the token from GITHUB_TOKEN, else GH_TOKEN, and sends it only to api.github.com', async () => {
		for (const env of [{ GITHUB_TOKEN: TOKEN }, { GH_TOKEN: TOKEN }]) {
			const { src, calls } = source(runRoutes([artifact(7, 'allure-results')], { 7: ZIP }), env);
			await src.fetchRun({ run: RUN, artifactNames: [] });
			const api = calls.filter((c) => new URL(c.url).host === 'api.github.com');
			const other = calls.filter((c) => new URL(c.url).host !== 'api.github.com');
			assert.ok(api.length >= 2 && other.length === 1);
			for (const c of api) assert.equal(c.auth, `Bearer ${TOKEN}`);
			for (const c of other) assert.equal(c.auth, null, `token sent to ${new URL(c.url).host}`);
		}
	});

	test('REQ-004 c11: a missing token is GITHUB_AUTH_MISSING naming the run and the variables, with no request', async () => {
		const { src, calls } = source(runRoutes([], {}), { OTHER: 'x' });
		const error = await fault(src.fetchRun({ run: RUN, artifactNames: [] }));
		assert.equal(error.code, 'GITHUB_AUTH_MISSING');
		assert.deepEqual(error.named[0], { kind: 'run', name: 'acme/shop#123456' });
		assert.match(error.message, /GITHUB_TOKEN or GH_TOKEN/);
		assert.equal(calls.length, 0);
	});

	test('REQ-004 c11: a rejected token is GITHUB_AUTH_MISSING and the token is not in the fault', async () => {
		const { src } = source(() => json({ message: `Bad credentials ${TOKEN}` }, 401));
		const error = await fault(src.fetchRun({ run: RUN, artifactNames: [] }));
		assert.equal(error.code, 'GITHUB_AUTH_MISSING');
		assertNoToken(error);
	});

	test('REQ-004 c11: a 404 is GITHUB_RUN_NOT_FOUND naming the run, never the token', async () => {
		const { src } = source(() => json({ message: 'Not Found' }, 404));
		const error = await fault(src.fetchRun({ run: RUN, artifactNames: [] }));
		assert.equal(error.code, 'GITHUB_RUN_NOT_FOUND');
		assert.deepEqual(error.named[0], { kind: 'run', name: 'acme/shop#123456' });
		assertNoToken(error);
		assertNoToken(error.toResult());
	});

	test('REQ-004 c11: rate limit, server error and network error faults name the run, never the token', async () => {
		const routes: Route[] = [
			() => new Response('{}', { status: 403, headers: { 'x-ratelimit-remaining': '0' } }),
			() => new Response('{}', { status: 429 }),
			() => new Response(`boom ${TOKEN}`, { status: 502 }),
			() => {
				throw new Error(`connect failed Authorization: Bearer ${TOKEN}`);
			},
		];
		for (const route of routes) {
			const { src } = source(route);
			const error = await fault(src.fetchRun({ run: RUN, artifactNames: [] }));
			assert.equal(error.named[0]?.name, 'acme/shop#123456');
			assertNoToken(error);
		}
	});

	test('REQ-004 c11: a 429, a 403 with remaining 0, a 500 and a 503 on the listing are UPSTREAM_UNAVAILABLE naming the run', async () => {
		const routes: [Route, string][] = [
			[() => new Response(`slow down ${TOKEN}`, { status: 429 }), 'HTTP 429'],
			[() => new Response('{}', { status: 403, headers: { 'x-ratelimit-remaining': '0' } }), 'HTTP 403'],
			[() => new Response(`boom ${TOKEN}`, { status: 500 }), 'HTTP 500'],
			[() => new Response(`down ${TOKEN}`, { status: 503 }), 'HTTP 503'],
		];
		for (const [route, status] of routes) {
			const { src } = source(route);
			const error = await fault(src.fetchRun({ run: RUN, artifactNames: [] }));
			assert.equal(error.code, 'UPSTREAM_UNAVAILABLE', status);
			assert.deepEqual(error.named, [{ kind: 'run', name: 'acme/shop#123456' }]);
			assert.ok(error.message.includes(status), error.message);
			assertNoToken(error);
			assertNoToken(error.toResult());
		}
	});

	test('REQ-004 c11: a 429, a 403 with remaining 0, a 500 and a 503 on a download are UPSTREAM_UNAVAILABLE naming the run', async () => {
		const answers: Response[] = [
			new Response(`slow down ${TOKEN}`, { status: 429 }),
			new Response('{}', { status: 403, headers: { 'x-ratelimit-remaining': '0' } }),
			new Response(`boom ${TOKEN}`, { status: 500 }),
			new Response(`down ${TOKEN}`, { status: 503 }),
		];
		for (const answer of answers) {
			const { src } = source((url) =>
				url.includes('/runs/') ? json({ total_count: 1, artifacts: [artifact(4, 'r')] }) : answer,
			);
			const error = await fault(src.fetchRun({ run: RUN, artifactNames: [] }));
			assert.equal(error.code, 'UPSTREAM_UNAVAILABLE', String(answer.status));
			assert.deepEqual(error.named, [{ kind: 'run', name: 'acme/shop#123456' }]);
			assertNoToken(error);
			assertNoToken(error.toResult());
		}
	});

	test('REQ-004 c11: the retry hint is a number of seconds from retry-after or x-ratelimit-reset, else absent', async () => {
		const now = 1_700_000_000_000;
		const cases: [Response, RegExp | null][] = [
			[new Response('{}', { status: 429, headers: { 'retry-after': '30' } }), /retry in 30 s/],
			[
				new Response('{}', {
					status: 403,
					headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(now / 1000 + 90) },
				}),
				/retry in 90 s/,
			],
			[new Response('{}', { status: 503, headers: { 'retry-after': `soon ${TOKEN}` } }), null],
			[new Response('{}', { status: 500 }), null],
		];
		for (const [answer, hint] of cases) {
			const { src } = source(() => answer, undefined, { now: () => now });
			const error = await fault(src.fetchRun({ run: RUN, artifactNames: [] }));
			assert.equal(error.code, 'UPSTREAM_UNAVAILABLE');
			if (hint) assert.match(error.message, hint);
			else assert.ok(!error.message.includes('retry in'), error.message);
			assertNoToken(error);
		}
	});

	test('REQ-004 c11: a network error stays INTERNAL naming the run, never the token', async () => {
		const { src } = source(() => {
			throw new Error(`connect failed Authorization: Bearer ${TOKEN}`);
		});
		const error = await fault(src.fetchRun({ run: RUN, artifactNames: [] }));
		assert.equal(error.code, 'INTERNAL');
		assert.deepEqual(error.named, [{ kind: 'run', name: 'acme/shop#123456' }]);
		assertNoToken(error);
	});

	test('REQ-004 c11: an artifact name that echoes the token is masked in the result', async () => {
		const { src } = source(runRoutes([artifact(9, `leak-${TOKEN}`, { expired: true })], {}));
		const result = await src.fetchRun({ run: RUN, artifactNames: [] });
		assert.equal(result.skipped.length, 1);
		assertNoToken(result);
	});

	test('REQ-004 c11: a redirect to a non-https URL is refused and the token never leaves api.github.com', async () => {
		const { src, calls } = source((url) => {
			if (url.includes('/runs/')) return json({ total_count: 1, artifacts: [artifact(4, 'r')] });
			return new Response(null, { status: 302, headers: { location: 'http://evil.example/zip' } });
		});
		const result = await src.fetchRun({ run: RUN, artifactNames: [] });
		assert.deepEqual(result.skipped, [{ name: 'r', reason: 'download failed (redirect not allowed)' }]);
		assert.ok(!calls.some((c) => c.url.startsWith('http://')));
		assertNoToken(result);
	});
});

describe('AD04 caps (design §7: 50 MB per artifact, 10 MB per entry, 20,000 entries)', () => {
	test('REQ-004 c2: the default caps are the design values', () => {
		assert.equal(MAX_ARTIFACT_BYTES, 50 * 1024 * 1024);
		assert.equal(MAX_ENTRY_BYTES, 10 * 1024 * 1024);
		assert.equal(MAX_ENTRIES, 20_000);
	});

	test('REQ-004 c2: an artifact the API reports over 50 MB is skipped without download', async () => {
		const { src, calls } = source(runRoutes([artifact(5, 'big', { size_in_bytes: MAX_ARTIFACT_BYTES + 1 })], {}));
		const result = await src.fetchRun({ run: RUN, artifactNames: [] });
		assert.deepEqual(result.skipped, [{ name: 'big', reason: 'over the 50 MB artifact cap' }]);
		assert.equal(calls.length, 1);
	});

	test('REQ-004 c2: a download body over the artifact cap is cut off and skipped', async () => {
		const big = new Uint8Array(4096);
		const { src } = source(runRoutes([artifact(6, 'liar', { size_in_bytes: 10 })], { 6: big }), undefined, {
			maxArtifactBytes: 1024,
		});
		const result = await src.fetchRun({ run: RUN, artifactNames: [] });
		assert.deepEqual(result.skipped, [{ name: 'liar', reason: 'over the 1 KB artifact cap' }]);
	});

	test('REQ-004 c2: an entry over 10 MB (zip bomb) skips the artifact', async () => {
		const zip = zipSync({ 'bomb-result.json': new Uint8Array(MAX_ENTRY_BYTES + 1) }, { level: 9 });
		assert.ok(zip.length < 100_000);
		const { src } = source(runRoutes([artifact(8, 'bomb')], { 8: zip }));
		const result = await src.fetchRun({ run: RUN, artifactNames: [] });
		assert.deepEqual(result.skipped, [{ name: 'bomb', reason: 'an entry is over the 10 MB entry cap' }]);
		assert.equal(result.artifacts.length, 0);
	});

	test('REQ-004 c2: more than 20,000 entries skips the artifact', async () => {
		const files: Record<string, Uint8Array> = {};
		for (let i = 0; i <= MAX_ENTRIES; i += 1) files[`f${i}.txt`] = new Uint8Array();
		const { src } = source(runRoutes([artifact(3, 'many')], { 3: zipSync(files, { level: 0 }) }));
		const result = await src.fetchRun({ run: RUN, artifactNames: [] });
		assert.deepEqual(result.skipped, [{ name: 'many', reason: 'over the 20000 entries cap' }]);
	});

	test('REQ-004 c7: a corrupt zip is skipped by name and the other artifacts are kept', async () => {
		const { src } = source(
			runRoutes([artifact(1, 'bad'), artifact(2, 'good')], { 1: new Uint8Array([1, 2, 3, 4]), 2: ZIP }),
		);
		const result = await src.fetchRun({ run: RUN, artifactNames: [] });
		assert.deepEqual(result.skipped, [{ name: 'bad', reason: 'invalid zip' }]);
		assert.deepEqual(
			result.artifacts.map((a) => a.name),
			['good'],
		);
	});
});

describe('AD04 run reference', () => {
	const DEFAULT = { owner: 'acme', repo: 'shop' };

	test('REQ-004 c2: parses a run URL, owner/repo#id, and a bare id with the default repository', () => {
		assert.deepEqual(parseRunRef('https://github.com/acme/shop/actions/runs/123456'), RUN);
		assert.deepEqual(parseRunRef('https://github.com/acme/shop/actions/runs/123456/job/9?pr=1'), RUN);
		assert.deepEqual(parseRunRef('https://github.com/acme/shop/actions/runs/123456/attempts/2'), RUN);
		assert.deepEqual(parseRunRef('acme/shop#123456'), RUN);
		assert.deepEqual(parseRunRef('123456', DEFAULT), RUN);
		assert.deepEqual(parseRunRef('#123456', DEFAULT), RUN);
		assert.equal(parseRunRef('123456'), null);
		assert.equal(parseRunRef('https://evil.example/acme/shop/actions/runs/1'), null);
		assert.equal(parseRunRef('acme/../x#1'), null);
		assert.equal(parseRunRef('acme/shop#abc'), null);
	});

	test('REQ-004 c2: reads the default repository from the origin remote', async () => {
		const config = (url: string) =>
			`[core]\n\tbare = false\n[remote "upstream"]\n\turl = git@github.com:other/x.git\n[remote "origin"]\n\turl = ${url}\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n`;
		for (const url of [
			'git@github.com:acme/shop.git',
			'https://github.com/acme/shop.git',
			'https://user:secret@github.com/acme/shop',
			'ssh://git@github.com/acme/shop.git',
		]) {
			assert.deepEqual(await readDefaultRepository(fakeFs({ '.git/config': config(url) })), DEFAULT, url);
		}
		assert.equal(await readDefaultRepository(fakeFs({})), null);
		assert.equal(await readDefaultRepository(fakeFs({ '.git/config': config('https://gitlab.com/a/b') })), null);
		assert.deepEqual(parseRemoteRepository('git@github.com:acme/shop'), DEFAULT);
		assert.equal(parseRemoteRepository('git@github.com:acme/../shop.git'), null);
	});

	test('REQ-004 c2: resolveRunRef uses the origin default, and an unusable reference is GITHUB_RUN_NOT_FOUND', async () => {
		const fs = fakeFs({ '.git/config': '[remote "origin"]\n\turl = git@github.com:acme/shop.git\n' });
		assert.deepEqual(await resolveRunRef('123456', fs), RUN);
		const error = await fault(resolveRunRef('123456', fakeFs({})));
		assert.equal(error.code, 'GITHUB_RUN_NOT_FOUND');
		assert.deepEqual(error.named[0], { kind: 'run', name: '123456' });
	});
});
