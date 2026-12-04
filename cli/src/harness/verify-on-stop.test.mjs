import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateSpan } from './telemetry-lib.mjs';

// TASK-006: Verify-on-Stop emits one `hook` span per exit path through finish() (REQ-009, REQ-002, REQ-005).

const HERE = dirname(fileURLToPath(import.meta.url));
const SCHEMA = JSON.parse(readFileSync(join(HERE, '../../../.harness/state/telemetry/telemetry.schema.json'), 'utf8'));
const STREAM = '.harness/state/telemetry/spans.jsonl';
const HOOK = '.harness/cli/src/harness/verify-on-stop.mjs';

/** check-invariants.mjs stand-ins: pass, fail with 2 FAIL lines (one per stream), missing, self-SIGKILL (null status). */
const STUBS = {
  pass: "process.stdout.write('PASS  harness invariants\\n');\n",
  fail: [
    "process.stdout.write('PASS  harness invariants\\nFAIL  QG-STUB-01 first violation\\nWARN  QG-STUB-02 not counted\\n');",
    "process.stderr.write('FAIL  QG-STUB-03 second violation\\n  xFAIL not counted\\n');",
    'process.exitCode = 1;',
    '',
  ].join('\n'),
  missing: null,
  killed: "process.kill(process.pid, 'SIGKILL');\n",
};

const CLAUDE = JSON.stringify({ hook_event_name: 'Stop', session_id: 'sess-1' });
const CURSOR = JSON.stringify({ hook_event_name: 'stop', status: 'completed', loop_count: 0 });

/** Expected payload shape per outcome and protocol (messages are unchanged by TASK-006). */
const PAYLOAD = {
  empty: (out) => assert.deepEqual(out, {}),
  claudeBlock: (out) => {
    assert.deepEqual(Object.keys(out), ['decision', 'reason']);
    assert.equal(out.decision, 'block');
  },
  cursorFollowup: (out) => assert.deepEqual(Object.keys(out), ['followup_message']),
};

/** Every exit path: [name, stub, stdin, env, outcome, runtime, check attributes or null, payload shape]. */
const SCENARIOS = [
  ['pass claude', 'pass', CLAUDE, {}, 'pass', 'claude', { exit_code: 0, violations_count: 0 }, 'empty'],
  ['pass cursor', 'pass', CURSOR, {}, 'pass', 'cursor', { exit_code: 0, violations_count: 0 }, 'empty'],
  ['pass cli', 'pass', '', {}, 'pass', 'cli', { exit_code: 0, violations_count: 0 }, 'empty'],
  ['block claude', 'fail', CLAUDE, {}, 'block', 'claude', { exit_code: 1, violations_count: 2 }, 'claudeBlock'],
  ['block cursor', 'fail', CURSOR, {}, 'block', 'cursor', { exit_code: 1, violations_count: 2 }, 'cursorFollowup'],
  ['advisory claude', 'fail', CLAUDE, { HARNESS_STOP_MODE: 'advisory' }, 'advisory', 'claude', { exit_code: 1, violations_count: 2 }, 'empty'],
  ['advisory cursor', 'fail', CURSOR, { HARNESS_STOP_MODE: 'advisory' }, 'advisory', 'cursor', { exit_code: 1, violations_count: 2 }, 'empty'],
  ['guard-skip claude stop_hook_active', 'fail', JSON.stringify({ hook_event_name: 'Stop', stop_hook_active: true }), {}, 'guard-skip', 'claude', null, 'empty'],
  ['guard-skip cursor aborted', 'fail', JSON.stringify({ hook_event_name: 'stop', status: 'aborted' }), {}, 'guard-skip', 'cursor', null, 'empty'],
  ['guard-skip cursor error', 'fail', JSON.stringify({ status: 'error' }), {}, 'guard-skip', 'cursor', null, 'empty'],
  ['could-not-run missing check', 'missing', CLAUDE, {}, 'could-not-run', 'claude', null, 'claudeBlock'],
  ['could-not-run null status', 'killed', CURSOR, {}, 'could-not-run', 'cursor', null, 'cursorFollowup'],
];

