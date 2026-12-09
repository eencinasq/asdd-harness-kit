// runtime-native-hooks — Kiro (K-1…K-3) and OpenCode (O-1, O-2) native hooks, shaped on live captures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseAgent, renderDevin, renderKiro, renderOpenCode } from '../src/install/agent-frontmatter.mjs';
import { callRuntime, isDevinPayload } from '../src/harness/hook-owner.mjs';
import { repoRelative } from '../src/harness/edit-gate.mjs';
import { agentsShadows } from '../src/doctor.mjs';

const KIT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const ASDD = join(KIT_ROOT, 'cli/bin/asdd.mjs');
const FIXTURES = join(KIT_ROOT, 'cli/test/fixtures/runtimes');
const CAPTURED_ROOT = '/workspace/project';

const fixture = (runtime, name) => JSON.parse(readFileSync(join(FIXTURES, runtime, name), 'utf8'));

/** A captured Kiro payload replayed in `root`; `rel` names the file a write targets. */
function replay(name, root, rel) {
  const payload = JSON.parse(JSON.stringify(fixture('kiro', name)).replaceAll(CAPTURED_ROOT, root));
  if (rel && payload.tool_input?.path) payload.tool_input.path = join(root, rel);
  payload.session_id = `sess_${randomUUID()}`; // the Stop loop guard counts per session
  return payload;
}

function asdd(cwd, args, input, env = {}) {
  return spawnSync(process.execPath, [ASDD, ...args], {
    cwd,
    encoding: 'utf8',
    input: input === undefined ? '' : JSON.stringify(input),
    env: { ...process.env, ...env },
  });
}

