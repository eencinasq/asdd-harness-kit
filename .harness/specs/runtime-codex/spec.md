# runtime-codex — Spec (lite)

## Intent

Proposals CX-1 to CX-5 and CX-7 add Codex as the kit's eighth runtime. A live capture with Codex CLI 0.174.0 showed
what it sends and obeys (`cli/test/fixtures/runtimes/codex/`):

- **Trust:**
  - An untrusted project ignores all of `.codex/`.
  - In a trusted project, a hook runs only after the user approves it. The approval is a hash per hook entry, kept in
    the user's `~/.codex/config.toml`.
- **Hooks:**
  - `.codex/hooks.json` has Claude Code's shape.
  - Payloads are Claude Code's, with `transcript_path` and `cwd`, plus `turn_id`.
  - Codex never runs `.claude/settings.json`.
- **Shell and edits:**
  - A shell call is `Bash`.
  - An edit is `apply_patch`, whose patch text in `tool_input.command` may name several files.
- **Answers:**
  - PreToolUse obeys Claude Code's JSON deny and exit 2.
  - Stop `decision: block` continues the turn, and the next Stop carries `stop_hook_active`.
  - SessionStart reads plain stdout and JSON `additionalContext`.
- **Subagents:**
  - A subagent's own tool calls fire the same hooks, with `agent_type`.
  - `sandbox_mode = "read-only"` in an agent TOML did not stop that subagent's writes.

So Codex gets four kit hooks: boot, gate, edit gate on every patched file, and verify. Its agents are rendered as TOML,
and `asdd doctor` reports trust and hook approval.

Not in this slice:
- **CX-6:** done in runtime-native-hooks REQ-007.
- **CX-8:** Codex rules. They are not needed, because the hooks cover subagents.
- **CX-9:** plugin. It is a decision about how to package plugins.

Mapped:
- New:
  - `cli/test/fixtures/runtimes/codex/`
  - `cli/test/runtime-codex.test.mjs`
  - `cli/runtimes/codex/README.md`
- Install:
  - `cli/registry/contribution-points.json` (the `codex` runtime)
  - `cli/src/install/runtimes.mjs`
  - `cli/src/install/agent-frontmatter.mjs` (`renderCodex`)
  - `cli/src/uninstall.mjs`
- Harness:
  - `cli/src/harness/hook-owner.mjs` and its vendored copy `tools/jev-gate/src/harness/hook-owner.mjs`
  - `cli/src/harness/edit-gate.mjs` (`apply_patch` paths)
  - `cli/src/harness/command-gate.mjs` and its vendored copy `tools/jev-gate/src/harness/command-gate.mjs` (a Codex allow answers `{}`)
  - `cli/src/harness/audit-codebase.mjs` (`.codex/` is runtime config)
- Doctor:
  - `cli/src/doctor.mjs` (Codex trust; Codex has a verify hook)
- Agents:
  - `cli/agents/asdd-implementation-agent.md` and `.agents/agents/asdd-implementation-agent.md` (`dispatch.codex`)
  - `cli/agents/_runtime-template.md` and `.agents/agents/_runtime-template.md`
  - `cli/agents/README.md`
- Tests that list the runtimes:
  - `cli/test/agents-lint.test.mjs`
  - `cli/test/registry.test.mjs`
  - `cli/test/install.sh`
- Docs and package:
  - `README.md`
  - `cli/runtimes/README.md`
  - `package.json` (test list)

## Requirements

- **REQ-001.** The kit shall keep the live-captured Codex payloads as sanitized fixtures (`method: live-capture`, with
  the Codex version). A call that names `--owner=codex` with a Claude-shaped payload shall belong to `codex`.
- **REQ-002.** `asdd install --runtime=codex` (alias `codex-cli`) shall:
  - create `.codex/config.toml` with only the marked MCP block when the file is missing, and otherwise keep everything
    outside that block;
  - write `.agents/mcp/mcp.codex.toml` without OpenCode;
  - render each `asdd-*` agent as `.codex/agents/<name>.toml` with `name`, `description`, and `developer_instructions`
    that open with the agent's envelope, and no `sandbox_mode`;
  - merge `.codex/hooks.json` with `SessionStart` → boot, `PreToolUse` `Bash` → gate, `PreToolUse`
    `apply_patch|Edit|Write` → gate-edit, and `Stop` → verify, each with `--owner=codex`;
  - write no `hooks.json` when `.codex/config.toml` declares `[hooks]`.

  A re-install shall be idempotent and keep the project's entries. `asdd uninstall` shall remove the kit's agents and
  hook entries and the MCP block, and keep the rest. The implementation agent's `dispatch` shall say `codex:
  main-thread`.
- **REQ-003.** When a Codex payload reaches a kit hook:
  - `asdd gate` shall decide a `Bash` call as for Claude Code, a subagent's included, and answer an allow with `{}`,
    because Codex marks `permissionDecision: "allow"` as a failed hook;
  - `asdd gate-edit` shall decide every file an `apply_patch` adds, updates, deletes or moves, relative to the payload's
    `cwd`, and deny the patch when any file is denied;
  - `asdd verify` shall block a failing Stop and let a Stop with `stop_hook_active` through;
  - `asdd boot` shall answer with the plain-text summary.

  Every span shall carry the runtime `codex`.
- **REQ-004.** WHEN `codex` is installed, `asdd doctor` shall report `codex-trust`:
  - WARN when the user's Codex config (`CODEX_HOME`, else `~/.codex`) does not trust the project;
  - WARN when the project is trusted but `.codex/hooks.json` has no approved hook;
  - OK otherwise.

  It shall only read that file. The `ci-gate` check shall count Codex as a runtime with a kit verify hook.
