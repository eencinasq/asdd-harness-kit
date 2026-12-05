#!/usr/bin/env node
// Package entry point (`npx qa-studio`): CLI commands run once and exit (`serve` runs until SIGINT/SIGTERM);
// no command serves MCP on stdio.
// The version guard stays plain JS with no static imports so it runs (and refuses) on older Node (NFR-003, ADR-001).
const MIN = [24, 22, 1];
const current = process.versions.node.split('.').map(Number);
const tooOld = (() => {
	for (let i = 0; i < MIN.length; i += 1) {
		if (current[i] !== MIN[i]) return current[i] < MIN[i];
	}
	return false;
})();
if (tooOld) {
	process.stderr.write(`qa-studio: Node >= ${MIN.join('.')} is required (running ${process.versions.node}).\n`);
	process.exit(1);
}

// libuv reads UV_THREADPOOL_SIZE once, when the pool is first used, so this must run before any import or fs call.
// More threads hide the open latency of on-access antivirus scanners (TL decision sess-qa-studio-438); it covers
// both the stdio and the CLI paths. A value already set by the user wins.
process.env.UV_THREADPOOL_SIZE ??= '64';

const { existsSync } = await import('node:fs');
const { fileURLToPath } = await import('node:url');
const binPath = fileURLToPath(import.meta.url);
const args = process.argv.slice(2);

// stdout is reserved for command output and, in stdio mode, the MCP protocol: every diagnostic goes to stderr.
const requireBuilt = (bundle) => {
	if (existsSync(bundle)) return;
	const dir = fileURLToPath(new URL('..', import.meta.url));
	process.stderr.write(`qa-studio: not built. Run once: cd ${dir} && pnpm install && pnpm build (Node >= 24.22.1)\n`);
	process.exit(1);
};

if (args.length === 0) {
	// No command: serve the MCP protocol on stdin/stdout until the client closes stdin (REQ-007 c6, c8).
	requireBuilt(new URL('../dist/main.js', import.meta.url));
	// Literal specifier, resolved relative to this module (design §12 forbids non-literal dynamic imports).
	const { bootstrap } = await import('../dist/main.js');
	// The bundle lives in dist/, so the kit checkout is derived from this file, not the bundled default.
	await bootstrap({ binPath });
} else {
	requireBuilt(new URL('../dist/cli.js', import.meta.url));
	const CLI_NAMES = ['init', 'coverage', 'check', 'config', 'serve', 'help', '-h', '--help'];
	if (!CLI_NAMES.includes(args[0])) {
		process.stderr.write(
			`qa-studio: unknown command '${args[0]}'; available commands: init, coverage, check, config, serve (no command starts the MCP server on stdio).\n`,
		);
		process.exit(1);
	}

	// Literal specifier, resolved relative to this module (design §12 forbids non-literal dynamic imports).
	const { runCli, processDeps } = await import('../dist/cli.js');
	// The bundle lives in dist/, so the bin path (printed by `config`, the kit checkout of `serve`) is this file.
	process.exit(await runCli(args, { ...processDeps(process), binPath }));
}
