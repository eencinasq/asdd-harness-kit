import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAgent, RENDERERS } from '../src/install/agent-frontmatter.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BASE = '63f08c8';
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const git = (args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
/** File content at BASE, or null when the path did not exist there. */
const atBase = (p) => {
  try {
    return execFileSync('git', ['show', `${BASE}:${p}`], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return null;
  }
};

const ROW = (phase) =>
  '| Steering rules (tag-scoped set) | `.harness/steering/` `inclusion: always` files, `inclusion: auto` files tagged `' +
  phase +
  '`, and the steering files named in this profile; not `structure.md`, `product.md` (Boot step) | Mandatory |';
const OLD = '| Steering rules | `.harness/steering/` | Mandatory |';

/**
 * Lines a later slice added on purpose, dropped before the baseline comparison so this check keeps pinning only its
 * own change: runtime-boot-dispatch REQ-004 (the orchestrator's `dispatch:` frontmatter map) and REQ-006 (the
 * "No sub-agent tool" rule).
 */
const withoutLaterSlices = (text) =>
  text.replace(/^dispatch:\n(?:[ \t]+[\w-]+:[^\n]*\n)+/m, '').replace(/^- \*\*No sub-agent tool:\*\*[^\n]*\n/m, '');
const WHOLE_DIR_START = /^\| `\.harness\/steering\/` *\|/m;
const WHOLE_DIR_CELL = /\| `\.harness\/steering\/` *\|/;

const lines = (text) => text.split('\n');
/** The paragraph starting `**Boot step:**`, up to the next blank line. */
const bootParagraph = (text) => {
  const all = lines(text);
  const start = all.findIndex((l) => l.startsWith('**Boot step:**'));
  if (start < 0) return null;
  const out = [];
  for (let i = start; i < all.length && all[i].trim() !== ''; i += 1) out.push(all[i]);
  return out.join('\n');
};
/** Front matter block (between leading `---` fences), or '' when absent. */
const frontMatter = (text) => {
  if (!text.startsWith('---\n')) return '';
  const end = text.indexOf('\n---', 4);
  return end < 0 ? '' : text.slice(4, end);
};

function assertCopies(name) {
  const cliSrc = read(`cli/agents/${name}.md`);
  const label = `.agents/agents/${name}.md`;
  const src = read(label);
  assert.equal(src, cliSrc, `${label} is not byte-identical to cli/agents/${name}.md`);
  const parsed = parseAgent(src);
  assert.ok(parsed, `${label} has front matter`);
  assert.equal(read(`.claude/agents/${name}.md`), RENDERERS.claude(parsed, label), `.claude/agents/${name}.md is stale`);
  assert.equal(read(`.cursor/agents/${name}.md`), RENDERERS.cursor(parsed, label), `.cursor/agents/${name}.md is stale`);
}

function assertNoWholeDirRow(text, file) {
  assert.doesNotMatch(text, WHOLE_DIR_START, `${file} still has a whole-dir steering row`);
  for (const l of lines(text)) assert.doesNotMatch(l, WHOLE_DIR_CELL, `${file}: ${l}`);
}

describe('context-pack-boot-scope TASK-001 baseline invariants', () => {
  test('context-pack-boot-scope TASK-001 REQ-003 AC1 context-pack.mjs is unchanged since the baseline', () => {
    // Bounded to the closed span of the DONE context-pack-boot-scope slice (BASE..SPAN_END). The later
    // change to this file by context-pack-query-hygiene is intended and outside this invariant (TL Q-1).
    const file = 'cli/src/harness/context-pack.mjs';
    const SPAN_END = '4bced8e';
    assert.equal(git(['diff', `${BASE}..${SPAN_END}`, '--', file]), '', `${file} changed in ${BASE}..${SPAN_END}`);
  });

  test('context-pack-boot-scope TASK-001 REQ-004 AC4 always-loaded files are not larger than at the baseline', () => {
    const dir = '.harness/steering';
    const always = readdirSync(join(ROOT, dir))
      .filter((f) => f.endsWith('.md') && statSync(join(ROOT, dir, f)).isFile())
      .map((f) => `${dir}/${f}`)
      .filter((p) => /^inclusion:\s*always\s*$/m.test(frontMatter(read(p))));
    assert.ok(always.length > 0, 'found no inclusion: always steering file');
    for (const p of ['AGENTS.md', ...always]) {
      const base = atBase(p);
      assert.notEqual(base, null, `${p} did not exist at ${BASE}`);
      const now = statSync(join(ROOT, p)).size;
      const then = Buffer.byteLength(base, 'utf8');
      assert.ok(now <= then, `${p} grew: ${now} > ${then} bytes`);
    }
  });

  test('context-pack-boot-scope TASK-001 REQ-001 AC4 discovery, lite, spec, qa steering rows and Boot step are unchanged', () => {
    for (const n of ['discovery', 'lite', 'spec', 'qa']) {
      const p = `cli/agents/asdd-${n}-agent.md`;
      const base = atBase(p);
      assert.notEqual(base, null, `${p} did not exist at ${BASE}`);
      const now = read(p);
      const rows = (t) => lines(t).filter((l) => l.startsWith('|') && l.includes('.harness/steering/'));
      assert.deepEqual(rows(now), rows(base), `${p} steering rows changed`);
      assert.notEqual(bootParagraph(base), null, `${p} has a Boot step at baseline`);
      assert.equal(bootParagraph(now), bootParagraph(base), `${p} Boot step changed`);
    }
  });

  test('context-pack-boot-scope TASK-001 REQ-001 AC2 no whole-dir steering row in any cli/agents profile', () => {
    // Regex equivalent of: grep -n '| `.harness/steering/` *|' cli/agents/*.md
    const WHOLE_DIR = /\| `\.harness\/steering\/` *\|/;
    const offending = (text, file) =>
      lines(text).flatMap((l, i) => (WHOLE_DIR.test(l) ? [`${file}:${i + 1}: ${l}`] : []));
    // Non-vacuity: the check matches the baseline design profile, which still had the row.
    const baseDesign = atBase('cli/agents/asdd-design-agent.md');
    assert.notEqual(baseDesign, null, `asdd-design-agent.md did not exist at ${BASE}`);
    assert.ok(offending(baseDesign, 'asdd-design-agent.md').length > 0, `check finds no row in the ${BASE} design profile`);
    const files = readdirSync(join(ROOT, 'cli/agents')).filter((f) => f.endsWith('.md'));
    assert.ok(files.length >= 15, `expected at least 15 cli/agents/*.md, found ${files.length}`);
    const hits = files.flatMap((f) => offending(read(`cli/agents/${f}`), `cli/agents/${f}`));
    assert.deepEqual(hits, [], `whole-dir steering rows found:\n${hits.join('\n')}`);
  });
});

function wholeDirGroup(prefix, profiles) {
  describe(`${prefix} tag-scoped steering row`, () => {
    for (const [name, phase] of profiles) {
      const file = `cli/agents/${name}.md`;
      test(`${prefix} ${name} has the tag-scoped steering row for ${phase}`, () => {
        assert.ok(lines(read(file)).includes(ROW(phase)), `${file} lacks ROW(${phase})`);
      });
      test(`${prefix} ${name} has no whole-dir steering row`, () => {
        assertNoWholeDirRow(read(file), file);
      });
      test(`${prefix} ${name} changes no other line than the steering row`, () => {
        const base = atBase(file);
        assert.notEqual(base, null, `${file} did not exist at ${BASE}`);
        assert.equal(base.split(OLD).length, 2, `${file} has exactly one OLD row at baseline`);
        assert.equal(withoutLaterSlices(read(file)), base.replace(OLD, ROW(phase)));
      });
      test(`${prefix} ${name} installed copies match the source`, () => {
        assertCopies(name);
      });
    }
  });
}

wholeDirGroup('context-pack-boot-scope TASK-003', [['asdd-validation-agent', 'validation'], ['asdd-domain-agent', 'domain']]);
wholeDirGroup('context-pack-boot-scope TASK-004', [['asdd-design-agent', 'design'], ['asdd-task-planning-agent', 'task_planning']]);
wholeDirGroup('context-pack-boot-scope TASK-005', [['asdd-implementation-agent', 'implementation'], ['asdd-refactor-agent', 'refactor']]);

describe('context-pack-boot-scope TASK-006 knowledge agent boot scope', () => {
  const NAME = 'asdd-knowledge-agent';
  const FILE = `cli/agents/${NAME}.md`;
  const tableLines = () => lines(read(FILE)).filter((l) => l.startsWith('|'));

  test('context-pack-boot-scope TASK-006 has the tag-scoped steering row and no whole-dir row', () => {
    const text = read(FILE);
    assert.ok(lines(text).includes(ROW('knowledge')), `${FILE} lacks ROW(knowledge)`);
    assertNoWholeDirRow(text, FILE);
  });

  test('context-pack-boot-scope TASK-006 Boot step runs the slice pack, then the design-decision query', () => {
    const boot = bootParagraph(read(FILE));
    assert.ok(boot, 'Boot step paragraph present');
    const first = boot.indexOf('asdd context <slice-id>');
    const second = boot.indexOf('asdd context "design decision ADR <slice-id>"');
    assert.ok(first >= 0, 'Boot step names asdd context <slice-id>');
    assert.ok(second >= 0, 'Boot step names asdd context "design decision ADR <slice-id>"');
    assert.ok(first < second, 'slice pack runs before the design-decision query');
    assert.ok(boot.includes('spec:<other-slice-id>:design'), 'Boot step names spec:<other-slice-id>:design');
  });

  test('context-pack-boot-scope TASK-006 Boot step keeps registry and all designs as boot fallback with the accepted risk', () => {
    const boot = bootParagraph(read(FILE));
    assert.ok(boot, 'Boot step paragraph present');
    for (const s of ['registry.json', '.harness/specs/*/design.md', 'boot fallback', 'design.md', 'manifest.json']) {
      assert.ok(boot.includes(s), `Boot step lacks ${s}`);
    }
    assert.match(boot, /accepted risk/i);
    assert.match(boot, /cross-slice conflict/i);
  });

  test('context-pack-boot-scope TASK-006 no longer always reads registry.json', () => {
    assert.ok(!read(FILE).includes('still read `registry.json`'));
  });

  test('context-pack-boot-scope TASK-006 Inputs table demotes the global index and other designs', () => {
    const rows = tableLines();
    const global = rows.filter((l) => l.startsWith('| Global index (boot fallback only) |'));
    assert.equal(global.length, 1, 'one Global index (boot fallback only) row');
    assert.ok(global[0].includes('.harness/state/registry.json'));
    assert.ok(global[0].endsWith('| Reference |'), global[0]);
    assert.ok(rows.includes('| Slice design | `.harness/specs/<slice-id>/design.md` | Mandatory |'), 'Slice design row');
    assert.ok(
      rows.includes(
        "| Other slices' designs | `.harness/specs/<other-slice-id>/design.md` | On demand (Pack item `spec:<id>:design`) or boot fallback |",
      ),
      "Other slices' designs row",
    );
    for (const l of rows.filter((r) => r.includes('registry.json') || r.includes('specs/*/design.md'))) {
      const cells = l.split('|').map((c) => c.trim()).filter(Boolean);
      assert.ok(!cells[cells.length - 1].startsWith('Mandatory'), `still Mandatory: ${l}`);
    }
  });

  test('context-pack-boot-scope TASK-006 query has no number and no --budget flag', () => {
    const text = read(FILE);
    assert.ok(text.includes('design decision ADR <slice-id>'));
    assert.doesNotMatch(text, /design decision ADR[^"`\n]*\d/);
    assert.ok(!text.includes('--budget'), 'no --budget flag');
  });

  test('context-pack-boot-scope TASK-006 installed copies match the source', () => {
    assertCopies(NAME);
  });
});
