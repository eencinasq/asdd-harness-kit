/**
 * Command safety gate — pattern whitelist/deny only.
 *
 * Library use:
 *   import { checkCommandSafety } from './command-gate.mjs';
 *
 * Formerly jev-command-gate.mjs. Hooks call it as `asdd gate`; the installer rewrites hook
 * entries that still name .harness/scripts/command-gate.mjs or jev-command-gate.mjs.
 *
 * CLI use (runtime hook contracts, auto-detected from the stdin payload):
 *   Cursor `beforeShellExecution`:  stdin {"command": "...", ...}
 *     → stdout {"permission": "allow"|"deny", "user_message": "...", "agent_message": "..."}
 *   Claude Code `PreToolUse` (Bash): stdin {"hook_event_name": "PreToolUse", "tool_input": {"command": "..."}, ...}
 *     → stdout {"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "allow"|"deny", "permissionDecisionReason": "..."}}
 *   Any other event with `tool_input.command` (Cursor's camelCase `preToolUse`, also sent to imported Claude hooks)
 *     → stdout with both shapes above; a deny also exits 2 (runtime-coexistence REQ-003).
 *   Otherwise exits 0 with a JSON verdict; hooks should set failClosed: true
 *   so a gate crash blocks the command instead of letting it through.
 *   A hook denial is recorded as a learning signal by pattern label (never the command text).
 *   After the verdict is written, each hook call appends one `command` span (verdict + command_label, never the
 *   command text) through a guarded import of telemetry-lib.mjs; a telemetry failure never changes the verdict.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const DANGEROUS_PATTERNS = [
  /^rm\s+-rf/,
  /^rm\s+-r\s/,
  /^drop\s+database/i,
  /^truncate\s+table/i,
  /^git\s+push\s+--force/,
  /^git\s+push\s+-f\b/,
  /^git\s+reset\s+--hard/,
  /^dd\s+if=/,
  /^mkfs/,
  /^chmod\s+777/,
  /^chmod\s+-R\s+777/
];

const ALLOWED_COMMANDS = [
  /^git\s+status/,
  /^git\s+diff/,
  /^git\s+log/,
  /^git\s+branch/,
  /^git\s+add/,
  /^ls\b/,
  /^cat\b/,
  /^echo\b/,
  /^pwd\b/,
  /^node\s+\.harness\/scripts/,
  /^npm\s+test/,
  /^npm\s+run/,
  /^node\s+--test/
];

// Read-only mode (po-readonly-gate, G28): the PO/PM shaping session sets HARNESS_GATE_MODE=readonly. Deny by default;
// only these read commands pass, segment by segment. A denylist cannot enumerate every way a shell writes.
const ASDD = String.raw`(?:node\s+(?:\S*\/)?cli\/bin\/asdd\.mjs|npx\s+asdd(?:-harness-kit)?|asdd)`;
const READONLY_COMMANDS = [
  /^(?:ls|cat|head|tail|wc|pwd|echo|printf|grep|rg|cut|tr|uniq|which|basename|dirname|date|true|test|jq|stat|file|tree)\b/,
  /^sort\b(?!.*\s-o\b)/,
  /^find\b(?!.*\s-(?:delete|exec|execdir|ok|okdir|fprint|fprint0|fprintf|fls)\b)/,
  /^git\s+(?:status|log|diff|show|rev-parse|ls-files|blame|grep|shortlog|describe)\b/,
  /^git\s+branch(?:\s+(?:-a|-r|-v|-vv|--list|--show-current|--contains\s+\S+))*\s*$/,
  new RegExp(`^${ASDD}\\s+(?:status|drift|check|check-config|doctor|converge|waves|portfolio|skill-eval|help|--version|knowledge\\s+(?:search|trace|slice|status|patterns|sync))\\b`),
  new RegExp(`^${ASDD}\\s+intake\\b.*\\s--dry-run\\b`),
  /^codegraph\s+(?:explore|query|context|node|files|status|sync|init)\b/,
  /^gh\s+(?:issue|pr)\s+(?:view|list|status)\b/,
  /^gh\s+search\b/,
];

/** True when the session runs the gate in read-only mode (HARNESS_GATE_MODE=readonly). */
export function isReadonlyMode(env = process.env) {
  return String(env?.HARNESS_GATE_MODE ?? '').trim().toLowerCase() === 'readonly';
}

