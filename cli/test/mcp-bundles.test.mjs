// mcp-user-install REQ-001, REQ-002 AC3, REQ-008/009 (from the bundle): the self-contained MCP bundles the package
// ships. Builds into a temp folder (never cli/mcp/dist), so it needs the tools' node_modules and built views; without
// them the build cases are skipped with the reason. The handshake cases also need a Node >= 24.22.1.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { pathToFileURL } from 'node:url';

import { OPTIONAL_PEERS, SERVERS, dirBytes, missingInputs, run } from '../src/kit/mcp-bundle.mjs';
import { findNode } from '../src/mcp/node.mjs';

const NAMES = Object.keys(SERVERS);
const missing = NAMES.flatMap((n) => missingInputs(n) ?? []);
const skipBuild = missing.length ? `tools not built here: ${missing.join(', ')}` : false;
const node = findNode({ home: homedir() });
const skipRun = skipBuild || (!node.ok && node.message);

const out = mkdtempSync(join(tmpdir(), 'asdd-mcp-bundles-'));
after(() => rmSync(out, { recursive: true, force: true }));
before(async () => {
  if (!skipBuild) assert.equal(await run(['--strict', '--meta', '--out', out]), 0);
});

const REQUIRED = {
  'spec-drift': [
    'package.json',
    'bin/spec-drift.mjs',
    'dist/server/main.js',
    'dist/server/rules',
    'dist/server/methodology/validate-findings.cjs',
    'dist/server/semgrep',
    'dist/audit-dashboard.html',
    'dist/pr-review.html',
    'dist/security-dashboard.html',
    'dist/analysis-dashboard.html',
    'templates/ci/harness-gates.github.yml',
    'templates/ci/harness-gates.gitlab-ci.yml',
  ],
  knowledge: ['package.json', 'bin/knowledge.mjs', 'dist/server/main.js'],
  'qa-studio': ['package.json', 'bin/qa-studio.mjs', 'dist/main.js', 'dist/cli.js', 'dist/ui/testability.html', 'dist/ui/cases.html', 'dist/ui/coverage.html', 'dist/ui/triage.html'],
};
const MAX_MB = { 'spec-drift': 6, knowledge: 6, 'qa-studio': 12 };

test('mcp-user-install REQ-001 AC1/AC2, REQ-002 AC3: each bundle holds its launcher, code, assets, within its size bound', { skip: skipBuild }, () => {
  for (const name of NAMES) {
    const dir = join(out, name);
    const listed = new Set(readdirSync(dir, { recursive: true }).map(String));
    for (const f of REQUIRED[name]) assert.ok(listed.has(f), `${name} misses ${f}`);
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    assert.equal(pkg.type, 'module');
    assert.equal(pkg.engines.node, '>=24.22.1');
    assert.ok(!listed.has('node_modules'), `${name} ships node_modules`);
    const mb = dirBytes(dir) / 1024 / 1024;
    assert.ok(mb <= MAX_MB[name], `${name} is ${mb.toFixed(1)} MB > ${MAX_MB[name]} MB`);
  }
});

test('mcp-user-install REQ-002 AC3: no bundle imports an npm package at run time (only built-ins and the optional Nest peers)', { skip: skipBuild }, () => {
  // esbuild's own record of what each output still imports (external: true): string literals and generated code
  // that merely mention a package are not imports.
  const builtins = new Set(builtinModules);
  const allowed = (spec) => spec.startsWith('node:') || builtins.has(spec) || OPTIONAL_PEERS.some((p) => spec === p || spec.startsWith(`${p}/`));
  for (const name of NAMES) {
    const meta = JSON.parse(readFileSync(join(out, `.${name}.meta.json`), 'utf8'));
    const external = Object.values(meta.outputs).flatMap((o) => o.imports.filter((i) => i.external).map((i) => i.path));
    assert.ok(external.length > 0, `${name}: no external import recorded (node built-ins expected)`);
    assert.deepEqual([...new Set(external.filter((p) => !allowed(p)))], [], `${name} imports npm packages at run time`);
  }
});

