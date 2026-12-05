/**
 * context-pack.test.mjs — codegraph contract and read-only probe (ADR-003, REQ-012 AC1 1.2.0).
 * Runs against a temp fixture repo only, never the kit's own .codegraph/ or a running daemon.
 *
 *   node --test cli/src/harness/context-pack.test.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, lstatSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const execFileP = promisify(execFile);

const CODEGRAPH_OK = spawnSync('codegraph', ['--version'], { stdio: 'ignore' }).status === 0;
const SKIP = CODEGRAPH_OK ? false : 'codegraph CLI not installed';

const SETUP_ENV = { ...process.env, DO_NOT_TRACK: '1', CODEGRAPH_NO_UPDATE_CHECK: '1' };
const PROD_ENV = { ...process.env };
const DAEMON_FILES = ['daemon.pid', 'daemon.log', 'daemon.sock'];
const SQLITE_TRANSIENT = ['codegraph.db-wal', 'codegraph.db-shm'];

function buildFixture() {
  const root = mkdtempSync(join(tmpdir(), 'asdd-context-'));
  const git = spawnSync('git', ['init', '-q', root], { stdio: 'ignore' });
  assert.equal(git.status, 0, 'git init failed');
  writeFileSync(join(root, 'a.mjs'), 'export function greetUser(name) {\n  return `hello ${name}`;\n}\n');
  writeFileSync(join(root, 'b.mjs'), "import { greetUser } from './a.mjs';\n");
  const init = spawnSync('codegraph', ['init', '-y', root], { cwd: root, env: SETUP_ENV, encoding: 'utf8' });
  assert.equal(init.status, 0, `codegraph init failed: ${init.stderr}`);
  return root;
}

function snapshot(root) {
  const out = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const abs = join(dir, name);
      const st = lstatSync(abs);
      const rel = relative(root, abs).split(sep).join('/');
      if (st.isDirectory()) {
        // REQ-012 AC1 (1.2.0) covers files: directory mtimes are not compared.
        walk(abs);
      } else if (st.isFile()) {
        const sha256 = createHash('sha256').update(readFileSync(abs)).digest('hex');
        out.push({ rel, type: 'file', size: st.size, sha256, mtimeMs: st.mtimeMs });
      } else {
        out.push({ rel, type: 'other', size: st.size, mtimeMs: st.mtimeMs });
      }
    }
  };
  walk(root);
  return out;
}

function daemonFiles(root) {
  return DAEMON_FILES.filter((f) => existsSync(join(root, '.codegraph', f)));
}

function sqliteTransients(root) {
  return SQLITE_TRANSIENT.filter((f) => existsSync(join(root, '.codegraph', f)));
}

function fixtureProcesses(root) {
  const ps = spawnSync('ps', ['-axww', '-o', 'pid=,command='], { encoding: 'utf8' });
  return (ps.stdout || '').split('\n').filter((l) => l.includes(root) && /codegraph/.test(l));
}

function run(root, args) {
  return execFileP('codegraph', args, {
    cwd: root,
    shell: false,
    timeout: 10000,
    maxBuffer: 256 * 1024 * 1024,
    windowsHide: true,
    env: PROD_ENV,
  });
}

// Sequential so the SQLite transients can be checked after each call returns.
async function adrCalls(root) {
  const call = async (label, args) => {
    const { stdout } = await run(root, args);
    assert.deepEqual(sqliteTransients(root), [], `SQLite -wal/-shm left behind after ${label}`);
    return JSON.parse(stdout);
  };
  const status = await call('status', ['status', '--json']);
  const nodeCount = status.nodeCount;
  const files = await call('files', ['files', '--json']);
  const query = await call('query', ['query', '--json', '-l', String(nodeCount), '']);
  const context = await call('context', ['context', '-f', 'json', '--no-code', '-n', '60', 'greetUser']);
  return { status, files, query, context };
}

test('TASK-002 REQ-012 AC1 (1.2.0): the four ADR-003 codegraph calls leave every fixture file unchanged, no SQLite transients or daemon left', { skip: SKIP }, async () => {
  const root = buildFixture();
  try {
    assert.deepEqual(daemonFiles(root), [], 'daemon files exist before the probe');
    const procsBefore = fixtureProcesses(root);
    const before = snapshot(root);
    const res = await adrCalls(root);
    assert.equal(res.status.initialized, true);
    const after = snapshot(root);
    assert.deepEqual(after, before);
    assert.deepEqual(daemonFiles(root), [], 'daemon files appeared after the probe');
    assert.deepEqual(fixtureProcesses(root), procsBefore, 'a codegraph process was spawned for the fixture');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-002 ADR-003 contract: empty query dump length equals status nodeCount', { skip: SKIP }, async () => {
  const root = buildFixture();
  try {
    const status = JSON.parse((await run(root, ['status', '--json'])).stdout);
    assert.equal(typeof status.nodeCount, 'number');
    assert.ok(status.nodeCount > 0, 'fixture index has no nodes');
    const dump = JSON.parse((await run(root, ['query', '--json', '-l', String(status.nodeCount), ''])).stdout);
    assert.ok(Array.isArray(dump), 'query --json did not return an array');
    assert.equal(dump.length, status.nodeCount);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// ── TASK-003: command contract (design §6.1, §6.3 U1…U8) ────────────────────────────────────────────────────────

const KIT = join(import.meta.dirname, '..', '..', '..');
const ASDD = join(KIT, 'cli', 'bin', 'asdd.mjs');

function usageFixture(slices = []) {
  const root = mkdtempSync(join(tmpdir(), 'asdd-context-'));
  if (slices) {
    const dir = join(root, '.harness', 'state');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'registry.json'), JSON.stringify({ slices: slices.map((slice_id) => ({ slice_id })) }));
  }
  return root;
}

const USAGE_CASES = [
  ['U1 unknown long option', ['x', '--foo']],
  ['U1 unknown short option', ['x', '-x']],
  ['U2 --budget without a value', ['x', '--budget']],
  ['U3 a value given to --json', ['x', '--json=yes']],
  ['U4 missing argument', []],
  ['U4 only flags', ['--json']],
  ['U5 empty argument', ['']],
  ['U5 whitespace-only argument', ['  ', ' ']],
  ...['0', '-5', '08', '+5', '1e3', '5.0', 'abc', ''].map((v) => [`U6 --budget=${JSON.stringify(v)}`, ['x', `--budget=${v}`]]),
  ['U6 --budget above MAX_SAFE_INTEGER', ['x', '--budget', '9007199254740992']],
  ['U7 --budget twice', ['x', '--budget', '5', '--budget', '6']],
  ['U7 --budget= and --budget', ['x', '--budget=5', '--budget', '5']],
  ['U8 a dash positional without --', ['-x']],
];

for (const [label, argv] of USAGE_CASES) {
  test(`TASK-003 REQ-007 AC3: ${label} exits 2 with empty stdout and a usage line on stderr`, () => {
    const root = usageFixture(['context-pack']);
    try {
      const r = spawnSync(process.execPath, [ASDD, 'context', ...argv], { cwd: root, encoding: 'utf8' });
      assert.equal(r.status, 2, `exit ${r.status}; stderr: ${r.stderr}`);
      assert.equal(r.stdout, '');
      assert.match(r.stderr, /\S/);
      assert.match(r.stderr, /usage: asdd context /);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
}

test('TASK-003 REQ-007 AC1: without --budget the budget is 8000; query mode splits the argument on whitespace', async () => {
  const { parseContextArgs } = await import('./context-pack.mjs');
  const root = usageFixture(['context-pack']);
  try {
    const p = parseContextArgs(['spec', 'vs  code'], root);
    assert.deepEqual(p, { argument: 'spec vs  code', mode: 'query', terms: ['spec', 'vs', 'code'], budget: 8000, json: false });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-003 REQ-007 AC2: --budget <n> and --json are honored; a slice id selects slice mode with terms split on "-"', async () => {
  const { parseContextArgs } = await import('./context-pack.mjs');
  const root = usageFixture(['context-pack']);
  try {
    assert.deepEqual(parseContextArgs(['context-pack', '--budget', '1200', '--json'], root),
      { argument: 'context-pack', mode: 'slice', terms: ['context', 'pack'], budget: 1200, json: true });
    assert.equal(parseContextArgs(['x', `--budget=${Number.MAX_SAFE_INTEGER}`], root).budget, Number.MAX_SAFE_INTEGER);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-003 REQ-007 AC3 U8: `context -- -x` is query mode with argument -x; --budget after -- is not counted', async () => {
  const { parseContextArgs } = await import('./context-pack.mjs');
  const root = usageFixture(['context-pack']);
  try {
    assert.deepEqual(parseContextArgs(['--', '-x'], root), { argument: '-x', mode: 'query', terms: ['-x'], budget: 8000, json: false });
    assert.equal(parseContextArgs(['--budget', '5', '--', '--budget', '6'], root).argument, '--budget 6');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-003 §6.1: a missing or unparseable registry falls back to query mode', async () => {
  const { parseContextArgs } = await import('./context-pack.mjs');
  const none = usageFixture(null);
  const bad = usageFixture([]);
  writeFileSync(join(bad, '.harness', 'state', 'registry.json'), '{not json');
  try {
    assert.equal(parseContextArgs(['context-pack'], none).mode, 'query');
    assert.equal(parseContextArgs(['context-pack'], bad).mode, 'query');
  } finally {
    rmSync(none, { recursive: true, force: true });
    rmSync(bad, { recursive: true, force: true });
  }
});

test('TASK-003 ADR-006: the pipeline stages are exported stubs until later tasks', async () => {
  const mod = await import('./context-pack.mjs');
  for (const name of ['buildContextPack', 'evaluateVerdicts', 'fitBudget', 'renderPack', 'estimateTokens']) {
    assert.equal(typeof mod[name], 'function', name);
  }
  assert.equal(typeof mod.run, 'function');
});

// ── TASK-004: Knowledge port (design §3.1, REQ-009 AC1) ─────────────────────────────────────────────────────────

const SYNC = join(KIT, 'cli', 'src', 'harness', 'sync-knowledge.mjs');

/**
 * A fixture repo with one slice: `.harness/specs/<slice>/requirements.md`, `.harness/features/<slice>.features.json`,
 * and `.harness/state/registry.json`. `spec.sync !== false` runs sync-knowledge.mjs with cwd = the fixture.
 * @param {{ slice?: string, requirements?: string, features?: object[], files?: Record<string, string>, sync?: boolean }} spec
 * @returns {string} the fixture root (the caller removes it)
 */
function makeFixtureRepo(spec = {}) {
  const slice = spec.slice ?? 'fixture-slice';
  const root = mkdtempSync(join(tmpdir(), 'asdd-context-'));
  const write = (rel, text) => {
    const abs = join(root, rel);
    mkdirSync(join(abs, '..'), { recursive: true });
    writeFileSync(abs, text);
  };
  write(
    `.harness/specs/${slice}/requirements.md`,
    spec.requirements ??
      `# Requirements: ${slice}\n\n## EARS Requirements\n\n### REQ-001 — Hand evaluation\n**Universal:** The system shall evaluate poker hands deterministically.\n`
  );
  write(
    `.harness/features/${slice}.features.json`,
    JSON.stringify({
      schema_version: '1.0',
      slice_id: slice,
      source_tasks: `.harness/specs/${slice}/tasks.md`,
      features: spec.features ?? [
        { id: 'F-01', title: 'Hand evaluator', status: 'passing', priority: 1, verification: ['unit'], req_ids: ['REQ-001'], scope_paths: ['src/eval.mjs'] },
      ],
    })
  );
  write('.harness/state/registry.json', JSON.stringify({ slices: [{ slice_id: slice }] }));
  for (const [rel, text] of Object.entries(spec.files ?? {})) write(rel, text);
  if (spec.sync !== false) {
    const r = spawnSync(process.execPath, [SYNC], { cwd: root, encoding: 'utf8' });
    assert.equal(r.status, 0, `sync-knowledge failed: ${r.stderr}`);
  }
  return root;
}

/** An openStore port that counts opens and closes around the real store. */
function countingOpenStore() {
  const calls = { open: 0, close: 0 };
  const port = async (root) => {
    calls.open += 1;
    const { openStore } = await import('./knowledge-store.mjs');
    const store = await openStore(root);
    return store && { ...store, close: () => { calls.close += 1; store.close(); } };
  };
  return { calls, port };
}

const OPTS = { argument: 'fixture-slice', mode: 'slice', terms: ['fixture', 'slice'], budget: 8000, json: false };

// ── Fake runCodegraph port (H-2 seam; Conventions "Seams"). Shapes follow the codegraph 1.6.2 probe (ADR-003). ──

const CG_STATUS = {
  initialized: true, version: '1.6.2', projectPath: '/abs/fixture', indexPath: '/abs/fixture/.codegraph',
  lastIndexed: '2026-11-29T00:00:00.000Z', fileCount: 1, nodeCount: 2,
};
const CG_FILES = [{ path: 'src/eval.mjs', language: 'javascript', nodeCount: 2, size: 40 }];
const CG_DUMP = [
  { node: { id: 'file:src/eval.mjs', kind: 'file', name: 'eval.mjs', filePath: 'src/eval.mjs', startLine: 1, endLine: 3 }, score: 1 },
  { node: { id: 'function:e1', kind: 'function', name: 'evaluate', filePath: 'src/eval.mjs', startLine: 1, endLine: 3 }, score: 1 },
];
const CG_CONTEXT = {
  query: 'fixture slice', summary: 'Found 1 relevant code symbols across 1 files.', entryPoints: [],
  nodes: [{ id: 'function:e1', kind: 'function', name: 'evaluate', filePath: 'src/eval.mjs', startLine: 1, endLine: 3 }],
  edges: [], codeBlocks: [], relatedFiles: ['src/eval.mjs'], stats: { nodeCount: 1, edgeCount: 0, fileCount: 1 },
};
const CG_DEFAULT = { status: CG_STATUS, files: CG_FILES, query: CG_DUMP, context: CG_CONTEXT };

/** An error as the runCodegraph port rejects with: `code` is 'ENOENT', 'EACCES', 'ETIMEDOUT', or an exit code. */
const cgError = (code) => Object.assign(new Error(`codegraph failed: ${code}`), { code });

/**
 * A fake runCodegraph port. `overrides[subcommand]` replaces the default response: an object (sent as JSON), a
 * string (sent as is), an Error (rejected), or a function of argv returning one of those. `port.calls` records argv.
 */
function fakeCodegraph(overrides = {}) {
  const calls = [];
  const port = async (args) => {
    calls.push(args);
    const r = args[0] in overrides ? overrides[args[0]] : CG_DEFAULT[args[0]];
    const v = typeof r === 'function' ? await r(args) : r;
    if (v instanceof Error) throw v;
    return { stdout: typeof v === 'string' ? v : JSON.stringify(v) };
  };
  port.calls = calls;
  return port;
}
/** A ready Codegraph index, so the Knowledge-side tests see no Codegraph degraded entry. */
const cgReady = fakeCodegraph();