function ok(cwd, ...args) {
  const r = asdd(cwd, args);
  assert.equal(r.status, 0, `asdd ${args.join(' ')}\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
}

/** A fresh installed project for `runtimes`. */
function project(fn, { runtimes = 'claude,kiro' } = {}) {
  return async () => {
    const dir = mkdtempSync(join(tmpdir(), 'runtime-native-hooks-'));
    try {
      spawnSync('git', ['init', '-q'], { cwd: dir });
      writeFileSync(join(dir, 'package.json'), '{"name":"app","version":"1.0.0"}\n');
      ok(dir, 'install', '.', `--runtime=${runtimes}`, '--no-interactive', '--skip-deps');
      await fn(dir);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
}

/** One editing slice (`demo`) owning src/a.js; `status` of its feature, `drift` to project.json. */
function addSlice(dir, { status = 'in_progress', drift } = {}) {
  ok(dir, 'slice', 'init', 'demo');
  const features = join(dir, '.harness/features/demo.features.json');
  const j = JSON.parse(readFileSync(features, 'utf8'));
  j.features = [{ id: 'TASK-001', title: 'demo', status, scope_paths: ['src/a.js'] }];
  writeFileSync(features, JSON.stringify(j));
  if (drift) {
    const file = join(dir, '.harness/config/project.json');
    writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), drift }));
  }
  ok(dir, 'sync');
}

const spans = (root, process) => {
  const file = join(root, '.harness/state/telemetry/spans.jsonl');
  const all = existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [];
  return all.filter((s) => s.process_name === process);
};
const last = (text) => JSON.parse(text.trim().split('\n').pop() || '{}');

// --- REQ-001: live fixtures ----------------------------------------------------------------------------------------

test('REQ-001: the Kiro and OpenCode fixtures are a sanitized live capture', () => {
  for (const [runtime, version] of [['kiro', /kiro-cli` 3\.\d+/], ['opencode', /opencode` v2\.\d+/]]) {
    const readme = readFileSync(join(FIXTURES, runtime, 'README.md'), 'utf8');
    assert.match(readme, /method:\*\* `live-capture`/);
    assert.match(readme, version, `${runtime} README names the runtime version`);
    for (const f of readdirSync(join(FIXTURES, runtime)).filter((n) => n.endsWith('.json'))) {
      assert.doesNotMatch(readFileSync(join(FIXTURES, runtime, f), 'utf8'), /\/Users\/|\/private\/|@[\w-]+\.[a-z]+/, `${runtime}/${f}`);
    }
  }
  // Kiro: Claude-shaped. OpenCode: plugin events.
  assert.equal(fixture('kiro', 'preToolUse-shell.json').tool_name, 'execute_bash');
  assert.equal(fixture('kiro', 'preToolUse-write.json').tool_name, 'fs_write');
  assert.equal(fixture('kiro', 'stop.json').hook_event_name, 'Stop');
  assert.equal(fixture('kiro', 'agentSpawn.json').hook_event_name, 'SessionStart');
  assert.equal(fixture('opencode', 'execute.before-shell.json').tool, 'shell');
  assert.ok(fixture('opencode', 'experimental.idle-subagent.json')['session.get'].parentID);
});

// --- REQ-002: Kiro agents ------------------------------------------------------------------------------------------

test('REQ-002: renderKiro writes a native V3 agent with mapped tools, permissions, skills and hooks', () => {
  const hooks = [{ name: 'asdd-gate', trigger: 'preToolUse', matcher: 'shell', action: { type: 'command', command: 'asdd gate --owner=kiro' } }];
  const data = {
    name: 'asdd-x',
    description: 'X',
    capabilities: {
      allow: ['read_file', 'run_command', 'edit_file'],
      write_paths: ['src/**'],
      skills: ['codegraph'],
      subagent_tools: true,
    },
  };
  const agent = JSON.parse(renderKiro({ data }, '.agents/agents/asdd-x.md', { hooks }));
  assert.equal(agent.allowedTools, undefined, 'V2 key would make Kiro rewrite the file');
  assert.equal(agent.prompt, 'file://../../.agents/agents/asdd-x.md');
  assert.deepEqual([...agent.tools].sort(), ['invoke_sub_agent', 'read', 'shell', 'write']);
  assert.ok(agent.resources.includes('skill://.agents/skills/codegraph/SKILL.md'));
  const write = agent.permissions.rules.find((r) => r.capability === 'fs_write');
  assert.ok(write, 'a write rule');
  assert.deepEqual(write.match, ['./src/**']);
  assert.deepEqual(agent.hooks, hooks);
});

test('REQ-002: the installer renders .kiro/agents/*.json with the kit hooks, keeps edits, and uninstall removes them', project((dir) => {
  const agents = join(dir, '.kiro/agents');
  const files = readdirSync(agents);
  assert.ok(files.length > 5);
  assert.ok(files.every((f) => f.endsWith('.json')), `no .md links left: ${files.filter((f) => !f.endsWith('.json'))}`);
  const impl = JSON.parse(readFileSync(join(agents, 'asdd-implementation-agent.json'), 'utf8'));
  const byName = Object.fromEntries(impl.hooks.map((h) => [h.name, h]));
  assert.equal(byName['asdd-boot'].trigger, 'agentSpawn');
  assert.deepEqual([byName['asdd-gate'].trigger, byName['asdd-gate'].matcher], ['preToolUse', 'shell']);
  assert.deepEqual([byName['asdd-gate-edit'].trigger, byName['asdd-gate-edit'].matcher], ['preToolUse', 'write']);
  assert.equal(byName['asdd-verify'].trigger, 'stop');
  for (const h of impl.hooks) assert.match(h.action.command, /--owner=kiro/, h.name);
  assert.ok(!lstatSync(join(agents, 'asdd-implementation-agent.json')).isSymbolicLink());
  // A rendered agent the project changed is kept on re-install.
  const edited = join(agents, 'asdd-qa-agent.json');
  writeFileSync(edited, '{"name":"mine"}\n');
  ok(dir, 'install', '.', '--runtime=claude,kiro', '--no-interactive', '--skip-deps');
  assert.equal(readFileSync(edited, 'utf8'), '{"name":"mine"}\n');
  ok(dir, 'uninstall', '.');
  const left = existsSync(agents) ? readdirSync(agents) : [];
  assert.ok(!left.includes('asdd-implementation-agent.json'), `rendered agents removed: ${left}`);
}));

// --- REQ-003: Claude-shaped owners ---------------------------------------------------------------------------------

test('REQ-003: Kiro and OpenCode owners label a Claude-shaped call and never step aside for Claude Code', () => {
  assert.equal(callRuntime('claude', 'kiro'), 'kiro');
  assert.equal(callRuntime('claude', 'opencode'), 'opencode');
  assert.equal(callRuntime('claude', 'claude'), 'claude');
  assert.equal(callRuntime('cursor', 'kiro'), 'cursor', 'only a Claude-shaped payload is relabeled');
});

test('REQ-003: a captured Kiro shell call is gated and labeled kiro with Claude Code installed too', project((dir) => {
  const touch = replay('preToolUse-shell.json', dir);
  touch.tool_input.command = 'touch probe.txt';
  const deny = asdd(dir, ['gate', '--owner=kiro'], touch, { HARNESS_GATE_MODE: 'readonly' });
  const allow = asdd(dir, ['gate', '--owner=kiro'], replay('preToolUse-shell.json', dir));
  // execute_bash: a write is denied in read-only mode; the captured `echo captured` is allowed by default.
  assert.equal(last(deny.stdout).hookSpecificOutput.permissionDecision, 'deny');
  assert.equal(deny.status, 0, 'a Claude-shaped payload gets the JSON deny, which Kiro obeys (live capture)');
  assert.equal(last(allow.stdout).hookSpecificOutput.permissionDecision, 'allow');
  assert.deepEqual(spans(dir, 'command-gate').map((s) => s.runtime), ['kiro', 'kiro']);
}));

test('REQ-003: a captured Kiro fs_write outside the slice is denied in enforce mode and labeled kiro', project((dir) => {
  addSlice(dir, { drift: { edit_gate: 'enforce' } });
  const mapped = asdd(dir, ['gate-edit', '--owner=kiro'], replay('preToolUse-write.json', dir, 'src/a.js'));
  assert.equal(mapped.stdout.trim(), '');
  const out = asdd(dir, ['gate-edit', '--owner=kiro'], replay('preToolUse-write.json', dir, 'src/z.js'));
  const decision = last(out.stdout).hookSpecificOutput;
  assert.equal(decision.permissionDecision, 'deny');
  assert.match(decision.permissionDecisionReason, /src\/z\.js.*demo/);
  assert.deepEqual(spans(dir, 'edit-gate').map((s) => [s.runtime, s.attributes.verdict]), [['kiro', 'deny']]);
}));

test('REQ-003: a new file in new folders under a symlinked root still maps into the project', () => {
  const real = mkdtempSync(join(tmpdir(), 'runtime-native-real-'));
  const link = `${real}-link`;
  try {
    symlinkSync(real, link);
    // The runtime names the file by one path, the hook's cwd is the other; src/new/ does not exist yet.
    assert.equal(repoRelative(real, join(link, 'src/new/z.js')), 'src/new/z.js');
    assert.equal(repoRelative(link, join(real, 'src/new/z.js')), 'src/new/z.js');
    assert.equal(repoRelative(real, join(tmpdir(), 'elsewhere/z.js')), null);
  } finally {
    rmSync(link, { force: true });
    rmSync(real, { recursive: true, force: true });
  }
});

test('REQ-003: Verify-on-Stop blocks a failing Kiro stop three times, then lets it through; a pass resets', project((dir) => {
  addSlice(dir, { status: 'passing' }); // passing with no verification/evidence: asdd check FAILs
  const stop = replay('stop.json', dir);
  const outcomes = [];
  for (let i = 0; i < 4; i += 1) outcomes.push(last(asdd(dir, ['verify', '--owner=kiro'], stop).stdout).decision ?? 'through');
  assert.deepEqual(outcomes, ['block', 'block', 'block', 'through']);
  assert.deepEqual(spans(dir, 'verify-on-stop').map((s) => [s.runtime, s.attributes.outcome]), [
    ['kiro', 'block'], ['kiro', 'block'], ['kiro', 'block'], ['kiro', 'guard-skip'],
  ]);
  // The skip reset the count: the next stop of the same session is checked again.
  assert.equal(last(asdd(dir, ['verify', '--owner=kiro'], stop).stdout).decision, 'block');
}));

test('REQ-003: boot answers Kiro\'s agentSpawn with the plain-text summary, not {} next to Claude Code', project((dir) => {
  const r = asdd(dir, ['boot', '--owner=kiro'], replay('agentSpawn.json', dir));
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^ASDD boot summary/);
}));

// --- REQ-004: OpenCode plugin --------------------------------------------------------------------------------------

/** The installed plugin, set up on a fake OpenCode context for `dir`. */
async function plugin(dir) {
  const hooks = {};
  const synthetic = [];
  const sessions = { ses_child: { id: 'ses_child', parentID: 'ses_root' } };
  const ctx = {
    location: { directory: dir },
    tool: { hook: async (name, fn) => ((hooks[name] = fn), { dispose: async () => {} }) },
    session: {
      hook: async (name, fn) => ((hooks[name] = fn), { dispose: async () => {} }),
      get: async ({ sessionID }) => sessions[sessionID] ?? { id: sessionID },
      synthetic: async (m) => synthetic.push(m),
    },
  };
  const mod = await import(`${pathToFileURL(join(dir, '.opencode/plugins/asdd.js')).href}?${randomUUID()}`);
  assert.equal(mod.default.id, 'asdd');
  await mod.default.setup(ctx);
  return { hooks, synthetic };
}

/** A project's own asdd, as `npm i -D` gives it. */
function linkAsdd(dir) {
  mkdirSync(join(dir, 'node_modules/.bin'), { recursive: true });
  symlinkSync(ASDD, join(dir, 'node_modules/.bin/asdd'));
}

const ocEvent = (name, dir) => JSON.parse(JSON.stringify(fixture('opencode', name)).replaceAll(CAPTURED_ROOT, dir));

test('REQ-004: the installer writes the OpenCode plugin from the kit template and uninstall removes it', project((dir) => {
  const file = join(dir, '.opencode/plugins/asdd.js');
  assert.equal(readFileSync(file, 'utf8'), readFileSync(join(KIT_ROOT, 'cli/runtimes/opencode/asdd-plugin.js'), 'utf8'));
  writeFileSync(file, '// mine\n');
  ok(dir, 'install', '.', '--runtime=opencode', '--no-interactive', '--skip-deps');
  assert.equal(readFileSync(file, 'utf8'), '// mine\n', 'a changed plugin is kept');
  ok(dir, 'install', '.', '--runtime=opencode', '--no-interactive', '--skip-deps', '--force');
  assert.match(readFileSync(file, 'utf8'), /Rendered by asdd install/);
  ok(dir, 'uninstall', '.');
  assert.ok(!existsSync(file));
}, { runtimes: 'opencode' }));

test('REQ-004: the plugin gates captured shell and write calls and throws the deny reason', project(async (dir) => {
  linkAsdd(dir);
  addSlice(dir, { drift: { edit_gate: 'enforce' } });
  const { hooks } = await plugin(dir);
  const before = hooks['execute.before'];
  await before(ocEvent('execute.before-shell.json', dir)); // echo captured: allowed
  await before(ocEvent('execute.before-read.json', dir)); // not gated
  const write = ocEvent('execute.before-write.json', dir);
  await before({ ...write, input: { ...write.input, path: 'src/a.js' } }); // relative and mapped
  await assert.rejects(before({ ...write, input: { ...write.input, path: 'src/z.js' } }), /edit gate.*src\/z\.js/);
  const edit = ocEvent('execute.before-edit.json', dir);
  await assert.rejects(before({ ...edit, input: { ...edit.input, path: join(dir, 'src/z.js') } }), /src\/z\.js/);
  const shell = ocEvent('execute.before-shell.json', dir);
  await assert.rejects(before({ ...shell, input: { command: 'git push --force origin main' } }), /command gate/i);
  assert.ok(spans(dir, 'command-gate').every((s) => s.runtime === 'opencode'));
  assert.deepEqual(spans(dir, 'edit-gate').map((s) => s.runtime), ['opencode', 'opencode']);
}, { runtimes: 'claude,opencode' }));

test('REQ-004: with no asdd anywhere the plugin refuses shell calls with an install hint and lets edits through', project(async (dir) => {
  const { hooks } = await plugin(dir);
  const saved = process.env.PATH;
  process.env.PATH = '/nonexistent';
  try {
    await assert.rejects(hooks['execute.before'](ocEvent('execute.before-shell.json', dir)), /asdd is not installed/);
    await hooks['execute.before'](ocEvent('execute.before-write.json', dir));
  } finally {
    process.env.PATH = saved;
  }
}, { runtimes: 'opencode' }));

test('REQ-004: on idle the plugin checks only a root session with no background work and continues it on a block', project(async (dir) => {
  linkAsdd(dir);
  addSlice(dir, { status: 'passing' }); // asdd check FAILs
  const { hooks, synthetic } = await plugin(dir);
  const idle = hooks['experimental.idle'];
  await idle(ocEvent('experimental.idle-root-background.json', dir).event);
  await idle({ sessionID: 'ses_child', background: [] }); // a subagent session (parentID)
  assert.equal(synthetic.length, 0);
  assert.equal(spans(dir, 'verify-on-stop').length, 0);
  const root = `ses_${randomUUID()}`;
  await idle({ sessionID: root, background: [] });
  assert.equal(synthetic.length, 1);
  assert.equal(synthetic[0].sessionID, root);
  assert.match(synthetic[0].text, /Verify-on-Stop failed/);
  assert.deepEqual(spans(dir, 'verify-on-stop').map((s) => [s.runtime, s.attributes.outcome]), [['opencode', 'block']]);
}, { runtimes: 'claude,opencode' }));

// --- REQ-005: Devin ------------------------------------------------------------------------------------------------

/** A captured Devin payload replayed in `root`; `rel` names the file an edit or write targets. */
function devin(name, root, rel) {
  const payload = JSON.parse(JSON.stringify(fixture('devin', name)).replaceAll(CAPTURED_ROOT, root));
  if (rel && payload.tool_input?.file_path) payload.tool_input.file_path = join(root, rel);
  return payload;
}

test('REQ-005: the Devin fixtures are a sanitized live capture and tell Devin from Claude Code', () => {
  const readme = readFileSync(join(FIXTURES, 'devin', 'README.md'), 'utf8');
  assert.match(readme, /method:\*\* `live-capture`/);
  assert.match(readme, /devin` 3000\.\d+/);
  for (const f of readdirSync(join(FIXTURES, 'devin')).filter((n) => n.endsWith('.json'))) {
    const text = readFileSync(join(FIXTURES, 'devin', f), 'utf8');
    assert.doesNotMatch(text, /\/Users\/|\/private\/|@[\w-]+\.[a-z]+/, f);
    assert.equal(isDevinPayload(JSON.parse(text)), true, `${f} reads as Devin`);
  }
  assert.equal(fixture('devin', 'PreToolUse-exec.json').tool_name, 'exec');
  // Claude Code always sends transcript_path and cwd; Kiro sends cwd; a bare test payload is not Devin either.
  const claude = JSON.parse(readFileSync(join(KIT_ROOT, 'cli/test/fixtures/telemetry/claude/posttooluse-read-steering.json'), 'utf8')).payload;
  assert.equal(isDevinPayload(claude), false);
  assert.equal(isDevinPayload(fixture('kiro', 'preToolUse-shell.json')), false);
  assert.equal(isDevinPayload({ hook_event_name: 'SessionStart' }), false);
  assert.equal(isDevinPayload({ hook_event_name: 'preToolUse', prompt_id: 'x' }), false, 'Cursor (camelCase) is not Devin');
  assert.equal(callRuntime('claude', 'claude', fixture('devin', 'Stop.json')), 'devin');
  assert.equal(callRuntime('claude', 'kiro', fixture('devin', 'Stop.json')), 'kiro', 'a Claude-shaped owner keeps its own call');
});

