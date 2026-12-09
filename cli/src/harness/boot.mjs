/**
 * `asdd boot` — the session boot summary (runtime-hooks REQ-007, Claude P-3). Claude Code runs it from a fail-open
 * SessionStart hook and adds its stdout to the session's context, so the kernel, the open slices, and the next ready
 * feature are in context whether or not the model follows the INIT. It summarizes; it does not replace the INIT reads
 * (AGENTS.md stays the order source): names and one line per kernel file, never their bodies.
 *
 * Budgeted: the text is cut at --budget characters (default 6000, about 1.5k tokens).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const DEFAULT_BOOT_BUDGET = 6000;
const CLOSED = new Set(['DONE', 'ABANDONED', 'PARKED']);
const TRUNCATED = '\n…(truncated: asdd boot --budget)';

const readJson = (p) => {
  try {
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
};

/** `inclusion: always` steering files in filename order: { file, title, line }. */
function kernel(root) {
  const dir = join(root, '.harness/steering');
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.endsWith('.md') && !f.startsWith('_')).sort().flatMap((file) => {
    const text = readFileSync(join(dir, file), 'utf8');
    const fm = /^---\n([\s\S]*?)\n---/.exec(text);
    if (!fm || !/^inclusion:\s*always\s*$/m.test(fm[1])) return [];
    const body = text.slice(fm[0].length).split('\n');
    const h1 = body.findIndex((l) => /^# /.test(l));
    const title = h1 >= 0 ? body[h1].slice(2).trim() : file;
    const line = body.slice(h1 + 1).map((l) => l.trim()).find((l) => l && !/^[#>|<-]/.test(l)) ?? '';
    return [{ file, title, line: line.length > 160 ? `${line.slice(0, 157)}…` : line }];
  });
}

/** The features of a slice (manifest paths.features, else the default path). */
function features(root, sliceId) {
  const manifest = readJson(join(root, '.harness/state/slices', sliceId, 'manifest.json'));
  const rel = manifest?.paths?.features || `.harness/features/${sliceId}.features.json`;
  const data = readJson(join(root, rel));
  return Array.isArray(data?.features) ? data.features : [];
}

/** In-progress features and the first feature whose dependencies all pass (priority, then id). */
function nextWork(root, sliceId) {
  const list = features(root, sliceId);
  const passing = new Set(list.filter((f) => f.status === 'passing').map((f) => f.id));
  const active = list.filter((f) => f.status === 'in_progress');
  const ready = list
    .filter((f) => !['passing', 'in_progress', 'blocked'].includes(f.status))
    .filter((f) => (Array.isArray(f.depends_on) ? f.depends_on : []).every((d) => passing.has(d)))
    .sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99) || String(a.id).localeCompare(String(b.id)))[0];
  return { active, ready };
}

/** The boot text for `root`, at most `budget` characters. */
export function bootSummary(root = process.cwd(), { budget = DEFAULT_BOOT_BUDGET } = {}) {
  const out = ['ASDD boot summary (asdd boot). AGENTS.md → INIT stays the order source: read the kernel files by path.', ''];
  const k = kernel(root);
  out.push('Kernel (.harness/steering, inclusion: always):');
  out.push(...(k.length ? k.map((e) => `- ${e.file} — ${e.title}${e.line ? `: ${e.line}` : ''}`) : ['- none found']));
  out.push('');
  const registry = readJson(join(root, '.harness/state/registry.json'));
  if (!Array.isArray(registry?.slices)) {
    out.push('Slices: no .harness/state/registry.json — run asdd sync.');
  } else {
    const open = registry.slices.filter((s) => s?.slice_id && !CLOSED.has(s.status));
    if (!open.length) {
      out.push('Slices: none open — ask for intent, or unpark a slice.');
    } else {
      const w = Math.max(...open.map((s) => s.slice_id.length));
      out.push('Open slices (slice, phase, mode):');
      out.push(...open.map((s) => `  ${s.slice_id.padEnd(w)}  ${String(s.phase ?? '?').padEnd(14)}  ${s.mode ?? '?'}`));
      const next = open.filter((s) => s.phase === 'implementation').flatMap((s) => {
        const { active, ready } = nextWork(root, s.slice_id);
        return [
          ...active.map((f) => `- ${s.slice_id}: in progress ${f.id}${f.title ? ` (${f.title})` : ''}`),
          ...(ready ? [`- ${s.slice_id}: next ready ${ready.id}${ready.title ? ` (${ready.title})` : ''}`] : []),
        ];
      });
      if (next.length) out.push('', 'Implementation:', ...next);
    }
  }
  const text = `${out.join('\n')}\n`;
  const max = Math.max(Number(budget) || DEFAULT_BOOT_BUDGET, TRUNCATED.length + 1);
  return text.length <= max ? text : `${text.slice(0, max - TRUNCATED.length)}${TRUNCATED}`;
}

/** The runtime whose session-start payload this is: Cursor `sessionStart`, Claude Code `SessionStart`, else null. */
export function bootRuntime(input) {
  const event = input?.hook_event_name;
  return event === 'sessionStart' ? 'cursor' : event === 'SessionStart' ? 'claude' : null;
}

/**
 * The hook answer for `text` in a runtime's shape (runtime-cursor-hooks REQ-003, C-3): Claude Code adds plain stdout to
 * the context; Cursor reads `additional_context` from JSON (live capture, cursor-agent 2026.10.01: the model saw it);
 * Devin drops plain stdout and reads Claude Code's JSON `additionalContext` (live capture, devin 3000.16.16).
 */
export function bootOutput(text, runtime) {
  if (runtime === 'cursor') return `${JSON.stringify({ additional_context: text })}\n`;
  if (runtime === 'devin') return `${JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: text } })}\n`;
  return text;
}

function hookPayload() {
  if (process.stdin.isTTY) return null; // a person at a terminal: no payload to wait for
  try {
    const raw = readFileSync(0, 'utf8');
    return raw.trim() ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

// asdd CLI: `asdd boot [--budget n] [--owner=<runtime>]`. Run from a session-start hook, the payload picks the answer's
// shape, and the owner rule (hook-owner.mjs) keeps one boot per session when Claude Code and Cursor are both installed.
import { parseCommand } from './commands.mjs';

export async function run(argv = []) {
  const { values } = parseCommand('boot', argv);
  const root = process.cwd();
  const payload = hookPayload();
  const detected = bootRuntime(payload);
  const owner = values.owner ?? null;
  let call = detected;
  if (detected) {
    const lib = await import('./hook-owner.mjs').catch(() => null);
    call = lib?.callRuntime?.(detected, owner, payload) ?? detected; // a Devin SessionStart reads as Claude Code's
    if (owner && lib?.defersToOwner({ root, owner, detected, hook: 'boot', input: payload })) {
      if (detected === 'cursor') process.stdout.write('{}\n');
      return 0;
    }
  }
  process.stdout.write(bootOutput(bootSummary(root, { budget: values.budget }), call ?? owner));
  return 0;
}
