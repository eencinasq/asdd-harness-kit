#!/usr/bin/env node
/**
 * Verify-on-Stop hook (dual protocol, auto-detected from the stdin payload).
 * Runs `asdd check --live` (check-invariants.mjs next to this file) and, on failure,
 * blocks the session end so the agent fixes the harness first — unless stop mode is
 * `advisory` (`stop.mode` in project.json or `HARNESS_STOP_MODE=advisory`).
 *
 * Cursor:       `.cursor/hooks.json` → stop hook. Output `{}` or `{ "followup_message": "..." }`.
 * Claude Code:  `.claude/settings.json` → Stop hook. Output `{}` or `{ "decision": "block", "reason": "..." }`
 *               (respects `stop_hook_active` to avoid infinite loops). A SubagentStop payload is usage-only: `{}`,
 *               no `check --live`, one `subagent-usage` span (context-pack-adoption ADR-001).
 *
 * `--live` also records each failing run as a learning signal (QG-LEARN-01);
 * HARNESS_RUNTIME tells check-invariants which runtime blocked.
 *
 * Every exit path goes through finish(): the payload is written first, then one `hook` span is appended through a
 * guarded import of telemetry-lib.mjs (ADR-001); a telemetry failure never changes stdout, stderr, or the exit code.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isAdvisoryStop } from './stop-mode.mjs';

/**
 * A hook: only `--owner=<runtime>` (validated by the dispatcher), and no import of the argument parser (it must answer
 * whatever else is broken).
 */
