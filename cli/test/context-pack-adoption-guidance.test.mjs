import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

const KNOWLEDGE = 'cli/steering/knowledge.md';
const SPEC_AGENT = 'cli/agents/asdd-spec-agent.md';
const IMPL_AGENT = 'cli/agents/asdd-implementation-agent.md';

test('context-pack-adoption TASK-007 knowledge steering has exactly one rule naming asdd context first for the Knowledge index and codegraph', () => {
  const lines = read(KNOWLEDGE).split('\n');
  const rules = lines.filter((l) => l.includes('asdd context') && /knowledge index/i.test(l) && /codegraph/.test(l));
  assert.equal(rules.length, 1, `expected one combined rule, got ${rules.length}`);
  assert.match(rules[0], /first/i);
  const competing = lines.filter((l) => /codegraph/.test(l) && !l.includes('asdd context'));
  assert.deepEqual(competing, [], 'no second rule may mention codegraph without asdd context');
});

test('context-pack-adoption TASK-007 KNO-07 defines staleness by asdd knowledge sync --check, not generated_at', () => {
  const text = read(KNOWLEDGE);
  const kno07 = text.slice(text.indexOf('**KNO-07.**')).split('\n\n')[0].split('\n## ')[0];
  assert.match(kno07, /asdd knowledge sync --check/);
  assert.doesNotMatch(kno07, /generated_at/);
  assert.doesNotMatch(text, /generated_at/);
});

test('context-pack-adoption TASK-007 the asdd knowledge slice output is called slice bundle, never context pack', () => {
  for (const file of [KNOWLEDGE, SPEC_AGENT, IMPL_AGENT]) {
    const sliceLines = read(file).split('\n').filter((l) => /knowledge slice/.test(l));
    assert.ok(sliceLines.length > 0, `${file} names asdd knowledge slice`);
    for (const line of sliceLines) {
      assert.doesNotMatch(line, /context pack/i, `${file}: ${line}`);
      assert.match(line, /slice bundle/, `${file}: ${line}`);
    }
  }
});

test('context-pack-adoption TASK-007 installed copies match their cli sources byte for byte', () => {
  const pairs = [
    [KNOWLEDGE, '.harness/steering/knowledge.md'],
    [SPEC_AGENT, '.agents/agents/asdd-spec-agent.md'],
    [IMPL_AGENT, '.agents/agents/asdd-implementation-agent.md'],
  ];
  for (const [src, copy] of pairs) assert.equal(read(copy), read(src), `${copy} differs from ${src}`);
});

const SLICE_MODE = ['discovery', 'spec', 'validation', 'domain', 'design', 'task-planning', 'implementation', 'lite', 'qa', 'refactor', 'knowledge']
  .map((n) => `asdd-${n}-agent.md`);
const QUERY_MODE = ['asdd-shaping-agent.md', 'asdd-spike-researcher.md'];
const ALLOWED_PREFIXES = ['req:', 'ac:', 'spec:', 'feature:', 'file:'];
const FORBIDDEN_PREFIXES = ['chunk:', 'sym:'];

test('context-pack-adoption TASK-025 the 11 slice-mode profiles carry the context_refs rule', () => {
  for (const name of SLICE_MODE) {
    const rule = read(`cli/agents/${name}`).split('\n').find((l) => l.includes('context_refs'));
    assert.ok(rule, `${name} names context_refs`);
    assert.match(rule, /phase_completed/, name);
    for (const p of [...ALLOWED_PREFIXES, ...FORBIDDEN_PREFIXES]) assert.ok(rule.includes(`\`${p}`), `${name} lacks ${p}`);
    assert.match(rule, /never `chunk:`/, `${name} must forbid chunk: and sym:`);
  }
});

test('context-pack-adoption TASK-025 the 2 query-mode profiles do not mention context_refs', () => {
  for (const name of QUERY_MODE) assert.doesNotMatch(read(`cli/agents/${name}`), /context_refs/, name);
});

test('context-pack-adoption TASK-025 .agents/agents copies are byte-identical to the 13 sources', () => {
  for (const name of [...SLICE_MODE, ...QUERY_MODE]) {
    assert.equal(read(`.agents/agents/${name}`), read(`cli/agents/${name}`), `.agents/agents/${name} differs`);
  }
});

