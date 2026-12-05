import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { attributeRun } from './run-attribution.mjs';

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'test', 'fixtures', 'run-attribution');
const ROOT = join(FIXTURES, 'root');
const transcript = (name) => readFileSync(join(FIXTURES, 'transcripts', `${name}.jsonl`), 'utf8');

// Expected outcomes from cli/test/fixtures/run-attribution/README.md (off-enum-phase is F3, TASK-011).
const CASES = [
  ['write', { slice_id: 'a', phase: 'design', outcome: 'bound' }],
  ['heredoc', { slice_id: 'a', phase: 'design', outcome: 'bound' }],
  ['cat-read', { slice_id: null, phase: null, outcome: 'not-bound' }],
  ['two-slice', { slice_id: null, phase: null, outcome: 'F5' }],
  ['foreign-prefix', { slice_id: null, phase: null, outcome: 'not-bound' }],
  ['subagent', { slice_id: 'b', phase: 'spec', outcome: 'bound' }],
  ['no-append', { slice_id: null, phase: null, outcome: 'not-bound' }],
];

for (const [name, expected] of CASES) {
  test(`context-pack-adoption TASK-006 attributes transcript ${name} as ${expected.outcome}`, () => {
    assert.deepEqual(attributeRun({ root: ROOT, transcriptText: transcript(name), env: {} }), expected);
  });
}

test('context-pack-adoption TASK-006 counts an absolute path under the repo root as own-append evidence', () => {
  const abs = transcript('write').replace('".harness/state/slices/a/', `"${ROOT}/.harness/state/slices/a/`);
  assert.deepEqual(attributeRun({ root: ROOT, transcriptText: abs, env: {} }), {
    slice_id: 'a', phase: 'design', outcome: 'bound',
  });
});

test('context-pack-adoption TASK-006 takes the phase of the latest confirmed session and never returns the path', () => {
  const both = `${transcript('heredoc')}\n${transcript('write')}`;
  const result = attributeRun({ root: ROOT, transcriptText: both, env: {} });
  assert.deepEqual(result, { slice_id: 'a', phase: 'design', outcome: 'bound' });
  assert.deepEqual(Object.keys(result).sort(), ['outcome', 'phase', 'slice_id']);
});

test('context-pack-adoption TASK-006 ignores unparseable transcript lines', () => {
  const noisy = `{not json .harness/state/slices/a/sessions/x.json\n${transcript('write')}`;
  assert.equal(attributeRun({ root: ROOT, transcriptText: noisy, env: {} }).outcome, 'bound');
});

