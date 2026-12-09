import { Inject, Injectable } from '@nestjs/common';

import { IsolatedEnv } from '../workspace/isolated-env.ts';
import { WorkspaceRoot } from '../workspace/workspace-root.ts';
import { type Answer, computePipelineMetrics, knowledgeQuery } from './harness-libs.ts';

export type { Answer } from './harness-libs.ts';

/**
 * Read-only projection of the generated knowledge index and of the learning loop: a thin wrapper over the vendored
 * `knowledge-query.mjs`, the same code agents run as a CLI. Files under `.harness/` stay the source of truth.
 *
 * The root is resolved per call from {@link WorkspaceRoot} (REQ-008), read when the tool is invoked. Calls run one at a
 * time on the launch environment only ({@link IsolatedEnv}), so a `.env` value read for one root never applies to a
 * call for another (REQ-008 AC4).
 */
@Injectable()
export class KnowledgeService {
	private readonly isolated = new IsolatedEnv();

	constructor(@Inject(WorkspaceRoot) private readonly workspace: WorkspaceRoot) {}

	status(): Promise<Answer> {
		const root = this.workspace.root();
		return this.isolated.run(() => knowledgeQuery.status(root));
	}

	/** Semantic (exact cosine) when the index has vectors and the query embeds; else lexical. */
	search(query: string, k: number, sliceId?: string): Promise<Answer> {
		const root = this.workspace.root();
		return this.isolated.run(() => knowledgeQuery.search(root, query, { k, ...(sliceId ? { sliceId } : {}) }));
	}

	/** Breadth-first walk over traceability edges, both directions, up to `depth` hops. */
	trace(startId: string, depth: number): Promise<Answer> {
		const root = this.workspace.root();
		return this.isolated.run(() => knowledgeQuery.trace(root, startId, { depth }));
	}

	/** Context bundle for one slice: spec docs, requirements, criteria, features, session count, log entries. */
	slice(sliceId: string): Promise<Answer> {
		const root = this.workspace.root();
		return this.isolated.run(() => knowledgeQuery.slice(root, sliceId));
	}

	/** Learning patterns, computed live from the sources of truth: needs no knowledge index. */
	patterns(status?: string): Promise<Answer> {
		const root = this.workspace.root();
		return this.isolated.run(() => knowledgeQuery.patterns(root, status ? { status } : {}));
	}

	/** Pipeline adoption metrics (same as `asdd status --json`). Read-only. */
	pipelineStatus(): Promise<Answer> {
		const root = this.workspace.root();
		return this.isolated.run((): Answer => {
			try {
				return { payload: computePipelineMetrics(root), failed: false };
			} catch (e) {
				return {
					payload: { error: e instanceof Error ? e.message : String(e) },
					failed: true,
				};
			}
		});
	}
}
