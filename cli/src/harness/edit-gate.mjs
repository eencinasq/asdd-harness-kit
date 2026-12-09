/**
 * `asdd gate-edit` — the edit hook (runtime-hooks REQ-004…006, Claude P-4). Claude Code calls it at
 * PreToolUse(Write|Edit|NotebookEdit) with the file about to change. It maps the file the way DRIFT-01 does at Stop
 * (editing slices, their spec docs and scope_paths, exact files of DONE/PARKED slices, harness-managed and exempt
 * paths, vendored copies by their source), so an edit outside the active slice is caught when it happens, not after.
 *
 * Mode: HARNESS_EDIT_GATE, else project.json drift.edit_gate, else `warn` (unknown values → warn):
 *   off     — no decision for anything;
 *   warn    — an unmapped edit is allowed with a warning (systemMessage + additionalContext, no permissionDecision);
 *   enforce — an unmapped edit is denied with the reason.
 * "No decision" is empty stdout: the user's own permission flow applies. Test files are allowed (DRIFT-01 maps a test
 * by the REQ ids it mentions, which only exist after the write; Stop still checks them).
 *
 * The hook fails open (no decision) on an internal error: DRIFT-01 at Stop stays the closed sensor. Telemetry and the
 * learning signal are best-effort, after the answer is written.
 *
 * Cursor (runtime-cursor-hooks REQ-002, C-4) wires it at preToolUse with matcher `Write`, and the payload says which
 * runtime called (`preToolUse` → Cursor, `PreToolUse` → Claude Code). Live capture, cursor-agent 2026.10.01
 * (cli/test/fixtures/runtimes/cursor/): edits arrive as tool `Write` with an absolute tool_input.file_path; a deny is
 * `{"permission":"deny",...}`; empty stdout lets the write through; an allow's agent_message never reaches the model,
 * so a Cursor warning has no channel — warn mode there records the span and answers nothing.
 */
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { harnessManaged, isExempt, listSlices, mappedPaths, matchesPath, testFileMatcher } from './drift-lib.mjs';

export const EDIT_GATE_MODES = ['off', 'warn', 'enforce'];
const EDIT_PHASES = ['implementation', 'qa'];

/** The mode for this call: env, then project.json drift.edit_gate, then warn. */
export function editGateMode(root, env = process.env) {
  const pick = (v) => (EDIT_GATE_MODES.includes(v) ? v : null);
  if (env?.HARNESS_EDIT_GATE !== undefined) return pick(env.HARNESS_EDIT_GATE) ?? 'warn';
  try {
    return pick(JSON.parse(readFileSync(join(root, '.harness/config/project.json'), 'utf8'))?.drift?.edit_gate) ?? 'warn';
  } catch {
    return 'warn';
  }
}

const safeReal = (p) => {
  try {
    return realpathSync(p);
  } catch {
    return null;
  }
};

/** The repo-relative POSIX path of `file`, or null when it is outside `root` (symlinked roots like /var → /private/var). */
export function repoRelative(root, file) {
  if (typeof file !== 'string' || !file) return null;
  const abs = isAbsolute(file) ? file : resolve(root, file);
  // A new file may sit in folders that do not exist yet: resolve the nearest existing ancestor (macOS /var → /private/var).
  let dir = dirname(abs);
  let rest = basename(abs);
  while (!safeReal(dir) && dirname(dir) !== dir) {
    rest = join(basename(dir), rest);
    dir = dirname(dir);
  }
  const realDir = safeReal(dir);
  const files = [abs, realDir ? join(realDir, rest) : null].filter(Boolean);
  for (const base of [root, safeReal(root)].filter(Boolean)) {
    for (const f of files) {
      const rel = relative(base, f);
      if (rel && !rel.startsWith('..') && !isAbsolute(rel)) return rel.split('\\').join('/');
    }
  }
  return null;
}

const NONE = (reason) => ({ decision: 'none', reason });

/** The runtime whose hook payload this is: Cursor's events are camelCase, Claude Code's PascalCase. */
export function payloadRuntime(input) {
  const event = input?.hook_event_name;
  return event === 'preToolUse' ? 'cursor' : event === 'PreToolUse' ? 'claude' : 'cli';
}

/** Cursor tools that write a file, as live-captured (fixtures): only these get a decision from a Cursor payload. */
export const CURSOR_EDIT_TOOLS = ['Write'];

