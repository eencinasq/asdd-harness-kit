import { fileURLToPath } from 'node:url';

import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { Env } from '../config/env.schema.ts';

/** A root as MCP `roots/list` reports it. */
export interface ClientRoot {
	readonly uri: string;
	readonly name?: string;
}

export type WorkspaceRootSource = 'harness-root' | 'client-roots' | 'cwd';

const pathOfFileUri = (uri: string): string | undefined => (uri.startsWith('file:') ? fileURLToPath(uri) : undefined);

/**
 * The harness the server answers for (REQ-008). One server process is shared by every project its client opens, and a
 * GUI client starts it from an arbitrary directory, so the project comes from the client: the first `file://` root of
 * MCP `roots/list`. `HARNESS_ROOT` wins and turns client roots off; with neither, the working directory.
 *
 * Pattern re-implemented from tools/spec-drift/src/workspace/workspace-root.ts; nothing is imported from it.
 */
@Injectable()
export class WorkspaceRoot {
	private clientRoot: string | undefined;

	constructor(
		private readonly explicit: string | undefined,
		private readonly cwd: string,
	) {}

	static fromConfig(config: ConfigService<Env, true>): WorkspaceRoot {
		return new WorkspaceRoot(config.get('HARNESS_ROOT', { infer: true }), process.cwd());
	}

	/** True when `HARNESS_ROOT` pins the root: client roots are then neither asked for nor used. */
	pinned(): boolean {
		return this.explicit !== undefined;
	}

	adoptClientRoots(roots: readonly ClientRoot[]): void {
		this.clientRoot = roots.map((root) => pathOfFileUri(root.uri)).find((root) => root !== undefined);
	}

	source(): WorkspaceRootSource {
		if (this.explicit !== undefined) return 'harness-root';
		return this.clientRoot === undefined ? 'cwd' : 'client-roots';
	}

	root(): string {
		return this.explicit ?? this.clientRoot ?? this.cwd;
	}
}

export const workspaceRootProvider = {
	provide: WorkspaceRoot,
	inject: [ConfigService],
	useFactory: (config: ConfigService<Env, true>): WorkspaceRoot => WorkspaceRoot.fromConfig(config),
};