test('REQ-005: the installer writes Devin\'s flat hooks file with Devin matchers, merges once, and uninstall removes it', project((dir) => {
  const file = join(dir, '.devin/hooks.v1.json');
  const hooks = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(hooks.hooks, undefined, 'the event map itself, no wrapper');
  assert.match(hooks.SessionStart[0].hooks[0].command, /boot --owner=devin 2>\/dev\/null; exit 0$/);
  assert.deepEqual(hooks.PreToolUse.map((e) => [e.matcher, e.hooks[0].command.match(/(gate-edit|gate) --owner=devin/)[1]]), [['exec', 'gate'], ['edit|write', 'gate-edit']]);
  assert.match(hooks.Stop[0].hooks[0].command, /verify --owner=devin/);
  assert.ok(hooks.Stop[0].hooks[0].timeout <= 45, 'Devin waits 45 s at most');
  // The project's own entry stays; a re-install adds nothing.
  hooks.PreToolUse.unshift({ matcher: 'exec', hooks: [{ type: 'command', command: './mine.sh' }] });
  writeFileSync(file, JSON.stringify(hooks));
  ok(dir, 'install', '.', '--runtime=claude,devin', '--no-interactive', '--skip-deps');
  const again = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(again.PreToolUse.length, 3);
  assert.equal(again.PreToolUse[0].hooks[0].command, './mine.sh');
  ok(dir, 'uninstall', '.');
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), { PreToolUse: [{ matcher: 'exec', hooks: [{ type: 'command', command: './mine.sh' }] }] });
}, { runtimes: 'claude,devin' }));