test('context-pack-adoption TASK-025 knowledge steering documents the context_refs session attribute and its copy matches', () => {
  const text = read(KNOWLEDGE);
  const line = text.split('\n').find((l) => l.includes('context_refs'));
  assert.ok(line, 'knowledge.md documents context_refs');
  assert.match(line, /phase_completed/);
  assert.match(line, /override/);
  for (const p of [...ALLOWED_PREFIXES, ...FORBIDDEN_PREFIXES]) assert.ok(line.includes(`\`${p}`), `knowledge.md lacks ${p}`);
  assert.match(line, /CTX-REFS/);
  assert.match(line, /drift\.context_refs_cutover/);
  assert.equal(read('.harness/steering/knowledge.md'), text, '.harness/steering/knowledge.md differs');
});

test('context-pack-adoption TASK-025 project.json carries a parsable drift.context_refs_cutover', () => {
  const cfg = JSON.parse(read('.harness/config/project.json'));
  const cutover = cfg.drift?.context_refs_cutover;
  assert.equal(typeof cutover, 'string');
  assert.ok(!Number.isNaN(Date.parse(cutover)), `unparsable cutover ${cutover}`);
  assert.equal(new Date(cutover).toISOString(), cutover, 'cutover is ISO-8601 UTC');
  assert.equal(cfg.drift.context_refs, undefined, 'drift.context_refs stays unset (TQ-4)');
});

const bootBlock = (path) => {
  const line = read(path).split('\n').find((l) => l.startsWith('**Boot step:**'));
  assert.ok(line, `${path} states a **Boot step:** block`);
  return line;
};

test('context-pack-adoption TASK-030 13 of 13 profiles and their .agents copies state the boot step, replaced and kept reads, and the fallback', () => {
  const checked = [];
  for (const [names, mode] of [[SLICE_MODE, 'slice'], [QUERY_MODE, 'query']]) {
    for (const name of names) {
      const src = `cli/agents/${name}`;
      const copy = `.agents/agents/${name}`;
      for (const path of [src, copy]) {
        const block = bootBlock(path);
        if (mode === 'slice') assert.match(block, /asdd\S* context <slice-id>/, `${path}: slice-mode command`);
        else assert.match(block, /asdd\S* context "<query>"/, `${path}: query-mode command`);
        assert.match(block, /`degraded:`/, `${path}: names the degraded: line`);
        assert.match(block, /boot fallback/, `${path}: states the boot fallback`);
        for (const replaced of ['structure.md', 'product.md']) assert.ok(block.includes(replaced), `${path}: replaced read ${replaced}`);
        assert.match(block, /in full/, `${path}: kept-reads clause`);
      }
      assert.equal(read(copy), read(src), `${copy} differs from ${src}`);
      checked.push(name);
    }
  }
  assert.equal(checked.length, 13);
});

test('context-pack-adoption TASK-030 Spec, Validation and Design keep domain-model.md as gate input', () => {
  for (const n of ['spec', 'validation', 'design']) {
    for (const dir of ['cli/agents', '.agents/agents']) {
      const block = bootBlock(`${dir}/asdd-${n}-agent.md`);
      assert.match(block, /domain-model\.md`? in full as gate input/, `${dir}/asdd-${n}-agent.md`);
    }
  }
});

test('context-pack-adoption TASK-030 AC8 boot pack stays within 3 s p95 and 8,000 estimated tokens', (t) => {
  const check = spawnSync(process.execPath, ['cli/bin/asdd.mjs', 'knowledge', 'sync', '--check'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (check.status !== 0) {
    t.skip('Knowledge index stale: AC8 is measured on a fresh index (run asdd knowledge sync); the tracker verification runs it after asdd sync');
    return;
  }
  const run = () => {
    const t0 = process.hrtime.bigint();
    const r = spawnSync(process.execPath, ['cli/bin/asdd.mjs', 'context', 'context-pack-adoption'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    return { r, ms };
  };
  run(); // warm-up
  const series = [];
  let tokens = 0;
  for (let i = 0; i < 10; i++) {
    const { r, ms } = run();
    assert.equal(r.status, 0, `run ${i} exit ${r.status}: ${r.stderr}`);
    assert.doesNotMatch(r.stdout, /^degraded:/m, `run ${i} printed a degraded pack`);
    tokens = Math.max(tokens, Math.ceil(Buffer.byteLength(r.stdout, 'utf8') / 4));
    series.push(Math.round(ms));
  }
  const sorted = [...series].sort((a, b) => a - b);
  const p95 = sorted[Math.ceil(0.95 * sorted.length) - 1];
  console.log(`TASK-030 AC8 series ms=${JSON.stringify(series)} p95=${p95} tokens=${tokens}`);
  assert.ok(p95 <= 3000, `p95 ${p95} ms > 3000`);
  assert.ok(tokens <= 8000, `estimated tokens ${tokens} > 8000`);
});
