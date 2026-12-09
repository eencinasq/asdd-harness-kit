// runtime-hooks: hook owner rule (REQ-001…003), edit gate (REQ-004…006), session boot (REQ-007, REQ-008).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runHook } from '../src/harness/command-gate.mjs';
import { defersToOwner, ownerArg } from '../src/harness/hook-owner.mjs';

const KIT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const ASDD = join(KIT_ROOT, 'cli/bin/asdd.mjs');

function asdd(cwd, args, input) {
  return spawnSync(process.execPath, [ASDD, ...args], { cwd, encoding: 'utf8', input: input === undefined ? '' : JSON.stringify(input) });
}

function ok(cwd, ...args) {
  const r = asdd(cwd, args);
  assert.equal(r.status, 0, `asdd ${args.join(' ')}\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
}

/** A fresh installed project for `runtimes`; `seed` runs before the install. */
function project(fn, { runtimes = 'claude,cursor', seed } = {}) {
  return () => {
    const dir = mkdtempSync(join(tmpdir(), 'runtime-hooks-'));
    try {
      spawnSync('git', ['init', '-q'], { cwd: dir });
      writeFileSync(join(dir, 'package.json'), '{"name":"app","version":"1.0.0"}\n');
      seed?.(dir);
      ok(dir, 'install', '.', `--runtime=${runtimes}`, '--no-interactive', '--skip-deps');
      fn(dir);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
}

/** A bare root with only project.json → runtimes (enough for the owner rule). */
function bareRoot(runtimes) {
  const dir = mkdtempSync(join(tmpdir(), 'runtime-hooks-root-'));
  mkdirSync(join(dir, '.harness/config'), { recursive: true });
  writeFileSync(join(dir, '.harness/config/project.json'), JSON.stringify({ runtimes }));
  return dir;
}

const CLAUDE_BASH = (command) => ({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command } });
const CURSOR_SHELL = (command) => ({ hook_event_name: 'beforeShellExecution', command });
const CURSOR_PRE = (command) => ({ hook_event_name: 'preToolUse', tool_name: 'Shell', tool_input: { command } });

async function gate(input, { owner, root }) {
  let out = '';
  const state = {};
  await runHook({ readInput: () => input, write: (s) => { out += s; }, root, state, owner });
  return { out: JSON.parse(out), state, spans: existsSync(join(root, '.harness/state/telemetry/spans.jsonl')) };
}

const settings = (dir) => JSON.parse(readFileSync(join(dir, '.claude/settings.json'), 'utf8'));
const cursorHooks = (dir) => JSON.parse(readFileSync(join(dir, '.cursor/hooks.json'), 'utf8'));
const commandsOf = (list) => (list ?? []).flatMap((e) => (e.hooks ? e.hooks.map((h) => h.command) : [e.command]));

// --- REQ-001 ---------------------------------------------------------------------------------------------------

test('REQ-001: the installer passes the owner runtime to every kit hook', project((dir) => {
  const s = settings(dir).hooks;
  for (const cmd of [...commandsOf(s.PreToolUse), ...commandsOf(s.Stop), ...commandsOf(s.SubagentStop)]) {
    assert.match(cmd, /--owner=claude\b/, cmd);
  }
  const c = cursorHooks(dir).hooks;
  for (const cmd of [...commandsOf(c.beforeShellExecution), ...commandsOf(c.stop)]) assert.match(cmd, /--owner=cursor\b/, cmd);
}));

test('REQ-001: a re-install adds the owner to an older kit hook once', project((dir) => {
  const file = join(dir, '.claude/settings.json');
  const strip = readFileSync(file, 'utf8').replaceAll(' --owner=claude', '');
  writeFileSync(file, strip);
  ok(dir, 'install', '.', '--runtime=claude,cursor', '--no-interactive', '--skip-deps');
  ok(dir, 'install', '.', '--runtime=claude,cursor', '--no-interactive', '--skip-deps');
  const cmds = commandsOf(settings(dir).hooks.PreToolUse).filter((c) => / gate(?![\w-])/.test(c));
  assert.equal(cmds.length, 1);
  assert.equal(cmds[0].match(/--owner=claude/g).length, 1);
}));

// --- REQ-002 / REQ-003 -----------------------------------------------------------------------------------------

test('REQ-002: ownerArg reads both flag spellings; defersToOwner needs an installed runtime with its own hook', () => {
  assert.equal(ownerArg(['--owner=claude']), 'claude');
  assert.equal(ownerArg(['--owner', 'cursor']), 'cursor');
  assert.equal(ownerArg([]), null);
  const both = bareRoot(['claude', 'cursor']);
  const claudeOnly = bareRoot(['claude']);
  try {
    assert.equal(defersToOwner({ root: both, owner: 'claude', detected: 'cursor', hook: 'gate' }), true);
    assert.equal(defersToOwner({ root: both, owner: 'claude', detected: 'cursor', hook: 'observe' }), false, 'Cursor has no observe hook');
    assert.equal(defersToOwner({ root: both, owner: 'claude', detected: 'claude', hook: 'gate' }), false);
    assert.equal(defersToOwner({ root: both, owner: null, detected: 'cursor', hook: 'gate' }), false);
    assert.equal(defersToOwner({ root: both, owner: 'claude', detected: 'cli', hook: 'gate' }), false);
    assert.equal(defersToOwner({ root: claudeOnly, owner: 'claude', detected: 'cursor', hook: 'gate' }), false);
    assert.equal(defersToOwner({ root: join(both, 'missing'), owner: 'claude', detected: 'cursor', hook: 'gate' }), false);
  } finally {
    rmSync(both, { recursive: true, force: true });
    rmSync(claudeOnly, { recursive: true, force: true });
  }
});

test('REQ-002: a Claude gate hook that Cursor triggers steps aside when Cursor has its own gate', async () => {
  const root = bareRoot(['claude', 'cursor']);
  try {
    for (const input of [CURSOR_SHELL('rm -rf /'), CURSOR_PRE('rm -rf /')]) {
      const { out, state, spans } = await gate(input, { owner: 'claude', root });
      assert.equal(out.permission, 'allow');
      assert.equal(state.exitCode, undefined);
      assert.equal(spans, false, 'a deferred call records no span');
    }
    const { out } = await gate(CLAUDE_BASH('rm -rf /'), { owner: 'cursor', root });
    assert.equal(out.hookSpecificOutput.permissionDecision, 'allow');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('REQ-003: the owner hook and an imported hook without a local counterpart still deny', async () => {
  const both = bareRoot(['claude', 'cursor']);
  const claudeOnly = bareRoot(['claude']);
  try {
    assert.equal((await gate(CLAUDE_BASH('rm -rf /'), { owner: 'claude', root: both })).out.hookSpecificOutput.permissionDecision, 'deny');
    assert.equal((await gate(CURSOR_SHELL('rm -rf /'), { owner: 'cursor', root: both })).out.permission, 'deny');
    assert.equal((await gate(CURSOR_SHELL('rm -rf /'), { owner: 'claude', root: claudeOnly })).out.permission, 'deny');
    assert.equal((await gate(CURSOR_SHELL('rm -rf /'), { root: both })).out.permission, 'deny', 'no owner: as before');
  } finally {
    rmSync(both, { recursive: true, force: true });
    rmSync(claudeOnly, { recursive: true, force: true });
  }
});

test('REQ-002: a Claude verify hook that Cursor triggers answers {} without running asdd check', project((dir) => {
  const r = asdd(dir, ['verify', '--owner=claude'], { hook_event_name: 'stop', status: 'completed' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), '{}');
  assert.equal(existsSync(join(dir, '.harness/state/telemetry/spans.jsonl')), false);
}));

test('REQ-001: the dispatcher accepts --owner on gate and verify and rejects other flags', project((dir) => {
  const r = asdd(dir, ['gate', '--owner=claude'], CLAUDE_BASH('git status'));
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision, 'allow');
  assert.notEqual(asdd(dir, ['gate', '--bogus'], CLAUDE_BASH('git status')).status, 0);
}));

// --- REQ-004…006: edit gate --------------------------------------------------------------------------------------

import { decideEdit, runEditGate } from '../src/harness/edit-gate.mjs';

/** A root with one editing slice (`demo`, implementation) owning src/a.js and naming `src/b.js` in its spec. */
function editRoot({ phase = 'implementation', status = 'in_progress', feature = 'in_progress', drift } = {}) {
  const dir = bareRoot(['claude']);
  if (drift) writeFileSync(join(dir, '.harness/config/project.json'), JSON.stringify({ runtimes: ['claude'], drift }));
  mkdirSync(join(dir, '.harness/state/slices/demo'), { recursive: true });
  writeFileSync(join(dir, '.harness/state/slices/demo/manifest.json'), JSON.stringify({ slice_id: 'demo', phase, status }));
  mkdirSync(join(dir, '.harness/features'), { recursive: true });
  writeFileSync(join(dir, '.harness/features/demo.features.json'), JSON.stringify({
    slice_id: 'demo',
    features: [{ id: 'TASK-001', status: feature, scope_paths: ['src/a.js'] }],
  }));
  mkdirSync(join(dir, '.harness/specs/demo'), { recursive: true });
  writeFileSync(join(dir, '.harness/specs/demo/spec.md'), 'Mapped: `src/b.js`\n');
  mkdirSync(join(dir, '.harness/state/telemetry'), { recursive: true });
  return dir;
}

const EDIT = (root, rel, tool = 'Edit') => ({
  hook_event_name: 'PreToolUse', tool_name: tool,
  tool_input: tool === 'NotebookEdit' ? { notebook_path: join(root, rel) } : { file_path: join(root, rel) },
});

test('REQ-004: mapped, harness, and out-of-repo edits get no decision; so does every edit with no editing slice', () => {
  const root = editRoot();
  const idle = editRoot({ phase: 'design', feature: 'not_started' });
  try {
    for (const rel of ['src/a.js', 'src/b.js', '.harness/specs/demo/design.md', '.harness/features/demo.features.json', '.harness/state/slices/demo/sessions/009.json']) {
      assert.equal(decideEdit({ root, input: EDIT(root, rel), env: {} }).decision, 'none', rel);
    }
    assert.equal(decideEdit({ root, input: EDIT(root, '../elsewhere/x.js'), env: {} }).decision, 'none');
    assert.equal(decideEdit({ root: idle, input: EDIT(idle, 'src/z.js'), env: {} }).decision, 'none', 'no slice editing');
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(idle, { recursive: true, force: true });
  }
});

test('REQ-005: an unmapped edit warns by default, is denied in enforce mode, and is ignored when off', () => {
  const root = editRoot();
  const enforced = editRoot({ drift: { edit_gate: 'enforce' } });
  try {
    const warn = decideEdit({ root, input: EDIT(root, 'src/z.js', 'Write'), env: {} });
    assert.equal(warn.decision, 'warn');
    assert.match(warn.reason, /src\/z\.js/);
    assert.match(warn.reason, /demo/);
    assert.equal(decideEdit({ root: enforced, input: EDIT(enforced, 'src/z.js'), env: {} }).decision, 'deny');
    assert.equal(decideEdit({ root: enforced, input: EDIT(enforced, 'src/z.js'), env: { HARNESS_EDIT_GATE: 'off' } }).decision, 'none');
    assert.equal(decideEdit({ root, input: EDIT(root, 'src/z.ipynb', 'NotebookEdit'), env: { HARNESS_EDIT_GATE: 'enforce' } }).decision, 'deny');
    assert.equal(decideEdit({ root, input: EDIT(root, 'src/z.js'), env: { HARNESS_EDIT_GATE: 'bogus' } }).decision, 'warn');
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(enforced, { recursive: true, force: true });
  }
});

async function editHook(root, input, env) {
  let out = '';
  await runEditGate({ root, readInput: () => input, write: (s) => { out += s; }, env });
  return out.trim() ? JSON.parse(out) : null;
}

test('REQ-005/006: the hook answers in Claude Code PreToolUse shape and leaves a span and a signal on deny', async () => {
  const root = editRoot();
  try {
    assert.equal(await editHook(root, EDIT(root, 'src/a.js'), {}), null, 'no decision: empty stdout');
    const warn = await editHook(root, EDIT(root, 'src/z.js'), {});
    assert.equal(warn.hookSpecificOutput.permissionDecision, undefined);
    assert.match(warn.systemMessage, /src\/z\.js/);
    const deny = await editHook(root, EDIT(root, 'src/z.js'), { HARNESS_EDIT_GATE: 'enforce' });
    assert.equal(deny.hookSpecificOutput.permissionDecision, 'deny');
    assert.match(deny.hookSpecificOutput.permissionDecisionReason, /demo/);
    const spans = readFileSync(join(root, '.harness/state/telemetry/spans.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.deepEqual(spans.map((s) => s.attributes?.verdict), ['warn', 'deny']);
    assert.ok(spans.every((s) => s.process_name === 'edit-gate'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('REQ-004: a decision takes under 100 ms in the kit repository', () => {
  const start = performance.now();
  for (let i = 0; i < 5; i += 1) decideEdit({ root: KIT_ROOT, input: EDIT(KIT_ROOT, 'cli/src/harness/edit-gate.mjs'), env: {} });
  assert.ok((performance.now() - start) / 5 < 100, `${((performance.now() - start) / 5).toFixed(1)} ms`);
});

test('REQ-006: the installer wires gate-edit on Write|Edit|NotebookEdit for Claude Code with its owner', project((dir) => {
  const entry = settings(dir).hooks.PreToolUse.find((e) => e.matcher === 'Write|Edit|NotebookEdit');
  assert.ok(entry, 'PreToolUse Write|Edit|NotebookEdit entry');
  assert.match(entry.hooks[0].command, /gate-edit --owner=claude/);
  ok(dir, 'install', '.', '--runtime=claude', '--no-interactive', '--skip-deps');
  assert.equal(settings(dir).hooks.PreToolUse.filter((e) => e.matcher === 'Write|Edit|NotebookEdit').length, 1);
  const r = asdd(dir, ['gate-edit', '--owner=claude'], EDIT(dir, 'src/x.js'));
  assert.equal(r.status, 0, r.stderr);
}, { runtimes: 'claude' }));

// --- REQ-007 / REQ-008: session boot -----------------------------------------------------------------------------

import { bootSummary } from '../src/harness/boot.mjs';

function bootRoot() {
  const dir = bareRoot(['claude']);
  mkdirSync(join(dir, '.harness/steering'), { recursive: true });
  writeFileSync(join(dir, '.harness/steering/controls.md'), '---\ninclusion: always\n---\n\n# Controls\n\nIndex of guides and sensors.\n');
  writeFileSync(join(dir, '.harness/steering/ui.md'), '---\ninclusion: auto\ntags: [ui]\n---\n\n# UI\n\nOnly for UI work.\n');
  mkdirSync(join(dir, '.harness/state'), { recursive: true });
  writeFileSync(join(dir, '.harness/state/registry.json'), JSON.stringify({ slices: [
    { slice_id: 'demo', phase: 'implementation', status: 'in_progress', mode: 'lite' },
    { slice_id: 'idea', phase: 'discovery', status: 'in_progress', mode: 'full' },
    { slice_id: 'old', phase: 'knowledge', status: 'DONE', mode: 'lite' },
  ] }));
  mkdirSync(join(dir, '.harness/features'), { recursive: true });
  writeFileSync(join(dir, '.harness/features/demo.features.json'), JSON.stringify({ features: [
    { id: 'TASK-001', title: 'first', status: 'passing', depends_on: [] },
    { id: 'TASK-002', title: 'second', status: 'not_started', depends_on: ['TASK-001'] },
    { id: 'TASK-003', title: 'third', status: 'not_started', depends_on: ['TASK-002'] },
  ] }));
  return dir;
}

test('REQ-007: boot lists the kernel, the open slices with phase and mode, and the next ready feature', () => {
  const root = bootRoot();
  try {
    const text = bootSummary(root);
    assert.match(text, /controls\.md — Controls: Index of guides and sensors\./);
    assert.doesNotMatch(text, /ui\.md/, 'auto steering loads by tag, not at boot');
    assert.match(text, /demo\s+implementation\s+lite/);
    assert.match(text, /idea\s+discovery\s+full/);
    assert.doesNotMatch(text, /\bold\b/, 'DONE slices are not listed');
    assert.match(text, /demo: next ready TASK-002 \(second\)/);
    assert.doesNotMatch(text, /TASK-003/);
    const short = bootSummary(root, { budget: 120 });
    assert.ok(short.length <= 120, `${short.length} chars`);
    assert.match(short, /truncated/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('REQ-007: boot in the kit repository stays inside the default budget', () => {
  const text = bootSummary(KIT_ROOT);
  assert.ok(text.length <= 6000, `${text.length} chars`);
  assert.match(text, /session-loop\.md/);
});

test('REQ-008: the installer wires a fail-open SessionStart boot hook for Claude Code', project((dir) => {
  const list = settings(dir).hooks.SessionStart;
  assert.equal(list.length, 1);
  const cmd = list[0].hooks[0].command;
  assert.match(cmd, /boot --owner=claude/);
  ok(dir, 'install', '.', '--runtime=claude', '--no-interactive', '--skip-deps');
  assert.equal(settings(dir).hooks.SessionStart.length, 1, 'idempotent');
  // asdd missing: exit 0, no output.
  const r = spawnSync('sh', ['-c', cmd], { cwd: dir, encoding: 'utf8', env: { PATH: '/usr/bin:/bin', CLAUDE_PROJECT_DIR: dir } });
  assert.equal(r.status, 0);
  assert.equal(r.stdout, '');
  assert.equal(asdd(dir, ['boot', '--owner=claude'], { hook_event_name: 'SessionStart' }).status, 0);
  ok(dir, 'uninstall', '.');
}, { runtimes: 'claude' }));
