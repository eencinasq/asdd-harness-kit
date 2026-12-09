// Runtime wiring: each IDE folder links to the shared .agents/ agents, skills, and MCP config.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, readlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { CliError } from '../paths.mjs';
import { c, log, warn } from '../ui.mjs';
import { RENDERERS, parseAgent, renderKiro } from './agent-frontmatter.mjs';
import { isSymlink } from './context.mjs';
import { list, RUNTIMES } from './options.mjs';
import { asddCommand, bootCommand, claudeHook, hookShellFor, KIT_BIN, LEGACY_PROJECT_BIN, observeCommand } from './phases.mjs';
import { CLAUDE_MD, isKitClaudeMd } from './claude-md.mjs';

/**
 * Hook commands for this install target: the asdd resolver in a project, cli/ in the kit repo. `shell` overrides the
 * OS shell family for runtimes that always run hooks in one shell (Claude Code: bash, Git Bash on Windows).
 */
const hookCmds = (ctx, shell, owner) => {
  // runtime-hooks REQ-001: every kit hook names its owner runtime (the owner rule in cli/src/harness/hook-owner.mjs).
  const verify = asddCommand(ctx, `verify --owner=${owner}`, shell);
  const gate = asddCommand(ctx, `gate --owner=${owner}`, shell);
  return {
    verify,
    gate,
    stop: { command: verify, timeout: 60, loop_limit: 3, failClosed: true },
    shell: { command: gate, timeout: 30, failClosed: true },
  };
};

/** True when a hook already runs `asdd <verb>` (the resolver, any asdd bin path) or the pre-CLI script. */
const runsAsdd = (cmd, verb) => new RegExp(`(asdd(\\.mjs)?|exec "\\$b"|"\\$b") ${verb}(?![\\w-])`).test(String(cmd ?? ''));
const isVerifyCmd = (cmd) => runsAsdd(cmd, 'verify') || /node \.harness\/scripts\/verify-on-stop\.mjs/.test(String(cmd ?? ''));
const isGateCmd = (cmd) => runsAsdd(cmd, 'gate') || /node \.harness\/scripts\/(jev-)?command-gate\.mjs/.test(String(cmd ?? ''));
/** The load hook (design §12.2): the project resolver ("$b") or the kit's cli/ running `observe`. */
const isEditGateCmd = (cmd) => runsAsdd(cmd, 'gate-edit');
const isBootCmd = (cmd) => runsAsdd(cmd, 'boot');
const isObserveCmd = (cmd) => /(asdd(\.mjs)?|"\$b") observe\b/.test(String(cmd ?? ''));

/**
 * The hook command an earlier kit wrote, before hooks named their owner: exactly `target` without ` --owner=<rt>`.
 * Only that exact text is upgraded; a project's own edit of the command is kept.
 */
const ownerless = (cmd, target) => typeof cmd === 'string' && !cmd.includes('--owner=') && cmd === target.replace(/ --owner=[a-z]+/, '');

/**
 * After `verify`/`gate`: not another verb (`gate-edit`), and any `--owner=` flags already there, which the
 * replacement brings back once (an earlier match kept them, so each re-install appended one more).
 */
const VERB_TAIL = '(?![\\w-])(?: --owner=[a-z]+)*';

/** Rewrite a pre-CLI kit command onto this target's asdd bin. */
export function upgradeHookCommand(command, verifyCmd, gateCmd) {
  if (typeof command !== 'string') return null;
  let next = command
    .replace(/node \.harness\/scripts\/verify-on-stop\.mjs/g, verifyCmd)
    .replace(/node \.harness\/scripts\/(jev-)?command-gate\.mjs/g, gateCmd)
    // The old project copy (.harness/cli) and the kit repo's cli/ follow this target's command.
    .replace(new RegExp(`node ${LEGACY_PROJECT_BIN.replace(/\./g, '\\.')} (verify|gate)${VERB_TAIL}`, 'g'), (_, verb) =>
      verb === 'verify' ? verifyCmd : gateCmd,
    )
    .replace(new RegExp(`node ${KIT_BIN.replace(/\./g, '\\.')} (verify|gate)${VERB_TAIL}`, 'g'), (_, verb) =>
      verb === 'verify' ? verifyCmd : gateCmd,
    )
    // An earlier form of the project resolver (b=node_modules/.bin/asdd; … exec "$b" <verb>) takes the current one.
    .replace(/^b=node_modules\/\.bin\/asdd;.*exec "\$b" (verify|gate)$/, (_, verb) => (verb === 'verify' ? verifyCmd : gateCmd));
  return next === command ? null : next;
}