const STATES = ['location-absent', 'stream-absent', 'writable', 'unwritable'];

/** A temp project with the hook, stop-mode, the telemetry lib (working | throw | deleted) and a check stub. */
function project(state, stub, lib = 'working') {
  const root = mkdtempSync(join(tmpdir(), 'vos-tel-'));
  const dir = join(root, '.harness/cli/src/harness');
  mkdirSync(dir, { recursive: true });
  for (const file of ['verify-on-stop.mjs', 'stop-mode.mjs', 'telemetry-lib.mjs']) cpSync(join(HERE, file), join(dir, file));
  if (lib === 'throw') writeFileSync(join(dir, 'telemetry-lib.mjs'), "throw new Error('boom');\n");
  if (lib === 'deleted') rmSync(join(dir, 'telemetry-lib.mjs'));
  if (lib === 'marker') writeFileSync(join(dir, 'telemetry-lib.mjs'), "process.stdout.write('LIB-LOADED\\n');\n");
  if (STUBS[stub] !== null) writeFileSync(join(dir, 'check-invariants.mjs'), STUBS[stub]);
  if (state !== 'location-absent') mkdirSync(join(root, '.harness/state/telemetry'), { recursive: true });
  if (state === 'writable') writeFileSync(join(root, STREAM), '');
  if (state === 'unwritable') {
    // Read-only file when not root; a directory in the stream's place otherwise (EISDIR holds for root too).
    if (process.getuid?.() !== 0) {
      writeFileSync(join(root, STREAM), '');
      chmodSync(join(root, STREAM), 0o444);
    } else {
      mkdirSync(join(root, STREAM));
    }
  }
  return root;
}

function cleanup(root) {
  const stream = join(root, STREAM);
  if (existsSync(stream) && !statSync(stream).isDirectory()) chmodSync(stream, 0o644);
  rmSync(root, { recursive: true, force: true });
}

function run(root, stdin, env) {
  const base = { ...process.env };
  for (const key of ['HARNESS_STOP_MODE', 'HARNESS_SLICE_ID', 'HARNESS_TRACE_ID', 'HARNESS_SPAN_ID', 'HARNESS_RUNTIME']) delete base[key];
  const out = spawnSync(process.execPath, [HOOK], { cwd: root, input: stdin, encoding: 'utf8', env: { ...base, ...env } });
  return { stdout: out.stdout, stderr: out.stderr, status: out.status };
}

function spans(root) {
  const file = join(root, STREAM);
  if (!existsSync(file) || statSync(file).isDirectory()) return [];
  return readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line));
}

test('TASK-006 REQ-009/REQ-005: every exit path writes its payload, then exactly one hook span with outcome and runtime', () => {
  for (const [name, stub, stdin, env, outcome, runtime, check, shape] of SCENARIOS) {
    const root = project('writable', stub);
    try {
      const out = run(root, stdin, env);
      assert.equal(out.status, 0, name);
      PAYLOAD[shape](JSON.parse(out.stdout));
      const all = spans(root);
      assert.equal(all.length, 1, `${name}: one span`);
      const [span] = all;
      assert.equal(span.kind, 'hook', name);
      assert.equal(span.process_name, 'verify-on-stop', name);
      assert.equal(span.writer, 'verify-on-stop', name);
      assert.equal(span.runtime, runtime, name);
      assert.equal(span.status, outcome === 'could-not-run' ? 'ERROR' : 'OK', name);
      assert.equal(span.attributes.outcome, outcome, name);
      assert.equal(span.attributes.trace_source, 'self', name);
      if (check) {
        assert.equal(span.attributes.exit_code, check.exit_code, name);
        assert.equal(span.attributes.violations_count, check.violations_count, name);
      } else {
        // check --live gave no numeric status: both keys omitted, never 0.
        assert.equal(Object.hasOwn(span.attributes, 'exit_code'), false, name);
        assert.equal(Object.hasOwn(span.attributes, 'violations_count'), false, name);
      }
      assert.deepEqual(validateSpan(span, SCHEMA), [], name);
      assert.doesNotMatch(readFileSync(join(root, STREAM), 'utf8'), /QG-STUB/, `${name}: no check output in the span`);
    } finally {
      cleanup(root);
    }
  }
});

