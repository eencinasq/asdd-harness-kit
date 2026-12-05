/**
 * Boot-context measurement (context-pack-adoption REQ-006, design 3.5, ADR-005) — kit-only.
 *
 * TASK-008: resolves the "before set" of requirements.md Appendix A (rules 1-9) for one
 * baseline slice and one slice-mode profile into a sorted, unique list of repo-relative files.
 *
 * Rule 1 is pinned: the profile text is read with `git show 6783123:cli/agents/<profile>.md`,
 * never from the working tree. The resolvers are pure reads (git + harness files).
 *
 * TASK-012: `measure()` pairs each baseline slice with each slice-mode profile: after set = the
 * stdout of `asdd context <slice> --budget 8000` (one call per slice, reused for its 11 profiles)
 * + the kept reads; `writeReport()` / `writeMeasurement()` write `measurement.md` atomically
 * (temp file + rename) and only after every value is computed, so a failure writes nothing.
 * git missing or failing -> Error with `exitCode = 2` (design 3.5).
 *
 * Reading of Appendix A chosen here (ambiguities, documented once):
 * - A1. The Appendix A table is the authoritative, PO-resolved application of rule 1 to the pinned
 *   profiles (it adds write targets the Inputs tables do not list, e.g. QA's spec-coverage-report.md,
 *   and maps Lite's `.harness/state/manifest.json` step to the registry). So the per-profile rows
 *   below transcribe the table; each row carries an `anchor` that must occur in the pinned profile
 *   text, which ties the transcription to rule 1 (a missing anchor is a drift error, exitCode 2).
 * - A2. Mandatory rows count only when the file exists for the slice; a missing mandatory file is
 *   reported in `missing` (resolveBeforeSetDetailed) instead of being listed (it has no bytes to
 *   measure). Conditional / Optional / "when present" rows count only when the file exists.
 * - A3. Rule 3 counts every `.md` directly in `.harness/steering/` (README.md and the `_*.md`
 *   profiles included; `templates/` excluded).
 * - A4. Rule 5 phase tags use the steering spelling (`discovery`, `spec`); front matter is read
 *   from the working tree.
 * - A5. "pitch linked from intent.md": none when the intent's `Pitch ID` says `ad-hoc`; otherwise
 *   every existing repo file the intent's `## Source` section links (backticks or markdown link).
 * - A6. "the accepted steering proposal the slice names": each `SP-NNN` named in the slice's
 *   intent.md whose file exists and whose front matter has `status: accepted`.
 * - A7. Rule 7 exclusions (source, tests, working tree, test results, command output) are simply
 *   not transcribed as rows.
 * - B1. Reference reads (design 3.1 step 3, dropped from the after set): `structure.md`,
 *   `product.md`, `registry.json`, other slices' `.harness/specs/<id>/` files, and `domain-model.md`
 *   except for Spec, Validation, Design (gate input, Q-V4) and Domain (its write target; step 3
 *   keeps the write target). Every other before-set file is a kept read (Appendix A rule 8).
 * - B2. Missing mandatory files (resolveBeforeSetDetailed `missing`) are listed in the report per
 *   pair, not fatal: they have no bytes on either side. A missing baseline slice spec directory or
 *   `asdd context` exit != 0 is fatal (exitCode 2).
 * - B3. `asdd status --metrics --json` failing is not fatal: `cost.by_phase` is reported, not gated,
 *   so the report states it as unavailable with the cause.
 * - A8/rule 10 (requirements 1.3.2, PO/TL F-01 a). For asdd-knowledge-agent only, `.harness/state/registry.json`
 *   and every slice's `.harness/specs/<id>/design.md` (own and other slices') are phase inputs (P), so they are kept reads
 *   counted on both sides (rule 8). Every other profile keeps reading B1 (they stay reference reads).
 * - B4/F-02 (option b, PO/TL 2026-12-04): tracked files from the commit; untracked generated files pinned by recorded
 *   byte count. The measured commit is the one the report records (`git rev-parse HEAD` when writing; on `--check`,
 *   the report's recorded commit when present, else HEAD). A set file tracked at that commit is read with
 *   `git cat-file --batch` (`<commit>:<path>`), never from the working tree, which `asdd sync` regenerates. A set file
 *   not tracked there (gitignored/generated, e.g. `.harness/state/registry.json`,
 *   `.harness/state/slices/<id>/manifest.json`) is counted per the rules like any other (rule 10: registry.json is a
 *   kept read for Knowledge, a reference read for the others): write mode reads its working-tree bytes once and
 *   records them in the report's "Pinned (not tracked at the measured commit)" table; `--check` reuses those byte
 *   counts instead of the working tree. On `--check`, an untracked set file missing from the table is read live with
 *   a note (it can make match: no); with no report, untracked files are read live. The tracked set is one
 *   `git ls-tree -r --name-only -z <commit>` per run. Set resolution (which files exist) still reads the working
 *   tree; the `asdd context` stdout part of the after set stays a live run.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const PINNED_COMMIT = '6783123';

/** The 8 baseline slices (requirements.md Definitions, "Baseline slices"). */
export const BASELINE_SLICES = Object.freeze([
  'context-pack',
  'mutation-testing',
  'cli-args',
  'telemetry-emitters',
  'platform-contract',
  'kit-hygiene',
  'cost-metrics',
  'tracker-binding',
]);

/** The 11 slice-mode profiles (requirements.md Definitions, "Slice-mode profile"). */
export const SLICE_MODE_PROFILES = Object.freeze([
  'asdd-discovery-agent',
  'asdd-lite-agent',
  'asdd-spec-agent',
  'asdd-validation-agent',
  'asdd-domain-agent',
  'asdd-design-agent',
  'asdd-task-planning-agent',
  'asdd-implementation-agent',
  'asdd-qa-agent',
  'asdd-refactor-agent',
  'asdd-knowledge-agent',
]);

const STEERING = '.harness/steering';

/** Mandatory row. */
const m = (ref, anchor) => ({ ref, anchor, present: false });
/** Conditional / Optional / "when present" row (rule 1). */
const c = (ref, anchor) => ({ ref, anchor, present: true });

const AGENTS = m('AGENTS.md', 'AGENTS.md');
const REGISTRY = m('.harness/state/registry.json', 'registry.json');
const SLICE_MANIFEST = m('slice-manifest', '<slice-id>/manifest.json');
const DOMAIN_MODEL = m('docs/architecture/domain-model.md', 'domain-model.md');
const STEERING_DIR = m('steering-dir', '`.harness/steering/`');
const DOMAIN_LAYER = [
  m(`${STEERING}/domain-layer.md`, 'domain-layer.md'),
  m('binding:domain_layer', 'binding listed in steering README'),
];

