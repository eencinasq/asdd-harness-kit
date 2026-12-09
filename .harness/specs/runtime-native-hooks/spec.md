# runtime-native-hooks — Spec (lite)

## Intent

The Kiro (K-1…K-3), OpenCode (O-1, O-2) and Devin (D-1) proposals waited for a live payload. Three captures now show
what each runtime sends and obeys (`cli/test/fixtures/runtimes/kiro/`, `…/opencode/`, `…/devin/`):

- **Kiro CLI 3.9.0:**
  - It reads only JSON agents (native V3), so the `.md` links the kit made were ignored.
  - Its hook payloads are Claude-shaped (`PreToolUse` with `execute_bash` / `fs_write` / `read_file`, `Stop`, and
    `SessionStart` from `agentSpawn`).
  - It obeys Claude's deny, exit 2, and `decision: block`, and it injects `agentSpawn` stdout as context.
- **OpenCode 2.4.6:**
  - Hooks are a plugin, `export default { id, setup }`.
  - `tool.hook('execute.before')` sees every tool call, subagents' included, and a throw blocks it.
  - `session.hook('experimental.idle')` fires when a session stops.
  - `session.synthetic` makes the session continue.
- **Devin 3000.16.16:**
  - Its hooks file is `.devin/hooks.v1.json`, a flat event map, and its matchers use Devin's tool names (`exec`,
    `edit`, `write`).
  - It also runs `.claude/settings.json`, where Claude Code's matchers never match those names.
  - Payloads are Claude-shaped without `transcript_path` or `cwd`.
  - It obeys Claude's deny and `decision: block`, reads SessionStart context only from JSON `additionalContext`, and
    runs a stop hook once per turn.

So all three runtimes get the gate, the edit gate and Verify-on-Stop, and Kiro and Devin also get boot.

Each call names its owner (`--owner=kiro|opencode`). These payloads look like Claude Code's, so the owner flag, not
the payload, decides which runtime gets the label: Kiro and OpenCode never step aside for Claude Code's copy of a hook,
and their spans carry their own runtime.

Devin is told apart by its payload instead (REQ-005), because Claude Code's copies in `.claude/settings.json` also
receive its Stop and SessionStart.

Cursor gives a stop a loop limit of 3. Kiro and OpenCode have none, so Verify-on-Stop counts the blocks itself: after 3
in one session it lets the stop through.

Not in this slice:
- **Junie J-2:** needs a token.
- **Kimi K2-1:** already verified; no change needed.

Two more captures added REQ-006 and REQ-007:
- **Devin agents (D-2, D-4):** Devin reads `.devin/agents/` before `.agents/agents/` and enforces a `tools:` allowlist
  (Claude Code names, plus native ones such as `exec`). It has no `--agent` flag and gives subagents no
  `run_subagent`, so the orchestrator runs in the main thread. D-3 needs no change.
- **OpenCode orchestrator (O-3, O-4):** OpenCode stops at subagent depth 1. `opencode run --agent X` works only when the
  agent's `mode` is `all`, so the orchestrator runs in the main thread. O-4 is moot.
- **Instruction shadows (Junie J-1, Kimi K2-2, Codex CX-6):** `.junie/AGENTS.md`, `.kimi-code/AGENTS.md` and
  `AGENTS.override.md` are read instead of the root `AGENTS.md`, so the kit INIT never loads.

Mapped:
- New:
  - `cli/test/fixtures/runtimes/kiro/`
  - `cli/test/fixtures/runtimes/opencode/`
  - `cli/test/fixtures/runtimes/devin/`
  - `cli/runtimes/opencode/asdd-plugin.js`
  - `cli/test/runtime-native-hooks.test.mjs`
  - `cli/test/install.sh` (Kiro JSON agents and OpenCode plugin assertions)