const NULL = (outcome) => ({ slice_id: null, phase: null, outcome });
const withTmp = (fn) => {
  const dir = mkdtempSync(join(tmpdir(), 'run-attribution-'));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

test('context-pack-adoption TASK-011 not-bound never falls back to the single in_progress slice (TEL-6 rule 2 unused)', () => {
  withTmp((dir) => {
    const root = join(dir, 'root');
    mkdirSync(join(root, '.harness', 'state', 'slices', 'only'), { recursive: true });
    writeFileSync(join(root, '.harness', 'state', 'slices', 'only', 'manifest.json'),
      JSON.stringify({ slice_id: 'only', phase: 'design', status: 'in_progress' }));
    assert.deepEqual(attributeRun({ root, transcriptText: transcript('no-append'), env: {} }), NULL('not-bound'));
  });
});

test('context-pack-adoption TASK-011 not-bound uses HARNESS_SLICE_ID and its manifest phase (TEL-6 rule 1)', () => {
  assert.deepEqual(attributeRun({ root: ROOT, transcriptText: transcript('no-append'), env: { HARNESS_SLICE_ID: 'b' } }), {
    slice_id: 'b', phase: 'spec', outcome: 'not-bound',
  });
});

test('context-pack-adoption TASK-011 HARNESS_SLICE_ID naming no existing slice leaves the run null', () => {
  for (const id of ['missing', '../a', '']) {
    assert.deepEqual(attributeRun({ root: ROOT, transcriptText: transcript('no-append'), env: { HARNESS_SLICE_ID: id } }), NULL('not-bound'));
  }
});

test('context-pack-adoption TASK-011 evidence wins over HARNESS_SLICE_ID once bound', () => {
  assert.deepEqual(attributeRun({ root: ROOT, transcriptText: transcript('write'), env: { HARNESS_SLICE_ID: 'b' } }), {
    slice_id: 'a', phase: 'design', outcome: 'bound',
  });
});

test('context-pack-adoption TASK-011 reads the transcript from transcriptPath', () => {
  const path = join(FIXTURES, 'transcripts', 'subagent.jsonl');
  assert.deepEqual(attributeRun({ root: ROOT, transcriptPath: path, env: {} }), { slice_id: 'b', phase: 'spec', outcome: 'bound' });
});

test('context-pack-adoption TASK-011 F1 for a transcript path missing, not .jsonl, absent, or not a regular file', () => {
  withTmp((dir) => {
    const txt = join(dir, 't.txt');
    writeFileSync(txt, transcript('write'));
    const folder = join(dir, 'folder.jsonl');
    mkdirSync(folder);
    for (const transcriptPath of [undefined, '', txt, join(dir, 'absent.jsonl'), folder]) {
      assert.deepEqual(attributeRun({ root: ROOT, transcriptPath, env: {} }), NULL('F1'), String(transcriptPath));
    }
  });
});

test('context-pack-adoption TASK-011 F1 for a transcript over 64 MiB', () => {
  withTmp((dir) => {
    const big = join(dir, 'big.jsonl');
    writeFileSync(big, '');
    truncateSync(big, 64 * 1024 * 1024 + 1);
    assert.deepEqual(attributeRun({ root: ROOT, transcriptPath: big, env: { HARNESS_SLICE_ID: 'b' } }), NULL('F1'));
  });
});

test('context-pack-adoption TASK-011 F2 for an unreadable transcript', { skip: process.getuid?.() === 0 }, () => {
  withTmp((dir) => {
    const locked = join(dir, 'locked.jsonl');
    writeFileSync(locked, transcript('write'));
    chmodSync(locked, 0o000);
    try {
      assert.deepEqual(attributeRun({ root: ROOT, transcriptPath: locked, env: {} }), NULL('F2'));
    } finally {
      chmodSync(locked, 0o600);
    }
  });
});

test('context-pack-adoption TASK-011 F3 for a confirmed session whose phase is off the phase enum', () => {
  assert.deepEqual(attributeRun({ root: ROOT, transcriptText: transcript('off-enum-phase'), env: { HARNESS_SLICE_ID: 'b' } }), NULL('F3'));
});

test('context-pack-adoption TASK-011 F4 when attribution throws, never propagating the exception', () => {
  const env = { get HARNESS_SLICE_ID() { throw new Error('boom'); } };
  assert.deepEqual(attributeRun({ root: ROOT, transcriptText: transcript('no-append'), env }), NULL('F4'));
  const root = { toString() { throw new Error('boom'); } };
  assert.deepEqual(attributeRun({ root, transcriptText: transcript('write'), env: {} }), NULL('F4'));
});

test('context-pack-adoption TASK-011 F6 without a transcript: rule 1 or null', () => {
  assert.deepEqual(attributeRun({ root: ROOT, noTranscript: true, env: {} }), NULL('F6'));
  assert.deepEqual(attributeRun({ root: ROOT, transcriptText: null, noTranscript: true, env: { HARNESS_SLICE_ID: 'b' } }), {
    slice_id: 'b', phase: 'spec', outcome: 'env',
  });
});

test('context-pack-adoption TASK-011 latest session compares timestamps as dates, not strings', () => {
  withTmp((dir) => {
    const root = join(dir, 'root');
    const sessions = join(root, '.harness', 'state', 'slices', 'a', 'sessions');
    mkdirSync(sessions, { recursive: true });
    const write = (file, phase, timestamp) => {
      const content = JSON.stringify({ slice_id: 'a', phase, timestamp });
      writeFileSync(join(sessions, file), content);
      return JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Write',
        input: { file_path: `.harness/state/slices/a/sessions/${file}`, content } }] } });
    };
    // 09:00Z (spec) vs 09:30Z (design): string order picks spec ("T09" > "T08"), instant order picks design.
    const lines = [write('1.json', 'spec', '2026-11-29T09:00:00+00:00'), write('2.json', 'design', '2026-11-29T08:30:00-01:00')];
    const result = attributeRun({ root, transcriptText: lines.join('\n'), env: {} });
    assert.deepEqual(result, { slice_id: 'a', phase: 'design', outcome: 'bound' });
  });
});

// context-pack-adoption TASK-019 (REQ-005 AC8): the hook over the README fixtures, measured from spans.jsonl.
const HERE = dirname(fileURLToPath(import.meta.url));
const HOOK_FILES = ['verify-on-stop.mjs', 'stop-mode.mjs', 'telemetry-lib.mjs', 'cost-lib.mjs', 'run-attribution.mjs'];
const SPANS = '.harness/state/telemetry/spans.jsonl';
const SUBAGENT_PAYLOAD = join(HERE, '..', '..', 'test', 'fixtures', 'telemetry', 'claude', 'subagentstop-2.1.283.json');