/** Read-only verdict: every segment must be an allowlisted read; no file redirection, no command substitution. */
export function readonlyVerdict(command) {
  const text = String(command || '').trim();
  if (!text) return { allowed: false, reason: 'empty command' };
  if (/\$\(|`|<\(|>\(/.test(text)) return { allowed: false, reason: 'command substitution is not allowed in read-only mode' };
  const stripped = text.replace(/\d?>&\d/g, ' ').replace(/(?:\d|&)?>>?\s*\/dev\/null/g, ' ');
  if (/>/.test(stripped)) return { allowed: false, reason: 'writing to a file is not allowed in read-only mode' };
  for (const raw of stripped.split(/&&|\|\||;|\||\n/)) {
    const segment = raw.trim().replace(/^(?:[A-Za-z_][A-Za-z0-9_]*=\S*\s+)+/, '');
    if (!segment) continue;
    if (!READONLY_COMMANDS.some((re) => re.test(segment))) {
      return { allowed: false, reason: `"${segment.split(/\s+/).slice(0, 3).join(' ')}" is not a read-only command` };
    }
  }
  return { allowed: true, reason: 'read-only allowlist' };
}

export function isDangerousCommand(command) {
  const text = String(command || '').trim();
  if (!text) return true;
  if (ALLOWED_COMMANDS.some((pattern) => pattern.test(text))) return false;
  if (DANGEROUS_PATTERNS.some((pattern) => pattern.test(text))) return true;
  if (text.startsWith('sudo ')) return true;
  return false;
}

/** Which dangerous pattern a command hit, as a short label (`git push --force`, `sudo`), or null. */
export function deniedLabel(command) {
  const text = String(command || '').trim();
  if (!text) return 'empty';
  if (ALLOWED_COMMANDS.some((pattern) => pattern.test(text))) return null;
  for (const pattern of DANGEROUS_PATTERNS) {
    const m = text.match(pattern);
    if (m) return m[0].trim().toLowerCase().replace(/\s+/g, ' ');
  }
  return text.startsWith('sudo ') ? 'sudo' : null;
}

/**
 * Span label from the closed set (REQ-007, ADR-007 AMB-009): `override`, `empty`, the denied pattern label,
 * `allowlist`, or `unmatched`. Never command text beyond the pattern label.
 */
export function commandLabel(command, verdict) {
  if (verdict?.method === 'override') return 'override';
  if (verdict?.method === 'no-command') return 'empty';
  if (verdict?.method === 'pattern-deny') return deniedLabel(command) ?? 'unmatched';
  const text = String(command || '').trim();
  if (!text) return 'empty';
  return ALLOWED_COMMANDS.some((pattern) => pattern.test(text)) ? 'allowlist' : 'unmatched';
}

/**
 * Span runtime (ACT-002, D-2): claude for PreToolUse, cursor for a Cursor-shaped payload (beforeShellExecution, or a
 * camelCase preToolUse that Cursor sends to its own and to imported Claude hooks), else cli.
 */
export function gateRuntime(input) {
  if (!input || typeof input !== 'object') return 'cli';
  if (input.hook_event_name === 'PreToolUse') return 'claude';
  if (Object.hasOwn(input, 'command') || input.hook_event_name === 'beforeShellExecution') return 'cursor';
  if (input.hook_event_name === 'preToolUse') return 'cursor';
  return 'cli';
}

/**
 * Payload shape (runtime-coexistence REQ-003): `claude` (PreToolUse), `shell` (Cursor beforeShellExecution, top-level
 * `command`), or `generic` — any other event that carries `tool_input.command` (Cursor's camelCase preToolUse reaching
 * an imported Claude hook). A generic payload is gated like the others; its caller's response contract is unknown.
 */
function payloadShape(input) {
  if (input.hook_event_name === 'PreToolUse') return 'claude';
  if (typeof input.command === 'string' || input.hook_event_name === 'beforeShellExecution') return 'shell';
  return typeof input.tool_input?.command === 'string' ? 'generic' : 'shell';
}

// Telemetry is best-effort and runs only after the verdict is written (ADR-001): a missing or broken lib, a throw,
// or emit() returning false is a no-op.
// Gate-seam test classification (profiling v2 D-3): a test-runner command emits a `kind:"test"` span
// (the only timing a pre-exec hook can honestly claim); all other commands emit `kind:"command"`.
const TEST_LABEL = /^(npm\s+test|pnpm\s+(run\s+|exec\s+nx\s+)test|node\s+--test|npx\s+(nx|jest|vitest|mocha))/;

function testRunner(text) {
  if (/^npm\s+test/.test(text)) return 'npm-test';
  if (/^node\s+--test/.test(text)) return 'node-test';
  if (/jest/.test(text)) return 'jest';
  if (/vitest/.test(text)) return 'vitest';
  if (/mocha/.test(text)) return 'mocha';
  if (/\bnx\b/.test(text)) return 'nx';
  if (/^pnpm\b/.test(text)) return 'pnpm';
  return 'other';
}

// Telemetry is best-effort and lazy: a missing lib must never change the verdict.
async function emitGateSpan(root, { runtime, start, end, status, kind, attributes }) {
  const tel = await import('./telemetry-lib.mjs').catch(() => null);
  try {
    if (!tel) return;
    const where = root ?? process.cwd();
    const { slice_id, phase } = tel.attribute(where);
    const span = tel.buildSpan(tel.startTrace(), {
      kind: kind ?? 'command',
      process_name: 'command-gate',
      runtime,
      slice_id,
      phase,
      start,
      end,
      status,
      attributes,
    });
    tel.emit(span, { root: where });
  } catch {
    // ignore
  }
}

// Learning is best-effort and lazy: a missing lib must never change the verdict.
async function recordDenial(command, runtime, where) {
  try {
    const root = where ?? process.cwd();
    if (!existsSync(join(root, '.harness'))) return;
    const { writeCommandSignal } = await import('./learning-lib.mjs');
    writeCommandSignal(root, isReadonlyMode() ? 'readonly' : deniedLabel(command) ?? 'unknown', { runtime });
  } catch {
    // ignore
  }
}

export async function checkCommandSafety(command, { override = false, env = process.env } = {}) {
  // Read-only mode: the override flag does not apply (the PO session cannot opt out of it).
  if (isReadonlyMode(env)) {
    const v = readonlyVerdict(command);
    return v.allowed
      ? { allowed: true, method: 'readonly-allow', reason: v.reason, confidence: 1 }
      : { allowed: false, method: 'readonly-deny', reason: `${v.reason}; this session is read-only (HARNESS_GATE_MODE=readonly)`, confidence: 1 };
  }
  if (override) {
    return { allowed: true, method: 'override', reason: 'Manual override specified' };
  }
  if (!isDangerousCommand(command)) {
    return { allowed: true, method: 'pattern-whitelist', reason: 'Command does not match dangerous patterns', confidence: 1 };
  }
  // Fail-closed on dangerous patterns.
  return {
    allowed: false,
    method: 'pattern-deny',
    reason: 'Command matches a dangerous pattern; ask the user to confirm and retry with override if intentional',
    confidence: 1,
  };
}

function readStdin() {
  try {
    const raw = readFileSync(0, 'utf8');
    return raw.trim() ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

const writeStdout = (line) => process.stdout.write(line);

/**
 * One hook call: read the payload, write the verdict JSON, then emit one `command` span (REQ-007).
 * Seam for tests: `readInput`, `write`, `safety` (defaults: stdin, stdout, checkCommandSafety), `root` for the
 * telemetry stream (default cwd), and `state`, which runHookCli reads on its error path.
 */
export async function runHook({ readInput = readStdin, write = writeStdout, safety = checkCommandSafety, root, state = {}, owner = null } = {}) {
  state.start = Date.now();
  const input = readInput();
  state.input = input;
  state.runtime = gateRuntime(input);
  const shape = payloadShape(input);
  // Owner rule (runtime-hooks REQ-002): another installed runtime's own gate answers this call; this copy allows, with
  // no span and no signal. The lib loads lazily: missing or broken, the gate runs as before (toward checking).
  if (owner) {
    const lib = await import('./hook-owner.mjs').catch(() => null);
    let defer = false;
    try {
      // A Claude-shaped payload from a Kiro or OpenCode hook is that runtime's own call, and a Devin payload Devin's
      // (runtime-native-hooks REQ-003/REQ-005).
      state.runtime = lib?.callRuntime?.(state.runtime, owner, input) ?? state.runtime;
      defer = Boolean(lib?.defersToOwner({ root: root ?? process.cwd(), owner, detected: gateRuntime(input), hook: 'gate', input }));
    } catch {
      defer = false;
    }
    if (defer) {
      const claudeAllow = { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'allow' } };
      write(`${JSON.stringify(shape === 'claude' ? claudeAllow : shape === 'generic' ? { permission: 'allow', ...claudeAllow } : { permission: 'allow' })}\n`);
      return;
    }
  }
  const isClaude = shape === 'claude';
  const command = shape === 'shell'
    ? typeof input.command === 'string' ? input.command : ''
    : String(input.tool_input?.command ?? '');
  const verdict = command
    ? await safety(command, { override: input.override === true })
    : { allowed: true, method: 'no-command', reason: 'no command in hook payload' };
  if (!verdict.allowed) await recordDenial(command, isClaude ? 'claude' : 'cursor', root);

  let output;
  if (shape === 'generic') {
    // Both verdict shapes, and exit 2 on deny: every supported runtime blocks a hook that exits 2.
    const reason = `Blocked by harness command gate (${verdict.method}): ${verdict.reason || 'unsafe command'}`;
    output = {
      permission: verdict.allowed ? 'allow' : 'deny',
      hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: verdict.allowed ? 'allow' : 'deny' },
    };
    if (!verdict.allowed) {
      output.user_message = reason;
      output.agent_message = `Command denied by the asdd command gate (${verdict.method}). Ask the user to confirm and retry with an explicit override if it is intentional.`;
      output.hookSpecificOutput.permissionDecisionReason = `${reason}. Ask the user to confirm before retrying.`;
      state.exitCode = 2;
      state.stderr = reason;
    }
  } else if (isClaude && verdict.allowed && state.runtime === 'codex') {
    // Codex marks `permissionDecision: "allow"` as a failed hook (live run, runtime-codex REQ-003); `{}` is a pass.
    output = {};
  } else if (isClaude) {
    output = {
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: verdict.allowed ? 'allow' : 'deny',
      },
    };
    if (!verdict.allowed) {
      output.hookSpecificOutput.permissionDecisionReason =
        `Blocked by harness command gate (${verdict.method}): ${verdict.reason || 'unsafe command'}. Ask the user to confirm before retrying.`;
    }
  } else {
    output = { permission: verdict.allowed ? 'allow' : 'deny' };
    if (!verdict.allowed) {
      output.user_message = `Blocked by harness command gate (${verdict.method}): ${verdict.reason || 'unsafe command'}`;
      output.agent_message = `Command denied by the asdd command gate (${verdict.method}). Ask the user to confirm and retry with an explicit override if it is intentional.`;
    }
  }
  state.label = commandLabel(command, verdict);
  write(`${JSON.stringify(output)}\n`);
  const end = Date.now();

  const runner = command && TEST_LABEL.test(String(command).trim()) ? testRunner(String(command).trim()) : null;
  await emitGateSpan(root, {
    runtime: state.runtime,
    start: state.start,
    end,
    status: 'OK',
    kind: runner ? 'test' : 'command',
    attributes: {
      verdict: verdict.allowed ? 'allow' : 'deny',
      command_label: state.label,
      ...(runner ? { test_runner: runner } : {}),
      ...(!verdict.allowed ? { failure_signature: `command:${deniedLabel(command) ?? 'unknown'}` } : {}),
    },
  });
}

/**
 * Hook entrypoint: read the payload on stdin, print the verdict JSON. Exits 0, except a deny on a generic payload
 * (runtime-coexistence REQ-003), which exits 2 with the reason on stderr. Accepts runHook's seam.
 */
export async function runHookCli(deps = {}) {
  const write = deps.write ?? writeStdout;
  const state = {};
  await runHook({ ...deps, write, state }).then(() => {
    if (state.exitCode) {
      process.stderr.write(`${state.stderr}\n`);
      process.exitCode = state.exitCode;
    }
  }).catch(async (error) => {
    const claudeDeny = {
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: `Command gate error: ${error.message}`,
      },
    };
    write(
      `${JSON.stringify({ permission: 'deny', user_message: `Command gate error: ${error.message}`, ...claudeDeny })}\n`
    );
    process.exitCode = 0;
    // REQ-007: the error path still emits its span, after the deny is written (fail-closed first).
    await emitGateSpan(deps.root, {
      runtime: state.runtime ?? gateRuntime(state.input),
      start: state.start,
      end: Date.now(),
      status: 'ERROR',
      attributes: { verdict: 'deny', command_label: state.label },
    });
  });
}

// asdd CLI: `asdd kit vendor` drops everything from this line down in the MCP servers' copies.
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/**
 * `asdd gate [--owner=<runtime>]`: the hook payload comes on stdin. A hook imports nothing it does not need (not even
 * the argument parser; the dispatcher validated the command line): it must deny on its own whatever else is broken.
 */
export async function run(argv = []) {
  const { ownerArg } = await import('./hook-owner.mjs').catch(() => ({ ownerArg: () => null }));
  await runHookCli({ owner: ownerArg(argv) });
}

const isEntry = () => {
  try {
    return Boolean(process.argv[1]) && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
  } catch {
    return false;
  }
};
if (isEntry()) await run();
