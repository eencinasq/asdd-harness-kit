import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { QaFault } from '../domain/errors.ts';
import { createRedactor } from '../domain/redaction.ts';
import { JOB_TTL_MS, JobRunner, MAX_JOBS, SYNC_BUDGET_MS, type TimerHandle } from './job-runner.ts';

/** Manual clock and timer queue: time advances only when the test says so. */
class FakeClock {
	private time = 0;
	private seq = 0;
	private readonly timers = new Map<number, { at: number; fn: () => void }>();

	readonly now = (): number => this.time;

	readonly setTimer = (fn: () => void, ms: number): TimerHandle => {
		const id = ++this.seq;
		this.timers.set(id, { at: this.time + ms, fn });
		return id;
	};

	readonly clearTimer = (handle: TimerHandle): void => {
		this.timers.delete(handle as number);
	};

	pending(): number {
		return this.timers.size;
	}

	advance(ms: number): void {
		this.time += ms;
		for (const [id, timer] of [...this.timers].sort((a, b) => a[1].at - b[1].at)) {
			if (timer.at <= this.time) {
				this.timers.delete(id);
				timer.fn();
			}
		}
	}
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void; reject: (error: unknown) => void } {
	let resolve!: (value: T) => void;
	let reject!: (error: unknown) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

function makeRunner<T>(clock = new FakeClock()) {
	let n = 0;
	const runner = new JobRunner<T>({
		now: clock.now,
		newId: () => `run-${++n}`,
		setTimer: clock.setTimer,
		clearTimer: clock.clearTimer,
	});
	return { runner, clock };
}

describe('C10 runId job runner (design §3.3, §9)', () => {
	test('REQ-004 c5: limits follow analysis-jobs (20 jobs, 1 h TTL, 8 s budget)', () => {
		assert.equal(MAX_JOBS, 20);
		assert.equal(JOB_TTL_MS, 60 * 60 * 1000);
		assert.equal(SYNC_BUDGET_MS, 8000);
	});

	test('REQ-004 c6: a read that completes within the budget returns its result, not a run_id', async () => {
		const { runner, clock } = makeRunner<string>();
		const outcome = await runner.runWithBudget(async () => 'groups');
		assert.deepEqual(outcome, { status: 'done', result: 'groups' });
		assert.equal(clock.pending(), 0, 'the budget timer is cleared');
		assert.equal(runner.list().length, 0, 'a completed in-budget read leaves no job behind');
	});

	test('REQ-004 c5: a read slower than the budget returns a run_id, and polling returns the result when done', async () => {
		const { runner, clock } = makeRunner<string>();
		const read = deferred<string>();
		const pending = runner.runWithBudget(() => read.promise, SYNC_BUDGET_MS);
		await flush();
		clock.advance(SYNC_BUDGET_MS - 1);
		await flush();
		let settled = false;
		void pending.then(() => {
			settled = true;
		});
		await flush();
		assert.equal(settled, false, 'still waiting just before the budget');

		clock.advance(1);
		const outcome = await pending;
		assert.deepEqual(outcome, { status: 'running', runId: 'run-1' });

		const running = runner.poll('run-1');
		assert.equal(running.status, 'running');
		assert.equal(running.result, undefined);

		clock.advance(5000);
		read.resolve('groups');
		await flush();
		const done = runner.poll('run-1');
		assert.equal(done.status, 'done');
		assert.equal(done.result, 'groups');
		assert.equal(done.startedAt, new Date(0).toISOString());
		assert.equal(done.finishedAt, new Date(SYNC_BUDGET_MS + 5000).toISOString());
	});

	test('REQ-004 c5: a job that fails after the budget polls as failed with the error message', async () => {
		const { runner, clock } = makeRunner<string>();
		const read = deferred<string>();
		const pending = runner.runWithBudget(() => read.promise);
		await flush();
		clock.advance(SYNC_BUDGET_MS);
		const outcome = await pending;
		assert.equal(outcome.status, 'running');
		read.reject(new QaFault('GITHUB_RUN_NOT_FOUND', 'run 42 not found'));
		await flush();
		const view = runner.poll('run-1');
		assert.equal(view.status, 'failed');
		assert.deepEqual(view.error, { code: 'GITHUB_RUN_NOT_FOUND', message: 'run 42 not found' });
	});

	test('REQ-004 c5: a read that fails within the budget rejects with its own error', async () => {
		const { runner } = makeRunner<string>();
		const fault = new QaFault('GITHUB_AUTH_MISSING', 'no token');
		await assert.rejects(
			runner.runWithBudget(async () => {
				throw fault;
			}),
			(error) => error === fault,
		);
		assert.equal(runner.list().length, 0);
	});

	test('REQ-004 c5: a 21st running job is refused with JOB_LIMIT', async () => {
		const { runner } = makeRunner<string>();
		const never = new Promise<string>(() => {});
		for (let i = 0; i < MAX_JOBS; i++) runner.start(() => never);
		assert.throws(
			() => runner.start(() => never),
			(error) => error instanceof QaFault && error.code === 'JOB_LIMIT',
		);
		await assert.rejects(
			runner.runWithBudget(() => never),
			(error) => error instanceof QaFault && error.code === 'JOB_LIMIT',
		);
	});

	test('REQ-004 c5: at the limit, the oldest finished job makes room for a new one', async () => {
		const { runner, clock } = makeRunner<string>();
		const first = deferred<string>();
		runner.start(() => first.promise);
		for (let i = 1; i < MAX_JOBS; i++) runner.start(() => new Promise<string>(() => {}));
		clock.advance(10);
		first.resolve('ok');
		await flush();
		const view = runner.start(async () => 'next');
		assert.equal(view.id, `run-${MAX_JOBS + 1}`);
		assert.equal(runner.get('run-1'), null, 'the finished job was evicted');
	});

	test('REQ-004 c5: a finished job expires after the 1 h TTL; polling it is RESULT_EXPIRED naming the run', async () => {
		const { runner, clock } = makeRunner<string>();
		runner.start(async () => 'groups');
		await flush();
		assert.equal(runner.poll('run-1').status, 'done');
		clock.advance(JOB_TTL_MS);
		assert.equal(runner.poll('run-1').status, 'done', 'still there at exactly the TTL');
		clock.advance(1);
		assert.equal(runner.get('run-1'), null);
		assert.throws(
			() => runner.poll('run-1'),
			(error) =>
				error instanceof QaFault &&
				error.code === 'RESULT_EXPIRED' &&
				error.named.some((item) => item.kind === 'run' && item.name === 'run-1'),
		);
	});

	test('REQ-004 c5: run ids come from the injected generator when one is given', async () => {
		const runner = new JobRunner<string>({ newId: () => 'injected-id' });
		assert.equal(runner.start(async () => 'x').id, 'injected-id');
		await flush();
	});

	test('REQ-004 c5, REQ-006 c6: default run ids are unique and survive D10 redaction unchanged', async () => {
		const runner = new JobRunner<string>();
		const redactor = createRedactor({});
		const seen = new Set<string>();
		for (let i = 0; i < 20_000; i++) {
			const { id } = runner.start(async () => 'x');
			assert.equal(redactor.redact(id), id, `run id ${id} is changed by redaction`);
			assert.ok(!seen.has(id), `duplicate run id ${id}`);
			seen.add(id);
			await flush();
		}
		assert.equal(seen.size, 20_000);
		for (const id of seen) assert.match(id, /^run[a-z]{26}$/, 'prefix plus 26 lowercase letters');
	});
});
