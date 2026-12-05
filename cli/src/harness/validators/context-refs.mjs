import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * CTX-REFS (slice context-pack-adoption, REQ-004, design §3.2, ADR-004): every `phase_completed` session written at or
 * after `drift.context_refs_cutover` in an in-progress slice must carry a non-empty `context_refs` array. Severity:
 * `drift.context_refs` in .harness/config/project.json, `info|warn|fail` (default `warn`). No cutover → no per-session
 * finding (sessions before the rollout are never retro-flagged); closed slices are exempt (SP-003). Each entry must be
 * a `req:|ac:|spec:|feature:|file:` id present in the Knowledge index (.harness/knowledge/nodes.jsonl, read once and
 * only when a prefixed id needs resolving; plain file read, no store, ADR-004). A missing or unreadable index yields one
 * INFO in place of the per-id resolution findings. Findings name the slice, session file, and offending id only, never
 * other session content (CPA-1).
 *
 * Remedy (design §3.2, ADR-004, MAN-09: sessions are never edited): the findings of a session S are waived when the same
 * slice has a later `override` session of the same `phase` whose `context_refs` passes the same checks (non-empty array,
 * every entry an allowed prefix, every prefixed id in the index). "Later" means Date.parse(timestamp) greater than S's;
 * on equal timestamps the override's file name must sort after S's. With the index missing, ids are not resolvable: the
 * single INFO is emitted and an override whose refs all carry an allowed prefix waives. Override sessions are never
 * checked themselves. Every finding message ends with REMEDY.
 */
const SEVERITIES = new Set(['info', 'warn', 'fail']);
const REF_PREFIX = /^(?:req|ac|spec|feature|file):/;
const INDEX_PATH = '.harness/knowledge/nodes.jsonl';
const INDEX_MISSING = `CTX-REFS knowledge index missing (${INDEX_PATH}): run asdd knowledge sync`;
const MAX_ID_LENGTH = 120;
const REMEDY = '(record an override session with context_refs, move drift.context_refs_cutover, or lower drift.context_refs)';

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return undefined;
  }
}

function listDir(path, { dirs = false } = {}) {
  try {
    return readdirSync(path, { withFileTypes: true })
      .filter((e) => (dirs ? e.isDirectory() : e.isFile()) && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
  } catch {
    return [];
  }
}

/** Render a context_refs entry for a finding: stringified safely, truncated. */
function showId(entry) {
  let text;
  try {
    text = typeof entry === 'string' ? entry : JSON.stringify(entry) ?? String(entry);
  } catch {
    text = Object.prototype.toString.call(entry);
  }
  return text.length > MAX_ID_LENGTH ? `${text.slice(0, MAX_ID_LENGTH)}…` : text;
}

/** Node id set of the Knowledge index, or null when it is absent or unreadable. Unparsable lines are skipped. */
function readIndexIds(root) {
  let text;
  try {
    text = readFileSync(join(root, INDEX_PATH), 'utf8');
  } catch {
    return null;
  }
  const ids = new Set();
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try {
      const id = JSON.parse(line)?.id;
      if (typeof id === 'string') ids.add(id);
    } catch {
      // skip unparsable line
    }
  }
  return ids;
}

export default function validate(ctx) {
  const { root, warn } = ctx;
  const drift = readJson(join(root, '.harness/config/project.json'))?.drift ?? {};

  let severity = drift.context_refs ?? 'warn';
  if (!SEVERITIES.has(severity)) {
    warn(`CTX-REFS config: invalid drift.context_refs "${String(severity)}"`);
    severity = 'warn';
  }
  const report = ctx[severity] ?? warn;

  const rawCutover = drift.context_refs_cutover;
  if (rawCutover === undefined || rawCutover === null) return;
  const cutover = Date.parse(rawCutover);
  if (Number.isNaN(cutover)) {
    warn(`CTX-REFS config: invalid drift.context_refs_cutover "${String(rawCutover)}" (not an ISO-8601 timestamp); context_refs not checked`);
    return;
  }

  let index; // undefined: not read yet; null: absent or unreadable
  let indexMissingReported = false;
  const resolve = (id) => {
    if (index === undefined) index = readIndexIds(root);
    if (index === null) {
      if (!indexMissingReported) (ctx.info ?? warn)(INDEX_MISSING);
      indexMissingReported = true;
      return true;
    }
    return index.has(id);
  };

  /** Findings (without location) of a context_refs value; empty when it passes every check. */
  const problems = (refs) => {
    if (!Array.isArray(refs) || refs.length === 0) return ['no context_refs'];
    const out = [];
    const prefixed = [];
    for (const entry of refs) {
      if (typeof entry === 'string' && REF_PREFIX.test(entry)) prefixed.push(entry);
      else out.push(`invalid context_refs id "${showId(entry)}"`);
    }
    for (const id of prefixed) {
      if (!resolve(id)) out.push(`unresolved context_refs id "${showId(id)}"`);
    }
    return out;
  };

  /** True when `o` (override) comes after session `s`: later timestamp, or equal timestamp and later file name. */
  const isLater = (o, s) => o.time > s.time || (o.time === s.time && o.file > s.file);

  const slicesDir = join(root, '.harness/state/slices');
  for (const sliceId of listDir(slicesDir, { dirs: true })) {
    if (readJson(join(slicesDir, sliceId, 'manifest.json'))?.status !== 'in_progress') continue;
    const sessionsDir = join(slicesDir, sliceId, 'sessions');
    const completed = [];
    const overrides = [];
    for (const file of listDir(sessionsDir).filter((f) => f.endsWith('.json'))) {
      const session = readJson(join(sessionsDir, file));
      const entry = { file, session, time: Date.parse(session?.timestamp) };
      if (session?.event_type === 'phase_completed') completed.push(entry);
      else if (session?.event_type === 'override') overrides.push(entry);
    }
    const waiving = new Map(); // override file -> passes the checks (evaluated lazily, once)
    const waives = (o) => {
      if (!waiving.has(o.file)) waiving.set(o.file, problems(o.session.context_refs).length === 0);
      return waiving.get(o.file);
    };
    for (const s of completed) {
      if (!(s.time >= cutover)) continue;
      const found = problems(s.session.context_refs);
      if (found.length === 0) continue;
      const phase = s.session.phase;
      const waived =
        typeof phase === 'string' && overrides.some((o) => o.session.phase === phase && isLater(o, s) && waives(o));
      if (waived) continue;
      for (const msg of found) report(`CTX-REFS slice "${sliceId}" ${s.file}: ${msg} ${REMEDY}`);
    }
  }
}
