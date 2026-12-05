/**
 * C05 MCP App helpers (design §2 C05, §6; REQ-001 c3, REQ-006 c5).
 *
 * Re-implements the spec-drift pattern (`tools/spec-drift/src/common/mcp/mcp-app.util.ts:22-36`) without importing it
 * (ADR-001): `appToolMeta` builds the `_meta` that links a tool to its `ui://` view, and `readAppHtml` serves a Vite
 * single-file view from `dist/ui/<view>.html`, read at request time so a rebuild needs no server restart.
 */
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RESOURCE_MIME_TYPE, RESOURCE_URI_META_KEY } from '@modelcontextprotocol/ext-apps/server';
import type { ReadResourceResult } from '@modelcontextprotocol/server';

import { QaFault } from '../domain/errors.ts';

export { RESOURCE_MIME_TYPE };

/**
 * The P2 MCP App views (design §6). The serve app (src/serve/serve.ts) requires each of these to be built before it
 * serves the host page; the P3 triage view stays optional there, so it is not in this list.
 */
export const QA_STUDIO_VIEWS = ['testability', 'cases', 'coverage'] as const;

/** Every MCP App view registered as a `ui://qa-studio/<view>.html` resource: the P2 views plus triage (REQ-004 c4). */
export const QA_STUDIO_APP_VIEWS = [...QA_STUDIO_VIEWS, 'triage'] as const;

export type QaStudioView = (typeof QA_STUDIO_APP_VIEWS)[number];

/** Who may call a tool: `model` (the LLM) and/or `app` (the view). `['app']` hides the tool from the model. */
export type AppToolVisibility = 'model' | 'app';

/** Vite output folder for the views, relative to the package root (`tools/qa-studio`). vite.config.ts must match. */
export const VIEW_DIST_DIR = 'dist/ui';

/** `ui://qa-studio/<view>.html`: the resource URI of a view (design §6). */
export const viewResourceUri = (view: QaStudioView): string => `ui://qa-studio/${view}.html`;

/** The built view file, relative to the package root, e.g. `dist/ui/coverage.html`. */
export const viewHtmlFile = (view: QaStudioView): string => `${VIEW_DIST_DIR}/${view}.html`;

export const viewNotBuiltMessage = (view: QaStudioView): string =>
	`MCP App view "${view}" is not built: ${viewHtmlFile(view)} is missing. ` +
	'Run "pnpm -C tools/qa-studio build" to build the views.';

/**
 * `_meta` for a tool that opens an MCP App view: `ui.resourceUri` plus the legacy flat `ui/resourceUri` key for older
 * hosts. Pass `['app']` for a tool only the view may call (REQ-006 c5); omit `visibility` for the host default.
 */
export const appToolMeta = (
	resourceUri: string,
	visibility?: readonly AppToolVisibility[],
): Record<string, unknown> => ({
	ui: visibility ? { resourceUri, visibility: [...visibility] } : { resourceUri },
	[RESOURCE_URI_META_KEY]: resourceUri,
});

/**
 * The package root: the nearest folder holding package.json above this module. Walking up works both from
 * `src/mcp/` (tsx) and from the esbuild bundle in `dist/`, where a fixed `../..` would be wrong.
 */
const findPackageRoot = (start: string): string => {
	let dir = start;
	while (!existsSync(join(dir, 'package.json'))) {
		const parent = dirname(dir);
		if (parent === dir) {
			throw new QaFault('INTERNAL', 'QA Studio package root not found: no package.json above the server module.');
		}
		dir = parent;
	}
	return dir;
};

/** Absolute `dist/ui` folder of this package. */
export const defaultViewDistDir = (): string =>
	join(findPackageRoot(dirname(fileURLToPath(import.meta.url))), VIEW_DIST_DIR);

const isMissingFile = (error: unknown): boolean =>
	error instanceof Error && 'code' in error && (error.code === 'ENOENT' || error.code === 'ENOTDIR');

/**
 * Reads `<distUiDir>/<view>.html` as an MCP App HTML resource. A missing or empty build is a `QaFault` naming the
 * file, never an empty page. Messages carry only the package-relative path.
 */
export const readAppHtml = async (
	view: QaStudioView,
	distUiDir: string = defaultViewDistDir(),
): Promise<ReadResourceResult> => {
	const named = [{ kind: 'file' as const, name: viewHtmlFile(view) }];
	let text: string;
	try {
		text = await readFile(join(distUiDir, `${view}.html`), 'utf-8');
	} catch (error) {
		if (isMissingFile(error)) {
			throw new QaFault('INTERNAL', viewNotBuiltMessage(view), named, { cause: error });
		}
		throw new QaFault('INTERNAL', `MCP App view "${view}" could not be read: ${viewHtmlFile(view)}.`, named, {
			cause: error,
		});
	}
	if (text.trim() === '') {
		throw new QaFault('INTERNAL', viewNotBuiltMessage(view), named);
	}
	return { contents: [{ uri: viewResourceUri(view), mimeType: RESOURCE_MIME_TYPE, text }] };
};