test('TASK-006 REQ-009/REQ-002 fail-open: stdout, stderr and exit byte-identical over outcome x 4 telemetry states x lib throw/deleted', () => {
  const variants = [...STATES.map((state) => [state, 'working']), ['writable', 'throw'], ['writable', 'deleted']];
  let differences = 0;
  for (const [name, stub, stdin, env, outcome] of SCENARIOS) {
    const baseRoot = project('location-absent', stub);
    let baseline;
    try {
      baseline = run(baseRoot, stdin, env);
    } finally {
      cleanup(baseRoot);
    }
    assert.equal(baseline.status, 0, name);
    if (outcome === 'advisory') assert.match(baseline.stderr, /Verify-on-Stop advisory/, name);
    else assert.equal(baseline.stderr, '', name);
    for (const [state, lib] of variants) {
      const root = project(state, stub, lib);
      try {
        const out = run(root, stdin, env);
        for (const field of ['stdout', 'stderr', 'status']) {
          if (out[field] !== baseline[field]) {
            differences += 1;
            assert.fail(`${name} [${state}/${lib}] ${field}: ${JSON.stringify(out[field])} != ${JSON.stringify(baseline[field])}`);
          }
        }
        // The lib creates spans.jsonl when the location exists (stream-absent), so a working lib writes one span there too.
        const expected = lib === 'working' && (state === 'writable' || state === 'stream-absent') ? 1 : 0;
        assert.equal(spans(root).length, expected, `${name} [${state}/${lib}] span count`);
        if (state === 'location-absent') assert.equal(existsSync(join(root, '.harness/state/telemetry')), false);
      } finally {
        cleanup(root);
      }
    }
  }
  assert.equal(differences, 0);
});

test('TASK-006 REQ-002 fail-open proof: an unwritable stream and a passing check give stdout {}, exit 0, no stderr', () => {
  for (const stdin of [CLAUDE, CURSOR]) {
    const root = project('unwritable', 'pass');
    try {
      const out = run(root, stdin, {});
      assert.equal(out.stdout, '{}\n');
      assert.equal(out.stderr, '');
      assert.equal(out.status, 0);
      assert.equal(spans(root).length, 0);
    } finally {
      cleanup(root);
    }
  }
});

test('TASK-006 REQ-009 ordering: the payload is written before the telemetry lib is loaded, on every exit path', () => {
  for (const [name, stub, stdin, env] of SCENARIOS) {
    const root = project('writable', stub, 'marker');
    try {
      const out = run(root, stdin, env);
      const lines = out.stdout.split('\n');
      assert.ok(JSON.parse(lines[0]), `${name}: payload first`);
      assert.equal(lines[1], 'LIB-LOADED', `${name}: lib loaded after the payload`);
      assert.equal(out.status, 0, name);
    } finally {
      cleanup(root);
    }
  }
});