test('REQ-005: captured Devin calls are gated, labeled devin, and Claude Code\'s copy steps aside for them', project((dir) => {
  addSlice(dir, { drift: { edit_gate: 'enforce' } });
  // Devin's own hooks.
  const exec = devin('PreToolUse-exec.json', dir);
  exec.tool_input.command = 'touch probe.txt';
  assert.equal(last(asdd(dir, ['gate', '--owner=devin'], exec, { HARNESS_GATE_MODE: 'readonly' }).stdout).hookSpecificOutput.permissionDecision, 'deny');
  for (const name of ['PreToolUse-edit.json', 'PreToolUse-write.json']) {
    assert.equal(asdd(dir, ['gate-edit', '--owner=devin'], devin(name, dir, 'src/a.js')).stdout.trim(), '', `${name} mapped`);
    assert.equal(last(asdd(dir, ['gate-edit', '--owner=devin'], devin(name, dir, 'src/z.js')).stdout).hookSpecificOutput.permissionDecision, 'deny', name);
  }
  const boot = JSON.parse(asdd(dir, ['boot', '--owner=devin'], devin('SessionStart.json', dir)).stdout);
  assert.match(boot.hookSpecificOutput.additionalContext, /^ASDD boot summary/, 'Devin drops plain stdout (live capture)');
  // Claude Code's copies, which Devin also runs: one answer per event.
  assert.deepEqual(JSON.parse(asdd(dir, ['verify', '--owner=claude'], devin('Stop.json', dir)).stdout), {});
  assert.equal(asdd(dir, ['boot', '--owner=claude'], devin('SessionStart.json', dir)).stdout, '');
  assert.deepEqual(spans(dir, 'command-gate').map((s) => s.runtime), ['devin']);
  assert.deepEqual(spans(dir, 'edit-gate').map((s) => [s.runtime, s.attributes.verdict]), [['devin', 'deny'], ['devin', 'deny']]);
  assert.equal(spans(dir, 'verify-on-stop').length, 0, 'the stepped-aside copy writes no span');
}, { runtimes: 'claude,devin' }));

