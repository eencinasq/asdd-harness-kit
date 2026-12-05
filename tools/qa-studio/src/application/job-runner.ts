import { QaFault } from '../domain/errors.ts';

/**
 * C10 `runId` job runner (design §1 C10, §3.3, §9; REQ-004 c5). A read that outlives the synchronous budget keeps
 * running here and the host polls it by `run_id`. Re-implements the pattern of
 * tools/spec-drift/src/analysis/jobs/analysis-jobs.ts: at most 20 jobs, finished jobs kept 1 h, process memory only
 * (nothing is written to disk; jobs end with the process). Clock, timers and id generator are injected for tests.
 */

export const MAX_JOBS = 20;
/** Finished jobs are kept this long for polling. */
export const JOB_TTL_MS = 60 * 60 * 1000;
/** A read still running at this point becomes a `runId` job (design §9: 8 s inside the 10 s budget). */
export const SYNC_BUDGET_MS = 8000;

export type JobStatus = 'running' | 'done' | 'failed';

/** Opaque handle returned by the injected timer. */
export type TimerHandle = unknown;

export interface JobError {
	/** The QaFault / QaRefusal code when the read threw one. */
	readonly code?: string;
	readonly message: string;
}

export interface JobView<T> {
	readonly id: string;
	readonly status: JobStatus;
	readonly startedAt: string;
	readonly finishedAt: string | null;
	readonly result?: T;
	readonly error?: JobError;
}

export type BudgetOutcome<T> =
	| { readonly status: 'done'; readonly result: T }
	| { readonly status: 'running'; readonly runId: string };

export interface JobRunnerOptions {
	readonly now?: () => number;
	readonly newId?: () => string;
	readonly setTimer?: (fn: () => void, ms: number) => TimerHandle;
	readonly clearTimer?: (handle: TimerHandle) => void;
}

interface Job<T> {
	readonly id: string;
	status: JobStatus;
	readonly startedAt: number;
	finishedAt: number | null;
	result?: T;
	cause?: unknown;
	/** Resolves once the job is done or failed; never rejects. */
	settled: Promise<void>;
}

export class JobRunner<T> {
	private readonly jobs = new Map<string, Job<T>>();
	private readonly now: () => number;
	private readonly newId: () => string;
	private readonly setTimer: (fn: () => void, ms: number) => TimerHandle;
	private readonly clearTimer: (handle: TimerHandle) => void;

	constructor(options: JobRunnerOptions = {}) {
		this.now = options.now ?? Date.now;
		this.newId = options.newId ?? newRunId;
		this.setTimer = options.setTimer ?? ((fn, ms) => globalThis.setTimeout(fn, ms));
		this.clearTimer =
			options.clearTimer ?? ((handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>));
	}

	/** Starts `run` without waiting for it. Throws QaFault `JOB_LIMIT` when MAX_JOBS jobs are still running. */
	start(run: () => Promise<T>): JobView<T> {
		return this.view(this.register(run));
	}

	/**
	 * Runs `read` and waits at most `budgetMs`: returns its result when it completes in time (and keeps no job),
	 * otherwise a `runId` while the job continues. A read that fails in time rejects with its own error.
	 */
	runWithBudget(read: () => Promise<T>, budgetMs: number = SYNC_BUDGET_MS): Promise<BudgetOutcome<T>> {
		let job: Job<T>;
		try {
			job = this.register(read);
		} catch (error) {
			return Promise.reject(error);
		}
		return new Promise<BudgetOutcome<T>>((resolve, reject) => {
			let handedOut = false;
			const timer = this.setTimer(() => {
				handedOut = true;
				resolve({ status: 'running', runId: job.id });
			}, budgetMs);
			void job.settled.then(() => {
				if (handedOut) return;
				this.clearTimer(timer);
				this.jobs.delete(job.id);
				if (job.status === 'done') resolve({ status: 'done', result: job.result as T });
				else reject(job.cause);
			});
		});
	}