const readJson = (p) => {
  try {
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
};

/**
 * Slices by status, loading features only when asked: a hook runs on every edit, and most registry slices are closed.
 * Without a registry (fresh clone), drift-lib's listSlices reads every slice directory.
 */
function sliceIndex(root) {
  const registry = readJson(join(root, '.harness/state/registry.json'));
  if (!Array.isArray(registry?.slices)) {
    const all = listSlices(root);
    return { open: all.filter((s) => s.status === 'in_progress'), closed: () => all.filter((s) => s.status === 'DONE' || s.status === 'PARKED') };
  }
  const load = (entry) => {
    const perSlice = readJson(join(root, '.harness/state/slices', entry.slice_id, 'manifest.json'));
    const features = readJson(join(root, perSlice?.paths?.features || `.harness/features/${entry.slice_id}.features.json`));
    return {
      slice_id: entry.slice_id,
      phase: perSlice?.phase ?? entry.phase ?? 'discovery',
      status: perSlice?.status ?? entry.status ?? 'in_progress',
      features: Array.isArray(features?.features) ? features.features : [],
    };
  };
  const entries = registry.slices.filter((e) => e?.slice_id);
  return {
    open: entries.filter((e) => (e.status ?? 'in_progress') === 'in_progress').map(load).filter((s) => s.status === 'in_progress'),
    closed: () => entries.filter((e) => e.status === 'DONE' || e.status === 'PARKED').map(load),
  };
}

/**
 * Codex edits through `apply_patch` (runtime-codex, live capture cli/test/fixtures/runtimes/codex/): `tool_input.command`
 * is the patch text, and one patch may add, update, delete or move several files. Every path it names is checked.
 */
export function patchPaths(patch) {
  if (typeof patch !== 'string') return [];
  return [...patch.matchAll(/^\*\*\* (?:Add File|Update File|Delete File|Move to): (.+?)\s*$/gm)].map((m) => m[1]);
}

/** The files one payload edits: Codex's patch paths, else the single file_path/notebook_path/path. */
const editedFiles = (input) => {
  const ti = input?.tool_input ?? {};
  // Patch paths are relative to the session's cwd (the payload's), which may sit below the project root.
  const base = typeof input?.cwd === 'string' && input.cwd ? input.cwd : null;
  if (input?.tool_name === 'apply_patch') return patchPaths(ti.command ?? ti.patch ?? ti.input).map((f) => (base && !isAbsolute(f) ? resolve(base, f) : f));
  return [ti.file_path ?? ti.notebook_path ?? ti.path];
};

/**
 * The decision for one payload: { decision: none|warn|deny, reason, path?, slices? }. A patch with several files gets
 * the strictest decision of its files (deny, then warn).
 * Seam for tests: `root`, `input` (the hook payload), `env`.
 */
export function decideEdit({ root = process.cwd(), input = {}, env = process.env } = {}) {
  const mode = editGateMode(root, env);
  if (mode === 'off') return NONE('edit gate off');
  if (payloadRuntime(input) === 'cursor' && !CURSOR_EDIT_TOOLS.includes(input?.tool_name)) return NONE('not a Cursor edit tool');
  const results = editedFiles(input).map((file) => decideFile(root, mode, file));
  return results.find((r) => r.decision === 'deny') ?? results.find((r) => r.decision === 'warn') ?? results[0] ?? NONE('no file inside the project');
}

function decideFile(root, mode, file) {
  const path = repoRelative(root, file);
  if (!path) return NONE('no file inside the project');
  if (isExempt(path, harnessManaged(root))) return NONE('harness path');
  const index = sliceIndex(root);
  const editing = index.open.filter((s) => EDIT_PHASES.includes(s.phase) || s.features.some((f) => f.status === 'in_progress'));
  if (!editing.length) return NONE('no slice is editing');
  const source = path.replace(/^tools\/[^/]+\/src\/harness\//, 'cli/src/harness/');
  const hits = (mapped) => mapped.some((m) => matchesPath(path, m) || matchesPath(source, m));
  if (hits(editing.flatMap((s) => mappedPaths(root, s)))) return NONE('mapped');
  if (testFileMatcher(root)(path)) return NONE('test file (checked at Stop by REQ mention)');
  // DONE/PARKED slices keep covering their exact files (DRIFT-01 K-2): read only when the file is not mapped yet.
  const exactFile = (p) => !/[*?]/.test(p) && /\.[A-Za-z0-9]+$/.test(p);
  if (hits(index.closed().flatMap((s) => mappedPaths(root, s).filter(exactFile)))) return NONE('mapped by a closed slice');
  const ids = editing.map((s) => s.slice_id);
  const reason = `${path} is not mapped by the editing slice${ids.length > 1 ? 's' : ''} ${ids.join(', ')}: add it to a feature's scope_paths (or the slice's spec Mapped list) before editing, or work in the slice that owns it`;
  return { decision: mode === 'enforce' ? 'deny' : 'warn', reason, path, slices: ids };
}

/** The hook answer for a decision in the calling runtime's shape; null for no decision (empty stdout). */
export function editGateOutput(result, runtime = 'claude') {
  if (runtime === 'cursor') {
    if (result.decision !== 'deny') return null; // an allow's message is dropped by Cursor (live capture)
    const text = `Blocked by the asdd edit gate (drift.edit_gate=enforce): ${result.reason}.`;
    return { permission: 'deny', user_message: text, agent_message: text };
  }
  if (result.decision === 'deny') {
    return {
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: `Blocked by the asdd edit gate (drift.edit_gate=enforce): ${result.reason}.`,
      },
    };
  }
  if (result.decision === 'warn') {
    const text = `asdd edit gate (warn): ${result.reason}. DRIFT-01 fails at Stop unless it is mapped.`;
    return { systemMessage: text, hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: text } };
  }
  return null;
}

