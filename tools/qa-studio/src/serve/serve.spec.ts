/** TASK-080: `serve` app over real HTTP on 127.0.0.1 (design §3.4, ADR-008; REQ-006 c3, c4, c7). */
import 'reflect-metadata';

import assert from 'node:assert/strict';
import {
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
	writeFileSync,
} from 'node:fs';
import { request } from 'node:http';
import { networkInterfaces, tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';

import { serveHostCspFor } from '../../ui/serve-host/csp.ts';
import { QaRefusal } from '../domain/errors.ts';
import { QA_STUDIO_VIEWS } from '../mcp/mcp-app.util.ts';
import { DEFAULT_SERVE_PORT, type ServeHandle, startServe } from './serve.ts';
import { escapeHtml } from './text-views.controller.ts';

const FIXTURE = realpathSync(fileURLToPath(new URL('../../test/fixtures/project', import.meta.url)));
const RESULTS = realpathSync(fileURLToPath(new URL('../../test/fixtures/results', import.meta.url)));
const KIT_CHECKOUT = realpathSync(fileURLToPath(new URL('../../../..', import.meta.url)));
const REAL_DIST_UI = fileURLToPath(new URL('../../dist/ui', import.meta.url));
/** The views `serve` requires (the same list serve.ts loads), in its order. */
const VIEW_FILES: readonly string[] = QA_STUDIO_VIEWS.map((view) => `${view}.html`);
/** A view `serve` hashes when built but does not require (P3); the fake dist builds it too. */
const OPTIONAL_VIEW_FILE = 'triage.html';

/**
 * The view files whose scripts the served CSP must allow, in the order serve.ts hashes them: the required views, then
 * every other view built in `dir` (top-level `*.html`), so a newly built view is never silently left out.
 */
const builtViewFiles = (dir: string): string[] => [
	...VIEW_FILES,
	...readdirSync(dir)
		.filter((f) => f.endsWith('.html') && !VIEW_FILES.includes(f))
		.sort(),
];
const HOST_FILE = join('serve-host', 'index.html');

const STORY = [
	'# Story',
	'',
	'## Acceptance criteria',
	'',
	'- The user can log in with email and password.',
	'- The page loads fast.',
	'- The order total is shown.',
].join('\n');

const realDistBuilt = (): boolean => [HOST_FILE, ...VIEW_FILES].every((f) => existsSync(join(REAL_DIST_UI, f)));

/** A fake `dist/ui` with inline scripts, for when the real views are not built, or to drop files on purpose. */
function fakeDist(root: string, files: readonly string[]): string {
	const dir = join(root, 'dist-ui');
	mkdirSync(join(dir, 'serve-host'), { recursive: true });
	for (const f of files) {
		writeFileSync(
			join(dir, f),
			`<!doctype html><html><body><script>window.v=${JSON.stringify(f)}</script></body></html>`,
		);
	}
	return dir;
}

interface HttpReply {
	readonly status: number;
	readonly headers: Record<string, string | string[] | undefined>;
	readonly body: string;
}

function http(
	url: string,
	options: { method?: string; headers?: Record<string, string>; body?: string } = {},
): Promise<HttpReply> {
	return new Promise((resolve, reject) => {
		const req = request(url, { method: options.method ?? 'GET', headers: options.headers ?? {} }, (res) => {
			let body = '';
			res.setEncoding('utf8');
			res.on('data', (chunk: string) => {
				body += chunk;
			});
			res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }));
		});
		req.on('error', reject);
		if (options.body !== undefined) req.write(options.body);
		req.end();
	});
}

const nonLoopbackIpv4 = (): string | undefined => {
	for (const list of Object.values(networkInterfaces())) {
		for (const nic of list ?? []) if (nic.family === 'IPv4' && !nic.internal) return nic.address;
	}
	return undefined;
};