/** Appendix A table, one row list per profile (reading A1). */
const APPENDIX_A = {
  'asdd-discovery-agent': [
    AGENTS,
    m('steering-tagged', 'always files + discovery-tagged'),
    m('spec:intent.md', 'intent.md'),
    REGISTRY,
    SLICE_MANIFEST,
    c('pitch', 'Linked from `intent.md`'),
    c('docs/architecture/domain-model.md', 'domain-model.md'),
    c('spec:spec-validation-report.md', 'spec-validation-report.md'),
    c('features', 'features'),
    c('spec:capability.md', 'capability.md'),
    c('spec:glossary.md', 'glossary.md'),
    c('spec:anti-patterns.md', 'anti-patterns.md'),
  ],
  'asdd-lite-agent': [
    AGENTS,
    m(`${STEERING}/asdd-lite.md`, 'asdd-lite.md'),
    m(`${STEERING}/session-loop.md`, 'session-loop.md'),
    m(`${STEERING}/structure.md`, 'structure.md'),
    m(`${STEERING}/product.md`, 'product.md'),
    m(`${STEERING}/manifest.md`, '`manifest.md`'),
    m(`${STEERING}/domain-layer.md`, 'domain placement contract'),
    m('binding:domain_layer', 'project binding listed in `.harness/steering/README.md`'),
    m('.harness/state/registry.json', '(global index)'),
    SLICE_MANIFEST,
    DOMAIN_MODEL,
    m('spec:intent.md', 'the intent'),
    c('spec:spec.md', 'spec.md'),
    c('spec:design.md', 'design.md'),
    c('spec:tasks.md', 'tasks.md'),
  ],
  'asdd-spec-agent': [
    AGENTS,
    m('steering-tagged', 'spec-tagged'),
    m('spec:capability.md', 'capability.md'),
    m('spec:intent.md', 'intent.md'),
    REGISTRY,
    SLICE_MANIFEST,
    DOMAIN_MODEL,
    c('spec:requirements.md', 'requirements.md'),
    c('spec:spec-validation-report.md', 'spec-validation-report.md'),
    c('spec:anti-patterns.md', 'anti-patterns.md'),
    c('spec:glossary.md', 'glossary.md'),
  ],
  'asdd-validation-agent': [
    AGENTS,
    STEERING_DIR,
    m(`${STEERING}/quality-gates.md`, 'quality-gates.md'),
    m('binding:quality_gates', 'binding'),
    m('spec:requirements.md', 'requirements.md'),
    m('spec:capability.md', 'capability.md'),
    REGISTRY,
    SLICE_MANIFEST,
    DOMAIN_MODEL,
    c('spec:spec-validation-report.md', 'spec-validation-report.md'),
    c('docs/dissent-log.md', 'dissent-log.md'),
    c('spec:anti-patterns.md', 'anti-patterns.md'),
  ],
  'asdd-domain-agent': [
    AGENTS,
    STEERING_DIR,
    ...DOMAIN_LAYER,
    m('spec:requirements.md', 'requirements.md'),
    m('spec:capability.md', 'capability.md'),
    m('spec:spec-validation-report.md', 'spec-validation-report.md'),
    DOMAIN_MODEL,
    c('spec:glossary.md', 'glossary.md'),
  ],
  'asdd-design-agent': [
    AGENTS,
    STEERING_DIR,
    ...DOMAIN_LAYER,
    m(`${STEERING}/quality-gates.md`, 'quality-gates.md'),
    m('spec:requirements.md', 'requirements.md'),
    m('spec:spec-validation-report.md', 'spec-validation-report.md'),
    REGISTRY,
    SLICE_MANIFEST,
    DOMAIN_MODEL,
    m('glob:docs/architecture/*.md', 'docs/architecture/'),
    c('spec:design.md', 'design.md'),
  ],
  'asdd-task-planning-agent': [
    AGENTS,
    m(`${STEERING}/session-loop.md`, 'session-loop.md'),
    STEERING_DIR,
    ...DOMAIN_LAYER,
    m('spec:design.md', 'design.md'),
    m('spec:requirements.md', 'requirements.md'),
    DOMAIN_MODEL,
    c('spec:tasks.md', 'tasks.md'),
    c('features', 'features'),
  ],
  'asdd-implementation-agent': [
    AGENTS,
    m(`${STEERING}/session-loop.md`, 'session-loop.md'),
    STEERING_DIR,
    ...DOMAIN_LAYER,
    m('spec:tasks.md', 'tasks.md'),
    m('spec:design.md', 'design.md'),
    m('spec:requirements.md', 'requirements.md'),
    REGISTRY,
    SLICE_MANIFEST,
    DOMAIN_MODEL,
    m('features', 'features'),
    m('docs/agent-failure-log.md', 'agent-failure-log.md'),
  ],
  'asdd-qa-agent': [
    AGENTS,
    m(`${STEERING}/quality-gates.md`, 'quality-gates.md'),
    m('binding:quality_gates', 'quality-gates.project.md'),
    ...DOMAIN_LAYER,
    m('spec:requirements.md', 'requirements.md'),
    m('spec:design.md', 'design.md'),
    m('spec:tasks.md', 'tasks.md'),
    c('spec:spec-coverage-report.md', 'spec-coverage-report.md'),
  ],
  'asdd-refactor-agent': [
    AGENTS,
    STEERING_DIR,
    ...DOMAIN_LAYER,
    m('spec:design.md', 'design.md'),
    m('spec:requirements.md', 'requirements.md'),
    c('accepted-proposal', 'Accepted steering proposal'),
  ],
  'asdd-knowledge-agent': [
    AGENTS,
    STEERING_DIR,
    m(`${STEERING}/quality-gates.md`, 'quality-gates.md'),
    REGISTRY,
    SLICE_MANIFEST,
    m('glob:.harness/specs/*/design.md', '.harness/specs/*/design.md'),
    m('docs/agent-failure-log.md', 'agent-failure-log.md'),
    m('docs/dissent-log.md', 'dissent-log.md'),
    m('glob:docs/knowledge-base/steering-proposals/SP-*.md', 'steering-proposals/SP-*.md'),
    m('glob:docs/knowledge-base/*.md', 'docs/knowledge-base/'),
    c('kb-slice', 'docs/knowledge-base/'),
  ],
};

/** Rule-5 phase tag per profile that uses "always + <phase>-tagged". */
const PHASE_TAG = { 'asdd-discovery-agent': 'discovery', 'asdd-spec-agent': 'spec' };

function codeError(message, exitCode = 2) {
  const err = new Error(message);
  err.exitCode = exitCode;
  return err;
}

