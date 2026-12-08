/**
 * C11 `WorkspaceRoot`: the project the MCP client has open (ADR-010; REQ-007 c8; design §3.6).
 *
 * One server process is shared by every project its client opens, and a GUI client starts it from an arbitrary
 * directory (often `/`), so the project comes from the client: the first `file://` root of MCP `roots/list`, which
 * {@link ClientRootsInterceptor} refreshes before every call. One instance per process holds it. It decides nothing:
 * the order (variable, client root, working directory) is the pure rule of `src/application/project-root.ts`, which
 * receives {@link WorkspaceRoot.clientRoot} as an input.
 *
 * Pattern re-implemented from tools/spec-drift/src/workspace/workspace-root.ts; nothing is imported from it (ADR-001).
 */
import { fileURLToPath } from 'node:url';

/** A root as MCP `roots/list` reports it. */
export interface ClientRoot {
	readonly uri: string;
	readonly name?: string;
}

/** The local path of a `file://` URI; `undefined` for any other scheme or a file URI that names no local path. */
const pathOfFileUri = (uri: string): string | undefined => {
	if (!uri.startsWith('file:')) return undefined;
	try {
		return fileURLToPath(uri);
	} catch {
		return undefined;
	}
};

export class WorkspaceRoot {
	private adopted: string | undefined;

	/** Keeps the first `file://` root of the report; a report with none clears the adopted root. */
	adoptClientRoots(roots: readonly ClientRoot[]): void {
		this.adopted = roots.map((root) => pathOfFileUri(root.uri)).find((root) => root !== undefined);
	}

	/** The adopted root as an absolute path, or `undefined` while the client has reported none. */
	clientRoot(): string | undefined {
		return this.adopted;
	}
}