- Install and versions:
  - `cli/src/install/runtimes.mjs`
  - `cli/src/install/agent-frontmatter.mjs`
  - `cli/src/kit/versions.mjs` (records the plugin template)
  - `cli/src/uninstall.mjs` (Devin's flat hooks file)
  - `cli/agents/_runtime-template.md` and its copy `.agents/agents/_runtime-template.md` (Kiro and Devin rows,
    main-thread examples)
  - `cli/agents/asdd-implementation-agent.md` and its copy `.agents/agents/asdd-implementation-agent.md` (`dispatch`)
  - `cli/agents/README.md` (Devin and Kiro rows)
  - `cli/test/install-lifecycle.test.mjs` (the link test moves from Devin to Junie)
- Doctor:
  - `cli/src/doctor.mjs` (instruction shadows; Kiro, OpenCode and Devin have a verify hook)
  - `cli/test/runtime-boot-dispatch.test.mjs` (its no-verify-hook runtime is now Junie)
- Harness:
  - `cli/src/harness/hook-owner.mjs`
  - `cli/src/harness/command-gate.mjs`
  - `cli/src/harness/edit-gate.mjs`
  - `cli/src/harness/verify-on-stop.mjs`
  - `cli/src/harness/boot.mjs` (Devin's answer shape)
  - the vendored copies `tools/jev-gate/src/harness/hook-owner.mjs` and `tools/jev-gate/src/harness/command-gate.mjs`
- This repo's own files, rendered by the installer:
  - `.kiro/agents/`
  - `.opencode/plugins/asdd.js`
  - `.devin/hooks.v1.json`
  - `.devin/agents/`
  - `.opencode/agents/`
- Docs and package:
  - `README.md` (runtime hooks prose)
  - `package.json` (test list)

## Requirements

- **REQ-001.** The kit shall keep the live-captured Kiro payloads and OpenCode plugin events as sanitized fixtures,
  marked `method: live-capture` with the runtime version.
- **REQ-002.** The installer shall render each kit agent for Kiro as a native V3 JSON agent in `.kiro/agents/`, with no
  `allowedTools` key. Each agent shall carry:
  - its prompt by `file://` reference;
  - the envelope's tools mapped to Kiro's tool names;
  - `permissions.rules`;
  - its skills as `skill://` resources;
  - the kit hooks: `agentSpawn` → boot, `preToolUse` `shell` → gate, `preToolUse` `write` → gate-edit, `stop` → verify,
    each with `--owner=kiro`.

  The installer shall remove the kit's `.md` links there. A rendered agent the project changed shall be kept unless
  `--force`, and uninstall shall remove the rendered agents.
- **REQ-003.** When `asdd gate`, `gate-edit`, `verify` or `boot` run with `--owner=kiro` or `--owner=opencode` on a
  Claude-shaped payload:
  - they shall decide as for Claude Code;
  - they shall label the span with the owner;
  - they shall not step aside for Claude Code's copy of the hook.

  After 3 consecutive blocks in one session, Verify-on-Stop shall let the next stop through. A pass shall reset the
  count.
- **REQ-004.** The installer shall write the OpenCode plugin to `.opencode/plugins/asdd.js`. The plugin shall:
  - send a `shell` call to `asdd gate` and an `edit`/`write` call to `asdd gate-edit` (absolute path), each with
    `--owner=opencode`, and throw the deny reason to block the call;
  - throw an install hint for a shell call when `asdd` is missing;
  - on `experimental.idle` of a root session with no background work, run `asdd verify --owner=opencode` and send a
    block's reason back as a synthetic message;
  - skip subagent sessions.

  A plugin the project changed shall be kept unless `--force`, and uninstall shall remove it.
- **REQ-005.** The kit shall keep the live-captured Devin payloads as sanitized fixtures (`method: live-capture`). The
  installer shall write `.devin/hooks.v1.json` as Devin's flat event map, without a `hooks` wrapper. It shall contain
  `SessionStart` → boot, `PreToolUse` `exec` → gate, `PreToolUse` `edit|write` → gate-edit, and `Stop` → verify, each with
  `--owner=devin` and a timeout of at most 45 s. A re-install shall merge without duplicates, keep the project's own
  entries, and uninstall shall remove only the kit's.

  A payload with Claude Code's shape but no `transcript_path` or `cwd` shall be Devin's: a tool event with
  `prompt_id`, or a SessionStart with `source`. When such a payload reaches a kit command:
  - it shall be labeled `devin`;
  - Claude Code's copy shall step aside when Devin's own hook is installed;
  - boot shall answer Devin with Claude Code's JSON `additionalContext`, because Devin drops plain stdout.
- **REQ-006.** The installer shall render each kit agent for Devin as a file in `.devin/agents/` with a `tools:`
  allowlist: the envelope's Claude Code tools, `exec` for `Bash`, `run_subagent` for `Agent`, and Devin's MCP tools
  when the envelope allows MCP. It shall render the OpenCode orchestrator (an envelope with subagents) with `mode: all`
  and every other agent with `mode: subagent`. The implementation agent's `dispatch` shall say `main-thread` for Devin
  and OpenCode.
- **REQ-007.** WHEN `.junie/AGENTS.md` (Junie installed), `.kimi-code/AGENTS.md` (Kimi installed) or
  `AGENTS.override.md` exists and does not reference `AGENTS.md`, `asdd doctor` shall report WARN `agents-shadow`
  naming the file and the runtime. The kit shall not edit that file. The `ci-gate` check shall count Kiro, OpenCode and
  Devin as runtimes with a kit verify hook.
