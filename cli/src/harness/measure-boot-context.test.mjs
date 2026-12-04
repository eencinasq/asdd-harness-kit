import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BASELINE_SLICES,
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
const stubs = { contextRunner: okContext, metricsRunner: stubMetrics, headRunner: () => HEAD };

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
const f02 = { contextRunner: okContext, metricsRunner: stubMetrics, slices: ['context-pack'] };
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

test('context-pack-adoption TASK-016 F-02 (b) an untracked set file missing from the Pinned table is read live with a note', () => {
  const fx = cloneFixture();
  try {
    const out = join(fx.dir, 'measurement.md');
    assert.equal(run([out], { root: fx.repo, ...f02, log: () => {} }), 0);
    const text = readFileSync(out, 'utf8').replace(/^\| `?\.harness\/state\/registry\.json`? \| \d+ \|\n/m, '');
    writeFileSync(out, text);
    fx.put(REGISTRY, `{"slices":[${'"x",'.repeat(5000)}"y"]}\n`);
    const io = capture();
    assert.equal(run(['--check', out], { root: fx.repo, ...f02, log: io.log, error: io.log }), 1);
    assert.match(io.text(), /registry\.json.*not in the Pinned table/);
    assert.match(io.text(), /^match: no$/m);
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