describe('startServe: loopback only (REQ-006 c4)', () => {
	for (const host of ['0.0.0.0', '::', '192.168.1.10', 'example.com']) {
		test(`REQ-006 c4: --host ${host} is refused before listening`, async () => {
			const logs: string[] = [];
			await assert.rejects(
				startServe({ host, port: 0, kitCheckout: KIT_CHECKOUT, env: {}, logSink: (l) => logs.push(l) }),
				(error: unknown) => {
					assert.ok(error instanceof QaRefusal);
					assert.equal(error.code, 'HOST_NOT_ALLOWED');
					assert.match(error.message, /loopback/);
					assert.match(error.message, /127\.0\.0\.1/);
					assert.ok(error.message.includes(host));
					return true;
				},
			);
			assert.ok(!logs.some((l) => l.includes('listening')), 'nothing may listen');
		});
	}

	test('REQ-006 c4: the default port is 3013', () => {
		assert.equal(DEFAULT_SERVE_PORT, 3013);
	});

	for (const host of ['127.0.0.1', 'localhost', '::1']) {
		test(`REQ-006 c4: --host ${host} is accepted and the listen address is 127.0.0.1`, async () => {
			const handle = await startServe({ host, port: 0, kitCheckout: KIT_CHECKOUT, env: {}, logSink: () => {} });
			try {
				const url = new URL(handle.url);
				assert.equal(url.hostname, '127.0.0.1');
				assert.notEqual(url.port, '');
				assert.equal(url.pathname, '/');
			} finally {
				await handle.close();
			}
		});
	}
});

