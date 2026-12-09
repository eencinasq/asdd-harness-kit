import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  BASELINE_SLICES,
  DEFAULT_METHOD,
  DEFAULT_OUT,
  MEASURE_METHODS,
  renderReport,
  reportMatches,
  checkMeasurement,
  BOOT_SCOPE_ALWAYS,
  BOOT_SCOPE_MIN_REDUCTION,
  BOOT_SCOPE_STEERING,
  bootScopeRow,
  checkAppendixA,
  tagScopedSet,
  SLICE_MODE_PROFILES,
  isReferenceRead,
  measure,
  parseReport,
  resolveBeforeSet,
  run,
  writeMeasurement,
  writeReport,
} from './measure-boot-context.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const HEAD = git(ROOT, 'rev-parse', 'HEAD').trim();

test('context-pack-adoption TASK-008 qa before set for context-pack follows Appendix A', () => {
  // Hand-written from Appendix A qa row + `git show 6783123:cli/agents/asdd-qa-agent.md`:
  // AGENTS.md; quality-gates.md + quality-gates.project.md; domain-layer.md + binding
  // (project.json bindings.domain_layer); requirements/design/tasks (P);
  // spec-coverage-report.md (W, present for context-pack). Source, tests, working tree excluded.
  const expected = [
    '.harness/specs/context-pack/design.md',
    '.harness/specs/context-pack/requirements.md',
    '.harness/specs/context-pack/spec-coverage-report.md',
    '.harness/specs/context-pack/tasks.md',
    '.harness/steering/domain-layer.md',
    '.harness/steering/domain-layer.project.md',
    '.harness/steering/quality-gates.md',
    '.harness/steering/quality-gates.project.md',
    'AGENTS.md',
  ];
  assert.deepEqual(resolveBeforeSet(ROOT, 'context-pack', 'asdd-qa-agent'), expected);
});

test('context-pack-adoption TASK-008 lite before set for context-pack follows Appendix A', () => {
  // Appendix A lite row: spec.md is absent for context-pack (W, when present) so it is not counted.
  const expected = [
    '.harness/specs/context-pack/design.md',
    '.harness/specs/context-pack/intent.md',
    '.harness/specs/context-pack/tasks.md',
    '.harness/state/registry.json',
    '.harness/state/slices/context-pack/manifest.json',
    '.harness/steering/asdd-lite.md',
    '.harness/steering/domain-layer.md',
    '.harness/steering/domain-layer.project.md',
    '.harness/steering/manifest.md',
    '.harness/steering/product.md',
    '.harness/steering/session-loop.md',
    '.harness/steering/structure.md',
    'AGENTS.md',
    'docs/architecture/domain-model.md',
  ];
  assert.deepEqual(resolveBeforeSet(ROOT, 'context-pack', 'asdd-lite-agent'), expected);
});