const agentFiles = (ctx) => {
  const dir = join(ctx.target, '.agents/agents');
  return existsSync(dir) ? readdirSync(dir).filter((f) => /^asdd-.*\.md$/.test(f)).sort() : [];
};

/** A dir-level agents symlink (legacy installs) must become a real dir, or per-file links self-loop .agents/agents. */
function realAgentsDir(ctx, runtimeDir) {
  const dir = join(ctx.target, runtimeDir, 'agents');
  if (isSymlink(dir)) {
    unlinkSync(dir);
    log(`${c.yellow('FIX')}   ${dir} (dir symlink → real dir)`);
  }
  mkdirSync(dir, { recursive: true });
  return dir;
}

/**
 * One agent file as a link into a runtime dir. A real file already there is replaced only when the kit can prove it
 * wrote it (a recorded render/copy, or --force); a symlink is always safe to retarget — it holds no content.
 */
function linkAgentFile(ctx, source, path) {
  const rel = ctx.rel(path);
  if (existsSync(path) && !isSymlink(path) && ctx.kitHashes[rel] === undefined && !ctx.force) {
    ctx.stats.skipped += 1;
    ctx.skipped.push(rel);
    warn(`${rel} is not recorded as kit-installed — kept (--force replaces it with a link)`);
    return;
  }
  ctx.link(source, path);
  ctx.recordManaged(path);
  log(`${c.blue('LINK')}  ${path}`);
}

function linkAgentFiles(ctx, runtimeDir) {
  const dir = realAgentsDir(ctx, runtimeDir);
  for (const base of agentFiles(ctx)) {
    linkAgentFile(ctx, `../../.agents/agents/${base}`, join(dir, base));
  }
}

/**
 * Claude Code, Cursor, and OpenCode read per-agent tool fields: render each agent from its canonical capabilities
 * (agents-spec REQ-004) instead of linking it. Other runtimes keep the link (linkAgentFiles).
 */
function renderAgentFiles(ctx, runtimeDir, runtime) {
  const dir = realAgentsDir(ctx, runtimeDir);
  for (const base of agentFiles(ctx)) {
    const source = `.agents/agents/${base}`;
    const parsed = parseAgent(readFileSync(join(ctx.target, source), 'utf8'));
    if (!parsed) {
      linkAgentFile(ctx, `../../${source}`, join(dir, base));
      warn(`${source}: no frontmatter; linked instead of rendered`);
      continue;
    }
    ctx.writeGenerated(join(dir, base), RENDERERS[runtime](parsed, source));
  }
}

/**
 * The kit's hooks inside every rendered Kiro agent (runtime-native-hooks REQ-003, K-3), in the V3 shape a live
 * capture showed Kiro runs (cli/test/fixtures/runtimes/kiro/): Claude Code-shaped payloads and answers, so the same
 * commands serve, each naming its owner. Kiro runs no `.claude/settings.json` hook, so nothing is duplicated.
 */
function kiroHooks(ctx) {
  const shell = hookShellFor(ctx.targetOs ?? process.platform);
  const hook = (name, trigger, command, timeout, matcher) => ({ name, trigger, ...(matcher ? { matcher } : {}), action: { type: 'command', command }, timeout });
  return [
    hook('asdd-boot', 'agentSpawn', bootCommand(ctx, 'kiro', shell), 10),
    hook('asdd-gate', 'preToolUse', asddCommand(ctx, 'gate --owner=kiro', shell), 30, 'shell'),
    hook('asdd-gate-edit', 'preToolUse', asddCommand(ctx, 'gate-edit --owner=kiro', shell), 10, 'write'),
    hook('asdd-verify', 'stop', asddCommand(ctx, 'verify --owner=kiro', shell), 60),
  ];
}

/**
 * Kiro CLI loads JSON agents only (live capture: the linked `.md` agents were not listed): render each canonical agent
 * to `.kiro/agents/<name>.json` and take away the kit's earlier link to the `.md` (a project's own file stays).
 */
function renderKiroAgents(ctx) {
  const dir = realAgentsDir(ctx, '.kiro');
  const hooks = kiroHooks(ctx);
  for (const base of agentFiles(ctx)) {
    const source = `.agents/agents/${base}`;
    const linked = join(dir, base);
    if (isSymlink(linked) && readlinkSync(linked).endsWith(source)) ctx.remove(linked, 'Kiro reads the rendered JSON agent');
    const parsed = parseAgent(readFileSync(join(ctx.target, source), 'utf8'));
    if (!parsed) {
      warn(`${source}: no frontmatter; no Kiro agent rendered`);
      continue;
    }
    ctx.writeGenerated(join(dir, base.replace(/\.md$/, '.json')), renderKiro(parsed, source, { hooks }));
  }
}

