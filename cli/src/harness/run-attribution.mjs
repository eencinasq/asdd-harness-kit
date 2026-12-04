/**
 * Run attribution (TEL-6, context-pack-adoption REQ-005, design §3.3 steps 1-3).
 *
 * attributeRun({ root, transcriptText, env }) -> { slice_id, phase, outcome }
 *   1. Own-append evidence: Write/Edit/MultiEdit/Bash tool inputs of assistant entries that name a
 *      session file under .harness/state/slices/<id>/sessions/ (an absolute prefix must equal root).
 *   2. On-disk confirmation: the file exists under root, parses, its slice_id matches, and its
 *      timestamp appears verbatim in the same tool input (a `cat` read does not qualify).
 *   3. Decision: one confirmed slice -> bound (phase of its latest confirmed session, latest by
 *      Date.parse); none -> not-bound; more than one -> F5.
 *   4. not-bound: TEL-6 rule 1 only (HARNESS_SLICE_ID naming an existing slice -> that slice and its
 *      manifest phase, outcome stays not-bound); rule 2 (single in_progress slice) is never used (ADR-003).
 *   5. Failures (slice_id and phase null): F1 transcript path missing, not .jsonl, absent, not a regular
 *      file, or over 64 MiB; F2 transcript unreadable; F3 a confirmed session whose phase is off the
 *      phase enum; F4 any exception (attributeRun never throws); F5 more than one slice; F6 no
 *      transcript (host not usage-exposing): rule 1 -> outcome `env`, else null with F6.
 *
 * Input: exactly one transcript source: `transcriptText` (string), or `transcriptPath` (path to a
 * .jsonl file), or `noTranscript: true` (non-usage-exposing host; F6 handling). `transcriptText`
 * wins when it is a string; otherwise `transcriptPath` is used (missing -> F1).
 *
 * Pure policy: reads session files only, never writes, emits no spans, and never returns the
 * matched path or tool input (TEL-1).
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const SLICES_MARKER = '.harness/state/slices/';
const APPEND_TOOLS = new Set(['Write', 'Edit', 'MultiEdit', 'Bash']);
/** Mirrors cost-lib MAX_TRANSCRIPT_BYTES (size > limit is rejected); not imported to keep this module standalone. */
const MAX_TRANSCRIPT_BYTES = 64 * 1024 * 1024;
/**
 * Phase enum (sync-state FALLBACK_PHASES). Local copy: importing sync-state.mjs reads the vocabulary
 * and pulls child_process at load time, which this never-throwing policy module must not depend on.
 */
const PHASES = new Set(['discovery', 'spec', 'validation', 'domain', 'design', 'task_planning', 'implementation', 'qa', 'knowledge']);
const SLICE_ID_RE = /^[a-z0-9-]+$/;

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** @param {string} root absolute repo root without trailing slash */
function sessionPathRegExp(root) {
  return new RegExp(
    `(?:^|[\\s"'=/])((?:${escapeRegExp(root)}/)?\\.harness/state/slices/([a-z0-9-]+)/sessions/([^/\\s"'<>|;&]+\\.json))`,
    'g',
  );
}

/** Tool input as text: file_path + content/new_string (MultiEdit: edits[].new_string), or command. */
function toolInputText(name, input) {
  if (!input || typeof input !== 'object') return '';
  if (name === 'Bash') return typeof input.command === 'string' ? input.command : '';
  const parts = [input.file_path, input.content, input.new_string];
  if (Array.isArray(input.edits)) for (const e of input.edits) parts.push(e?.new_string);
  return parts.filter((p) => typeof p === 'string').join('\n');
}

/**
 * Absolute-prefix rule: when the matched path has no root prefix, the path token it sits in must
 * not continue an absolute path (another checkout). Relative prefixes such as `./` are accepted.
 */