test('REQ-005: without Devin\'s own hooks installed, Claude Code\'s copy still answers a Devin stop, labeled devin', project((dir) => {
  addSlice(dir, { status: 'passing' });
  const out = last(asdd(dir, ['verify', '--owner=claude'], devin('Stop.json', dir)).stdout);
  assert.equal(out.decision, 'block');
  assert.deepEqual(spans(dir, 'verify-on-stop').map((s) => [s.runtime, s.attributes.outcome]), [['devin', 'block']]);
}, { runtimes: 'claude' }));

// --- REQ-006: Devin agents -----------------------------------------------------------------------------------------

test('REQ-006: renderDevin turns the envelope into a Devin allowlist (exec, run_subagent, mcp_*), never more', () => {
  const tools = (capabilities) => renderDevin({ data: { name: 'x', description: 'X', capabilities }, body: 'body\n' }, '.agents/agents/x.md').match(/^tools: (.*)$/m)[1].split(', ');
  // Read-only researcher: Devin gave it write before (live capture); now read, grep, find_file_by_name, exec only.
  assert.deepEqual(tools({ allow: ['read_file', 'run_command'], deny: ['write_file', 'edit_file'], write_tools: false }), ['Read', 'Grep', 'Glob', 'exec']);
  assert.deepEqual(tools({ allow: ['read_file', 'run_command', 'write_file', 'edit_file'], subagent_tools: true }), ['Read', 'Grep', 'Glob', 'exec', 'Write', 'Edit', 'run_subagent']);
  assert.ok(tools({ allow: ['read_file'], mcp_tools: true }).includes('mcp_call_tool'), 'MCP agents keep an allowlist with Devin MCP tools');
  for (const base of readdirSync(join(KIT_ROOT, '.agents/agents')).filter((f) => /^asdd-.*\.md$/.test(f))) {
    const parsed = parseAgent(readFileSync(join(KIT_ROOT, '.agents/agents', base), 'utf8'));
    const out = renderDevin(parsed, `.agents/agents/${base}`);
    const env = parsed.data.capabilities ?? {};
    if (env.write_tools === false) assert.doesNotMatch(out, /^tools: .*\b(Write|Edit)\b/m, `${base} stays read-only`);
    if (env.subagent_tools !== true) assert.doesNotMatch(out, /run_subagent/, `${base} cannot dispatch`);
  }
});