/** Link `path` → `source` when it is missing or already a link; a real file or dir there is the project's. */
function linkUnlessOwned(ctx, path, source, label = path) {
  if (isSymlink(path) || !existsSync(path)) {
    ctx.link(source, path);
    ctx.recordManaged(path);
    log(`${c.blue('LINK')}  ${label}`);
  } else {
    log(`${c.dim('KEEP')}  ${path}`);
  }
}

/** The project's MCP servers, one file every runtime links to: it exists only when the project declares a server. */
export const PROJECT_MCP_FILE = '.agents/mcp/mcp.json';

/** True when .agents/mcp/mcp.json declares at least one server (an unreadable file counts: it is the project's to fix). */
export function hasProjectMcp(target) {
  const file = join(target, PROJECT_MCP_FILE);
  if (!existsSync(file)) return false;
  try {
    return Object.keys(JSON.parse(readFileSync(file, 'utf8')).mcpServers ?? {}).length > 0;
  } catch {
    return true;
  }
}

/**
 * A runtime's MCP link to .agents/mcp/mcp.json, made only when the project declares servers (client-ci-seeds REQ-004).
 * Without servers a link the kit made earlier (it still points at the canonical file) goes; anything else stays.
 */
function linkMcp(ctx, path, source, link = linkUnlessOwned) {
  if (hasProjectMcp(ctx.target)) {
    link(ctx, path, source);
    return;
  }
  if (isSymlink(path) && readlinkSync(path) === source) ctx.remove(path, 'the project declares no MCP servers');
}

const linkSkills = (ctx, runtimeDir) => linkUnlessOwned(ctx, join(ctx.target, runtimeDir, 'skills'), '../.agents/skills');

/** Link only when nothing is there (an existing file or link is kept). */
function linkIfMissing(ctx, path, source) {
  if (!existsSync(path)) {
    ctx.link(source, path);
    ctx.recordManaged(path);
    log(`${c.blue('LINK')}  ${path}`);
  } else {
    log(`${c.dim('KEEP')}  ${path}`);
  }
}

/** Agents declare `model: inherit`; a kit-installed per-runtime models.json (it carries "tier_models") goes. */
function removeRuntimeModels(ctx, runtimeDir) {
  const file = join(ctx.target, runtimeDir, 'models.json');
  if (!existsSync(file) || !readFileSync(file, 'utf8').includes('"tier_models"')) return;
  ctx.remove(file, 'agents inherit the runtime model');
}

/**
 * Cursor's edit gate and session boot (runtime-cursor-hooks REQ-004, C-4/C-3), shaped on a live capture
 * (cli/test/fixtures/runtimes/cursor/): preToolUse with matcher `Write` → gate-edit, sessionStart → boot. Neither is
 * failClosed: an internal error or a missing asdd lets the edit through and the session start (Stop stays the check).
 */
const cursorExtraHooks = (ctx) => ({
  editGate: { command: asddCommand(ctx, 'gate-edit --owner=cursor'), matcher: 'Write', timeout: 10 },
  boot: { command: bootCommand(ctx, 'cursor', hookShellFor(ctx.targetOs ?? process.platform)), timeout: 10 },
});

