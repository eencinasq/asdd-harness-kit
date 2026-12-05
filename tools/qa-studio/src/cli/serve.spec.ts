/** TASK-084: `qa-studio serve [--port] [--host] [--project]` command (design §3.4, §6 CLI; REQ-006 c3, c4). */
import 'reflect-metadata';

import assert from 'node:assert/strict';
import { realpathSync } from 'node:fs';
import { request } from 'node:http';
import { join, relative } from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import type { ServeHandle, ServeOptions } from '../serve/serve.ts';
import { runServe, SERVE_USAGE, type ServeCommandDeps, waitForProcessSignal } from './serve.ts';

const FIXTURE = realpathSync(fileURLToPath(new URL('../../test/fixtures/project', import.meta.url)));
const KIT_CHECKOUT = realpathSync(fileURLToPath(new URL('../../../..', import.meta.url)));

/** A stop source the test fires by hand. */
function manualStop() {
	let fire: (signal: string) => void = () => {};
	let aborted = false;
	const waitForStop = (abort: AbortSignal): Promise<string | undefined> =>
		new Promise((resolve) => {
			fire = resolve;
			abort.addEventListener('abort', () => {
				aborted = true;
				resolve(undefined);
			});
		});
	return {
		waitForStop,
		stop: (signal = 'SIGINT') => fire(signal),
		get aborted() {
			return aborted;
		},
	};
}

interface FakeStart {
	readonly calls: ServeOptions[];
	closed: number;
	readonly start: (options: ServeOptions) => Promise<ServeHandle>;
	/**
	 * Resolves with the options of the first `start` call once the caller has handled its result; rejects (fails the
	 * test) when `start` is not called within `ms`.
	 */
	readonly started: (ms?: number) => Promise<ServeOptions>;
}

function fakeStart(fail?: Error): FakeStart {
	let called: (options: ServeOptions) => void = () => {};
	const firstCall = new Promise<ServeOptions>((resolve) => {
		called = resolve;
	});
	const fake: FakeStart = {
		calls: [],
		closed: 0,
		started: (ms = 5_000) => {
			let timer: NodeJS.Timeout | undefined;
			const timeout = new Promise<never>((_, reject) => {
				timer = setTimeout(() => reject(new Error(`start was not called within ${ms} ms`)), ms);
			});
			return Promise.race([firstCall, timeout]).finally(() => clearTimeout(timer));
		},
		start: async (options) => {
			fake.calls.push(options);
			// Signal on the next macrotask: by then the caller's continuation after `await start(...)` (pure microtasks,
			// e.g. printing the URL) has run.
			setImmediate(() => called(options));
			if (fail !== undefined) throw fail;
			return {
				url: `http://127.0.0.1:${options.port}/`,
				close: async () => {
					fake.closed += 1;
				},
			};
		},
	};
	return fake;
}

function deps(overrides: Partial<ServeCommandDeps> = {}) {
	const out: string[] = [];
	const err: string[] = [];
	const value: ServeCommandDeps = {
		stdout: (text) => {
			out.push(text);
		},
		stderr: (text) => {
			err.push(text);
		},
		env: { KEEP: '1' },
		cwd: FIXTURE,
		binPath: join(KIT_CHECKOUT, 'tools', 'qa-studio', 'bin', 'qa-studio.mjs'),
		...overrides,
	};
	return {
		deps: value,
		out: () => out.join(''),
		err: () => err.join(''),
	};
}

function httpGet(url: string): Promise<{ status: number; body: string }> {
	return new Promise((resolve, reject) => {
		const req = request(url, (res) => {
			let body = '';
			res.setEncoding('utf-8');
			res.on('data', (chunk: string) => {
				body += chunk;
			});
			res.on('end', () => resolve({ status: res.statusCode ?? 0, body }));
		});
		req.on('error', reject);
		req.end();
	});
}