test('REQ-006: the installer renders .devin/agents as files and the orchestrator runs main-thread in Devin', project((dir) => {
  const file = join(dir, '.devin/agents/asdd-spike-researcher.md');
  assert.ok(!lstatSync(file).isSymbolicLink());
  assert.match(readFileSync(file, 'utf8'), /^tools: Read, Grep, Glob, exec$/m);
  // A sub-agent gets no run_subagent in Devin (live capture): the orchestrator is the main session there.
  assert.match(readFileSync(join(KIT_ROOT, '.agents/agents/asdd-implementation-agent.md'), 'utf8'), /^ {2}devin: main-thread$/m);
}, { runtimes: 'devin' }));

test('REQ-006: in OpenCode the orchestrator is also a primary agent (sub-agents stop at depth 1); every other agent is a sub-agent', () => {
  for (const base of readdirSync(join(KIT_ROOT, '.agents/agents')).filter((f) => /^asdd-.*\.md$/.test(f))) {
    const parsed = parseAgent(readFileSync(join(KIT_ROOT, '.agents/agents', base), 'utf8'));
    const mode = renderOpenCode(parsed, `.agents/agents/${base}`).match(/^mode: (\w+)$/m)[1];
    assert.equal(mode, parsed.data.capabilities?.subagent_tools === true ? 'all' : 'subagent', base);
  }
  assert.match(readFileSync(join(KIT_ROOT, '.agents/agents/asdd-implementation-agent.md'), 'utf8'), /^ {2}opencode: main-thread$/m);
});

test('REQ-007: doctor flags a runtime-local AGENTS.md that hides the kit INIT', () => {
  const dir = mkdtempSync(join(tmpdir(), 'asdd-shadow-'));
  try {
    mkdirSync(join(dir, '.junie'));
    mkdirSync(join(dir, '.kimi-code'));
    writeFileSync(join(dir, '.junie/AGENTS.md'), '# Junie notes\n');
    writeFileSync(join(dir, '.kimi-code/AGENTS.md'), 'Read the root AGENTS.md first.\n');
    writeFileSync(join(dir, 'AGENTS.override.md'), '# local override\n');
    const files = (runtimes) => agentsShadows(dir, runtimes).map((s) => s.file);
    // Codex reads AGENTS.override.md whatever the kit installed; Junie and Kimi only count when installed.
    assert.deepEqual(files([]), ['AGENTS.override.md']);
    assert.deepEqual(files(['junie', 'kimi']), ['.junie/AGENTS.md', 'AGENTS.override.md']);
    writeFileSync(join(dir, '.junie/AGENTS.md'), 'See ../AGENTS.md\n');
    assert.deepEqual(files(['junie', 'kimi']), ['AGENTS.override.md']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