function installCursorVerifyHook(ctx) {
  const { verify, gate, stop, shell } = hookCmds(ctx, undefined, 'cursor');
  const { editGate, boot } = cursorExtraHooks(ctx);
  const dest = join(ctx.target, '.cursor/hooks.json');
  if (ctx.dryRun) {
    log(`${c.dim('HOOK')}  ${dest} stop → ${verify}, beforeShellExecution → ${gate}, preToolUse(Write) → gate-edit, sessionStart → boot`);
    return;
  }
  mkdirSync(join(ctx.target, '.cursor'), { recursive: true });
  ctx.recordManaged(dest);
  if (!existsSync(dest)) {
    // The template ships the project resolver; the kit repo gets its cli/ commands.
    if (ctx.self) {
      const hooks = { beforeShellExecution: [shell], stop: [stop], preToolUse: [editGate], sessionStart: [boot] };
      writeFileSync(dest, `${JSON.stringify({ version: 1, hooks }, null, 2)}\n`);
    } else copyFileSync(join(ctx.kit, 'cli/runtimes/cursor/hooks.json'), dest);
    log(`${c.blue('COPY')}  ${dest}`);
    return;
  }
  ctx.patchJson(dest, (data) => {
    data.version ??= 1;
    data.hooks ??= {};
    const stopList = Array.isArray(data.hooks.stop) ? data.hooks.stop : [];
    const gateList = Array.isArray(data.hooks.beforeShellExecution) ? data.hooks.beforeShellExecution : [];
    for (const entry of [...stopList, ...gateList]) {
      const next = upgradeHookCommand(entry?.command, verify, gate);
      if (next) {
        entry.command = next;
        log(`MERGE ${dest} (${next})`);
      }
      const owned = ownerless(entry?.command, gate) ? gate : ownerless(entry?.command, verify) ? verify : null;
      if (owned) {
        entry.command = owned;
        log(`MERGE ${dest} (${owned})`);
      }
    }
    if (!stopList.some((e) => isVerifyCmd(e?.command))) {
      stopList.push(stop);
      data.hooks.stop = stopList;
      log(`MERGE ${dest} (stop → verify-on-stop)`);
    }
    if (!gateList.some((e) => isGateCmd(e?.command))) {
      gateList.push(shell);
      data.hooks.beforeShellExecution = gateList;
      log(`MERGE ${dest} (beforeShellExecution → command-gate)`);
    }
    const preList = Array.isArray(data.hooks.preToolUse) ? data.hooks.preToolUse : [];
    if (!preList.some((e) => isEditGateCmd(e?.command))) {
      preList.push(editGate);
      data.hooks.preToolUse = preList;
      log(`MERGE ${dest} (preToolUse/Write → edit-gate)`);
    }
    const startList = Array.isArray(data.hooks.sessionStart) ? data.hooks.sessionStart : [];
    if (!startList.some((e) => isBootCmd(e?.command))) {
      startList.push(boot);
      data.hooks.sessionStart = startList;
      log(`MERGE ${dest} (sessionStart → boot)`);
    }
  });
}