describe('qa-studio serve command', () => {
	test('REQ-006 c3: starts on the given port, prints the loopback URL on stdout and stops cleanly on a signal', async () => {
		const fake = fakeStart();
		const stop = manualStop();
		const io = deps({ start: fake.start, waitForStop: stop.waitForStop });
		const running = runServe(['--port', '3099'], io.deps);
		await fake.started();
		assert.equal(fake.calls.length, 1);
		assert.equal(fake.calls[0]?.port, 3099);
		assert.equal(fake.calls[0]?.host, '127.0.0.1');
		assert.equal(io.out(), 'http://127.0.0.1:3099/\n');
		assert.equal(fake.closed, 0, 'still running until a signal');
		stop.stop('SIGTERM');
		assert.equal(await running, 0);
		assert.equal(fake.closed, 1);
	});

	test('REQ-006 c3: defaults to port 3013 and passes the bin path and environment through', async () => {
		const fake = fakeStart();
		const stop = manualStop();
		const io = deps({ start: fake.start, waitForStop: stop.waitForStop });
		const running = runServe([], io.deps);
		await fake.started();
		const options = fake.calls[0];
		assert.equal(options?.port, 3013);
		assert.equal(options?.binPath, io.deps.binPath);
		assert.equal(options?.cwd, FIXTURE);
		assert.deepEqual(options?.env, { KEEP: '1' });
		stop.stop();
		assert.equal(await running, 0);
	});

	test('REQ-006 c4: a non-loopback --host is refused on stderr with exit 2 and nothing is started', async () => {
		for (const argv of [['--host', '0.0.0.0'], ['--host=192.168.1.10']]) {
			const fake = fakeStart();
			const stop = manualStop();
			const io = deps({ start: fake.start, waitForStop: stop.waitForStop });
			assert.equal(await runServe(argv, io.deps), 2);
			assert.equal(fake.calls.length, 0);
			assert.equal(io.out(), '');
			assert.match(io.err(), /refused: qa-studio serve listens on loopback only/);
		}
	});

	test('REQ-006 c4: a loopback --host name is accepted', async () => {
		const fake = fakeStart();
		const stop = manualStop();
		const io = deps({ start: fake.start, waitForStop: stop.waitForStop });
		const running = runServe(['--host', 'localhost', '--port=0'], io.deps);
		await fake.started();
		assert.equal(fake.calls[0]?.host, 'localhost');
		assert.equal(fake.calls[0]?.port, 0);
		stop.stop();
		assert.equal(await running, 0);
	});

	test('REQ-006 c3: --project sets QA_STUDIO_PROJECT_ROOT (absolute) for the server without touching the caller env', async () => {
		const fake = fakeStart();
		const stop = manualStop();
		const cwd = join(FIXTURE, '..');
		const io = deps({ start: fake.start, waitForStop: stop.waitForStop, cwd });
		const running = runServe(['--project', relative(cwd, FIXTURE)], io.deps);
		await fake.started();
		assert.deepEqual(fake.calls[0]?.env, { KEEP: '1', QA_STUDIO_PROJECT_ROOT: FIXTURE });
		assert.deepEqual(io.deps.env, { KEEP: '1' });
		stop.stop();
		assert.equal(await running, 0);
	});

	test('REQ-006 c3: an invalid --project fails closed with exit 2 and nothing is started', async () => {
		const fake = fakeStart();
		const io = deps({ start: fake.start, waitForStop: manualStop().waitForStop });
		assert.equal(await runServe(['--project', join(FIXTURE, 'does-not-exist')], io.deps), 2);
		assert.equal(fake.calls.length, 0);
		assert.match(io.err(), /PROJECT_ROOT_INVALID|not an existing directory|does-not-exist/);
	});

	test('usage errors exit 2 with the usage: unknown argument, bad port, missing value', async () => {
		for (const argv of [['--verbose'], ['--port', 'abc'], ['--port', '70000'], ['--port'], ['--host']]) {
			const fake = fakeStart();
			const io = deps({ start: fake.start, waitForStop: manualStop().waitForStop });
			assert.equal(await runServe(argv, io.deps), 2, argv.join(' '));
			assert.equal(fake.calls.length, 0);
			assert.ok(io.err().includes(SERVE_USAGE), io.err());
		}
	});

	test('a start failure (port in use) is reported on stderr with exit 1 and the stop source is released', async () => {
		const busy = Object.assign(new Error('listen EADDRINUSE: address already in use 127.0.0.1:3099'), {
			code: 'EADDRINUSE',
		});
		const fake = fakeStart(busy);
		const stop = manualStop();
		const io = deps({ start: fake.start, waitForStop: stop.waitForStop });
		assert.equal(await runServe(['--port', '3099'], io.deps), 1);
		assert.match(io.err(), /EADDRINUSE/);
		assert.equal(io.out(), '');
		assert.equal(stop.aborted, true);
	});

	test('REQ-006 c3, c4: the real server listens on 127.0.0.1, answers /text/coverage and stops on the signal', async () => {
		const stop = manualStop();
		const logs: string[] = [];
		const io = deps({
			waitForStop: stop.waitForStop,
			env: {},
			logSink: (line) => {
				logs.push(line);
			},
		});
		const running = runServe(['--port', '0', '--project', FIXTURE], io.deps);
		const started = Date.now();
		while (io.out() === '' && Date.now() - started < 20_000) await new Promise((r) => setTimeout(r, 25));
		const url = io.out().trim();
		assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/$/);
		const reply = await httpGet(`${url}text/coverage`);
		assert.equal(reply.status, 200);
		assert.ok(reply.body.includes(FIXTURE), 'the --project root is the served project');
		stop.stop();
		assert.equal(await running, 0);
		await assert.rejects(httpGet(`${url}text/coverage`), /ECONNREFUSED/);
	});

	test('the default stop source resolves on SIGINT or SIGTERM and removes its listeners', async () => {
		const before = [process.listenerCount('SIGINT'), process.listenerCount('SIGTERM')];
		const controller = new AbortController();
		const waiting = waitForProcessSignal(controller.signal);
		assert.equal(process.listenerCount('SIGINT'), (before[0] ?? 0) + 1);
		process.emit('SIGTERM');
		assert.equal(await waiting, 'SIGTERM');
		assert.deepEqual([process.listenerCount('SIGINT'), process.listenerCount('SIGTERM')], before);

		const aborted = new AbortController();
		const cancelled = waitForProcessSignal(aborted.signal);
		aborted.abort();
		assert.equal(await cancelled, undefined);
		assert.deepEqual([process.listenerCount('SIGINT'), process.listenerCount('SIGTERM')], before);
	});
});