export async function run(argv = []) {
  const MAX_OUTPUT = 12000;
  const startedAt = Date.now();

  /** The hook runs at the project root; the invariants script ships next to this file (in the CLI). */
  const repoRoot = () => process.cwd();

  function readStdin() {
    let raw = '';
    try {
      raw = readFileSync(0, 'utf8');
    } catch {
      return {};
    }
    if (!raw.trim()) return {};
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  function emit(payload) {
    process.stdout.write(`${JSON.stringify(payload)}\n`);
  }

  /** Span runtime (design §4.3): claude for a Claude Stop or SubagentStop payload, cursor for a Cursor-shaped payload, else cli. */
  function hookRuntime(payload) {
    if (payload.hook_event_name === 'Stop' || payload.hook_event_name === 'SubagentStop') return 'claude';
    if (Object.hasOwn(payload, 'status') || payload.hook_event_name === 'stop') return 'cursor';
    return 'cli';
  }

  /** `check --live` attributes, only for a numeric exit status: exit_code, the count of `FAIL ` lines, and the failure signature. */
  function checkAttrs(result) {
    const lines = `${result.stdout || ''}\n${result.stderr || ''}`.split('\n');
    return {
      exit_code: result.status,
      violations_count: lines.filter((line) => /^FAIL\s/.test(line)).length,
      ...(result.status !== 0 ? { failure_signature: 'hook:verify-on-stop' } : {}),
    };
  }

  // Telemetry is best-effort and runs only after the payload is written (ADR-001): a missing or broken lib, a throw,
  // or emit() returning false is a no-op.
  async function emitHookSpan(outcome, attrs) {
    const tel = await import('./telemetry-lib.mjs').catch(() => null);
    try {
      if (!tel) return;
      const where = repoRoot();
      const transcriptText = readTranscriptText();
      const { slice_id, phase, attribution } = await attributeStop(where, transcriptText);
      const span = tel.buildSpan(tel.startTrace(), {
        kind: 'hook',
        process_name: 'verify-on-stop',
        runtime: callRuntime,
        slice_id,
        phase,
        start: startedAt,
        end: Date.now(),
        status: outcome === 'could-not-run' ? 'ERROR' : 'OK',
        attributes: { outcome, ...attrs, attribution },
      });
      await addUsage(span, tel, transcriptText);
      tel.emit(span, { root: where });
    } catch {
      // ignore
    }
  }

  /** Mirrors cost-lib MAX_TRANSCRIPT_BYTES and its guard (a .jsonl regular file not over the limit). */
  const MAX_TRANSCRIPT_BYTES = 64 * 1024 * 1024;

  /** context-pack-adoption REQ-005 (ADR-001): a SubagentStop reads the sub-agent's own transcript, a Stop the main one. */
  const isSubagentStop = () => input.hook_event_name === 'SubagentStop';
  const transcriptPath = () => (isSubagentStop() ? input.agent_transcript_path : input.transcript_path);

  /** The Claude Stop/SubagentStop transcript read once for usage and attribution; null when absent, guarded out, or unreadable. */
  function readTranscriptText() {
    const path = transcriptPath();
    if (hookRuntime(input) !== 'claude' || typeof path !== 'string' || !path.endsWith('.jsonl')) return null;
    try {
      const st = statSync(path);
      if (!st.isFile() || st.size > MAX_TRANSCRIPT_BYTES) return null;
      return readFileSync(path, 'utf8');
    } catch {
      return null;
    }
  }

  // context-pack-adoption REQ-005 (TEL-6): the Run's slice and phase from its own session appends. Claude passes the
  // text read once (or the path when the guard rejected it, so run-attribution names F1/F2); a host without a
  // transcript takes the F6 path. A load failure or throw gives null with F4. Only the outcome token reaches the span.
  async function attributeStop(where, transcriptText) {
    const failed = { slice_id: null, phase: null, attribution: 'F4' };
    try {
      const ra = await import('./run-attribution.mjs').catch(() => null);
      if (typeof ra?.attributeRun !== 'function') return failed;
      const source = hookRuntime(input) !== 'claude'
        ? { noTranscript: true }
        : typeof transcriptText === 'string' ? { transcriptText } : { transcriptPath: transcriptPath() };
      const { slice_id = null, phase = null, outcome } = ra.attributeRun({ root: where, ...source, env: process.env }) ?? {};
      return typeof outcome === 'string' ? { slice_id, phase, attribution: outcome } : failed;
    } catch {
      return failed;
    }
  }

  // cost-metrics: on a Claude Stop (or a SubagentStop, with its agent_id), the run's cumulative token usage per model
  // from the transcript the payload names (text read once by readTranscriptText). Guarded like telemetry-lib: a missing lib or a line over the limit drops only it.
  async function addUsage(span, tel, transcriptText) {
    if (hookRuntime(input) !== 'claude' || typeof transcriptText !== 'string') return;
    const cost = await import('./cost-lib.mjs').catch(() => null);
    try {
      const agentId = isSubagentStop() ? input.agent_id : undefined;
      const usage = cost?.usageAttribute(cost.transcriptUsage(transcriptText), input.session_id, agentId);
      if (!usage) return;
      span.attributes.usage = usage;
      if (Buffer.byteLength(`${JSON.stringify(span)}\n`) > (tel.MAX_LINE_BYTES ?? 4096)) delete span.attributes.usage;
    } catch {
      delete span.attributes?.usage;
    }
  }

  /** The single exit: write the payload exactly as before, emit one `hook` span, exit 0. */
  async function finish(outcome, payload, attrs = {}) {
    emit(payload);
    await emitHookSpan(outcome, attrs);
    process.exit(0);
  }

  const input = readStdin();
  // Owner rule (runtime-hooks REQ-002): another installed runtime's own verify hook runs `asdd check` for this stop;
  // this copy answers {} with no span. Missing or broken lib: run as before.
  const ownerLib = await import('./hook-owner.mjs').catch(() => null);
  let owner = null;
  let callRuntime = hookRuntime(input);
  try {
    owner = ownerLib?.ownerArg(argv) ?? null;
    callRuntime = ownerLib?.callRuntime?.(callRuntime, owner, input) ?? callRuntime;
    if (owner && ownerLib.defersToOwner({ root: repoRoot(), owner, detected: hookRuntime(input), hook: 'verify', input })) {
      emit({});
      process.exit(0);
    }
  } catch {
    // run the hook
  }
  if (input.status === 'aborted' || input.status === 'error') {
    await finish('guard-skip', {});
  }

  // context-pack-adoption REQ-005 (ADR-001): a SubagentStop is usage-only. Allow, never run `check --live` or block a
  // sub-agent; the span carries the sub-agent's usage (with agent_id) and its own attribution.
  if (isSubagentStop()) {
    await finish('subagent-usage', {});
  }

  const isClaude = input.hook_event_name === 'Stop';
  if (isClaude && input.stop_hook_active) {
    // Already blocked once — avoid an infinite stop-hook loop.
    await finish('guard-skip', {});
  }

  // runtime-native-hooks REQ-005: Kiro and the OpenCode plugin send a Claude-shaped Stop with no stop_hook_active, so
  // the loop limit lives here: after STOP_LIMIT blocks in one session the stop is let through (Cursor's loop_limit 3).
  const STOP_LIMIT = 3;
  const guardFile =
    ownerLib?.CLAUDE_SHAPED_OWNERS?.has(owner) && typeof input.session_id === 'string' && input.session_id
      ? join(tmpdir(), 'asdd-stop-guard', createHash('sha1').update(`${repoRoot()}\0${owner}\0${input.session_id}`).digest('hex'))
      : null;
  const guardCount = () => {
    try {
      return Number(readFileSync(guardFile, 'utf8')) || 0;
    } catch {
      return 0;
    }
  };
  const guardSet = (n) => {
    try {
      if (n <= 0) rmSync(guardFile, { force: true });
      else {
        mkdirSync(dirname(guardFile), { recursive: true });
        writeFileSync(guardFile, String(n));
      }
    } catch {
      // best-effort: without the file the hook still answers
    }
  };
  if (guardFile && guardCount() >= STOP_LIMIT) {
    guardSet(0);
    await finish('guard-skip', {});
  }

  function blockPayload(message) {
    return isClaude ? { decision: 'block', reason: message } : { followup_message: message };
  }

  const root = repoRoot();
  const script = join(dirname(fileURLToPath(import.meta.url)), 'check-invariants.mjs');
  if (!existsSync(script)) {
    await finish('could-not-run', blockPayload('Verify-on-Stop: the asdd CLI is incomplete (check-invariants.mjs is missing). Reinstall it: npx asdd-harness-kit install .'));
  }

  const result = spawnSync(process.execPath, [script, '--live'], {
    cwd: root,
    encoding: 'utf8',
    timeout: 30000,
    env: { ...process.env, HARNESS_RUNTIME: isClaude ? callRuntime : 'cursor' },
  });

  if (result.error || result.status === null) {
    const reason = result.error?.message || result.signal || 'no exit status';
    await finish('could-not-run', blockPayload(`Verify-on-Stop could not run \`asdd check\`: ${reason}. Fix the hook environment before marking the task complete.`));
  }

  if (result.status === 0) {
    if (guardFile) guardSet(0);
    await finish('pass', {}, checkAttrs(result));
  }

  const output = `${result.stdout || ''}${result.stderr || ''}`.trim();
  const clipped = output.length > MAX_OUTPUT ? `${output.slice(0, MAX_OUTPUT)}\n…(truncated)` : output;
  const detail = clipped || `check-invariants.mjs exited ${result.status} with no output.`;

  if (isAdvisoryStop(root)) {
    // Advisory: still ran --live (learning signals), but do not block the session.
    console.error(['Verify-on-Stop advisory: asdd check reported FAILs (session not blocked).', detail].join('\n'));
    await finish('advisory', {}, checkAttrs(result));
  }

  if (guardFile) guardSet(guardCount() + 1);
  await finish('block', blockPayload([
    'Verify-on-Stop failed. Do not mark the task passing and do not end the session.',
    'Fix every FAIL from `asdd check`. The stop hook runs that command again when you finish.',
    '',
    detail,
  ].join('\n')), checkAttrs(result));
}

const isEntry = () => {
  try {
    return Boolean(process.argv[1]) && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
  } catch {
    return false;
  }
};
if (isEntry()) process.exitCode = (await run()) ?? process.exitCode;
