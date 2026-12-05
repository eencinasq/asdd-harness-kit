/**
 * TASK-085: `qa-studio serve` end to end over HTTP (REQ-006 c3, c4, c7; design §3.4; ADR-008).
 *
 * Starts the REAL server as a process (`node bin/qa-studio.mjs serve --port 0 --project <temp copy of
 * test/fixtures/project>`, the built `dist/cli.js`), reads its URL from stdout, then checks:
 * - only `127.0.0.1` listens on the port (`lsof` when available, and a connection to every non-loopback IPv4 address
 *   of this machine is refused);
 * - a foreign Host (`evil.example`) and a foreign Origin get 403;
 * - `/text/coverage` is script-free and its text equals the `qa_coverage` text summary that a Streamable HTTP MCP client
 *   gets from `/mcp` of the same server;
 * - `/` serves the bridge host page (`serve-frame`) with a CSP header.
 * An optional headless Chromium test (skipped when Chromium is not installed) runs the Coverage view through the bridge
 * and waits for `coverage-row` inside the iframe. The server is stopped in `after()` and the port must be free again.
 *
 * The child gets only PATH and HOME, so no credential of this environment is in reach of the redactor (REQ-006 c6).
 */
import assert from 'node:assert/strict';
import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { connect } from 'node:net';
import { networkInterfaces, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';

const PACKAGE_ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const BIN = join(PACKAGE_ROOT, 'bin/qa-studio.mjs');
const FIXTURE_PROJECT = join(PACKAGE_ROOT, 'test/fixtures/project');
const START_TIMEOUT_MS = 30_000;

let root = '';
let server: ChildProcess | undefined;
let baseUrl = '';
let port = 0;
let stderr = '';

/** Resolves with the first stdout line (the URL `serve` prints once it listens). */
function startServe(projectRoot: string): Promise<string> {
	const env: Record<string, string> = {};
	for (const key of ['PATH', 'HOME']) {
		const value = process.env[key];
		if (value !== undefined) env[key] = value;
	}
	const child = spawn(process.execPath, [BIN, 'serve', '--port', '0', '--project', projectRoot], {
		cwd: tmpdir(),
		env,
		stdio: ['ignore', 'pipe', 'pipe'],
	});
	server = child;
	child.stderr?.setEncoding('utf8').on('data', (chunk: string) => {
		stderr += chunk;
	});
	return new Promise((resolveUrl, reject) => {
		let stdout = '';
		const timer = setTimeout(
			() => reject(new Error(`serve printed no URL within ${START_TIMEOUT_MS} ms; stderr:\n${stderr}`)),
			START_TIMEOUT_MS,
		);
		child.stdout?.setEncoding('utf8').on('data', (chunk: string) => {
			stdout += chunk;
			const newline = stdout.indexOf('\n');
			if (newline < 0) return;
			clearTimeout(timer);
			resolveUrl(stdout.slice(0, newline).trim());
		});
		child.once('exit', (code) => {
			clearTimeout(timer);
			reject(new Error(`serve exited with ${code} before printing its URL; stderr:\n${stderr}`));
		});
	});
}

/** Sends SIGTERM and waits for the exit (SIGKILL after 10 s). */
async function stopServe(): Promise<number | null> {
	const child = server;
	if (child === undefined || child.exitCode !== null) return child?.exitCode ?? null;
	const exited = new Promise<number | null>((done) => child.once('exit', (code) => done(code)));
	child.kill('SIGTERM');
	const killer = setTimeout(() => child.kill('SIGKILL'), 10_000);
	const code = await exited;
	clearTimeout(killer);
	return code;
}

/** Connects to `host:port`; resolves `connected`, or the error code (e.g. `ECONNREFUSED`). */
function probe(host: string, probePort: number): Promise<string> {
	return new Promise((done) => {
		const socket = connect({ host, port: probePort, timeout: 3_000 });
		socket.once('connect', () => {
			socket.destroy();
			done('connected');
		});
		socket.once('timeout', () => {
			socket.destroy();
			done('ETIMEDOUT');
		});
		socket.once('error', (error: NodeJS.ErrnoException) => done(error.code ?? error.message));
	});
}

/** The LISTEN sockets on the port as `lsof` names them (`127.0.0.1:PORT`), or undefined when lsof is unavailable. */
function lsofListeners(probePort: number): string[] | undefined {
	try {
		const out = execFileSync('lsof', ['-nP', `-iTCP:${probePort}`, '-sTCP:LISTEN', '-Fn'], { encoding: 'utf8' });
		return out
			.split('\n')
			.filter((line) => line.startsWith('n'))
			.map((line) => line.slice(1));
	} catch (error) {
		// lsof exits 1 with no output when nothing matches; ENOENT when it is not installed.
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
		const status = (error as { status?: number }).status;
		return status === 1 ? [] : undefined;
	}
}

const nonLoopbackIpv4 = (): string[] =>
	Object.values(networkInterfaces())
		.flatMap((entries) => entries ?? [])
		.filter((entry) => entry.family === 'IPv4' && !entry.internal)
		.map((entry) => entry.address);

const unescapeHtml = (html: string): string =>
	html
		.replaceAll('&lt;', '<')
		.replaceAll('&gt;', '>')
		.replaceAll('&quot;', '"')
		.replaceAll('&#39;', "'")
		.replaceAll('&amp;', '&');

/** The text of the single `<pre>` of a `/text/<view>` page. */
const preText = (html: string): string => {
	const match = /<pre>([\s\S]*)<\/pre>/.exec(html);
	assert.ok(match, 'the text view has a <pre>');
	return unescapeHtml(match[1] as string);
};

before(async () => {
	root = realpathSync(mkdtempSync(join(tmpdir(), 'qa-studio-e2e-serve-')));
	cpSync(FIXTURE_PROJECT, root, { recursive: true });
	baseUrl = await startServe(root);
	port = Number(new URL(baseUrl).port);
});

after(async () => {
	const code = await stopServe();
	rmSync(root, { recursive: true, force: true });
	assert.equal(code, 0, `serve exits 0 on SIGTERM; stderr:\n${stderr}`);
	assert.equal(await probe('127.0.0.1', port), 'ECONNREFUSED', 'no listener is left on the port');
	const left = lsofListeners(port);
	if (left !== undefined) assert.deepEqual(left, [], 'lsof shows no listener left');
});

test('REQ-006 c3, c4: serve prints its loopback URL and only 127.0.0.1 listens on the port', async () => {
	assert.match(baseUrl, /^http:\/\/127\.0\.0\.1:\d+\/$/);
	assert.ok(port > 0);
	assert.equal(await probe('127.0.0.1', port), 'connected');

	const listeners = lsofListeners(port);
	if (listeners !== undefined) assert.deepEqual(listeners, [`127.0.0.1:${port}`], 'lsof: one listener, on 127.0.0.1');

	for (const address of nonLoopbackIpv4()) {
		assert.notEqual(await probe(address, port), 'connected', `${address}:${port} must not accept a connection`);
	}
	assert.notEqual(await probe('::1', port), 'connected', 'IPv6 loopback is not bound either');
});

test('REQ-006 c4: a foreign Host or a foreign Origin gets a bare 403 on every route', async () => {
	for (const path of ['/', '/text/coverage', '/mcp']) {
		const url = new URL(path, baseUrl);
		// fetch() does not let the Host header be overridden, so the request goes over a raw socket.
		const hostStatus = await rawStatus(url.pathname, { Host: 'evil.example' });
		assert.equal(hostStatus.status, 403, `Host evil.example on ${path}`);
		assert.doesNotMatch(hostStatus.body, /evil\.example/, 'the refusal does not echo the header');

		const origin = await fetch(url, { headers: { Origin: 'http://evil.example' } });
		assert.equal(origin.status, 403, `foreign Origin on ${path}`);
		const otherPort = await fetch(url, { headers: { Origin: `http://127.0.0.1:${port + 1}` } });
		assert.equal(otherPort.status, 403, `another loopback port as Origin on ${path}`);
	}
	const own = await fetch(new URL('/text/coverage', baseUrl), { headers: { Origin: `http://127.0.0.1:${port}` } });
	assert.equal(own.status, 200, 'the page origin itself passes');
});

/** One HTTP/1.1 GET with the given headers over a raw socket (lets Host be set). */
function rawStatus(path: string, headers: Record<string, string>): Promise<{ status: number; body: string }> {
	return new Promise((done, reject) => {
		const socket = connect({ host: '127.0.0.1', port });
		let data = '';
		socket.setEncoding('utf8');
		socket.on('data', (chunk: string) => {
			data += chunk;
		});
		socket.once('error', reject);
		socket.once('end', () => {
			const status = Number(/^HTTP\/1\.1 (\d{3})/.exec(data)?.[1] ?? Number.NaN);
			done({ status, body: data.slice(data.indexOf('\r\n\r\n') + 4) });
		});
		const lines = [`GET ${path} HTTP/1.1`, ...Object.entries(headers).map(([k, v]) => `${k}: ${v}`)];
		socket.write(`${lines.join('\r\n')}\r\nConnection: close\r\n\r\n`);
	});
}

test('REQ-006 c7, c3: /text/coverage is script-free and equals the qa_coverage text summary from /mcp', async () => {
	const response = await fetch(new URL('/text/coverage', baseUrl));
	assert.equal(response.status, 200);
	assert.match(response.headers.get('content-type') ?? '', /^text\/html/);
	const csp = response.headers.get('content-security-policy') ?? '';
	assert.match(csp, /default-src 'none'/);
	assert.doesNotMatch(csp, /script-src/);
	const html = await response.text();
	assert.doesNotMatch(html, /<script/i);
	const pageText = preText(html);

	const client = new Client({ name: 'qa-studio-e2e-serve', version: '0' });
	await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', baseUrl)));
	try {
		const result = (await client.callTool({ name: 'qa_coverage', arguments: {} })) as {
			content: { type: string; text?: string }[];
			isError?: boolean;
		};
		assert.notEqual(result.isError, true);
		const first = result.content[0];
		assert.equal(first?.type, 'text');
		const toolText = first.text ?? '';
		assert.equal(pageText, toolText.trimEnd(), 'the text view shows the same summary as the tool');
	} finally {
		await client.close();
	}
	assert.match(pageText, /^Project root: /);
	assert.match(pageText, /Coverage: 5 cases, 1 gap, 1 orphan, 1 invalid file\./);
	assert.match(pageText, /gap PROJ-142 TC-004/);
});

test('REQ-006 c3: / serves the bridge host page with its CSP', async () => {
	const response = await fetch(baseUrl);
	assert.equal(response.status, 200);
	assert.match(response.headers.get('content-type') ?? '', /^text\/html/);
	const csp = response.headers.get('content-security-policy') ?? '';
	assert.match(csp, /default-src 'none'/);
	assert.match(csp, /script-src /);
	assert.match(csp, /connect-src 'self'/);
	assert.match(csp, /frame-ancestors 'none'/);
	const html = await response.text();
	assert.match(html, /data-testid="serve-frame"/);
	assert.match(html, /data-testid="serve-run-btn"/);
	assert.doesNotMatch(html, /data-testid="serve-not-built"/);
});

/** Chromium from the installed `playwright` package, or the reason it cannot run here. */
async function chromiumOrSkip(): Promise<{ launch: () => Promise<import('playwright').Browser> } | string> {
	try {
		const { chromium } = await import('playwright');
		const executable = chromium.executablePath();
		if (!existsSync(executable)) return `Chromium is not installed (${executable})`;
		return { launch: () => chromium.launch({ headless: true }) };
	} catch (error) {
		return `playwright is unavailable: ${error instanceof Error ? error.message : String(error)}`;
	}
}

const chromium = await chromiumOrSkip();

test('REQ-006 c3: in a browser, the Coverage view renders coverage rows through the serve bridge', {
	skip: typeof chromium === 'string' ? chromium : false,
	timeout: 60_000,
}, async () => {
	if (typeof chromium === 'string') return;
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage();
		const pageErrors: string[] = [];
		page.on('pageerror', (error) => pageErrors.push(error.message));
		await page.goto(baseUrl);
		await page.locator('[data-testid="serve-tab"][data-view="coverage"]').click();
		await page.getByTestId('serve-run-btn').click();
		const rows = page.frameLocator('[data-testid="serve-frame"]').getByTestId('coverage-row');
		await rows.first().waitFor({ timeout: 30_000 });
		assert.equal(await rows.count(), 5, 'one row per approved case of the fixture');
		// The status is set right after the result is handed to the view, so it may trail the first row.
		await page.waitForFunction("document.body.dataset.status === 'Coverage: view ready'", null, { timeout: 10_000 });
		assert.match((await page.getByTestId('serve-status').textContent()) ?? '', /Coverage: view ready/);
		assert.deepEqual(pageErrors, []);
	} finally {
		await browser.close();
	}
});
