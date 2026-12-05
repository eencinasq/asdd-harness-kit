/**
 * Bundle the CLI (src/cli/cli.ts) into dist/cli.js and the stdio MCP server (src/main.ts) into dist/main.js
 * (ESM, node_modules kept external: they resolve from tools/qa-studio/node_modules at run time). The bin runs them
 * with plain `node`: no tsx, no tsconfig lookup.
 *
 * Decorators: esbuild reads experimentalDecorators from tsconfig.json (Nest) but emits no decorator metadata. As in
 * tools/spec-drift/scripts/build-server.mjs, none is needed: every Nest provider is injected through an explicit
 * @Inject token. src/main.ts imports reflect-metadata first, and the bundle keeps that import first.
 */
import fs from 'node:fs/promises';
import path from 'node:path';

import { build } from 'esbuild';

const root = path.resolve(import.meta.dirname, '..');
const bundles = [
	{ entry: 'src/cli/cli.ts', out: 'dist/cli.js' },
	{ entry: 'src/main.ts', out: 'dist/main.js' },
];

for (const { entry, out } of bundles) {
	const outfile = path.join(root, out);
	// Only the files this script emits; dist/ui (views) belongs to the vite build.
	await fs.rm(outfile, { force: true });
	await fs.rm(`${outfile}.map`, { force: true });
	await build({
		entryPoints: [path.join(root, entry)],
		outfile,
		bundle: true,
		packages: 'external',
		platform: 'node',
		format: 'esm',
		target: 'node24',
		sourcemap: true,
		tsconfig: path.join(root, 'tsconfig.json'),
		logLevel: 'warning',
	});
	const { size } = await fs.stat(outfile);
	console.log(`${out} ${(size / 1024).toFixed(0)} kB`);
}