function foreignAbsolutePrefix(text, start, captured, root) {
  if (captured.startsWith(`${root}/`)) return false;
  let i = start;
  while (i > 0 && !/[\s"'=]/.test(text[i - 1])) i -= 1;
  const prefix = text.slice(i, start);
  return prefix.startsWith('/') || prefix.startsWith('~');
}

/** Session file under root confirmed as written by this tool input, or null. */
function confirmSession(root, sliceId, file, text) {
  const path = join(root, '.harness', 'state', 'slices', sliceId, 'sessions', file);
  if (!existsSync(path)) return null;
  let session;
  try {
    session = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
  if (!session || session.slice_id !== sliceId) return null;
  if (typeof session.timestamp !== 'string' || !text.includes(session.timestamp)) return null;
  return { timestamp: session.timestamp, phase: session.phase };
}

/** Yields [name, input] for each append-capable tool_use block of an assistant entry. */
function* appendToolUses(entry) {
  if (entry?.type !== 'assistant') return;
  const content = entry.message?.content;
  if (!Array.isArray(content)) return;
  for (const block of content) {
    if (block?.type === 'tool_use' && APPEND_TOOLS.has(block.name)) yield [block.name, block.input];
  }
}

/** Failure outcome carrier: thrown internally, mapped to a null attribution. */
class AttributionFailure extends Error {
  constructor(outcome) {
    super(outcome);
    this.outcome = outcome;
  }
}

/** Transcript text from a .jsonl path: F1 for a bad/absent/oversized path, F2 when reading fails. */
function readTranscript(path) {
  if (typeof path !== 'string' || !path.endsWith('.jsonl')) throw new AttributionFailure('F1');
  let st;
  try {
    st = statSync(path);
  } catch {
    throw new AttributionFailure('F1');
  }
  if (!st.isFile() || st.size > MAX_TRANSCRIPT_BYTES) throw new AttributionFailure('F1');
  try {
    return readFileSync(path, 'utf8');
  } catch {
    throw new AttributionFailure('F2');
  }
}

/** TEL-6 rule 1: HARNESS_SLICE_ID naming an existing slice -> { slice_id, phase }, else null. */
function sliceFromEnv(root, env) {
  const id = env?.HARNESS_SLICE_ID;
  if (typeof id !== 'string' || !SLICE_ID_RE.test(id)) return null;
  const path = join(root, '.harness', 'state', 'slices', id, 'manifest.json');
  if (!existsSync(path)) return null;
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
  if (!manifest || typeof manifest !== 'object') return null;
  return { slice_id: id, phase: typeof manifest.phase === 'string' ? manifest.phase : null };
}

const instant = (ts) => {
  const t = Date.parse(ts);
  return Number.isNaN(t) ? -Infinity : t;
};

/** Latest confirmed session per slice from own-append evidence (steps 1-2). */
function confirmedSessions(repoRoot, transcriptText) {
  const re = sessionPathRegExp(repoRoot);
  /** @type {Map<string, { timestamp: string, phase: unknown }>} */
  const confirmed = new Map();
  for (const line of transcriptText.split('\n')) {
    if (!line.includes(SLICES_MARKER)) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    for (const [name, input] of appendToolUses(entry)) {
      const text = toolInputText(name, input);
      for (const m of text.matchAll(re)) {
        const [, captured, sliceId, file] = m;
        if (foreignAbsolutePrefix(text, m.index + m[0].length - captured.length, captured, repoRoot)) continue;
        const session = confirmSession(repoRoot, sliceId, file, text);
        if (!session) continue;
        if (!PHASES.has(session.phase)) throw new AttributionFailure('F3');
        const prev = confirmed.get(sliceId);
        if (!prev || instant(session.timestamp) > instant(prev.timestamp)) confirmed.set(sliceId, session);
      }
    }
  }
  return confirmed;
}

function attribute({ root, transcriptText, transcriptPath, noTranscript, env }) {
  const repoRoot = String(root ?? '').replace(/\/+$/, '');
  if (noTranscript === true) {
    const bound = sliceFromEnv(repoRoot, env);
    return bound ? { ...bound, outcome: 'env' } : { slice_id: null, phase: null, outcome: 'F6' };
  }
  const text = typeof transcriptText === 'string' ? transcriptText : readTranscript(transcriptPath);
  const confirmed = confirmedSessions(repoRoot, text);
  if (confirmed.size === 1) {
    const [[sliceId, session]] = confirmed;
    return { slice_id: sliceId, phase: session.phase, outcome: 'bound' };
  }
  if (confirmed.size > 1) return { slice_id: null, phase: null, outcome: 'F5' };
  const bound = sliceFromEnv(repoRoot, env);
  return { slice_id: bound?.slice_id ?? null, phase: bound?.phase ?? null, outcome: 'not-bound' };
}

/**
 * @param {{ root: string, transcriptText?: string|null, transcriptPath?: string, noTranscript?: boolean,
 *   env?: Record<string, string|undefined> }} args
 * @returns {{ slice_id: string|null, phase: string|null, outcome: string }} never throws (F4)
 */
export function attributeRun(args = {}) {
  try {
    return attribute(args ?? {});
  } catch (err) {
    return { slice_id: null, phase: null, outcome: err instanceof AttributionFailure ? err.outcome : 'F4' };
  }
}