/** A temp project: a copy of the fixture root state, the hook and its libs, a passing check stub, an empty stream. */
function hookProject(dir, attribution = 'working') {
  const root = join(dir, 'proj');
  const lib = join(root, '.harness', 'cli', 'src', 'harness');
  mkdirSync(lib, { recursive: true });
  cpSync(join(ROOT, '.harness', 'state'), join(root, '.harness', 'state'), { recursive: true });
  for (const file of HOOK_FILES) cpSync(join(HERE, file), join(lib, file));
  if (attribution === 'throw') writeFileSync(join(lib, 'run-attribution.mjs'), "export function attributeRun() { throw new Error('boom'); }\n");
  writeFileSync(join(lib, 'check-invariants.mjs'), "process.stdout.write('PASS  harness invariants\\n');\n");
  mkdirSync(join(root, '.harness', 'state', 'telemetry'), { recursive: true });
  writeFileSync(join(root, SPANS), '');
  return root;
}

function runHook(root, stdin) {
  const env = { ...process.env };
  for (const key of ['HARNESS_STOP_MODE', 'HARNESS_SLICE_ID', 'HARNESS_TRACE_ID', 'HARNESS_SPAN_ID', 'HARNESS_RUNTIME']) delete env[key];
  const out = spawnSync(process.execPath, ['.harness/cli/src/harness/verify-on-stop.mjs'], { cwd: root, input: stdin, encoding: 'utf8', env });
  assert.equal(out.status, 0, out.stderr);
  const lines = readFileSync(join(root, SPANS), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  writeFileSync(join(root, SPANS), '');
  return lines;
}

const stop = (path) => JSON.stringify({ hook_event_name: 'Stop', session_id: 's-main', transcript_path: path });

test('context-pack-adoption TASK-019 AC8: determinable post-append runs carry their slice and phase (3/3), one null span per F1-F6', () => {
  withTmp((dir) => {
    const root = hookProject(dir);
    const copy = (name, to = join(root, `${name}.jsonl`)) => {
      mkdirSync(dirname(to), { recursive: true });
      cpSync(join(FIXTURES, 'transcripts', `${name}.jsonl`), to);
      return to;
    };

    // Determinable runs (README AC8): every fixture run appends its session before Stop, so every span is post-append.
    const { payload } = JSON.parse(readFileSync(SUBAGENT_PAYLOAD, 'utf8'));
    const agentTranscript = copy('subagent', join(root, 'session', 'subagents', 'agent-a0000000000000042.jsonl'));
    const runs = [
      ['write', stop(copy('write')), { slice_id: 'a', phase: 'design' }],
      ['heredoc', stop(copy('heredoc')), { slice_id: 'a', phase: 'design' }],
      ['subagent', JSON.stringify({ ...payload, session_id: 's-main', cwd: root, transcript_path: join(root, 'main.jsonl'), agent_transcript_path: agentTranscript }), { slice_id: 'b', phase: 'spec' }],
    ];
    let usageSpans = 0;
    let carrying = 0;
    for (const [name, stdin, expected] of runs) {
      const usage = runHook(root, stdin).filter((s) => s.attributes?.usage);
      assert.equal(usage.length, 1, `${name}: one usage span after the append`);
      usageSpans += usage.length;
      carrying += usage.filter((s) => s.slice_id === expected.slice_id && s.phase === expected.phase && s.attributes.attribution === 'bound').length;
    }
    assert.equal(usageSpans, 3, 'README: 3 determinable post-append runs');
    assert.equal(carrying / usageSpans, 1, 'README: share carrying run slice+phase = 3/3 = 100%');

    // Failure outcomes: one hook span each, slice and phase null, attribution = the code.
    const big = join(root, 'big.jsonl');
    writeFileSync(big, '');
    truncateSync(big, 64 * 1024 * 1024 + 1);
    const locked = copy('write', join(root, 'locked.jsonl'));
    const failures = [
      ['F1', () => runHook(root, stop(big))],
      ['F2', () => {
        chmodSync(locked, 0o000);
        try {
          return runHook(root, stop(locked));
        } finally {
          chmodSync(locked, 0o600);
        }
      }, process.getuid?.() === 0],
      ['F3', () => runHook(root, stop(copy('off-enum-phase')))],
      ['F4', () => runHook(hookProject(join(dir, 'f4'), 'throw'), stop(copy('write')))],
      ['F5', () => runHook(root, stop(copy('two-slice')))],
      ['F6', () => runHook(root, JSON.stringify({ hook_event_name: 'stop', status: 'completed', loop_count: 0 }))],
    ];
    for (const [code, drive, skip] of failures) {
      if (skip) continue; // F2 cannot be produced as root (chmod 000 stays readable).
      const all = drive();
      const hooks = all.filter((s) => s.kind === 'hook');
      assert.equal(hooks.length, 1, `${code}: one hook span`);
      const nulls = hooks.filter((s) => s.slice_id === null && s.phase === null && s.attributes.attribution === code);
      assert.equal(nulls.length, 1, `${code}: ${JSON.stringify(hooks.map((s) => [s.slice_id, s.phase, s.attributes.attribution]))}`);
    }
  });
});