function readStdin() {
  try {
    const raw = readFileSync(0, 'utf8');
    return raw.trim() ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

async function record(root, result, start, runtime) {
  try {
    if (!existsSync(join(root, '.harness'))) return;
    const tel = await import('./telemetry-lib.mjs').catch(() => null);
    if (tel) {
      const { slice_id, phase } = tel.attribute(root);
      tel.emit(tel.buildSpan(tel.startTrace(), {
        kind: 'hook',
        process_name: 'edit-gate',
        runtime,
        slice_id,
        phase,
        start,
        end: Date.now(),
        status: 'OK',
        attributes: { verdict: result.decision, path: result.path, ...(result.decision === 'deny' ? { failure_signature: 'edit:out-of-scope' } : {}) },
      }), { root });
    }
    if (result.decision === 'deny') {
      const learn = await import('./learning-lib.mjs').catch(() => null);
      learn?.writeCommandSignal(root, 'edit-out-of-scope', { runtime });
    }
  } catch {
    // best-effort
  }
}

/** One hook call. Seam for tests: `root`, `readInput`, `write`, `env`, `owner`. */
export async function runEditGate({ root = process.cwd(), readInput = readStdin, write = (s) => process.stdout.write(s), env = process.env, owner = null } = {}) {
  const start = Date.now();
  const input = readInput();
  const runtime = payloadRuntime(input);
  let label = runtime === 'cursor' ? 'cursor' : 'claude';
  if (owner) {
    // Owner rule (REQ-002): Claude Code's copy steps aside for a Cursor call when Cursor has its own gate-edit hook.
    const lib = await import('./hook-owner.mjs').catch(() => null);
    if (lib?.defersToOwner({ root, owner, detected: runtime, hook: 'gate-edit', input })) return;
    // Kiro's agent hooks, the OpenCode plugin and Devin send Claude-shaped payloads: the span names them (runtime-native-hooks).
    label = lib?.callRuntime?.(label, owner, input) ?? label;
  }
  let result;
  try {
    result = decideEdit({ root, input, env });
  } catch {
    return; // fail open: no decision
  }
  if (result.decision === 'none') return;
  const output = editGateOutput(result, runtime === 'cursor' ? 'cursor' : 'claude');
  if (output) write(`${JSON.stringify(output)}\n`);
  await record(root, result, start, label);
}

// asdd CLI: the command entry (`asdd gate-edit [--owner=<runtime>]`; the dispatcher validated the command line).
export async function run(argv = []) {
  const { ownerArg } = await import('./hook-owner.mjs').catch(() => ({ ownerArg: () => null }));
  await runEditGate({ owner: ownerArg(argv) });
  return 0;
}
