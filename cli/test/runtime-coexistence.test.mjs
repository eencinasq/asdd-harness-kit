// runtime-coexistence: one runtime or all seven in one project behave the same.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { claudeTools, envelope, parseAgent, renderClaude, renderCursor, renderOpenCode } from '../src/install/agent-frontmatter.mjs';
import { runHook } from '../src/harness/command-gate.mjs';

const KIT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

/** Runs one gate hook call in a throwaway project; returns { out, state }. */
async function gate(payload) {
  const root = mkdtempSync(join(tmpdir(), 'coexist-gate-'));
  try {
    mkdirSync(join(root, '.harness'), { recursive: true });
    let out = '';
    const state = {};
    await runHook({ readInput: () => payload, write: (line) => { out += line; }, root, state });
    return { out: JSON.parse(out), state };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const SHAPES = {
  claude: (command) => ({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command } }),
  cursorShell: (command) => ({ hook_event_name: 'beforeShellExecution', command }),
  cursorPreToolUse: (command) => ({ hook_event_name: 'preToolUse', tool_name: 'Shell', tool_input: { command } }),
};

/** allow | deny, whatever field the payload's runtime reads. */
const decision = (out) => out.hookSpecificOutput?.permissionDecision ?? out.permission;

test('REQ-002: the gate gives the same decision for a command in every payload shape it accepts', async () => {
  for (const command of ['rm -rf /', 'git push --force origin main', 'git status', 'npm test']) {
    const decisions = {};
    for (const [shape, build] of Object.entries(SHAPES)) decisions[shape] = decision((await gate(build(command))).out);
    assert.equal(new Set(Object.values(decisions)).size, 1, `${command}: ${JSON.stringify(decisions)}`);
  }
});

test('REQ-003: a camelCase preToolUse deny carries both verdict shapes and exit code 2', async () => {
  const { out, state } = await gate(SHAPES.cursorPreToolUse('rm -rf /'));
  assert.equal(out.permission, 'deny');
  assert.equal(out.hookSpecificOutput.permissionDecision, 'deny');
  assert.match(out.user_message, /command gate/);
  assert.equal(state.exitCode, 2);
});

test('REQ-003: an allowed camelCase preToolUse exits 0', async () => {
  const { out, state } = await gate(SHAPES.cursorPreToolUse('git status'));
  assert.equal(out.permission, 'allow');
  assert.equal(state.exitCode ?? 0, 0);
});

test('REQ-003: Claude and beforeShellExecution verdicts keep their shape and exit 0 on deny', async () => {
  const claude = await gate(SHAPES.claude('rm -rf /'));
  assert.deepEqual(Object.keys(claude.out), ['hookSpecificOutput']);
  assert.equal(claude.state.exitCode ?? 0, 0);
  const cursor = await gate(SHAPES.cursorShell('rm -rf /'));
  assert.equal(cursor.out.hookSpecificOutput, undefined);
  assert.equal(cursor.state.exitCode ?? 0, 0);
});

/** Every agent the kit ships, parsed from its canonical source. */
function shippedAgents() {
  const dir = join(KIT_ROOT, 'cli/agents');
  return readdirSync(dir)
    .filter((f) => /^asdd-.*\.md$/.test(f))
    .map((f) => ({ file: f, parsed: parseAgent(readFileSync(join(dir, f), 'utf8')) }));
}

const CLAUDE_FOR = { read_file: ['Read', 'Grep', 'Glob'], run_command: ['Bash'], write_file: ['Write'], edit_file: ['Edit'] };

test('REQ-004: no rendered runtime grants a shipped agent a tool its capabilities deny', () => {
  const agents = shippedAgents();
  assert.ok(agents.length >= 13, `${agents.length} agents`);
  for (const { file, parsed } of agents) {
    const env = envelope(parsed.data);
    const allowed = new Set([...env.allow].flatMap((a) => CLAUDE_FOR[a] ?? []));
    if (env.subagents) allowed.add('Agent');

    const claude = renderClaude(parsed, file);
    const listed = claude.match(/^tools: (.*)$/m)?.[1].split(', ');
    if (listed) for (const t of listed) assert.ok(allowed.has(t), `${file}: Claude tools grant ${t}`);
    else {
      const denied = new Set(claude.match(/^disallowedTools: (.*)$/m)?.[1].split(', ') ?? []);
      for (const t of ['Write', 'Edit', 'Agent']) if (!allowed.has(t)) assert.ok(denied.has(t), `${file}: Claude MCP agent may use ${t}`);
    }
    assert.deepEqual(claudeTools(env).includes('Agent'), env.subagents, `${file}: Agent tool`);

    assert.equal(/^readonly: true$/m.test(renderCursor(parsed, file)), !env.write, `${file}: Cursor readonly`);

    const oc = renderOpenCode(parsed, file);
    const editAllowed = env.allow.has('write_file') || env.allow.has('edit_file');
    if (!editAllowed || env.writePaths.length) assert.match(oc, /- action: edit\n {4}resource: "\*"\n {4}effect: deny/, `${file}: OpenCode edits`);
    assert.equal(/- action: subagent\n {4}resource: "\*"\n {4}effect: deny/.test(oc), !env.subagents, `${file}: OpenCode sub-agents`);
  }
});

test('REQ-005: the Cursor steering rule is always applied and does not restate the INIT sequence', () => {
  const rule = readFileSync(join(KIT_ROOT, 'cli/runtimes/cursor/asdd-steering.mdc'), 'utf8');
  assert.match(rule.split('\n---')[0], /^alwaysApply: true$/m);
  const init = readFileSync(join(KIT_ROOT, 'cli/AGENTS.md'), 'utf8');
  const section = init.split(/^## INIT.*$/m)[1]?.split(/^## /m)[0] ?? '';
  const steps = (section.match(/^\d\. .+$/gm) ?? []).map((line) => line.slice(3, 43));
  assert.ok(steps.length >= 4, 'AGENTS.md INIT steps');
  for (const step of steps) assert.ok(!rule.includes(step), `asdd-steering.mdc restates INIT: ${step}`);
  assert.match(rule, /strict boot order lives only in `AGENTS\.md`/);
});