	/** The job, or null when unknown or expired. */
	get(runId: string): JobView<T> | null {
		this.prune();
		const job = this.jobs.get(runId);
		return job ? this.view(job) : null;
	}

	/** Like `get`, but an unknown or expired run is QaFault `RESULT_EXPIRED` naming the run. */
	poll(runId: string): JobView<T> {
		const view = this.get(runId);
		if (!view) {
			throw new QaFault('RESULT_EXPIRED', 'The run is unknown or expired; start the read again.', [
				{ kind: 'run', name: runId },
			]);
		}
		return view;
	}

	list(): JobView<T>[] {
		this.prune();
		return [...this.jobs.values()].sort((a, b) => b.startedAt - a.startedAt).map((job) => this.view(job));
	}

	private register(run: () => Promise<T>): Job<T> {
		this.prune(true);
		if (this.jobs.size >= MAX_JOBS) {
			throw new QaFault(
				'JOB_LIMIT',
				`${MAX_JOBS} jobs are running; poll one with its run_id until it finishes before starting another.`,
			);
		}
		const id = this.newId();
		const job: Job<T> = { id, status: 'running', startedAt: this.now(), finishedAt: null, settled: Promise.resolve() };
		job.settled = Promise.resolve()
			.then(run)
			.then(
				(result) => {
					job.status = 'done';
					job.result = result;
				},
				(error: unknown) => {
					job.status = 'failed';
					job.cause = error;
				},
			)
			.finally(() => {
				job.finishedAt = this.now();
			});
		this.jobs.set(id, job);
		return job;
	}

	/** Drops expired finished jobs; with `makeRoom`, also the oldest finished ones while at the limit. */
	private prune(makeRoom = false): void {
		const now = this.now();
		for (const [id, job] of this.jobs) {
			if (job.finishedAt !== null && now - job.finishedAt > JOB_TTL_MS) this.jobs.delete(id);
		}
		if (!makeRoom) return;
		const finished = [...this.jobs.values()]
			.filter((job) => job.finishedAt !== null)
			.sort((a, b) => (a.finishedAt as number) - (b.finishedAt as number));
		for (const job of finished) {
			if (this.jobs.size < MAX_JOBS) break;
			this.jobs.delete(job.id);
		}
	}

	private view(job: Job<T>): JobView<T> {
		return {
			id: job.id,
			status: job.status,
			startedAt: new Date(job.startedAt).toISOString(),
			finishedAt: job.finishedAt === null ? null : new Date(job.finishedAt).toISOString(),
			...(job.result !== undefined ? { result: job.result } : {}),
			...(job.status === 'failed' ? { error: toJobError(job.cause) } : {}),
		};
	}
}

/** Lowercase letters after the `run` prefix: 26^26 ≈ 2^122 ids. */
const RUN_ID_LETTERS = 26;
/** Largest multiple of 26 below 256: bytes at or above it are rejected so every letter is equally likely. */
const UNBIASED_BYTE_LIMIT = 234;

/**
 * Default run id: `run` plus 26 random lowercase letters (no digits, hyphens or upper case). D10 redaction
 * (src/domain/redaction.ts) leaves it unchanged: no digit runs, no `@`, `://`, `:`/`=`, `_` or `-` token shapes, and
 * no `Bearer`/`Basic`/`eyJ` at a word start. A UUID could be masked as `<number>` and then never be found by polling.
 */
function newRunId(): string {
	let id = 'run';
	const bytes = new Uint8Array(64);
	while (id.length < 3 + RUN_ID_LETTERS) {
		globalThis.crypto.getRandomValues(bytes);
		for (const byte of bytes) {
			if (byte >= UNBIASED_BYTE_LIMIT) continue;
			id += String.fromCharCode(97 + (byte % 26));
			if (id.length === 3 + RUN_ID_LETTERS) break;
		}
	}
	return id;
}

function toJobError(cause: unknown): JobError {
	if (cause instanceof Error) {
		const code = (cause as { code?: unknown }).code;
		return typeof code === 'string' ? { code, message: cause.message } : { message: cause.message };
	}
	return { message: String(cause) };
}