function installClaudeHooks(ctx) {
  // Claude Code hooks start at the project root (claude-hook-cwd): blocking hooks exit 2 when that fails, observe 0.
  // claudeHook prepends a POSIX cd, so the resolver must be POSIX too on every OS (never mixed with cmd syntax).
  const verify = claudeHook(hookCmds(ctx, 'posix', 'claude').verify);
  const gate = claudeHook(hookCmds(ctx, 'posix', 'claude').gate);
  const editGate = claudeHook(asddCommand(ctx, 'gate-edit --owner=claude', 'posix'));
  const boot = claudeHook(bootCommand(ctx, 'claude'), 0);
  const observe = claudeHook(observeCommand(ctx, 'claude'), 0);
  const dest = join(ctx.target, '.claude/settings.json');
  if (ctx.dryRun) {
    log(`${c.dim('HOOK')}  ${dest} PreToolUse(Bash) → command-gate, PreToolUse(Write|Edit|NotebookEdit) → edit-gate, Stop → verify-on-stop, SubagentStop → verify (usage), PostToolUse(Read|Skill) → observe, SessionStart → boot`);
    return;
  }
  mkdirSync(join(ctx.target, '.claude'), { recursive: true });
  ctx.recordManaged(dest);
  if (!existsSync(dest)) writeFileSync(dest, '{}\n');
  ctx.patchJson(dest, (data) => {
    data.hooks ??= {};
    const preList = Array.isArray(data.hooks.PreToolUse) ? data.hooks.PreToolUse : [];
    const stopList = Array.isArray(data.hooks.Stop) ? data.hooks.Stop : [];
    const subagentList = Array.isArray(data.hooks.SubagentStop) ? data.hooks.SubagentStop : [];
    // An earlier kit's exact hook (no owner) takes the owner, once (runtime-hooks REQ-001).
    for (const h of [...preList, ...stopList, ...subagentList].flatMap((e) => e?.hooks ?? [])) {
      const owned = ownerless(h?.command, gate) ? gate : ownerless(h?.command, verify) ? verify : null;
      if (owned) {
        h.command = owned;
        log(`MERGE ${dest} (${owned})`);
      }
    }
    for (const h of [...preList, ...stopList].flatMap((e) => e?.hooks ?? [])) {
      // Already root-anchored: leave it (the upgrade regexes would match the asdd call inside and wrap it twice).
      if (String(h?.command ?? '').startsWith('cd "${CLAUDE_PROJECT_DIR')) continue;
      const next = upgradeHookCommand(h?.command, verify, gate);
      if (next) {
        h.command = next;
        log(`MERGE ${dest} (${next})`);
      }
      // An unwrapped asdd gate/verify hook (earlier installs) takes the root-anchored command, once.
      const target = isGateCmd(h?.command) ? gate : isVerifyCmd(h?.command) ? verify : null;
      if (target && h.command !== target && !String(h.command).startsWith('cd "${CLAUDE_PROJECT_DIR')) {
        h.command = target;
        log(`MERGE ${dest} (${target})`);
      }
    }
    if (!preList.some((e) => (e?.hooks ?? []).some((h) => isGateCmd(h?.command)))) {
      preList.push({ matcher: 'Bash', hooks: [{ type: 'command', command: gate }] });
      data.hooks.PreToolUse = preList;
      log(`MERGE ${dest} (PreToolUse/Bash → command-gate)`);
    }
    // runtime-hooks REQ-006: the edit gate (warn by default, drift.edit_gate), fail-closed like the command gate.
    if (!preList.some((e) => (e?.hooks ?? []).some((h) => isEditGateCmd(h?.command)))) {
      preList.push({ matcher: 'Write|Edit|NotebookEdit', hooks: [{ type: 'command', command: editGate }] });
      data.hooks.PreToolUse = preList;
      log(`MERGE ${dest} (PreToolUse/Write|Edit|NotebookEdit → edit-gate)`);
    }
    if (!stopList.some((e) => (e?.hooks ?? []).some((h) => isVerifyCmd(h?.command)))) {
      stopList.push({ hooks: [{ type: 'command', command: verify }] });
      data.hooks.Stop = stopList;
      log(`MERGE ${dest} (Stop → verify-on-stop)`);
    }
    // Sub-agent usage (context-pack-adoption ADR-001): the same verify command records a usage-only span on SubagentStop.
    const subList = Array.isArray(data.hooks.SubagentStop) ? data.hooks.SubagentStop : [];
    if (!subList.some((e) => (e?.hooks ?? []).some((h) => isVerifyCmd(h?.command)))) {
      subList.push({ hooks: [{ type: 'command', command: verify }] });
      data.hooks.SubagentStop = subList;
      log(`MERGE ${dest} (SubagentStop → verify-on-stop, usage only)`);
    }
    // runtime-hooks REQ-008: the boot summary at session start, fail-open (exit 0, no output when asdd is missing).
    const startList = Array.isArray(data.hooks.SessionStart) ? data.hooks.SessionStart : [];
    if (!startList.some((e) => (e?.hooks ?? []).some((h) => isBootCmd(h?.command)))) {
      startList.push({ hooks: [{ type: 'command', command: boot, timeout: 10 }] });
      data.hooks.SessionStart = startList;
      log(`MERGE ${dest} (SessionStart → boot)`);
    }
    // The guidance load hook (telemetry): fail-open, no failClosed (REQ-018). Cursor gets none (D-3, hookless).
    const postList = Array.isArray(data.hooks.PostToolUse) ? data.hooks.PostToolUse : [];
    for (const h of postList.flatMap((e) => e?.hooks ?? [])) {
      if (isObserveCmd(h?.command) && h.command !== observe && !String(h.command).startsWith('cd "${CLAUDE_PROJECT_DIR')) {
        h.command = observe;
        log(`MERGE ${dest} (${observe})`);
      }
    }
    if (!postList.some((e) => (e?.hooks ?? []).some((h) => isObserveCmd(h?.command)))) {
      postList.push({ matcher: 'Read|Skill', hooks: [{ type: 'command', command: observe, timeout: 10 }] });
      data.hooks.PostToolUse = postList;
      log(`MERGE ${dest} (PostToolUse/Read|Skill → observe)`);
    }
  });
}

/**
 * Devin's own hooks (runtime-native-hooks REQ-005, D-1), on a live capture (cli/test/fixtures/runtimes/devin/):
 * `.devin/hooks.v1.json` is the event map itself (no "hooks" wrapper), its matchers take Devin's tool names (`exec`,
 * `edit`, `write`; Claude Code's `Bash`/`Write` never match), and payloads and answers are Claude Code's. Devin also runs
 * .claude/settings.json: its Stop and SessionStart copies step aside for a Devin call (hook-owner.mjs).
 */