test('context-pack-adoption TASK-008 git failure throws with exitCode 2', () => {
  const dir = mkdtempSync(join(tmpdir(), 'measure-boot-'));
  try {
    assert.throws(
      () => resolveBeforeSet(dir, 'context-pack', 'asdd-qa-agent'),
      (err) => err instanceof Error && err.exitCode === 2,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('context-pack-adoption TASK-008 exports the 8 baseline slices and 11 slice-mode profiles', () => {
  assert.deepEqual(BASELINE_SLICES, [
    'context-pack', 'mutation-testing', 'cli-args', 'telemetry-emitters',
    'platform-contract', 'kit-hygiene', 'cost-metrics', 'tracker-binding',
  ]);
  assert.equal(SLICE_MODE_PROFILES.length, 11);
  assert.ok(!SLICE_MODE_PROFILES.includes('asdd-shaping-agent'));
});

// TASK-012 stubs: a fixed pack stdout per slice (no CLI spawn) and fixed metrics (no status spawn).
const PACK = 'x'.repeat(400); // 400 B -> 100 estimated tokens
const okContext = () => ({ status: 0, stdout: PACK, stderr: '' });
const stubMetrics = () => ({ by_phase: [{ phase: 'knowledge', input_tokens: 1, output_tokens: 2, cache_read_tokens: 3, cache_write_tokens: 4, usd: null }] });
// query-hygiene TASK-013: driftRunner stubs the Pack drift step of --check, so no test spawns asdd context
const stubs = { contextRunner: okContext, driftRunner: okContext, metricsRunner: stubMetrics, headRunner: () => HEAD };

let measured;
const measuredOnce = () => (measured ??= measure({ root: ROOT, ...stubs }));

test('context-pack-adoption TASK-012 reference reads follow design 3.1 step 3', () => {
  const s = 'cost-metrics';
  assert.equal(isReferenceRead('.harness/steering/structure.md', s, 'asdd-qa-agent'), true);
  assert.equal(isReferenceRead('.harness/steering/product.md', s, 'asdd-lite-agent'), true);
  assert.equal(isReferenceRead('.harness/state/registry.json', s, 'asdd-spec-agent'), true);
  assert.equal(isReferenceRead('docs/architecture/domain-model.md', s, 'asdd-implementation-agent'), true);
  // other slices' specs stay reference reads for every profile but Knowledge (Appendix A rule 10)
  assert.equal(isReferenceRead('.harness/specs/context-pack/design.md', s, 'asdd-implementation-agent'), true);
  // kept: own slice spec, gate input domain-model for Spec/Validation/Design, steering, AGENTS.md
  assert.equal(isReferenceRead('.harness/specs/cost-metrics/design.md', s, 'asdd-knowledge-agent'), false);
  for (const p of ['asdd-spec-agent', 'asdd-validation-agent', 'asdd-design-agent']) {
    assert.equal(isReferenceRead('docs/architecture/domain-model.md', s, p), false, p);
  }
  assert.equal(isReferenceRead('.harness/steering/session-loop.md', s, 'asdd-lite-agent'), false);
  assert.equal(isReferenceRead('AGENTS.md', s, 'asdd-qa-agent'), false);
});

test('context-pack-adoption TASK-012 measure pairs 8 slices x 11 profiles with ceil(bytes/4) tokens', () => {
  const r = measuredOnce();
  assert.equal(r.pairs.length, 88);
  assert.equal(r.commit, HEAD);
  const qa = r.pairs.find((p) => p.slice === 'context-pack' && p.profile === 'asdd-qa-agent');
  assert.deepEqual(qa.before.files.map((f) => f.path), resolveBeforeSet(ROOT, 'context-pack', 'asdd-qa-agent'));
  const agents = qa.before.files.find((f) => f.path === 'AGENTS.md');
  assert.equal(agents.tokens, Math.ceil(Buffer.byteLength(git(ROOT, 'show', `${HEAD}:AGENTS.md`), 'utf8') / 4)); // B4: read at the commit
  assert.equal(qa.before.tokens, qa.before.files.reduce((a, f) => a + f.tokens, 0));
  // qa makes no reference read: after = pack (100) + the whole before set
  assert.equal(qa.after.tokens, qa.before.tokens + 100);
  assert.equal(qa.after.files[0].tokens, 100);
  const lite = r.pairs.find((p) => p.slice === 'context-pack' && p.profile === 'asdd-lite-agent');
  const liteAfter = lite.after.files.map((f) => f.path);
  assert.ok(!liteAfter.includes('.harness/steering/structure.md'));
  assert.ok(!liteAfter.includes('docs/architecture/domain-model.md'));
  assert.ok(liteAfter.includes('.harness/specs/context-pack/intent.md'));
  assert.equal(r.before_sum, r.pairs.reduce((a, p) => a + p.before.tokens, 0));
  assert.equal(r.after_sum, r.pairs.reduce((a, p) => a + p.after.tokens, 0));
  assert.ok(r.regressions.some((p) => p.profile === 'asdd-qa-agent'));
});

// Rule 10 is about set membership, not F-02: a tree reader that treats every working-tree file as tracked keeps the
// gitignored registry.json in the sets (in a real run it is pinned by byte count, reading B4/F-02 option b).
const allTracked = { treeReader: (root) => ({ tracked: { has: () => true }, read: (paths) => new Map(paths.map((rel) => [rel, readFileSync(join(root, rel), 'utf8')])) }) };

test('context-pack-adoption TASK-008 rule 10 knowledge after set keeps registry.json and every design.md of the before set', () => {
  const r = measure({ root: ROOT, ...stubs, ...allTracked, slices: ['cost-metrics'], profiles: ['asdd-knowledge-agent'] });
  const [k] = r.pairs;
  const before = k.before.files.map((f) => f.path);
  const after = k.after.files.map((f) => f.path);
  const designs = (list) => list.filter((rel) => /^\.harness\/specs\/[^/]+\/design\.md$/.test(rel));
  assert.ok(before.includes('.harness/state/registry.json'));
  assert.ok(after.includes('.harness/state/registry.json'));
  assert.ok(designs(before).length > 1, 'before set lists several slices\' design.md');
  assert.deepEqual(designs(after), designs(before));
  assert.equal(isReferenceRead('.harness/specs/context-pack/design.md', 'cost-metrics', 'asdd-knowledge-agent'), false);
  assert.equal(isReferenceRead('.harness/state/registry.json', 'cost-metrics', 'asdd-knowledge-agent'), false);
});

test('context-pack-adoption TASK-008 rule 10 other profiles still drop registry.json from the after set', () => {
  const r = measure({ root: ROOT, ...stubs, ...allTracked, slices: ['cost-metrics'], profiles: ['asdd-qa-agent', 'asdd-implementation-agent'] });
  for (const p of r.pairs) {
    assert.ok(!p.after.files.some((f) => f.path === '.harness/state/registry.json'), p.profile);
  }
  const impl = r.pairs.find((p) => p.profile === 'asdd-implementation-agent');
  assert.ok(impl.before.files.some((f) => f.path === '.harness/state/registry.json'));
  assert.equal(isReferenceRead('.harness/state/registry.json', 'cost-metrics', 'asdd-qa-agent'), true);
});

test('context-pack-adoption TASK-012 calls asdd context once per baseline slice with budget 8000', () => {
  const calls = [];
  measure({ root: ROOT, ...stubs, contextRunner: (root, slice, budget) => { calls.push([slice, budget]); return okContext(); } });
  assert.deepEqual(calls, BASELINE_SLICES.map((s) => [s, 8000]));
});

test('context-pack-adoption TASK-012 writes the report on a temp path with 88 pairs, sums and label', () => {
  const dir = mkdtempSync(join(tmpdir(), 'measure-boot-'));
  try {
    const out = join(dir, 'nested', 'measurement.md');
    writeReport(measuredOnce(), out, { byPhase: stubMetrics().by_phase });
    const text = readFileSync(out, 'utf8');
    assert.equal((text.match(/^### /gm) || []).length, 88);
    assert.match(text, /Before sum: \d+/);
    assert.match(text, /After sum: \d+/);
    assert.match(text, /reported, not gated/);
    assert.match(text, new RegExp(HEAD));
    assert.match(text, /64 MiB/);
    assert.match(text, /665341521/);
    assert.match(text, /2026-11-29T23:52Z/);
    assert.match(text, /Actual reduction: -?\d+(\.\d+)?%/);
    assert.match(text, /asdd-qa-agent/);
    assert.deepEqual(readdirSync(join(dir, 'nested')), ['measurement.md']); // temp file renamed away
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('context-pack-adoption TASK-012 writeMeasurement runs end to end with injected runners', () => {
  const dir = mkdtempSync(join(tmpdir(), 'measure-boot-'));
  try {
    const out = join(dir, 'measurement.md');
    const r = writeMeasurement({ root: ROOT, outPath: out, ...stubs });
    assert.equal(r.pairs.length, 88);
    assert.match(readFileSync(out, 'utf8'), /knowledge.*\| 1 \| 2 \| 3 \| 4 \|/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('context-pack-adoption TASK-012 forced asdd context failure throws exitCode 2 and writes nothing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'measure-boot-'));
  try {
    const out = join(dir, 'measurement.md');
    const failing = () => ({ status: 1, stdout: 'partial', stderr: 'boom' });
    assert.throws(
      () => writeMeasurement({ root: ROOT, outPath: out, ...stubs, contextRunner: failing }),
      (err) => err.exitCode === 2 && /boom/.test(err.message),
    );
    assert.equal(existsSync(out), false);
    assert.deepEqual(readdirSync(dir), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('context-pack-adoption TASK-012 missing baseline slice spec directory throws exitCode 2', () => {
  const dir = mkdtempSync(join(tmpdir(), 'measure-boot-'));
  try {
    const out = join(dir, 'measurement.md');
    assert.throws(
      () => writeMeasurement({ root: dir, outPath: out, ...stubs }),
      (err) => err.exitCode === 2 && /context-pack/.test(err.message),
    );
    assert.equal(existsSync(out), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// TASK-016 stubs: one baseline slice keeps the run short (11 pairs, no CLI spawn).
const quick = { ...stubs, slices: ['context-pack'] };
const capture = () => {
  const lines = [];
  return { lines, log: (s) => lines.push(String(s)), text: () => lines.join('\n') };
};
const snapshot = (dir) => readdirSync(dir).sort().map((n) => [n, readFileSync(join(dir, n), 'utf8')]);

test('context-pack-adoption TASK-016 --check prints totals, gate and match: yes on an identical report, writing nothing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'measure-boot-'));
  try {
    const out = join(dir, 'measurement.md');
    const r = measure({ root: ROOT, ...quick });
    writeReport(r, out, { byPhase: stubMetrics().by_phase, generatedAt: '2026-01-01T00:00:00Z' });
    const before = snapshot(dir);
    const io = capture();
    const pass = r.after_sum <= r.before_sum;
    const code = run(['--check', out], { root: ROOT, ...quick, log: io.log });
    assert.deepEqual(snapshot(dir), before); // file system unchanged
    assert.match(io.text(), new RegExp(`before ${r.before_sum} after ${r.after_sum} reduction`));
    assert.match(io.text(), new RegExp(`gate: ${pass ? 'PASS' : 'FAIL'} \\(after <= before\\)`));
    assert.match(io.text(), /^match: yes$/m);
    assert.equal(code, pass ? 0 : 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('context-pack-adoption TASK-016 --check prints match: no after one per-pair token is edited and exits 1', () => {
  const dir = mkdtempSync(join(tmpdir(), 'measure-boot-'));
  try {
    const out = join(dir, 'measurement.md');
    writeReport(measure({ root: ROOT, ...quick }), out, {});
    const text = readFileSync(out, 'utf8');
    // edit the per-pair tokens table (the regressions table above has the same row shape and is not compared)
    const at = text.indexOf('## Per-pair tokens');
    const edited = text.slice(0, at) + text.slice(at).replace(/^\| context-pack \| asdd-qa-agent \| (\d+) \|/m, (_, n) => `| context-pack | asdd-qa-agent | ${Number(n) + 1} |`);
    assert.notEqual(edited, text);
    writeFileSync(out, edited);
    const before = snapshot(dir);
    const io = capture();
    const code = run(['--check', out], { root: ROOT, ...quick, log: io.log });
    assert.deepEqual(snapshot(dir), before);
    assert.match(io.text(), /^match: no$/m);
    assert.equal(code, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('context-pack-adoption TASK-016 --check ignores by_phase and generated-at differences', () => {
  const dir = mkdtempSync(join(tmpdir(), 'measure-boot-'));
  try {
    const out = join(dir, 'measurement.md');
    writeReport(measure({ root: ROOT, ...quick }), out, { byPhaseError: 'gone', generatedAt: '1999-01-01T00:00:00Z' });
    const io = capture();
    run(['--check', out], { root: ROOT, ...quick, log: io.log });
    assert.match(io.text(), /^match: yes$/m);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('context-pack-adoption TASK-016 --check without a report prints match: n/a and exits on the gate alone', () => {
  const dir = mkdtempSync(join(tmpdir(), 'measure-boot-'));
  try {
    const io = capture();
    const pass = run(['--check', join(dir, 'measurement.md')], { root: ROOT, ...quick, contextRunner: () => ({ status: 0, stdout: '' }), log: io.log });
    assert.match(io.text(), /^match: n\/a \(no measurement\.md\)$/m);
    assert.match(io.text(), /gate: PASS/);
    assert.equal(pass, 0);
    const io2 = capture();
    const big = () => ({ status: 0, stdout: 'x'.repeat(4_000_000) });
    const fail = run(['--check', join(dir, 'measurement.md')], { root: ROOT, ...quick, contextRunner: big, log: io2.log });
    assert.match(io2.text(), /gate: FAIL \(after <= before\)/);
    assert.equal(fail, 1);
    assert.deepEqual(readdirSync(dir), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('context-pack-adoption TASK-016 --json prints the result with check info', () => {
  const dir = mkdtempSync(join(tmpdir(), 'measure-boot-'));
  try {
    const out = join(dir, 'measurement.md');
    writeReport(measure({ root: ROOT, ...quick }), out, {});
    const io = capture();
    run(['--check', '--json', out], { root: ROOT, ...quick, log: io.log });
    const json = JSON.parse(io.text());
    assert.equal(json.pairs.length, 11);
    assert.equal(json.check.match, 'yes');
    assert.equal(json.check.gate, json.after_sum <= json.before_sum ? 'PASS' : 'FAIL');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('context-pack-adoption TASK-016 default mode writes the report to the path argument', () => {
  const dir = mkdtempSync(join(tmpdir(), 'measure-boot-'));
  try {
    const out = join(dir, 'measurement.md');
    const io = capture();
    const code = run([out], { root: ROOT, ...quick, log: io.log });
    assert.equal(code, 0);
    const parsed = parseReport(readFileSync(out, 'utf8'));
    assert.equal(parsed.pairs.length, 11);
    assert.match(io.text(), /before \d+ after \d+ reduction/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('context-pack-adoption TASK-016 measure errors exit 2 and write nothing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'measure-boot-'));
  try {
    const io = capture();
    const failing = () => ({ status: 1, stdout: '', stderr: 'boom' });
    assert.equal(run([join(dir, 'm.md')], { root: ROOT, ...quick, contextRunner: failing, log: io.log, error: io.log }), 2);
    assert.equal(run(['--check', join(dir, 'm.md')], { root: ROOT, ...quick, contextRunner: failing, log: io.log, error: io.log }), 2);
    assert.match(io.text(), /boom/);
    assert.deepEqual(readdirSync(dir), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// F-02 fixture: a shared local clone of the kit at HEAD (objects borrowed, ~0.5 s), so gitignored files can be
// written and tracked files edited without touching the real working tree. `asdd context` stays stubbed.
function cloneFixture() {
  const dir = mkdtempSync(join(tmpdir(), 'measure-boot-f02-'));
  const repo = join(dir, 'repo');
  git(dir, 'clone', '-q', '--shared', ROOT, repo);
  git(repo, 'checkout', '-q', '--detach', HEAD);
  const put = (rel, text) => {
    mkdirSync(dirname(join(repo, rel)), { recursive: true });
    writeFileSync(join(repo, rel), text);
  };
  put('.harness/state/registry.json', '{"slices":[]}\n');
  put('.harness/state/slices/context-pack/manifest.json', '{"slice":"context-pack"}\n');
  return { dir, repo, put };
}
const f02 = { contextRunner: okContext, driftRunner: okContext, metricsRunner: stubMetrics, slices: ['context-pack'] };
const GENERATED = ['.harness/state/registry.json', '.harness/state/slices/context-pack/manifest.json'];

const KNOWLEDGE = 'asdd-knowledge-agent';
const REGISTRY = '.harness/state/registry.json';
const pinnedSection = (text) => /^## Pinned \(not tracked at the measured commit\)\s*$([\s\S]*?)(?=^## |$(?![\s\S]))/m.exec(text);

test('context-pack-adoption TASK-016 F-02 (b) untracked files rewritten after the report are pinned: match yes and registry.json counted', () => {
  const fx = cloneFixture();
  try {
    const out = join(fx.dir, 'measurement.md');
    const regBytes = readFileSync(join(fx.repo, REGISTRY)).length;
    assert.equal(run([out], { root: fx.repo, ...f02, log: () => {} }), 0);
    fx.put(REGISTRY, `{"slices":[${'"x",'.repeat(5000)}"y"]}\n`); // asdd sync rewrites it
    fx.put('.harness/state/slices/context-pack/manifest.json', '{"slice":"context-pack","rewritten":true}\n'.repeat(50));
    const io = capture();
    assert.equal(run(['--check', '--json', out], { root: fx.repo, ...f02, log: io.log }), 0);
    const r = JSON.parse(io.text());
    assert.equal(r.check.match, 'yes');
    const k = r.pairs.find((p) => p.profile === KNOWLEDGE);
    for (const side of [k.before, k.after]) {
      const reg = side.files.find((f) => f.path === REGISTRY);
      assert.ok(reg, 'registry.json counted on both knowledge sides');
      assert.equal(reg.tokens, Math.ceil(regBytes / 4), 'pinned bytes, not the rewritten working tree');
    }
    const io2 = capture();
    run(['--check', out], { root: fx.repo, ...f02, log: io2.log });
    assert.match(io2.text(), /^match: yes$/m);
  } finally {
    rmSync(fx.dir, { recursive: true, force: true });
  }
});

test('context-pack-adoption TASK-016 F-02 (b) the Pinned section lists each untracked set file with its byte count', () => {
  const fx = cloneFixture();
  try {
    for (const rel of GENERATED) assert.equal(git(fx.repo, 'ls-files', rel), '', `${rel} untracked at HEAD`);
    const r = measure({ root: fx.repo, ...f02 });
    const out = join(fx.dir, 'measurement.md');
    writeReport(r, out, {});
    const text = readFileSync(out, 'utf8');
    assert.doesNotMatch(text, /^## Excluded/m);
    const section = pinnedSection(text);
    assert.ok(section, 'Pinned section present');
    assert.match(section[1], /--check reuses these counts/);
    const rows = [...section[1].matchAll(/^\| `?([^|`]+?)`? \| (\d+) \|$/gm)].map((m) => [m[1], Number(m[2])]);
    for (const rel of GENERATED) {
      const row = rows.find(([p]) => p === rel);
      assert.ok(row, rel);
      assert.equal(row[1], readFileSync(join(fx.repo, rel)).length);
    }
    assert.deepEqual(rows.map(([p]) => p), rows.map(([p]) => p).sort());
    assert.equal(parseReport(text).pinned.get(REGISTRY), readFileSync(join(fx.repo, REGISTRY)).length);
  } finally {
    rmSync(fx.dir, { recursive: true, force: true });
  }
});

test('context-pack-adoption TASK-016 F-02 (b) an untracked set file missing from the Pinned table is not counted (query-hygiene REQ-003 AC1)', () => {
  const fx = cloneFixture();
  try {
    const out = join(fx.dir, 'measurement.md');
    assert.equal(run([out], { root: fx.repo, ...f02, log: () => {} }), 0);
    const text = readFileSync(out, 'utf8').replace(/^\| `?\.harness\/state\/registry\.json`? \| \d+ \|\n/m, '');
    writeFileSync(out, text);
    fx.put(REGISTRY, `{"slices":[${'"x",'.repeat(5000)}"y"]}\n`);
    const io = capture();
    assert.equal(run(['--check', out], { root: fx.repo, ...f02, log: io.log, error: io.log }), 1);
    assert.doesNotMatch(io.text(), /not in the Pinned table/);
    assert.match(io.text(), /^match: no$/m);
    const r = checkMeasurement({ root: fx.repo, ...f02, outPath: out });
    assert.deepEqual(r.unpinned, []);
    for (const p of r.pairs) for (const side of [p.before, p.after]) assert.ok(!side.files.some((f) => f.path === REGISTRY), p.profile);
  } finally {
    rmSync(fx.dir, { recursive: true, force: true });
  }
});

test('context-pack-adoption TASK-016 F-02 a tracked file edited in the working tree after the commit does not change the totals', () => {
  const fx = cloneFixture();
  try {
    const r1 = measure({ root: fx.repo, ...f02 });
    fx.put('AGENTS.md', 'x'.repeat(400_000));
    const r2 = measure({ root: fx.repo, ...f02 });
    assert.equal(r2.before_sum, r1.before_sum);
    assert.equal(r2.after_sum, r1.after_sum);
    const agents = r2.pairs[0].before.files.find((f) => f.path === 'AGENTS.md');
    assert.equal(agents.tokens, Math.ceil(Buffer.byteLength(git(fx.repo, 'show', `${HEAD}:AGENTS.md`), 'utf8') / 4));
  } finally {
    rmSync(fx.dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------- context-pack-boot-scope TASK-002

// Hand transcription of requirements Appendix A (independent of the module constant).
const T002_ALWAYS = ['README.md', 'controls.md', 'manifest.md', 'security-rules.md', 'session-loop.md', 'skills.md'];
const T002_ROWS = {
  'asdd-validation-agent': ['validation', ['knowledge.md', 'quality-gates.md', 'quality-gates.phases.md', 'quality-gates.project.md'], []],
  'asdd-domain-agent': ['domain', ['domain-layer.md', 'domain-layer.project.md', 'quality-gates.phases.md'], ['quality-gates.md']],
  'asdd-design-agent': ['design', ['design-system.md', 'domain-layer.md', 'domain-layer.project.md', 'quality-gates.phases.md', 'tech.md'], ['quality-gates.md']],
  'asdd-task-planning-agent': ['task_planning', ['domain-layer.md', 'domain-layer.project.md', 'knowledge.md', 'quality-gates.exec.md', 'quality-gates.md', 'quality-gates.phases.md', 'quality-gates.project.md'], ['tech.md']],
  'asdd-implementation-agent': ['implementation', ['domain-layer.md', 'domain-layer.project.md', 'knowledge.md', 'quality-gates.exec.md', 'quality-gates.md', 'quality-gates.project.md', 'spec-drift.md'], ['tech.md']],
  'asdd-refactor-agent': ['refactor', ['domain-layer.md', 'domain-layer.project.md', 'knowledge.md', 'quality-gates.exec.md', 'quality-gates.md', 'quality-gates.project.md', 'spec-drift.md'], []],
  'asdd-knowledge-agent': ['knowledge', ['knowledge.md', 'quality-gates.learn.md'], ['quality-gates.md']],
};
const t002Full = (p) => [...new Set([...T002_ALWAYS, ...T002_ROWS[p][1], ...T002_ROWS[p][2]])].sort();

function t002Fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'boot-scope-t002-'));
  const steering = join(dir, '.harness/steering');
  const agents = join(dir, 'cli/agents');
  mkdirSync(steering, { recursive: true });
  mkdirSync(agents, { recursive: true });
  for (const n of readdirSync(join(ROOT, '.harness/steering')).filter((n) => n.endsWith('.md'))) {
    writeFileSync(join(steering, n), readFileSync(join(ROOT, '.harness/steering', n), 'utf8'));
  }
  for (const n of readdirSync(join(ROOT, 'cli/agents')).filter((n) => n.endsWith('.md'))) {
    writeFileSync(join(agents, n), readFileSync(join(ROOT, 'cli/agents', n), 'utf8'));
  }
  return dir;
}

test('context-pack-boot-scope TASK-002 the constant transcribes Appendix A', () => {
  assert.deepEqual([...BOOT_SCOPE_ALWAYS], T002_ALWAYS);
  assert.deepEqual(Object.keys(BOOT_SCOPE_STEERING).sort(), Object.keys(T002_ROWS).sort());
  assert.ok(Object.isFrozen(BOOT_SCOPE_STEERING));
  for (const [p, [phase, auto, named]] of Object.entries(T002_ROWS)) {
    assert.equal(BOOT_SCOPE_STEERING[p].phase, phase);
    assert.deepEqual([...BOOT_SCOPE_STEERING[p].auto], auto);
    assert.deepEqual([...BOOT_SCOPE_STEERING[p].named], named);
    assert.deepEqual(bootScopeRow(p), t002Full(p));
  }
});

test('context-pack-boot-scope TASK-002 on the repo the 7 derived rows equal Appendix A and checkAppendixA returns 7 rows', () => {
  for (const [p, [phase, , named]] of Object.entries(T002_ROWS)) {
    assert.deepEqual(tagScopedSet(ROOT, phase, named), t002Full(p), p);
  }
  const rows = checkAppendixA(ROOT);
  assert.equal(rows.length, 7);
  assert.deepEqual(rows.map((r) => r.profile).sort(), Object.keys(T002_ROWS).sort());
  for (const r of rows) assert.deepEqual(r.files, t002Full(r.profile));
});

test('context-pack-boot-scope TASK-002 profile templates, structure.md and product.md are in no row', () => {
  for (const [, [phase, , named]] of Object.entries(T002_ROWS)) {
    const set = tagScopedSet(ROOT, phase, named);
    for (const n of ['_steering-profile.md', '_template-profile.md', 'structure.md', 'product.md']) {
      assert.ok(!set.includes(n), `${phase} includes ${n}`);
    }
  }
  // structure.md and product.md are excluded even when named.
  assert.ok(!tagScopedSet(ROOT, 'design', ['structure.md', 'product.md']).includes('structure.md'));
  assert.ok(!tagScopedSet(ROOT, 'design', ['structure.md', 'product.md']).includes('product.md'));
});

test('context-pack-boot-scope TASK-002 a changed tags line makes checkAppendixA throw exit 2 naming the profile', () => {
  const dir = t002Fixture();
  try {
    assert.equal(checkAppendixA(dir).length, 7);
    const f = join(dir, '.harness/steering/knowledge.md');
    writeFileSync(f, readFileSync(f, 'utf8').replace(/^  - validation\n/m, ''));
    assert.throws(
      () => checkAppendixA(dir),
      (err) => err.exitCode === 2 && /asdd-validation-agent/.test(err.message) && /missing \[knowledge\.md\]/.test(err.message) && /amend the spec/.test(err.message),
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('context-pack-boot-scope TASK-002 a (c) name removed from a profile text throws naming that profile', () => {
  const dir = t002Fixture();
  try {
    const f = join(dir, 'cli/agents/asdd-knowledge-agent.md');
    writeFileSync(f, readFileSync(f, 'utf8').replaceAll('quality-gates.md', 'quality-gates-x.txt'));
    assert.throws(
      () => checkAppendixA(dir),
      (err) => err.exitCode === 2 && /asdd-knowledge-agent/.test(err.message),
    );
    rmSync(join(dir, 'cli/agents/asdd-domain-agent.md'));
    assert.throws(() => checkAppendixA(dir), (err) => err.exitCode === 2 && /asdd-(domain|knowledge)-agent/.test(err.message));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------- context-pack-boot-scope TASK-007: method table

const T007_ADOPTION = () => MEASURE_METHODS['context-pack-adoption'];

test('context-pack-boot-scope TASK-007 the adoption method is the default entry of the frozen table', () => {
  const m = T007_ADOPTION();
  assert.ok(m);
  assert.ok(Object.isFrozen(MEASURE_METHODS));
  assert.deepEqual(Object.keys(MEASURE_METHODS), ['context-pack-adoption', 'context-pack-boot-scope']); // TASK-008 adds the boot-scope entry
  assert.equal(m.id, 'context-pack-adoption');
  assert.equal(m.reportPath, DEFAULT_OUT);
  assert.equal(m.failOnDegraded, false);
  assert.deepEqual(m.extraPacks(), []);
  assert.equal(DEFAULT_METHOD, m);
  assert.equal(m.gate({ before_sum: 10, after_sum: 10 }), true);
  assert.equal(m.gate({ before_sum: 10, after_sum: 9 }), true);
  assert.equal(m.gate({ before_sum: 10, after_sum: 11 }), false);
  assert.equal(m.isAfterRead('.harness/steering/structure.md', 'cost-metrics', 'asdd-qa-agent'), false);
  assert.equal(m.isAfterRead('AGENTS.md', 'cost-metrics', 'asdd-qa-agent'), true);
});

test('context-pack-boot-scope TASK-007 measure with no method equals measure with the explicit adoption method', () => {
  const implicit = measure({ root: ROOT, ...quick });
  const explicit = measure({ root: ROOT, ...quick, method: T007_ADOPTION() });
  assert.deepEqual(explicit, implicit);
  assert.equal(implicit.method, 'context-pack-adoption');
});

test('context-pack-boot-scope TASK-007 renderReport adds a Method line only for a non-default method', () => {
  const r = measure({ root: ROOT, ...quick });
  const generatedAt = '2026-12-04T00:00:00.000Z';
  const plain = renderReport(r, { generatedAt });
  const adoption = renderReport(r, { generatedAt, method: T007_ADOPTION() });
  assert.equal(adoption, plain);
  assert.doesNotMatch(plain, /^- Method:/m);
  const other = renderReport({ ...r, method: 'x-test' }, { generatedAt, method: { ...T007_ADOPTION(), id: 'x-test' } });
  const lines = other.split('\n');
  const at = lines.findIndex((l) => l.startsWith('- Commit:'));
  assert.equal(lines[at + 1], '- Method: `x-test`');
  assert.equal(lines.filter((l) => l.startsWith('- Method:')).length, 1);
});

test('context-pack-boot-scope TASK-007 parseReport reads the method and reportMatches rejects a method mismatch', () => {
  const r = measure({ root: ROOT, ...quick });
  const generatedAt = '2026-12-04T00:00:00.000Z';
  const plain = parseReport(renderReport(r, { generatedAt }));
  assert.equal(plain.method, 'context-pack-adoption');
  const xMethod = { ...T007_ADOPTION(), id: 'x-test' };
  const x = parseReport(renderReport({ ...r, method: 'x-test' }, { generatedAt, method: xMethod }));
  assert.equal(x.method, 'x-test');
  assert.equal(reportMatches(r, plain), true);
  assert.equal(reportMatches(r, x), false);
  assert.equal(reportMatches({ ...r, method: 'x-test' }, x), true);
  assert.equal(reportMatches({ ...r, method: 'x-test' }, plain), false);
});

test('context-pack-boot-scope TASK-007 measure uses the method isAfterRead predicate', () => {
  const packOnly = { ...T007_ADOPTION(), id: 'x-pack-only', isAfterRead: () => false };
  const r = measure({ root: ROOT, ...quick, method: packOnly });
  assert.equal(r.method, 'x-pack-only');
  for (const p of r.pairs) {
    assert.equal(p.after.files.length, 1);
    assert.equal(p.after.tokens, 100);
  }
  assert.equal(r.after_sum, 100 * r.pairs.length);
});

// ---------------------------------------------------------------- context-pack-boot-scope TASK-007: adoption --check parity (REQ-005 AC6)

const BASELINE_COMMIT = '63f08c8';
const HARNESS_DIR = dirname(fileURLToPath(import.meta.url));

/**
 * Load measure-boot-context.mjs as committed at BASELINE_COMMIT (pre-method-table), with its relative imports
 * pointed at the current cli/src/harness/ directory. Written to an OS temp dir, never the source tree.
 * Its trailing `await runMain(...)` is a no-op here (the module is not the process entry point).
 */
async function loadBaselineModule() {
  const src = execFileSync('git', ['show', `${BASELINE_COMMIT}:cli/src/harness/measure-boot-context.mjs`], { cwd: ROOT, encoding: 'utf8' });
  const rewritten = src.replace(/(from\s+|import\s*\(\s*)(['"])(\.{1,2}\/[^'"]+)\2/g, (_, pre, q, spec) => `${pre}${q}${pathToFileURL(resolve(HARNESS_DIR, spec)).href}${q}`);
  assert.doesNotMatch(rewritten, /(from\s+|import\s*\(\s*)['"]\.{1,2}\//, 'every relative import rewritten');
  const dir = mkdtempSync(join(tmpdir(), 'measure-boot-baseline-'));
  try {
    const file = join(dir, 'measure-boot-context.baseline.mjs');
    writeFileSync(file, rewritten);
    return await import(pathToFileURL(file).href);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('context-pack-boot-scope TASK-007 adoption parity', async () => {
  const old = await loadBaselineModule();
  assert.equal(typeof old.measure, 'function');
  assert.equal(old.MEASURE_METHODS, undefined); // really the pre-method-table module

  // 1. measure: identical inputs, the new result only adds `method`
  const oldResult = old.measure({ root: ROOT, ...quick });
  for (const newResult of [measure({ root: ROOT, ...quick }), measure({ root: ROOT, ...quick, method: T007_ADOPTION() })]) {
    const { method, ...rest } = newResult;
    assert.equal(method, 'context-pack-adoption');
    assert.equal('method' in oldResult, false);
    assert.deepStrictEqual(rest, oldResult);
  }

  // 2. renderReport: byte-identical text from the old result, with byPhase and with byPhaseError
  const generatedAt = '2026-12-04T00:00:00.000Z';
  for (const extras of [{ generatedAt, byPhase: stubMetrics().by_phase }, { generatedAt, byPhaseError: 'stub metrics failure' }]) {
    const want = old.renderReport(oldResult, extras);
    assert.strictEqual(renderReport(oldResult, extras), want);
    assert.strictEqual(renderReport(oldResult, { ...extras, method: T007_ADOPTION() }), want);
    // non-vacuous: a non-default method is detected as a difference
    assert.notStrictEqual(renderReport({ ...oldResult, method: 'x' }, { ...extras, method: { ...DEFAULT_METHOD, id: 'x' } }), want);
  }

  // 3. writeMeasurement bytes (Generated line is clock-bound, so it is masked) and checkMeasurement of both modules
  const dir = mkdtempSync(join(tmpdir(), 'measure-boot-parity-'));
  try {
    const oldOut = join(dir, 'old.md');
    const newOut = join(dir, 'new.md');
    old.writeMeasurement({ root: ROOT, ...quick, outPath: oldOut });
    writeMeasurement({ root: ROOT, ...quick, outPath: newOut });
    const masked = (p) => readFileSync(p, 'utf8').replace(/^- Generated: .*$/m, '- Generated: X').replaceAll(/ at \d{4}-\d\d-\d\dT[^,]+, reported/g, ' at X, reported');
    assert.strictEqual(masked(newOut), masked(oldOut));

    const oldCheck = old.checkMeasurement({ root: ROOT, ...quick, outPath: oldOut });
    const newCheck = checkMeasurement({ root: ROOT, ...quick, outPath: oldOut });
    // query-hygiene TASK-012: check gains packs_missing / packs_conflicting (empty here); TASK-013 adds pack_drift
    // (stub runner: zero drift); the rest is unchanged
    const { packs_missing, packs_conflicting, pack_drift, ...checkRest } = newCheck.check;
    assert.deepEqual([packs_missing, packs_conflicting], [[], []]);
    assert.deepEqual(pack_drift, { tokens: 0, packs: 1, degraded: 0 });
    assert.deepStrictEqual(checkRest, oldCheck.check);
    assert.equal(newCheck.check.match, 'yes');
    const { method, ...rest } = newCheck;
    assert.equal(method, 'context-pack-adoption');
    assert.deepStrictEqual({ ...rest, check: checkRest }, oldCheck);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------- context-pack-boot-scope TASK-008: boot-scope method entry

const T008_BOOT = () => MEASURE_METHODS['context-pack-boot-scope'];
const T008_WHOLE_DIR = ['asdd-validation-agent', 'asdd-domain-agent', 'asdd-design-agent', 'asdd-task-planning-agent', 'asdd-implementation-agent', 'asdd-refactor-agent'];
const T008_STEERING_RE = /^\.harness\/steering\/([^/]+\.md)$/;
const t008Steering = (files) => files.map((f) => T008_STEERING_RE.exec(f.path)).filter(Boolean).map((m) => m[1]).sort();
const t008Paths = (files) => files.map((f) => f.path);

test('context-pack-boot-scope TASK-008 the boot-scope entry is registered with its report path and flags', () => {
  const m = T008_BOOT();
  assert.ok(m, 'context-pack-boot-scope entry exists');
  assert.equal(m.id, 'context-pack-boot-scope');
  assert.equal(m.reportPath, '.harness/specs/context-pack-boot-scope/measurement.md');
  assert.equal(m.failOnDegraded, true);
  assert.deepEqual(m.extraPacks('cost-metrics'), [{ arg: 'design decision ADR cost-metrics', profiles: ['asdd-knowledge-agent'] }]); // TASK-010 adds the query pack
  assert.equal(typeof m.gate, 'function');
  assert.equal(DEFAULT_METHOD.id, 'context-pack-adoption');
});

test('context-pack-boot-scope TASK-008 whole-dir profiles keep exactly their row steering files; adoption after set unchanged', () => {
  const boot = measure({ root: ROOT, ...quick, profiles: T008_WHOLE_DIR, method: T008_BOOT() });
  const adoption = measure({ root: ROOT, ...quick, profiles: T008_WHOLE_DIR });
  assert.equal(boot.pairs.length, T008_WHOLE_DIR.length);
  for (const [i, p] of boot.pairs.entries()) {
    const row = bootScopeRow(p.profile);
    const beforeSteering = t008Steering(p.before.files);
    assert.ok(beforeSteering.length > 0, `${p.profile} before set reads steering`);
    assert.deepEqual(t008Steering(p.after.files), beforeSteering.filter((n) => row.includes(n)), p.profile);
    const a = adoption.pairs[i];
    assert.equal(a.profile, p.profile);
    const expectedAdoption = a.before.files.filter((f) => !isReferenceRead(f.path, a.slice, a.profile));
    assert.deepEqual(a.after.files.slice(1), expectedAdoption, `${p.profile} adoption after set unchanged`);
    // boot-scope only removes steering files outside the row from the adoption after set
    const dropped = t008Paths(a.after.files).filter((rel) => !t008Paths(p.after.files).includes(rel));
    for (const rel of dropped) assert.ok(T008_STEERING_RE.test(rel) && !row.includes(T008_STEERING_RE.exec(rel)[1]), rel);
  }
});

test('context-pack-boot-scope TASK-008 knowledge after set drops registry.json and other slices design.md, keeps its own', () => {
  const r = measure({ root: ROOT, ...stubs, ...allTracked, slices: ['cost-metrics'], profiles: [KNOWLEDGE], method: T008_BOOT() });
  const [k] = r.pairs;
  const before = t008Paths(k.before.files);
  const after = t008Paths(k.after.files);
  assert.ok(before.includes(REGISTRY));
  assert.ok(!after.includes(REGISTRY));
  const designs = (list) => list.filter((rel) => /^\.harness\/specs\/[^/]+\/design\.md$/.test(rel));
  assert.ok(designs(before).length > 1);
  const own = '.harness/specs/cost-metrics/design.md';
  assert.deepEqual(designs(after), designs(before).includes(own) ? [own] : []);
  const row = bootScopeRow(KNOWLEDGE);
  for (const n of t008Steering(k.after.files)) assert.ok(row.includes(n), n);
  assert.deepEqual(t008Steering(k.after.files), t008Steering(k.before.files).filter((n) => row.includes(n)));
  // the rule-10 reversal lives only in the boot-scope predicate
  assert.equal(isReferenceRead(REGISTRY, 'cost-metrics', KNOWLEDGE), false);
});

test('context-pack-boot-scope TASK-008 profiles outside the 7 rows get the adoption after set', () => {
  const profiles = ['asdd-spec-agent', 'asdd-qa-agent', 'asdd-discovery-agent', 'asdd-lite-agent'];
  const boot = measure({ root: ROOT, ...quick, profiles, method: T008_BOOT() });
  const adoption = measure({ root: ROOT, ...quick, profiles });
  assert.deepEqual(boot.pairs, adoption.pairs);
});

test('context-pack-boot-scope TASK-008 before sums are identical between the two methods', () => {
  const boot = measure({ root: ROOT, ...quick, method: T008_BOOT() });
  const adoption = measure({ root: ROOT, ...quick });
  assert.equal(boot.before_sum, adoption.before_sum);
  assert.deepEqual(boot.pairs.map((p) => p.before), adoption.pairs.map((p) => p.before));
  assert.ok(boot.after_sum <= adoption.after_sum);
});

test('context-pack-boot-scope TASK-008 Appendix A drift throws exit 2 before any asdd context run', () => {
  const dir = t002Fixture();
  try {
    const f = join(dir, '.harness/steering/knowledge.md');
    writeFileSync(f, readFileSync(f, 'utf8').replace(/^  - validation\n/m, ''));
    let calls = 0;
    const counting = () => { calls += 1; return okContext(); };
    assert.throws(
      () => measure({ root: dir, ...quick, contextRunner: counting, method: T008_BOOT() }),
      (err) => err.exitCode === 2 && /Appendix A drift/.test(err.message),
    );
    assert.equal(calls, 0);
    // the adoption method does not run the Appendix A check (it fails later, on the missing slice directory)
    assert.throws(() => measure({ root: dir, ...quick, contextRunner: counting }), (err) => err.exitCode === 2 && !/Appendix A drift/.test(err.message));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------- context-pack-boot-scope TASK-010: Knowledge query pack (REQ-005 AC3)

const T010_SLICES = ['context-pack', 'cost-metrics'];
const t010Query = (slice) => `design decision ADR ${slice}`;
const t010Label = (slice) => `asdd context "${t010Query(slice)}" --budget 8000 (stdout)`;
// slice id -> 400 B (100 tokens); query arg -> 1000 B (250 tokens)
const t010Runner = (calls = []) => (root, arg, budget) => {
  calls.push([arg, budget]);
  return { status: 0, stdout: arg.startsWith('design decision ADR ') ? 'q'.repeat(1000) : PACK, stderr: '' };
};

test('context-pack-boot-scope TASK-010 the boot-scope entry declares the Knowledge query pack', () => {
  assert.deepEqual(T008_BOOT().extraPacks('cost-metrics'), [{ arg: 'design decision ADR cost-metrics', profiles: [KNOWLEDGE] }]);
  assert.deepEqual(T007_ADOPTION().extraPacks('cost-metrics'), []);
});

test('context-pack-boot-scope TASK-010 the Knowledge after set includes the query pack; other profiles do not', () => {
  const r = measure({ root: ROOT, ...stubs, contextRunner: t010Runner(), slices: T010_SLICES, method: T008_BOOT() });
  const noExtra = measure({ root: ROOT, ...stubs, contextRunner: t010Runner(), slices: T010_SLICES, method: { ...T008_BOOT(), extraPacks: () => [] } });
  assert.equal(r.pairs.length, T010_SLICES.length * SLICE_MODE_PROFILES.length);
  for (const [i, p] of r.pairs.entries()) {
    const q = p.after.files.filter((f) => f.path === t010Label(p.slice));
    const base = noExtra.pairs[i];
    assert.deepEqual(p.before, base.before);
    assert.ok(!p.after.files.some((f) => /design decision ADR/.test(f.path)) || p.profile === KNOWLEDGE, p.profile);
    if (p.profile === KNOWLEDGE) {
      assert.deepEqual(q, [{ path: t010Label(p.slice), tokens: 250 }]);
      assert.equal(p.after.tokens, base.after.tokens + 250);
    } else {
      assert.equal(q.length, 0);
      assert.deepEqual(p.after, base.after);
    }
  }
  assert.equal(r.after_sum, noExtra.after_sum + 250 * T010_SLICES.length);
  assert.equal(r.before_sum, noExtra.before_sum);
});

test('context-pack-boot-scope TASK-010 the query arg runs once per baseline slice for boot-scope, never for adoption', () => {
  const bootCalls = [];
  measure({ root: ROOT, ...stubs, contextRunner: t010Runner(bootCalls), slices: T010_SLICES, method: T008_BOOT() });
  for (const s of T010_SLICES) {
    assert.deepEqual(bootCalls.filter(([a]) => a === t010Query(s)), [[t010Query(s), 8000]]);
    assert.deepEqual(bootCalls.filter(([a]) => a === s), [[s, 8000]]);
  }
  assert.equal(bootCalls.length, 2 * T010_SLICES.length);
  const adoptionCalls = [];
  measure({ root: ROOT, ...stubs, contextRunner: t010Runner(adoptionCalls), slices: T010_SLICES });
  assert.deepEqual(adoptionCalls, T010_SLICES.map((s) => [s, 8000]));
});

test('context-pack-boot-scope TASK-010 a failing query pack throws with exitCode 2', () => {
  const failing = (root, arg) => (arg.startsWith('design decision ADR ') ? { status: 1, stdout: '', stderr: 'boom' } : { status: 0, stdout: PACK, stderr: '' });
  assert.throws(
    () => measure({ root: ROOT, ...stubs, contextRunner: failing, slices: ['context-pack'], method: T008_BOOT() }),
    (err) => err.exitCode === 2 && err.message === 'measure-boot-context: asdd context "design decision ADR context-pack" --budget 8000 failed: boom',
  );
});

// ---------------------------------------------------------------- context-pack-boot-scope TASK-012: boot-scope report content (REQ-005 AC1, AC4)

const T012_AT = '2026-12-04T00:00:00.000Z';
let t012Measured;
const t012Boot = () => (t012Measured ??= measure({ root: ROOT, ...quick, method: T008_BOOT() }));
const t012Regressions = [
  { slice: 'context-pack', profile: 'asdd-qa-agent', before: 10, after: 20 },
  { slice: 'context-pack', profile: 'asdd-spec-agent', before: 5, after: 6 },
];

test('context-pack-boot-scope TASK-012 the boot-scope entry labels a QA increase as known (PO Q5); adoption has no label', () => {
  const m = T008_BOOT();
  assert.equal(m.knownIncrease({ profile: 'asdd-qa-agent' }), 'known increase (PO Q5)');
  assert.equal(m.knownIncrease({ profile: 'asdd-spec-agent' }), null);
  assert.equal(T007_ADOPTION().knownIncrease, undefined);
});

test('context-pack-boot-scope TASK-012 a boot-scope result carries the 7 steering rows and the unrounded ratio', () => {
  const r = t012Boot();
  assert.deepEqual(r.steering_rows, checkAppendixA(ROOT));
  assert.equal(r.steering_rows.length, 7);
  assert.equal(r.ratio, r.before_sum > 0 ? (r.before_sum - r.after_sum) / r.before_sum : 0);
  const a = measure({ root: ROOT, ...quick });
  assert.equal('steering_rows' in a, false);
  assert.equal('ratio' in a, false);
});

test('context-pack-boot-scope TASK-012 a rendered boot-scope report round-trips through parseReport', () => {
  const r = t012Boot();
  const parsed = parseReport(renderReport(r, { generatedAt: T012_AT, method: T008_BOOT() }));
  assert.equal(parsed.method, 'context-pack-boot-scope');
  assert.equal(parsed.before_sum, r.before_sum);
  assert.equal(parsed.after_sum, r.after_sum);
  assert.deepEqual(parsed.pairs, r.pairs.map((p) => ({ slice: p.slice, profile: p.profile, before: p.before.tokens, after: p.after.tokens })));
  assert.equal(reportMatches(r, parsed), true);
  assert.equal(parsed.commit, r.commit);
});

test('context-pack-boot-scope TASK-012 the boot-scope report states method, unrounded ratio, steering sets and labelled increases', () => {
  const r = { ...t012Boot(), regressions: t012Regressions };
  const text = renderReport(r, { generatedAt: T012_AT, method: T008_BOOT() });
  const lines = text.split('\n');
  assert.ok(lines.includes('- Method: `context-pack-boot-scope`'));
  assert.ok(lines.includes(`- Ratio (unrounded): ${String(r.ratio)}`));
  assert.ok(lines.includes(`- Actual reduction: ${r.reduction_pct}%`));
  const steering = /^## Tag-scoped steering sets\s*$([\s\S]*?)(?=^## |$(?![\s\S]))/m.exec(text);
  assert.ok(steering, 'steering section present');
  const rows = steering[1].split('\n').filter((l) => /^\| asdd-/.test(l));
  assert.equal(rows.length, 7);
  for (const row of r.steering_rows) {
    assert.ok(rows.includes(`| ${row.profile} | ${row.phase} | ${row.files.join(', ')} |`), row.profile);
  }
  const reg = /^## Profiles whose after exceeds before\s*$([\s\S]*?)(?=^## )/m.exec(text)[1];
  assert.match(reg, /^\| slice \| profile \| before \| after \| label \|$/m);
  assert.match(reg, /^\| context-pack \| asdd-qa-agent \| 10 \| 20 \| known increase \(PO Q5\) \|$/m);
  assert.match(reg, /^\| context-pack \| asdd-spec-agent \| 5 \| 6 \|  \|$/m);
  // the extra sections leave the parsed values intact
  assert.equal(reportMatches(r, parseReport(text)), true);
});

// ---------------------------------------------------------------- context-pack-boot-scope TASK-013: the 0.25 reduction gate (REQ-005 AC5, ADR-002)

const t013Result = (before_sum, after_sum) => ({ before_sum, after_sum, ratio: before_sum > 0 ? (before_sum - after_sum) / before_sum : 0 });
const t013Pct = (b, a) => (b === 0 ? 0 : Math.round(((b - a) / b) * 10000) / 100); // the measure() reduction_pct formula
const t013Pack = (bytes) => () => ({ status: 0, stdout: 'x'.repeat(bytes), stderr: '' });
// A pack just big enough to put the live repo under the 25% reduction gate. A fixed size broke whenever the kit's own
// harness state grew (a new slice adds to registry.json), so the size is found against the repo as it is.
let t013LowBytes;
const t013LowPack = () => {
  if (t013LowBytes === undefined) {
    for (let bytes = 40000; bytes <= 400000 && t013LowBytes === undefined; bytes += 2000) {
      if (measure({ root: ROOT, ...quick, contextRunner: t013Pack(bytes), method: T008_BOOT() }).ratio < 0.25) t013LowBytes = bytes;
    }
    if (t013LowBytes === undefined) throw new Error('no pack size puts the boot-scope ratio under 0.25');
  }
  return t013Pack(t013LowBytes);
};

test('context-pack-boot-scope TASK-013 BOOT_SCOPE_MIN_REDUCTION is 0.25', () => {
  assert.equal(BOOT_SCOPE_MIN_REDUCTION, 0.25);
});

test('context-pack-boot-scope TASK-013 the boot-scope gate compares the unrounded ratio with 0.25', () => {
  const gate = T008_BOOT().gate;
  assert.equal(gate(t013Result(400, 300)), true); // ratio exactly 0.25
  // 0.249999 prints 25% once rounded to 2 decimals, so a rounded gate would pass it
  assert.equal(t013Pct(1000000, 750001), 25);
  assert.ok((1000000 - 750001) / 1000000 < 0.25);
  assert.equal(gate(t013Result(1000000, 750001)), false);
  assert.equal(gate(t013Result(0, 0)), false);
});

test('context-pack-boot-scope TASK-013 each method describes its gate', () => {
  assert.equal(T007_ADOPTION().gateLabel(t013Result(400, 300)), 'after <= before');
  assert.equal(T008_BOOT().gateLabel(t013Result(400, 300)), 'reduction >= 25%, ratio 0.250000 unrounded');
  assert.equal(T008_BOOT().gateLabel(t013Result(1000000, 750001)), 'reduction >= 25%, ratio 0.249999 unrounded');
  assert.equal(T008_BOOT().gateLabel(t013Result(0, 0)), 'reduction >= 25%, ratio 0.000000 unrounded');
});

test('context-pack-boot-scope TASK-014 checkMeasurement fails below 0.25; at or above, requireReport needs a matching report', () => {
  const dir = mkdtempSync(join(tmpdir(), 'measure-boot-'));
  try {
    const outPath = join(dir, 'measurement.md');
    const low = measure({ root: ROOT, ...quick, contextRunner: t013LowPack(), method: T008_BOOT() });
    assert.ok(low.ratio < 0.25 && low.after_sum <= low.before_sum, `ratio ${low.ratio} must be under 0.25 yet pass after <= before`);
    const fail = checkMeasurement({ root: ROOT, ...quick, contextRunner: t013LowPack(), method: T008_BOOT(), outPath, requireReport: true });
    assert.equal(fail.check.gate, 'FAIL');
    assert.equal(fail.check.match, 'n/a');
    assert.equal(fail.check.exitCode, 1);
    // (ii) REQ-005 AC5: gate PASS but no report in --slice mode -> exit 1
    const missing = checkMeasurement({ root: ROOT, ...quick, contextRunner: t013Pack(0), method: T008_BOOT(), outPath, requireReport: true });
    assert.ok(missing.ratio >= 0.25, `ratio ${missing.ratio}`);
    assert.equal(missing.check.gate, 'PASS');
    assert.equal(missing.check.match, 'n/a');
    assert.equal(missing.check.exitCode, 1);
    // (iv) adoption-mode reading C2: without requireReport, no report and gate PASS -> exit 0
    const c2 = checkMeasurement({ root: ROOT, ...quick, contextRunner: t013Pack(0), method: T008_BOOT(), outPath });
    assert.equal(c2.check.gate, 'PASS');
    assert.equal(c2.check.match, 'n/a');
    assert.equal(c2.check.exitCode, 0);
    // (iii) with a matching report -> PASS, match yes, exit 0
    writeMeasurement({ root: ROOT, ...quick, contextRunner: t013Pack(0), method: T008_BOOT(), outPath });
    const pass = checkMeasurement({ root: ROOT, ...quick, contextRunner: t013Pack(0), method: T008_BOOT(), outPath, requireReport: true });
    assert.equal(pass.check.gate, 'PASS');
    assert.equal(pass.check.match, 'yes');
    assert.equal(pass.check.exitCode, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('context-pack-boot-scope TASK-014 --slice --check without a report exits 1', () => {
  const dir = mkdtempSync(join(tmpdir(), 'measure-boot-'));
  try {
    const out = join(dir, 'missing.md');
    const io = capture();
    const code = run(['--check', out, '--slice', 'context-pack-boot-scope'], { root: ROOT, ...quick, contextRunner: t013Pack(0), log: io.log, error: io.log });
    assert.ok(io.lines.some((l) => l.startsWith('gate: PASS')), io.text());
    assert.ok(io.lines.includes('match: n/a (no measurement.md)'), io.text());
    assert.equal(code, 1);
    assert.equal(existsSync(out), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('context-pack-boot-scope TASK-014 --check without --slice and without a report keeps exit 0 (adoption, reading C2)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'measure-boot-'));
  try {
    const out = join(dir, 'missing.md');
    const io = capture();
    const code = run(['--check', out], { root: ROOT, ...quick, contextRunner: t013Pack(0), log: io.log, error: io.log });
    assert.ok(io.lines.includes('gate: PASS (after <= before)'), io.text());
    assert.ok(io.lines.includes('match: n/a (no measurement.md)'), io.text());
    assert.equal(code, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('context-pack-boot-scope TASK-013 a QA per-pair increase does not gate when the ratio reaches 0.25 (CPA-5)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'measure-boot-'));
  try {
    const outPath = join(dir, 'measurement.md');
    const r = checkMeasurement({ root: ROOT, ...quick, contextRunner: t013Pack(400), method: T008_BOOT(), outPath });
    assert.ok(r.regressions.some((x) => x.profile === 'asdd-qa-agent'), 'QA after exceeds before');
    assert.ok(r.ratio >= 0.25, `ratio ${r.ratio}`);
    assert.equal(r.check.gate, 'PASS');
    assert.equal(r.check.exitCode, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('context-pack-boot-scope TASK-013 the boot-scope report states the reduction gate; parseReport still reads it', () => {
  const r = measure({ root: ROOT, ...quick, contextRunner: t013LowPack(), method: T008_BOOT() });
  const text = renderReport(r, { generatedAt: T012_AT, method: T008_BOOT() });
  const lines = text.split('\n');
  assert.ok(lines.includes('## Totals (gated: reduction >= 25%, unrounded)'));
  assert.ok(lines.includes(`- Gate: FAIL (reduction >= 25%, ratio ${r.ratio.toFixed(6)} unrounded)`));
  assert.equal(reportMatches(r, parseReport(text)), true);
  const a = renderReport(measure({ root: ROOT, ...quick }), { generatedAt: T012_AT }).split('\n');
  assert.ok(a.includes('## Totals (gated: after sum <= before sum)'));
  assert.ok(a.some((l) => /^- Gate: (PASS|FAIL) \(after <= before\)$/.test(l)));
});

test('context-pack-boot-scope TASK-013 the adoption --check gate line is unchanged', () => {
  const dir = mkdtempSync(join(tmpdir(), 'measure-boot-'));
  try {
    const out = join(dir, 'measurement.md');
    writeReport(measure({ root: ROOT, ...quick, contextRunner: t013Pack(0) }), out, {});
    const io = capture();
    const code = run(['--check', out], { root: ROOT, ...quick, contextRunner: t013Pack(0), log: io.log });
    assert.ok(io.lines.includes('gate: PASS (after <= before)'), io.text());
    assert.ok(io.lines.includes('match: yes'));
    assert.equal(code, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------- context-pack-boot-scope TASK-014: --slice, [out], failOnDegraded

const t014Counting = () => {
  const calls = [];
  return { calls, contextRunner: (root, arg) => (calls.push(arg), { status: 0, stdout: PACK, stderr: '' }), headRunner: () => (calls.push('HEAD'), HEAD) };
};
const t014Mask = (text) => text.replace(/^- Generated: .*$/m, '- Generated: X').replaceAll(/ at \d{4}-\d\d-\d\dT[^,]+, reported/g, ' at X, reported');

test('context-pack-boot-scope TASK-014 an unknown --slice exits 2 naming the id and the registered methods, before any run or write', () => {
  for (const extra of [[], ['--check']]) {
    const root = mkdtempSync(join(tmpdir(), 'measure-boot-root-'));
    const dir = mkdtempSync(join(tmpdir(), 'measure-boot-'));
    try {
      const out = join(dir, 'm.md');
      for (const argv of [['--slice', 'no-such-slice', ...extra], [out, '--slice', 'no-such-slice', ...extra]]) {
        const c = t014Counting();
        const io = capture();
        const errs = capture();
        const code = run(argv, { root, ...quick, ...c, treeReader: () => assert.fail('tree read'), metricsRunner: () => assert.fail('metrics'), log: io.log, error: errs.log });
        assert.equal(code, 2);
        assert.deepEqual(errs.lines, ['measure-boot: no registered method for slice no-such-slice; registered: context-pack-adoption, context-pack-boot-scope']);
        assert.deepEqual(io.lines, []);
        assert.deepEqual(c.calls, [], 'no git or pack run');
      }
      assert.deepEqual(readdirSync(root), [], 'nothing written at the default path');
      assert.deepEqual(readdirSync(dir), [], 'nothing written at the given path');
    } finally {
      rmSync(root, { recursive: true, force: true });
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('context-pack-boot-scope TASK-014 an inherited object key is not a registered slice', () => {
  const root = mkdtempSync(join(tmpdir(), 'measure-boot-root-'));
  try {
    const errs = capture();
    assert.equal(run(['--slice', 'toString', '--check'], { root, ...quick, log: () => {}, error: errs.log }), 2);
    assert.match(errs.text(), /no registered method for slice toString/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

const t014Degraded = (where) => (root, arg) => {
  const isQuery = arg.startsWith('design decision ADR ');
  const degraded = where === 'slice' ? !isQuery : isQuery;
  return { status: 0, stdout: degraded ? 'degraded: index stale\n' + PACK : PACK, stderr: '' };
};

test('context-pack-boot-scope TASK-014 a degraded slice pack or query pack fails boot-scope with exit 2 and writes nothing', () => {
  for (const where of ['slice', 'query']) {
    for (const extra of [[], ['--check']]) {
      const dir = mkdtempSync(join(tmpdir(), 'measure-boot-'));
      try {
        const out = join(dir, 'm.md');
        const errs = capture();
        const code = run([out, '--slice', 'context-pack-boot-scope', ...extra], { root: ROOT, ...quick, contextRunner: t014Degraded(where), log: () => {}, error: errs.log });
        assert.equal(code, 2, `${where} ${extra}`);
        assert.match(errs.text(), /^measure-boot-context: asdd context .+ printed a degraded: line; re-sync the knowledge index \(asdd knowledge sync\)$/);
        assert.deepEqual(readdirSync(dir), []);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  }
});

test('context-pack-boot-scope TASK-014 the adoption method ignores a degraded line', () => {
  const dir = mkdtempSync(join(tmpdir(), 'measure-boot-'));
  try {
    const out = join(dir, 'm.md');
    const errs = capture();
    assert.equal(run([out], { root: ROOT, ...quick, contextRunner: t014Degraded('slice'), log: () => {}, error: errs.log }), 0);
    assert.equal(existsSync(out), true);
    assert.deepEqual(errs.lines, []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('context-pack-boot-scope TASK-014 [out] overrides the method report path in write and --check modes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'measure-boot-'));
  try {
    const outA = join(dir, 'a.md');
    const outB = join(dir, 'b.md');
    const io = capture();
    assert.equal(run([outA], { root: ROOT, ...quick, log: io.log }), 0);
    assert.ok(io.text().split('\n').includes(`wrote ${outA}`));
    assert.doesNotMatch(readFileSync(outA, 'utf8'), /^- Method:/m);
    const io2 = capture();
    assert.equal(run([outB, '--slice', 'context-pack-boot-scope'], { root: ROOT, ...quick, log: io2.log }), 0);
    assert.ok(io2.text().split('\n').includes(`wrote ${outB}`));
    assert.ok(readFileSync(outB, 'utf8').split('\n').includes('- Method: `context-pack-boot-scope`'));
    const before = snapshot(dir);
    for (const [argv, label] of [[['--check', outA], 'adoption'], [['--check', outB, '--slice', 'context-pack-boot-scope'], 'boot-scope']]) {
      const c = capture();
      run(argv, { root: ROOT, ...quick, log: c.log });
      assert.ok(c.lines.includes('match: yes'), `${label}: ${c.text()}`);
    }
    // the boot-scope report read with the adoption method does not match (the path really is read)
    const c = capture();
    assert.equal(run(['--check', outB], { root: ROOT, ...quick, log: c.log }), 1);
    assert.ok(c.lines.includes('match: no'));
    assert.deepEqual(snapshot(dir), before);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('context-pack-boot-scope TASK-014 --json adds method and the unrounded ratio for every method', () => {
  const dir = mkdtempSync(join(tmpdir(), 'measure-boot-'));
  try {
    for (const slice of ['context-pack-adoption', 'context-pack-boot-scope']) {
      const out = join(dir, `${slice}.md`);
      for (const argv of [[out, '--json', '--slice', slice], ['--check', '--json', out, '--slice', slice]]) {
        const io = capture();
        run(argv, { root: ROOT, ...quick, log: io.log });
        const j = JSON.parse(io.text());
        assert.equal(j.method, slice);
        assert.equal(j.ratio, j.before_sum > 0 ? (j.before_sum - j.after_sum) / j.before_sum : 0);
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('context-pack-boot-scope TASK-014 adoption parity', async () => {
  const old = await loadBaselineModule();
  assert.equal(old.MEASURE_METHODS, undefined);
  const dir = mkdtempSync(join(tmpdir(), 'measure-boot-parity-'));
  try {
    const tmpA = join(dir, 'a.md');
    const tmpB = join(dir, 'b.md');
    const ioNew = capture();
    const ioOld = capture();
    const codeNew = run([tmpA], { root: ROOT, ...quick, log: ioNew.log, error: ioNew.log });
    const codeOld = old.run([tmpB], { root: ROOT, ...quick, log: ioOld.log, error: ioOld.log });
    assert.equal(codeNew, codeOld);
    const norm = (lines, p) => lines.map((l) => l.replaceAll(p, '<OUT>'));
    assert.deepStrictEqual(norm(ioNew.lines, tmpA), norm(ioOld.lines, tmpB));
    assert.ok(ioNew.text().split('\n').includes(`wrote ${tmpA}`));
    assert.strictEqual(t014Mask(readFileSync(tmpA, 'utf8')), t014Mask(readFileSync(tmpB, 'utf8')));

    const checkNew = capture();
    const checkOld = capture();
    const cNew = run(['--check', tmpA], { root: ROOT, ...quick, log: checkNew.log, error: checkNew.log });
    const cOld = old.run(['--check', tmpA], { root: ROOT, ...quick, log: checkOld.log, error: checkOld.log });
    assert.equal(cNew, cOld);
    // query-hygiene T014: the baseline predates the (not gated) pack drift line, the one line it may add after match:
    const drift = checkNew.lines.filter((l) => l.startsWith('pack drift: '));
    assert.ok(drift.length <= 1);
    if (drift.length) assert.equal(checkNew.lines.at(-1), drift[0]);
    assert.deepStrictEqual(checkNew.lines.filter((l) => !l.startsWith('pack drift: ')), checkOld.lines);
    assert.ok(checkNew.lines.includes('match: yes'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// context-pack-query-hygiene T001 (REQ-003 AC2/AC3/AC5/AC7, design 9.4 item 1): `--check` reproduces both tracked
// reports from their recorded totals and pinned rows, with no `asdd context` run. Red until TASK-012 lands.
const t001ContextRunner = () => {
  throw new Error('asdd context must not run for --check totals');
};
const t001DriftRunner = () => ({ status: 0, stdout: '', stderr: '' });
const t001Check = (id) => {
  const method = MEASURE_METHODS[id];
  const r = checkMeasurement({ root: ROOT, method, requireReport: true, contextRunner: t001ContextRunner, driftRunner: t001DriftRunner });
  return { method, r };
};
const t001AssertCheckAndClean = (method, r) => {
  assert.equal(r.check.gate, 'PASS');
  assert.equal(r.check.match, 'yes');
  assert.equal(r.check.exitCode, 0);
  // throws on a non-zero exit, so a passing call is the exit-0 proof that the report bytes are unchanged
  execFileSync('git', ['diff', '--exit-code', '--', method.reportPath], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
};

test('query-hygiene T001 adoption report reproduces', () => {
  const { method, r } = t001Check('context-pack-adoption');
  assert.equal(r.before_sum, 4648148);
  assert.equal(r.after_sum, 4356055);
  assert.equal(r.reduction_pct, 6.28);
  t001AssertCheckAndClean(method, r);
});

test('query-hygiene T001 boot-scope report reproduces', () => {
  const { method, r } = t001Check('context-pack-boot-scope');
  assert.equal(r.before_sum, 4821412);
  assert.equal(r.after_sum, 3315790);
  assert.ok(r.ratio >= 0.25, `ratio ${r.ratio}`);
  assert.equal(r.reduction_pct, 31.23);
  t001AssertCheckAndClean(method, r);
});

// context-pack-query-hygiene T005 (REQ-003 AC1/AC7/AC9, design 3.2 steps 1-2, 7): the commit file view and the
// working-tree file view, each `{ isFile, readText, list }`. Not yet wired into the resolvers or measure().
const T005_COMMIT = '2d7484b2995d66c66816419732369ac4ded34ff6';
const T005_PINNED = '.harness/state/registry.json';
const T005_SPEC = '.harness/specs/context-pack-adoption/design.md';
const t005Mod = () => import('./measure-boot-context.mjs');
const t005Exit2 = (fn, re) => assert.throws(fn, (e) => e.exitCode === 2 && (!re || re.test(e.message)));

test('query-hygiene T005 commitFs reads tracked files from git objects at the commit', async () => {
  const { commitFs } = await t005Mod();
  const fs = commitFs(ROOT, T005_COMMIT, new Map([[T005_PINNED, 123]]));
  assert.equal(fs.isFile(T005_SPEC), true);
  const text = fs.readText(T005_SPEC);
  assert.equal(text, git(ROOT, 'show', `${T005_COMMIT}:${T005_SPEC}`));
  assert.equal(fs.readText(T005_SPEC), text); // memoized
  assert.ok(fs.tree.tracked.has(T005_SPEC), 'tree exposes the tracked set for reuse');
  assert.equal(fs.isFile('.harness/specs/context-pack-adoption'), false, 'directories are not files');
});

test('query-hygiene T005 commitFs: untracked unpinned paths do not exist', async () => {
  const { commitFs } = await t005Mod();
  const fs = commitFs(ROOT, T005_COMMIT, [T005_PINNED]);
  const absent = '.harness/specs/context-pack-boot-scope/design.md';
  assert.ok(existsSync(join(ROOT, absent)), 'present in the working tree, so the test is meaningful');
  assert.equal(fs.isFile(absent), false);
  assert.deepEqual(fs.list('.harness/specs/context-pack-boot-scope'), ['intent.md', 'tasks.md']);
  const specs = fs.list('.harness/specs');
  assert.ok(!specs.includes('context-pack-query-hygiene'), 'slice created after the commit is absent');
  assert.ok(specs.includes('context-pack-adoption') && specs.includes('README.md'));
  assert.deepEqual(specs, [...specs].sort());
  assert.deepEqual(fs.list('no/such/dir'), []);
  t005Exit2(() => fs.readText(absent));
});

test('query-hygiene T005 commitFs: a Pinned path is a file but its text cannot be reproduced', async () => {
  const { commitFs } = await t005Mod();
  for (const pinned of [new Map([[T005_PINNED, 9]]), new Set([T005_PINNED]), [T005_PINNED]]) {
    const fs = commitFs(ROOT, T005_COMMIT, pinned);
    assert.equal(fs.isFile(T005_PINNED), true);
    assert.ok(fs.list('.harness/state').includes('registry.json'));
    t005Exit2(() => fs.readText(T005_PINNED), /^cannot reproduce: \.harness\/state\/registry\.json is pinned by bytes only$/);
  }
});

test('query-hygiene T005 commitFs rejects an unsafe commit before any git run', async () => {
  const { commitFs } = await t005Mod();
  let calls = 0;
  const spy = () => { calls++; return { tracked: new Set() }; };
  for (const bad of ['--output=x', 'HEAD', 'abc', 'ABCDEF1', `${'a'.repeat(41)}`, '2d7484b\n']) {
    t005Exit2(() => commitFs(ROOT, bad, [], spy));
  }
  assert.equal(calls, 0);
});

test('query-hygiene T005 commitFs rejects a tracked path containing a newline', async () => {
  const { commitFs } = await t005Mod();
  const reader = () => ({ tracked: new Set(['a.md', 'bad\nname.md']), read: () => new Map() });
  t005Exit2(() => commitFs(ROOT, T005_COMMIT, [], reader));
});

test('query-hygiene T005 module source has no execSync( and no shell: true', () => {
  const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'measure-boot-context.mjs'), 'utf8');
  assert.ok(!src.includes('execSync('), 'execSync( found');
  assert.ok(!/shell:\s*true/.test(src), 'shell: true found');
});

test('query-hygiene T005 workTreeFs reads the working tree', async () => {
  const { workTreeFs } = await t005Mod();
  const fs = workTreeFs(ROOT);
  assert.equal(fs.isFile('package.json'), true);
  assert.equal(fs.isFile('.harness/specs'), false);
  assert.equal(fs.isFile('no/such/file.md'), false);
  assert.equal(fs.readText('package.json'), readFileSync(join(ROOT, 'package.json'), 'utf8'));
  const specs = fs.list('.harness/specs');
  assert.ok(specs.includes('context-pack-query-hygiene'));
  assert.deepEqual(specs, readdirSync(join(ROOT, '.harness/specs')).sort());
  assert.deepEqual(fs.list('no/such/dir'), []);
});

// context-pack-query-hygiene T007 (REQ-003 AC1, design 2 Set resolvers row, 3.2, ADR-003): the set resolvers read
// only through a file view; the commit view yields only paths tracked at the recorded commit or pinned by the report.
const T007_ADOPTION_COMMIT = '2d7484b2995d66c66816419732369ac4ded34ff6';
const t007Report = (id) => parseReport(readFileSync(join(ROOT, MEASURE_METHODS[id].reportPath), 'utf8'));
const t007Tracked = (commit) => new Set(execFileSync('git', ['ls-tree', '-r', '--name-only', commit], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean));

test('query-hygiene T007 context-pack before sets at the adoption commit list only tracked or pinned paths', async () => {
  const { commitFs, resolveBeforeSet: rbs } = await t005Mod();
  const { pinned } = t007Report('context-pack-adoption');
  const tracked = t007Tracked(T007_ADOPTION_COMMIT);
  const fs = commitFs(ROOT, T007_ADOPTION_COMMIT, pinned);
  for (const profile of SLICE_MODE_PROFILES) {
    const files = rbs(ROOT, 'context-pack', profile, fs);
    assert.ok(files.length > 0, profile);
    for (const rel of files) {
      assert.ok(tracked.has(rel) || pinned.has(rel), `${profile}: ${rel} neither tracked at the commit nor pinned`);
      assert.ok(!rel.startsWith('.harness/specs/context-pack-query-hygiene/'), `${profile}: ${rel}`);
      assert.ok(rel !== '.harness/specs/context-pack-boot-scope/design.md' && rel !== '.harness/specs/context-pack-boot-scope/requirements.md', `${profile}: ${rel}`);
    }
  }
});

test('query-hygiene T007 default file view keeps the working-tree before set', async () => {
  const { workTreeFs, resolveBeforeSet: rbs } = await t005Mod();
  for (const profile of SLICE_MODE_PROFILES) {
    assert.deepEqual(rbs(ROOT, 'context-pack', profile, workTreeFs(ROOT)), resolveBeforeSet(ROOT, 'context-pack', profile), profile);
  }
});

test('query-hygiene T007 checkAppendixA through the boot-scope commit view returns 7 rows', async () => {
  const { commitFs } = await t005Mod();
  const report = t007Report('context-pack-boot-scope');
  assert.match(report.commit, /^9f03a04/);
  const fs = commitFs(ROOT, report.commit, report.pinned);
  const rows = checkAppendixA(ROOT, fs);
  assert.equal(rows.length, 7);
  assert.deepEqual(rows.map((r) => r.profile), Object.keys(BOOT_SCOPE_STEERING));
  assert.deepEqual(tagScopedSet(ROOT, 'design', ['quality-gates.md'], fs), bootScopeRow('asdd-design-agent'));
});

test('query-hygiene T007 resolvers read no file outside the given view', async () => {
  const { resolveBeforeSetDetailed } = await t005Mod();
  // A view with no files at all: every resolver must answer from it alone (no working-tree fallback).
  const empty = { isFile: () => false, readText: (rel) => { throw new Error(`read ${rel}`); }, list: () => [] };
  for (const profile of SLICE_MODE_PROFILES) {
    const r = resolveBeforeSetDetailed(ROOT, 'context-pack', profile, empty);
    assert.deepEqual(r.files, [], profile);
  }
  assert.deepEqual(tagScopedSet(ROOT, 'design', [], empty), []);
});

// context-pack-query-hygiene T009 (REQ-003 AC2/AC4): parseReport also returns the Pack lines of the
// `## Per-pair file lists` section as `packs` (unquoted arg -> tokens) and `packConflicts` (sorted args with two values).
const t009Read = (rel) => parseReport(readFileSync(join(ROOT, rel), 'utf8'));
const t009Report = (sections) => ['# r', '', '- Before sum: 1', '- After sum: 1', '', ...sections].join('\n');

test('query-hygiene T009 the tracked adoption report yields one Pack per baseline slice', () => {
  const parsed = t009Read('.harness/specs/context-pack-adoption/measurement.md');
  assert.ok(parsed.packs instanceof Map);
  assert.deepEqual([...parsed.packs.keys()].sort(), [...BASELINE_SLICES].sort());
  assert.equal(parsed.packs.get('context-pack'), 7754);
  for (const v of parsed.packs.values()) assert.ok(Number.isInteger(v));
  assert.deepEqual(parsed.packConflicts, []);
});

test('query-hygiene T009 the tracked boot-scope report yields 16 Packs (slices + design decision ADR <slice>)', () => {
  const parsed = t009Read('.harness/specs/context-pack-boot-scope/measurement.md');
  const want = [...BASELINE_SLICES, ...BASELINE_SLICES.map((s) => `design decision ADR ${s}`)].sort();
  assert.deepEqual([...parsed.packs.keys()].sort(), want);
  assert.equal(parsed.packs.get('design decision ADR context-pack'), 7892);
  assert.deepEqual(parsed.packConflicts, []);
});

test('query-hygiene T009 two lines of one arg with different tokens are a conflict; equal tokens are not', () => {
  const text = t009Report([
    '## Per-pair file lists', '',
    '### a x p1', '', 'After (1 tokens):', '',
    '- `asdd context zeta --budget 8000 (stdout)` 10',
    '- `asdd context "design decision ADR zeta" --budget 8000 (stdout)` 5',
    '- `asdd context alpha --budget 8000 (stdout)` 3',
    '', '### a x p2', '', 'After (1 tokens):', '',
    '- `asdd context zeta --budget 8000 (stdout)` 11',
    '- `asdd context "design decision ADR zeta" --budget 8000 (stdout)` 6',
    '- `asdd context alpha --budget 8000 (stdout)` 3',
  ]);
  const parsed = parseReport(text);
  assert.deepEqual(parsed.packConflicts, ['design decision ADR zeta', 'zeta']);
  assert.equal(parsed.packs.get('alpha'), 3);
  assert.ok(!parsed.packConflicts.includes('alpha'));
});

test('query-hygiene T009 a Pack-like line outside the Per-pair file lists section is ignored', () => {
  const text = t009Report([
    '## Per-pair tokens', '',
    '- `asdd context outside --budget 8000 (stdout)` 9', '',
    '## Per-pair file lists', '',
    '- `asdd context inside --budget 8000 (stdout)` 4', '',
    '## Later', '',
    '- `asdd context after --budget 8000 (stdout)` 2',
  ]);
  const parsed = parseReport(text);
  assert.deepEqual([...parsed.packs.entries()], [['inside', 4]]);
  assert.deepEqual(parsed.packConflicts, []);
  const none = parseReport(t009Report(['- `asdd context nowhere --budget 8000 (stdout)` 1']));
  assert.equal(none.packs.size, 0);
  assert.deepEqual(none.packConflicts, []);
});

test('query-hygiene T009 renderReport -> parseReport round-trips the Pack tokens and keeps the other fields', () => {
  const r = measure({ root: ROOT, ...quick });
  const generatedAt = '2026-12-04T00:00:00.000Z';
  const extra = { path: 'asdd context "design decision ADR context-pack" --budget 8000 (stdout)', tokens: 42 };
  const pairs = r.pairs.map((p, i) => (i === 0 ? { ...p, after: { ...p.after, files: [...p.after.files, extra] } } : p));
  const parsed = parseReport(renderReport({ ...r, pairs }, { generatedAt }));
  const want = new Map();
  for (const p of pairs) {
    for (const f of p.after.files) {
      const m = /^asdd context (?:"([^"]+)"|(\S+)) --budget 8000 \(stdout\)$/.exec(f.path);
      if (m) want.set(m[1] ?? m[2], f.tokens);
    }
  }
  assert.equal(want.get('context-pack'), 100);
  assert.equal(want.get('design decision ADR context-pack'), 42);
  assert.deepEqual(parsed.packs, want);
  assert.deepEqual(parsed.packConflicts, []);
  assert.equal(reportMatches({ ...r, pairs }, parsed), true);
  assert.deepEqual(Object.keys(parsed).sort(), ['after_sum', 'before_sum', 'commit', 'method', 'packConflicts', 'packs', 'pairs', 'pinned']);
});

// context-pack-query-hygiene T010 (REQ-003 AC2, REQ-004 AC1/AC3, design 2, 3.2, ADR-003): measure() takes a file view
// `fs` and a pack-size source `packTokens(arg)`; `recordedPacks` answers from a report's Pack lines and never runs
// anything, `livePacks` keeps today's `asdd context` run (write mode).
const T010_ADOPTION = '.harness/specs/context-pack-adoption/measurement.md';
const T010_BOOT = '.harness/specs/context-pack-boot-scope/measurement.md';
const t010Throwing = () => {
  throw new Error('contextRunner must not run');
};
const t010PackArg = (path) => {
  const m = /^asdd context (?:"([^"]+)"|(\S+)) --budget 8000 \(stdout\)$/.exec(path);
  return m ? m[1] ?? m[2] : null;
};

test('query-hygiene T010 recordedPacks: Pack line tokens, missing args -> 0, conflicting args -> first value', async () => {
  const { recordedPacks } = await t005Mod();
  const parsed = { packs: new Map([['alpha', 3], ['zeta', 10]]), packConflicts: ['zeta'] };
  const src = recordedPacks(parsed);
  assert.equal(src.tokens('alpha'), 3);
  assert.equal(src.tokens('zeta'), 10);
  assert.equal(src.tokens('design decision ADR zeta'), 0);
  assert.equal(src.tokens('alpha'), 3);
  assert.deepEqual([...src.missing], ['design decision ADR zeta']);
  assert.deepEqual([...src.conflicting], ['zeta']);
  assert.ok(src.missing instanceof Set && src.conflicting instanceof Set);
});

test('query-hygiene T010 measure with recorded adoption packs never calls the context runner', async () => {
  const { recordedPacks } = await t005Mod();
  const parsed = parseReport(readFileSync(join(ROOT, T010_ADOPTION), 'utf8'));
  const src = recordedPacks(parsed);
  const r = measure({ root: ROOT, ...quick, contextRunner: t010Throwing, packTokens: src.tokens });
  assert.equal(r.pairs.length, SLICE_MODE_PROFILES.length);
  for (const p of r.pairs) {
    const packs = p.after.files.filter((f) => t010PackArg(f.path) !== null);
    assert.equal(packs.length, 1, p.profile);
    assert.equal(packs[0].tokens, parsed.packs.get(t010PackArg(packs[0].path)), p.profile);
    assert.equal(packs[0].tokens, 7754);
  }
  assert.deepEqual([...src.missing], []);
  assert.deepEqual([...src.conflicting], []);
});

test('query-hygiene T010 measure with recorded boot-scope packs counts the query pack from its Pack line', async () => {
  const { recordedPacks } = await t005Mod();
  const parsed = parseReport(readFileSync(join(ROOT, T010_BOOT), 'utf8'));
  const src = recordedPacks(parsed);
  const method = MEASURE_METHODS['context-pack-boot-scope'];
  const r = measure({ root: ROOT, ...quick, method, contextRunner: t010Throwing, packTokens: src.tokens });
  const seen = new Set();
  for (const p of r.pairs) {
    for (const f of p.after.files) {
      const arg = t010PackArg(f.path);
      if (arg === null) continue;
      seen.add(arg);
      assert.equal(f.tokens, parsed.packs.get(arg), `${p.profile} ${arg}`);
    }
  }
  assert.deepEqual([...seen].sort(), ['context-pack', 'design decision ADR context-pack']);
  assert.deepEqual([...src.missing], []);
});

test('query-hygiene T010 measure checks the baseline spec directories through the file view', async () => {
  const { workTreeFs } = await t005Mod();
  const real = workTreeFs(ROOT);
  const noSpecs = { ...real, list: (dirRel) => (dirRel === '.harness/specs' ? [] : real.list(dirRel)) };
  assert.throws(
    () => measure({ root: ROOT, ...quick, contextRunner: t010Throwing, fs: noSpecs }),
    (e) => e.exitCode === 2 && /baseline slice spec directory \.harness\/specs\/context-pack\/ is missing/.test(e.message),
  );
});

test('query-hygiene T010 measure reuses fs.tree instead of a second tree read', async () => {
  const { workTreeFs } = await t005Mod();
  let reads = 0;
  const tree = { tracked: new Set(), read: () => new Map() };
  const fs = { ...workTreeFs(ROOT), tree };
  const treeReader = () => {
    reads += 1;
    return tree;
  };
  measure({ root: ROOT, ...quick, fs, treeReader });
  assert.equal(reads, 0);
});

test('query-hygiene T010 write mode runs each distinct live pack once and writes only the out path', () => {
  const dir = mkdtempSync(join(tmpdir(), 'measure-boot-t010-'));
  const out = join(dir, 'measurement.md');
  const reports = [T010_ADOPTION, T010_BOOT].map((rel) => [rel, readFileSync(join(ROOT, rel), 'utf8')]);
  const status = git(ROOT, 'status', '--porcelain', '--', '.harness/specs');
  const calls = [];
  const contextRunner = (root, arg) => {
    calls.push(arg);
    return okContext();
  };
  try {
    const c = capture();
    const code = run([out, '--slice', 'context-pack-boot-scope'], { root: ROOT, ...stubs, slices: ['context-pack'], contextRunner, log: c.log, error: c.log });
    assert.equal(code, 0, c.text());
    assert.deepEqual(calls, ['context-pack', 'design decision ADR context-pack']);
    assert.deepEqual(readdirSync(dir), ['measurement.md']);
    for (const [rel, text] of reports) assert.equal(readFileSync(join(ROOT, rel), 'utf8'), text, rel);
    assert.equal(git(ROOT, 'status', '--porcelain', '--', '.harness/specs'), status);
    assert.match(readFileSync(out, 'utf8'), /`asdd context "design decision ADR context-pack" --budget 8000 \(stdout\)` 100/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// context-pack-query-hygiene T012 (REQ-003 AC1/AC2/AC4/AC6/AC8, design 3.2 steps 1-4, 6, 9.2, ADR-003): with a
// Recorded commit, `--check` measures through `commitFs` at that commit with the report's Pack lines; a missing or
// conflicting Pack line fails closed. The clone fixture records its own HEAD, so its commit is a real local commit.
const t012Throwing = () => {
  throw new Error('asdd context must not run for --check');
};
const t012BootLabel = 'asdd context "design decision ADR context-pack" --budget 8000';
const t012Write = (fx, method = DEFAULT_METHOD) => {
  const out = join(fx.dir, 'measurement.md');
  writeMeasurement({ root: fx.repo, ...f02, method, outPath: out });
  return { out, text: readFileSync(out, 'utf8') };
};
const t012Check = (fx, out, method = DEFAULT_METHOD, extra = {}) =>
  checkMeasurement({ root: fx.repo, ...f02, method, outPath: out, contextRunner: t012Throwing, ...extra });

test('query-hygiene T012 an unchanged report reproduces from its Recorded commit with no asdd context run', () => {
  const fx = cloneFixture();
  try {
    const { out, text } = t012Write(fx);
    const r = t012Check(fx, out);
    assert.equal(r.commit, HEAD);
    assert.equal(r.check.match, 'yes');
    assert.equal(r.check.exitCode, 0);
    assert.deepEqual(r.check.packs_missing, []);
    assert.deepEqual(r.check.packs_conflicting, []);
    assert.deepEqual(r.unpinned, []);
    assert.equal(readFileSync(out, 'utf8'), text);
  } finally {
    rmSync(fx.dir, { recursive: true, force: true });
  }
});

test('query-hygiene T012 a missing Pack line gives match: no and exit 1 (adoption)', () => {
  const fx = cloneFixture();
  try {
    const { out, text } = t012Write(fx);
    const edited = text.replaceAll(/^- `asdd context context-pack --budget 8000 \(stdout\)` \d+\n/gm, '');
    assert.notEqual(edited, text);
    writeFileSync(out, edited);
    const r = t012Check(fx, out);
    assert.deepEqual(r.check.packs_missing, ['asdd context context-pack --budget 8000']);
    assert.equal(r.check.match, 'no');
    assert.equal(r.check.exitCode, 1);
    const io = capture();
    assert.equal(run(['--check', out], { root: fx.repo, ...f02, contextRunner: t012Throwing, log: io.log, error: io.log }), 1);
    assert.match(io.text(), /^match: no$/m);
  } finally {
    rmSync(fx.dir, { recursive: true, force: true });
  }
});

test('query-hygiene T012 a missing query Pack line gives match: no and exit 1 (boot-scope), label quoted', () => {
  const fx = cloneFixture();
  try {
    const method = MEASURE_METHODS['context-pack-boot-scope'];
    const { out, text } = t012Write(fx, method);
    assert.equal(t012Check(fx, out, method, { requireReport: true }).check.match, 'yes');
    const edited = text.replaceAll(/^- `asdd context "design decision ADR context-pack" --budget 8000 \(stdout\)` \d+\n/gm, '');
    assert.notEqual(edited, text);
    writeFileSync(out, edited);
    const r = t012Check(fx, out, method, { requireReport: true });
    assert.deepEqual(r.check.packs_missing, [t012BootLabel]);
    assert.equal(r.check.match, 'no');
    assert.equal(r.check.exitCode, 1);
  } finally {
    rmSync(fx.dir, { recursive: true, force: true });
  }
});

test('query-hygiene T012 conflicting Pack lines give match: no even when every total matches', () => {
  const fx = cloneFixture();
  try {
    const { out, text } = t012Write(fx);
    const lines = text.split('\n');
    const at = lines.map((l, i) => (/^- `asdd context context-pack --budget 8000 \(stdout\)` \d+$/.test(l) ? i : -1)).filter((i) => i >= 0);
    assert.ok(at.length > 1);
    lines[at[1]] = lines[at[1]].replace(/\d+$/, (n) => String(Number(n) + 1)); // file list only; totals untouched
    writeFileSync(out, lines.join('\n'));
    const r = t012Check(fx, out);
    assert.equal(reportMatches(r, parseReport(lines.join('\n'))), true);
    assert.deepEqual(r.check.packs_conflicting, ['asdd context context-pack --budget 8000']);
    assert.deepEqual(r.check.packs_missing, []);
    assert.equal(r.check.match, 'no');
    assert.equal(r.check.exitCode, 1);
  } finally {
    rmSync(fx.dir, { recursive: true, force: true });
  }
});

test('query-hygiene T012 an untracked set file absent from the Pinned table is not counted', () => {
  const fx = cloneFixture();
  try {
    const { out } = t012Write(fx);
    const extra = 'docs/architecture/zz-untracked-t012.md';
    fx.put(extra, 'x'.repeat(40_000));
    const io = capture();
    const code = run(['--check', '--json', out], { root: fx.repo, ...f02, contextRunner: t012Throwing, log: io.log, error: io.log });
    const r = JSON.parse(io.text());
    assert.equal(code, 0);
    assert.equal(r.check.match, 'yes');
    assert.deepEqual(r.unpinned, []);
    for (const p of r.pairs) for (const side of [p.before, p.after]) assert.ok(!side.files.some((f) => f.path === extra), p.profile);
  } finally {
    rmSync(fx.dir, { recursive: true, force: true });
  }
});

test('query-hygiene T012 a resolver needing the text of a Pinned-only path exits 2', () => {
  const fx = cloneFixture();
  try {
    const { out, text } = t012Write(fx);
    const pinnedOnly = '.harness/steering/zz-pinned-t012.md';
    const edited = text.replace(/^(\| `\.harness\/state\/registry\.json` \| \d+ \|)$/m, `$1\n| \`${pinnedOnly}\` | 12 |`);
    assert.notEqual(edited, text);
    writeFileSync(out, edited);
    assert.throws(() => t012Check(fx, out), (e) => e.exitCode === 2 && e.message.includes(`cannot reproduce: ${pinnedOnly} is pinned by bytes only`));
    const io = capture();
    assert.equal(run(['--check', out], { root: fx.repo, ...f02, contextRunner: t012Throwing, log: io.log, error: io.log }), 2);
    assert.match(io.text(), /cannot reproduce/);
    assert.equal(readFileSync(out, 'utf8'), edited);
  } finally {
    rmSync(fx.dir, { recursive: true, force: true });
  }
});

test('query-hygiene T012 an invalid Recorded commit exits 2 before any git or asdd context run', () => {
  const dir = mkdtempSync(join(tmpdir(), 'measure-boot-t012-'));
  try {
    const out = join(dir, 'measurement.md');
    const text = readFileSync(join(ROOT, DEFAULT_METHOD.reportPath), 'utf8').replace(/^- Commit: `[^`]+`/m, '- Commit: `--output=x`');
    writeFileSync(out, text);
    const calls = [];
    const spy = (name) => (...a) => {
      calls.push(name);
      throw new Error(`${name} must not run`);
    };
    const deps = { root: ROOT, ...quick, treeReader: spy('treeReader'), headRunner: spy('headRunner'), contextRunner: spy('contextRunner') };
    assert.throws(() => checkMeasurement({ ...deps, outPath: out }), (e) => e.exitCode === 2 && /invalid recorded commit/.test(e.message));
    const io = capture();
    assert.equal(run(['--check', out], { ...deps, log: io.log, error: io.log }), 2);
    assert.deepEqual(calls, []);
    assert.deepEqual(readdirSync(dir), ['measurement.md']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('query-hygiene T012 two --check runs print identical totals', () => {
  const fx = cloneFixture();
  try {
    const { out } = t012Write(fx);
    const once = () => {
      const io = capture();
      const code = run(['--check', out], { root: fx.repo, ...f02, contextRunner: t012Throwing, log: io.log, error: io.log });
      return [code, io.text()];
    };
    const a = once();
    const b = once();
    assert.deepEqual(b, a);
    assert.equal(a[0], 0);
    assert.match(a[1], /^before \d+ after \d+ reduction [\d.]+%$/m);
  } finally {
    rmSync(fx.dir, { recursive: true, force: true });
  }
});

// context-pack-query-hygiene T013 (REQ-005 AC1-AC3, design 3.2 step 5, 6, ADR-004): `check.pack_drift` sums live minus
// recorded tokens over the method's own distinct pack args, after the exit code is decided; it never changes gate,
// match, or exitCode, names the first failing pack, and never takes an arg from report text (SEC-09).
const t013Mod = await import('./measure-boot-context.mjs');
const T013_BOOT = MEASURE_METHODS['context-pack-boot-scope'];
const T013_QUERY = 'design decision ADR context-pack';
// a boot-scope variant with two query packs, so a failure on the 2nd pack leaves a 3rd that must not run
const T013_THREE = { ...T013_BOOT, extraPacks: (s) => [{ arg: `design decision ADR ${s}`, profiles: [KNOWLEDGE] }, { arg: `lessons ${s}`, profiles: [KNOWLEDGE] }] };
const t013Runner = (stdoutFor, calls = []) => (root, arg, budget) => {
  calls.push([arg, budget]);
  return { status: 0, stdout: stdoutFor(arg), stderr: '' };
};
const t013Verdict = (r) => ({ gate: r.check.gate, match: r.check.match, exitCode: r.check.exitCode });

test('query-hygiene T013 drift +N and -N leave gate, match and exitCode equal to a zero-drift run', () => {
  const fx = cloneFixture();
  try {
    const { out } = t012Write(fx, T013_BOOT);
    const check = (driftRunner) => t012Check(fx, out, T013_BOOT, { requireReport: true, driftRunner });
    const zero = check(t013Runner(() => PACK));
    assert.deepEqual(zero.check.pack_drift, { tokens: 0, packs: 2, degraded: 0 });
    const plusCalls = [];
    const plus = check(t013Runner(() => 'x'.repeat(800), plusCalls)); // 200 tokens per pack, recorded 100
    assert.deepEqual(plus.check.pack_drift, { tokens: 200, packs: 2, degraded: 0 });
    assert.deepEqual(plusCalls, [['context-pack', 8000], [T013_QUERY, 8000]]);
    const minus = check(t013Runner(() => 'x'.repeat(200))); // 50 tokens per pack
    assert.deepEqual(minus.check.pack_drift, { tokens: -100, packs: 2, degraded: 0 });
    assert.deepEqual(t013Verdict(zero), { gate: zero.check.gate, match: 'yes', exitCode: zero.check.exitCode });
    assert.deepEqual(t013Verdict(plus), t013Verdict(zero));
    assert.deepEqual(t013Verdict(minus), t013Verdict(zero));
    // a failing gate (adoption report edited to mismatch) keeps exit 1 whatever the drift
    const { out: aOut, text } = t012Write(fx);
    writeFileSync(aOut, text.replace(/^- After sum: (\d+)$/m, (_, n) => `- After sum: ${Number(n) + 1}`));
    const a0 = t012Check(fx, aOut, DEFAULT_METHOD, { driftRunner: t013Runner(() => PACK) });
    const a1 = t012Check(fx, aOut, DEFAULT_METHOD, { driftRunner: t013Runner(() => 'x'.repeat(4000)) });
    assert.equal(a0.check.match, 'no');
    assert.deepEqual(t013Verdict(a1), t013Verdict(a0));
    assert.deepEqual(a1.check.pack_drift, { tokens: 900, packs: 1, degraded: 0 });
  } finally {
    rmSync(fx.dir, { recursive: true, force: true });
  }
});

test('query-hygiene T013 a runner failing on the 2nd pack is unavailable, names it, and runs no further pack', () => {
  const fx = cloneFixture();
  try {
    const { out } = t012Write(fx, T013_THREE);
    const calls = [];
    const driftRunner = (root, arg) => {
      calls.push(arg);
      return calls.length === 2 ? { status: 3, stdout: '', stderr: 'boom' } : { status: 0, stdout: PACK, stderr: '' };
    };
    const zero = t012Check(fx, out, T013_THREE, { requireReport: true, driftRunner: t013Runner(() => PACK) });
    const r = t012Check(fx, out, T013_THREE, { requireReport: true, driftRunner });
    assert.deepEqual(calls, ['context-pack', T013_QUERY]);
    assert.deepEqual(r.check.pack_drift, { unavailable: `asdd context "${T013_QUERY}" --budget 8000`, status: 3 });
    assert.deepEqual(t013Verdict(r), t013Verdict(zero));
  } finally {
    rmSync(fx.dir, { recursive: true, force: true });
  }
});

test('query-hygiene T013 a runner that throws is unavailable with status null; a single-word arg is unquoted', () => {
  const fx = cloneFixture();
  try {
    const { out } = t012Write(fx);
    let n = 0;
    const r = t012Check(fx, out, DEFAULT_METHOD, { driftRunner: () => { n += 1; throw new Error('spawn failed'); } });
    assert.equal(n, 1);
    assert.deepEqual(r.check.pack_drift, { unavailable: 'asdd context context-pack --budget 8000', status: null });
    assert.equal(r.check.exitCode, 0);
    assert.equal(r.check.match, 'yes');
    const errored = t013Mod.packDrift(fx.repo, DEFAULT_METHOD, new Map([['context-pack', 100]]), () => ({ status: null, error: new Error('ENOENT') }), ['context-pack']);
    assert.deepEqual(errored, { unavailable: 'asdd context context-pack --budget 8000', status: null });
  } finally {
    rmSync(fx.dir, { recursive: true, force: true });
  }
});

test('query-hygiene T013 a degraded: output is counted, not fatal, even for a failOnDegraded method', () => {
  const fx = cloneFixture();
  try {
    const { out } = t012Write(fx, T013_BOOT);
    const degraded = `degraded: index stale\n${PACK}`;
    const r = t012Check(fx, out, T013_BOOT, { requireReport: true, driftRunner: t013Runner((arg) => (arg === T013_QUERY ? degraded : PACK)) });
    assert.deepEqual(r.check.pack_drift, { tokens: Math.ceil(Buffer.byteLength(degraded) / 4) - 100, packs: 2, degraded: 1 });
    assert.equal(r.check.exitCode, 0);
  } finally {
    rmSync(fx.dir, { recursive: true, force: true });
  }
});

test('query-hygiene T013 no Pack lines, no Recorded commit, or no report give no pack_drift and run no drift pack', () => {
  const fx = cloneFixture();
  const calls = [];
  const driftRunner = (root, arg) => (calls.push(arg), { status: 0, stdout: PACK, stderr: '' });
  try {
    const { out, text } = t012Write(fx);
    writeFileSync(out, text.replaceAll(/^- `asdd context [^\n]*\(stdout\)` \d+\n/gm, ''));
    const noPacks = t012Check(fx, out, DEFAULT_METHOD, { driftRunner });
    assert.equal(noPacks.check.match, 'no');
    assert.ok(!Object.hasOwn(noPacks.check, 'pack_drift'));
    writeFileSync(out, text.replace(/^- Commit: .*\n/m, ''));
    assert.equal(parseReport(readFileSync(out, 'utf8')).commit, null);
    const noCommit = checkMeasurement({ root: fx.repo, ...f02, outPath: out, driftRunner });
    assert.ok(!Object.hasOwn(noCommit.check, 'pack_drift'));
    rmSync(out);
    const noReport = checkMeasurement({ root: fx.repo, ...f02, outPath: out, driftRunner });
    assert.equal(noReport.check.match, 'n/a');
    assert.ok(!Object.hasOwn(noReport.check, 'pack_drift'));
    assert.deepEqual(calls, []);
  } finally {
    rmSync(fx.dir, { recursive: true, force: true });
  }
});

test('query-hygiene T013 packDrift takes its args from the method, never from report text', () => {
  const fx = cloneFixture();
  try {
    const { out, text } = t012Write(fx);
    const injected = text.replace(/^(- `asdd context context-pack --budget 8000 \(stdout\)` \d+)$/m, '$1\n- `asdd context "--output=evil" --budget 8000 (stdout)` 5\n- `asdd context unknown-slice --budget 8000 (stdout)` 7');
    assert.notEqual(injected, text);
    writeFileSync(out, injected);
    assert.ok(parseReport(injected).packs.has('unknown-slice'));
    const calls = [];
    const r = t012Check(fx, out, DEFAULT_METHOD, { driftRunner: t013Runner(() => PACK, calls) });
    assert.deepEqual(calls, [['context-pack', 8000]]);
    assert.deepEqual(r.check.pack_drift, { tokens: 0, packs: 1, degraded: 0 });
    // direct: distinct args in measure's order (slices, then each slice's extra packs), each run once
    const order = [];
    const d = t013Mod.packDrift(fx.repo, T013_THREE, new Map([['a', 10], ['b', 10]]), t013Runner(() => PACK, order), ['a', 'b', 'a']);
    assert.deepEqual(order.map(([arg]) => arg), ['a', 'design decision ADR a', 'lessons a', 'b', 'design decision ADR b', 'lessons b']);
    assert.equal(d.packs, 6);
    assert.equal(d.degraded, 0);
  } finally {
    rmSync(fx.dir, { recursive: true, force: true });
  }
});

// context-pack-query-hygiene T014 (REQ-005 AC1/AC3, REQ-003 AC4, design 6, ADR-004): `kit measure-boot --check` prints
// the missing/conflicting Pack line notes to stderr and one `pack drift:` line right after `match:` on stdout; the
// exit code never depends on the drift.
const t014Run = (fx, argv, driftRunner) => {
  const out = [];
  const err = [];
  const code = run(['--check', ...argv], { root: fx.repo, ...f02, contextRunner: t012Throwing, driftRunner, log: (s) => out.push(String(s)), error: (s) => err.push(String(s)) });
  const lines = out.join('\n').split('\n');
  const at = lines.findIndex((l) => l.startsWith('match: '));
  return { code, out: lines, err, after: at >= 0 ? lines[at + 1] : undefined };
};
const t014Boot = (out) => [out, '--slice', 'context-pack-boot-scope'];

test('query-hygiene T014 the pack drift line follows match: with +N, -N and +0, exit codes equal', () => {
  const fx = cloneFixture();
  try {
    const { out } = t012Write(fx, T013_BOOT);
    const zero = t014Run(fx, t014Boot(out), t013Runner(() => PACK));
    const plus = t014Run(fx, t014Boot(out), t013Runner(() => 'x'.repeat(800)));
    const minus = t014Run(fx, t014Boot(out), t013Runner(() => 'x'.repeat(200)));
    assert.equal(zero.after, 'pack drift: +0 estimated tokens (live minus recorded, 2 packs; not gated)');
    assert.equal(plus.after, 'pack drift: +200 estimated tokens (live minus recorded, 2 packs; not gated)');
    assert.equal(minus.after, 'pack drift: -100 estimated tokens (live minus recorded, 2 packs; not gated)');
    assert.equal(zero.code, 0);
    assert.equal(plus.code, zero.code);
    assert.equal(minus.code, zero.code);
    for (const r of [zero, plus, minus]) {
      assert.equal(r.out.filter((l) => l.startsWith('pack drift:')).length, 1);
      assert.equal(r.out.at(-1), r.after);
      assert.ok(!r.err.some((l) => l.startsWith('pack drift:')));
    }
  } finally {
    rmSync(fx.dir, { recursive: true, force: true });
  }
});

test('query-hygiene T014 degraded live packs are counted in the drift line', () => {
  const fx = cloneFixture();
  try {
    const { out } = t012Write(fx, T013_BOOT);
    const degraded = `degraded: index stale\n${PACK}`;
    const r = t014Run(fx, t014Boot(out), t013Runner((arg) => (arg === T013_QUERY ? degraded : PACK)));
    const n = Math.ceil(Buffer.byteLength(degraded) / 4) - 100;
    assert.equal(r.after, `pack drift: +${n} estimated tokens (live minus recorded, 2 packs, 1 degraded; not gated)`);
    assert.equal(r.code, 0);
  } finally {
    rmSync(fx.dir, { recursive: true, force: true });
  }
});

test('query-hygiene T014 an unavailable drift names the failed pack and its status, exit code unchanged', () => {
  const fx = cloneFixture();
  try {
    const { out } = t012Write(fx, T013_BOOT);
    const failing = (root, arg) => (arg === T013_QUERY ? { status: 3, stdout: '', stderr: 'boom' } : { status: 0, stdout: PACK, stderr: '' });
    const r = t014Run(fx, t014Boot(out), failing);
    assert.equal(r.after, `pack drift: unavailable (asdd context "${T013_QUERY}" --budget 8000 exited 3; not gated)`);
    assert.equal(r.code, 0);
    const thrown = t014Run(fx, t014Boot(out), () => { throw new Error('spawn failed'); });
    assert.equal(thrown.after, 'pack drift: unavailable (asdd context context-pack --budget 8000 exited null; not gated)');
    assert.equal(thrown.code, 0);
    const bad = { toString() { throw new Error('bad stdout'); } };
    const caught = t014Run(fx, t014Boot(out), () => ({ status: 0, stdout: bad, stderr: '' }));
    assert.equal(caught.after, 'pack drift: unavailable (pack drift failed: bad stdout; not gated)');
    assert.equal(caught.code, 0);
  } finally {
    rmSync(fx.dir, { recursive: true, force: true });
  }
});

test('query-hygiene T014 missing and conflicting Pack lines print a note to stderr only', () => {
  const fx = cloneFixture();
  try {
    const { out, text } = t012Write(fx, T013_BOOT);
    writeFileSync(out, text.replaceAll(/^- `asdd context "design decision ADR context-pack" --budget 8000 \(stdout\)` \d+\n/gm, ''));
    const missing = t014Run(fx, t014Boot(out), t013Runner(() => PACK));
    assert.equal(missing.code, 1);
    assert.deepEqual(missing.err, [`note: ${out} has no Pack line for ${t012BootLabel}; match: no`]);
    assert.ok(!missing.out.some((l) => l.startsWith('note:')));
    assert.equal(missing.after, 'pack drift: +100 estimated tokens (live minus recorded, 2 packs; not gated)'); // recorded 0
    const lines = text.split('\n');
    const at = lines.map((l, i) => (/^- `asdd context context-pack --budget 8000 \(stdout\)` \d+$/.test(l) ? i : -1)).filter((i) => i >= 0);
    lines[at[1]] = lines[at[1]].replace(/\d+$/, (v) => String(Number(v) + 1));
    writeFileSync(out, lines.join('\n'));
    const conflicting = t014Run(fx, t014Boot(out), t013Runner(() => PACK));
    assert.equal(conflicting.code, 1);
    assert.deepEqual(conflicting.err, [`note: ${out} has Pack lines with different tokens for asdd context context-pack --budget 8000; match: no`]);
    assert.ok(!conflicting.out.some((l) => l.startsWith('note:')));
  } finally {
    rmSync(fx.dir, { recursive: true, force: true });
  }
});

test('query-hygiene T014 no Pack lines or no Recorded commit print no pack drift line', () => {
  const fx = cloneFixture();
  try {
    const { out, text } = t012Write(fx);
    writeFileSync(out, text.replaceAll(/^- `asdd context [^\n]*\(stdout\)` \d+\n/gm, ''));
    const noPacks = t014Run(fx, [out], t013Runner(() => PACK));
    assert.ok(!noPacks.out.some((l) => l.startsWith('pack drift')));
    assert.equal(noPacks.code, 1);
    writeFileSync(out, text.replace(/^- Commit: .*\n/m, ''));
    const lines = [];
    run(['--check', out], { root: fx.repo, ...f02, driftRunner: t013Runner(() => PACK), log: (s) => lines.push(String(s)), error: () => {} });
    assert.ok(!lines.join('\n').includes('pack drift'));
    assert.ok(lines.some((l) => l.startsWith('match: ')));
  } finally {
    rmSync(fx.dir, { recursive: true, force: true });
  }
});

test('query-hygiene T014 --json output carries check.pack_drift', () => {
  const fx = cloneFixture();
  try {
    const { out } = t012Write(fx, T013_BOOT);
    const io = capture();
    const code = run(['--check', '--json', ...t014Boot(out)], { root: fx.repo, ...f02, contextRunner: t012Throwing, driftRunner: t013Runner(() => 'x'.repeat(800)), log: io.log, error: () => {} });
    assert.equal(code, 0);
    const r = JSON.parse(io.text());
    assert.deepEqual(r.check.pack_drift, { tokens: 200, packs: 2, degraded: 0 });
    assert.ok(!io.text().includes('pack drift:'));
  } finally {
    rmSync(fx.dir, { recursive: true, force: true });
  }
});
