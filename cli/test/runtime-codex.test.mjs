// runtime-codex: the Codex CLI runtime (proposals CX-1…CX-5, CX-7), on a live capture (cli/test/fixtures/runtimes/codex/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAgent, renderCodex } from '../src/install/agent-frontmatter.mjs';
import { callRuntime, isDevinPayload } from '../src/harness/hook-owner.mjs';
import { patchPaths } from '../src/harness/edit-gate.mjs';
import { codexTrust } from '../src/doctor.mjs';

const KIT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const ASDD = join(KIT_ROOT, 'cli/bin/asdd.mjs');
const FIXTURES = join(KIT_ROOT, 'cli/test/fixtures/runtimes/codex');
const CAPTURED_ROOT = '/path/to/project';

const fixture = (name) => JSON.parse(readFileSync(join(FIXTURES, name), 'utf8'));

/** A captured Codex payload replayed in `root`, with its own session (the Stop guard counts per session). */
function codex(name, root) {
  const payload = JSON.parse(JSON.stringify(fixture(name)).replaceAll(CAPTURED_ROOT, root));
  payload.session_id = randomUUID();
  return payload;
}

/** An apply_patch call adding each of `files`. */
function patch(root, files) {
  const p = codex('PreToolUse-apply_patch-add.json', root);
  p.tool_input.command = ['*** Begin Patch', ...files.flatMap((f) => [`*** Add File: ${f}`, '+x']), '*** End Patch'].join('\n');
  return p;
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

/** A fresh installed project for `runtimes`; `before(dir)` runs before the install. */
function project(fn, { runtimes = 'codex', before } = {}) {
  return async () => {
    const dir = mkdtempSync(join(tmpdir(), 'runtime-codex-'));
    try {
      spawnSync('git', ['init', '-q'], { cwd: dir });
      writeFileSync(join(dir, 'package.json'), '{"name":"app","version":"1.0.0"}\n');
      before?.(dir);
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
const decision = (r) => last(r.stdout).hookSpecificOutput?.permissionDecision ?? 'none';

// --- REQ-001: live fixtures ----------------------------------------------------------------------------------------

test('REQ-001: the Codex fixtures are a sanitized live capture of Claude-shaped payloads, Bash and apply_patch', () => {
  const readme = readFileSync(join(FIXTURES, 'README.md'), 'utf8');
  assert.match(readme, /method:\*\* `live-capture`/);
  assert.match(readme, /codex` 0\.\d+/);
  for (const f of readdirSync(FIXTURES).filter((n) => n.endsWith('.json'))) {
    const text = readFileSync(join(FIXTURES, f), 'utf8');
    assert.doesNotMatch(text, /\/Users\/(?!user\/)|\/private\/|@[\w-]+\.[a-z]+/, f);
    const p = JSON.parse(text);
    assert.ok(p.transcript_path && p.cwd, `${f}: Claude Code's transcript_path and cwd`);
    assert.equal(isDevinPayload(p), false, `${f} is not Devin`);
  }
  assert.equal(fixture('PreToolUse-Bash.json').tool_name, 'Bash');
  assert.equal(fixture('PreToolUse-apply_patch-update.json').tool_name, 'apply_patch');
  assert.equal(fixture('PreToolUse-Bash-subagent.json').agent_type, 'probe', 'subagent calls reach the hooks');
  assert.equal(fixture('Stop-active.json').stop_hook_active, true);
  // Codex never runs .claude/settings.json, so a codex owner keeps its Claude-shaped call.
  assert.equal(callRuntime('claude', 'codex', fixture('Stop.json')), 'codex');
});

// --- REQ-002: install --runtime=codex ------------------------------------------------------------------------------

/** client-ci-seeds REQ-004: the MCP block and projection exist only for a project that declares a server. */
function withProjectMcp(dir) {
  mkdirSync(join(dir, '.agents/mcp'), { recursive: true });
  writeFileSync(join(dir, '.agents/mcp/mcp.json'), '{"mcpServers":{"app":{"command":"app-mcp"}}}\n');
}

test('client-ci-seeds REQ-004: without project MCP servers, no .codex/config.toml and no projection', project((dir) => {
  assert.ok(!existsSync(join(dir, '.codex/config.toml')));
  assert.ok(!existsSync(join(dir, '.agents/mcp')));
  assert.ok(existsSync(join(dir, '.codex/hooks.json')), 'the hooks do not depend on MCP');
}));

test('REQ-002: install writes .codex/config.toml with only the MCP block, mcp.codex.toml without OpenCode, and TOML agents', project((dir) => {
  const config = readFileSync(join(dir, '.codex/config.toml'), 'utf8');
  assert.match(config, /# --- MCP \(projected from \.agents\/mcp\/mcp\.json[\s\S]*# --- end MCP ---/);
  assert.doesNotMatch(config, /sandbox_mode|approval_policy|^model\s*=/m, 'sandbox, approvals and model stay the project\'s');
  assert.ok(existsSync(join(dir, '.agents/mcp/mcp.codex.toml')));
  assert.ok(!existsSync(join(dir, '.opencode')) && !existsSync(join(dir, '.codex/skills')), 'no OpenCode, no skills link');
  const agents = readdirSync(join(dir, '.codex/agents')).sort();
  const canonical = readdirSync(join(dir, '.agents/agents')).filter((f) => /^asdd-.*\.md$/.test(f)).map((f) => f.replace(/\.md$/, '.toml')).sort();
  assert.deepEqual(agents, canonical, 'exactly the asdd-* agents, never README or _runtime-template');
  const qa = readFileSync(join(dir, '.codex/agents/asdd-qa-agent.toml'), 'utf8');
  assert.match(qa, /^name = "asdd-qa-agent"$/m);
  assert.match(qa, /^developer_instructions = '''\nTool envelope \(from \.agents\/agents\/asdd-qa-agent\.md; Codex does not enforce it/m);
  assert.doesNotMatch(qa, /sandbox_mode/, 'a live run showed Codex does not enforce it');
}, { before: withProjectMcp }));

test('REQ-002: an existing .codex/config.toml keeps everything outside the MCP block, and uninstall takes only the block', project((dir) => {
  const file = join(dir, '.codex/config.toml');
  const text = readFileSync(file, 'utf8');
  assert.match(text, /^model = "my-model"$/m);
  assert.match(text, /\[mcp_servers\.mine\]\ncommand = "mine"/);
  assert.equal((text.match(/# --- end MCP ---/g) ?? []).length, 1);
  ok(dir, 'install', '.', '--runtime=codex', '--no-interactive', '--skip-deps');
  assert.equal(readFileSync(file, 'utf8'), text, 'a re-install is idempotent');
  ok(dir, 'uninstall', '.');
  assert.equal(readFileSync(file, 'utf8'), 'model = "my-model"\n\n[mcp_servers.mine]\ncommand = "mine"\n');
  assert.ok(!existsSync(join(dir, '.codex/agents/asdd-qa-agent.toml')), 'rendered agents go');
}, {
  before: (dir) => {
    withProjectMcp(dir);
    mkdirSync(join(dir, '.codex'));
    writeFileSync(join(dir, '.codex/config.toml'), 'model = "my-model"\n\n[mcp_servers.mine]\ncommand = "mine"\n');
  },
}));

test('REQ-002: the kit hooks go to .codex/hooks.json with Codex matchers, merge once, and uninstall keeps the project\'s', project((dir) => {
  const file = join(dir, '.codex/hooks.json');
  const { hooks } = JSON.parse(readFileSync(file, 'utf8'));
  assert.match(hooks.SessionStart[0].hooks[0].command, /boot --owner=codex 2>\/dev\/null; exit 0$/);
  assert.deepEqual(hooks.PreToolUse.map((e) => [e.matcher, e.hooks[0].command.match(/(gate-edit|gate) --owner=codex/)[1]]), [
    ['Bash', 'gate'],
    ['apply_patch|Edit|Write', 'gate-edit'],
  ]);
  assert.match(hooks.Stop[0].hooks[0].command, /verify --owner=codex/);
  assert.equal(hooks.SubagentStop, undefined, 'the gates already fire inside subagents (live capture)');
  hooks.PreToolUse.unshift({ matcher: 'Bash', hooks: [{ type: 'command', command: './mine.sh' }] });
  writeFileSync(file, JSON.stringify({ hooks }));
  ok(dir, 'install', '.', '--runtime=codex', '--no-interactive', '--skip-deps');
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).hooks.PreToolUse.length, 3);
  ok(dir, 'uninstall', '.');
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), { hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: './mine.sh' }] }] } });
}));

test('REQ-002: a project that declares [hooks] in .codex/config.toml gets no hooks.json', project((dir) => {
  assert.ok(!existsSync(join(dir, '.codex/hooks.json')));
}, {
  before: (dir) => {
    mkdirSync(join(dir, '.codex'));
    writeFileSync(join(dir, '.codex/config.toml'), '[[hooks.Stop]]\nhooks = [{ type = "command", command = "./mine.sh" }]\n');
  },
}));

test('REQ-002: renderCodex writes valid TOML strings for any agent body and never grants more than the envelope', () => {
  const out = renderCodex({ data: { name: 'x', description: 'say "hi"', capabilities: { allow: ['read_file'] } }, body: "a '''quoted''' \\d body\n" }, '.agents/agents/x.md');
  assert.match(out, /^description = "say \\"hi\\""$/m);
  assert.match(out, /^developer_instructions = """\n[\s\S]*a '''quoted''' \\\\d body\n"""$/m, 'falls back to an escaped basic string');
  for (const base of readdirSync(join(KIT_ROOT, '.agents/agents')).filter((f) => /^asdd-.*\.md$/.test(f))) {
    const parsed = parseAgent(readFileSync(join(KIT_ROOT, '.agents/agents', base), 'utf8'));
    const envelope = renderCodex(parsed, `.agents/agents/${base}`).match(/^Tool envelope .*: (.*)\.$/m)[1];
    if (parsed.data.capabilities?.write_tools === false) assert.doesNotMatch(envelope, /\b(Write|Edit)\b/, base);
    if (parsed.data.capabilities?.subagent_tools !== true) assert.doesNotMatch(envelope, /\bAgent\b/, base);
  }
  assert.match(readFileSync(join(KIT_ROOT, '.agents/agents/asdd-implementation-agent.md'), 'utf8'), /^ {2}codex: main-thread$/m);
});

// --- REQ-003: captured calls through the kit hooks -----------------------------------------------------------------

test('REQ-003: patchPaths lists every file an apply_patch adds, updates, deletes or moves', () => {
  assert.deepEqual(patchPaths(fixture('PreToolUse-apply_patch-update.json').tool_input.command), ['src/b.txt']);
  const text = '*** Begin Patch\n*** Add File: a.js\n+x\n*** Update File: b.js\n*** Move to: c.js\n@@\n-x\n+y\n*** Delete File: d.js\n*** End Patch';
  assert.deepEqual(patchPaths(text), ['a.js', 'b.js', 'c.js', 'd.js']);
  assert.deepEqual(patchPaths(undefined), []);
});

test('REQ-003: captured Codex shell and patch calls are gated and labeled codex, subagents included', project((dir) => {
  addSlice(dir, { drift: { edit_gate: 'enforce' } });
  for (const name of ['PreToolUse-Bash.json', 'PreToolUse-Bash-subagent.json']) {
    const call = codex(name, dir);
    call.tool_input.command = 'touch probe.txt';
    assert.equal(decision(asdd(dir, ['gate', '--owner=codex'], call, { HARNESS_GATE_MODE: 'readonly' })), 'deny', name);
  }
  assert.equal(asdd(dir, ['gate-edit', '--owner=codex'], patch(dir, ['src/a.js'])).stdout.trim(), '', 'mapped');
  assert.equal(decision(asdd(dir, ['gate-edit', '--owner=codex'], patch(dir, ['src/z.js']))), 'deny');
  assert.equal(decision(asdd(dir, ['gate-edit', '--owner=codex'], patch(dir, ['src/a.js', 'src/z.js']))), 'deny', 'one unmapped file denies the patch');
  // Patch paths are relative to the session cwd, which may sit below the root.
  mkdirSync(join(dir, 'src'), { recursive: true });
  const below = patch(dir, ['a.js']);
  below.cwd = join(dir, 'src');
  assert.equal(asdd(dir, ['gate-edit', '--owner=codex'], below).stdout.trim(), '', 'src/a.js from src/');
  assert.deepEqual(spans(dir, 'command-gate').map((s) => s.runtime), ['codex', 'codex']);
  assert.deepEqual(spans(dir, 'edit-gate').map((s) => [s.runtime, s.attributes.verdict]), [['codex', 'deny'], ['codex', 'deny']]);
}, { runtimes: 'claude,codex' }));

test('REQ-003: an allowed Codex shell call answers {} (Codex marks permissionDecision "allow" as a failed hook)', project((dir) => {
  const call = codex('PreToolUse-Bash.json', dir);
  call.tool_input.command = 'git status';
  assert.deepEqual(JSON.parse(asdd(dir, ['gate', '--owner=codex'], call).stdout), {});
  assert.equal(JSON.parse(asdd(dir, ['gate', '--owner=claude'], call).stdout).hookSpecificOutput.permissionDecision, 'allow', 'Claude Code keeps its allow');
}));

test('REQ-003: Verify-on-Stop blocks a failing Codex stop and lets the continued stop (stop_hook_active) through', project((dir) => {
  addSlice(dir, { status: 'passing' }); // passing with no verification/evidence: asdd check FAILs
  assert.equal(last(asdd(dir, ['verify', '--owner=codex'], codex('Stop.json', dir)).stdout).decision, 'block');
  assert.notEqual(last(asdd(dir, ['verify', '--owner=codex'], codex('Stop-active.json', dir)).stdout).decision, 'block');
  assert.deepEqual(spans(dir, 'verify-on-stop').map((s) => [s.runtime, s.attributes.outcome]), [['codex', 'block'], ['codex', 'guard-skip']]);
}));

test('REQ-003: boot answers Codex SessionStart with the plain-text summary (Codex reads stdout as context)', project((dir) => {
  const r = asdd(dir, ['boot', '--owner=codex'], codex('SessionStart.json', dir));
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^ASDD boot summary/);
}));

// --- REQ-004: doctor -----------------------------------------------------------------------------------------------

test('REQ-004: doctor reads Codex trust and per-hook approval from CODEX_HOME and never writes it', () => {
  const home = mkdtempSync(join(tmpdir(), 'codex-home-'));
  const dir = mkdtempSync(join(tmpdir(), 'codex-app-'));
  try {
    const env = { CODEX_HOME: home };
    const kit = (verb) => ({ hooks: [{ type: 'command', command: `asdd ${verb} --owner=codex` }] });
    mkdirSync(join(dir, '.codex'));
    writeFileSync(join(dir, '.codex/hooks.json'), JSON.stringify({ hooks: { PreToolUse: [{ hooks: [{ type: 'command', command: './mine.sh' }] }, kit('gate')], Stop: [kit('verify')] } }));
    assert.deepEqual(codexTrust(dir, env), { trusted: false, hooksApproved: false, unapproved: ['pre_tool_use:1:0', 'stop:0:0'] }, 'no config');
    const project = (level) => `[projects."${dir}"]\ntrust_level = "${level}"\n`;
    const approved = (key) => `\n[hooks.state."${dir}/.codex/hooks.json:${key}"]\ntrusted_hash = "sha256:x"\n`;
    writeFileSync(join(home, 'config.toml'), `[projects."/other"]\ntrust_level = "trusted"\n\n${project('untrusted')}`);
    assert.equal(codexTrust(dir, env).trusted, false, 'another project, or untrusted');
    // The project's own hook approved, the kit's not: still unapproved.
    writeFileSync(join(home, 'config.toml'), `${project('trusted')}${approved('pre_tool_use:0:0')}${approved('stop:0:0')}`);
    assert.deepEqual(codexTrust(dir, env), { trusted: true, hooksApproved: false, unapproved: ['pre_tool_use:1:0'] });
    writeFileSync(join(home, 'config.toml'), `${project('trusted')}${approved('pre_tool_use:1:0')}${approved('stop:0:0')}`);
    const before = readFileSync(join(home, 'config.toml'), 'utf8');
    assert.deepEqual(codexTrust(dir, env), { trusted: true, hooksApproved: true, unapproved: [] });
    assert.equal(readFileSync(join(home, 'config.toml'), 'utf8'), before);
  } finally {
    rmSync(home, { recursive: true, force: true });
    rmSync(dir, { recursive: true, force: true });
  }
});

test('REQ-004: doctor warns that an untrusted Codex project ignores .codex/, and counts Codex as a verify-hook runtime', project((dir) => {
  const home = mkdtempSync(join(tmpdir(), 'codex-home-'));
  try {
    const r = spawnSync(process.execPath, [ASDD, 'doctor', '.', '--json'], { cwd: dir, encoding: 'utf8', env: { ...process.env, CODEX_HOME: home } });
    const checks = JSON.parse(r.stdout).checks;
    const trust = checks.find((c) => c.id === 'codex-trust');
    assert.equal(trust.level, 'warn');
    assert.match(trust.detail, /does not trust this project/);
    assert.doesNotMatch(checks.find((c) => c.id === 'ci-gate').detail, /nothing checks this project automatically/);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}));
