// runtime-cursor-hooks — Cursor's edit gate (C-4) and session boot (C-3), shaped on a live capture.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decideEdit, runEditGate } from '../src/harness/edit-gate.mjs';
import { bootOutput, bootRuntime } from '../src/harness/boot.mjs';
import { bootCommand } from '../src/install/phases.mjs';
import { upgradeHookCommand } from '../src/install/runtimes.mjs';

const KIT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const ASDD = join(KIT_ROOT, 'cli/bin/asdd.mjs');
const FIXTURES = join(KIT_ROOT, 'cli/test/fixtures/runtimes/cursor');
const CAPTURED_ROOT = '/workspace/project';

const fixture = (name) => JSON.parse(readFileSync(join(FIXTURES, name), 'utf8'));

/** A captured payload replayed in `root`: every captured workspace path points into `root`, `rel` names the file. */
function replay(name, root, rel) {
  const text = JSON.stringify(fixture(name)).replaceAll(CAPTURED_ROOT, root);
  const payload = JSON.parse(text);
  if (rel && payload.tool_input?.file_path) payload.tool_input.file_path = join(root, rel);
  return payload;
}

function asdd(cwd, args, input) {
  return spawnSync(process.execPath, [ASDD, ...args], { cwd, encoding: 'utf8', input: input === undefined ? '' : JSON.stringify(input) });
}