describe('serve app over HTTP (REQ-006 c3, c4, c7)', () => {
	let handle: ServeHandle;
	let base: string;
	let distUiDir: string;
	let tmp: string;
	const logs: string[] = [];

	before(async () => {
		tmp = mkdtempSync(join(tmpdir(), 'qa-serve-'));
		// Prefer the real build; fall back to a fake dist with inline scripts when the views are not built.
		distUiDir = realDistBuilt() ? REAL_DIST_UI : fakeDist(tmp, [HOST_FILE, ...VIEW_FILES, OPTIONAL_VIEW_FILE]);
		handle = await startServe({
			port: 0,
			kitCheckout: KIT_CHECKOUT,
			env: { QA_STUDIO_PROJECT_ROOT: FIXTURE },
			distUiDir,
			logSink: (l) => logs.push(l),
		});
		base = handle.url.replace(/\/$/, '');
	});

	after(async () => {
		await handle?.close();
		rmSync(tmp, { recursive: true, force: true });
	});

	test('REQ-006 c4: the listening URL is logged to the log sink (stderr), with 127.0.0.1', () => {
		assert.ok(logs.some((l) => l.includes(handle.url)));
	});

	test('REQ-006 c4: a non-loopback interface of this machine does not answer', async (t) => {
		const ip = nonLoopbackIpv4();
		if (ip === undefined) return t.skip('no non-loopback IPv4 interface');
		const port = new URL(handle.url).port;
		await assert.rejects(http(`http://${ip}:${port}/text/coverage`), /ECONNREFUSED|EHOSTUNREACH|ENETUNREACH/);
	});

	for (const [method, path] of [
		['GET', '/'],
		['POST', '/mcp'],
		['GET', '/text/coverage'],
	] as const) {
		test(`REQ-006 c4: a foreign Host header gets 403 on ${method} ${path}`, async () => {
			const reply = await http(`${base}${path}`, {
				method,
				headers: {
					host: 'evil.example',
					'content-type': 'application/json',
					accept: 'application/json, text/event-stream',
				},
				...(method === 'POST' ? { body: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' } : {}),
			});
			assert.equal(reply.status, 403);
			assert.ok(!reply.body.includes('evil.example'));
		});
	}

	test('REQ-006 c4: a foreign Origin gets 403 on /', async () => {
		const reply = await http(`${base}/`, { headers: { origin: 'http://evil.example' } });
		assert.equal(reply.status, 403);
	});

	test(`REQ-006 c3: the bridge host page is served at / with its CSP (real dist/ui when built, else a fake dist)`, async () => {
		const reply = await http(`${base}/`);
		assert.equal(reply.status, 200);
		assert.match(String(reply.headers['content-type']), /text\/html/);
		const hostHtml = readFileSync(join(distUiDir, HOST_FILE), 'utf-8');
		assert.equal(reply.body, hostHtml);
		const views = builtViewFiles(distUiDir).map((f) => readFileSync(join(distUiDir, f), 'utf-8'));
		assert.equal(reply.headers['content-security-policy'], await serveHostCspFor([hostHtml, ...views]));
		assert.equal(reply.headers['x-content-type-options'], 'nosniff');
	});

	test('REQ-006 c7: /text/<view> is served for every view', async () => {
		for (const view of ['testability', 'cases', 'coverage', 'triage']) {
			const reply = await http(`${base}/text/${view}`);
			assert.equal(reply.status, 200, view);
			assert.match(reply.body, /<pre>/);
			assert.doesNotMatch(reply.body, /<script/i);
		}
		const coverage = await http(`${base}/text/coverage`);
		assert.match(coverage.body, /Coverage: /);
		assert.match(coverage.body, /counts: approved \d+/);
	});

	test('REQ-006 c7: after qa_review_testability over /mcp, /text/testability shows that summary', async () => {
		const before = await http(`${base}/text/testability`);
		assert.match(before.body, /No testability review in this process yet/);

		const client = new Client({ name: 'serve-spec', version: '0' });
		await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`)));
		let text: string;
		try {
			const result = await client.callTool({ name: 'qa_review_testability', arguments: { text: STORY } });
			assert.notEqual(result.isError, true);
			text = ((result.content as { text?: string }[])[0]?.text ?? '').split('\n')[1] ?? '';
		} finally {
			await client.close();
		}
		assert.match(text, /^Testability: 3 criteria to judge/);

		const afterCall = await http(`${base}/text/testability`);
		assert.equal(afterCall.status, 200);
		assert.match(afterCall.body, /Testability: 3 criteria to judge/);
		assert.match(afterCall.body, /AC-1/);
		assert.doesNotMatch(afterCall.body, /No testability review/);
	});

	test('REQ-006 c4: close() stops the listener', async () => {
		const other = await startServe({ port: 0, kitCheckout: KIT_CHECKOUT, env: {}, distUiDir, logSink: () => {} });
		await other.close();
		await assert.rejects(http(`${other.url}text/triage`), /ECONNREFUSED/);
	});
});

describe('serve /text/triage recomputed from disk (REQ-006 c7)', () => {
	let tmp: string;

	before(() => {
		tmp = realpathSync(mkdtempSync(join(tmpdir(), 'qa-serve-triage-')));
	});

	after(() => {
		rmSync(tmp, { recursive: true, force: true });
	});

	/** A temp copy of the fixture project with the results fixtures, optionally listed in results_locations. */
	const projectCopy = (name: string, configured: boolean): string => {
		const root = join(tmp, name);
		cpSync(FIXTURE, root, { recursive: true });
		cpSync(join(RESULTS, 'allure-results'), join(root, 'allure-results'), { recursive: true });
		cpSync(join(RESULTS, 'bruno'), join(root, 'bruno'), { recursive: true });
		if (configured) {
			const config = join(root, 'qa', 'qa-studio.yaml');
			writeFileSync(
				config,
				`${readFileSync(config, 'utf8')}\nresults_locations:\n  playwright_allure: [allure-results]\n  bruno: [bruno]\n`,
			);
		}
		return root;
	};

	const textTriage = async (root: string): Promise<HttpReply> => {
		const handle = await startServe({
			port: 0,
			kitCheckout: KIT_CHECKOUT,
			env: { QA_STUDIO_PROJECT_ROOT: root },
			distUiDir: fakeDist(join(tmp, `${root.split('/').pop()}-dist`), [HOST_FILE, ...VIEW_FILES]),
			logSink: () => {},
		});
		try {
			return await http(`${handle.url}text/triage`);
		} finally {
			await handle.close();
		}
	};

	test('REQ-006 c7: with results_locations configured, /text/triage shows the failure groups, script-free', async () => {
		const reply = await textTriage(projectCopy('configured', true));
		assert.equal(reply.status, 200);
		assert.doesNotMatch(reply.body, /<script/i);
		assert.match(String(reply.headers['content-security-policy']), /default-src 'none'/);
		assert.match(reply.body, /Triage [^:]+: \d+ failure groups? from \d+ failed results?/);
		assert.match(reply.body, /\n- FG-[0-9a-f]{8} [^\n]+: /, 'a group label line');
		assert.match(reply.body, /- counts: \d+ results? read/);
		assert.doesNotMatch(reply.body, /not available yet/);
	});

	test('REQ-006 c7: with no results location configured, /text/triage shows the results note', async () => {
		const reply = await textTriage(projectCopy('unconfigured', false));
		assert.equal(reply.status, 200);
		assert.doesNotMatch(reply.body, /<script/i);
		assert.match(reply.body, /- results_note: [^\n]*results_locations/);
	});
});

describe('serve /text/triage reuses the latest triage (REQ-006 c7, TL sess-qa-studio-329)', () => {
	let tmp: string;
	let handle: ServeHandle;
	let base: string;

	before(async () => {
		tmp = realpathSync(mkdtempSync(join(tmpdir(), 'qa-serve-reuse-')));
		const root = join(tmp, 'project');
		cpSync(FIXTURE, root, { recursive: true });
		cpSync(join(RESULTS, 'allure-results'), join(root, 'allure-results'), { recursive: true });
		cpSync(join(RESULTS, 'bruno'), join(root, 'bruno'), { recursive: true });
		const config = join(root, 'qa', 'qa-studio.yaml');
		writeFileSync(
			config,
			`${readFileSync(config, 'utf8')}\nresults_locations:\n  playwright_allure: [allure-results]\n  bruno: [bruno]\n`,
		);
		handle = await startServe({
			port: 0,
			kitCheckout: KIT_CHECKOUT,
			env: { QA_STUDIO_PROJECT_ROOT: root },
			distUiDir: fakeDist(tmp, [HOST_FILE, ...VIEW_FILES]),
			logSink: () => {},
		});
		base = handle.url.replace(/\/$/, '');
	});

	after(async () => {
		await handle?.close();
		rmSync(tmp, { recursive: true, force: true });
	});

	/** The triage id of the `Triage <id>: ...` title line (one id = one stored snapshot). */
	const triageIdOf = (body: string): string => {
		const match = /\nTriage ([a-z]+): /.exec(body);
		assert.ok(match, `a triage title in ${body.slice(0, 300)}`);
		return match[1] as string;
	};

	test('REQ-006 c7: loading /text/triage N times stores at most one triage snapshot (same triage id, read_at shown)', async () => {
		const bodies: string[] = [];
		for (let i = 0; i < 4; i++) {
			const reply = await http(`${base}/text/triage`);
			assert.equal(reply.status, 200);
			assert.doesNotMatch(reply.body, /<script/i);
			bodies.push(reply.body);
		}
		assert.equal(new Set(bodies.map(triageIdOf)).size, 1, 'every load shows the one snapshot read');
		assert.equal(new Set(bodies).size, 1);
		assert.match(bodies[0] as string, /\nRead at \d{4}-\d{2}-\d{2}T[\d:.]+Z; /);
	});

	test('REQ-006 c7: /text/triage?refresh=1 stores one new snapshot, then later loads reuse it', async () => {
		const shown = triageIdOf((await http(`${base}/text/triage`)).body);
		const refreshed = triageIdOf((await http(`${base}/text/triage?refresh=1`)).body);
		assert.notEqual(refreshed, shown);
		assert.equal(triageIdOf((await http(`${base}/text/triage`)).body), refreshed);
	});

	test('REQ-006 c7: after a qa_triage call over /mcp, /text/triage shows that result and its groups', async () => {
		const client = new Client({ name: 'serve-spec', version: '0' });
		await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`)));
		let title: string;
		try {
			const result = await client.callTool({ name: 'qa_triage', arguments: { source: { paths: ['bruno'] } } });
			assert.notEqual(result.isError, true);
			title = ((result.content as { text?: string }[])[0]?.text ?? '').split('\n')[1] ?? '';
		} finally {
			await client.close();
		}
		const id = /^Triage ([a-z]+): /.exec(title)?.[1];
		assert.ok(id, title);
		const page = await http(`${base}/text/triage`);
		assert.equal(triageIdOf(page.body), id);
		assert.ok(page.body.includes(escapeHtml(title)), 'the tool title');
		assert.match(page.body, /\n- FG-[0-9a-f]{8} [^\n]+: /, 'a group label line');
		assert.match(page.body, /\nRead at /);
	});
});