test('TASK-004 REQ-009 AC1: a missing index file yields a `missing` Knowledge degraded entry and the store is not read', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = makeFixtureRepo();
  try {
    rmSync(join(root, '.harness', 'knowledge', 'edges.jsonl'));
    const { calls, port } = countingOpenStore();
    const pack = await buildContextPack(root, OPTS, { runCodegraph: cgReady, openStore: port });
    assert.deepEqual(pack.degraded, [{ source: 'Knowledge index', state: 'missing', files: ['.harness/knowledge/edges.jsonl'] }]);
    assert.deepEqual(calls, { open: 0, close: 0 });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-004 REQ-009 AC1: a never-synced repo names all three index files as missing', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = makeFixtureRepo({ sync: false });
  try {
    const pack = await buildContextPack(root, OPTS, { runCodegraph: cgReady });
    assert.deepEqual(pack.degraded, [{
      source: 'Knowledge index',
      state: 'missing',
      files: ['.harness/knowledge/nodes.jsonl', '.harness/knowledge/edges.jsonl', '.harness/knowledge/chunks.jsonl'],
    }]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-004 REQ-009 AC1: an edited spec yields a `stale` entry with the stale files; the stale store is still opened and closed once', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = makeFixtureRepo();
  try {
    const req = join(root, '.harness', 'specs', 'fixture-slice', 'requirements.md');
    writeFileSync(req, readFileSync(req, 'utf8').replace('deterministically', 'in constant time'));
    const { calls, port } = countingOpenStore();
    const pack = await buildContextPack(root, OPTS, { runCodegraph: cgReady, openStore: port });
    assert.deepEqual(pack.degraded, [{ source: 'Knowledge index', state: 'stale', files: ['.harness/knowledge/nodes.jsonl', '.harness/knowledge/chunks.jsonl'] }]);
    assert.deepEqual(calls, { open: 1, close: 1 });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-004 §3.1: check `ok` but openStore → null is handled as `missing` with .harness/knowledge/meta.json', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = makeFixtureRepo({ sync: false });
  try {
    const checkKnowledge = () => ({ state: 'ok', files: [], counts: { nodes: 0, edges: 0, chunks: 0 } });
    const pack = await buildContextPack(root, OPTS, { runCodegraph: cgReady, checkKnowledge });
    assert.deepEqual(pack.degraded, [{ source: 'Knowledge index', state: 'missing', files: ['.harness/knowledge/meta.json'] }]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-004 §3.1: a fresh index is not degraded; the store is opened once and closed once', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = makeFixtureRepo();
  try {
    const { calls, port } = countingOpenStore();
    const pack = await buildContextPack(root, OPTS, { runCodegraph: cgReady, openStore: port });
    assert.deepEqual(pack.degraded, []);
    assert.equal(pack.knowledge.state, 'ok');
    assert.deepEqual(calls, { open: 1, close: 1 });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// ── TASK-005: spec-side items (design §3.2, §3.3, ADR-001; REQ-001) ─────────────────────────────────────────────

const SPEC_REQS = `# Requirements: fixture-slice

## Overview
Poker hand evaluation for the fixture.

## EARS Requirements

### REQ-001 — Hand evaluation
**Universal:** The system shall evaluate poker hands deterministically.

### REQ-002 — Chip ledger
**Universal:** The system shall record every chip transfer in the ledger.

### AC-001 — Royal flush ranks highest
Given a royal flush, the evaluator ranks it above every other hand.
`;

/** Every chunk of the fixture's index, read with the real store (the test's oracle). */
async function allChunks(root, sliceId) {
  const { openStore } = await import('./knowledge-store.mjs');
  const store = await openStore(root);
  try {
    return await store.chunksForSearch(sliceId);
  } finally {
    store.close();
  }
}

const isSpecSide = (c) => /^(req|ac|spec):/.test(c.node);
const itemId = (c) => c.id.replace(/^chunk:/, '');
const byCodeUnits = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** The spec-side Pack items (REQ-001); TASK-006 appends the traced feature:/file: items after them. */
const specSideItems = (pack) => pack.items.filter((i) => /^(req|ac|spec):/.test(i.id));

test('TASK-005 REQ-001 AC1: slice mode lists every req:/ac:/spec: chunk of the slice as one item with its id, excerpt, and score 0', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = makeFixtureRepo({ requirements: SPEC_REQS });
  try {
    const chunks = (await allChunks(root, 'fixture-slice')).filter(isSpecSide);
    const pack = await buildContextPack(root, OPTS, { runCodegraph: cgReady });
    const expected = chunks.map(itemId).sort(byCodeUnits);
    assert.deepEqual(specSideItems(pack).map((i) => i.id), expected);
    assert.ok(expected.includes('req:fixture-slice:REQ-001'));
    assert.ok(expected.includes('req:fixture-slice:REQ-002'));
    assert.ok(expected.includes('ac:fixture-slice:AC-001'));
    assert.ok(expected.some((id) => /^spec:fixture-slice:requirements#[0-9a-f]{8}$/.test(id)));
    for (const item of specSideItems(pack)) {
      const chunk = chunks.find((c) => itemId(c) === item.id);
      assert.equal(item.excerpt, chunk.text, item.id);
      assert.equal(item.score, 0, item.id);
      assert.equal(item.type, item.id.split(':')[0], item.id);
      assert.deepEqual(item.parents, []);
      assert.deepEqual(item.labels, []);
    }
    // TASK-004 fields are kept.
    assert.deepEqual(pack.degraded, []);
    assert.equal(pack.knowledge.state, 'ok');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-005 REQ-001 AC1: slice mode leaves out the spec-side chunks of other slices and non-spec chunks', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = makeFixtureRepo({
    requirements: SPEC_REQS,
    files: { '.harness/specs/other-slice/requirements.md': '# Requirements: other\n\n### REQ-001 — Poker hands elsewhere\nThe system shall evaluate poker hands.\n' },
  });
  try {
    const pack = await buildContextPack(root, OPTS, { runCodegraph: cgReady });
    assert.ok(specSideItems(pack).length > 0);
    for (const item of specSideItems(pack)) assert.match(item.id, /^(req|ac|spec):fixture-slice:/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-005 REQ-001 AC2: query mode keeps the chunks with lexicalScore > 0 across slices, score descending then id ascending', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const { tokenize, lexicalScore } = await import('./knowledge-query.mjs');
  const root = makeFixtureRepo({
    requirements: SPEC_REQS,
    files: { '.harness/specs/other-slice/requirements.md': '# Requirements: other\n\n### REQ-001 — Poker hands elsewhere\nThe system shall evaluate poker hands.\n' },
  });
  try {
    const argument = 'poker hands';
    const opts = { argument, mode: 'query', terms: ['poker', 'hands'], budget: 8000, json: false };
    const tokens = tokenize(argument);
    const expected = (await allChunks(root))
      .filter(isSpecSide)
      .map((c) => ({ id: itemId(c), score: lexicalScore(tokens, c.text), text: c.text }))
      .filter((c) => c.score > 0)
      .sort((a, b) => b.score - a.score || byCodeUnits(a.id, b.id));
    assert.ok(expected.some((e) => e.id.startsWith('req:other-slice:')), 'the fixture matches another slice');
    assert.ok(!expected.some((e) => e.id === 'req:fixture-slice:REQ-002'), 'the ledger requirement does not match');
    const pack = await buildContextPack(root, opts, { runCodegraph: cgReady });
    assert.deepEqual(specSideItems(pack).map((i) => [i.id, i.score, i.excerpt]), expected.map((e) => [e.id, e.score, e.text]));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-005 REQ-001 AC2: query mode keeps the top 25 hits (SPEC_HITS) and breaks score ties by id in UTF-16 code-unit order', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  // 26 identical requirement bodies: every requirement hit has the same score, so their order is the id order alone.
  // Code units keep 001..022, B01, Z01, a01 (b02 is cut); localeCompare would keep a01, B01, b02 and cut Z01.
  const ids = Array.from({ length: 22 }, (_, i) => `REQ-${String(i + 1).padStart(3, '0')}`);
  ids.push('REQ-a01', 'REQ-B01', 'REQ-Z01', 'REQ-b02');
  const requirements = `# Requirements: fixture-slice\n\n${ids.map((id) => `### ${id} — Widget\nThe system shall render the widget.\n`).join('\n')}`;
  const root = makeFixtureRepo({ requirements });
  try {
    const opts = { argument: 'widget', mode: 'query', terms: ['widget'], budget: 8000, json: false };
    const { tokenize, lexicalScore } = await import('./knowledge-query.mjs');
    const scored = (await allChunks(root))
      .filter(isSpecSide)
      .map((c) => ({ id: itemId(c), score: lexicalScore(tokenize('widget'), c.text) }))
      .filter((c) => c.score > 0);
    const reqIds = ids.map((id) => `req:fixture-slice:${id}`);
    for (const id of reqIds) assert.ok(scored.some((c) => c.id === id), `fixture indexes ${id}`);
    const reqScore = scored.find((c) => c.id === reqIds[0]).score;
    assert.ok(reqIds.every((id) => scored.find((c) => c.id === id).score === reqScore), 'every requirement ties');
    const expected = scored.sort((a, b) => b.score - a.score || byCodeUnits(a.id, b.id)).slice(0, 25);
    const pack = await buildContextPack(root, opts, { runCodegraph: cgReady });
    assert.equal(specSideItems(pack).length, 25);
    assert.deepEqual(specSideItems(pack).map((i) => [i.id, i.score]), expected.map((e) => [e.id, e.score]));
    const kept = specSideItems(pack).map((i) => i.id);
    for (const id of ['REQ-B01', 'REQ-Z01', 'REQ-a01']) assert.ok(kept.includes(`req:fixture-slice:${id}`), id);
    assert.ok(!kept.includes('req:fixture-slice:REQ-b02'), 'REQ-b02 is the 26th hit and is cut');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-005 REQ-001 AC2: a query with no lexical match yields no items', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = makeFixtureRepo({ requirements: SPEC_REQS });
  try {
    const opts = { argument: 'zebra quasar', mode: 'query', terms: ['zebra', 'quasar'], budget: 8000, json: false };
    const pack = await buildContextPack(root, opts, { runCodegraph: cgReady });
    assert.deepEqual(specSideItems(pack), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-005 REQ-001 AC3: an excerpt is its own chunk text, never the full spec file', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = makeFixtureRepo({ requirements: SPEC_REQS });
  try {
    const pack = await buildContextPack(root, OPTS, { runCodegraph: cgReady });
    const file = readFileSync(join(root, '.harness', 'specs', 'fixture-slice', 'requirements.md'), 'utf8');
    const req2 = specSideItems(pack).find((i) => i.id === 'req:fixture-slice:REQ-002');
    assert.ok(req2.excerpt.includes('chip transfer'));
    assert.ok(!req2.excerpt.includes('royal flush'));
    for (const item of specSideItems(pack)) {
      assert.notEqual(item.excerpt, file, item.id);
      assert.ok(!item.excerpt.includes(file.trim()), item.id);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-005 §3.3: a degraded missing index yields no items and does not throw', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = makeFixtureRepo({ sync: false });
  try {
    const pack = await buildContextPack(root, OPTS, { runCodegraph: cgReady });
    assert.deepEqual(specSideItems(pack), []);
    assert.equal(pack.knowledge.state, 'missing');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// ── TASK-006: trace Requirement → Feature → file (design §3.2, §3.3, §7; REQ-002, REQ-012 AC5/AC6) ─────────────

const TRACE_FEATURES = [
  { id: 'F-01', title: 'Evaluator', status: 'passing', priority: 1, verification: ['unit'], req_ids: ['REQ-001'], scope_paths: ['src/shared.mjs', 'src/eval'] },
  { id: 'F-02', title: 'Library', status: 'passing', priority: 1, verification: ['unit'], req_ids: ['REQ-001'], scope_paths: ['src/shared.mjs', 'src/lib/*.mjs'] },
  { id: 'F-03', title: 'Absolute', status: 'pending', priority: 2, verification: ['unit'], req_ids: ['REQ-002'], scope_paths: ['/etc/passwd', 'src/missing.mjs'] },
  { id: 'F-04', title: 'Escape', status: 'pending', priority: 2, verification: ['unit'], req_ids: ['REQ-002'], scope_paths: ['../outside-secret.mjs', '.env', '.env.local'] },
];
const OTHER_FEATURES = JSON.stringify({
  schema_version: '1.0',
  slice_id: 'other-slice',
  features: [{ id: 'F-09', title: 'Other', status: 'passing', priority: 1, verification: ['unit'], req_ids: ['REQ-001'], scope_paths: ['src/other.mjs', '/abs/other'] }],
});
const TRACE_FILES = {
  'src/shared.mjs': 'export const shared = 1;\n',
  'src/eval/a.mjs': 'export const a = 1;\n',
  'src/eval/b.mjs': 'export const b = 1;\n',
  'src/lib/x.mjs': 'export const x = 1;\n',
  'src/lib/y.txt': 'not matched by the glob\n',
  'src/other.mjs': 'export const other = 1;\n',
  '.env': 'SECRET=do-not-read\n',
  '.harness/features/other-slice.features.json': OTHER_FEATURES,
};
const traceRepo = () => makeFixtureRepo({ requirements: SPEC_REQS, features: TRACE_FEATURES, files: TRACE_FILES });
const byIdOf = (pack, id) => pack.items.find((i) => i.id === id);

test('TASK-006 REQ-002 AC1: each matched Requirement lists its implementing Features, and each Feature its covered files', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = traceRepo();
  try {
    const pack = await buildContextPack(root, OPTS, { runCodegraph: cgReady });
    const f1 = byIdOf(pack, 'feature:fixture-slice:F-01');
    const f3 = byIdOf(pack, 'feature:fixture-slice:F-03');
    assert.equal(f1.type, 'feature');
    assert.deepEqual(f1.parents, ['req:fixture-slice:REQ-001']);
    assert.deepEqual(f3.parents, ['req:fixture-slice:REQ-002']);
    assert.deepEqual(f1.files, ['src/eval/a.mjs', 'src/eval/b.mjs', 'src/shared.mjs']);
    const a = byIdOf(pack, 'file:src/eval/a.mjs');
    assert.equal(a.type, 'file');
    assert.deepEqual(a.parents, ['feature:fixture-slice:F-01']);
    assert.equal(a.missing, false);
    // Features of other slices are not reached from this slice's Requirements.
    assert.equal(byIdOf(pack, 'feature:other-slice:F-09'), undefined);
    assert.equal(byIdOf(pack, 'file:src/other.mjs'), undefined);
    assert.equal(new Set(pack.items.map((i) => i.id)).size, pack.items.length, 'Pack item identity');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-006 REQ-002 AC2: a directory and a glob entry are expanded to one item per covered file; a missing literal path is a missing file item', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = traceRepo();
  try {
    const pack = await buildContextPack(root, OPTS, { runCodegraph: cgReady });
    const files = pack.items.filter((i) => i.type === 'file').map((i) => i.id).sort(byCodeUnits);
    assert.deepEqual(files, [
      'file:.env', 'file:.env.local', 'file:src/eval/a.mjs', 'file:src/eval/b.mjs', 'file:src/lib/x.mjs',
      'file:src/missing.mjs', 'file:src/shared.mjs',
    ]);
    assert.equal(byIdOf(pack, 'file:src/eval'), undefined, 'no item for the directory itself');
    assert.equal(byIdOf(pack, 'file:src/lib/y.txt'), undefined, 'the glob does not match y.txt');
    assert.equal(byIdOf(pack, 'file:src/missing.mjs').missing, true);
    assert.equal(byIdOf(pack, 'file:src/lib/x.mjs').missing, false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-006 REQ-002 AC3: an absolute and a `..` scope entry each give one `invalid scope path` notice with slice and Feature id, no item, and no entry text', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = traceRepo();
  try {
    const pack = await buildContextPack(root, OPTS, { runCodegraph: cgReady });
    assert.deepEqual(pack.notices, [
      { notice: 'invalid scope path', slice_id: 'fixture-slice', feature_id: 'F-03' },
      { notice: 'invalid scope path', slice_id: 'fixture-slice', feature_id: 'F-04' },
    ]);
    const owned = pack.owned === 'unknown' ? [] : [...pack.owned];
    const text = JSON.stringify({ ...pack, owned });
    for (const leak of ['passwd', 'outside-secret', '/abs/other']) assert.ok(!text.includes(leak), leak);
    assert.deepEqual(byIdOf(pack, 'feature:fixture-slice:F-03').scopes, ['src/missing.mjs']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-006 REQ-002 AC4: a file covered by two Features is one item with both Features as parents', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = traceRepo();
  try {
    const pack = await buildContextPack(root, OPTS, { runCodegraph: cgReady });
    const shared = pack.items.filter((i) => i.id === 'file:src/shared.mjs');
    assert.equal(shared.length, 1);
    assert.deepEqual(shared[0].parents, ['feature:fixture-slice:F-01', 'feature:fixture-slice:F-02']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-006 REQ-002 AC5: an IMPLEMENTS_REQ edge from a Feature that does not exist is ignored', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = traceRepo();
  try {
    const { openStore } = await import('./knowledge-store.mjs');
    const ghost = 'feature:fixture-slice:F-GHOST';
    const dangling = async (r) => {
      const store = await openStore(r);
      return {
        ...store,
        edgesIncident: async (id) => {
          const edges = await store.edgesIncident(id);
          return id === 'req:fixture-slice:REQ-002' ? [{ from: ghost, to: id, rel: 'IMPLEMENTS_REQ' }, ...edges] : edges;
        },
        close: () => store.close(),
      };
    };
    assert.equal(await (await openStore(root)).nodeById(ghost), null, 'the ghost Feature has no node');
    const pack = await buildContextPack(root, OPTS, { runCodegraph: cgReady, openStore: dangling });
    assert.equal(byIdOf(pack, ghost), undefined);
    assert.deepEqual(
      pack.items.filter((i) => i.type === 'feature' && i.parents.includes('req:fixture-slice:REQ-002')).map((i) => i.id),
      ['feature:fixture-slice:F-03', 'feature:fixture-slice:F-04']
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-006 Definitions "Owned file": the owned set expands every Feature of every slice; it is `unknown` while Knowledge is missing', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = traceRepo();
  try {
    const pack = await buildContextPack(root, OPTS, { runCodegraph: cgReady });
    assert.ok(pack.owned instanceof Set);
    assert.deepEqual([...pack.owned].sort(byCodeUnits), [
      '.env', 'src/eval/a.mjs', 'src/eval/b.mjs', 'src/lib/x.mjs', 'src/other.mjs', 'src/shared.mjs',
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
  const bare = makeFixtureRepo({ sync: false });
  try {
    const pack = await buildContextPack(bare, OPTS, { runCodegraph: cgReady });
    assert.equal(pack.owned, 'unknown');
    assert.deepEqual(pack.notices, []);
  } finally {
    rmSync(bare, { recursive: true, force: true });
  }
});

test('TASK-006 REQ-012 AC6: a covered `.env*` file becomes a file item by existence only and is never opened', async () => {
  const fs = await import('node:fs');
  const { syncBuiltinESMExports } = await import('node:module');
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = traceRepo();
  const opened = [];
  const names = ['readFileSync', 'openSync', 'readFile', 'open', 'createReadStream'];
  const saved = Object.fromEntries(names.map((n) => [n, fs.default[n]]));
  for (const n of names) {
    fs.default[n] = function (p, ...rest) {
      if (/(^|[\\/])\.env[^\\/]*$/.test(String(p))) opened.push(`${n}:${p}`);
      return saved[n].call(this, p, ...rest);
    };
  }
  syncBuiltinESMExports();
  try {
    const pack = await buildContextPack(root, OPTS, { runCodegraph: cgReady });
    assert.equal(byIdOf(pack, 'file:.env').missing, false);
    assert.equal(byIdOf(pack, 'file:.env.local').missing, true);
    assert.deepEqual(opened, []);
  } finally {
    Object.assign(fs.default, saved);
    syncBuiltinESMExports();
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-006 REQ-012 AC5: every traced file id is repository-relative with forward slashes', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = traceRepo();
  try {
    const pack = await buildContextPack(root, OPTS, { runCodegraph: cgReady });
    const paths = pack.items.filter((i) => i.type === 'file').map((i) => i.id.slice('file:'.length));
    assert.ok(paths.length > 0);
    for (const p of paths) {
      assert.ok(!p.startsWith('/') && !/^[A-Za-z]:/.test(p) && !p.includes('\\') && !p.split('/').includes('..'), p);
      assert.ok(!p.includes(root), p);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// ── TASK-007: codegraph port (design §3.1, §9, ADR-003; REQ-009 AC2 AC3, REQ-012 AC3) ───────────────────────────

const CG_SOURCE = 'Codegraph index';
const codegraphEntries = (pack) => pack.degraded.filter((d) => d.source === CG_SOURCE);
const STATUS_ARGV = ['status', '--json'];
const FILES_ARGV = ['files', '--json'];
const queryArgv = (n) => ['query', '--json', '-l', String(n), ''];
const contextArgv = (terms) => ['context', '-f', 'json', '--no-code', '-n', '60', ...terms];

/** Asserts exactly one degraded Codegraph entry with `state`, no Codegraph symbols, and no symbol items. */
function assertCodegraphDegraded(pack, state) {
  assert.deepEqual(codegraphEntries(pack), [{ source: CG_SOURCE, state }]);
  assert.equal(pack.codegraph.state, state);
  assert.deepEqual(pack.codegraph.files, []);
  assert.deepEqual(pack.codegraph.nodes, []);
  assert.equal(pack.codegraph.context, null);
  assert.deepEqual(pack.items.filter((i) => i.type === 'symbol'), []);
}

test('TASK-007 ADR-003: status first, then files, the full query dump, and context with the exact argv arrays', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = makeFixtureRepo();
  try {
    const port = fakeCodegraph();
    const pack = await buildContextPack(root, OPTS, { runCodegraph: port });
    assert.deepEqual(port.calls[0], STATUS_ARGV);
    assert.deepEqual(
      port.calls.slice(1).sort((a, b) => byCodeUnits(a[0], b[0])),
      [contextArgv(['fixture', 'slice']), FILES_ARGV, queryArgv(2)]
    );
    assert.equal(port.calls.length, 4);
    assert.deepEqual(codegraphEntries(pack), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-007 ADR-003: query-mode terms go to context unchanged; the dump limit is String(nodeCount)', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = makeFixtureRepo();
  try {
    const dump = Array.from({ length: 9045 }, (_, i) => ({ node: { id: `n${i}`, kind: 'function', name: `f${i}`, filePath: 'a.mjs', startLine: i } }));
    const port = fakeCodegraph({ status: { ...CG_STATUS, nodeCount: 9045 }, query: dump });
    const opts = { argument: 'hand  evaluator', mode: 'query', terms: ['hand', 'evaluator'], budget: 8000, json: false };
    const pack = await buildContextPack(root, opts, { runCodegraph: port });
    assert.ok(port.calls.some((a) => JSON.stringify(a) === JSON.stringify(queryArgv(9045))));
    assert.ok(port.calls.some((a) => JSON.stringify(a) === JSON.stringify(contextArgv(['hand', 'evaluator']))));
    assert.equal(pack.codegraph.nodes.length, 9045);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-007 §3.1 §9: status starts before the Knowledge check and is awaited after it', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = makeFixtureRepo();
  try {
    const log = [];
    let release;
    const gate = new Promise((r) => { release = r; });
    const port = fakeCodegraph({
      status: async () => { log.push('status:start'); await gate; log.push('status:end'); return CG_STATUS; },
    });
    const { checkKnowledgeIndex } = await import('./knowledge-check.mjs');
    const checkKnowledge = (r) => { log.push('check'); release(); return checkKnowledgeIndex(r); };
    const pack = await buildContextPack(root, OPTS, { runCodegraph: port, checkKnowledge });
    assert.deepEqual(log, ['status:start', 'check', 'status:end']);
    assert.deepEqual(pack.degraded, []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-007 ADR-003: a ready index keeps files, dump nodes, and context; only initialized and nodeCount of status', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = makeFixtureRepo();
  try {
    const pack = await buildContextPack(root, OPTS, { runCodegraph: fakeCodegraph() });
    assert.deepEqual(pack.codegraph, {
      state: 'ok',
      status: { initialized: true, nodeCount: 2 },
      files: CG_FILES,
      nodes: CG_DUMP.map((e) => e.node),
      context: CG_CONTEXT,
    });
    const text = JSON.stringify(pack.codegraph);
    for (const leaked of ['projectPath', 'indexPath', 'lastIndexed', '/abs/fixture', '1.6.2']) assert.ok(!text.includes(leaked), leaked);
    // TASK-008 lists the one `function` node of the dump (the traced src/eval.mjs and `context` reach it): one item.
    assert.deepEqual(pack.items.filter((i) => i.type === 'symbol').map((i) => [i.id, i.parents]), [['sym:src/eval.mjs:1:evaluate', ['file:src/eval.mjs']]]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-007 REQ-009 AC2: spawn ENOENT or EACCES yields one `codegraph missing` entry and no further call', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = makeFixtureRepo();
  try {
    for (const code of ['ENOENT', 'EACCES']) {
      const port = fakeCodegraph({ status: cgError(code) });
      const pack = await buildContextPack(root, OPTS, { runCodegraph: port });
      assertCodegraphDegraded(pack, 'codegraph missing');
      assert.deepEqual(port.calls, [STATUS_ARGV]);
      assert.deepEqual(pack.degraded, [{ source: CG_SOURCE, state: 'codegraph missing' }], 'Knowledge stays ok');
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-007 REQ-009 AC3: `initialized: false` yields one `not initialized` entry and no further call', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = makeFixtureRepo();
  try {
    const port = fakeCodegraph({ status: { initialized: false, version: '1.6.2', projectPath: '/abs', lastIndexed: null } });
    const pack = await buildContextPack(root, OPTS, { runCodegraph: port });
    assertCodegraphDegraded(pack, 'not initialized');
    assert.deepEqual(port.calls, [STATUS_ARGV]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-007 ADR-003: a dump shorter than nodeCount is `not initialized` (fail closed), never zero symbols', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = makeFixtureRepo();
  try {
    const pack = await buildContextPack(root, OPTS, { runCodegraph: fakeCodegraph({ query: CG_DUMP.slice(0, 1) }) });
    assertCodegraphDegraded(pack, 'not initialized');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-007 §3.1: a non-zero exit, a timeout, or unparseable JSON on any call yields exactly one `not initialized` entry', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = makeFixtureRepo();
  try {
    const cases = [
      { status: 'not json' },
      { status: cgError(1) },
      { status: { initialized: true } }, // no nodeCount
      { files: cgError(1) },
      { files: '{"oops":' },
      { query: cgError('ETIMEDOUT') },
      { context: cgError('ETIMEDOUT') },
      { context: '' },
      { files: cgError(2), query: cgError('ETIMEDOUT'), context: 'nope' },
    ];
    for (const overrides of cases) {
      const pack = await buildContextPack(root, OPTS, { runCodegraph: fakeCodegraph(overrides) });
      assertCodegraphDegraded(pack, 'not initialized');
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-007 §3.1: Knowledge and Codegraph degrade independently, Knowledge first in gather order', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = makeFixtureRepo({ sync: false });
  try {
    const pack = await buildContextPack(root, OPTS, { runCodegraph: fakeCodegraph({ status: cgError('ENOENT') }) });
    assert.deepEqual(pack.degraded.map((d) => [d.source, d.state]), [['Knowledge index', 'missing'], [CG_SOURCE, 'codegraph missing']]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-007 REQ-012 AC3: the production port runs execFile("codegraph", argv, { cwd, shell: false, ADR-003 options }) with no env', async () => {
  const { codegraphPort } = await import('./context-pack.mjs');
  const seen = [];
  const exec = (file, args, options, cb) => {
    seen.push({ file, args, options });
    cb(null, '{"initialized":true}', 'ignored stderr');
  };
  const port = codegraphPort('/repo/root', exec);
  assert.deepEqual(await port(['status', '--json']), { stdout: '{"initialized":true}' });
  assert.deepEqual(seen, [{
    file: 'codegraph',
    args: ['status', '--json'],
    options: { cwd: '/repo/root', shell: false, timeout: 10000, maxBuffer: 256 * 1024 * 1024, windowsHide: true },
  }]);
  assert.ok(!('env' in seen[0].options), 'adapter env: none (TASK-002)');
});

test('TASK-007 Conventions "Seams": the production port rejects with code ENOENT/EACCES, the exit code, or ETIMEDOUT', async () => {
  const { codegraphPort } = await import('./context-pack.mjs');
  const failing = (err) => codegraphPort('/r', (_f, _a, _o, cb) => cb(err, '', ''));
  const codeOf = async (err) => (await failing(err)(['status', '--json']).then(() => assert.fail('resolved'), (e) => e)).code;
  assert.equal(await codeOf(Object.assign(new Error('spawn codegraph ENOENT'), { code: 'ENOENT' })), 'ENOENT');
  assert.equal(await codeOf(Object.assign(new Error('spawn codegraph EACCES'), { code: 'EACCES' })), 'EACCES');
  assert.equal(await codeOf(Object.assign(new Error('Command failed'), { code: 1 })), 1);
  assert.equal(await codeOf(Object.assign(new Error('Command failed'), { code: null, killed: true, signal: 'SIGTERM' })), 'ETIMEDOUT');
});

test('TASK-007 REQ-012 AC3: the source spawns codegraph only through execFile with shell: false', async () => {
  const src = readFileSync(join(KIT, 'cli', 'src', 'harness', 'context-pack.mjs'), 'utf8');
  assert.match(src, /exec\('codegraph', args, \{ \.\.\.CODEGRAPH_OPTIONS, cwd: root \}/);
  assert.match(src, /CODEGRAPH_OPTIONS = Object\.freeze\(\{ shell: false, timeout: 10000, maxBuffer: 256 \* 1024 \* 1024, windowsHide: true \}\)/);
  assert.ok(!/\bexec\(\s*['"`]/.test(src.replace("exec('codegraph'", '')), 'no other exec call');
  assert.ok(!/shell:\s*true/.test(src));
});

test('TASK-007 REQ-009 AC3: the default port on a repository without a codegraph index degrades to `not initialized`', { skip: SKIP }, async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = makeFixtureRepo();
  try {
    const pack = await buildContextPack(root, OPTS);
    assertCodegraphDegraded(pack, 'not initialized');
    assert.ok(!existsSync(join(root, '.codegraph')), 'the command created no index');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// ── TASK-008: code side — symbols, `not indexed`, vendored filter (design §3.2, §3.3, §4.1; REQ-003, REQ-012 AC6) ──

const VENDOR_HEADER = '// GENERATED from cli/src/harness/eval.mjs by `asdd kit vendor` — do not edit\n';
const CODE_FEATURES = [
  { id: 'F-01', title: 'Evaluator', status: 'passing', priority: 1, verification: ['unit'], req_ids: ['REQ-001'], scope_paths: ['src/eval.mjs', 'src/vendored.mjs', 'src/unindexed.mjs'] },
];
const CODE_FILES = {
  'src/eval.mjs': 'import { x } from "./x.mjs";\nexport function evaluate() {}\nexport class Hand {}\n',
  'src/vendored.mjs': `${VENDOR_HEADER}export function vend() {}\n`,
  'src/unindexed.mjs': 'export const u = 1;\n',
  'src/other.mjs': 'export function other() {}\n',
  'tools/v2.mjs': `${VENDOR_HEADER}export function v2() {}\n`,
};
const codeRepo = (spec = {}) => makeFixtureRepo({ features: CODE_FEATURES, files: CODE_FILES, ...spec });
/** A codegraph node as the 1.6.2 dump gives it, with fields beyond the four the pack may read. */
const cgNode = (kind, name, filePath, startLine) => ({
  id: `${kind}:${filePath}:${name}`, kind, name, qualifiedName: `${filePath}::QUALIFIED::${name}`, filePath, startLine,
  endLine: startLine + 1, signature: 'SIGNATURE-LEAK', docstring: 'DOCSTRING-LEAK', language: 'javascript',
});
const CODE_NODES = [
  cgNode('file', 'eval.mjs', 'src/eval.mjs', 1),
  cgNode('import', 'x', 'src/eval.mjs', 1),
  cgNode('function', 'evaluate', 'src/eval.mjs', 2),
  cgNode('class', 'Hand', 'src/eval.mjs', 3),
  cgNode('file', 'vendored.mjs', 'src/vendored.mjs', 1),
  cgNode('function', 'vend', 'src/vendored.mjs', 2),
  cgNode('function', 'other', 'src/other.mjs', 1),
];
/** A ready fake index over `nodes`; `files` defaults to every distinct filePath of `nodes`; `context` lists `ctx`. */
function cgIndex(nodes, ctx = [], files = [...new Set(nodes.map((n) => n.filePath))]) {
  return fakeCodegraph({
    status: { ...CG_STATUS, nodeCount: nodes.length },
    files: files.map((path) => ({ path, language: 'javascript', nodeCount: 1, size: 10 })),
    query: nodes.map((node) => ({ node, score: 1 })),
    context: { ...CG_CONTEXT, entryPoints: [], nodes: ctx, relatedFiles: [] },
  });
}
const symbolItems = (pack) => pack.items.filter((i) => i.type === 'symbol');

/** Wraps fs functions (default export + ESM named bindings) with `spy(name, args)`; returns the restore function. */
async function spyFs(names, spy) {
  const fs = await import('node:fs');
  const { syncBuiltinESMExports } = await import('node:module');
  const saved = Object.fromEntries(names.map((n) => [n, fs.default[n]]));
  for (const n of names) {
    fs.default[n] = function (...args) {
      spy(n, args);
      return saved[n].apply(this, args);
    };
  }
  syncBuiltinESMExports();
  return () => {
    Object.assign(fs.default, saved);
    syncBuiltinESMExports();
  };
}

test('TASK-008 REQ-003 AC1 AC4: the vendored traced file and its symbols are left out (vendored_left_out 1); a non-vendored traced file lists every non-file/import symbol', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = codeRepo();
  try {
    const pack = await buildContextPack(root, OPTS, { runCodegraph: cgIndex(CODE_NODES) });
    assert.equal(byIdOf(pack, 'file:src/vendored.mjs'), undefined);
    assert.ok(!pack.items.some((i) => i.id.startsWith('sym:src/vendored.mjs:')));
    assert.equal(pack.vendored_left_out, 1);
    const evalSyms = symbolItems(pack).filter((i) => i.id.startsWith('sym:src/eval.mjs:'));
    assert.deepEqual(evalSyms, [
      { id: 'sym:src/eval.mjs:2:evaluate', type: 'symbol', verdict: null, labels: [], score: 0, parents: ['file:src/eval.mjs'], kind: 'function', name: 'evaluate', location: 'src/eval.mjs:2', path: 'src/eval.mjs' },
      { id: 'sym:src/eval.mjs:3:Hand', type: 'symbol', verdict: null, labels: [], score: 0, parents: ['file:src/eval.mjs'], kind: 'class', name: 'Hand', location: 'src/eval.mjs:3', path: 'src/eval.mjs' },
    ].sort((a, b) => byCodeUnits(a.id, b.id)));
    // Symbols of an untraced file are not listed from the dump.
    assert.equal(byIdOf(pack, 'sym:src/other.mjs:1:other'), undefined);
    assert.ok(byIdOf(pack, 'file:src/eval.mjs'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-008 REQ-003 AC2: query-term symbols from `context` are items; one reached twice is one item; file/import and vendored ones are not', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = codeRepo();
  try {
    const ctx = [CODE_NODES[2], CODE_NODES[6], CODE_NODES[5], CODE_NODES[1], cgNode('function', 'v2', 'tools/v2.mjs', 2)];
    const opts = { argument: 'evaluate other', mode: 'query', terms: ['evaluate', 'other'], budget: 8000, json: false };
    const pack = await buildContextPack(root, opts, { runCodegraph: cgIndex(CODE_NODES, ctx) });
    const other = byIdOf(pack, 'sym:src/other.mjs:1:other');
    assert.deepEqual(other, { id: 'sym:src/other.mjs:1:other', type: 'symbol', verdict: null, labels: [], score: 0, parents: [], kind: 'function', name: 'other', location: 'src/other.mjs:1', path: 'src/other.mjs' });
    assert.equal(pack.items.filter((i) => i.id === 'sym:src/eval.mjs:2:evaluate').length, 1);
    assert.equal(new Set(pack.items.map((i) => i.id)).size, pack.items.length, 'Pack item identity');
    assert.ok(!pack.items.some((i) => i.id.includes(':x') || i.id.includes('vend') || i.id.includes('v2')));
    // REQ-001 matches `evaluate`, so src/vendored.mjs is traced and in `context`; tools/v2.mjs only in `context`: 2 files.
    assert.equal(pack.vendored_left_out, 2);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-008 REQ-003 AC2: a symbol reached as a traced-file symbol and a query-term symbol is one item with the file parent', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = codeRepo();
  try {
    const pack = await buildContextPack(root, OPTS, { runCodegraph: cgIndex(CODE_NODES, [CODE_NODES[2]]) });
    const hits = pack.items.filter((i) => i.id === 'sym:src/eval.mjs:2:evaluate');
    assert.equal(hits.length, 1);
    assert.deepEqual(hits[0].parents, ['file:src/eval.mjs']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-008 REQ-003 AC3: a traced file not listed by `files --json` has the label `not indexed`; a listed one has none', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = codeRepo();
  try {
    const pack = await buildContextPack(root, OPTS, { runCodegraph: cgIndex(CODE_NODES) });
    assert.deepEqual(byIdOf(pack, 'file:src/unindexed.mjs').labels, ['not indexed']);
    assert.deepEqual(byIdOf(pack, 'file:src/eval.mjs').labels, []);
    for (const item of pack.items) assert.equal(item.verdict, null, `verdicts are TASK-009/010: ${item.id}`);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-008 REQ-003 AC3: while the Codegraph index is degraded no file is labelled `not indexed` and no symbol is listed', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = codeRepo();
  try {
    const pack = await buildContextPack(root, OPTS, { runCodegraph: fakeCodegraph({ status: cgError('ENOENT') }) });
    assert.ok(byIdOf(pack, 'file:src/unindexed.mjs'));
    for (const item of pack.items) assert.ok(!item.labels.includes('not indexed'), item.id);
    assert.deepEqual(symbolItems(pack), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-008 §3.2: an import-only traced file has 0 symbol items', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const features = [{ ...CODE_FEATURES[0], scope_paths: ['src/imports.mjs'] }];
  const root = codeRepo({ features, files: { 'src/imports.mjs': 'import "./a.mjs";\n' } });
  try {
    const nodes = [cgNode('file', 'imports.mjs', 'src/imports.mjs', 1), cgNode('import', 'a', 'src/imports.mjs', 1)];
    const pack = await buildContextPack(root, OPTS, { runCodegraph: cgIndex(nodes) });
    assert.deepEqual(byIdOf(pack, 'file:src/imports.mjs').labels, []);
    assert.deepEqual(symbolItems(pack), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-008 §4.1: only kind, name, filePath, startLine reach a symbol item; a node with an unusable field is skipped', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = codeRepo();
  try {
    const bad = [
      { ...cgNode('function', 'abs', '/abs/src/eval.mjs', 4) },
      { ...cgNode('function', 'up', '../src/eval.mjs', 4) },
      { ...cgNode('function', 'noline', 'src/eval.mjs', 4), startLine: '4' },
      { ...cgNode('function', 'noname', 'src/eval.mjs', 4), name: 7 },
      { ...cgNode('function', 'nokind', 'src/eval.mjs', 4), kind: null },
    ];
    const pack = await buildContextPack(root, OPTS, { runCodegraph: cgIndex([...CODE_NODES, ...bad], bad) });
    const syms = symbolItems(pack);
    assert.ok(syms.length > 0);
    for (const s of syms) {
      assert.deepEqual(Object.keys(s).sort(), ['id', 'kind', 'labels', 'location', 'name', 'parents', 'path', 'score', 'type', 'verdict']);
    }
    const text = JSON.stringify(pack.items);
    for (const leak of ['QUALIFIED', 'SIGNATURE-LEAK', 'DOCSTRING-LEAK', '/abs/', '../', 'noline', 'noname', 'nokind']) {
      assert.ok(!text.includes(leak), leak);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-008 §3.3 vendored: the first line is cut at \\n within the first 512 bytes; the check opens read-only, reads at most 512 bytes, once per path', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const long = `// GENERATED from cli/src/harness/${'x'.repeat(600)}.mjs\nexport function longv() {}\n`;
  const second = `// a normal header\n${VENDOR_HEADER}export function late() {}\n`;
  const features = [{ ...CODE_FEATURES[0], scope_paths: ['src/eval.mjs', 'src/long.mjs', 'src/second.mjs'] }];
  const root = codeRepo({ features, files: { ...CODE_FILES, 'src/long.mjs': long, 'src/second.mjs': second } });
  const opens = [];
  const reads = [];
  const restore = await spyFs(['openSync', 'readSync', 'readFileSync', 'open', 'readFile', 'createReadStream'], (name, args) => {
    const p = String(args[0]);
    if (name === 'readSync') reads.push(args[2] ?? args[1]?.length);
    else if (p.startsWith(root) && p.includes(`${sep}src${sep}`)) opens.push({ name, path: relative(root, p), flags: args[1] });
  });
  try {
    const nodes = [...CODE_NODES, cgNode('function', 'longv', 'src/long.mjs', 2), cgNode('function', 'late', 'src/second.mjs', 3)];
    const pack = await buildContextPack(root, OPTS, { runCodegraph: cgIndex(nodes, [CODE_NODES[2], CODE_NODES[3]]) });
    restore();
    assert.equal(byIdOf(pack, 'file:src/long.mjs'), undefined, 'a first line longer than 512 bytes still starts with the header');
    assert.ok(byIdOf(pack, 'file:src/second.mjs'), 'a header on the second line is not vendored');
    assert.ok(byIdOf(pack, 'sym:src/second.mjs:3:late'));
    for (const o of opens) {
      assert.equal(o.name, 'openSync', `${o.name} ${o.path}`);
      assert.ok(o.flags === 'r' || o.flags === undefined, `read-only open of ${o.path}: ${o.flags}`);
    }
    const counts = {};
    for (const o of opens) counts[o.path] = (counts[o.path] ?? 0) + 1;
    for (const [p, n] of Object.entries(counts)) assert.equal(n, 1, `${p} opened once (cached)`);
    assert.equal(counts[join('src', 'eval.mjs')], 1);
    for (const r of reads) assert.ok(r <= 512, `read length ${r}`);
  } finally {
    restore();
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-008 REQ-012 AC6: a `.env*` path listed by the Codegraph index or covered by a Feature is never opened by the vendored check', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const features = [{ ...CODE_FEATURES[0], scope_paths: ['src/eval.mjs', '.env', 'config/.env.local'] }];
  const files = { ...CODE_FILES, '.env': `${VENDOR_HEADER}SECRET=1\n`, 'config/.env.local': 'SECRET=2\n' };
  const root = codeRepo({ features, files });
  const opened = [];
  const restore = await spyFs(['openSync', 'readFileSync', 'open', 'readFile', 'createReadStream'], (name, args) => {
    if (/(^|[\\/])\.env[^\\/]*$/.test(String(args[0]))) opened.push(`${name}:${args[0]}`);
  });
  try {
    const nodes = [...CODE_NODES, cgNode('variable', 'SECRET', '.env', 1), cgNode('variable', 'SECRET', 'config/.env.local', 1)];
    const pack = await buildContextPack(root, OPTS, { runCodegraph: cgIndex(nodes, [nodes.at(-1), nodes.at(-2)]) });
    restore();
    assert.deepEqual(opened, []);
    assert.ok(byIdOf(pack, 'file:.env'), 'an unopened .env file is never judged vendored, even with the header');
    assert.equal(pack.vendored_left_out, 0);
  } finally {
    restore();
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-008 §3.3: with the Knowledge index missing, query-term symbols are still listed and vendored_left_out counts them', async () => {
  const { buildContextPack } = await import('./context-pack.mjs');
  const root = codeRepo({ sync: false });
  try {
    const ctx = [CODE_NODES[6], CODE_NODES[5]];
    const pack = await buildContextPack(root, OPTS, { runCodegraph: cgIndex(CODE_NODES, ctx) });
    assert.equal(pack.knowledge.state, 'missing');
    assert.deepEqual(symbolItems(pack).map((i) => i.id), ['sym:src/other.mjs:1:other']);
    assert.equal(pack.vendored_left_out, 1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// ── TASK-009: evaluateVerdicts steps 1, 2, 4 (design §3.4, ADR-004, §7; REQ-004, REQ-009 AC5, REQ-012 AC6) ─────────

const H = (c) => c.repeat(64); // a well-formed recorded/recomputed evidence hash
/**
 * A plain pack as buildContextPack returns it, with only the fields evaluateVerdicts reads. `file_facts`, `owners`,
 * and `evidence` are given as objects and turned into Maps.
 */
function plainPack({ items = [], evidence = {}, owners = {}, facts = {}, owned = new Set(), cg = 'ok', knowledge = 'ok' }) {
  return {
    opts: OPTS, knowledge: { state: knowledge }, degraded: [], items, notices: [], owned,
    codegraph: { state: cg, status: null, files: [], nodes: [], context: null }, vendored: new Set(), vendored_left_out: 0,
    evidence: new Map(Object.entries(evidence)), owners: new Map(Object.entries(owners)), file_facts: new Map(Object.entries(facts)),
  };
}
const featItem = (id, extra = {}) => ({ id, type: 'feature', verdict: null, labels: [], score: 0, parents: [], ...extra });
const fileItem = (path, extra = {}) => ({ id: `file:${path}`, type: 'file', verdict: null, labels: [], score: 0, parents: [], path, missing: false, ...extra });
const symItem = (path, line, name, parents = []) => ({
  id: `sym:${path}:${line}:${name}`, type: 'symbol', verdict: null, labels: [], score: 0, parents, kind: 'function', name, location: `${path}:${line}`, path,
});
const codeFact = (symbols = 1, extra = {}) => ({ missing: false, code_file: true, symbols, ...extra });
const FA = 'feature:fixture-slice:F-01';
const FB = 'feature:other-slice:F-09';

test('TASK-009 REQ-004 AC2: a recorded hash that fails EVIDENCE_HASH_RE gives no E(F) and the label `no evidence`, never `stale`', async () => {
  const { evaluateVerdicts } = await import('./context-pack.mjs');
  for (const recorded of [null, '', 'abc', H('A'), `${H('a')}0`]) {
    const pack = plainPack({
      items: [featItem(FA), fileItem('src/a.mjs')],
      evidence: { [FA]: { recorded, recomputed: null, covers_env: false } },
      owners: { 'src/a.mjs': [FA] }, facts: { 'src/a.mjs': codeFact() }, owned: new Set(['src/a.mjs']),
    });
    const out = evaluateVerdicts(pack);
    assert.equal(out.verdicts.evidence.get(FA), null, String(recorded));
    assert.deepEqual(out.items[0].labels, ['no evidence']);
    assert.equal(out.items[1].verdict, 'implemented', 'its file gets no stale from it');
  }
});

test('TASK-009 REQ-004 AC1: a recomputed hash that differs from the recorded one gives E(F) = stale and `stale` to each of its files; an equal one does not', async () => {
  const { evaluateVerdicts } = await import('./context-pack.mjs');
  const pack = plainPack({
    items: [featItem(FA), featItem(FB), fileItem('src/a.mjs'), fileItem('src/b.mjs')],
    evidence: { [FA]: { recorded: H('a'), recomputed: H('b'), covers_env: false }, [FB]: { recorded: H('c'), recomputed: H('c'), covers_env: false } },
    owners: { 'src/a.mjs': [FA], 'src/b.mjs': [FB] },
    facts: { 'src/a.mjs': codeFact(), 'src/b.mjs': codeFact() }, owned: new Set(['src/a.mjs', 'src/b.mjs']),
  });
  const out = evaluateVerdicts(pack);
  assert.equal(out.verdicts.evidence.get(FA), 'stale');
  assert.equal(out.verdicts.evidence.get(FB), 'implemented');
  assert.equal(out.items.find((i) => i.id === 'file:src/a.mjs').verdict, 'stale');
  assert.equal(out.items.find((i) => i.id === 'file:src/b.mjs').verdict, 'implemented');
  assert.deepEqual(out.verdicts.files.get('src/a.mjs').stale_from, [FA]);
});

test('TASK-009 REQ-012 AC6 §7: a Feature covering a `.env*` file gets `evidence unchecked` and no stale decision, even with differing hashes', async () => {
  const { evaluateVerdicts } = await import('./context-pack.mjs');
  const pack = plainPack({
    items: [featItem(FA), fileItem('.env'), fileItem('src/a.mjs')],
    evidence: { [FA]: { recorded: H('a'), recomputed: H('b'), covers_env: true } },
    owners: { '.env': [FA], 'src/a.mjs': [FA] },
    facts: { '.env': { missing: false, code_file: false, symbols: 0 }, 'src/a.mjs': codeFact() }, owned: new Set(['.env', 'src/a.mjs']),
  });
  const out = evaluateVerdicts(pack);
  assert.equal(out.verdicts.evidence.get(FA), null);
  assert.deepEqual(out.items[0].labels, ['evidence unchecked']);
  assert.equal(out.items[1].verdict, 'implemented');
  assert.equal(out.items[2].verdict, 'implemented');
});

test('TASK-009 REQ-004 AC4: a missing file and a code file with 0 symbols are `gap` (over `stale`); a non-code file with 0 symbols is not', async () => {
  const { evaluateVerdicts } = await import('./context-pack.mjs');
  const pack = plainPack({
    items: [featItem(FA), fileItem('src/gone.mjs', { missing: true }), fileItem('src/empty.mjs'), fileItem('docs/a.md'), fileItem('src/ok.mjs')],
    evidence: { [FA]: { recorded: H('a'), recomputed: H('b'), covers_env: false } },
    owners: { 'src/gone.mjs': [FA], 'src/empty.mjs': [FA], 'docs/a.md': [], 'src/ok.mjs': [] },
    facts: {
      'src/gone.mjs': { missing: true, code_file: true, symbols: 0 }, 'src/empty.mjs': codeFact(0),
      'docs/a.md': { missing: false, code_file: false, symbols: 0 }, 'src/ok.mjs': codeFact(2),
    },
    owned: new Set(['src/empty.mjs', 'docs/a.md', 'src/ok.mjs']),
  });
  const v = Object.fromEntries(evaluateVerdicts(pack).items.filter((i) => i.type === 'file').map((i) => [i.path, i.verdict]));
  assert.deepEqual(v, { 'src/gone.mjs': 'gap', 'src/empty.mjs': 'gap', 'docs/a.md': 'implemented', 'src/ok.mjs': 'implemented' });
});

test('TASK-009 REQ-009 AC5: while the Codegraph index is degraded every traced file is `gap` with `degraded source`; nothing is `implemented`', async () => {
  const { evaluateVerdicts } = await import('./context-pack.mjs');
  const pack = plainPack({
    cg: 'codegraph missing',
    items: [featItem(FA), fileItem('src/a.mjs'), fileItem('docs/a.md', { labels: [] })],
    evidence: { [FA]: { recorded: H('a'), recomputed: H('a'), covers_env: false } },
    owners: { 'src/a.mjs': [FA], 'docs/a.md': [FA] },
    facts: { 'src/a.mjs': { missing: false, code_file: false, symbols: 0 }, 'docs/a.md': { missing: false, code_file: false, symbols: 0 } },
    owned: new Set(['src/a.mjs', 'docs/a.md']),
  });
  const out = evaluateVerdicts(pack);
  for (const f of out.items.filter((i) => i.type === 'file')) {
    assert.equal(f.verdict, 'gap', f.id);
    assert.deepEqual(f.labels, ['degraded source'], f.id);
  }
  assert.ok(![...out.verdicts.files.values()].some((f) => f.verdict === 'implemented'));
});

test('TASK-009 §3.4 step 2: V(f) takes channel 1 from every owner, in the pack or not, and is the same whether or not f is a Pack item', async () => {
  const { evaluateVerdicts } = await import('./context-pack.mjs');
  const base = {
    evidence: { [FA]: { recorded: H('a'), recomputed: H('a'), covers_env: false }, [FB]: { recorded: H('a'), recomputed: H('b'), covers_env: false } },
    owners: { 'src/a.mjs': [FA, FB] }, facts: { 'src/a.mjs': codeFact() }, owned: new Set(['src/a.mjs']),
  };
  const asItem = evaluateVerdicts(plainPack({ ...base, items: [featItem(FA), fileItem('src/a.mjs'), symItem('src/a.mjs', 1, 'f', ['file:src/a.mjs'])] }));
  const viaSymbol = evaluateVerdicts(plainPack({ ...base, items: [symItem('src/a.mjs', 1, 'f')] }));
  assert.equal(asItem.items.find((i) => i.type === 'file').verdict, 'stale');
  assert.deepEqual(asItem.verdicts.files.get('src/a.mjs'), viaSymbol.verdicts.files.get('src/a.mjs'));
  assert.equal(asItem.items.find((i) => i.type === 'symbol').verdict, 'stale');
  assert.equal(viaSymbol.items[0].verdict, 'stale');
});

test('TASK-009 §3.4 step 4: a symbol in an owned file takes V(file); a query-term symbol in a non-owned file is `unspecified`', async () => {
  const { evaluateVerdicts } = await import('./context-pack.mjs');
  const pack = plainPack({
    items: [fileItem('src/a.mjs'), symItem('src/a.mjs', 1, 'f', ['file:src/a.mjs']), symItem('src/empty.mjs', 2, 'g'), symItem('src/free.mjs', 3, 'h')],
    evidence: {}, owners: { 'src/a.mjs': [], 'src/empty.mjs': [] },
    facts: { 'src/a.mjs': codeFact(), 'src/empty.mjs': codeFact(0) }, owned: new Set(['src/a.mjs', 'src/empty.mjs']),
  });
  const v = Object.fromEntries(evaluateVerdicts(pack).items.map((i) => [i.id, [i.verdict, i.labels]]));
  assert.deepEqual(v['sym:src/a.mjs:1:f'], ['implemented', []]);
  assert.deepEqual(v['sym:src/empty.mjs:2:g'], ['gap', []], 'V(file) of an owned file, whatever it is');
  assert.deepEqual(v['sym:src/free.mjs:3:h'], ['unspecified', []]);
});

test('TASK-009 §3.4 step 4: with the Knowledge index missing every query-term symbol is `unspecified` with `degraded source`', async () => {
  const { evaluateVerdicts } = await import('./context-pack.mjs');
  const pack = plainPack({ knowledge: 'missing', owned: 'unknown', items: [symItem('src/a.mjs', 1, 'f'), symItem('src/b.mjs', 2, 'g')] });
  for (const s of evaluateVerdicts(pack).items) {
    assert.equal(s.verdict, 'unspecified', s.id);
    assert.deepEqual(s.labels, ['degraded source'], s.id);
  }
});

test('TASK-009 ADR-004: evaluateVerdicts is pure: no fs call, the input pack is not mutated, a second run gives the same result', async () => {
  const { evaluateVerdicts } = await import('./context-pack.mjs');
  const make = () => plainPack({
    items: [featItem(FA), fileItem('src/a.mjs'), symItem('src/a.mjs', 1, 'f', ['file:src/a.mjs'])],
    evidence: { [FA]: { recorded: H('a'), recomputed: H('b'), covers_env: false } },
    owners: { 'src/a.mjs': [FA] }, facts: { 'src/a.mjs': codeFact() }, owned: new Set(['src/a.mjs']),
  });
  const input = make();
  const calls = [];
  const restore = await spyFs(['readFileSync', 'openSync', 'existsSync', 'statSync', 'readdirSync', 'readSync'], (n) => calls.push(n));
  let out;
  try {
    out = evaluateVerdicts(input);
  } finally {
    restore();
  }
  assert.deepEqual(calls, []);
  assert.deepEqual(input, make(), 'input unchanged');
  assert.deepEqual(evaluateVerdicts(out).items, out.items, 'idempotent');
  assert.deepEqual(evaluateVerdicts(make()), out);
});

/** The evidence hash of `files` under `scopes`, computed by scope-lib on a scratch copy (the recorded value). */
async function hashOf(files, scopes) {
  const { evidenceHash, fileLister } = await import('./scope-lib.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'asdd-hash-'));
  try {
    for (const [rel, text] of Object.entries(files)) {
      mkdirSync(join(dir, rel, '..'), { recursive: true });
      writeFileSync(join(dir, rel), text);
    }
    return evidenceHash(dir, scopes, fileLister(dir, false));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const EV_FILES = {
  'src/eval.mjs': 'export function evaluate() {}\n',
  'src/stale.mjs': 'export function changed() {}\n',
  'src/env.mjs': 'export function envy() {}\n',
  '.env': 'SECRET=do-not-read\n',
};
async function evidenceRepo(extraFiles = {}) {
  const features = [
    { id: 'F-01', title: 'Current', status: 'passing', priority: 1, verification: ['unit'], req_ids: ['REQ-001'], scope_paths: ['src/eval.mjs'], evidence_hash: await hashOf(EV_FILES, ['src/eval.mjs']) },
    { id: 'F-02', title: 'Stale', status: 'pending', priority: 1, verification: ['unit'], req_ids: ['REQ-001'], scope_paths: ['src/stale.mjs'], evidence_hash: await hashOf({ 'src/stale.mjs': 'export function before() {}\n' }, ['src/stale.mjs']) },
    { id: 'F-03', title: 'Env', status: 'passing', priority: 1, verification: ['unit'], req_ids: ['REQ-001'], scope_paths: ['src/env.mjs', '.env'], evidence_hash: H('0') },
    { id: 'F-04', title: 'Unproven', status: 'pending', priority: 1, verification: ['unit'], req_ids: ['REQ-002'], scope_paths: ['src/eval.mjs'] },
  ];
  return makeFixtureRepo({ requirements: SPEC_REQS, features, files: { ...EV_FILES, ...extraFiles } });
}
const EV_NODES = [
  cgNode('function', 'evaluate', 'src/eval.mjs', 1), cgNode('function', 'changed', 'src/stale.mjs', 1), cgNode('function', 'envy', 'src/env.mjs', 1),
];

test('TASK-009 REQ-004 AC1 AC2 REQ-012 AC6: gather recomputes evidence; a changed scope is `stale` for any slice status, `.env` is unchecked and never opened', async () => {
  const { buildContextPack, evaluateVerdicts } = await import('./context-pack.mjs');
  const root = await evidenceRepo();
  const opened = [];
  const restore = await spyFs(['openSync', 'readFileSync', 'open', 'readFile', 'createReadStream', 'statSync'], (name, args) => {
    if (/(^|[\\/])\.env[^\\/]*$/.test(String(args[0]))) opened.push(`${name}:${args[0]}`);
  });
  try {
    const pack = await buildContextPack(root, OPTS, { runCodegraph: cgIndex(EV_NODES) });
    restore();
    assert.deepEqual(opened, []);
    assert.equal(pack.evidence.get('feature:fixture-slice:F-03').recomputed, null, 'no evidenceHash for a .env-covering Feature');
    const out = evaluateVerdicts(pack);
    const ev = out.verdicts.evidence;
    assert.equal(ev.get('feature:fixture-slice:F-01'), 'implemented');
    assert.equal(ev.get('feature:fixture-slice:F-02'), 'stale', 'a pending Feature is stale too');
    assert.equal(ev.get('feature:fixture-slice:F-03'), null);
    assert.equal(ev.get('feature:fixture-slice:F-04'), null);
    const item = (id) => out.items.find((i) => i.id === id);
    assert.deepEqual(item('feature:fixture-slice:F-03').labels, ['evidence unchecked']);
    assert.deepEqual(item('feature:fixture-slice:F-04').labels, ['no evidence']);
    assert.deepEqual(item('feature:fixture-slice:F-01').labels, []);
    assert.equal(item('file:src/stale.mjs').verdict, 'stale');
    assert.equal(item('sym:src/stale.mjs:1:changed').verdict, 'stale');
    assert.equal(item('file:src/eval.mjs').verdict, 'implemented');
    assert.equal(item('file:.env').verdict, 'implemented', 'exists, not a code file, no stale input');
  } finally {
    restore();
    rmSync(root, { recursive: true, force: true });
  }
});

test('1.3.0 REQ-004 AC4 Definitions "Code file": a data file codegraph lists with 0 symbols is not a code file, so it is not `gap`', async () => {
  const { buildContextPack, evaluateVerdicts } = await import('./context-pack.mjs');
  const files = {
    'src/eval.mjs': 'export function evaluate() {}\n',
    'src/empty.mjs': 'import "./eval.mjs";\n',
    'config/data.json': '{ "a": 1 }\n',
    'config/ci.yml': 'a: 1\n',
  };
  const features = [
    { id: 'F-01', title: 'Data', status: 'passing', priority: 1, verification: ['unit'], req_ids: ['REQ-001'], scope_paths: ['src/eval.mjs', 'config/data.json', 'config/ci.yml'] },
    { id: 'F-02', title: 'Empty', status: 'passing', priority: 1, verification: ['unit'], req_ids: ['REQ-002'], scope_paths: ['src/empty.mjs'] },
  ];
  const root = makeFixtureRepo({ requirements: SPEC_REQS, features, files });
  try {
    // codegraph 1.6.2 lists `.json` (as liquid) and `.yml` files with a `file` node and no symbol.
    const nodes = [
      cgNode('function', 'evaluate', 'src/eval.mjs', 1), cgNode('file', 'empty.mjs', 'src/empty.mjs', 1),
      cgNode('file', 'data.json', 'config/data.json', 1), cgNode('file', 'ci.yml', 'config/ci.yml', 1),
    ];
    const pack = await buildContextPack(root, OPTS, { runCodegraph: cgIndex(nodes) });
    assert.equal(pack.file_facts.get('config/data.json').code_file, false);
    assert.equal(pack.file_facts.get('config/ci.yml').code_file, false);
    assert.equal(pack.file_facts.get('src/empty.mjs').code_file, true, '.mjs has a symbol elsewhere');
    const item = (id) => evaluateVerdicts(pack).items.find((i) => i.id === id);
    assert.equal(item('file:config/data.json').verdict, 'implemented');
    assert.equal(item('file:config/ci.yml').verdict, 'implemented');
    assert.equal(item('feature:fixture-slice:F-01').verdict, 'implemented', 'no false gap rolls up');
    assert.equal(item('file:src/empty.mjs').verdict, 'gap', 'a code file with 0 symbols is still gap');
    assert.equal(item('feature:fixture-slice:F-02').verdict, 'gap');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-009 §3.4 step 1: E(F) is computed for the pack Features and the owners of needed files only, channel 1 reaching a query-mode symbol', async () => {
  const { buildContextPack, evaluateVerdicts } = await import('./context-pack.mjs');
  const other = JSON.stringify({
    schema_version: '1.0', slice_id: 'other-slice',
    features: [
      { id: 'F-09', title: 'Other', status: 'passing', priority: 1, verification: ['unit'], req_ids: ['REQ-001'], scope_paths: ['src/eval.mjs'], evidence_hash: H('f') },
      { id: 'F-10', title: 'Unrelated', status: 'passing', priority: 1, verification: ['unit'], req_ids: ['REQ-001'], scope_paths: ['src/unrelated.mjs'], evidence_hash: H('f') },
    ],
  });
  const root = await evidenceRepo({ '.harness/features/other-slice.features.json': other, 'src/unrelated.mjs': 'export const u = 1;\n' });
  try {
    const opts = { argument: 'qqq', mode: 'query', terms: ['qqq'], budget: 8000, json: false }; // no spec hit; `context` still names `evaluate`
    const pack = await buildContextPack(root, opts, { runCodegraph: cgIndex(EV_NODES, [EV_NODES[0]]) });
    assert.ok(!pack.items.some((i) => i.type === 'feature'), 'no spec hit, so no Feature or file item');
    assert.deepEqual([...pack.owners.keys()], ['src/eval.mjs']);
    assert.deepEqual(pack.owners.get('src/eval.mjs'), ['feature:fixture-slice:F-01', 'feature:fixture-slice:F-04', 'feature:other-slice:F-09']);
    assert.deepEqual([...pack.evidence.keys()].sort(), ['feature:fixture-slice:F-01', 'feature:fixture-slice:F-04', 'feature:other-slice:F-09']);
    const out = evaluateVerdicts(pack);
    assert.equal(out.items.find((i) => i.id === 'sym:src/eval.mjs:1:evaluate').verdict, 'stale', 'channel 1 from F-09, outside the pack');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// ── TASK-010: roll-up, channel 2, and the `stale evidence` label (design §3.4 steps 3, 5, 6; ADR-004) ─────────────

const reqItem = (id, extra = {}) => ({ id, type: 'req', verdict: null, labels: [], score: 0, parents: [], excerpt: id, ...extra });
const acItem = (id, excerpt) => ({ id, type: 'ac', verdict: null, labels: [], score: 0, parents: [], excerpt });
const specSecItem = (id, excerpt) => ({ id, type: 'spec', verdict: null, labels: [], score: 0, parents: [], excerpt });
/** slice → { req node id → feature ids } as gather's `requirements`. */
const reqMap = (obj) => new Map(Object.entries(obj).map(([s, reqs]) => [s, new Map(Object.entries(reqs))]));
const assertOneVerdict = (out) => {
  for (const item of out.items) assert.ok(VERDICTS.includes(item.verdict), `${item.id} has exactly one verdict, got ${item.verdict}`);
};
const VERDICTS = ['gap', 'stale', 'unspecified', 'implemented'];

test('TASK-010 ADR-004 AMB-005: F covers missing `a` and existing `b` with symbols: V(a)=gap, V(b)=implemented, V(F)=gap, no push-down', async () => {
  const { evaluateVerdicts } = await import('./context-pack.mjs');
  const R = 'req:fixture-slice:REQ-001';
  const pack = plainPack({
    items: [
      reqItem(R), featItem(FA, { parents: [R], files: ['src/a.mjs', 'src/b.mjs'] }),
      fileItem('src/a.mjs', { missing: true, parents: [FA] }), fileItem('src/b.mjs', { parents: [FA] }), symItem('src/b.mjs', 1, 'bee', ['file:src/b.mjs']),
    ],
    evidence: { [FA]: { recorded: H('a'), recomputed: H('a'), covers_env: false } },
    owners: { 'src/a.mjs': [FA], 'src/b.mjs': [FA] },
    facts: { 'src/a.mjs': { missing: true, code_file: true, symbols: 0 }, 'src/b.mjs': codeFact(1) }, owned: new Set(['src/b.mjs']),
  });
  pack.requirements = reqMap({ 'fixture-slice': { [R]: [FA] } });
  const out = evaluateVerdicts(pack);
  const v = (id) => out.items.find((i) => i.id === id).verdict;
  assert.equal(v('file:src/a.mjs'), 'gap');
  assert.equal(v('file:src/b.mjs'), 'implemented', 'V(F) is never pushed down to b');
  assert.equal(v('sym:src/b.mjs:1:bee'), 'implemented', 'channel 2 carries V(b), not V(F)');
  assert.equal(v(FA), 'gap');
  assert.equal(v(R), 'gap');
  assert.equal(out.verdicts.features.get(FA), 'gap');
  assert.equal(out.verdicts.requirements.get(R), 'gap');
  assertOneVerdict(out);
});

test('TASK-010 REQ-005 AC3 AC4 AMB-005: end to end, a missing and an indexed covered file give gap / implemented, and the Feature and Requirement gap', async () => {
  const { buildContextPack, evaluateVerdicts } = await import('./context-pack.mjs');
  const files = { 'src/b.mjs': 'export function bee() {}\n' };
  const features = [
    { id: 'F-01', title: 'Half', status: 'passing', priority: 1, verification: ['unit'], req_ids: ['REQ-001'], scope_paths: ['src/a.mjs', 'src/b.mjs'], evidence_hash: await hashOf(files, ['src/a.mjs', 'src/b.mjs']) },
    { id: 'F-02', title: 'Whole', status: 'passing', priority: 1, verification: ['unit'], req_ids: ['REQ-002'], scope_paths: ['src/b.mjs'], evidence_hash: await hashOf(files, ['src/b.mjs']) },
  ];
  const root = makeFixtureRepo({ requirements: SPEC_REQS, features, files });
  try {
    const out = evaluateVerdicts(await buildContextPack(root, OPTS, { runCodegraph: cgIndex([cgNode('function', 'bee', 'src/b.mjs', 1)]) }));
    const v = (id) => out.items.find((i) => i.id === id).verdict;
    assert.equal(out.verdicts.evidence.get('feature:fixture-slice:F-01'), 'implemented');
    assert.equal(v('file:src/a.mjs'), 'gap');
    assert.equal(v('file:src/b.mjs'), 'implemented');
    assert.equal(v('sym:src/b.mjs:1:bee'), 'implemented');
    assert.equal(v('feature:fixture-slice:F-01'), 'gap');
    assert.equal(v('feature:fixture-slice:F-02'), 'implemented');
    assert.equal(v('req:fixture-slice:REQ-001'), 'gap');
    assert.equal(v('req:fixture-slice:REQ-002'), 'implemented', 'implemented only when every Feature and file is');
    assert.equal(v('ac:fixture-slice:AC-001'), 'gap', 'no REQ id in the text: worst of every Requirement of the slice');
    assertOneVerdict(out);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-010 ADR-004 CON-004: a stale Feature with a gap roll-up gets `stale evidence`, as does its gap file with channel-1 stale input', async () => {
  const { evaluateVerdicts } = await import('./context-pack.mjs');
  const pack = plainPack({
    items: [featItem(FA, { files: ['src/a.mjs', 'src/b.mjs'] }), fileItem('src/a.mjs', { missing: true }), fileItem('src/b.mjs')],
    evidence: { [FA]: { recorded: H('a'), recomputed: H('b'), covers_env: false } },
    owners: { 'src/a.mjs': [FA], 'src/b.mjs': [FA] },
    facts: { 'src/a.mjs': { missing: true, code_file: true, symbols: 0 }, 'src/b.mjs': codeFact(1) }, owned: new Set(['src/b.mjs']),
  });
  const out = evaluateVerdicts(pack);
  const item = (id) => out.items.find((i) => i.id === id);
  assert.equal(out.verdicts.evidence.get(FA), 'stale');
  assert.equal(item(FA).verdict, 'gap');
  assert.deepEqual(item(FA).labels, ['stale evidence']);
  assert.equal(item('file:src/a.mjs').verdict, 'gap');
  assert.deepEqual(item('file:src/a.mjs').labels, ['stale evidence']);
  assert.deepEqual(out.verdicts.files.get('src/a.mjs').stale_from, [FA]);
  assert.equal(item('file:src/b.mjs').verdict, 'stale');
  assert.deepEqual(item('file:src/b.mjs').labels, [], 'stale is not overridden on b, so no label');
  assertOneVerdict(out);
});

test('TASK-010 CON-004: a stale Feature whose roll-up is stale, and a gap file with no stale input, get no `stale evidence`', async () => {
  const { evaluateVerdicts } = await import('./context-pack.mjs');
  const pack = plainPack({
    items: [featItem(FA, { files: ['src/b.mjs'] }), featItem(FB, { files: ['src/c.mjs'] }), fileItem('src/b.mjs'), fileItem('src/c.mjs', { missing: true })],
    evidence: { [FA]: { recorded: H('a'), recomputed: H('b'), covers_env: false }, [FB]: { recorded: H('c'), recomputed: H('c'), covers_env: false } },
    owners: { 'src/b.mjs': [FA], 'src/c.mjs': [FB] },
    facts: { 'src/b.mjs': codeFact(1), 'src/c.mjs': { missing: true, code_file: true, symbols: 0 } }, owned: new Set(['src/b.mjs']),
  });
  const out = evaluateVerdicts(pack);
  const item = (id) => out.items.find((i) => i.id === id);
  assert.equal(item(FA).verdict, 'stale');
  assert.deepEqual(item(FA).labels, []);
  assert.equal(item(FB).verdict, 'gap');
  assert.deepEqual(item(FB).labels, []);
  assert.deepEqual(item('file:src/c.mjs').labels, []);
});

test('TASK-010 REQ-005 AC3: V(F) is the worst of E(F) and its non-vendored files; no non-vendored file is `gap`; no evidence leaves it to its files', async () => {
  const { evaluateVerdicts } = await import('./context-pack.mjs');
  const FC = 'feature:fixture-slice:F-03';
  const pack = plainPack({
    items: [featItem(FA, { files: ['src/b.mjs'] }), featItem(FB, { files: ['src/v.mjs'] }), featItem(FC, { files: [] }), fileItem('src/b.mjs')],
    evidence: { [FA]: { recorded: null, recomputed: null, covers_env: false }, [FB]: { recorded: H('c'), recomputed: H('c'), covers_env: false }, [FC]: { recorded: H('c'), recomputed: H('c'), covers_env: false } },
    owners: { 'src/b.mjs': [FA] }, facts: { 'src/b.mjs': codeFact(1) }, owned: new Set(['src/b.mjs', 'src/v.mjs']),
  });
  pack.vendored = new Set(['src/v.mjs']);
  const out = evaluateVerdicts(pack);
  const item = (id) => out.items.find((i) => i.id === id);
  assert.equal(item(FA).verdict, 'implemented', 'no E(F): from its files');
  assert.deepEqual(item(FA).labels, ['no evidence']);
  assert.equal(item(FB).verdict, 'gap', 'covers only a vendored file');
  assert.equal(item(FC).verdict, 'gap', 'covers no file');
});

test('TASK-010 REQ-004 AC3 REQ-005 AC4 AC5: AC / spec-section parents: REQ id in the text, else every Requirement of the slice, else gap', async () => {
  const { evaluateVerdicts } = await import('./context-pack.mjs');
  const R1 = 'req:s1:REQ-001';
  const R2 = 'req:s1:REQ-002';
  const R3 = 'req:s1:REQ-003';
  const pack = plainPack({
    items: [
      reqItem(R2), reqItem(R3),
      acItem('ac:s1:AC-001', '[s1 / AC-001 — x]\nPer REQ-001, the hand ranks.'),
      acItem('ac:s1:AC-002', '[s1 / AC-002 — y]\nREQ-001-AC2 and REQ-003; not REQ-0011.'),
      acItem('ac:s1:AC-003', '[s1 / AC-003 — z]\nNo id here.'),
      specSecItem('spec:s1:design#00000000', '[s1 / design / Overview]\nREQ-002 drives it.'),
      specSecItem('spec:s2:design#11111111', '[s2 / design / Overview]\nREQ-001 is of another slice.'),
      acItem('ac:s3:AC-001', '[s3 / AC-001 — w]\nREQ-001'),
    ],
    evidence: { [FA]: { recorded: H('a'), recomputed: H('a'), covers_env: false }, [FB]: { recorded: H('b'), recomputed: H('c'), covers_env: false } },
    owners: { 'src/a.mjs': [FA], 'src/b.mjs': [FB] },
    facts: { 'src/a.mjs': codeFact(1), 'src/b.mjs': codeFact(1) }, owned: new Set(['src/a.mjs', 'src/b.mjs']),
  });
  pack.requirements = reqMap({ s1: { [R1]: [FA], [R2]: [FB], [R3]: [] }, s2: {}, s3: {} });
  pack.feature_files = new Map([[FA, ['src/a.mjs']], [FB, ['src/b.mjs']]]);
  const out = evaluateVerdicts(pack);
  const v = (id) => out.items.find((i) => i.id === id).verdict;
  assert.equal(out.verdicts.requirements.get(R1), 'implemented', 'computed though R1 is not a Pack item');
  assert.equal(v(R2), 'stale');
  assert.equal(v(R3), 'gap', 'REQ-004 AC3: no Feature');
  assert.equal(v('ac:s1:AC-001'), 'implemented', 'only REQ-001');
  assert.equal(v('ac:s1:AC-002'), 'gap', 'REQ-001 and REQ-003 (REQ-0011 is no mention)');
  assert.equal(v('ac:s1:AC-003'), 'gap', 'no id: worst of all three');
  assert.equal(v('spec:s1:design#00000000'), 'stale', 'only REQ-002');
  assert.equal(v('spec:s2:design#11111111'), 'gap', 'slice with no Requirement');
  assert.equal(v('ac:s3:AC-001'), 'gap', 'slice with no Requirement, id of another slice ignored');
  assertOneVerdict(out);
});

test('TASK-010 §3.4 step 5: gather computes V(R) of a parent Requirement that is not a Pack item (query mode)', async () => {
  const requirements = `# Requirements: fixture-slice

## EARS Requirements

### REQ-001 — Hand evaluation
**Universal:** The system shall evaluate poker hands deterministically.

### REQ-002 — Chip ledger
**Universal:** The system shall record every chip transfer in the ledger.

### AC-001 — Royal flush ranks highest
Given a royal flush, the evaluator ranks it above every other hand.

### AC-002 — Royal flush is evaluated
Per REQ-001, a royal flush is evaluated.
`;
  const files = { 'src/eval.mjs': 'export function evaluate() {}\n', 'src/ledger.mjs': 'export function ledger() {}\n' };
  const features = [
    { id: 'F-01', title: 'Eval', status: 'passing', priority: 1, verification: ['unit'], req_ids: ['REQ-001'], scope_paths: ['src/eval.mjs'], evidence_hash: await hashOf(files, ['src/eval.mjs']) },
    { id: 'F-02', title: 'Ledger', status: 'passing', priority: 1, verification: ['unit'], req_ids: ['REQ-002'], scope_paths: ['src/ledger.mjs'], evidence_hash: await hashOf({ 'src/ledger.mjs': 'old\n' }, ['src/ledger.mjs']) },
  ];
  const { buildContextPack, evaluateVerdicts } = await import('./context-pack.mjs');
  const root = makeFixtureRepo({ requirements, features, files });
  try {
    const opts = { argument: 'royal', mode: 'query', terms: ['royal'], budget: 8000, json: false };
    const nodes = [cgNode('function', 'evaluate', 'src/eval.mjs', 1), cgNode('function', 'ledger', 'src/ledger.mjs', 1)];
    const pack = await buildContextPack(root, opts, { runCodegraph: cgIndex(nodes) });
    assert.deepEqual(pack.items.map((i) => i.id).sort(), ['ac:fixture-slice:AC-001', 'ac:fixture-slice:AC-002'], 'no Requirement, Feature, or file item');
    assert.deepEqual([...pack.requirements.get('fixture-slice')], [
      ['req:fixture-slice:REQ-001', ['feature:fixture-slice:F-01']], ['req:fixture-slice:REQ-002', ['feature:fixture-slice:F-02']],
    ]);
    const out = evaluateVerdicts(pack);
    const v = (id) => out.items.find((i) => i.id === id).verdict;
    assert.equal(out.verdicts.requirements.get('req:fixture-slice:REQ-001'), 'implemented');
    assert.equal(out.verdicts.requirements.get('req:fixture-slice:REQ-002'), 'stale');
    assert.equal(v('ac:fixture-slice:AC-002'), 'implemented', 'REQ-001 named in the text');
    assert.equal(v('ac:fixture-slice:AC-001'), 'stale', 'no id: worst of every Requirement of the slice');
    assertOneVerdict(out);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-010 REQ-009 AC5: with the Codegraph index degraded nothing is `implemented`; every item has exactly one verdict', async () => {
  const { buildContextPack, evaluateVerdicts } = await import('./context-pack.mjs');
  const root = await evidenceRepo();
  try {
    for (const port of [fakeCodegraph({ status: cgError('ENOENT') }), fakeCodegraph({ status: { ...CG_STATUS, initialized: false } })]) {
      const out = evaluateVerdicts(await buildContextPack(root, OPTS, { runCodegraph: port }));
      assert.ok(out.items.some((i) => i.type === 'feature') && out.items.some((i) => i.type === 'ac'));
      assertOneVerdict(out);
      for (const item of out.items) assert.notEqual(item.verdict, 'implemented', item.id);
      for (const item of out.items) assert.equal(item.verdict, 'gap', item.id);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-010 REQ-005: slice mode end to end gives every item exactly one verdict', async () => {
  const { buildContextPack, evaluateVerdicts } = await import('./context-pack.mjs');
  const root = traceRepo();
  try {
    const out = evaluateVerdicts(await buildContextPack(root, OPTS, { runCodegraph: cgIndex(CODE_NODES) }));
    assert.ok(out.items.length > 5);
    assertOneVerdict(out);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// ── TASK-011: renderPack, estimateTokens, compareItems (design §3.5, §6.2, ADR-005) ─────────────────────────────

/** An evaluated pack as evaluateVerdicts returns it, with fields and Maps that must never reach the output. */
function renderFixture(overrides = {}) {
  const item = (fields) => ({ verdict: null, labels: [], score: 0, parents: [], ...fields });
  return {
    opts: { argument: 'eval pipeline', mode: 'query', terms: ['eval', 'pipeline'], budget: 8000, json: false },
    knowledge: { state: 'stale' },
    degraded: [{ source: 'Knowledge index', state: 'stale', files: ['.harness/knowledge/meta.json'] }],
    notices: [{ notice: 'invalid scope path', slice_id: 's', feature_id: 'FEAT-002' }],
    vendored: new Set(['src/v.mjs']),
    vendored_left_out: 1,
    owned: new Set(['src/a.mjs']),
    codegraph: { state: 'ok', status: { initialized: true, nodeCount: 3 }, files: [], nodes: [], context: null },
    file_facts: new Map([['src/a.mjs', { missing: false, code_file: true, symbols: 0 }]]),
    owners: new Map([['src/a.mjs', ['feature:s:FEAT-001']]]),
    evidence: new Map(),
    feature_files: new Map(),
    requirements: new Map(),
    verdicts: { evidence: new Map(), files: new Map(), features: new Map(), requirements: new Map() },
    items: [
      item({ id: 'req:s:REQ-001', type: 'req', verdict: 'implemented', score: 0.5, excerpt: 'REQ-001 text\nline two' }),
      item({ id: 'feature:s:FEAT-000', type: 'feature', verdict: 'implemented', parents: ['req:s:REQ-001'], slice_id: 's', files: ['src/c.mjs'] }),
      item({ id: 'feature:s:FEAT-001', type: 'feature', verdict: 'gap', labels: ['stale evidence'], parents: ['req:s:REQ-001'], slice_id: 's', feature_id: 'FEAT-001', scopes: ['src/a.mjs'], evidence_hash: 'x', files: ['src/a.mjs'], covers_env: false }),
      item({ id: 'file:src/a.mjs', type: 'file', verdict: 'gap', labels: ['not indexed', 'stale evidence'], parents: ['feature:s:FEAT-000', 'feature:s:FEAT-001'], path: 'src/a.mjs', missing: false }),
      item({ id: 'ac:s:REQ-001-AC1', type: 'ac', verdict: 'stale', score: 0.25, excerpt: 'When x.\n' }),
      item({ id: 'sym:src/b.mjs:3:run', type: 'symbol', verdict: 'unspecified', kind: 'function', name: 'run', location: 'src/b.mjs:3', path: 'src/b.mjs' }),
    ],
    ...overrides,
  };
}

const RENDER_HEAD = (size, kept, dropped) => [
  `asdd context: query eval pipeline | budget 8000 | size ${size} estimated tokens`,
  'degraded: Knowledge index stale (.harness/knowledge/meta.json)',
  'vendored files left out: 1',
  'invalid scope path: slice s feature FEAT-002',
  'spec side: 2 items (Knowledge index degraded: stale)',
  'code side: 1 symbols',
  `items: ${kept} kept, ${dropped} dropped`,
];
const RENDER_LINES = [
  '[gap] feature:s:FEAT-001 (stale evidence) parents req:s:REQ-001',
  '[gap] file:src/a.mjs (not indexed, stale evidence) parents feature:s:FEAT-001, feature:s:FEAT-000',
  '[stale] ac:s:REQ-001-AC1 score 0.250',
  '    When x.',
  '[unspecified] sym:src/b.mjs:3:run function run src/b.mjs:3',
  '[implemented] req:s:REQ-001 score 0.500',
  '    REQ-001 text',
  '    line two',
  '[implemented] feature:s:FEAT-000 parents req:s:REQ-001',
];
const digitsOf = (n) => String(n).length;
// Golden sizes of renderFixture (1.3.0 dropped summary).
const SIZE_K3 = 156;
const SIZE_OVER = 123;
const SIZE_JSON_K3 = 225;
const assertSized = (out, size) => {
  const bytes = Buffer.byteLength(out, 'utf8');
  assert.equal(size, Math.ceil(bytes / 4), 'size == ceil(printed bytes / 4)');
  return bytes;
};

test('TASK-011 §3.5: compareItems orders by verdict rank, then score descending, then id by UTF-16 code units', async () => {
  const { compareItems } = await import('./context-pack.mjs');
  const items = [
    { id: 'b', verdict: 'implemented', score: 0 },
    { id: 'a', verdict: 'unspecified', score: 0 },
    { id: 'z', verdict: 'gap', score: 0 },
    { id: 'y', verdict: 'gap', score: 0.9 },
    { id: 'a', verdict: 'stale', score: 0 },
    { id: 'B', verdict: 'stale', score: 0 },
    { id: 'é', verdict: 'stale', score: 0 },
  ];
  const sorted = [...items].sort(compareItems).map((i) => `${i.verdict}:${i.id}`);
  // 'B' < 'a' < 'é' by code units; localeCompare would put 'a' (and 'é') before 'B'.
  assert.deepEqual(sorted, ['gap:y', 'gap:z', 'stale:B', 'stale:a', 'stale:é', 'unspecified:a', 'implemented:b']);
  assert.equal(compareItems(items[0], { ...items[0] }), 0);
});

test('TASK-011 REQ-006 AC1 ADR-005: estimateTokens solves the size digits by fixed point and takes the larger value at a digit boundary', async () => {
  const { estimateTokens } = await import('./context-pack.mjs');
  // s = ceil((B + digits(s)) / 4)
  assert.equal(estimateTokens(0), 1);
  assert.equal(estimateTokens(3), 1);
  assert.equal(estimateTokens(4), 2);
  assert.equal(estimateTokens(34), 9); // 35 bytes → 9; "10" would give 36 bytes → 9, not 10: one fixed point
  assert.equal(estimateTokens(35), 10); // both 9 (36 bytes) and 10 (37 bytes) are fixed points: the larger wins
  assert.equal(estimateTokens(36), 10); // digits 1 → 10 (2 digits) → 10 stable
  assert.equal(estimateTokens(394), 100); // 99 (396 bytes) and 100 (397 bytes): the larger wins
  assert.equal(estimateTokens(395), 100);
  for (let b = 0; b < 5000; b += 1) {
    const s = estimateTokens(b);
    assert.equal(s, Math.ceil((b + digitsOf(s)) / 4), `B=${b}`);
    // no larger fixed point exists
    for (let d = digitsOf(s) + 1; d <= digitsOf(s) + 2; d += 1) {
      const t = Math.ceil((b + d) / 4);
      assert.ok(!(digitsOf(t) === d && t > s), `B=${b}`);
    }
  }
});

test('TASK-011 REQ-006 REQ-009 AC4: text golden for a fixed pack, k = 3 (cut order, fields that apply, dropped list)', async () => {
  const { renderPack } = await import('./context-pack.mjs');
  const out = renderPack(renderFixture(), 3, 'text');
  const body = (size) => `${[...RENDER_HEAD(size, 3, 3), ...RENDER_LINES.slice(0, 4), 'dropped: 3 items (req 1, feature 1, symbol 1): sym:src/b.mjs:3:run req:s:REQ-001 feature:s:FEAT-000'].join('\n')}\n`;
  assert.equal(out, body(SIZE_K3));
  assertSized(out, SIZE_K3);
  assert.ok(!/no prior art/i.test(out));
});

test('TASK-011 REQ-006 AC1: text golden for a fixed pack, every item kept; `dropped: 0 items`', async () => {
  const { renderPack } = await import('./context-pack.mjs');
  const out = renderPack(renderFixture(), 6, 'text');
  assert.equal(out, `${[...RENDER_HEAD(181, 6, 0), ...RENDER_LINES, 'dropped: 0 items'].join('\n')}\n`);
  assertSized(out, 181);
});

test('TASK-011 REQ-006 AC1: `| over budget` is appended to the header and counted in the size', async () => {
  const { renderPack } = await import('./context-pack.mjs');
  const out = renderPack(renderFixture(), 0, 'text', { overBudget: true });
  assert.equal(out.slice(0, out.indexOf('\n') + 1), `asdd context: query eval pipeline | budget 8000 | size ${SIZE_OVER} estimated tokens | over budget\n`);
  assert.ok(out.endsWith('items: 0 kept, 6 dropped\ndropped: 6 items (req 1, ac 1, feature 2, file 1, symbol 1): feature:s:FEAT-001 file:src/a.mjs ac:s:REQ-001-AC1 sym:src/b.mjs:3:run req:s:REQ-001 feature:s:FEAT-000\n'));
  assertSized(out, SIZE_OVER);
});

test('TASK-011 REQ-009 AC4: an empty pack with both sources degraded names each source next to each empty count; never "no prior art"', async () => {
  const { renderPack } = await import('./context-pack.mjs');
  const pack = renderFixture({
    opts: { argument: 'fixture-slice', mode: 'slice', terms: ['fixture', 'slice'], budget: 8000, json: false },
    degraded: [
      { source: 'Knowledge index', state: 'missing', files: ['.harness/knowledge/meta.json'] },
      { source: 'Codegraph index', state: 'codegraph missing' },
    ],
    notices: [], vendored_left_out: 0, items: [],
  });
  const text = renderPack(pack, 0, 'text');
  assert.equal(text, [
    'asdd context: slice fixture-slice | budget 8000 | size 94 estimated tokens',
    'degraded: Knowledge index missing (.harness/knowledge/meta.json)',
    'degraded: Codegraph index codegraph missing',
    'vendored files left out: 0',
    'spec side: 0 items (Knowledge index degraded: missing)',
    'code side: 0 symbols (Codegraph index degraded: codegraph missing)',
    'items: 0 kept, 0 dropped',
    'dropped: 0 items',
    '',
  ].join('\n'));
  assertSized(text, 94);
  const json = renderPack(pack, 0, 'json');
  assert.equal(json, `${JSON.stringify({
    mode: 'slice', argument: 'fixture-slice', budget: 8000, size: { estimated_tokens: 110, over_budget: false },
    degraded: [
      { source: 'Knowledge index', state: 'missing', files: ['.harness/knowledge/meta.json'] },
      { source: 'Codegraph index', state: 'codegraph missing', files: [] },
    ],
    vendored_left_out: 0, invalid_scope_paths: [], spec_side_count: 0, code_side_count: 0, kept: 0, dropped_count: 0,
    dropped_by_type: {}, items: [], dropped: [],
  })}\n`);
  assertSized(json, 110);
  for (const out of [text, json]) assert.ok(!/no prior art/i.test(out));
});

test('TASK-011 REQ-006 §6.2: JSON golden for a fixed pack: one compact line, §6.2 key order, no internal fields or Maps', async () => {
  const { renderPack } = await import('./context-pack.mjs');
  const out = renderPack(renderFixture(), 3, 'json');
  const expected = (size, overBudget) => `${JSON.stringify({
    mode: 'query', argument: 'eval pipeline', budget: 8000, size: { estimated_tokens: size, over_budget: overBudget },
    degraded: [{ source: 'Knowledge index', state: 'stale', files: ['.harness/knowledge/meta.json'] }],
    vendored_left_out: 1, invalid_scope_paths: [{ slice_id: 's', feature_id: 'FEAT-002' }],
    spec_side_count: 2, code_side_count: 1, kept: 3, dropped_count: 3, dropped_by_type: { req: 1, feature: 1, symbol: 1 },
    items: [
      { id: 'feature:s:FEAT-001', type: 'feature', verdict: 'gap', labels: ['stale evidence'], score: 0, parents: ['req:s:REQ-001'] },
      { id: 'file:src/a.mjs', type: 'file', verdict: 'gap', labels: ['not indexed', 'stale evidence'], score: 0, parents: ['feature:s:FEAT-001', 'feature:s:FEAT-000'] },
      { id: 'ac:s:REQ-001-AC1', type: 'ac', verdict: 'stale', labels: [], score: 0.25, parents: [], excerpt: 'When x.\n' },
    ],
    dropped: ['sym:src/b.mjs:3:run', 'req:s:REQ-001', 'feature:s:FEAT-000'],
  })}\n`;
  assert.equal(out, expected(SIZE_JSON_K3, false));
  assert.equal(out.split('\n').length, 2);
  assertSized(out, SIZE_JSON_K3);
  const all = JSON.parse(renderPack(renderFixture(), 6, 'json'));
  assert.deepEqual(all.items.find((i) => i.type === 'symbol'), {
    id: 'sym:src/b.mjs:3:run', type: 'symbol', verdict: 'unspecified', labels: [], score: 0, parents: [], kind: 'function', name: 'run', location: 'src/b.mjs:3',
  });
  assert.deepEqual(Object.keys(all), ['mode', 'argument', 'budget', 'size', 'degraded', 'vendored_left_out', 'invalid_scope_paths',
    'spec_side_count', 'code_side_count', 'kept', 'dropped_count', 'dropped_by_type', 'items', 'dropped']);
  const allowed = ['id', 'type', 'verdict', 'labels', 'score', 'parents', 'excerpt', 'kind', 'name', 'location'];
  for (const it of all.items) assert.deepEqual(Object.keys(it), allowed.filter((key) => key in it), it.id);
  for (const leak of ['file_facts', 'owners', 'evidence', 'verdicts', 'feature_files', 'requirements', 'codegraph', 'missing', 'scopes', 'covers_env', 'path', 'files']) {
    assert.ok(!JSON.stringify(all.items).includes(`"${leak}"`), leak);
    assert.ok(!(leak in all), leak);
  }
  const over = renderPack(renderFixture(), 3, 'json', { overBudget: true });
  assert.equal(over, expected(JSON.parse(over).size.estimated_tokens, true));
  assertSized(over, JSON.parse(over).size.estimated_tokens);
});

test('TASK-011 REQ-006 AC1 ADR-005: across digit boundaries the printed size is ceil(printed bytes / 4), text and JSON', async () => {
  const { renderPack, estimateTokens } = await import('./context-pack.mjs');
  const seen = new Set();
  for (let n = 1; n <= 160; n += 1) {
    const pack = renderFixture({ opts: { argument: 'x'.repeat(n), mode: 'query', terms: ['x'], budget: 8000, json: false }, items: [] });
    for (const format of ['text', 'json']) {
      const out = renderPack(pack, 0, format);
      const size = format === 'json' ? JSON.parse(out).size.estimated_tokens : Number(/\| size (\d+) estimated tokens/.exec(out)[1]);
      const bytes = assertSized(out, size);
      assert.equal(size, estimateTokens(bytes - digitsOf(size)));
      seen.add(digitsOf(size));
    }
  }
  assert.deepEqual([...seen].sort(), [2, 3], 'the sweep crosses the 99 → 100 boundary');
});

test('TASK-011 REQ-010 REQ-012 AC5: rendering an end-to-end pack is deterministic and prints no absolute path', async () => {
  const { buildContextPack, evaluateVerdicts, renderPack } = await import('./context-pack.mjs');
  const root = traceRepo();
  try {
    const pack = evaluateVerdicts(await buildContextPack(root, OPTS, { runCodegraph: cgIndex(CODE_NODES) }));
    assert.ok(pack.items.length > 5);
    for (const format of ['text', 'json']) {
      for (const k of [0, 3, pack.items.length]) {
        const out = renderPack(pack, k, format);
        assert.equal(out, renderPack(pack, k, format), 'byte-identical');
        assert.ok(!out.includes(root) && !out.includes(tmpdir()), 'no absolute path');
        assert.ok(!/(^|[\s"(,])\/[\w.-]/m.test(out), 'no path starting with /');
        assert.ok(!/no prior art/i.test(out));
      }
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// ── TASK-012: fitBudget (design §3.5, §6.2, ADR-005) ──────────────────────────────────────────────────────────────

const printedSize = (out, format) =>
  format === 'json' ? JSON.parse(out).size.estimated_tokens : Number(/\| size (\d+) estimated tokens/.exec(out)[1]);
const droppedIdsOf = (out, format) => {
  if (format === 'json') return JSON.parse(out).dropped;
  const line = out.split('\n').find((l) => l.startsWith('dropped: '));
  return line === 'dropped: 0 items' ? [] : line.slice(line.indexOf('): ') + 3).replace(/ \(\+\d+ more\)$/, '').split(' ');
};

test('TASK-012 REQ-008 AC1 AC2 AC3 AC4 REQ-007 AC4: a budget sweep from 1 to the full size matches a brute-force reference over every k, text and JSON', async () => {
  // Reference since context-pack-query-hygiene TASK-004: the Fit-rule oracle (per-visit render), not the longest prefix.
  const { fitBudget, renderPack, compareItems } = await import('./context-pack.mjs');
  const pack = renderFixture();
  const n = pack.items.length;
  const cutOrder = [...pack.items].sort(compareItems).map((i) => i.id);
  for (const format of ['text', 'json']) {
    const sizes = [];
    for (let k = 0; k <= n; k += 1) sizes.push(printedSize(renderPack(pack, k, format), format));
    const full = sizes[n];
    let sawOver = false;
    let sawPartial = false;
    for (let budget = 1; budget <= full; budget += 1) {
      const ref = fitRuleOracle(pack, budget, format, renderPack);
      const { overBudget, k } = ref;
      const fit = fitBudget(pack, budget, format);
      assert.equal(fit.k, k, `${format} budget ${budget}: k`);
      assert.deepEqual(fit.kept, ref.kept, `${format} budget ${budget}: kept mask`);
      assert.equal(fit.overBudget, overBudget, `${format} budget ${budget}: overBudget`);
      assert.equal(fit.output, ref.output, `${format} budget ${budget}: output`);
      const size = printedSize(fit.output, format);
      assert.equal(size, Math.ceil(Buffer.byteLength(fit.output, 'utf8') / 4));
      if (overBudget) {
        sawOver = true;
        // Over budget is judged on the unflagged k = 0 output; JSON `true` is one byte shorter than `false`.
        assert.ok(sizes[0] > budget);
        assert.ok(format === 'json' ? JSON.parse(fit.output).size.over_budget === true : fit.output.includes(' | over budget\n'));
      } else {
        assert.ok(size <= budget, `${format} budget ${budget}: size ${size} within budget`);
        if (k > 0 && k < n) sawPartial = true;
      }
      assert.deepEqual(droppedIdsOf(fit.output, format), cutOrder.filter((_, i) => !fit.kept[i]), 'dropped ids in cut order');
    }
    assert.ok(sawOver && sawPartial, `${format}: the sweep covers over budget and partial cuts`);
    const all = fitBudget(pack, full, format);
    assert.equal(all.k, n);
    assert.deepEqual(droppedIdsOf(all.output, format), [], 'dropped: 0 items');
  }
});

test('TASK-012 ADR-005: for every item type the item line is longer than its dropped-list entry, and fitBudget finds the largest fitting k', async () => {
  const { packLengths, fitBudget, renderPack } = await import('./context-pack.mjs');
  const bare = (fields) => ({ verdict: 'gap', labels: [], score: 0, parents: [], ...fields });
  const items = [
    bare({ id: 'req:s:REQ-001', type: 'req' }),
    bare({ id: 'ac:s:REQ-001-AC1', type: 'ac' }),
    bare({ id: 'spec:s:design.md#x', type: 'spec' }),
    bare({ id: 'feature:s:FEAT-001', type: 'feature' }),
    bare({ id: 'file:src/a.mjs', type: 'file' }),
    bare({ id: 'sym:src/b.mjs:3:r', type: 'symbol', kind: 'function', name: 'r', location: 'src/b.mjs:3' }),
  ];
  const pack = renderFixture({ items });
  for (const format of ['text', 'json']) {
    const lengths = packLengths(pack, format);
    assert.deepEqual([...lengths.ids].sort(), items.map((i) => i.id).sort());
    for (let i = 0; i < items.length; i += 1) {
      assert.ok(lengths.itemBytes[i] > lengths.droppedBytes[i], `${format} ${lengths.ids[i]}: item line longer than dropped entry`);
    }
    // Since context-pack-query-hygiene TASK-004 fitBudget follows the Fit rule (one pass, keep each item whose
    // candidate output fits), so it matches the per-visit render oracle rather than the largest fitting prefix k.
    for (let budget = 1; budget <= 400; budget += 1) {
      const fit = fitBudget(pack, budget, format);
      const ref = fitRuleOracle(pack, budget, format, renderPack);
      assert.equal(fit.k, ref.k, `${format} budget ${budget}`);
      assert.deepEqual(fit.kept, ref.kept, `${format} budget ${budget}`);
      assert.deepEqual(droppedIdsOf(fit.output, format), lengths.ids.filter((_, i) => !fit.kept[i]));
    }
  }
});

test('TASK-012 REQ-008 AC4: when the header and full dropped list exceed the budget, 0 items are kept and `over budget` is stated', async () => {
  const { fitBudget, compareItems } = await import('./context-pack.mjs');
  const pack = renderFixture();
  const fit = fitBudget(pack, 1, 'text');
  assert.equal(fit.k, 0);
  assert.equal(fit.overBudget, true);
  assert.ok(fit.output.startsWith('asdd context: query eval pipeline | budget 8000 | size '));
  assert.ok(/ estimated tokens \| over budget\n/.test(fit.output));
  assert.ok(fit.output.includes('degraded: Knowledge index stale (.harness/knowledge/meta.json)\n'));
  assert.ok(fit.output.includes('items: 0 kept, 6 dropped\n'));
  assert.ok(fit.output.endsWith(`dropped: 6 items (req 1, ac 1, feature 2, file 1, symbol 1): ${[...pack.items].sort(compareItems).map((i) => i.id).join(' ')}\n`));
});

test('1.3.0 REQ-008 AC1 AC2: the dropped summary names at most 20 ids, counts every dropped item per type, and stays small at a small budget', async () => {
  const { fitBudget, renderPack, compareItems, DROPPED_ID_LIMIT } = await import('./context-pack.mjs');
  assert.equal(DROPPED_ID_LIMIT, 20);
  const bare = (fields) => ({ verdict: 'implemented', labels: [], score: 0, parents: [], ...fields });
  const items = [];
  for (let i = 0; i < 300; i += 1) items.push(bare({ id: `file:src/f${String(i).padStart(3, '0')}.mjs`, type: 'file' }));
  for (let i = 0; i < 400; i += 1) {
    const path = `src/s${String(i).padStart(3, '0')}.mjs`;
    items.push(bare({ id: `sym:${path}:1:f`, type: 'symbol', kind: 'function', name: 'f', location: `${path}:1` }));
  }
  const pack = renderFixture({ items });
  const cutOrder = [...items].sort(compareItems).map((i) => i.id);
  for (const format of ['text', 'json']) {
    const fit = fitBudget(pack, 500, format);
    assert.equal(fit.overBudget, false, `${format}: the summary fits a budget of 500`);
    assert.ok(fit.k > 0 && fit.k < items.length);
    assert.deepEqual(droppedIdsOf(fit.output, format), cutOrder.slice(fit.k, fit.k + 20));
    const files = cutOrder.slice(fit.k).filter((id) => id.startsWith('file:')).length;
    const byType = { ...(files ? { file: files } : {}), symbol: items.length - fit.k - files };
    if (format === 'json') {
      const j = JSON.parse(fit.output);
      assert.equal(j.dropped_count, items.length - fit.k);
      assert.deepEqual(j.dropped_by_type, byType);
    } else {
      const types = Object.entries(byType).map(([t, c]) => `${t} ${c}`).join(', ');
      assert.ok(fit.output.includes(`dropped: ${items.length - fit.k} items (${types}): `));
      assert.ok(fit.output.endsWith(` (+${items.length - fit.k - 20} more)\n`));
    }
    // brute force: no larger k fits
    for (let k = fit.k + 1; k <= Math.min(items.length, fit.k + 40); k += 1) {
      const out = renderPack(pack, k, format);
      assert.ok(Math.ceil(Buffer.byteLength(out, 'utf8') / 4) > 500, `${format}: k = ${k} does not fit`);
    }
  }
});

// ── TASK-013: run wired end to end (design §5, §6.3, §7; REQ-007 AC4, REQ-010, REQ-012 1.2.0) ─────────────────────

const CONTEXT_PACK = join(KIT, 'cli', 'src', 'harness', 'context-pack.mjs');

test('TASK-013 REQ-012 AC2 AC3 AC4 AC6 Conventions: context-pack.mjs holds none of the forbidden imports, identifiers, or calls', () => {
  const src = readFileSync(CONTEXT_PACK, 'utf8');
  const specifiers = [...src.matchAll(/\b(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
  for (const banned of [/env-loader\.mjs$/, /sync-knowledge\.mjs$/, /^(node:)?https?$/, /^(node:)?net$/]) {
    assert.deepEqual(specifiers.filter((s) => banned.test(s)), [], `forbidden import ${banned}`);
  }
  const forbidden = {
    'fetch(': /\bfetch\s*\(/, writeFileSync: /\bwriteFileSync\b/, mkdirSync: /\bmkdirSync\b/, rmSync: /\brmSync\b/,
    appendFile: /\bappendFile/, localeCompare: /\blocaleCompare\b/, Date: /\bDate\b/,
    'performance.now': /\bperformance\s*\.\s*now\b/, 'process.pid': /\bprocess\s*\.\s*pid\b/, hrtime: /\bhrtime\b/,
  };
  for (const [name, re] of Object.entries(forbidden)) assert.doesNotMatch(src, re, `forbidden identifier ${name}`);
  // ADR-001: only tokenize and lexicalScore come from knowledge-query.mjs, by one named static import.
  const kq = [...src.matchAll(/import\s*([^;]*?)\s*from\s*['"]\.\/knowledge-query\.mjs['"]/g)];
  assert.equal(kq.length, 1, 'exactly one import of knowledge-query.mjs');
  const names = kq[0][1].replace(/[{}\s]/g, '').split(',').filter(Boolean).sort();
  assert.deepEqual(names, ['lexicalScore', 'tokenize']);
  assert.doesNotMatch(src, /import\s*\(\s*['"][^'"]*knowledge-query/, 'no dynamic import of knowledge-query.mjs');
  // Comments stripped (line-leading `*` and `//`) so prose such as "binary search (…)" is not a call.
  const code = src.split('\n').filter((l) => !/^\s*(\*|\/\/|\/\*)/.test(l)).join('\n');
  assert.doesNotMatch(code, /(?<![.\w])(search|trace|slice)\s*\(/, 'no bare search()/trace()/slice() call');
});

/** Runs the command as a pipeline agent would: `node context-pack.mjs <args>` with cwd = the fixture. */
function runContext(root, args) {
  return spawnSync(process.execPath, [CONTEXT_PACK, ...args], { cwd: root, encoding: 'utf8', timeout: 120000 });
}

const E2E_SLICE = 'evaluator-pack';
const E2E_FILES = {
  'src/eval.mjs': 'export function evaluateHand(cards) {\n  return cards.length;\n}\n',
  'src/use.mjs': "import { evaluateHand } from './eval.mjs';\nexport const n = evaluateHand([]);\n",
};

/** Knowledge synced (and optionally a codegraph index) on a git repo, so `git ls-files` and codegraph both apply. */
function e2eRepo({ codegraph }) {
  const root = makeFixtureRepo({ slice: E2E_SLICE, files: E2E_FILES });
  assert.equal(spawnSync('git', ['init', '-q', root], { stdio: 'ignore' }).status, 0, 'git init failed');
  if (codegraph) {
    const init = spawnSync('codegraph', ['init', '-y', root], { cwd: root, env: SETUP_ENV, encoding: 'utf8' });
    assert.equal(init.status, 0, `codegraph init failed: ${init.stderr}`);
  }
  return root;
}

/** Runs text and --json twice each; asserts exit 0, empty-free stdout, a header, and byte-identical reruns. */
function assertStableRuns(root) {
  const outputs = {};
  for (const [label, args] of [['text', [E2E_SLICE]], ['json', [E2E_SLICE, '--json']]]) {
    const first = runContext(root, args);
    const second = runContext(root, args);
    for (const r of [first, second]) {
      assert.equal(r.status, 0, `${label}: exit ${r.status}; stderr: ${r.stderr}`);
      assert.doesNotMatch(r.stderr, /\n\s+at .+:\d+:\d+/, `${label}: stack trace`);
    }
    assert.equal(second.stdout, first.stdout, `${label}: rerun is not byte-identical (REQ-010 AC1)`);
    assert.ok(!first.stdout.includes(root), `${label}: an absolute path was printed (REQ-012 AC5)`);
    outputs[label] = first.stdout;
  }
  assert.ok(outputs.text.startsWith(`asdd context: slice ${E2E_SLICE} | budget 8000 | size `), outputs.text.split('\n')[0]);
  const json = JSON.parse(outputs.json);
  assert.equal(json.mode, 'slice');
  assert.equal(json.argument, E2E_SLICE);
  assert.equal(json.budget, 8000);
  assert.equal(typeof json.size.estimated_tokens, 'number');
  return outputs;
}

test('TASK-013 REQ-007 AC4 REQ-010 AC1 REQ-012 AC1: with a synced Knowledge index and a codegraph index, text and --json exit 0, rerun byte-identically, and leave every file unchanged', { skip: SKIP }, () => {
  const root = e2eRepo({ codegraph: true });
  try {
    const before = snapshot(root);
    assert.ok(before.some((f) => f.rel.startsWith('.harness/knowledge/')), 'fixture has a Knowledge index');
    assert.ok(before.some((f) => f.rel.startsWith('.codegraph/')), 'fixture has a codegraph index');
    const outputs = assertStableRuns(root);
    assert.doesNotMatch(outputs.text, /^degraded: Codegraph index/m, 'the codegraph index is ready');
    assert.doesNotMatch(outputs.text, /^degraded: Knowledge index/m, 'the Knowledge index is fresh');
    assert.deepEqual(snapshot(root), before, 'REQ-012 AC1: a file changed');
    assert.deepEqual(sqliteTransients(root), [], 'SQLite -wal/-shm left behind');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-013 REQ-007 AC4 REQ-010 AC1 REQ-012 AC1: with no codegraph index (degraded source) text and --json still exit 0, rerun byte-identically, and leave every file unchanged', () => {
  const root = e2eRepo({ codegraph: false });
  try {
    const before = snapshot(root);
    assert.ok(before.some((f) => f.rel.startsWith('.harness/knowledge/')), 'fixture has a Knowledge index');
    const outputs = assertStableRuns(root);
    assert.match(outputs.text, /^degraded: Codegraph index (codegraph missing|not initialized)/m);
    assert.deepEqual(snapshot(root), before, 'REQ-012 AC1: a file changed');
    assert.ok(!existsSync(join(root, '.codegraph')), 'the command created no codegraph index');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('TASK-013 §6.3: an internal error in the pipeline exits 1 with nothing on stdout (never a degraded pack)', () => {
  const root = makeFixtureRepo({ slice: E2E_SLICE });
  try {
    // A child process, so the patched port cannot touch this runner's stdout: runMain over run with a throwing port.
    const script = join(root, 'boom.mjs');
    const url = (rel) => pathToFileURL(join(KIT, 'cli', 'src', 'harness', rel)).href;
    writeFileSync(script, [
      `import { runMain } from ${JSON.stringify(url('commands.mjs'))};`,
      `import { run } from ${JSON.stringify(url('context-pack.mjs'))};`,
      `const boom = () => { throw new Error('internal boom'); };`,
      `await runMain(import.meta.url, (argv) => run(argv, { checkKnowledge: boom, runCodegraph: async () => { throw Object.assign(new Error('x'), { code: 'ENOENT' }); } }), 'context');`,
      '',
    ].join('\n'));
    const r = spawnSync(process.execPath, [script, E2E_SLICE], { cwd: root, encoding: 'utf8' });
    assert.equal(r.status, 1, r.stderr);
    assert.equal(r.stdout, '');
    assert.match(r.stderr, /internal boom/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// ── context-pack-stale-owner: stale owners on `stale` items (slice context-pack-stale-owner spec.md REQ-001…005) ────

/** s1 owns FA (fresh) on hub file a, FD (own stale) on d, FE (stale) on missing m; other slices own stale FB, FC on a. */
function staleOwnerPack() {
  const FA1 = 'feature:s1:F-01';
  const FB1 = 'feature:zeta:F-02';
  const FC1 = 'feature:alpha:F-03';
  const FD1 = 'feature:s1:F-04';
  const FE1 = 'feature:s1:F-05';
  const [R1, R2, R3] = ['req:s1:REQ-001', 'req:s1:REQ-002', 'req:s1:REQ-003'];
  const pack = plainPack({
    items: [
      reqItem(R1), reqItem(R2), reqItem(R3),
      featItem(FA1, { parents: [R1], files: ['src/a.mjs', 'src/c.mjs'] }),
      featItem(FD1, { parents: [R2], files: ['src/d.mjs'] }),
      featItem(FE1, { parents: [R3], files: ['src/m.mjs'] }),
      fileItem('src/a.mjs', { parents: [FA1] }), fileItem('src/c.mjs', { parents: [FA1] }), fileItem('src/d.mjs', { parents: [FD1] }),
      fileItem('src/m.mjs', { missing: true, parents: [FE1] }),
      symItem('src/a.mjs', 1, 'hub', ['file:src/a.mjs']),
      acItem('ac:s1:AC-001', 'REQ-001 and REQ-002.'),
      specSecItem('spec:s1:design#00000000', 'No id here.'),
    ],
    evidence: {
      [FA1]: { recorded: H('a'), recomputed: H('a'), covers_env: false },
      [FB1]: { recorded: H('b'), recomputed: H('c'), covers_env: false },
      [FC1]: { recorded: H('d'), recomputed: H('e'), covers_env: false },
      [FD1]: { recorded: H('f'), recomputed: H('0'), covers_env: false },
      [FE1]: { recorded: H('1'), recomputed: H('2'), covers_env: false },
    },
    owners: { 'src/a.mjs': [FA1, FB1, FC1], 'src/c.mjs': [FA1], 'src/d.mjs': [FD1], 'src/m.mjs': [FE1] },
    facts: { 'src/a.mjs': codeFact(1), 'src/c.mjs': codeFact(1), 'src/d.mjs': codeFact(1), 'src/m.mjs': { missing: true, code_file: true, symbols: 0 } },
    owned: new Set(['src/a.mjs', 'src/c.mjs', 'src/d.mjs']),
  });
  pack.requirements = reqMap({ s1: { [R1]: [FA1], [R2]: [FD1], [R3]: [FE1] } });
  pack.feature_files = new Map([[FA1, ['src/a.mjs', 'src/c.mjs']], [FD1, ['src/d.mjs']], [FE1, ['src/m.mjs']]]);
  return { pack, FA1, FB1, FC1, FD1, FE1, R1, R2, R3 };
}

test('context-pack-stale-owner TASK-001 REQ-002 REQ-004: every `stale` item names its stale-evidence owners in id order; other items name none', async () => {
  const { evaluateVerdicts } = await import('./context-pack.mjs');
  const { pack, FA1, FB1, FC1, FD1, FE1, R1, R2, R3 } = staleOwnerPack();
  const out = evaluateVerdicts(pack);
  const item = (id) => out.items.find((i) => i.id === id);
  const foreign = [FC1, FB1]; // alpha < zeta (UTF-16), though owners lists zeta first
  const expected = {
    'file:src/a.mjs': ['stale', foreign],
    'sym:src/a.mjs:1:hub': ['stale', foreign],
    [FA1]: ['stale', foreign],
    [R1]: ['stale', foreign],
    'file:src/d.mjs': ['stale', [FD1]],
    [FD1]: ['stale', [FD1]],
    [R2]: ['stale', [FD1]],
    'ac:s1:AC-001': ['stale', [FC1, FD1, FB1]],
    'file:src/c.mjs': ['implemented', undefined],
    [FE1]: ['gap', undefined],
    'file:src/m.mjs': ['gap', undefined],
    [R3]: ['gap', undefined],
    'spec:s1:design#00000000': ['gap', undefined],
  };
  assert.equal(out.items.length, Object.keys(expected).length);
  for (const [id, [verdict, owners]] of Object.entries(expected)) {
    assert.equal(item(id).verdict, verdict, `${id} verdict`);
    assert.deepEqual(item(id).stale_from, owners, `${id} stale_from`);
  }
  // Verdicts and labels unchanged (REQ-004): the CON-004 label stays on the gap items, nothing else gains a label.
  assert.deepEqual(item(FE1).labels, ['stale evidence']);
  assert.deepEqual(item('file:src/m.mjs').labels, ['stale evidence']);
  for (const id of Object.keys(expected)) if (id !== FE1 && id !== 'file:src/m.mjs') assert.deepEqual(item(id).labels, [], id);
});

test('context-pack-stale-owner TASK-001 REQ-002: evaluateVerdicts stays pure and idempotent with stale owners', async () => {
  const { evaluateVerdicts } = await import('./context-pack.mjs');
  const { pack } = staleOwnerPack();
  const before = JSON.stringify(pack.items);
  const once = evaluateVerdicts(pack);
  assert.equal(JSON.stringify(pack.items), before, 'input items not mutated');
  const twice = evaluateVerdicts(once);
  assert.deepEqual(twice.items, once.items);
  assert.equal(JSON.stringify(evaluateVerdicts(staleOwnerPack().pack).items), JSON.stringify(once.items), 'deterministic');
});

const ownerIds = (n) => Array.from({ length: n }, (_, i) => `feature:o${String(i).padStart(2, '0')}:F-1`);

test('context-pack-stale-owner TASK-002 REQ-001: text names stale owners after the labels and symbol fields, before parents; JSON adds stale_from / stale_from_count after parents', async () => {
  const { renderPack } = await import('./context-pack.mjs');
  const pack = renderFixture({
    items: [
      { id: 'sym:src/b.mjs:3:run', type: 'symbol', verdict: 'stale', labels: ['x'], score: 0, parents: ['file:src/b.mjs'], kind: 'function', name: 'run', location: 'src/b.mjs:3', path: 'src/b.mjs', stale_from: ['feature:a:F-1', 'feature:b:F-2'] },
      { id: 'ac:s:REQ-001-AC1', type: 'ac', verdict: 'stale', labels: [], score: 0.25, parents: [], excerpt: 'When x.\n', stale_from: ['feature:a:F-1'] },
      { id: 'req:s:REQ-001', type: 'req', verdict: 'implemented', labels: [], score: 0, parents: [] },
    ],
  });
  const text = renderPack(pack, 3, 'text');
  assert.ok(text.includes('\n[stale] ac:s:REQ-001-AC1 score 0.250 stale from feature:a:F-1\n    When x.\n'), text);
  assert.ok(text.includes('\n[stale] sym:src/b.mjs:3:run (x) function run src/b.mjs:3 stale from feature:a:F-1, feature:b:F-2 parents file:src/b.mjs\n'), text);
  assert.ok(text.includes('\n[implemented] req:s:REQ-001\n'), 'no stale owners on a non-stale item');
  const json = JSON.parse(renderPack(pack, 3, 'json'));
  const byId = new Map(json.items.map((i) => [i.id, i]));
  assert.deepEqual(byId.get('ac:s:REQ-001-AC1'), {
    id: 'ac:s:REQ-001-AC1', type: 'ac', verdict: 'stale', labels: [], score: 0.25, parents: [], stale_from: ['feature:a:F-1'], stale_from_count: 1, excerpt: 'When x.\n',
  });
  assert.deepEqual(Object.keys(byId.get('sym:src/b.mjs:3:run')), ['id', 'type', 'verdict', 'labels', 'score', 'parents', 'stale_from', 'stale_from_count', 'kind', 'name', 'location']);
  assert.deepEqual(Object.keys(byId.get('req:s:REQ-001')), ['id', 'type', 'verdict', 'labels', 'score', 'parents']);
});

test('context-pack-stale-owner TASK-002 REQ-003 (limit 5, context-pack amendment 2026-12-03): at most STALE_OWNER_LIMIT ids per item, the rest as (+m more) / stale_from_count', async () => {
  const { renderPack, STALE_OWNER_LIMIT } = await import('./context-pack.mjs');
  assert.equal(STALE_OWNER_LIMIT, 5);
  for (const [n, more] of [[5, ''], [6, ' (+1 more)'], [57, ' (+52 more)']]) {
    const ids = ownerIds(n);
    const pack = renderFixture({ items: [{ id: 'file:package.json', type: 'file', verdict: 'stale', labels: [], score: 0, parents: ['feature:s:F-1'], path: 'package.json', stale_from: ids }] });
    const line = renderPack(pack, 1, 'text').split('\n').find((l) => l.startsWith('[stale] '));
    assert.equal(line, `[stale] file:package.json stale from ${ids.slice(0, 5).join(', ')}${more} parents feature:s:F-1`, `n = ${n}`);
    const item = JSON.parse(renderPack(pack, 1, 'json')).items[0];
    assert.deepEqual(item.stale_from, ids.slice(0, 5));
    assert.equal(item.stale_from_count, n);
  }
});

test('context-pack-stale-owner TASK-002 REQ-005: with stale owners, a budget sweep matches the brute-force largest fitting k and every fitted size is ceil(bytes / 4) <= budget', async () => {
  const { fitBudget, renderPack } = await import('./context-pack.mjs');
  const { evaluateVerdicts } = await import('./context-pack.mjs');
  const evaluated = evaluateVerdicts(staleOwnerPack().pack);
  const pack = { ...renderFixture(), items: evaluated.items.map((i, x) => (x === 0 ? { ...i, stale_from: i.verdict === 'stale' ? ownerIds(30) : undefined } : i)) };
  assert.ok(pack.items.some((i) => i.stale_from?.length), 'fixture carries stale owners');
  const n = pack.items.length;
  for (const format of ['text', 'json']) {
    const sizes = [];
    for (let k = 0; k <= n; k += 1) sizes.push(Math.ceil(Buffer.byteLength(renderPack(pack, k, format), 'utf8') / 4));
    for (let budget = 1; budget <= sizes[n]; budget += 1) {
      // Reference since context-pack-query-hygiene TASK-004: the Fit-rule oracle, not the largest fitting prefix k.
      const ref = fitRuleOracle(pack, budget, format, renderPack);
      const fit = fitBudget(pack, budget, format);
      assert.equal(fit.k, ref.k, `${format} budget ${budget}`);
      assert.equal(fit.output, ref.output, `${format} budget ${budget}`);
      assert.equal(fit.overBudget, ref.overBudget);
      const size = Math.ceil(Buffer.byteLength(fit.output, 'utf8') / 4);
      if (!fit.overBudget) assert.ok(size <= budget, `${format} budget ${budget}: ${size}`);
    }
    assert.ok(fitBudget(pack, sizes[n], format).output.includes(format === 'json' ? '"stale_from_count":' : ' stale from '));
  }
});

// ── query-hygiene T002: renderPack with a kept mask over the cut order (design §2, §3.1; REQ-008 AC2) ───────────

const CUT_IDS = ['feature:s:FEAT-001', 'file:src/a.mjs', 'ac:s:REQ-001-AC1', 'sym:src/b.mjs:3:run', 'req:s:REQ-001', 'feature:s:FEAT-000'];

test('query-hygiene T002 REQ-001 AC1: a text mask keeping cut positions 0 and 2 prints those items and the others as dropped in cut order', async () => {
  const { renderPack } = await import('./context-pack.mjs');
  const out = renderPack(renderFixture(), [true, false, true, false, false, false], 'text');
  const size = Math.ceil(Buffer.byteLength(out, 'utf8') / 4);
  const expected = `${[
    ...RENDER_HEAD(size, 2, 4),
    RENDER_LINES[0],
    RENDER_LINES[2],
    RENDER_LINES[3],
    `dropped: 4 items (req 1, feature 1, file 1, symbol 1): ${[1, 3, 4, 5].map((i) => CUT_IDS[i]).join(' ')}`,
  ].join('\n')}\n`;
  assert.equal(out, expected);
  assertSized(out, size);
});

test('query-hygiene T002 REQ-001 AC1: a JSON mask keeping cut positions 0 and 2 lists those items, counts, and dropped ids in cut order', async () => {
  const { renderPack } = await import('./context-pack.mjs');
  const out = renderPack(renderFixture(), [true, false, true, false, false, false], 'json');
  const parsed = JSON.parse(out);
  assert.deepEqual(parsed.items.map((i) => i.id), [CUT_IDS[0], CUT_IDS[2]]);
  assert.equal(parsed.kept, 2);
  assert.equal(parsed.dropped_count, 4);
  assert.deepEqual(parsed.dropped_by_type, { req: 1, feature: 1, file: 1, symbol: 1 });
  assert.deepEqual(parsed.dropped, [1, 3, 4, 5].map((i) => CUT_IDS[i]));
  assert.equal(parsed.size.estimated_tokens, Math.ceil(Buffer.byteLength(out, 'utf8') / 4));
});

test('query-hygiene T002 REQ-001 AC1: the prefix mask of every k renders byte-identical to numeric k (text and JSON)', async () => {
  const { renderPack } = await import('./context-pack.mjs');
  const pack = renderFixture();
  const n = pack.items.length;
  for (const format of ['text', 'json']) {
    for (let k = 0; k <= n; k += 1) {
      const mask = Array.from({ length: n }, (_, i) => i < k);
      assert.equal(renderPack(pack, mask, format), renderPack(pack, k, format), `${format} k=${k}`);
      assert.equal(renderPack(pack, mask, format, { overBudget: true }), renderPack(pack, k, format, { overBudget: true }), `${format} k=${k} over`);
    }
  }
});

// ── query-hygiene T004: fitBudget Fit rule (design §3.1 "Fit rule", §9.4 item 2, ADR-001; REQ-001 AC1 AC3 AC4 AC5) ──

const sizeOfOut = (out) => Math.ceil(Buffer.byteLength(out, 'utf8') / 4);

/**
 * Test-only Fit-rule oracle (design §9.4 item 2): visit the cut order once; for visit i render the kept mask plus i
 * (every other item dropped) and keep i when its estimated size is within the budget; then render the final mask.
 * None kept: the all-dropped output, flagged over budget only when it exceeds the budget.
 */
function fitRuleOracle(pack, budget, format, renderPack) {
  const n = pack.items.length;
  const mask = new Array(n).fill(false);
  for (let i = 0; i < n; i += 1) {
    mask[i] = true;
    if (sizeOfOut(renderPack(pack, [...mask], format)) > budget) mask[i] = false;
  }
  const k = mask.filter(Boolean).length;
  const plain = renderPack(pack, [...mask], format);
  const overBudget = k === 0 && sizeOfOut(plain) > budget;
  return { k, kept: mask, overBudget, output: overBudget ? renderPack(pack, [...mask], format, { overBudget: true }) : plain };
}

/** A deterministic synthetic pack of n items with mixed types, verdicts, scores, id and excerpt lengths. */
function t004Pack(seed, n, { bigEvery = 5 } = {}) {
  let s = seed >>> 0;
  const rnd = (m) => {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    return (s >>> 16) % m;
  };
  const types = ['req', 'ac', 'spec', 'feature', 'file', 'symbol'];
  const verdicts = ['gap', 'stale', 'unspecified', 'implemented'];
  const items = [];
  for (let i = 0; i < n; i += 1) {
    const type = types[rnd(types.length)];
    const id = `${type === 'symbol' ? 'sym' : type}:t${String(i).padStart(3, '0')}${'x'.repeat(rnd(12))}`;
    const big = bigEvery > 0 && rnd(bigEvery) === 0;
    const excerpt = 'w'.repeat(big ? 200 + rnd(400) : rnd(40));
    const symbol = type === 'symbol' ? { kind: 'function', name: 'f', location: 'src/x.mjs:1' } : {};
    items.push({ id, type, verdict: verdicts[rnd(4)], labels: [], score: rnd(4) / 4, parents: [], excerpt, ...symbol });
  }
  return renderFixture({ items });
}

/** Budgets 1 … full + 5 (every one when small, else ~200 evenly spaced) plus the all-dropped size ± 1. */
function t004Budgets(pack, format, renderPack) {
  const n = pack.items.length;
  const full = sizeOfOut(renderPack(pack, n, format));
  const zero = sizeOfOut(renderPack(pack, 0, format));
  const step = Math.max(1, Math.floor(full / 200));
  const budgets = new Set([zero - 1, zero, zero + 1]);
  for (let b = 1; b <= full + 5; b += step) budgets.add(b);
  return [...budgets].filter((b) => b >= 1).sort((a, b) => a - b);
}

/** A gap item with a large excerpt (first in the cut order) followed by `small` implemented small items. */
function t004OversizedPack(small = 5) {
  const items = [{ id: 'req:s:REQ-900', type: 'req', verdict: 'gap', labels: [], score: 1, parents: [], excerpt: 'big '.repeat(600) }];
  for (let i = 0; i < small; i += 1) {
    items.push({ id: `file:src/s${i}.mjs`, type: 'file', verdict: 'implemented', labels: [], score: 0, parents: [], path: `src/s${i}.mjs`, missing: false });
  }
  return renderFixture({ items });
}

test('query-hygiene T004 REQ-001 AC1 AC3: on synthetic packs and budget sweeps, fitBudget equals the per-visit render oracle (text and JSON)', async () => {
  const { fitBudget, renderPack } = await import('./context-pack.mjs');
  const packs = [renderFixture(), t004OversizedPack(), t004Pack(7, 12), t004Pack(42, 30), t004Pack(1234, 26, { bigEvery: 3 })];
  let sawGap = 0;
  for (const [p, pack] of packs.entries()) {
    for (const format of ['text', 'json']) {
      for (const budget of t004Budgets(pack, format, renderPack)) {
        const want = fitRuleOracle(pack, budget, format, renderPack);
        const fit = fitBudget(pack, budget, format);
        const at = `pack ${p} ${format} budget ${budget}`;
        assert.equal(fit.output, want.output, `${at}: output`);
        assert.equal(fit.k, want.k, `${at}: k`);
        assert.deepEqual(fit.kept, want.kept, `${at}: kept mask`);
        assert.equal(fit.overBudget, want.overBudget, `${at}: overBudget`);
        if (!fit.overBudget) assert.ok(sizeOfOut(fit.output) <= budget, `${at}: within budget`);
        const last = want.kept.lastIndexOf(true);
        if (last >= 0 && want.kept.indexOf(false) < last) sawGap += 1;
      }
    }
  }
  assert.ok(sawGap > 0, 'some sweep keeps an item after a dropped one');
});

test('query-hygiene T004 REQ-001 AC1: an oversized item followed by small ones keeps the later ones (text and JSON)', async () => {
  const { fitBudget, renderPack } = await import('./context-pack.mjs');
  const pack = t004OversizedPack(5);
  const n = pack.items.length;
  const mask = [false, true, true, true, true, true];
  for (const format of ['text', 'json']) {
    const budget = sizeOfOut(renderPack(pack, mask, format));
    assert.ok(sizeOfOut(renderPack(pack, 1, format)) > budget, `${format}: the oversized item alone does not fit`);
    const fit = fitBudget(pack, budget, format);
    assert.deepEqual(fit.kept, mask, `${format}: kept mask`);
    assert.equal(fit.k, n - 1);
    assert.equal(fit.overBudget, false);
    assert.equal(fit.output, renderPack(pack, mask, format));
    if (format === 'json') {
      const j = JSON.parse(fit.output);
      assert.deepEqual(j.items.map((i) => i.id), pack.items.slice(1).map((i) => i.id));
      assert.deepEqual(j.dropped, ['req:s:REQ-900']);
    } else {
      assert.ok(fit.output.includes(`items: ${n - 1} kept, 1 dropped\n`));
      assert.ok(fit.output.endsWith('dropped: 1 items (req 1): req:s:REQ-900\n'));
    }
  }
});

test('query-hygiene T004 REQ-001 AC4: none kept gives the all-dropped output, over budget only when it exceeds the budget', async () => {
  const { fitBudget, renderPack } = await import('./context-pack.mjs');
  const pack = t004OversizedPack(0);
  for (const format of ['text', 'json']) {
    const zero = sizeOfOut(renderPack(pack, 0, format));
    const over = fitBudget(pack, zero - 1, format);
    assert.equal(over.k, 0);
    assert.deepEqual(over.kept, [false]);
    assert.equal(over.overBudget, true);
    assert.equal(over.output, renderPack(pack, 0, format, { overBudget: true }));
    const fits = fitBudget(pack, zero, format);
    assert.equal(fits.k, 0);
    assert.deepEqual(fits.kept, [false]);
    assert.equal(fits.overBudget, false);
    assert.equal(fits.output, renderPack(pack, 0, format));
    const one = fitBudget(renderFixture(), 1, format);
    assert.equal(one.overBudget, true);
    assert.deepEqual(one.kept, new Array(6).fill(false));
  }
});

test('query-hygiene T004 REQ-001 AC1 AC3: with more than 20 dropped, the `(+m more)` boundary and the JSON comma match the oracle', async () => {
  const { fitBudget, renderPack } = await import('./context-pack.mjs');
  // 40 items: an oversized first item, then small ones; budgets cross the 20-dropped boundary of the summary.
  const pack = t004OversizedPack(39);
  const n = pack.items.length;
  for (const format of ['text', 'json']) {
    const dropCounts = new Set();
    for (const budget of t004Budgets(pack, format, renderPack)) {
      const want = fitRuleOracle(pack, budget, format, renderPack);
      const fit = fitBudget(pack, budget, format);
      assert.equal(fit.output, want.output, `${format} budget ${budget}`);
      assert.deepEqual(fit.kept, want.kept, `${format} budget ${budget}`);
      dropCounts.add(n - fit.k);
      if (format === 'json') {
        const j = JSON.parse(fit.output);
        assert.equal(j.size.estimated_tokens, sizeOfOut(fit.output));
        assert.equal(j.dropped.length, Math.min(20, n - fit.k));
      } else if (n - fit.k > 20) {
        assert.ok(fit.output.endsWith(` (+${n - fit.k - 20} more)\n`), `${format} budget ${budget}`);
      }
    }
    assert.ok([...dropCounts].some((d) => d > 20) && [...dropCounts].some((d) => d > 0 && d <= 20), `${format}: both sides of 20`);
    // JSON comma: the first kept item is not the first in the cut order.
    if (format === 'json') {
      const mask = Array.from({ length: n }, (_, i) => i > 0 && i < 10);
      const fit = fitBudget(pack, sizeOfOut(renderPack(pack, mask, format)), format);
      assert.equal(fit.kept[0], false);
      assert.ok(fit.k >= 9);
      assert.doesNotThrow(() => JSON.parse(fit.output));
    }
  }
});

test('query-hygiene T004 REQ-001 AC5: two runs of fitBudget are byte-identical', async () => {
  const { fitBudget, renderPack } = await import('./context-pack.mjs');
  for (const pack of [t004Pack(42, 30), t004OversizedPack(25)]) {
    for (const format of ['text', 'json']) {
      for (const budget of t004Budgets(pack, format, renderPack).filter((_, i) => i % 7 === 0)) {
        const a = fitBudget(pack, budget, format);
        const b = fitBudget(pack, budget, format);
        assert.equal(a.output, b.output);
        assert.deepEqual(a, b);
      }
    }
  }
});

// ── query-hygiene T006: Report item classification on spec: items, never printed (design §3.2; REQ-002 AC1 AC3) ──

const T006_REPORTS = ['measurement', 'spec-coverage-report', 'spec-validation-report', 'code-review-report'];

test('query-hygiene T006 REQ-002 AC1: REPORT_DOC_TYPES lists the four report doc types and is frozen', async () => {
  const { REPORT_DOC_TYPES } = await import('./context-pack.mjs');
  assert.deepEqual([...REPORT_DOC_TYPES], T006_REPORTS);
  assert.ok(Object.isFrozen(REPORT_DOC_TYPES));
});

test('query-hygiene T006 REQ-002 AC1: isReportItem is true only for spec: items of a report doc type', async () => {
  const { isReportItem } = await import('./context-pack.mjs');
  for (const docType of T006_REPORTS) {
    assert.equal(isReportItem({ id: `spec:s:${docType}#abc`, type: 'spec', doc_type: docType }), true, docType);
  }
  for (const docType of ['design', 'requirements', 'tasks', null, undefined]) {
    assert.equal(isReportItem({ id: `spec:s:${docType}#abc`, type: 'spec', doc_type: docType }), false, String(docType));
  }
  for (const type of ['req', 'ac']) {
    for (const docType of T006_REPORTS) {
      assert.equal(isReportItem({ id: `${type}:s:REQ-001`, type, doc_type: docType }), false, `${type} ${docType}`);
    }
  }
});

test('query-hygiene T006 REQ-002 AC1 AC3: specItem takes doc_type from a spec: chunk node, null for other node shapes', async () => {
  const { specItem } = await import('./context-pack.mjs');
  const spec = specItem({ id: 'chunk:spec:x:measurement#0123abcd', node: 'spec:x:measurement', text: 'body' }, 0.5);
  assert.equal(spec.type, 'spec');
  assert.equal(spec.doc_type, 'measurement');
  assert.equal(spec.score, 0.5);
  assert.equal(spec.excerpt, 'body');
  const design = specItem({ id: 'chunk:spec:x:design#0123abcd', node: 'spec:x:design', text: 'd' }, 0);
  assert.equal(design.doc_type, 'design');
  const req = specItem({ id: 'chunk:req:x:REQ-001', node: 'req:x:REQ-001', text: 'r' }, 0);
  assert.equal(req.type, 'req');
  assert.equal(req.doc_type, null);
  const ac = specItem({ id: 'chunk:ac:x:REQ-001-AC1', node: 'ac:x:REQ-001-AC1', text: 'a' }, 0);
  assert.equal(ac.doc_type, null);
});

test('query-hygiene T006 REQ-002 AC1: renderPack text and JSON are byte-identical with and without doc_type on items', async () => {
  const { renderPack } = await import('./context-pack.mjs');
  const base = renderFixture();
  const specs = [
    // Since T008 (query mode ranks a Report item after a specification item of its verdict) the design item scores
    // higher, so the cut order is the same with and without doc_type and only the printed bytes are compared.
    { id: 'spec:s:measurement#aaaa0000', type: 'spec', verdict: null, labels: [], score: 0.3, parents: [], excerpt: 'm' },
    { id: 'spec:s:design#bbbb1111', type: 'spec', verdict: null, labels: [], score: 0.4, parents: [], excerpt: 'd' },
  ];
  const without = { ...base, items: [...base.items, ...specs] };
  const docTypeOf = (i) => (i.type === 'spec' ? i.id.split(':')[2].split('#')[0] : null);
  const withDocType = { ...base, items: without.items.map((i) => ({ ...i, doc_type: docTypeOf(i) })) };
  for (const format of ['text', 'json']) {
    for (const keep of [0, 3, without.items.length]) {
      const a = renderPack(without, keep, format);
      const b = renderPack(withDocType, keep, format);
      assert.equal(b, a, `${format} keep ${keep}`);
      assert.ok(!b.includes('doc_type'), `${format} keep ${keep}`);
    }
  }
});

// ── query-hygiene T008: mode-dependent cut comparator (design §3.1 "Cut order", §9.4 item 3, ADR-002; REQ-002 AC1 AC2 AC4) ──

/**
 * Report item `measurement` (gap, high score) between a specification item of the same verdict (gap, low score) and a
 * specification item of a later verdict (stale); a feature names all three as parents in a scrambled order.
 */
function t008Pack(mode) {
  const spec = (id, docType, verdict, score) => ({ id, type: 'spec', doc_type: docType, verdict, labels: [], score, parents: [], excerpt: docType });
  const items = [
    spec('spec:s:requirements#cccc2222', 'requirements', 'stale', 0.5),
    { id: 'feature:s:FEAT-001', type: 'feature', verdict: 'implemented', labels: [], score: 0, slice_id: 's', files: [],
      parents: ['spec:s:requirements#cccc2222', 'spec:s:measurement#bbbb1111', 'spec:s:design#aaaa0000'] },
    spec('spec:s:measurement#bbbb1111', 'measurement', 'gap', 0.9),
    spec('spec:s:design#aaaa0000', 'design', 'gap', 0.1),
  ];
  const base = renderFixture({ items });
  return { ...base, opts: { ...base.opts, mode } };
}

const T008_QUERY = ['spec:s:design#aaaa0000', 'spec:s:measurement#bbbb1111', 'spec:s:requirements#cccc2222', 'feature:s:FEAT-001'];
const T008_SLICE = ['spec:s:measurement#bbbb1111', 'spec:s:design#aaaa0000', 'spec:s:requirements#cccc2222', 'feature:s:FEAT-001'];

test('query-hygiene T008 REQ-002 AC2: cutComparator returns compareQueryItems for query mode and compareItems otherwise', async () => {
  const { cutComparator, compareQueryItems, compareItems } = await import('./context-pack.mjs');
  assert.equal(typeof compareQueryItems, 'function');
  assert.equal(cutComparator('query'), compareQueryItems);
  assert.equal(cutComparator('slice'), compareItems);
});

test('query-hygiene T008 REQ-002 AC1 AC2: compareQueryItems ranks a Report item after a specification item of its verdict, before a later verdict', async () => {
  const { compareQueryItems, compareItems } = await import('./context-pack.mjs');
  const items = t008Pack('query').items;
  assert.deepEqual([...items].sort(compareQueryItems).map((i) => i.id), T008_QUERY);
  assert.deepEqual([...items].sort(compareItems).map((i) => i.id), T008_SLICE);
  // Without a Report item the two comparators agree (verdict, score desc, id by UTF-16 code units).
  const plain = items.map((i) => ({ ...i, doc_type: i.type === 'spec' ? 'design' : undefined }));
  assert.deepEqual([...plain].sort(compareQueryItems).map((i) => i.id), [...plain].sort(compareItems).map((i) => i.id));
  assert.equal(compareQueryItems(items[0], { ...items[0] }), 0);
});

test('query-hygiene T008 REQ-002 AC2: in query mode kept items, dropped ids, and parent ids follow the Report rule (text and JSON)', async () => {
  const { renderPack, fitBudget, packLengths } = await import('./context-pack.mjs');
  const pack = t008Pack('query');
  assert.deepEqual(packLengths(pack, 'json').ids, T008_QUERY);
  const all = JSON.parse(renderPack(pack, 4, 'json'));
  assert.deepEqual(all.items.map((i) => i.id), T008_QUERY);
  assert.deepEqual(all.items[3].parents, T008_QUERY.slice(0, 3));
  assert.deepEqual(JSON.parse(renderPack(pack, 0, 'json')).dropped, T008_QUERY);
  const text = renderPack(pack, 4, 'text');
  assert.deepEqual(T008_QUERY.map((id) => text.indexOf(`] ${id}`)).every((p, i, a) => p > 0 && (i === 0 || p > a[i - 1])), true);
  assert.ok(text.includes(`parents ${T008_QUERY.slice(0, 3).join(', ')}`), text);
  assert.ok(renderPack(pack, 0, 'text').includes(`: ${T008_QUERY.join(' ')}\n`));
  for (const format of ['text', 'json']) {
    const fit = fitBudget(pack, 100000, format);
    assert.equal(fit.output, renderPack(pack, 4, format), format);
  }
  const none = fitBudget(pack, 1, 'json');
  assert.deepEqual(JSON.parse(none.output).dropped, T008_QUERY);
});

test('query-hygiene T008 REQ-002 AC4: a slice-mode pack renders and fits in compareItems order, byte-identical with or without doc_type', async () => {
  const { renderPack, fitBudget, packLengths } = await import('./context-pack.mjs');
  const pack = t008Pack('slice');
  const stripped = { ...pack, items: pack.items.map(({ doc_type: _d, ...rest }) => rest) };
  assert.deepEqual(packLengths(pack, 'text').ids, T008_SLICE);
  const all = JSON.parse(renderPack(pack, 4, 'json'));
  assert.deepEqual(all.items.map((i) => i.id), T008_SLICE);
  assert.deepEqual(all.items[3].parents, T008_SLICE.slice(0, 3));
  assert.deepEqual(JSON.parse(renderPack(pack, 0, 'json')).dropped, T008_SLICE);
  for (const format of ['text', 'json']) {
    for (const keep of [0, 2, 4]) assert.equal(renderPack(pack, keep, format), renderPack(stripped, keep, format), `${format} ${keep}`);
    for (const budget of [1, 60, 100, 150, 100000]) {
      assert.deepEqual(fitBudget(pack, budget, format), fitBudget(stripped, budget, format), `${format} ${budget}`);
    }
  }
});