test('cost-metrics REQ-001: a Claude Stop records the transcript usage on its single hook span; other runtimes do not', () => {
  const root = project('writable', 'pass');
  try {
    cpSync(join(HERE, 'cost-lib.mjs'), join(root, '.harness/cli/src/harness/cost-lib.mjs'));
    const transcript = join(root, 'transcript.jsonl');
    const msg = (id, model, input, output) =>
      `${JSON.stringify({ type: 'assistant', sessionId: 'sess-1', message: { id, model, usage: { input_tokens: input, output_tokens: output, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } })}\n`;
    writeFileSync(transcript, msg('m1', 'claude-opus-5-5', 100, 10) + msg('m1', 'claude-opus-5-5', 100, 10) + msg('m2', 'claude-opus-5-5', 5, 1));
    const out = run(root, JSON.stringify({ hook_event_name: 'Stop', session_id: 'sess-1', transcript_path: transcript }), {});
    assert.equal(out.stdout, '{}\n');
    assert.equal(out.status, 0);
    const all = spans(root);
    assert.equal(all.length, 1, 'still one span');
    assert.deepEqual(all[0].attributes.usage, {
      session_id: 'sess-1',
      models: { 'claude-opus-5-5': { input_tokens: 105, output_tokens: 11, cache_read_tokens: 0, cache_write_tokens: 0, messages: 2 } },
    });
    assert.deepEqual(validateSpan(all[0], SCHEMA), []);
    writeFileSync(join(root, STREAM), '');
    run(root, JSON.stringify({ hook_event_name: 'stop', status: 'completed', transcript_path: transcript }), {});
    assert.equal(Object.hasOwn(spans(root)[0].attributes, 'usage'), false, 'Cursor: no usage, never estimated');
    writeFileSync(join(root, STREAM), '');
    run(root, JSON.stringify({ hook_event_name: 'Stop', session_id: 'sess-1', transcript_path: join(root, 'missing.jsonl') }), {});
    assert.equal(Object.hasOwn(spans(root)[0].attributes, 'usage'), false, 'unreadable transcript: span without usage');
  } finally {
    cleanup(root);
  }
});

// context-pack-adoption TASK-014 (REQ-005): Stop attribution through run-attribution.mjs over the transcript text.
const RA_FIXTURES = join(HERE, '../../test/fixtures/run-attribution');

/** A passing-check project over a copy of the run-attribution fixture root, with cost-lib and run-attribution (or a throwing stub). */
function attributionProject(attribution = 'working') {
  const root = project('writable', 'pass');
  cpSync(join(RA_FIXTURES, 'root/.harness/state'), join(root, '.harness/state'), { recursive: true });
  const dir = join(root, '.harness/cli/src/harness');
  cpSync(join(HERE, 'cost-lib.mjs'), join(dir, 'cost-lib.mjs'));
  if (attribution === 'working') cpSync(join(HERE, 'run-attribution.mjs'), join(dir, 'run-attribution.mjs'));
  if (attribution === 'throw') writeFileSync(join(dir, 'run-attribution.mjs'), "export function attributeRun() { throw new Error('boom'); }\n");
  const transcript = join(root, 'transcript.jsonl');
  cpSync(join(RA_FIXTURES, 'transcripts/write.jsonl'), transcript);
  return { root, transcript };
}

test('context-pack-adoption TASK-014 REQ-005: a Stop over the Write-append transcript emits one hook span bound to slice a, phase design', () => {
  const { root, transcript } = attributionProject();
  try {
    const out = run(root, JSON.stringify({ hook_event_name: 'Stop', session_id: 's-main', transcript_path: transcript }), {});
    assert.equal(out.stdout, '{}\n');
    assert.equal(out.status, 0);
    const all = spans(root);
    assert.equal(all.length, 1);
    const [span] = all;
    assert.equal(span.kind, 'hook');
    assert.equal(span.slice_id, 'a');
    assert.equal(span.phase, 'design');
    assert.equal(span.attributes.attribution, 'bound');
    assert.ok(span.attributes.usage, 'usage still captured from the same transcript');
    assert.deepEqual(validateSpan(span, SCHEMA), []);
    const line = readFileSync(join(root, STREAM), 'utf8');
    assert.doesNotMatch(line, /transcript\.jsonl|sessions\/002|evidence/, 'AC7: no transcript path or tool input in the span');
  } finally {
    cleanup(root);
  }
});