describe('serve app when the views are not built (REQ-006 c3, c7)', () => {
	for (const [label, files] of [
		['the host page is missing', VIEW_FILES],
		['a view is missing', [HOST_FILE, ...VIEW_FILES.slice(0, -1), OPTIONAL_VIEW_FILE]],
	] as const) {
		test(`REQ-006 c7: when ${label}, / answers a "run pnpm build" page linking /text, never a 500`, async () => {
			const tmp = mkdtempSync(join(tmpdir(), 'qa-serve-nobuild-'));
			const handle = await startServe({
				port: 0,
				kitCheckout: KIT_CHECKOUT,
				env: { QA_STUDIO_PROJECT_ROOT: FIXTURE },
				distUiDir: fakeDist(tmp, files),
				logSink: () => {},
			});
			try {
				const reply = await http(handle.url);
				assert.equal(reply.status, 200);
				assert.match(reply.body, /pnpm -C tools\/qa-studio build/);
				assert.match(reply.body, /href="\/text\/coverage"/);
				assert.doesNotMatch(reply.body, /<script/i);
				assert.match(String(reply.headers['content-security-policy']), /default-src 'none'/);
				assert.doesNotMatch(String(reply.headers['content-security-policy']), /script-src/);
				const text = await http(`${handle.url}text/coverage`);
				assert.equal(text.status, 200);
			} finally {
				await handle.close();
				rmSync(tmp, { recursive: true, force: true });
			}
		});
	}
});
