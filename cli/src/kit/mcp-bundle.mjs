/**
 * Builds the kit's chat MCP servers (spec-drift, knowledge, qa-studio) as self-contained bundles for the npm package
 * (mcp-user-install REQ-001, ADR-001): `cli/mcp/dist/<server>/` holds the tool's own launcher (`bin/`), its code with
 * every npm dependency inlined (`dist/`), its assets, and a `package.json`. It runs with only Node >= 24.22.1, from any
 * working directory; `asdd mcp install` copies it to ~/.asdd/mcp/<version>/ and registers it in the user's clients.
 *
 * Kit only (it reads tools/<server>/ and their node_modules). Prepack runs it; prepublishOnly runs it with --strict.
 *
 * Usage: node cli/src/kit/mcp-bundle.mjs [--strict] [--out <dir>] [--only <server>] [--meta]
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
export const DEFAULT_OUT = join(ROOT, 'cli/mcp/dist');
export const MIN_NODE = '24.22.1';

/**
 * Nest's optional peers: loaded only lazily, inside try/catch or import(), by features these servers never use
 * (microservices, websockets, the validation and serializer pipes). Kept external, they fail exactly as they do
 * today without the package installed.
 */
export const OPTIONAL_PEERS = ['@nestjs/microservices', '@nestjs/websockets', 'class-transformer', 'class-validator'];

/** Inlined CommonJS calls require() for Node built-ins; ESM output has none unless the bundle makes one. */
const BANNER = "import { createRequire as __asddCreateRequire } from 'node:module'; const require = __asddCreateRequire(import.meta.url);";

/**
 * Per server: esbuild entries (entry → output path inside the bundle) and the assets to copy (tool-relative or
 * kit-relative source → bundle-relative destination). `views` are the tool's own Vite builds: they must exist.
 */
export const SERVERS = {
  'spec-drift': {
    entries: [['src/main.ts', 'dist/server/main.js']],
    assets: [
      ['src/pr-review/engine/rules', 'dist/server/rules'],
      ['src/security/methodology', 'dist/server/methodology'],
      ['src/security/semgrep', 'dist/server/semgrep'],
      ['kit:cli/templates/ci', 'templates/ci'],
    ],
    views: { from: 'dist', to: 'dist', files: ['analysis-dashboard.html', 'audit-dashboard.html', 'pr-review.html', 'security-dashboard.html'] },
  },
  knowledge: {
    entries: [['src/main.ts', 'dist/server/main.js']],
    assets: [],
    views: null,
  },
  'qa-studio': {
    // One build with code splitting: the CLI and the server share their chunks.
    entries: [
      ['src/main.ts', 'dist/main.js'],
      ['src/cli/cli.ts', 'dist/cli.js'],
    ],
    assets: [],
    views: { from: 'dist/ui', to: 'dist/ui', files: ['testability.html', 'cases.html', 'coverage.html', 'triage.html'], dirs: ['serve-host'] },
  },
};

/** Why a server cannot be built here, or null. */
export function missingInputs(name, root = ROOT) {
  const tool = join(root, 'tools', name);
  const missing = [];
  if (!existsSync(join(tool, 'node_modules/@nestjs/core'))) missing.push(`tools/${name}/node_modules`);
  const views = SERVERS[name].views;
  for (const f of views?.files ?? []) if (!existsSync(join(tool, views.from, f))) missing.push(`tools/${name}/${views.from}/${f}`);
  return missing.length ? missing : null;
}

async function buildOne(name, out, esbuild, { meta = false } = {}) {
  const spec = SERVERS[name];
  const tool = join(ROOT, 'tools', name);
  const tmp = join(out, `.${name}.tmp`);
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });

  const entryPoints = Object.fromEntries(spec.entries.map(([src, dest]) => [dest.replace(/\.js$/, ''), join(tool, src)]));
  const result = await esbuild.build({
    metafile: meta,
    entryPoints,
    outdir: tmp,
    bundle: true,
    splitting: spec.entries.length > 1,
    chunkNames: 'dist/chunks/[name]-[hash]',
    platform: 'node',
    format: 'esm',
    target: 'node24',
    minify: true,
    // Nest names providers and modules by class name in its logs and errors.
    keepNames: true,
    legalComments: 'none',
    absWorkingDir: tool,
    tsconfig: join(tool, 'tsconfig.json'),
    external: OPTIONAL_PEERS.flatMap((p) => [p, `${p}/*`]),
    banner: { js: BANNER },
    logLevel: 'error',
  });

  cpSync(join(tool, 'bin'), join(tmp, 'bin'), { recursive: true });
  for (const [src, dest] of spec.assets) {
    const from = src.startsWith('kit:') ? join(ROOT, src.slice(4)) : join(tool, src);
    cpSync(from, join(tmp, dest), { recursive: true });
  }
  if (spec.views) {
    for (const f of spec.views.files) cpSync(join(tool, spec.views.from, f), join(tmp, spec.views.to, f));
    for (const d of spec.views.dirs ?? []) {
      if (existsSync(join(tool, spec.views.from, d))) cpSync(join(tool, spec.views.from, d), join(tmp, spec.views.to, d), { recursive: true });
    }
  }
  const pkg = JSON.parse(readFileSync(join(tool, 'package.json'), 'utf8'));
  const manifest = { name, version: pkg.version, private: true, type: 'module', engines: { node: `>=${MIN_NODE}` } };
  writeFileSync(join(tmp, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);

  const dest = join(out, name);
  rmSync(dest, { recursive: true, force: true });
  renameSync(tmp, dest);
  // --meta: the external imports esbuild left in each output (the test checks them), beside the bundle, not in it.
  if (meta) writeFileSync(join(out, `.${name}.meta.json`), JSON.stringify(result.metafile));
  return { name, bytes: dirBytes(dest) };
}

/** Total size of the files under `dir`. */
export function dirBytes(dir) {
  let n = 0;
  for (const e of readdirSync(dir, { withFileTypes: true, recursive: true })) {
    if (e.isFile()) n += statSync(join(e.parentPath ?? e.path, e.name)).size;
  }
  return n;
}

/** @returns {Promise<number>} exit status */
export async function run(argv = []) {
  const { values } = parseArgs({
    args: argv,
    options: { strict: { type: 'boolean' }, out: { type: 'string' }, only: { type: 'string' }, meta: { type: 'boolean' } },
    strict: true,
  });
  const out = values.out ? resolve(values.out) : DEFAULT_OUT;
  const names = values.only ? values.only.split(',') : Object.keys(SERVERS);
  for (const n of names) {
    if (!SERVERS[n]) {
      console.error(`FAIL  unknown server ${n} (one of ${Object.keys(SERVERS).join(', ')})`);
      return 2;
    }
  }
  const esbuild = await import('esbuild');
  mkdirSync(out, { recursive: true });
  let failed = false;
  for (const name of names) {
    const missing = missingInputs(name);
    if (missing) {
      const how = `cd tools/${name} && pnpm install && pnpm build (Node >= ${MIN_NODE})`;
      console.error(`${values.strict ? 'FAIL' : 'WARN'}  skip ${name}: missing ${missing.join(', ')}; run: ${how}`);
      if (values.strict) failed = true;
      continue;
    }
    const { bytes } = await buildOne(name, out, esbuild, { meta: Boolean(values.meta) });
    console.log(`OK    ${relative(ROOT, join(out, name)) || join(out, name)} (${(bytes / 1024 / 1024).toFixed(1)} MB)`);
  }
  return failed ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = await run(process.argv.slice(2));
}