function installDevinHooks(ctx) {
  const shell = hookShellFor(ctx.targetOs ?? process.platform);
  const entry = (command, timeout, matcher) => ({ ...(matcher ? { matcher } : {}), hooks: [{ type: 'command', command, timeout }] });
  const wanted = [
    ['SessionStart', isBootCmd, entry(bootCommand(ctx, 'devin', shell), 10)],
    ['PreToolUse', isGateCmd, entry(asddCommand(ctx, 'gate --owner=devin', shell), 30, 'exec')],
    ['PreToolUse', isEditGateCmd, entry(asddCommand(ctx, 'gate-edit --owner=devin', shell), 10, 'edit|write')],
    // Devin waits 45 s at most for a hook command, and runs a stop hook once per turn (its own loop limit).
    ['Stop', isVerifyCmd, entry(asddCommand(ctx, 'verify --owner=devin', shell), 45)],
  ];
  const dest = join(ctx.target, '.devin/hooks.v1.json');
  if (ctx.dryRun) {
    log(`${c.dim('HOOK')}  ${dest} SessionStart → boot, PreToolUse(exec) → command-gate, PreToolUse(edit|write) → edit-gate, Stop → verify-on-stop`);
    return;
  }
  mkdirSync(join(ctx.target, '.devin'), { recursive: true });
  ctx.recordManaged(dest);
  if (!existsSync(dest)) writeFileSync(dest, '{}\n');
  ctx.patchJson(dest, (data) => {
    for (const [event, isKit, hook] of wanted) {
      const list = Array.isArray(data[event]) ? data[event] : [];
      if (list.some((e) => (e?.hooks ?? []).some((h) => isKit(h?.command)))) continue;
      list.push(hook);
      data[event] = list;
      log(`MERGE ${dest} (${event}${hook.matcher ? `/${hook.matcher}` : ''} → ${hook.hooks[0].command.match(/(boot|gate-edit|gate|verify) --owner/)?.[1] ?? 'asdd'})`);
    }
  });
}

const MCP_PROJECTIONS = ['.agents/mcp/mcp.opencode.json', '.agents/mcp/mcp.codex.toml'];
const CODEX_MCP_BLOCK = /\n*# --- MCP \(projected from \.agents\/mcp\/mcp\.json[\s\S]*?# --- end MCP ---\n?/;

/**
 * OpenCode's and Codex's MCP projection: opencode.json, mcp.codex.toml, and the marked MCP block of `.codex/config.toml`
 * when that file exists. The script runs from the kit (projects get no copy). Without project servers nothing is
 * projected, and what an older install projected from the empty seed goes. Idempotent, so both runtimes may run it.
 */
function syncRuntimeMcp(ctx) {
  const t = ctx.target;
  const opencode = join(t, 'opencode.json');
  if (hasProjectMcp(t)) {
    ctx.run(process.execPath, [join(ctx.kit, 'cli/mcp/sync-runtime-mcp.cjs'), t]);
    for (const f of MCP_PROJECTIONS) ctx.recordManaged(join(t, f));
  } else {
    for (const f of MCP_PROJECTIONS) if (existsSync(join(t, f))) ctx.remove(join(t, f), 'the project declares no MCP servers');
    if (existsSync(opencode)) {
      ctx.patchJson(opencode, (oc) => {
        if (!oc.mcp || Object.keys(oc.mcp.servers ?? {}).length) return false;
        delete oc.mcp;
        return true;
      });
    }
    const codex = join(t, '.codex/config.toml');
    if (existsSync(codex)) {
      const text = readFileSync(codex, 'utf8');
      if (CODEX_MCP_BLOCK.test(text)) writeFileSync(codex, text.replace(CODEX_MCP_BLOCK, '\n').replace(/^\n+/, ''));
    }
  }
  if (existsSync(opencode)) ctx.recordManaged(opencode);
}

/**
 * Codex's hooks (runtime-codex, CX-2/CX-4/CX-7), on a live capture (cli/test/fixtures/runtimes/codex/):
 * `.codex/hooks.json` in Claude Code's shape, Claude Code's payloads and answers, shell as `Bash`, edits as
 * `apply_patch` (gate-edit reads every patched path), and plain SessionStart stdout as context. Codex never runs
 * .claude/settings.json, so nothing is duplicated. A project that declares `[hooks]` in .codex/config.toml gets no
 * hooks.json (Codex warns about both in one layer); `asdd doctor` reports the hooks it misses.
 */
