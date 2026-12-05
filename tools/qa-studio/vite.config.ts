import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLogger, defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/**
 * Builds one MCP App view (ui/<INPUT>) into a single self-contained dist/ui/<INPUT>, which the server reads at request
 * time (readAppHtml) and serves as a `ui://qa-studio/<view>.html` resource. Run once per view:
 * `cross-env INPUT=coverage.html vite build` -> dist/ui/coverage.html; `INPUT=serve-host/index.html` ->
 * dist/ui/serve-host/index.html. The `build:views` script runs it for every view entry that exists.
 * emptyOutDir stays false: dist/ also holds the CLI bundle (dist/cli.js) and the other views.
 */
const PROJECT_ROOT = path.dirname(fileURLToPath(import.meta.url));
const UI_ROOT = path.join(PROJECT_ROOT, 'ui');
const INPUT = process.env['INPUT'];
if (!INPUT) {
	throw new Error('vite.config.ts: set INPUT to a view entry under ui/, e.g. INPUT=coverage.html');
}

const isDevelopment = process.env['NODE_ENV'] === 'development';
const prefixedLogger = createLogger();
for (const level of ['info', 'warn', 'error'] as const) {
	const fn = prefixedLogger[level];
	prefixedLogger[level] = (msg, opts) => fn(msg.replace(/^/gm, '[vite] '), opts);
}

export default defineConfig({
	root: UI_ROOT,
	customLogger: prefixedLogger,
	plugins: [viteSingleFile()],
	build: {
		sourcemap: isDevelopment ? 'inline' : undefined,
		cssMinify: !isDevelopment,
		minify: !isDevelopment,
		rollupOptions: {
			input: path.join(UI_ROOT, INPUT),
		},
		outDir: path.join(PROJECT_ROOT, 'dist/ui'),
		emptyOutDir: false,
	},
});