/** Rule 1: the pinned pre-adoption profile text. */
export function readPinnedProfile(root, profile) {
  try {
    return execFileSync('git', ['show', `${PINNED_COMMIT}:cli/agents/${profile}.md`], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (e) {
    const detail = e.code === 'ENOENT' ? 'git not found' : String(e.stderr || e.message).trim();
    throw codeError(`measure-boot-context: git show ${PINNED_COMMIT}:cli/agents/${profile}.md failed: ${detail}`);
  }
}

/** Minimal front matter reader: `inclusion` and `tags` (inline `[a, b]` or `- a` list). */
export function steeringFrontMatter(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!match) return { inclusion: null, tags: [] };
  const lines = match[1].split(/\r?\n/);
  let inclusion = null;
  const tags = [];
  for (let i = 0; i < lines.length; i++) {
    const inc = /^inclusion:\s*(\S+)/.exec(lines[i]);
    if (inc) inclusion = inc[1].replace(/['"]/g, '');
    const tg = /^tags:\s*(.*)$/.exec(lines[i]);
    if (!tg) continue;
    const inline = tg[1].trim();
    if (inline.startsWith('[')) {
      tags.push(...inline.replace(/[[\]'"]/g, '').split(',').map((s) => s.trim()).filter(Boolean));
      continue;
    }
    for (let j = i + 1; j < lines.length && /^\s*-\s+/.test(lines[j]); j++) {
      tags.push(lines[j].replace(/^\s*-\s+/, '').replace(/['"]/g, '').trim());
    }
  }
  return { inclusion, tags };
}

/*
 * context-pack-query-hygiene TASK-007 (REQ-003 AC1, design 3.2, ADR-003): the set resolvers below read only through a
 * file view `fs` ({ isFile, readText, list }): `workTreeFs(root)` in write mode, `commitFs(...)` for `--check`. A
 * commit view throws exit 2 when asked for the text of a Pinned-only or untracked path, so `isFile` comes first.
 */

/** Rule 3: `.md` files directly in a directory. */
function directMarkdown(fs, dirRel) {
  return fs
    .list(dirRel)
    .filter((n) => n.endsWith('.md') && fs.isFile(`${dirRel}/${n}`))
    .map((n) => `${dirRel}/${n}`);
}

/** Rule 4: segment-wise glob (`*` matches within one path segment). */
function expandGlob(fs, pattern) {
  let current = [''];
  for (const seg of pattern.split('/')) {
    const next = [];
    for (const base of current) {
      if (!seg.includes('*')) {
        next.push(base ? `${base}/${seg}` : seg);
        continue;
      }
      const re = new RegExp(`^${seg.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*')}$`);
      for (const name of fs.list(base)) if (re.test(name)) next.push(base ? `${base}/${name}` : name);
    }
    current = next;
  }
  return current.filter((rel) => fs.isFile(rel));
}

/** Rule 6: binding path through `.harness/config/project.json` `bindings`. */
function bindingPath(fs, key) {
  const rel = '.harness/config/project.json';
  if (!fs.isFile(rel)) return null;
  const bindings = JSON.parse(fs.readText(rel)).bindings || {};
  return typeof bindings[key] === 'string' ? bindings[key] : null;
}

/** Reading A5. */
function linkedPitch(fs, sliceId) {
  const intent = `.harness/specs/${sliceId}/intent.md`;
  if (!fs.isFile(intent)) return [];
  const text = fs.readText(intent);
  const source = /^## Source\s*$([\s\S]*?)(?=^## |$(?![\s\S]))/m.exec(text);
  if (!source) return [];
  const pitchId = /Pitch ID:\*{0,2}\s*(.*)$/m.exec(source[1]);
  if (!pitchId || /ad-hoc/i.test(pitchId[1])) return [];
  const refs = [...source[1].matchAll(/`([^`\s]+)`|\]\(([^)\s#]+)\)/g)].map((x) => x[1] || x[2]);
  return refs.filter((rel) => fs.isFile(rel));
}

/** Reading A6. */
function acceptedProposals(fs, sliceId) {
  const intent = `.harness/specs/${sliceId}/intent.md`;
  if (!fs.isFile(intent)) return [];
  const ids = new Set(fs.readText(intent).match(/\bSP-\d{3,}\b/g) || []);
  return [...ids]
    .map((id) => `docs/knowledge-base/steering-proposals/${id}.md`)
    .filter((rel) => fs.isFile(rel) && /^status:\s*accepted\s*$/m.test(fs.readText(rel)));
}

/** Resolve one row to candidate repo-relative files (rules 2-6). */
function resolveRef(fs, sliceId, profile, ref) {
  if (ref.startsWith('spec:')) return [`.harness/specs/${sliceId}/${ref.slice(5)}`];
  if (ref.startsWith('binding:')) {
    const p = bindingPath(fs, ref.slice(8));
    return p ? [p] : [];
  }
  if (ref.startsWith('glob:')) return expandGlob(fs, ref.slice(5));
  switch (ref) {
    case 'slice-manifest':
      return [`.harness/state/slices/${sliceId}/manifest.json`];
    case 'features':
      return [`.harness/features/${sliceId}.features.json`];
    case 'kb-slice':
      return [`docs/knowledge-base/slices/${sliceId}.md`];
    case 'steering-dir':
      return directMarkdown(fs, STEERING);
    case 'steering-tagged': {
      const phase = PHASE_TAG[profile];
      return directMarkdown(fs, STEERING).filter((rel) => {
        const fm = steeringFrontMatter(fs.readText(rel));
        return fm.inclusion === 'always' || fm.tags.includes(phase);
      });
    }
    case 'pitch':
      return linkedPitch(fs, sliceId);
    case 'accepted-proposal':
      return acceptedProposals(fs, sliceId);
    default:
      return [ref];
  }
}

/**
 * Before set with diagnostics.
 * @returns {{ files: string[], missing: string[] }} `missing`: mandatory files absent for the slice.
 */
export function resolveBeforeSetDetailed(root, sliceId, profile, fs = workTreeFs(root)) {
  const rows = APPENDIX_A[profile];
  if (!rows) throw codeError(`measure-boot-context: unknown slice-mode profile "${profile}"`);
  if (!/^[a-z0-9-]+$/.test(sliceId)) throw codeError(`measure-boot-context: invalid slice id "${sliceId}"`);
  const pinned = readPinnedProfile(root, profile);
  const files = new Set();
  const missing = new Set();
  for (const row of rows) {
    if (!pinned.includes(row.anchor)) {
      throw codeError(`measure-boot-context: ${profile}@${PINNED_COMMIT} does not name "${row.anchor}" (Appendix A row ${row.ref})`);
    }
    for (const rel of resolveRef(fs, sliceId, profile, row.ref)) {
      if (fs.isFile(rel)) files.add(rel); // rule 9: Set dedupes
      else if (!row.present) missing.add(rel);
    }
  }
  return { files: [...files].sort(), missing: [...missing].sort() };
}

/** Sorted unique repo-relative before-set files (Appendix A rules 1-9). */
export function resolveBeforeSet(root, sliceId, profile, fs = workTreeFs(root)) {
  return resolveBeforeSetDetailed(root, sliceId, profile, fs).files;
}

// ---------------------------------------------------------------- context-pack-boot-scope TASK-002 (REQ-005, ADR-004)

/** Appendix A column (a): `inclusion: always` steering files, identical for every row. */
export const BOOT_SCOPE_ALWAYS = Object.freeze(['README.md', 'controls.md', 'manifest.md', 'security-rules.md', 'session-loop.md', 'skills.md']);

const scopeRow = (phase, auto, named) => Object.freeze({ phase, auto: Object.freeze(auto), named: Object.freeze(named) });

/** Appendix A: per profile, its phase tag, (b) auto files tagged with it, (c) files the profile names. */
export const BOOT_SCOPE_STEERING = Object.freeze({
  'asdd-validation-agent': scopeRow('validation', ['knowledge.md', 'quality-gates.md', 'quality-gates.phases.md', 'quality-gates.project.md'], []),
  'asdd-domain-agent': scopeRow('domain', ['domain-layer.md', 'domain-layer.project.md', 'quality-gates.phases.md'], ['quality-gates.md']),
  'asdd-design-agent': scopeRow('design', ['design-system.md', 'domain-layer.md', 'domain-layer.project.md', 'quality-gates.phases.md', 'tech.md'], ['quality-gates.md']),
  'asdd-task-planning-agent': scopeRow(
    'task_planning',
    ['domain-layer.md', 'domain-layer.project.md', 'knowledge.md', 'quality-gates.exec.md', 'quality-gates.md', 'quality-gates.phases.md', 'quality-gates.project.md'],
    ['tech.md'],
  ),
  'asdd-implementation-agent': scopeRow(
    'implementation',
    ['domain-layer.md', 'domain-layer.project.md', 'knowledge.md', 'quality-gates.exec.md', 'quality-gates.md', 'quality-gates.project.md', 'spec-drift.md'],
    ['tech.md'],
  ),
  'asdd-refactor-agent': scopeRow(
    'refactor',
    ['domain-layer.md', 'domain-layer.project.md', 'knowledge.md', 'quality-gates.exec.md', 'quality-gates.md', 'quality-gates.project.md', 'spec-drift.md'],
    [],
  ),
  'asdd-knowledge-agent': scopeRow('knowledge', ['knowledge.md', 'quality-gates.learn.md'], ['quality-gates.md']),
});

/** Full transcribed row (a ∪ b ∪ c), sorted. */
export function bootScopeRow(profile) {
  const row = BOOT_SCOPE_STEERING[profile];
  if (!row) throw codeError(`measure-boot-context: unknown boot-scope profile "${profile}"`);
  return [...new Set([...BOOT_SCOPE_ALWAYS, ...row.auto, ...row.named])].sort();
}

const BOOT_SCOPE_EXCLUDED = new Set(['structure.md', 'product.md']);

/** Steering files in scope for a phase: always ∪ auto tagged `phase` ∪ named, minus structure.md and product.md. */
export function tagScopedSet(root, phase, named = [], fs = workTreeFs(root)) {
  const out = new Set(named);
  for (const rel of directMarkdown(fs, STEERING)) {
    const { inclusion, tags } = steeringFrontMatter(fs.readText(rel));
    if (inclusion === 'always' || (inclusion === 'auto' && tags.includes(phase))) out.add(rel.slice(STEERING.length + 1));
  }
  for (const n of BOOT_SCOPE_EXCLUDED) out.delete(n);
  return [...out].sort();
}

/** Re-derive every Appendix A row from the file view (working tree by default); throw (exit 2) on any drift. */
export function checkAppendixA(root, fs = workTreeFs(root)) {
  const rows = [];
  for (const [profile, row] of Object.entries(BOOT_SCOPE_STEERING)) {
    const expected = bootScopeRow(profile);
    const derived = tagScopedSet(root, row.phase, row.named, fs);
    const extra = derived.filter((n) => !expected.includes(n));
    const missing = expected.filter((n) => !derived.includes(n));
    const profileRel = `cli/agents/${profile}.md`;
    const text = fs.isFile(profileRel) ? fs.readText(profileRel) : '';
    missing.push(...row.named.filter((n) => !text.includes(n)).map((n) => `${n} (anchor in ${profileRel})`));
    if (extra.length || missing.length) {
      throw codeError(`Appendix A drift: ${profile} extra [${extra.join(', ')}] missing [${missing.join(', ')}]; amend the spec`, 2);
    }
    rows.push({ profile, phase: row.phase, files: derived });
  }
  return rows;
}

// ---------------------------------------------------------------- TASK-012: after set and report

export const CONTEXT_BUDGET = 8000;
export const DEFAULT_OUT = '.harness/specs/context-pack-adoption/measurement.md';

/** Pre-adoption snapshot: capability.md Business Context / discovery gate evidence (2026-11-29T23:52Z). */
export const PRE_ADOPTION_SNAPSHOT = Object.freeze({
  taken_at: '2026-11-29T23:52Z',
  by_phase: [
    { phase: null, input_tokens: 3510, output_tokens: 1249418, cache_read_tokens: 665341521, cache_write_tokens: 7897278, usd: null },
    { phase: 'knowledge', input_tokens: 154, output_tokens: 44456, cache_read_tokens: 17468417, cache_write_tokens: 369418, usd: null },
  ],
  totals: { input_tokens: 3664, output_tokens: 1293874, cache_read_tokens: 682809938, cache_write_tokens: 8266696, usd: null },
});

const WINDOW_LIMIT =
  'Usage window limit: `cost.by_phase` counts only usage in the last 64 MiB of `.harness/state/telemetry/spans.jsonl` ' +
  '(design ADR-006, about 160 active days at the 2026-11 rate of at most 0.4 MB/day); older usage is not counted.';

const REFERENCE_FILES = new Set(['.harness/steering/structure.md', '.harness/steering/product.md', '.harness/state/registry.json']);
const DOMAIN_MODEL_KEEPERS = new Set(['asdd-spec-agent', 'asdd-validation-agent', 'asdd-design-agent', 'asdd-domain-agent']);

/** Reading A8/rule 10: Knowledge agent phase inputs (registry.json and every slice's design.md). */
const isKnowledgePhaseInput = (rel) => rel === '.harness/state/registry.json' || /^\.harness\/specs\/[^/]+\/design\.md$/.test(rel);

/** Reading B1: true when `rel` is a reference read the boot step drops for this slice and profile. */
export function isReferenceRead(rel, sliceId, profile) {
  if (profile === 'asdd-knowledge-agent' && isKnowledgePhaseInput(rel)) return false; // reading A8/rule 10
  if (REFERENCE_FILES.has(rel)) return true;
  if (rel === 'docs/architecture/domain-model.md') return !DOMAIN_MODEL_KEEPERS.has(profile);
  const spec = /^\.harness\/specs\/([^/]+)\//.exec(rel);
  return Boolean(spec && spec[1] !== sliceId);
}

/**
 * context-pack-boot-scope TASK-007 (REQ-005, ADR-001): measurement methods keyed by slice id.
 * A method names its report path, extra packs, degraded policy, after-set predicate and gate.
 * The adoption method is the default and reproduces the context-pack-adoption measurement unchanged.
 */
const ADOPTION_METHOD = Object.freeze({
  id: 'context-pack-adoption',
  reportPath: DEFAULT_OUT,
  extraPacks: () => [],
  failOnDegraded: false,
  isAfterRead: (rel, sliceId, profile) => !isReferenceRead(rel, sliceId, profile),
  gate: (r) => r.after_sum <= r.before_sum,
  gateLabel: () => 'after <= before',
  totalsHeading: 'after sum <= before sum',
});

/**
 * context-pack-boot-scope TASK-013 (REQ-005 AC5, ADR-002): the boot-scope gate threshold. PO Q-V3 set the target at a
 * reduction of at least 25% of the before sum, compared on the unrounded ratio. CPA-5: a per-pair increase is
 * reported and never gates. The threshold lives only here.
 */
export const BOOT_SCOPE_MIN_REDUCTION = 0.25;
const reductionRatio = (r) => (r.before_sum > 0 ? (r.before_sum - r.after_sum) / r.before_sum : 0);

/*
 * context-pack-boot-scope readings (TASK-008, REQ-005 AC1-AC3, ADR-001, design 3.3). The boot-scope after-set
 * predicate applies, in order:
 * - C1. The adoption predicate first: a reference read (reading B1, with rule 10 for Knowledge) is dropped.
 * - C2. For a profile of BOOT_SCOPE_STEERING (6 whole-dir profiles + Knowledge), a direct child
 *   `.harness/steering/<f>.md` is kept only when `<f>` is in `bootScopeRow(profile)` (Appendix A tag-scoped set).
 * - C3. For asdd-knowledge-agent only, rule 10 is reversed: `.harness/state/registry.json` and every
 *   `.harness/specs/<id>/design.md` with `<id>` other than the baseline slice are dropped; the slice's own design.md
 *   stays. This reversal lives only here; isReferenceRead and the adoption method keep rule 10.
 * - C4. Profiles outside BOOT_SCOPE_STEERING get the adoption after set. Before set, pairs, PINNED_COMMIT and the
 *   reading B4 pinning are shared with the adoption method; kept reads count on both sides (rule 8).
 * - C5. measure() runs checkAppendixA(root) first for a method with `checkAppendixA: true`: drift throws exit 2
 *   before any pack run and no report is written.
 */
const STEERING_CHILD = /^\.harness\/steering\/([^/]+\.md)$/;
const SLICE_DESIGN = /^\.harness\/specs\/([^/]+)\/design\.md$/;

function isBootScopeAfterRead(rel, sliceId, profile) {
  if (isReferenceRead(rel, sliceId, profile)) return false; // C1
  if (Object.hasOwn(BOOT_SCOPE_STEERING, profile)) {
    const steering = STEERING_CHILD.exec(rel);
    if (steering && !bootScopeRow(profile).includes(steering[1])) return false; // C2
  }
  if (profile === 'asdd-knowledge-agent') {
    if (rel === '.harness/state/registry.json') return false; // C3
    const design = SLICE_DESIGN.exec(rel);
    if (design && design[1] !== sliceId) return false; // C3
  }
  return true;
}

const BOOT_SCOPE_METHOD = Object.freeze({
  id: 'context-pack-boot-scope',
  reportPath: '.harness/specs/context-pack-boot-scope/measurement.md',
  // TASK-010 (REQ-005 AC3, design 3.3): the Knowledge query pack, counted in the after set of the listed profiles only
  extraPacks: (slice) => [{ arg: `design decision ADR ${slice}`, profiles: ['asdd-knowledge-agent'] }],
  failOnDegraded: true, // TASK-014: a degraded: line in a slice or query pack throws exit 2 (measure), no report
  checkAppendixA: true, // C5
  // TASK-012 (REQ-005 AC1/AC4, design 3.3/4.1): report the unrounded ratio and the tag-scoped steering sets, and label
  // a per-pair increase; a label never affects the gate
  reportSections: true,
  knownIncrease: (pair) => (pair.profile === 'asdd-qa-agent' ? 'known increase (PO Q5)' : null),
  isAfterRead: isBootScopeAfterRead,
  // TASK-013: integer sums, no rounding; a before sum of 0 fails
  gate: (r) => r.before_sum > 0 && (r.before_sum - r.after_sum) / r.before_sum >= BOOT_SCOPE_MIN_REDUCTION,
  gateLabel: (r) => `reduction >= 25%, ratio ${reductionRatio(r).toFixed(6)} unrounded`,
  totalsHeading: 'reduction >= 25%, unrounded',
});

export const MEASURE_METHODS = Object.freeze({ [ADOPTION_METHOD.id]: ADOPTION_METHOD, [BOOT_SCOPE_METHOD.id]: BOOT_SCOPE_METHOD });
export const DEFAULT_METHOD = ADOPTION_METHOD;

/** Estimated tokens: ceil(UTF-8 bytes / 4). */
export const estimateTokens = (text) => Math.ceil(Buffer.byteLength(text, 'utf8') / 4);

const CLI = join(dirname(fileURLToPath(import.meta.url)), '../../bin/asdd.mjs');

function defaultContextRunner(root, sliceId, budget) {
  return spawnSync(process.execPath, [CLI, 'context', sliceId, '--budget', String(budget)], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
}

function defaultMetricsRunner(root) {
  const r = spawnSync(process.execPath, [CLI, 'status', '--metrics', '--json'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.error || r.status !== 0) throw new Error(String(r.stderr || r.error?.message || `exit ${r.status}`).trim());
  return JSON.parse(r.stdout).cost;
}

function defaultHeadRunner(root) {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch (e) {
    throw codeError(`measure-boot-context: git rev-parse HEAD failed: ${String(e.stderr || e.message).trim()}`);
  }
}

/** Reading B4/F-02: the tracked file list at `commit` (one ls-tree) and a batch reader of blobs at that commit. */
export function defaultTreeReader(root, commit) {
  const gitOut = (args, input) => {
    try {
      return execFileSync('git', args, { cwd: root, input, maxBuffer: 256 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'] });
    } catch (e) {
      const detail = e.code === 'ENOENT' ? 'git not found' : String(e.stderr || e.message).trim();
      throw codeError(`measure-boot-context: git ${args.slice(0, 2).join(' ')} ${commit} failed: ${detail}`);
    }
  };
  const tracked = new Set(gitOut(['ls-tree', '-r', '--name-only', '-z', commit]).toString('utf8').split('\0').filter(Boolean));
  const read = (paths) => {
    const texts = new Map();
    if (paths.length === 0) return texts;
    const buf = gitOut(['cat-file', '--batch'], paths.map((rel) => `${commit}:${rel}\n`).join(''));
    let pos = 0;
    for (const rel of paths) {
      const eol = buf.indexOf(0x0a, pos);
      const header = buf.toString('utf8', pos, eol).split(' ');
      if (header[1] !== 'blob') throw codeError(`measure-boot-context: ${commit}:${rel} is not a blob (${header.join(' ')})`);
      const size = Number(header[2]);
      texts.set(rel, buf.toString('utf8', eol + 1, eol + 1 + size));
      pos = eol + 1 + size + 1;
    }
    return texts;
  };
  return { tracked, read };
}

/** Direct child names of `dirRel` among `paths` (files and directories), sorted by UTF-16 code units. */
function childNames(paths, dirRel) {
  const prefix = dirRel === '' || dirRel === '.' ? '' : `${dirRel.replace(/\/+$/, '')}/`;
  const names = new Set();
  for (const p of paths) if (p.startsWith(prefix) && p.length > prefix.length) names.add(p.slice(prefix.length).split('/')[0]);
  return [...names].sort();
}

/** Design 3.2 (write mode): the working-tree file view `{ isFile, readText, list }`. */
export function workTreeFs(root) {
  return {
    isFile: (rel) => {
      try {
        return statSync(join(root, rel)).isFile();
      } catch {
        return false;
      }
    },
    readText: (rel) => readFileSync(join(root, rel), 'utf8'),
    list: (dirRel) => {
      try {
        return readdirSync(join(root, dirRel)).sort();
      } catch {
        return [];
      }
    },
  };
}

/**
 * Design 3.2 steps 1-2, section 7 (REQ-003 AC1/AC7/AC9): the file view of `commit`'s tracked files plus the report's
 * Pinned paths, read from git objects in memory (argument arrays, no shell, no write). Pinned paths (array, Set, or
 * the Map `parseReport` returns) are files for `isFile`/`list` only; their text cannot be reproduced (exit 2).
 * Paths neither tracked nor pinned do not exist. `.tree` is the `treeReader` result, exposed for reuse.
 */
export function commitFs(root, commit, pinned, treeReader = defaultTreeReader) {
  if (typeof commit !== 'string' || !/^[0-9a-f]{7,40}$/.test(commit)) {
    throw codeError(`measure-boot-context: invalid recorded commit ${JSON.stringify(String(commit))}`, 2);
  }
  const tree = treeReader(root, commit);
  for (const rel of tree.tracked) {
    if (rel.includes('\n')) throw codeError(`measure-boot-context: tracked path ${JSON.stringify(rel)} at ${commit} contains a newline`, 2);
  }
  const pinnedSet = new Set(pinned instanceof Map ? pinned.keys() : pinned || []);
  let all = null; // tracked + pinned, built on the first list()
  const texts = new Map();
  return {
    tree,
    isFile: (rel) => tree.tracked.has(rel) || pinnedSet.has(rel),
    readText: (rel) => {
      if (texts.has(rel)) return texts.get(rel);
      if (!tree.tracked.has(rel)) {
        if (pinnedSet.has(rel)) throw codeError(`cannot reproduce: ${rel} is pinned by bytes only`, 2);
        throw codeError(`measure-boot-context: ${rel} is not tracked at ${commit}`, 2);
      }
      const text = tree.read([rel]).get(rel);
      texts.set(rel, text);
      return text;
    },
    list: (dirRel) => childNames((all ??= [...tree.tracked, ...pinnedSet]), dirRel),
  };
}

const sumTokens = (files) => files.reduce((a, f) => a + f.tokens, 0);

/**
 * Before and after sets for every (baseline slice x slice-mode profile) pair.
 * @param {{ root: string, contextRunner?: Function, headRunner?: Function, slices?: string[], profiles?: string[] }} opts
 *   contextRunner(root, sliceId, budget) -> { status, stdout, stderr, error? } (default spawns the CLI).
 *   pinned: Map path -> bytes of untracked set files recorded in a report (`--check`); null reads them live.
 * @returns {{ commit, budget, pairs: object[], before_sum, after_sum, reduction_pct, regressions: object[],
 *   pinned: { path, bytes }[], unpinned: string[] }}
 */
/** TASK-014 (REQ-005 AC7, design 3.5): a degraded pack would undercount the after set, so the method refuses it. */
function assertNotDegraded(arg, stdout) {
  if (/^degraded:/m.test(String(stdout))) {
    throw codeError(`measure-boot-context: asdd context ${arg} printed a degraded: line; re-sync the knowledge index (asdd knowledge sync)`, 2);
  }
}

/**
 * query-hygiene TASK-010 (design 2, ADR-003): the live pack-size source (write mode). Runs `asdd context <arg>` with
 * `runner`, applies the method's degraded check, and returns the estimated tokens of stdout. A multi-word query arg
 * is quoted in the error message, as the Pack line label does.
 * @returns {(arg: string) => number}
 */
export function livePacks(root, runner, method = DEFAULT_METHOD) {
  return (arg) => {
    const r = runner(root, arg, CONTEXT_BUDGET);
    if (!r || r.error || r.status !== 0) {
      const cause = String(r?.stderr || r?.error?.message || '').trim() || `exit ${r?.status}`;
      throw codeError(`measure-boot-context: asdd context ${packLabelArg(arg)} --budget ${CONTEXT_BUDGET} failed: ${cause}`);
    }
    if (method.failOnDegraded) assertNotDegraded(arg, r.stdout);
    return estimateTokens(String(r.stdout));
  };
}

/**
 * query-hygiene TASK-010 (REQ-003 AC2/AC4, design 2, 3.2 step 3): the recorded pack-size source. Answers from the
 * report's Pack lines (`parseReport(...).packs`) and never runs anything (SEC-09: an arg is a Map key only). An arg
 * with no Pack line counts 0 and is collected in `missing`; an arg in `packConflicts` keeps its first value and is
 * collected in `conflicting`.
 * @returns {{ tokens: (arg: string) => number, missing: Set<string>, conflicting: Set<string> }}
 */
export function recordedPacks(parsed) {
  const packs = parsed?.packs instanceof Map ? parsed.packs : new Map();
  const conflicts = new Set(parsed?.packConflicts || []);
  const missing = new Set();
  const conflicting = new Set();
  const tokens = (arg) => {
    if (!packs.has(arg)) {
      missing.add(arg);
      return 0;
    }
    if (conflicts.has(arg)) conflicting.add(arg);
    return packs.get(arg);
  };
  return { tokens, missing, conflicting };
}

/** The `asdd context` argument as a Pack line label shows it: a multi-word query in double quotes. */
const packLabelArg = (arg) => (/\s/.test(arg) ? `"${arg}"` : arg);

/**
 * query-hygiene TASK-013 (REQ-005 AC1-AC3, design 3.2 step 5, 6, ADR-004): the Pack drift. For each distinct pack arg
 * the METHOD derives, in measure's order (each of `slices`, then that slice's `extraPacks`), runs `runner(root, arg,
 * 8000)` once and sums live estimated tokens minus the recorded `packs.get(arg)` (0 when absent); outputs with a
 * `degraded:` line are counted, never fatal. Args never come from report text (SEC-09): `packs` is only looked up.
 * The first non-zero status, spawn error, or throw stops the run and is reported as `unavailable`.
 * @returns {{ tokens: number, packs: number, degraded: number } | { unavailable: string, status: number|null }}
 */
export function packDrift(root, method, packs, runner, slices) {
  const args = [];
  for (const sliceId of slices) {
    for (const arg of [sliceId, ...method.extraPacks(sliceId).map((e) => e.arg)]) if (!args.includes(arg)) args.push(arg);
  }
  let tokens = 0;
  let degraded = 0;
  for (const arg of args) {
    const unavailable = `asdd context ${packLabelArg(arg)} --budget ${CONTEXT_BUDGET}`;
    let r;
    try {
      r = runner(root, arg, CONTEXT_BUDGET);
    } catch {
      return { unavailable, status: null };
    }
    if (!r || r.error || r.status !== 0) return { unavailable, status: Number.isInteger(r?.status) ? r.status : null };
    const stdout = String(r.stdout ?? '');
    if (/^degraded:/m.test(stdout)) degraded += 1;
    tokens += estimateTokens(stdout) - (packs.get(arg) ?? 0);
  }
  return { tokens, packs: args.length, degraded };
}

/**
 * query-hygiene TASK-010: `fs` is the file view for the spec-dir check, set resolution and checkAppendixA (default
 * the working tree); its `.tree` (commitFs) replaces the treeReader call. `packTokens(arg)` sizes every pack
 * (default live: `livePacks(root, contextRunner, method)`).
 */
export function measure({
  root,
  contextRunner = defaultContextRunner,
  headRunner = defaultHeadRunner,
  treeReader = defaultTreeReader,
  commit: measuredCommit = null,
  pinned = null,
  slices = BASELINE_SLICES,
  profiles = SLICE_MODE_PROFILES,
  method = DEFAULT_METHOD,
  fs = workTreeFs(root),
  packTokens = livePacks(root, contextRunner, method),
}) {
  const steeringRows = method.checkAppendixA ? checkAppendixA(root, fs) : null; // C5: drift -> exit 2 before any pack run
  const specDirs = new Set(fs.list('.harness/specs'));
  for (const sliceId of slices) {
    if (!specDirs.has(sliceId)) {
      throw codeError(`measure-boot-context: baseline slice spec directory .harness/specs/${sliceId}/ is missing`);
    }
  }
  const commit = measuredCommit || headRunner(root);
  const tree = fs.tree ?? treeReader(root, commit); // reading B4/F-02; commitFs already read the tree
  const raw = [];
  const pinnedOut = new Map(); // untracked set file -> bytes used (recorded value on --check, else working tree)
  const unpinned = new Set(); // untracked set files absent from a provided pinned table (read live)
  const toRead = new Set();
  for (const sliceId of slices) {
    const pack = { path: `asdd context ${sliceId} --budget ${CONTEXT_BUDGET} (stdout)`, tokens: packTokens(sliceId) };
    const extras = []; // TASK-010: { profiles, file } per extra pack of the method
    for (const { arg, profiles: packProfiles } of method.extraPacks(sliceId)) {
      extras.push({ profiles: packProfiles, file: { path: `asdd context "${arg}" --budget ${CONTEXT_BUDGET} (stdout)`, tokens: packTokens(arg) } });
    }
    for (const profile of profiles) {
      const { files, missing } = resolveBeforeSetDetailed(root, sliceId, profile, fs);
      for (const rel of files) {
        if (tree.tracked.has(rel)) toRead.add(rel);
        else if (!pinnedOut.has(rel)) {
          if (pinned && pinned.has(rel)) pinnedOut.set(rel, pinned.get(rel));
          else {
            if (pinned) unpinned.add(rel);
            pinnedOut.set(rel, readFileSync(join(root, rel)).length);
          }
        }
      }
      const extraFiles = extras.filter((e) => e.profiles.includes(profile)).map((e) => e.file);
      raw.push({ sliceId, profile, missing, pack, extraFiles, kept: files });
    }
  }
  const texts = tree.read([...toRead].sort());
  const tokensOf = new Map([...texts].map(([rel, text]) => [rel, estimateTokens(text)]));
  for (const [rel, bytes] of pinnedOut) tokensOf.set(rel, Math.ceil(bytes / 4));
  const pairs = raw.map(({ sliceId, profile, missing, pack, extraFiles, kept }) => {
    const before = kept.map((rel) => ({ path: rel, tokens: tokensOf.get(rel) }));
    const after = [pack, ...extraFiles, ...before.filter((f) => method.isAfterRead(f.path, sliceId, profile))];
    return {
      slice: sliceId,
      profile,
      missing,
      before: { files: before, tokens: sumTokens(before) },
      after: { files: after, tokens: sumTokens(after) },
    };
  });
  const before_sum = pairs.reduce((a, p) => a + p.before.tokens, 0);
  const after_sum = pairs.reduce((a, p) => a + p.after.tokens, 0);
  const reduction_pct = before_sum === 0 ? 0 : Math.round(((before_sum - after_sum) / before_sum) * 10000) / 100;
  const regressions = pairs
    .filter((p) => p.after.tokens > p.before.tokens)
    .map((p) => ({ slice: p.slice, profile: p.profile, before: p.before.tokens, after: p.after.tokens }));
  return { method: method.id, commit, budget: CONTEXT_BUDGET, pairs, before_sum, after_sum, reduction_pct, regressions,
    pinned: [...pinnedOut.keys()].sort().map((path) => ({ path, bytes: pinnedOut.get(path) })),
    unpinned: [...unpinned].sort(),
    // TASK-012: only for a method with reportSections, so the adoption result stays unchanged
    ...(method.reportSections ? { steering_rows: steeringRows, ratio: before_sum > 0 ? (before_sum - after_sum) / before_sum : 0 } : {}),
  };
}

const COST_COLS = ['input_tokens', 'output_tokens', 'cache_read_tokens', 'cache_write_tokens', 'usd'];
const cell = (v) => (v === null || v === undefined ? 'null' : String(v));

function costTable(rows) {
  const lines = ['| phase | input | output | cache_read | cache_write | usd |', '|---|---|---|---|---|---|'];
  for (const row of rows) lines.push(`| ${cell(row.phase)} | ${COST_COLS.map((k) => cell(row[k])).join(' | ')} |`);
  return lines.join('\n');
}

/** Render the measurement.md text (REQ-006 AC1-AC4). */
export function renderReport(result, extras = {}) {
  const { byPhase = null, byPhaseError = null, generatedAt = new Date().toISOString(), method = DEFAULT_METHOD } = extras;
  const out = [];
  out.push('# Boot-context measurement (context-pack-adoption REQ-006)', '');
  out.push(`- Commit: \`${result.commit}\` (\`git rev-parse HEAD\`)`);
  if (method.id !== DEFAULT_METHOD.id) out.push(`- Method: \`${method.id}\``); // TASK-007: adoption report stays byte-identical
  out.push(`- Generated: ${generatedAt}`);
  out.push(`- Pairs: ${result.pairs.length} (baseline slices x slice-mode profiles)`);
  out.push(`- After set: \`asdd context <slice> --budget ${result.budget}\` stdout + kept reads (Appendix A rule 8)`);
  out.push('- Estimated tokens: ceil(UTF-8 bytes / 4) per file (reading B4/F-02 option b: tracked files at the commit, untracked files by pinned bytes), summed per pair', '');
  out.push(`## Totals (gated: ${method.totalsHeading})`, '');
  out.push(`- Before sum: ${result.before_sum}`);
  out.push(`- After sum: ${result.after_sum}`);
  out.push(`- Actual reduction: ${result.reduction_pct}%`);
  if (method.reportSections) out.push(`- Ratio (unrounded): ${String(result.ratio)}`); // TASK-012
  out.push(`- Gate: ${method.gate(result) ? 'PASS' : 'FAIL'} (${method.gateLabel(result)})`, '');
  if (method.reportSections) {
    // TASK-012: the 7 Appendix A rows used for the after set
    out.push('## Tag-scoped steering sets', '', '| profile | phase | files |', '|---|---|---|');
    for (const row of result.steering_rows || []) out.push(`| ${row.profile} | ${row.phase} | ${row.files.join(', ')} |`);
    out.push('');
  }
  out.push('## Profiles whose after exceeds before', '');
  if (result.regressions.length === 0) out.push('None.');
  else if (method.knownIncrease) {
    // TASK-012: a labelled increase is reported, never gated
    out.push('| slice | profile | before | after | label |', '|---|---|---|---|---|');
    for (const r of result.regressions) out.push(`| ${r.slice} | ${r.profile} | ${r.before} | ${r.after} | ${method.knownIncrease(r) ?? ''} |`);
  } else {
    out.push('| slice | profile | before | after |', '|---|---|---|---|');
    for (const r of result.regressions) out.push(`| ${r.slice} | ${r.profile} | ${r.before} | ${r.after} |`);
  }
  out.push('', '## Per-pair tokens', '', '| slice | profile | before | after |', '|---|---|---|---|');
  for (const p of result.pairs) out.push(`| ${p.slice} | ${p.profile} | ${p.before.tokens} | ${p.after.tokens} |`);
  out.push('', '## Cost by phase (reported, not gated)', '');
  out.push(`Pre-adoption snapshot (${PRE_ADOPTION_SNAPSHOT.taken_at}, discovery gate evidence), reported, not gated:`, '');
  out.push(costTable([...PRE_ADOPTION_SNAPSHOT.by_phase, { phase: 'totals', ...PRE_ADOPTION_SNAPSHOT.totals }]), '');
  out.push(`Current \`asdd status --metrics --json\` \`cost.by_phase\` at ${generatedAt}, reported, not gated:`, '');
  if (Array.isArray(byPhase)) out.push(costTable(byPhase));
  else out.push(`Unavailable: ${byPhaseError || 'no cost.by_phase in the status output'}`);
  out.push('', WINDOW_LIMIT, '', '## Pinned (not tracked at the measured commit)', '');
  out.push(
    'Rule (reading B4/F-02 option b): a set file not tracked at the measured commit is counted from these recorded bytes; --check reuses these counts instead of reading the working tree.',
    '',
  );
  const pinned = result.pinned || [];
  if (pinned.length === 0) out.push('None.');
  else {
    out.push('| path | bytes |', '|---|---|');
    for (const { path, bytes } of pinned) out.push(`| \`${path}\` | ${bytes} |`);
  }
  out.push('', '## Per-pair file lists', '');
  for (const p of result.pairs) {
    out.push(`### ${p.slice} x ${p.profile}`, '');
    out.push(`Before (${p.before.tokens} tokens):`, '');
    for (const f of p.before.files) out.push(`- \`${f.path}\` ${f.tokens}`);
    out.push('', `After (${p.after.tokens} tokens):`, '');
    for (const f of p.after.files) out.push(`- \`${f.path}\` ${f.tokens}`);
    if (p.missing.length) {
      out.push('', 'Missing mandatory files (not counted on either side):', '');
      for (const rel of p.missing) out.push(`- \`${rel}\``);
    }
    out.push('');
  }
  return out.join('\n');
}

/** Atomic write: temp file in the target directory, then rename (never a partial report). */
export function writeReport(result, outPath, extras = {}) {
  const text = renderReport(result, extras);
  mkdirSync(dirname(outPath), { recursive: true });
  const tmp = `${outPath}.tmp-${process.pid}`;
  try {
    writeFileSync(tmp, text);
    renameSync(tmp, outPath);
  } catch (e) {
    rmSync(tmp, { force: true });
    throw e;
  }
  return outPath;
}

/** Default (write) mode: measure, read current cost.by_phase, then write the report. */
export function writeMeasurement({ root, method = DEFAULT_METHOD, outPath = join(root, method.reportPath), metricsRunner = defaultMetricsRunner, ...opts }) {
  const result = measure({ root, ...opts, method });
  const extras = { method };
  try {
    const cost = metricsRunner(root);
    extras.byPhase = cost?.by_phase ?? null;
  } catch (e) {
    extras.byPhaseError = String(e.message || e); // reading B3
  }
  writeReport(result, resolve(root, outPath), extras);
  return result;
}

// ---------------------------------------------------------------- TASK-016: --check and the CLI

/**
 * Gated values of a written measurement.md (reading C1): parsed from the report's own `Before sum` / `After sum`
 * lines and its `## Per-pair tokens` table, so an edit to any of them is seen. Commit, Generated, the regressions
 * list, `cost.by_phase` and the file lists are not read (they change with time or repeat the gated values).
 * TASK-009: also `packs` (unquoted `asdd context` arg -> tokens, first value kept) and `packConflicts` (sorted args
 * seen with two different token values), read only from the `## Per-pair file lists` section.
 * @returns {{ before_sum: number|null, after_sum: number|null, pairs: { slice, profile, before, after }[],
 *   packs: Map<string, number>, packConflicts: string[] }}
 */
export function parseReport(text) {
  const num = (re) => {
    const x = re.exec(text);
    return x ? Number(x[1]) : null;
  };
  const section = /^## Per-pair tokens\s*$([\s\S]*?)(?=^## |$(?![\s\S]))/m.exec(text);
  const pairs = [];
  for (const line of (section ? section[1] : '').split(/\r?\n/)) {
    const row = /^\|\s*([^|\s]+)\s*\|\s*([^|\s]+)\s*\|\s*(-?\d+)\s*\|\s*(-?\d+)\s*\|\s*$/.exec(line);
    if (row) pairs.push({ slice: row[1], profile: row[2], before: Number(row[3]), after: Number(row[4]) });
  }
  const commit = /^- Commit: `([^`\s]+)`/m.exec(text);
  const method = /^- Method: `([^`]+)`/m.exec(text); // TASK-007: absent -> the adoption method
  const pinnedSec = /^## Pinned \(not tracked at the measured commit\)\s*$([\s\S]*?)(?=^## |$(?![\s\S]))/m.exec(text);
  const pinned = new Map();
  for (const line of (pinnedSec ? pinnedSec[1] : '').split(/\r?\n/)) {
    const row = /^\|\s*`?([^|`]+?)`?\s*\|\s*(\d+)\s*\|\s*$/.exec(line);
    if (row) pinned.set(row[1], Number(row[2]));
  }
  // query-hygiene TASK-009: Pack lines (`asdd context <arg> --budget 8000 (stdout)` N) of the file lists only.
  // Report text is data (SEC-09): an arg is a Map key, never run or opened.
  const listsSec = /^## Per-pair file lists\s*$([\s\S]*?)(?=^## |$(?![\s\S]))/m.exec(text);
  const packs = new Map();
  const conflicts = new Set();
  for (const line of (listsSec ? listsSec[1] : '').split(/\r?\n/)) {
    const row = /^- `asdd context (?:"([^"]+)"|(\S+)) --budget 8000 \(stdout\)` (\d+)\s*$/.exec(line);
    if (!row) continue;
    const arg = row[1] ?? row[2];
    const tokens = Number(row[3]);
    if (packs.has(arg) && packs.get(arg) !== tokens) conflicts.add(arg);
    else if (!packs.has(arg)) packs.set(arg, tokens);
  }
  return {
    commit: commit ? commit[1] : null,
    method: method ? method[1] : DEFAULT_METHOD.id,
    pinned,
    before_sum: num(/^- Before sum: (-?\d+)\s*$/m),
    after_sum: num(/^- After sum: (-?\d+)\s*$/m),
    pairs,
    packs,
    packConflicts: [...conflicts].sort(),
  };
}

/** True when a report's gated totals and per-pair tokens equal the computed result's. */
export function reportMatches(result, parsed) {
  if ((result.method ?? DEFAULT_METHOD.id) !== (parsed.method ?? DEFAULT_METHOD.id)) return false; // TASK-007
  if (parsed.before_sum !== result.before_sum || parsed.after_sum !== result.after_sum) return false;
  if (parsed.pairs.length !== result.pairs.length) return false;
  return result.pairs.every((p, i) => {
    const q = parsed.pairs[i];
    return q.slice === p.slice && q.profile === p.profile && q.before === p.before.tokens && q.after === p.after.tokens;
  });
}

/**
 * `--check` (design 3.5, ADR-005): measure, write nothing; gate with `method.gate`; match against the report.
 * TASK-013 (CPA-5): only the method gate and the match set the exit code; a per-pair increase never does.
 * Reading C2 (adoption mode only, `requireReport` false): with no report at the path, match is `n/a` and the exit
 * code follows the gate alone (exit 0 on PASS). In `--slice` mode (`requireReport` true) the report must exist:
 * a missing report keeps match `n/a` but exits 1 (REQ-005 AC5; deviates from design.md:264 "exit 0 ... match n/a",
 * requirements take precedence). A present report must also match for exit 0.
 * query-hygiene TASK-012 (REQ-003, design 3.2 steps 1-4, ADR-003): a report naming a Recorded commit is reproduced
 * from git objects at that commit plus its Pinned table (`commitFs`, validated before any git run) and its Pack lines
 * (`recordedPacks`, no `asdd context` run); a missing or conflicting Pack line fails closed (match `no`). Without a
 * report or a recorded commit, today's path (HEAD, working tree, live packs) is unchanged.
 */
export function checkMeasurement({ root, method = DEFAULT_METHOD, outPath = join(root, method.reportPath), requireReport = false, driftRunner = defaultContextRunner, ...opts }) {
  const reportPath = resolve(root, outPath);
  const parsed = existsSync(reportPath) && statSync(reportPath).isFile() ? parseReport(readFileSync(reportPath, 'utf8')) : null;
  let result;
  let packs = null;
  if (parsed?.commit) {
    const fs = commitFs(root, parsed.commit, parsed.pinned, opts.treeReader ?? defaultTreeReader); // step 1-2: exit 2 first
    packs = recordedPacks(parsed); // step 3
    result = measure({ root, ...opts, method, fs, packTokens: packs.tokens, commit: parsed.commit, pinned: parsed.pinned });
  } else {
    // no report or no recorded commit: HEAD, working tree, live packs (reading C2)
    result = measure({ root, ...opts, method, pinned: parsed ? parsed.pinned : null });
  }
  const label = (arg) => `asdd context ${packLabelArg(arg)} --budget ${CONTEXT_BUDGET}`;
  const packs_missing = packs ? [...packs.missing].map(label).sort() : [];
  const packs_conflicting = packs ? [...packs.conflicting].map(label).sort() : [];
  const gate = method.gate(result) ? 'PASS' : 'FAIL';
  const packsOk = packs_missing.length === 0 && packs_conflicting.length === 0;
  const match = parsed ? (packsOk && reportMatches(result, parsed) ? 'yes' : 'no') : 'n/a';
  const exitCode = gate === 'PASS' && match !== 'no' && !(requireReport && !parsed) ? 0 : 1;
  const check = { gate, match, report: reportPath, exitCode, packs_missing, packs_conflicting };
  // query-hygiene TASK-013 (ADR-004, D1): drift runs only after the exit code is decided, only for a Recorded commit
  // with Pack lines, and a catch-all keeps it from throwing or touching gate, match, or exitCode
  if (packs && parsed.packs.size > 0) {
    try {
      check.pack_drift = packDrift(root, method, parsed.packs, driftRunner, opts.slices ?? BASELINE_SLICES);
    } catch (e) {
      check.pack_drift = { unavailable: `pack drift failed: ${e?.message ?? e}`, status: null };
    }
  }
  return { ...result, check };
}

/**
 * query-hygiene TASK-014 (design 6, ADR-004): the one `pack drift:` line of `--check` text output. An unavailable
 * drift names the failed pack label and its exit status, or the catch-all message (`pack drift failed: …`) as is.
 */
export function packDriftLine(d) {
  if (d.unavailable !== undefined) {
    const why = d.unavailable.startsWith('asdd context ') ? `${d.unavailable} exited ${d.status}` : d.unavailable;
    return `pack drift: unavailable (${why}; not gated)`;
  }
  const signed = d.tokens >= 0 ? `+${d.tokens}` : `${d.tokens}`;
  const degraded = d.degraded > 0 ? `, ${d.degraded} degraded` : '';
  return `pack drift: ${signed} estimated tokens (live minus recorded, ${d.packs} packs${degraded}; not gated)`;
}

// asdd CLI: `asdd kit measure-boot [out] [--slice <id>] [--check] [--json]` (kit-only; registry commands.kit.measure-boot).
import { parseCommand, runMain } from './commands.mjs';

const KIT_REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

/**
 * @param {string[]} argv
 * @param {object} deps tests inject runners, `root`, `slices`/`profiles`, and `log`/`error` sinks.
 * @returns {number} 0 PASS (and match), 1 gate FAIL or match no, 2 environment error (exitCode 2 from measure).
 */
export function run(argv = [], deps = {}) {
  const { root = KIT_REPO_ROOT, log = (s) => process.stdout.write(`${s}\n`), error = (s) => process.stderr.write(`${s}\n`), ...opts } = deps;
  const { values, args } = parseCommand('kit measure-boot', argv);
  // TASK-014 (REQ-005 AC6, ADR-003): the method is looked up by a fixed key only, never used as a path component;
  // an unknown id exits 2 before any git or pack run and before any write
  const id = values.slice ?? DEFAULT_METHOD.id;
  if (!Object.hasOwn(MEASURE_METHODS, id)) {
    error(`measure-boot: no registered method for slice ${id}; registered: ${Object.keys(MEASURE_METHODS).join(', ')}`);
    return 2;
  }
  const method = MEASURE_METHODS[id];
  const outPath = resolve(root, args.out || method.reportPath); // [out] overrides the method's report path
  const totals = (r) => `before ${r.before_sum} after ${r.after_sum} reduction ${r.reduction_pct}%`;
  const json = (r) => JSON.stringify({ ...r, method: method.id, ratio: reductionRatio(r) }, null, 2); // not a parity surface
  try {
    if (!values.check) {
      const r = writeMeasurement({ root, ...opts, method, outPath });
      log(values.json ? json(r) : `${totals(r)}\nwrote ${outPath}`);
      return 0;
    }
    const r = checkMeasurement({ root, ...opts, method, outPath, requireReport: values.slice !== undefined }); // REQ-005 AC5
    for (const rel of r.unpinned) error(`note: ${rel} is not tracked at ${r.commit} and not in the Pinned table of the report; read live from the working tree`);
    if (values.json) log(json(r));
    else {
      log(totals(r));
      log(`gate: ${r.check.gate} (${method.gateLabel(r)})`); // TASK-013: method-driven
      for (const l of r.check.packs_missing) error(`note: ${r.check.report} has no Pack line for ${l}; match: no`);
      for (const l of r.check.packs_conflicting) error(`note: ${r.check.report} has Pack lines with different tokens for ${l}; match: no`);
      log(r.check.match === 'n/a' ? 'match: n/a (no measurement.md)' : `match: ${r.check.match}`);
      if (r.check.pack_drift) log(packDriftLine(r.check.pack_drift)); // query-hygiene TASK-014: printed only
    }
    return r.check.exitCode;
  } catch (e) {
    if (e.exitCode === undefined) throw e;
    error(e.message);
    return e.exitCode;
  }
}

await runMain(import.meta.url, run, 'kit measure-boot');