/** Starts a bundle over stdio from an empty folder; answers roots/list with `root`; returns a request helper. */
function startServer(name, { root, env = {} } = {}) {
  const cwd = mkdtempSync(join(tmpdir(), `asdd-mcp-cwd-${name}-`));
  const child = spawn(node.path, [join(out, name, 'bin', `${name}.mjs`)], {
    cwd,
    env: { PATH: '/usr/bin:/bin', HOME: cwd, ...env },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const pending = new Map();
  let buf = '';
  let stderr = '';
  child.stderr.on('data', (d) => {
    stderr += d;
  });
  const send = (m) => child.stdin.write(`${JSON.stringify(m)}\n`);
  child.stdout.on('data', (d) => {
    buf += d;
    for (let i = buf.indexOf('\n'); i >= 0; i = buf.indexOf('\n')) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      const m = JSON.parse(line);
      if (m.method === 'roots/list') send({ jsonrpc: '2.0', id: m.id, result: { roots: root ? [{ uri: pathToFileURL(root).href, name: 'p' }] : [] } });
      else if (m.id !== undefined && pending.has(m.id)) pending.get(m.id)(m);
    }
  });
  let id = 0;
  const request = (method, params = {}) =>
    new Promise((resolve, reject) => {
      id += 1;
      const timer = setTimeout(() => reject(new Error(`${name} ${method} timed out; stderr: ${stderr.slice(-800)}`)), 30000);
      pending.set(id, (m) => {
        clearTimeout(timer);
        resolve(m);
      });
      send({ jsonrpc: '2.0', id, method, params });
    });
  const init = async () => {
    const r = await request('initialize', { protocolVersion: '2025-06-18', capabilities: { roots: { listChanged: true } }, clientInfo: { name: 'asdd-test', version: '0' } });
    send({ jsonrpc: '2.0', method: 'notifications/initialized' });
    return r;
  };
  const stop = () => {
    child.kill();
    rmSync(cwd, { recursive: true, force: true });
  };
  return { init, request, stop };
}

test('mcp-user-install REQ-001 AC3: every bundle answers initialize and tools/list from an empty folder, no node_modules', { skip: skipRun, timeout: 120000 }, async () => {
  const expected = { 'spec-drift': 'analyze_spec_drift', knowledge: 'knowledge_status', 'qa-studio': 'qa_project' };
  for (const name of NAMES) {
    const s = startServer(name);
    try {
      const init = await s.init();
      assert.equal(init.result?.serverInfo?.name, name, JSON.stringify(init));
      const tools = (await s.request('tools/list')).result?.tools?.map((t) => t.name) ?? [];
      assert.ok(tools.includes(expected[name]), `${name}: ${tools.join(',')}`);
    } finally {
      s.stop();
    }
  }
});

/** A minimal harness project: knowledge reads its registry for pipeline_status. */
function fixtureProject() {
  const root = mkdtempSync(join(tmpdir(), 'asdd-mcp-project-'));
  mkdirSync(join(root, '.harness/state'), { recursive: true });
  writeFileSync(join(root, '.harness/state/registry.json'), JSON.stringify({ schema_version: '3.0', slices: [{ slice_id: 'from-roots', phase: 'spec', status: 'in_progress' }] }));
  return root;
}

test('mcp-user-install REQ-008/REQ-009: knowledge and qa-studio answer for the client root, from the bundle (client roots)', { skip: skipRun, timeout: 120000 }, async () => {
  const project = fixtureProject();
  try {
    const qa = startServer('qa-studio', { root: project });
    try {
      await qa.init();
      const r = await qa.request('tools/call', { name: 'qa_project', arguments: {} });
      const p = r.result?.structuredContent?.project;
      assert.deepEqual(p, { root: project, source: 'client-roots' }, JSON.stringify(r).slice(0, 600));
    } finally {
      qa.stop();
    }
    const kn = startServer('knowledge', { root: project });
    try {
      await kn.init();
      // The fixture registry has one slice (the process working directory has none).
      const r = await kn.request('tools/call', { name: 'pipeline_status', arguments: {} });
      assert.equal(r.result?.structuredContent?.slices?.total, 1, JSON.stringify(r).slice(0, 600));
    } finally {
      kn.stop();
    }
  } finally {
    rmSync(project, { recursive: true, force: true });
  }
});
