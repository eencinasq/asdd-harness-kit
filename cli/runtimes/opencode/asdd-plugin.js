// Rendered by asdd install from cli/runtimes/opencode/asdd-plugin.js for OpenCode 2. Edit the source; this file is
// regenerated (a copy you changed is kept unless asdd install --force).
//
// The kit's hooks for OpenCode (runtime-native-hooks REQ-004, OpenCode O-1/O-2), on the OpenCode 2 plugin API seen in
// a live capture (cli/test/fixtures/runtimes/opencode/):
//   - tool `shell`         → `asdd gate`      — a deny throws, which blocks the call and shows the agent the reason;
//   - tools `edit`/`write` → `asdd gate-edit` — the same mapping as DRIFT-01 (deny only in drift.edit_gate=enforce);
//   - session idle         → `asdd verify`    — a FAIL comes back as a synthetic message, so the session keeps working
//                                                (only the root session, with no background work; 3 blocks at most);
//   - session context      → `asdd boot`      — the boot summary joins the system prompt of every model call of a root
//                                                session (run once per session; subagent sessions get none).
// The commands get Claude Code-shaped payloads, each naming its owner (`--owner=opencode`). Subagent tool calls reach
// the same hook. No asdd: the gate refuses shell commands (as every runtime's gate does); edits and stops go through.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';

const INSTALL_HINT = 'asdd is not installed: npm i -D asdd-harness-kit (or npm i -g asdd-harness-kit)';
const WIN = process.platform === 'win32';

/** The project's asdd (node_modules/.bin), the kit repository's own cli/, else asdd on PATH. */
function resolveAsdd(dir) {
  const local = join(dir, 'node_modules', '.bin', WIN ? 'asdd.cmd' : 'asdd');
  if (existsSync(local)) return [local];
  const kit = join(dir, 'cli', 'bin', 'asdd.mjs');
  if (existsSync(kit) && existsSync(join(dir, 'cli', 'registry', 'contribution-points.json'))) return ['node', kit];
  return ['asdd'];
}

/** Runs `asdd <args>` with `payload` on stdin: { code, stdout, stderr, missing }. Never throws. */
function asdd(dir, args, payload, timeout = 30000) {
  const [cmd, ...pre] = resolveAsdd(dir);
  return new Promise((done) => {
    let stdout = '';
    let stderr = '';
    let child;
    try {
      child = spawn(cmd, [...pre, ...args], { cwd: dir, shell: WIN, timeout });
    } catch {
      done({ code: null, stdout, stderr, missing: true });
      return;
    }
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    child.on('error', (e) => done({ code: null, stdout, stderr, missing: e?.code === 'ENOENT' }));
    child.on('close', (code) => done({ code, stdout, stderr, missing: false }));
    child.stdin.on('error', () => {});
    child.stdin.end(JSON.stringify(payload));
  });
}

const parse = (text) => {
  try {
    return JSON.parse(String(text).trim().split('\n').pop());
  } catch {
    return null;
  }
};

/** The deny reason of a PreToolUse answer (JSON deny, or exit 2 with stderr), else null. */
function denyReason(result) {
  const out = parse(result.stdout);
  const hook = out?.hookSpecificOutput;
  if (hook?.permissionDecision === 'deny') return hook.permissionDecisionReason || 'Denied by the asdd gate.';
  if (result.code === 2) return result.stderr.trim() || 'Denied by the asdd gate.';
  return null;
}

async function setup(ctx) {
  const dir = ctx?.location?.directory || process.cwd();
  const registrations = [];
  if (typeof ctx?.tool?.hook === 'function') {
    registrations.push(
      await ctx.tool.hook('execute.before', async (event) => {
        const input = event?.input ?? {};
        if (event?.tool === 'shell' && typeof input.command === 'string') {
          const payload = { hook_event_name: 'PreToolUse', tool_name: 'Bash', session_id: event.sessionID, tool_input: { command: input.command } };
          const result = await asdd(dir, ['gate', '--owner=opencode'], payload);
          if (result.missing) throw new Error(INSTALL_HINT);
          const reason = denyReason(result);
          if (reason) throw new Error(reason);
        } else if ((event?.tool === 'edit' || event?.tool === 'write') && typeof input.path === 'string') {
          const file = isAbsolute(input.path) ? input.path : resolve(dir, input.path);
          const payload = { hook_event_name: 'PreToolUse', tool_name: 'Write', session_id: event.sessionID, tool_input: { file_path: file } };
          const reason = denyReason(await asdd(dir, ['gate-edit', '--owner=opencode'], payload, 10000));
          if (reason) throw new Error(reason);
        }
      }),
    );
  }
  if (typeof ctx?.session?.hook === 'function') {
    const boots = new Map(); // sessionID → the boot text ('' for none), so `asdd boot` runs once per session
    const isSubagent = async (sessionID) => {
      try {
        return Boolean((await ctx.session.get({ sessionID }))?.parentID);
      } catch {
        return false;
      }
    };
    registrations.push(
      await ctx.session.hook('context', async (event) => {
        if (!Array.isArray(event?.system)) return;
        let text = boots.get(event.sessionID);
        if (text === undefined) {
          text = '';
          if (!(await isSubagent(event.sessionID))) {
            const payload = { hook_event_name: 'SessionStart', session_id: event.sessionID, source: 'startup' };
            const result = await asdd(dir, ['boot', '--owner=opencode'], payload, 10000);
            if (result.code === 0) text = result.stdout.trim();
          }
          boots.set(event.sessionID, text);
        }
        if (text) event.system.push({ type: 'text', text });
      }),
    );
    registrations.push(
      await ctx.session.hook('experimental.idle', async (event) => {
        if (event?.background?.length) return; // woken again when that work finishes
        let session = null;
        try {
          session = await ctx.session.get({ sessionID: event.sessionID });
        } catch {
          session = null;
        }
        if (session?.parentID) return; // a subagent's session: its parent's idle runs the check
        const result = await asdd(dir, ['verify', '--owner=opencode'], { hook_event_name: 'Stop', session_id: event.sessionID }, 60000);
        const out = parse(result.stdout);
        if (out?.decision === 'block' && out.reason) await ctx.session.synthetic({ sessionID: event.sessionID, text: out.reason });
      }),
    );
  }
  return async () => {
    for (const r of registrations) await r?.dispose?.();
  };
}

export default { id: 'asdd', setup };
