// runtime-boot-dispatch: CLAUDE.md imports AGENTS.md, the orchestrator declares its dispatch mode per runtime, and
// doctor names a project nothing checks automatically.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checks } from '../src/doctor.mjs';
import { parseAgent } from '../src/install/agent-frontmatter.mjs';
import { RUNTIMES } from '../src/install/options.mjs';
import { orchestratorLines } from '../src/harness/harness-status.mjs';
import { mkdirSync } from 'node:fs';

const KIT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const ASDD = join(KIT_ROOT, 'cli/bin/asdd.mjs');
const LEGACY = 'Follow [`AGENTS.md`](AGENTS.md) (ASDD + Harness INIT, SoT under `.harness/`).';

function asdd(cwd, ...args) {
  const r = spawnSync(process.execPath, [ASDD, ...args], { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, `asdd ${args.join(' ')}\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
}

/** A fresh project; `seed` runs before the install. */
function project(fn, { runtimes = 'claude', seed } = {}) {
  return () => {
    const dir = mkdtempSync(join(tmpdir(), 'boot-dispatch-'));
    try {
      spawnSync('git', ['init', '-q'], { cwd: dir });
      writeFileSync(join(dir, 'package.json'), '{"name":"app","version":"1.0.0"}\n');
      seed?.(dir);
      asdd(dir, 'install', '.', `--runtime=${runtimes}`, '--no-interactive', '--skip-deps');
      fn(dir);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
}

const claudeMd = (dir) => readFileSync(join(dir, 'CLAUDE.md'), 'utf8');
const check = (dir, name) => checks(dir).find((c) => c.id === name);

test('REQ-001: the installer writes a CLAUDE.md that imports AGENTS.md and keeps the plain-text line', project((dir) => {
  const lines = claudeMd(dir).split('\n');
  assert.equal(lines[0], '@AGENTS.md');
  assert.ok(lines.includes(LEGACY), 'the plain-text line other runtimes read');
}));

test('REQ-002: an exact legacy one-liner is upgraded', project((dir) => {
  assert.equal(claudeMd(dir).split('\n')[0], '@AGENTS.md');
}, { seed: (dir) => writeFileSync(join(dir, 'CLAUDE.md'), `${LEGACY}\n`) }));

test('REQ-002: a project CLAUDE.md is kept as it is', project((dir) => {
  assert.equal(claudeMd(dir), '# Our rules\n');
}, { seed: (dir) => writeFileSync(join(dir, 'CLAUDE.md'), '# Our rules\n') }));

test('REQ-002: uninstall removes the kit CLAUDE.md', project((dir) => {
  asdd(dir, 'uninstall', '.');
  assert.equal(existsSync(join(dir, 'CLAUDE.md')), false);
}));

test('REQ-003: doctor warns when Claude Code is installed and CLAUDE.md does not import AGENTS.md', project((dir) => {
  assert.equal(check(dir, 'claude-md').level, 'warn');
  assert.match(check(dir, 'claude-md').detail, /@AGENTS\.md/);
}, { seed: (dir) => writeFileSync(join(dir, 'CLAUDE.md'), '# Our rules\n') }));

test('REQ-003: doctor is ok with the kit CLAUDE.md and silent without Claude Code', () => {
  project((dir) => assert.equal(check(dir, 'claude-md').level, 'ok'))();
  project((dir) => assert.equal(check(dir, 'claude-md'), undefined), {
    runtimes: 'cursor',
    seed: (dir) => writeFileSync(join(dir, 'CLAUDE.md'), '# Our rules\n'),
  })();
});

const ORCHESTRATOR = join(KIT_ROOT, 'cli/agents/asdd-implementation-agent.md');

test('REQ-004: the shipped orchestrator declares a dispatch mode for every runtime', () => {
  const { data } = parseAgent(readFileSync(ORCHESTRATOR, 'utf8'));
  assert.deepEqual(Object.keys(data.dispatch).sort(), [...RUNTIMES].sort());
  assert.equal(data.dispatch.claude, 'main-thread');
  assert.equal(data.dispatch.cursor, 'nested');
});

test('REQ-006: the orchestrator returns a dispatch plan when it has no sub-agent tool', () => {
  const body = readFileSync(ORCHESTRATOR, 'utf8');
  assert.match(body, /no sub-agent tool[^\n]*dispatch plan/i);
  assert.match(body, /dispatch plan[^\n]*(never|not) edit/i);
});

/** A project with an orchestrator, the given installed runtimes, and one slice per phase. */
function statusProject(runtimes, phases) {
  const dir = mkdtempSync(join(tmpdir(), 'boot-status-'));
  const write = (rel, text) => {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), text);
  };
  write('.agents/agents/asdd-implementation-agent.md', readFileSync(ORCHESTRATOR, 'utf8'));
  write('.harness/config/project.json', JSON.stringify({ runtimes }));
  write('.harness/state/registry.json', JSON.stringify({ slices: phases.map((phase, i) => ({ slice_id: `s${i}`, phase, status: 'in_progress' })) }));
  return dir;
}

test('REQ-005: status lists how the orchestrator runs in each installed runtime while a slice is in implementation', () => {
  const dir = statusProject(['claude', 'cursor', 'kimi'], ['implementation']);
  try {
    const text = orchestratorLines(dir).join('\n');
    assert.match(text, /claude\s+main-thread\s+.*claude --agent asdd-implementation-agent/);
    assert.match(text, /cursor\s+nested/);
    assert.match(text, /kimi\s+unverified/);
    assert.doesNotMatch(text, /opencode|devin|junie|kiro/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('REQ-005: status says nothing about the orchestrator when no slice is in implementation', () => {
  const dir = statusProject(['claude'], ['spec', 'qa']);
  try {
    assert.deepEqual(orchestratorLines(dir), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('REQ-007: without CI and without a runtime verify hook, ci-gate says nothing checks the project', () => {
  project((dir) => {
    const c = check(dir, 'ci-gate');
    assert.equal(c.level, 'warn');
    assert.match(c.detail, /nothing checks this project automatically/);
  }, { runtimes: 'junie' })();
  project((dir) => {
    const c = check(dir, 'ci-gate');
    assert.equal(c.level, 'warn');
    assert.doesNotMatch(c.detail, /nothing checks this project automatically/);
  }, { runtimes: 'claude' })();
});
