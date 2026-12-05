import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DEFAULT_VALIDATORS, run } from '../check-invariants.mjs';
import validateContextRefs from './context-refs.mjs';
import validateIntentEvidence from './intent-evidence.mjs';

/** Run check-invariants on an empty temp root with injected validators; capture every console line. */
async function runCheck(validators, argv = []) {
  const root = mkdtempSync(join(tmpdir(), 'asdd-check-info-'));
  const lines = [];
  const saved = { log: console.log, warn: console.warn, error: console.error };
  for (const k of Object.keys(saved)) console[k] = (...a) => lines.push(a.join(' '));
  try {
    const code = await run(argv, { root, validators });
    return { code, lines, root };
  } finally {
    Object.assign(console, saved);
  }
}

test('context-pack-adoption TASK-004 a validator that only calls info prints exactly one INFO line and exits 0', async () => {
  const { code, lines, root } = await runCheck([({ info }) => info('context refs resolved')]);
  try {
    assert.equal(code, 0);
    const infos = lines.filter((l) => l.startsWith('INFO  '));
    assert.deepEqual(infos, ['INFO  context refs resolved']);
    assert.equal(lines.filter((l) => l.startsWith('FAIL  ')).length, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('context-pack-adoption TASK-004 INFO lines print after WARN lines and never change the exit code', async () => {
  const { code, lines, root } = await runCheck([
    ({ info }) => info('first note'),
    ({ warn }) => warn('a warning'),
  ]);
  try {
    assert.equal(code, 0);
    const w = lines.indexOf('WARN  a warning');
    const i = lines.indexOf('INFO  first note');
    assert.ok(w >= 0 && i > w, `INFO must follow WARN: ${JSON.stringify(lines)}`);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('context-pack-adoption TASK-004 --slice sweep filters INFO lines naming another slice', async () => {
  const { code, lines, root } = await runCheck(
    [
      ({ info }) => info('ref note on slice "other-slice"'),
      ({ info }) => info('ref note on slice "mine"'),
      ({ info }) => info('repo-global note'),
    ],
    ['--slice', 'mine'],
  );
  try {
    assert.equal(code, 0);
    const infos = lines.filter((l) => l.startsWith('INFO  '));
    assert.deepEqual(infos, ['INFO  ref note on slice "mine"', 'INFO  repo-global note']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('context-pack-adoption TASK-004 INFO lines are never recorded as a learning signal', async () => {
  const { code, root } = await runCheck(
    [({ info }) => info('only an info note'), ({ warn }) => warn('a recorded warning')],
    ['--record'],
  );
  try {
    assert.equal(code, 0);
    const dir = join(root, '.harness/state/learning/signals');
    const text = existsSync(dir)
      ? readdirSync(dir, { recursive: true })
          .map((f) => join(dir, f))
          .filter((p) => p.endsWith('.json') || p.endsWith('.jsonl'))
          .map((p) => readFileSync(p, 'utf8'))
          .join('\n')
      : '';
    assert.ok(text.includes('a recorded warning'), 'the WARN is the control: signals were written');
    assert.ok(!text.includes('only an info note'), 'INFO must not reach learning signals');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

/**
 * Seed a temp root: project.json drift keys plus slices { id: { status, sessions: { file: object } } }.
 * `nodes`: Knowledge index node ids written to .harness/knowledge/nodes.jsonl; `null` leaves the index absent.
 */
function seedRoot(drift, slices, nodes = DEFAULT_NODES) {
  const root = mkdtempSync(join(tmpdir(), 'asdd-ctx-refs-'));
  if (nodes !== null) {
    mkdirSync(join(root, '.harness/knowledge'), { recursive: true });
    writeFileSync(join(root, '.harness/knowledge/nodes.jsonl'), nodes.map((id) => JSON.stringify({ id })).join('\n') + '\n');
  }
  if (drift !== undefined) {
    mkdirSync(join(root, '.harness/config'), { recursive: true });
    writeFileSync(join(root, '.harness/config/project.json'), JSON.stringify({ drift }));
  }
  for (const [id, { status, sessions = {} }] of Object.entries(slices)) {
    const dir = join(root, '.harness/state/slices', id);
    mkdirSync(join(dir, 'sessions'), { recursive: true });
    writeFileSync(join(dir, 'manifest.json'), JSON.stringify({ slice_id: id, status }));
    for (const [file, body] of Object.entries(sessions)) writeFileSync(join(dir, 'sessions', file), JSON.stringify(body));
  }
  return root;
}

async function runSeeded(drift, slices, { nodes = DEFAULT_NODES, setup } = {}) {
  const root = seedRoot(drift, slices, nodes);
  setup?.(root);
  const lines = [];
  const saved = { log: console.log, warn: console.warn, error: console.error };
  for (const k of Object.keys(saved)) console[k] = (...a) => lines.push(a.join(' '));
  try {
    const code = await run([], { root, validators: [validateContextRefs] });
    return { code, lines: lines.filter((l) => /^(INFO|WARN|FAIL) /.test(l)) };
  } finally {
    Object.assign(console, saved);
    rmSync(root, { recursive: true, force: true });
  }
}

const DEFAULT_NODES = ['req:a/REQ-001'];
const REMEDY = '(record an override session with context_refs, move drift.context_refs_cutover, or lower drift.context_refs)';
const CUTOVER = '2026-11-01T00:00:00Z';
const done = (timestamp, extra = {}) => ({ event_type: 'phase_completed', phase: 'design', timestamp, ...extra });
const mixedSlices = () => ({
  live: {
    status: 'in_progress',
    sessions: {
      '001-phase_completed-discovery.json': done('2026-10-01T00:00:00Z'),
      '002-phase_completed-spec.json': done('2026-11-02T00:00:00Z'),
      '003-phase_completed-design.json': done('2026-11-03T00:00:00Z', { context_refs: [] }),
      '004-phase_completed-tasks.json': done('2026-11-04T00:00:00Z', { context_refs: 'req:x' }),
      '005-phase_completed-impl.json': done('2026-11-05T00:00:00Z', { context_refs: ['req:a/REQ-001'] }),
      '006-gate_decision-spec.json': { event_type: 'gate_decision', timestamp: '2026-11-06T00:00:00Z' },
    },
  },
  closed: {
    status: 'DONE',
    sessions: { '001-phase_completed-spec.json': done('2026-11-02T00:00:00Z') },
  },
});
const expectedFiles = ['002-phase_completed-spec.json', '003-phase_completed-design.json', '004-phase_completed-tasks.json'];

for (const [severity, prefix, exitCode] of [
  ['info', 'INFO', 0],
  ['warn', 'WARN', 0],
  ['fail', 'FAIL', 1],
]) {
  test(`context-pack-adoption TASK-009 severity ${severity}: one ${prefix} per in-scope session without context_refs`, async () => {
    const { code, lines } = await runSeeded({ context_refs: severity, context_refs_cutover: CUTOVER }, mixedSlices());
    assert.deepEqual(
      lines,
      expectedFiles.map((f) => `${prefix}  CTX-REFS slice "live" ${f}: no context_refs ${REMEDY}`),
    );
    assert.equal(code, exitCode);
  });
}

test('context-pack-adoption TASK-009 absent severity defaults to WARN', async () => {
  const { lines } = await runSeeded({ context_refs_cutover: CUTOVER }, mixedSlices());
  assert.equal(lines.length, 3);
  assert.ok(lines.every((l) => l.startsWith('WARN  CTX-REFS slice "live" ')));
});

test('context-pack-adoption TASK-009 invalid severity warns once and falls back to WARN', async () => {
  const { lines, code } = await runSeeded({ context_refs: 'loud', context_refs_cutover: CUTOVER }, mixedSlices());
  assert.equal(code, 0);
  assert.equal(lines.filter((l) => l === 'WARN  CTX-REFS config: invalid drift.context_refs "loud"').length, 1);
  assert.equal(lines.filter((l) => l.startsWith('WARN  CTX-REFS slice "live" ')).length, 3);
  assert.equal(lines.length, 4);
});

test('context-pack-adoption TASK-009 a missing cutover yields no finding', async () => {
  const { lines, code } = await runSeeded({ context_refs: 'fail' }, mixedSlices());
  assert.deepEqual(lines, []);
  assert.equal(code, 0);
});

test('context-pack-adoption TASK-009 a missing project.json yields no finding', async () => {
  const { lines } = await runSeeded(undefined, mixedSlices());
  assert.deepEqual(lines, []);
});

test('context-pack-adoption TASK-009 an unparsable cutover yields exactly one WARN naming it', async () => {
  const { lines, code } = await runSeeded({ context_refs: 'fail', context_refs_cutover: 'not-a-date' }, mixedSlices());
  assert.equal(code, 0);
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^WARN  CTX-REFS config: .*drift\.context_refs_cutover.*"not-a-date"/);
});

test('context-pack-adoption TASK-009 closed slices and pre-cutover sessions are exempt', async () => {
  const slices = mixedSlices();
  delete slices.live.sessions['002-phase_completed-spec.json'];
  delete slices.live.sessions['003-phase_completed-design.json'];
  delete slices.live.sessions['004-phase_completed-tasks.json'];
  const { lines } = await runSeeded({ context_refs: 'fail', context_refs_cutover: CUTOVER }, slices);
  assert.deepEqual(lines, []);
});

test('context-pack-adoption TASK-009 a session exactly at the cutover is in scope', async () => {
  const { lines } = await runSeeded(
    { context_refs_cutover: CUTOVER },
    { s: { status: 'in_progress', sessions: { '001-phase_completed-spec.json': done(CUTOVER) } } },
  );
  assert.deepEqual(lines, [`WARN  CTX-REFS slice "s" 001-phase_completed-spec.json: no context_refs ${REMEDY}`]);
});

test('context-pack-adoption TASK-009 findings never echo session content (CPA-1)', async () => {
  const secret = 'SECRET-SESSION-BODY-TEXT';
  const { lines } = await runSeeded(
    { context_refs_cutover: CUTOVER },
    { s: { status: 'in_progress', sessions: { '001-phase_completed-spec.json': done('2026-11-02T00:00:00Z', { summary: secret, context_refs: secret }) } } },
  );
  assert.equal(lines.length, 1);
  assert.ok(!lines[0].includes(secret));
});

test('context-pack-adoption TASK-009 is registered in DEFAULT_VALIDATORS right after intent-evidence', () => {
  const i = DEFAULT_VALIDATORS.indexOf(validateContextRefs);
  assert.ok(i > 0, 'context-refs validator must be registered');
  assert.equal(DEFAULT_VALIDATORS[i - 1], validateIntentEvidence);
});
const INDEX_MISSING = 'CTX-REFS knowledge index missing (.harness/knowledge/nodes.jsonl): run asdd knowledge sync';
const NODES = ['req:a:REQ-001', 'ac:a:AC-001', 'spec:a:design', 'feature:a:TASK-001', 'file:cli/x.mjs'];
const refsSlice = (sessions) => ({ s: { status: 'in_progress', sessions } });
const refs = (ts, context_refs) => done(ts, { context_refs });

for (const [severity, prefix] of [
  ['info', 'INFO'],
  ['warn', 'WARN'],
  ['fail', 'FAIL'],
]) {
  test(`context-pack-adoption TASK-013 severity ${severity}: one ${prefix} per entry without an allowed prefix`, async () => {
    const { lines } = await runSeeded(
      { context_refs: severity, context_refs_cutover: CUTOVER },
      refsSlice({
        '001-phase_completed-spec.json': refs('2026-11-02T00:00:00Z', ['req:a:REQ-001', 'chunk:a:1', 'sym:foo', 42, null, { x: 1 }, 'REQ-001']),
      }),
      { nodes: NODES },
    );
    const f = '001-phase_completed-spec.json';
    assert.deepEqual(lines, [
      `${prefix}  CTX-REFS slice "s" ${f}: invalid context_refs id "chunk:a:1" ${REMEDY}`,
      `${prefix}  CTX-REFS slice "s" ${f}: invalid context_refs id "sym:foo" ${REMEDY}`,
      `${prefix}  CTX-REFS slice "s" ${f}: invalid context_refs id "42" ${REMEDY}`,
      `${prefix}  CTX-REFS slice "s" ${f}: invalid context_refs id "null" ${REMEDY}`,
      `${prefix}  CTX-REFS slice "s" ${f}: invalid context_refs id "{"x":1}" ${REMEDY}`,
      `${prefix}  CTX-REFS slice "s" ${f}: invalid context_refs id "REQ-001" ${REMEDY}`,
    ]);
  });
}

test('context-pack-adoption TASK-013 every allowed prefix resolving against the index yields no finding', async () => {
  const { lines, code } = await runSeeded(
    { context_refs: 'fail', context_refs_cutover: CUTOVER },
    refsSlice({ '001-phase_completed-spec.json': refs('2026-11-02T00:00:00Z', NODES) }),
    { nodes: NODES },
  );
  assert.deepEqual(lines, []);
  assert.equal(code, 0);
});

test('context-pack-adoption TASK-013 one finding per prefixed id absent from the index', async () => {
  const { lines, code } = await runSeeded(
    { context_refs: 'fail', context_refs_cutover: CUTOVER },
    refsSlice({
      '001-phase_completed-spec.json': refs('2026-11-02T00:00:00Z', ['req:a:REQ-001', 'req:a:REQ-999', 'file:gone.mjs']),
      '002-phase_completed-design.json': refs('2026-11-03T00:00:00Z', ['ac:a:AC-404', 'bogus']),
    }),
    { nodes: NODES },
  );
  assert.deepEqual(lines, [
    `FAIL  CTX-REFS slice "s" 001-phase_completed-spec.json: unresolved context_refs id "req:a:REQ-999" ${REMEDY}`,
    `FAIL  CTX-REFS slice "s" 001-phase_completed-spec.json: unresolved context_refs id "file:gone.mjs" ${REMEDY}`,
    `FAIL  CTX-REFS slice "s" 002-phase_completed-design.json: invalid context_refs id "bogus" ${REMEDY}`,
    `FAIL  CTX-REFS slice "s" 002-phase_completed-design.json: unresolved context_refs id "ac:a:AC-404" ${REMEDY}`,
  ]);
  assert.equal(code, 1);
});

test('context-pack-adoption TASK-013 unparsable index lines are skipped', async () => {
  const { lines } = await runSeeded(
    { context_refs_cutover: CUTOVER },
    refsSlice({ '001-phase_completed-spec.json': refs('2026-11-02T00:00:00Z', ['req:a:REQ-001', 'req:a:REQ-002']) }),
    {
      nodes: null,
      setup: (root) => {
        mkdirSync(join(root, '.harness/knowledge'), { recursive: true });
        writeFileSync(join(root, '.harness/knowledge/nodes.jsonl'), '{broken\n{"id":"req:a:REQ-001"}\n\n{"noid":1}\n');
      },
    },
  );
  assert.deepEqual(lines, [`WARN  CTX-REFS slice "s" 001-phase_completed-spec.json: unresolved context_refs id "req:a:REQ-002" ${REMEDY}`]);
});

for (const [label, setup] of [
  ['absent', undefined],
  ['unreadable (a directory)', (root) => mkdirSync(join(root, '.harness/knowledge/nodes.jsonl'), { recursive: true })],
]) {
  test(`context-pack-adoption TASK-013 index ${label}: exactly one INFO replaces per-id resolution, prefix findings still apply`, async () => {
    const { lines, code } = await runSeeded(
      { context_refs: 'fail', context_refs_cutover: CUTOVER },
      {
        s: {
          status: 'in_progress',
          sessions: {
            '001-phase_completed-spec.json': refs('2026-11-02T00:00:00Z', ['req:a:REQ-999', 'nope']),
            '002-phase_completed-design.json': refs('2026-11-03T00:00:00Z', ['ac:a:AC-1', 'file:x']),
          },
        },
        t: { status: 'in_progress', sessions: { '001-phase_completed-spec.json': refs('2026-11-02T00:00:00Z', ['spec:t:design']) } },
      },
      { nodes: null, setup },
    );
    assert.deepEqual(
      [...lines].sort(),
      [`FAIL  CTX-REFS slice "s" 001-phase_completed-spec.json: invalid context_refs id "nope" ${REMEDY}`, `INFO  ${INDEX_MISSING}`].sort(),
    );
    assert.equal(code, 1);
  });
}

test('context-pack-adoption TASK-013 the index is not read when no prefixed id exists', async () => {
  // An unreadable index would emit the INFO if it were read; with no prefixed id, nothing is reported about it.
  const { lines } = await runSeeded(
    { context_refs_cutover: CUTOVER },
    refsSlice({
      '001-phase_completed-spec.json': refs('2026-11-02T00:00:00Z', ['chunk:a:1']),
      '002-phase_completed-design.json': refs('2026-11-03T00:00:00Z', []),
      '003-phase_completed-tasks.json': refs('2026-10-03T00:00:00Z', ['req:pre-cutover:REQ-1']),
    }),
    { nodes: null },
  );
  assert.deepEqual(lines, [
    `WARN  CTX-REFS slice "s" 001-phase_completed-spec.json: invalid context_refs id "chunk:a:1" ${REMEDY}`,
    `WARN  CTX-REFS slice "s" 002-phase_completed-design.json: no context_refs ${REMEDY}`,
  ]);
});

test('context-pack-adoption TASK-013 long or non-string ids are truncated and never echo other session content', async () => {
  const secret = 'SECRET-SESSION-BODY-TEXT';
  const long = 'x'.repeat(500);
  const { lines } = await runSeeded(
    { context_refs_cutover: CUTOVER },
    refsSlice({
      '001-phase_completed-spec.json': done('2026-11-02T00:00:00Z', { summary: secret, context_refs: [long, `req:${'y'.repeat(500)}`] }),
    }),
    { nodes: NODES },
  );
  assert.equal(lines.length, 2);
  for (const l of lines) {
    assert.ok(!l.includes(secret));
    assert.ok(l.length < 300 + REMEDY.length, `finding must truncate the id: ${l.length}`);
  }
  assert.match(lines[0], /invalid context_refs id "x{100,120}/);
  assert.match(lines[1], /unresolved context_refs id "req:y{100,120}/);
});
const override = (ts, context_refs, phase = 'design') => ({ event_type: 'override', phase, timestamp: ts, context_refs });
const S_FILE = '001-phase_completed-design.json';
const failCfg = { context_refs: 'fail', context_refs_cutover: CUTOVER };

/** check-invariants seam on a persistent temp root; the caller adds sessions between runs. */
async function runOn(root) {
  const lines = [];
  const saved = { log: console.log, warn: console.warn, error: console.error };
  for (const k of Object.keys(saved)) console[k] = (...a) => lines.push(a.join(' '));
  try {
    const code = await run([], { root, validators: [validateContextRefs] });
    return { code, lines: lines.filter((l) => /^(INFO|WARN|FAIL) /.test(l)) };
  } finally {
    Object.assign(console, saved);
  }
}

test('context-pack-adoption TASK-017 fail exits 1 without refs and 0 after a later same-phase override with valid refs', async () => {
  const root = seedRoot(failCfg, refsSlice({ [S_FILE]: done('2026-11-02T00:00:00Z') }), NODES);
  try {
    const before = await runOn(root);
    assert.equal(before.code, 1);
    assert.deepEqual(before.lines, [`FAIL  CTX-REFS slice "s" ${S_FILE}: no context_refs ${REMEDY}`]);
    writeFileSync(
      join(root, '.harness/state/slices/s/sessions/002-override-design.json'),
      JSON.stringify(override('2026-11-03T00:00:00Z', ['req:a:REQ-001', 'file:cli/x.mjs'])),
    );
    const after = await runOn(root);
    assert.deepEqual(after.lines, []);
    assert.equal(after.code, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('context-pack-adoption TASK-017 a valid override waives invalid and unresolved id findings too', async () => {
  const { lines, code } = await runSeeded(
    failCfg,
    refsSlice({
      [S_FILE]: refs('2026-11-02T00:00:00Z', ['bogus', 'req:a:REQ-999']),
      '002-override-design.json': override('2026-11-03T00:00:00Z', ['spec:a:design']),
    }),
    { nodes: NODES },
  );
  assert.deepEqual(lines, []);
  assert.equal(code, 0);
});

for (const [label, ov] of [
  ['an override with an invalid-prefix ref', override('2026-11-03T00:00:00Z', ['req:a:REQ-001', 'chunk:a:1'])],
  ['an override with an unresolved ref', override('2026-11-03T00:00:00Z', ['req:a:REQ-404'])],
  ['an override with empty refs', override('2026-11-03T00:00:00Z', [])],
  ['an override without refs', override('2026-11-03T00:00:00Z', undefined)],
  ['an override of another phase', override('2026-11-03T00:00:00Z', ['req:a:REQ-001'], 'spec')],
  ['an earlier override', override('2026-11-01T12:00:00Z', ['req:a:REQ-001'])],
]) {
  test(`context-pack-adoption TASK-017 ${label} does not waive`, async () => {
    const { lines, code } = await runSeeded(
      failCfg,
      refsSlice({ [S_FILE]: done('2026-11-02T00:00:00Z'), '002-override-design.json': ov }),
      { nodes: NODES },
    );
    assert.deepEqual(lines, [`FAIL  CTX-REFS slice "s" ${S_FILE}: no context_refs ${REMEDY}`]);
    assert.equal(code, 1);
  });
}

test('context-pack-adoption TASK-017 an override in another slice does not waive', async () => {
  const { lines, code } = await runSeeded(
    failCfg,
    {
      s: { status: 'in_progress', sessions: { [S_FILE]: done('2026-11-02T00:00:00Z') } },
      t: { status: 'in_progress', sessions: { '002-override-design.json': override('2026-11-03T00:00:00Z', ['req:a:REQ-001']) } },
    },
    { nodes: NODES },
  );
  assert.deepEqual(lines, [`FAIL  CTX-REFS slice "s" ${S_FILE}: no context_refs ${REMEDY}`]);
  assert.equal(code, 1);
});

test('context-pack-adoption TASK-017 equal timestamps: the override waives only when its file sorts after the session', async () => {
  const ts = '2026-11-02T00:00:00Z';
  const after = await runSeeded(
    failCfg,
    refsSlice({ [S_FILE]: done(ts), '002-override-design.json': override(ts, ['req:a:REQ-001']) }),
    { nodes: NODES },
  );
  assert.deepEqual(after.lines, []);
  const before = await runSeeded(
    failCfg,
    refsSlice({ '002-phase_completed-design.json': done(ts), '001-override-design.json': override(ts, ['req:a:REQ-001']) }),
    { nodes: NODES },
  );
  assert.deepEqual(before.lines, [`FAIL  CTX-REFS slice "s" 002-phase_completed-design.json: no context_refs ${REMEDY}`]);
});

test('context-pack-adoption TASK-017 index missing: INFO is emitted and an override with valid-prefix refs waives', async () => {
  const { lines, code } = await runSeeded(
    failCfg,
    refsSlice({ [S_FILE]: done('2026-11-02T00:00:00Z'), '002-override-design.json': override('2026-11-03T00:00:00Z', ['req:a:REQ-001']) }),
    { nodes: null },
  );
  assert.deepEqual(lines, [`INFO  ${INDEX_MISSING}`]);
  assert.equal(code, 0);
});

test('context-pack-adoption TASK-017 override sessions are not themselves checked as phase_completed sessions', async () => {
  const { lines } = await runSeeded(
    failCfg,
    refsSlice({ '001-override-design.json': override('2026-11-02T00:00:00Z', ['chunk:bad']) }),
    { nodes: NODES },
  );
  assert.deepEqual(lines, []);
});

test('context-pack-adoption TASK-017 every finding names the remedy at every severity', async () => {
  for (const severity of ['info', 'warn', 'fail']) {
    const { lines } = await runSeeded(
      { context_refs: severity, context_refs_cutover: CUTOVER },
      refsSlice({
        [S_FILE]: refs('2026-11-02T00:00:00Z', ['bogus', 'req:a:REQ-999']),
        '002-phase_completed-spec.json': done('2026-11-03T00:00:00Z'),
      }),
      { nodes: NODES },
    );
    assert.equal(lines.length, 3);
    assert.ok(lines.every((l) => l.endsWith(` ${REMEDY}`)), JSON.stringify(lines));
  }
});
test('context-pack-adoption TASK-020 validator added time p95 <= 1000 ms on this repository', async () => {
  const { spawnSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const repoRoot = fileURLToPath(new URL('../../../../', import.meta.url));
  const validatorUrl = new URL('./context-refs.mjs', import.meta.url).href;
  const RUNS = 10;
  const ms = (t0) => Number(process.hrtime.bigint() - t0) / 1e6;

  const checkMs = [];
  for (let i = 0; i <= RUNS; i++) {
    const t0 = process.hrtime.bigint();
    // exit code ignored: unrelated DRIFT findings may make check exit 1
    spawnSync(process.execPath, [join(repoRoot, 'cli/bin/asdd.mjs'), 'check'], { cwd: repoRoot, encoding: 'utf8' });
    if (i > 0) checkMs.push(ms(t0));
  }

  const validatorMs = [];
  for (let i = 0; i <= RUNS; i++) {
    const findings = { fail: [], warn: [], info: [] };
    const ctx = {
      root: repoRoot,
      fail: (m) => findings.fail.push(m),
      warn: (m) => findings.warn.push(m),
      info: (m) => findings.info.push(m),
    };
    const t0 = process.hrtime.bigint();
    const { default: validateRefs } = await import(`${validatorUrl}?run=${i}`);
    validateRefs(ctx);
    if (i > 0) validatorMs.push(ms(t0));
  }

  const p95 = (xs) => [...xs].sort((a, b) => a - b)[Math.ceil(0.95 * xs.length) - 1];
  const round = (xs) => xs.map((x) => Math.round(x));
  console.log(`asdd check ms: ${JSON.stringify(round(checkMs))} p95=${Math.round(p95(checkMs))}`);
  console.log(`context-refs validator ms: ${JSON.stringify(round(validatorMs))} p95=${p95(validatorMs).toFixed(1)}`);
  assert.ok(p95(validatorMs) <= 1000, `validator added time p95 ${p95(validatorMs)} ms > 1000 ms`);
});
