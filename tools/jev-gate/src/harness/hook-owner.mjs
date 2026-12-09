// GENERATED from cli/src/harness/hook-owner.mjs by asdd kit vendor: edit the source, then rerun it.
/**
 * Hook owner rule (runtime-hooks REQ-002/003, coexistence X-1). Every kit hook names the runtime it was installed for
 * (`--owner=<runtime>`). Cursor also runs the hooks in .claude/settings.json, so with both runtimes installed one event
 * could run the same kit hook twice. A hook steps aside only when the payload comes from another runtime that is
 * installed in this project AND got its own kit hook for the same command — that one answers instead. Anything unknown
 * (no owner, unknown payload, unreadable project.json) runs the hook: the rule fails toward checking, never toward
 * skipping. No parser import: hooks must answer whatever else in the package is broken.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The kit hooks the installer wires per runtime (cli/src/install/runtimes.mjs). */
export const OWN_HOOKS = {
  claude: ['gate', 'verify', 'gate-edit', 'boot'],
  cursor: ['gate', 'verify', 'gate-edit', 'boot'],
  kiro: ['gate', 'verify', 'gate-edit', 'boot'],
  opencode: ['gate', 'verify', 'gate-edit', 'boot'],
  devin: ['gate', 'verify', 'gate-edit', 'boot'],
  codex: ['gate', 'verify', 'gate-edit', 'boot'],
};

/**
 * Runtimes whose own kit hooks send Claude Code-shaped payloads (runtime-native-hooks REQ-005, live capture): Kiro's
 * agent hooks (PreToolUse/Stop/SessionStart), the kit's OpenCode plugin, and Codex's `.codex/hooks.json` (runtime-codex,
 * live capture cli/test/fixtures/runtimes/codex/: Claude Code's payload plus `turn_id`; Codex never runs
 * .claude/settings.json). Their payload reads as `claude`, so for an
 * owner listed here a `claude` payload is the owner's own: never a reason to step aside, and the span names the owner.
 */
export const CLAUDE_SHAPED_OWNERS = new Set(['kiro', 'opencode', 'codex']);

/**
 * A Devin payload (runtime-native-hooks REQ-005, live capture cli/test/fixtures/runtimes/devin/): Claude Code's event
 * names and fields, but never Claude Code's `transcript_path` or `cwd`; a tool event carries `prompt_id`, SessionStart
 * `source`. Devin also runs the hooks in .claude/settings.json, so this is how Claude Code's copy tells the two apart.
 */
export function isDevinPayload(input) {
  if (!input || typeof input !== 'object' || !/^[A-Z]/.test(String(input.hook_event_name ?? ''))) return false;
  if (Object.hasOwn(input, 'transcript_path') || Object.hasOwn(input, 'cwd')) return false;
  return Object.hasOwn(input, 'prompt_id') || (input.hook_event_name === 'SessionStart' && Object.hasOwn(input, 'source'));
}

/**
 * The runtime a hook call belongs to: the payload's, except a Claude-shaped payload reaching a Claude-shaped owner
 * (that owner's own), and a Devin payload (`devin`).
 */
export function callRuntime(detected, owner, input) {
  if (detected !== 'claude') return detected;
  if (CLAUDE_SHAPED_OWNERS.has(owner)) return owner;
  return isDevinPayload(input) ? 'devin' : detected;
}

/** `--owner=<runtime>` or `--owner <runtime>` from a hook's argv; null when absent. */
export function ownerArg(argv = []) {
  for (let i = 0; i < argv.length; i += 1) {
    const a = String(argv[i]);
    if (a.startsWith('--owner=')) return a.slice('--owner='.length) || null;
    if (a === '--owner') return argv[i + 1] ? String(argv[i + 1]) : null;
  }
  return null;
}

function installedRuntimes(root) {
  try {
    const runtimes = JSON.parse(readFileSync(join(root, '.harness/config/project.json'), 'utf8')).runtimes;
    return Array.isArray(runtimes) ? runtimes : [];
  } catch {
    return [];
  }
}

/** True when this call belongs to another runtime's own kit hook, so this (`owner`'s) copy should step aside. */
export function defersToOwner({ root = process.cwd(), owner, detected, hook, input }) {
  const call = callRuntime(detected, owner, input);
  if (!owner || !call || call === 'cli' || call === owner) return false;
  if (!(OWN_HOOKS[call] ?? []).includes(hook)) return false;
  return installedRuntimes(root).includes(call);
}
