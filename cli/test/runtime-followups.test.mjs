// runtime-followups: coexistence X-4 for the renderers added after runtime-coexistence REQ-004 (Kiro, Devin, Codex).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { envelope, parseAgent, RENDERERS, renderCodex, renderDevin, renderKiro } from '../src/install/agent-frontmatter.mjs';
import { OWN_HOOKS } from '../src/harness/hook-owner.mjs';

const KIT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

/** Every agent the kit ships, parsed from its canonical source. */
function shippedAgents() {
  const dir = join(KIT_ROOT, 'cli/agents');
  return readdirSync(dir)
    .filter((f) => /^asdd-.*\.md$/.test(f))
    .map((f) => ({ file: f, parsed: parseAgent(readFileSync(join(dir, f), 'utf8')) }));
}

// What each canonical capability may become per runtime. Written out here, not taken from the renderer, so a renderer
// that widens its own map fails this test.
const CLAUDE_FOR = { read_file: ['Read', 'Grep', 'Glob'], run_command: ['Bash'], write_file: ['Write'], edit_file: ['Edit'] };
const KIRO_FOR = { read_file: ['read'], run_command: ['shell'], write_file: ['write'], edit_file: ['write'] };
const KIRO_CAPABILITY = { read: 'fs_read', shell: 'shell', write: 'fs_write', invoke_sub_agent: 'subagent' };
const DEVIN_FOR = { read_file: ['Read', 'Grep', 'Glob'], run_command: ['exec'], write_file: ['Write'], edit_file: ['Edit'] };
const DEVIN_MCP = ['mcp_call_tool', 'mcp_list_servers', 'mcp_list_tools', 'mcp_read_resource'];

const allowedBy = (env, map) => new Set([...env.allow].flatMap((a) => map[a] ?? []));

test('REQ-001: no Kiro agent is granted a tool, a permission or MCP its capabilities deny', () => {
  for (const { file, parsed } of shippedAgents()) {
    const env = envelope(parsed.data);
    const agent = JSON.parse(renderKiro(parsed, `.agents/agents/${file}`));
    const allowed = allowedBy(env, KIRO_FOR);
    if (env.subagents) allowed.add('invoke_sub_agent');
    for (const t of agent.tools) assert.ok(allowed.has(t), `${file}: Kiro tool ${t}`);
    assert.equal(agent.tools.includes('invoke_sub_agent'), env.subagents, `${file}: Kiro sub-agents`);

    const capabilities = new Set([...allowed].map((t) => KIRO_CAPABILITY[t]).filter(Boolean));
    capabilities.add('skill');
    for (const rule of agent.permissions.rules) {
      assert.equal(rule.effect, 'allow', `${file}: Kiro rule effect`);
      assert.ok(capabilities.has(rule.capability), `${file}: Kiro permission ${rule.capability}`);
      if (rule.capability === 'fs_write' && env.writePaths.length) {
        assert.deepEqual(rule.match, env.writePaths.map((p) => `./${p}`), `${file}: Kiro writes outside write_paths`);
      }
    }
    assert.equal(agent.includeMcpJson === true, env.mcp, `${file}: Kiro MCP`);
    assert.equal(agent.permissions.rules.some((r) => r.capability === 'subagent'), env.subagents, `${file}: Kiro subagent permission`);
  }
});

test('REQ-001: no Devin agent is granted a tool or MCP its capabilities deny', () => {
  for (const { file, parsed } of shippedAgents()) {
    const env = envelope(parsed.data);
    const tools = renderDevin(parsed, file).match(/^tools: (.*)$/m)?.[1].split(', ') ?? [];
    const allowed = allowedBy(env, DEVIN_FOR);
    if (env.subagents) allowed.add('run_subagent');
    if (env.mcp) for (const t of DEVIN_MCP) allowed.add(t);
    assert.ok(tools.length, `${file}: Devin needs an allowlist (no list means every tool)`);
    for (const t of tools) assert.ok(allowed.has(t), `${file}: Devin tool ${t}`);
    assert.equal(tools.includes('run_subagent'), env.subagents, `${file}: Devin sub-agents`);
  }
});

test('REQ-001: the Codex envelope note names no tool the capabilities deny', () => {
  for (const { file, parsed } of shippedAgents()) {
    const env = envelope(parsed.data);
    const toml = renderCodex(parsed, file);
    const listed = toml.match(/Codex does not enforce it, so keep to it\): (.*)\.\n/)?.[1].split(', ');
    assert.ok(listed, `${file}: Codex envelope note`);
    const allowed = allowedBy(env, CLAUDE_FOR);
    if (env.subagents) allowed.add('Agent');
    if (env.mcp) allowed.add('MCP tools');
    for (const t of listed) assert.ok(t === 'none' || allowed.has(t), `${file}: Codex note grants ${t}`);
    assert.equal(listed.includes('Agent'), env.subagents, `${file}: Codex sub-agents`);
  }
});

