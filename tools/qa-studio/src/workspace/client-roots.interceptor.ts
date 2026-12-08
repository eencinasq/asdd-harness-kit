/**
 * C11 `ClientRootsSync` and `ClientRootsInterceptor`: keep {@link WorkspaceRoot} on the client's project (ADR-010;
 * REQ-007 c8; design §3.6).
 *
 * One stdio server is shared by every project its client opens, so each MCP call asks the client for its roots first
 * (a local round trip). Only stdio in the `legacy` (2024–2025) era has a server→client `roots/list`; elsewhere, or
 * once a client has shown it does not answer, the call runs on the variable or the working directory. After the
 * refresh the root of the call is resolved once (`resolveRoot`), on every transport, so the whole call sees one root.
 *
 * Pattern re-implemented from tools/spec-drift/src/workspace/client-roots.interceptor.ts; nothing is imported from it
 * (ADR-001).
 */
import { type CallHandler, type ExecutionContext, Inject, Injectable, type NestInterceptor } from '@nestjs/common';
import { type McpContext, McpExecutionContext } from '@nestjs/mcp';
import { from, type Observable, switchMap } from 'rxjs';

import { PROJECT_ROOT_ENV } from '../application/project-root.ts';
import type { ClientRoot, WorkspaceRoot } from './workspace-root.ts';

/** How long a call waits for the client's `roots/list` before running on the current root. */
export const ROOTS_TIMEOUT_MS = 2_000;

/** The slice of an MCP call's context a roots request needs. */
export interface RootsRequestContext {
	readonly transport: 'http' | 'stdio';
	readonly era: 'legacy' | 'modern';
	readonly server: {
		readonly mcpReq: {
			send(
				request: { method: 'roots/list' },
				options?: { timeout?: number },
			): Promise<{ roots: readonly ClientRoot[] }>;
		};
	};
}

export interface ClientRootsSyncDeps {
	readonly workspace: WorkspaceRoot;
	/** Receives the one warning logged when the client does not answer `roots/list`. */
	readonly warn: (message: string) => void;
	/**
	 * Resolves the root of the call that is about to run, after the roots were adopted, and returns it as text for the
	 * warning (e.g. `/work/shop (from cwd)`). It must not throw: an invalid root is reported per tool result.
	 */
	readonly resolveRoot: () => Promise<string>;
}

export class ClientRootsSync {
	private unsupported = false;

	constructor(private readonly deps: ClientRootsSyncDeps) {}

	async refresh(ctx: RootsRequestContext): Promise<void> {
		let failure: unknown;
		if (!this.unsupported && ctx.transport === 'stdio' && ctx.era === 'legacy') {
			try {
				const result = await ctx.server.mcpReq.send({ method: 'roots/list' }, { timeout: ROOTS_TIMEOUT_MS });
				this.deps.workspace.adoptClientRoots(result.roots ?? []);
			} catch (error) {
				// A client without the roots capability, or one that never answers: ask once, not on every call.
				this.unsupported = true;
				failure = error;
			}
		}
		const root = await this.deps.resolveRoot();
		if (failure !== undefined) {
			this.deps.warn(
				`The client did not answer roots/list (${String(failure)}); using ${root}. ` +
					`Set ${PROJECT_ROOT_ENV} to pin a repo.`,
			);
		}
	}
}

@Injectable()
export class ClientRootsInterceptor implements NestInterceptor {
	constructor(@Inject(ClientRootsSync) private readonly sync: ClientRootsSync) {}

	intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
		if (context.getType<string>() !== 'mcp') return next.handle();
		const ctx = McpExecutionContext.create(context).getContext() as McpContext | undefined;
		if (!ctx) return next.handle();
		return from(this.sync.refresh(ctx as unknown as RootsRequestContext)).pipe(switchMap(() => next.handle()));
	}
}