function installCodexHooks(ctx) {
  const t = ctx.target;
  const config = join(t, '.codex/config.toml');
  if (existsSync(config) && /^\s*\[\[?hooks[.\]]/m.test(readFileSync(config, 'utf8'))) {
    warn(`${config} declares [hooks]: no .codex/hooks.json written (add the kit hooks there; asdd doctor lists them)`);
    return;
  }
  const shell = hookShellFor(ctx.targetOs ?? process.platform);
  const entry = (command, timeout, matcher) => ({ ...(matcher ? { matcher } : {}), hooks: [{ type: 'command', command, timeout }] });
  const wanted = [
    ['SessionStart', isBootCmd, entry(bootCommand(ctx, 'codex', shell), 10)],
    ['PreToolUse', isGateCmd, entry(asddCommand(ctx, 'gate --owner=codex', shell), 30, 'Bash')],
    ['PreToolUse', isEditGateCmd, entry(asddCommand(ctx, 'gate-edit --owner=codex', shell), 10, 'apply_patch|Edit|Write')],
    // A Stop block continues the turn; the next Stop carries stop_hook_active, which verify lets through.
    ['Stop', isVerifyCmd, entry(asddCommand(ctx, 'verify --owner=codex', shell), 60)],
  ];
  const dest = join(t, '.codex/hooks.json');
  if (ctx.dryRun) {
    log(`${c.dim('HOOK')}  ${dest} SessionStart → boot, PreToolUse(Bash) → command-gate, PreToolUse(apply_patch) → edit-gate, Stop → verify-on-stop`);
    return;
  }
  mkdirSync(join(t, '.codex'), { recursive: true });
  ctx.recordManaged(dest);
  if (!existsSync(dest)) writeFileSync(dest, '{}\n');
  ctx.patchJson(dest, (data) => {
    data.hooks = data.hooks && typeof data.hooks === 'object' ? data.hooks : {};
    for (const [event, isKit, hook] of wanted) {
      const list = Array.isArray(data.hooks[event]) ? data.hooks[event] : [];
      if (list.some((e) => (e?.hooks ?? []).some((h) => isKit(h?.command)))) continue;
      list.push(hook);
      data.hooks[event] = list;
      log(`MERGE ${dest} (${event}${hook.matcher ? `/${hook.matcher}` : ''} → ${hook.hooks[0].command.match(/(boot|gate-edit|gate|verify) --owner/)?.[1] ?? 'asdd'})`);
    }
  });
}

/** Codex agents are TOML (`.codex/agents/<name>.toml`), rendered from the canonical `.md` (CX-3). */
function renderCodexAgents(ctx) {
  const dir = join(ctx.target, '.codex/agents');
  if (!ctx.dryRun) mkdirSync(dir, { recursive: true });
  for (const base of agentFiles(ctx)) {
    const source = `.agents/agents/${base}`;
    const parsed = parseAgent(readFileSync(join(ctx.target, source), 'utf8'));
    if (!parsed) {
      warn(`${source}: no frontmatter; no Codex agent rendered`);
      continue;
    }
    ctx.writeGenerated(join(dir, base.replace(/\.md$/, '.toml')), RENDERERS.codex(parsed, source));
  }
}

const WIRE = {
  cursor(ctx) {
    const t = ctx.target;
    mkdirSync(join(t, '.cursor/rules'), { recursive: true });
    realAgentsDir(ctx, '.cursor');
    linkUnlessOwned(ctx, join(t, '.cursor/skills'), '../.agents/skills', `${join(t, '.cursor/skills')} → ../.agents/skills`);
    renderAgentFiles(ctx, '.cursor', 'cursor');
    linkMcp(ctx, join(t, '.cursor/mcp.json'), '../.agents/mcp/mcp.json', linkIfMissing);
    ctx.copyFile(join(ctx.kit, 'cli/runtimes/cursor/asdd-steering.mdc'), join(t, '.cursor/rules/asdd-steering.mdc'), 'refresh');
    removeRuntimeModels(ctx, '.cursor');
    installCursorVerifyHook(ctx);
  },
  claude(ctx) {
    const t = ctx.target;
    realAgentsDir(ctx, '.claude');
    linkSkills(ctx, '.claude');
    renderAgentFiles(ctx, '.claude', 'claude');
    linkMcp(ctx, join(t, '.mcp.json'), '.agents/mcp/mcp.json', linkIfMissing);
    const claudeMd = join(t, 'CLAUDE.md');
    if (!existsSync(claudeMd)) {
      writeFileSync(claudeMd, `${CLAUDE_MD}\n`);
      ctx.recordManaged(claudeMd);
      log(`${c.blue('COPY')}  ${claudeMd}`);
    } else {
      // A kit CLAUDE.md (either version) is kit-owned and refreshed; anything else is the project's own.
      const current = readFileSync(claudeMd, 'utf8');
      if (isKitClaudeMd(current)) {
        ctx.recordManaged(claudeMd);
        if (current.replace(/\n+$/, '') !== CLAUDE_MD) {
          if (!ctx.dryRun) writeFileSync(claudeMd, `${CLAUDE_MD}\n`);
          log(`${c.yellow('UPDATE')} ${claudeMd} (imports AGENTS.md)`);
        } else {
          log(`${c.dim('KEEP')}  ${claudeMd}`);
        }
      } else {
        log(`${c.dim('KEEP')}  ${claudeMd}`);
      }
    }
    removeRuntimeModels(ctx, '.claude');
    installClaudeHooks(ctx);
  },
  opencode(ctx) {
    const t = ctx.target;
    renderAgentFiles(ctx, '.opencode', 'opencode');
    // runtime-native-hooks REQ-004 (O-1/O-2): gate, edit gate, and verify as an OpenCode 2 plugin, auto-loaded from
    // .opencode/plugins/. A copy the project changed is kept (writeGenerated), like the rendered agents.
    ctx.writeGenerated(join(t, '.opencode/plugins/asdd.js'), readFileSync(join(ctx.kit, 'cli/runtimes/opencode/asdd-plugin.js'), 'utf8'));
    linkSkills(ctx, '.opencode');
    const config = join(t, 'opencode.json');
    if (!existsSync(config)) {
      writeFileSync(config, `${JSON.stringify({ $schema: 'https://opencode.ai/config.json', instructions: ['AGENTS.md'] }, null, 2)}\n`);
      log(`${c.blue('COPY')}  ${config}`);
    } else {
      log(`${c.dim('KEEP')}  ${config}`);
    }
    syncRuntimeMcp(ctx);
    removeRuntimeModels(ctx, '.opencode');
  },
  kimi(ctx) {
    const t = ctx.target;
    mkdirSync(join(t, '.kimi-code'), { recursive: true });
    linkUnlessOwned(ctx, join(t, '.kimi-code/agents'), '../.agents/agents');
    linkSkills(ctx, '.kimi-code');
    linkMcp(ctx, join(t, '.kimi-code/mcp.json'), '../.agents/mcp/mcp.json');
    removeRuntimeModels(ctx, '.kimi-code');
  },
  junie(ctx) {
    linkAgentFiles(ctx, '.junie');
    linkSkills(ctx, '.junie');
    linkMcp(ctx, join(ctx.target, '.junie/mcp/mcp.json'), '../../.agents/mcp/mcp.json');
    removeRuntimeModels(ctx, '.junie');
  },
  devin(ctx) {
    // Devin ignores `capabilities` (live capture): render an allowlist per agent; .devin/agents wins over .agents/agents.
    renderAgentFiles(ctx, '.devin', 'devin');
    linkSkills(ctx, '.devin');
    linkMcp(ctx, join(ctx.target, '.devin/mcp_config.json'), '../.agents/mcp/mcp.json');
    removeRuntimeModels(ctx, '.devin');
    installDevinHooks(ctx);
  },
  codex(ctx) {
    // Codex reads AGENTS.md and .agents/skills itself: no rules file, no skills link (CX-1).
    const config = join(ctx.target, '.codex/config.toml');
    if (!existsSync(config) && hasProjectMcp(ctx.target)) {
      mkdirSync(join(ctx.target, '.codex'), { recursive: true });
      // Only the marked MCP block, which the projection fills; sandbox, approvals and model stay the project's.
      writeFileSync(config, '');
      ctx.recordManaged(config);
      log(`${c.blue('COPY')}  ${config} (MCP block only)`);
    }
    syncRuntimeMcp(ctx);
    renderCodexAgents(ctx);
    installCodexHooks(ctx);
  },
  kiro(ctx) {
    renderKiroAgents(ctx);
    linkSkills(ctx, '.kiro');
    linkMcp(ctx, join(ctx.target, '.kiro/settings/mcp.json'), '../../.agents/mcp/mcp.json');
    removeRuntimeModels(ctx, '.kiro');
  },
};

const ALIASES = { 'claude-code': 'claude', 'open-code': 'opencode', 'kimi-code': 'kimi', juni: 'junie', 'codex-cli': 'codex' };

/** Normalized runtime names; throws on an unknown one. */
export function runtimeNames(value) {
  return list(value)
    .map((r) => r.toLowerCase())
    .map((r) => ALIASES[r] ?? r)
    .filter((r) => r !== 'none')
    .map((r) => {
      if (!RUNTIMES.includes(r)) throw new CliError(`unknown runtime: ${r} (use ${RUNTIMES.join('|')})`);
      return r;
    });
}

export function wireRuntimes(ctx) {
  const names = runtimeNames(ctx.runtimes);
  for (const r of names) {
    log(`${c.bold('RUNTIME')} ${r}`);
    if (!ctx.dryRun) WIRE[r](ctx);
  }
  // Record which runtimes this install wired (union with any the project already had).
  const config = join(ctx.target, '.harness/config/project.json');
  if (!ctx.dryRun && names.length && existsSync(config)) {
    ctx.patchJson(config, (data) => {
      const prev = Array.isArray(data.runtimes) ? data.runtimes : [];
      data.runtimes = [...new Set([...prev, ...names])];
    });
  }
}