test('context-pack-adoption TASK-014 REQ-005: Cursor (no transcript) takes the F6 path; HARNESS_SLICE_ID gives env', () => {
  const { root } = attributionProject();
  try {
    run(root, CURSOR, {});
    let [span] = spans(root);
    assert.equal(span.slice_id, null);
    assert.equal(span.phase, null);
    assert.equal(span.attributes.attribution, 'F6');
    writeFileSync(join(root, STREAM), '');
    run(root, CURSOR, { HARNESS_SLICE_ID: 'a' });
    [span] = spans(root);
    assert.equal(span.slice_id, 'a');
    assert.equal(span.attributes.attribution, 'env');
  } finally {
    cleanup(root);
  }
});

test('context-pack-adoption TASK-014 REQ-005 fail-open: a throwing or missing attributeRun keeps the payload and exit, span null with F4', () => {
  for (const attribution of ['throw', 'missing']) {
    const { root, transcript } = attributionProject(attribution);
    try {
      const out = run(root, JSON.stringify({ hook_event_name: 'Stop', session_id: 's-main', transcript_path: transcript }), {});
      assert.equal(out.stdout, '{}\n', attribution);
      assert.equal(out.stderr, '', attribution);
      assert.equal(out.status, 0, attribution);
      const all = spans(root);
      assert.equal(all.length, 1, attribution);
      assert.equal(all[0].slice_id, null, attribution);
      assert.equal(all[0].phase, null, attribution);
      assert.equal(all[0].attributes.attribution, 'F4', attribution);
      assert.deepEqual(validateSpan(all[0], SCHEMA), [], attribution);
    } finally {
      cleanup(root);
    }
  }
});

test('context-pack-adoption TASK-014 REQ-005: an unreadable transcript path gives F1 and a null slice', () => {
  const { root } = attributionProject();
  try {
    run(root, JSON.stringify({ hook_event_name: 'Stop', session_id: 's-main', transcript_path: join(root, 'missing.jsonl') }), {});
    const [span] = spans(root);
    assert.equal(span.slice_id, null);
    assert.equal(span.attributes.attribution, 'F1');
  } finally {
    cleanup(root);
  }
});

// context-pack-adoption TASK-018 (REQ-005, ADR-001): SubagentStop is usage-only (allow, no check --live, one span).
const SUBAGENT_FIXTURE = join(HERE, '../../test/fixtures/telemetry/claude/subagentstop-2.1.283.json');

/** A check stub that leaves a marker file in cwd when spawned: its absence proves no `check --live` ran. */
const CHECK_MARKER = 'CHECK-SPAWNED';
function markerCheck(root) {
  writeFileSync(join(root, '.harness/cli/src/harness/check-invariants.mjs'),
    `import { writeFileSync } from 'node:fs';\nwriteFileSync(${JSON.stringify(CHECK_MARKER)}, 'x');\nprocess.exitCode = 1;\n`);
}

/** The recorded payload with agent_transcript_path on a temp copy of transcripts/subagent.jsonl and cwd = the project. */
function subagentStdin(root, overrides = {}) {
  const { payload } = JSON.parse(readFileSync(SUBAGENT_FIXTURE, 'utf8'));
  const agentTranscript = join(root, 'session/subagents/agent-a0000000000000042.jsonl');
  mkdirSync(dirname(agentTranscript), { recursive: true });
  cpSync(join(RA_FIXTURES, 'transcripts/subagent.jsonl'), agentTranscript);
  return JSON.stringify({ ...payload, session_id: 's-main', cwd: root, transcript_path: join(root, 'main.jsonl'), agent_transcript_path: agentTranscript, ...overrides });
}

test('context-pack-adoption TASK-018 contract: the 2.1.283 SubagentStop fixture payload carries agent_id, agent_transcript_path and hook_event_name', () => {
  const { payload } = JSON.parse(readFileSync(SUBAGENT_FIXTURE, 'utf8'));
  for (const key of ['agent_id', 'agent_transcript_path', 'hook_event_name']) {
    assert.ok(typeof payload?.[key] === 'string' && payload[key], `fixture payload is missing ${key}`);
  }
  assert.equal(payload.hook_event_name, 'SubagentStop');
});