test('REQ-001: every rendering runtime is covered by a conformance test', () => {
  // runtime-coexistence REQ-004 covers claude, cursor and opencode; this file covers kiro, devin and codex. A new entry
  // in RENDERERS must add its own check here.
  assert.deepEqual(Object.keys(RENDERERS).sort(), ['claude', 'codex', 'cursor', 'devin', 'opencode']);
});

// --- REQ-005: OpenCode boot through the plugin's session context hook ----------------------------------------------

const ASDD = join(KIT_ROOT, 'cli/bin/asdd.mjs');
const CONTEXT = JSON.parse(readFileSync(join(KIT_ROOT, 'cli/test/fixtures/runtimes/opencode/session.context.json'), 'utf8'));

/** An installed OpenCode project with the project's own asdd (`npm i -D`), removed afterwards. */
function opencodeProject(fn) {
  return async () => {
    const dir = mkdtempSync(join(tmpdir(), 'runtime-followups-'));
    try {
      spawnSync('git', ['init', '-q'], { cwd: dir });
      writeFileSync(join(dir, 'package.json'), '{"name":"app","version":"1.0.0"}\n');
      const r = spawnSync(process.execPath, [ASDD, 'install', '.', '--runtime=opencode', '--no-interactive', '--skip-deps'], { cwd: dir, encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr);
      mkdirSync(join(dir, 'node_modules/.bin'), { recursive: true });
      symlinkSync(ASDD, join(dir, 'node_modules/.bin/asdd'));
      await fn(dir);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
}

/** The installed plugin on a fake OpenCode 2 context: its hooks by name. */
async function plugin(dir) {
  const hooks = {};
  const sessions = { ses_child: { id: 'ses_child', parentID: 'ses_root' } };
  const ctx = {
    location: { directory: dir },
    tool: { hook: async (name, fn) => ((hooks[name] = fn), { dispose: async () => {} }) },
    session: {
      hook: async (name, fn) => ((hooks[name] = fn), { dispose: async () => {} }),
      get: async ({ sessionID }) => sessions[sessionID] ?? { id: sessionID },
      synthetic: async () => {},
    },
  };
  const mod = await import(`${pathToFileURL(join(dir, '.opencode/plugins/asdd.js')).href}?${randomUUID()}`);
  await mod.default.setup(ctx);
  return hooks;
}

const contextEvent = (sessionID) => ({ ...structuredClone(CONTEXT), sessionID });

test('REQ-005: OpenCode owns the boot hook, and the captured context event carries text system parts', () => {
  assert.ok(OWN_HOOKS.opencode.includes('boot'));
  assert.ok(Array.isArray(CONTEXT.system) && CONTEXT.system.length > 0);
  for (const part of CONTEXT.system) assert.equal(part.type, 'text');
});

test('REQ-005: a root session gets the boot summary as one more system part on every call, from one asdd boot', opencodeProject(async (dir) => {
  const hooks = await plugin(dir);
  const sessionID = `ses_${randomUUID()}`;
  const first = contextEvent(sessionID);
  await hooks.context(first);
  assert.equal(first.system.length, CONTEXT.system.length + 1);
  const added = first.system.at(-1);
  assert.equal(added.type, 'text');
  assert.match(added.text, /\S/);
  for (const [i, part] of CONTEXT.system.entries()) assert.deepEqual(first.system[i], part, 'existing parts unchanged');

  unlinkSync(join(dir, 'node_modules/.bin/asdd')); // a second asdd boot would now find nothing
  const saved = process.env.PATH;
  process.env.PATH = '/nonexistent';
  try {
    const second = contextEvent(sessionID);
    await hooks.context(second);
    assert.deepEqual(second.system.at(-1), added, 'the same summary, without running asdd boot again');
  } finally {
    process.env.PATH = saved;
  }
}));

test('REQ-005: a subagent session gets no boot part, and without asdd nothing is added and nothing throws', opencodeProject(async (dir) => {
  const hooks = await plugin(dir);
  const child = contextEvent('ses_child');
  await hooks.context(child);
  assert.equal(child.system.length, CONTEXT.system.length);

  unlinkSync(join(dir, 'node_modules/.bin/asdd'));
  const saved = process.env.PATH;
  process.env.PATH = '/nonexistent';
  try {
    const root = contextEvent(`ses_${randomUUID()}`);
    await hooks.context(root);
    assert.equal(root.system.length, CONTEXT.system.length);
    await hooks.context({ sessionID: 'ses_x' }); // no system array: ignored
  } finally {
    process.env.PATH = saved;
  }
}));
