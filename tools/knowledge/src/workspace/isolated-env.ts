/**
 * Per-call environment isolation (REQ-008 AC4). The vendored knowledge query calls `loadEnv(root)`, which copies the
 * root's `.env` / `.env.local` keys into `process.env` and never overwrites a present key. One process serves several
 * roots, so a key read for root A would stay and win for root B. IsolatedEnv runs calls one at a time and, before
 * each, removes every key that was not in the environment at boot (the launch environment, which always wins).
 */
export class IsolatedEnv {
	private readonly launchKeys: ReadonlySet<string>;
	private tail: Promise<unknown> = Promise.resolve();

	constructor(private readonly env: NodeJS.ProcessEnv = process.env) {
		this.launchKeys = new Set(Object.keys(env));
	}

	/** Runs `task` after every earlier call settled, on the launch environment only. */
	run<T>(task: () => T | Promise<T>): Promise<T> {
		const result = this.tail.then(() => {
			this.reset();
			return task();
		});
		this.tail = result.catch(() => undefined);
		return result;
	}

	private reset(): void {
		for (const key of Object.keys(this.env)) {
			if (!this.launchKeys.has(key)) delete this.env[key];
		}
	}
}