test('context-pack-adoption TASK-018 REQ-005: SubagentStop writes {}, spawns no check, and emits one subagent-usage span bound to slice b, phase spec', () => {
  const { root } = attributionProject();
  try {
    markerCheck(root);
    const out = run(root, subagentStdin(root), {});
    assert.equal(out.stdout, '{}\n');
    assert.equal(out.stderr, '');
    assert.equal(out.status, 0);
    assert.equal(existsSync(join(root, CHECK_MARKER)), false, 'no check --live spawn on SubagentStop');
    const all = spans(root);
    assert.equal(all.length, 1);
    const [span] = all;
    assert.equal(span.kind, 'hook');
    assert.equal(span.runtime, 'claude');
    assert.equal(span.status, 'OK');
    assert.equal(span.attributes.outcome, 'subagent-usage');
    assert.equal(span.slice_id, 'b');
    assert.equal(span.phase, 'spec');
    assert.equal(span.attributes.attribution, 'bound');
    assert.equal(Object.hasOwn(span.attributes, 'exit_code'), false, 'no check attributes');
    assert.deepEqual(span.attributes.usage, {
      session_id: 's-main',
      agent_id: 'a0000000000000042',
      models: { 'claude-opus-5-5': { input_tokens: 10, output_tokens: 20, cache_read_tokens: 100, cache_write_tokens: 5, messages: 1 } },
    });
    assert.deepEqual(validateSpan(span, SCHEMA), []);
    const line = readFileSync(join(root, STREAM), 'utf8');
    assert.doesNotMatch(line, /\.jsonl|subagents|sessions\/001|evidence|"go"/, 'no paths or tool input in the span');
  } finally {
    cleanup(root);
  }
});

test('context-pack-adoption TASK-018 REQ-005: the Stop-only stop_hook_active guard is unchanged (SubagentStop never blocks, so it still records usage); an unreadable agent transcript gives a span without usage', () => {
  const { root } = attributionProject();
  try {
    markerCheck(root);
    let out = run(root, subagentStdin(root, { stop_hook_active: true }), {});
    assert.equal(out.stdout, '{}\n');
    assert.equal(out.status, 0);
    assert.equal(spans(root)[0].attributes.outcome, 'subagent-usage');
    assert.equal(spans(root)[0].attributes.usage.agent_id, 'a0000000000000042');
    writeFileSync(join(root, STREAM), '');
    out = run(root, subagentStdin(root, { agent_transcript_path: join(root, 'missing.jsonl') }), {});
    assert.equal(out.stdout, '{}\n');
    assert.equal(out.status, 0);
    const [span] = spans(root);
    assert.equal(span.attributes.outcome, 'subagent-usage');
    assert.equal(Object.hasOwn(span.attributes, 'usage'), false);
    assert.equal(span.slice_id, null);
    assert.equal(existsSync(join(root, CHECK_MARKER)), false);
  } finally {
    cleanup(root);
  }
});

test('context-pack-adoption TASK-018 REQ-005 AC4: a Stop over the main transcript counts only that transcript, never the sub-agent one', () => {
  const { root, transcript } = attributionProject();
  try {
    // A sub-agent transcript sits in the session's subagents/ directory next to the main one; Stop must not read it.
    const sub = join(dirname(transcript), 'transcript/subagents/agent-a0000000000000042.jsonl');
    mkdirSync(dirname(sub), { recursive: true });
    cpSync(join(RA_FIXTURES, 'transcripts/subagent.jsonl'), sub);
    const out = run(root, JSON.stringify({ hook_event_name: 'Stop', session_id: 's-main', transcript_path: transcript }), {});
    assert.equal(out.status, 0);
    const [span] = spans(root);
    assert.equal(span.slice_id, 'a', 'attribution from the main transcript, not slice b');
    assert.deepEqual(span.attributes.usage, {
      session_id: 's-main',
      models: { 'claude-opus-5-5': { input_tokens: 10, output_tokens: 20, cache_read_tokens: 100, cache_write_tokens: 5, messages: 1 } },
    });
  } finally {
    cleanup(root);
  }
});