function ok(cwd, ...args) {
  const r = asdd(cwd, args);
  assert.equal(r.status, 0, `asdd ${args.join(' ')}\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
}

/** A fresh installed project for `runtimes`. */
function project(fn, { runtimes = 'cursor' } = {}) {
  return () => {
    const dir = mkdtempSync(join(tmpdir(), 'runtime-cursor-hooks-'));
    try {
      spawnSync('git', ['init', '-q'], { cwd: dir });
      writeFileSync(join(dir, 'package.json'), '{"name":"app","version":"1.0.0"}\n');
      ok(dir, 'install', '.', `--runtime=${runtimes}`, '--no-interactive', '--skip-deps');
      fn(dir);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
}

/** A root with one editing slice (`demo`) owning src/a.js; `runtimes` and `drift` go to project.json. */
function editRoot({ runtimes = ['cursor'], drift } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'runtime-cursor-edit-'));
  mkdirSync(join(dir, '.harness/config'), { recursive: true });
  writeFileSync(join(dir, '.harness/config/project.json'), JSON.stringify({ runtimes, ...(drift ? { drift } : {}) }));
  mkdirSync(join(dir, '.harness/state/slices/demo'), { recursive: true });
  writeFileSync(join(dir, '.harness/state/slices/demo/manifest.json'), JSON.stringify({ slice_id: 'demo', phase: 'implementation', status: 'in_progress' }));
  mkdirSync(join(dir, '.harness/features'), { recursive: true });
  writeFileSync(join(dir, '.harness/features/demo.features.json'), JSON.stringify({
    slice_id: 'demo',
    features: [{ id: 'TASK-001', status: 'in_progress', scope_paths: ['src/a.js'] }],
  }));
  mkdirSync(join(dir, '.harness/state/telemetry'), { recursive: true });
  return dir;
}

async function editHook(root, input, { env = {}, owner = null } = {}) {
  let out = '';
  await runEditGate({ root, readInput: () => input, write: (s) => { out += s; }, env, owner });
  return out.trim() ? JSON.parse(out) : null;
}

const spans = (root) => {
  const file = join(root, '.harness/state/telemetry/spans.jsonl');
  return existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [];
};
const cursorHooks = (dir) => JSON.parse(readFileSync(join(dir, '.cursor/hooks.json'), 'utf8'));

// --- REQ-001: live fixtures and the owner flag -------------------------------------------------------------------

test('REQ-001: the Cursor fixtures are a sanitized live capture of every event the kit wires', () => {
  const readme = readFileSync(join(FIXTURES, 'README.md'), 'utf8');
  assert.match(readme, /method:\*\* `live-capture`/);
  const files = readdirSync(FIXTURES).filter((f) => f.endsWith('.json'));
  for (const f of files) {
    const text = readFileSync(join(FIXTURES, f), 'utf8');
    assert.doesNotMatch(text, /\/Users\/|\/private\/|@(?!example\.com)[\w-]+\.[a-z]+/, `${f} is sanitized`);
    assert.match(JSON.parse(text).cursor_version, /^\d{4}\.\d{2}\.\d{2}/, `${f} carries the runtime version`);
  }
  assert.equal(fixture('preToolUse-write.json').tool_name, 'Write');
  assert.equal(fixture('sessionStart.json').hook_event_name, 'sessionStart');
});

test('REQ-001: the kit repository hook keeps one owner flag across re-installs and leaves gate-edit alone', () => {
  const gate = 'node cli/bin/asdd.mjs gate --owner=cursor';
  const verify = 'node cli/bin/asdd.mjs verify --owner=cursor';
  // Already current: nothing to rewrite (each re-install used to append one more --owner=cursor).
  assert.equal(upgradeHookCommand(gate, verify, gate), null);
  assert.equal(upgradeHookCommand(verify, verify, gate), null);
  // An earlier duplication collapses to one flag; the ownerless form takes it once.
  assert.equal(upgradeHookCommand(`${gate} --owner=cursor --owner=cursor`, verify, gate), gate);
  assert.equal(upgradeHookCommand('node cli/bin/asdd.mjs verify', verify, gate), verify);
  // gate-edit is another verb: never rewritten into gate.
  assert.equal(upgradeHookCommand('node cli/bin/asdd.mjs gate-edit --owner=cursor', verify, gate), null);
});

// --- REQ-002: edit gate on Cursor payloads -----------------------------------------------------------------------

test('REQ-002: a captured Cursor Write outside the slice is denied in Cursor shape in enforce mode', async () => {
  const root = editRoot({ drift: { edit_gate: 'enforce' } });
  try {
    assert.equal(await editHook(root, replay('preToolUse-write.json', root, 'src/a.js')), null, 'mapped: empty stdout');
    const deny = await editHook(root, replay('preToolUse-write.json', root, 'src/z.js'));
    assert.equal(deny.permission, 'deny');
    assert.match(deny.agent_message, /src\/z\.js.*demo/);
    assert.equal(deny.user_message, deny.agent_message);
    assert.equal(deny.hookSpecificOutput, undefined, 'never the Claude Code shape');
    const [span] = spans(root);
    assert.equal(span.runtime, 'cursor');
    assert.equal(span.attributes.verdict, 'deny');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('REQ-002: in warn mode a Cursor edit gets no answer (no channel) but leaves a span', async () => {
  const root = editRoot();
  try {
    assert.equal(await editHook(root, replay('preToolUse-write.json', root, 'src/z.js')), null);
    assert.deepEqual(spans(root).map((s) => [s.runtime, s.attributes.verdict]), [['cursor', 'warn']]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('REQ-002: captured Read, Task, and subagent Read payloads get no decision', () => {
  const root = editRoot({ drift: { edit_gate: 'enforce' } });
  try {
    for (const name of ['preToolUse-read.json', 'preToolUse-task.json', 'preToolUse-read-subagent.json']) {
      assert.equal(decideEdit({ root, input: replay(name, root, 'src/z.js'), env: {} }).decision, 'none', name);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('REQ-002: the same file and slice state give the same verdict in Cursor and Claude Code', () => {
  for (const mode of ['warn', 'enforce', 'off']) {
    const root = editRoot({ drift: { edit_gate: mode } });
    try {
      for (const rel of ['src/a.js', 'src/z.js', '.harness/specs/demo/spec.md']) {
        const cursor = decideEdit({ root, input: replay('preToolUse-write.json', root, rel), env: {} });
        const claude = decideEdit({ root, input: { hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: join(root, rel) } }, env: {} });
        assert.equal(cursor.decision, claude.decision, `${mode} ${rel}`);
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
});

test('REQ-002: Claude Code\'s gate-edit steps aside for a Cursor call only when Cursor has its own', async () => {
  const both = editRoot({ runtimes: ['claude', 'cursor'], drift: { edit_gate: 'enforce' } });
  const claudeOnly = editRoot({ runtimes: ['claude'], drift: { edit_gate: 'enforce' } });
  try {
    assert.equal(await editHook(both, replay('preToolUse-write.json', both, 'src/z.js'), { owner: 'claude' }), null);
    assert.equal(spans(both).length, 0, 'no duplicate span');
    assert.equal((await editHook(both, replay('preToolUse-write.json', both, 'src/z.js'), { owner: 'cursor' })).permission, 'deny');
    const imported = await editHook(claudeOnly, replay('preToolUse-write.json', claudeOnly, 'src/z.js'), { owner: 'claude' });
    assert.equal(imported.permission, 'deny', 'Cursor without its own hook still gets the answer, in its shape');
  } finally {
    rmSync(both, { recursive: true, force: true });
    rmSync(claudeOnly, { recursive: true, force: true });
  }
});

// --- REQ-003: boot on Cursor's sessionStart ----------------------------------------------------------------------

test('REQ-003: boot answers Cursor\'s sessionStart with additional_context and Claude Code with plain text', () => {
  assert.equal(bootRuntime(fixture('sessionStart.json')), 'cursor');
  assert.equal(bootRuntime({ hook_event_name: 'SessionStart' }), 'claude');
  assert.equal(bootRuntime(null), null);
  assert.deepEqual(JSON.parse(bootOutput('summary', 'cursor')), { additional_context: 'summary' });
  assert.equal(bootOutput('summary', 'claude'), 'summary');
  assert.equal(bootOutput('summary', null), 'summary');
});

test('REQ-003: the boot hook replays the captured sessionStart, once per session with both runtimes', project((dir) => {
  const start = replay('sessionStart.json', dir);
  const cursor = asdd(dir, ['boot', '--owner=cursor'], start);
  assert.equal(cursor.status, 0, cursor.stderr);
  assert.match(JSON.parse(cursor.stdout).additional_context, /ASDD boot summary/);
  // Claude Code's SessionStart copy, run by Cursor with its own boot installed: steps aside.
  const imported = asdd(dir, ['boot', '--owner=claude'], start);
  assert.equal(imported.status, 0);
  assert.deepEqual(JSON.parse(imported.stdout), {});
  // Claude Code itself still gets its plain-text summary.
  assert.match(asdd(dir, ['boot', '--owner=claude'], { hook_event_name: 'SessionStart' }).stdout, /^ASDD boot summary/);
}, { runtimes: 'claude,cursor' }));

// --- REQ-004: installer ------------------------------------------------------------------------------------------

test('REQ-004: the installer wires preToolUse(Write) → gate-edit and sessionStart → boot for Cursor, fail-open and once', project((dir) => {
  const before = cursorHooks(dir).hooks;
  assert.equal(before.preToolUse.length, 1);
  assert.equal(before.preToolUse[0].matcher, 'Write');
  assert.match(before.preToolUse[0].command, /gate-edit --owner=cursor$/);
  assert.equal(before.preToolUse[0].failClosed, undefined);
  assert.match(before.sessionStart[0].command, /boot --owner=cursor 2>\/dev\/null; exit 0$/);
  assert.equal(before.sessionStart[0].failClosed, undefined);
  // The template a project gets is the installer's own posix commands.
  assert.deepEqual(before, JSON.parse(readFileSync(join(KIT_ROOT, 'cli/runtimes/cursor/hooks.json'), 'utf8')).hooks);
  ok(dir, 'install', '.', '--runtime=cursor', '--no-interactive', '--skip-deps');
  assert.deepEqual(cursorHooks(dir).hooks, before, 'idempotent');
  // asdd missing: the session still starts (exit 0, no output).
  const r = spawnSync('sh', ['-c', before.sessionStart[0].command], { cwd: dir, encoding: 'utf8', env: { PATH: '/usr/bin:/bin' } });
  assert.equal(r.status, 0);
  assert.equal(r.stdout, '');
  ok(dir, 'uninstall', '.');
  assert.ok(!existsSync(join(dir, '.cursor/hooks.json')) || !/asdd/.test(readFileSync(join(dir, '.cursor/hooks.json'), 'utf8')));
}));

test('REQ-004: an existing Cursor hooks file gains both hooks and keeps the project\'s own entries', () => {
  const dir = mkdtempSync(join(tmpdir(), 'runtime-cursor-merge-'));
  try {
    spawnSync('git', ['init', '-q'], { cwd: dir });
    writeFileSync(join(dir, 'package.json'), '{"name":"app","version":"1.0.0"}\n');
    mkdirSync(join(dir, '.cursor'), { recursive: true });
    const own = { command: './lint.sh', matcher: 'Write' };
    writeFileSync(join(dir, '.cursor/hooks.json'), JSON.stringify({ version: 1, hooks: { preToolUse: [own] } }));
    ok(dir, 'install', '.', '--runtime=cursor', '--no-interactive', '--skip-deps');
    const hooks = cursorHooks(dir).hooks;
    assert.deepEqual(hooks.preToolUse[0], own);
    assert.match(hooks.preToolUse[1].command, /gate-edit --owner=cursor/);
    assert.equal(hooks.sessionStart.length, 1);
    assert.equal(hooks.beforeShellExecution.length, 1);
    assert.equal(hooks.stop.length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('REQ-004: on Windows the Cursor boot hook is cmd, fail-open', () => {
  const cmd = bootCommand({ self: false }, 'cursor', 'cmd');
  assert.match(cmd, /asdd\.cmd" boot --owner=cursor/);
  assert.match(cmd, /& exit \/b 0$/);
  assert.doesNotMatch(cmd, /\[ -x|command -v/, 'no POSIX syntax');
});
