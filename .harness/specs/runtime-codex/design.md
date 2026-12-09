# runtime-codex — Design (lite)

## Decisions

1. **Claude-shaped owner.** Codex sends Claude Code's payload, including `transcript_path` and `cwd`, so it cannot be
   told apart by shape. It also never runs `.claude/settings.json`, so it does not need to be told apart: `codex` joins
   `CLAUDE_SHAPED_OWNERS`. A call with `--owner=codex` is Codex's own. It never steps aside, and its span says `codex`.
   Verify-on-Stop already lets a stop with `stop_hook_active` through, as it does for Claude Code.
2. **One edit gate for a multi-file patch.** `apply_patch` puts the patch text in `tool_input.command`.
   `patchPaths` reads its `Add File`, `Update File`, `Delete File` and `Move to` lines. Paths are resolved against the
   payload's `cwd`, because Codex may start below the root. `decideEdit` checks each file and returns the strictest
   decision.
3. **Hooks in `.codex/hooks.json`, merged like Claude Code's.** The file shape is Claude Code's, so the entries reuse
   `asddCommand` and `bootCommand`, with the matchers `Bash` and `apply_patch|Edit|Write`. A project that already declares
   `[hooks]` in `.codex/config.toml` gets no hooks.json, because Codex warns about both in one layer. Approvals are
   per-entry hashes, so a changed kit hook asks for approval again. That is Codex's own rule.
4. **TOML agents, envelope in the instructions.** Codex reads only `name`, `description` and `developer_instructions`.
   A live run showed that `sandbox_mode` did not limit a subagent, so the kit renders no such key; it would grant
   nothing and promise a limit that does not exist. The envelope opens the instructions, and the hooks do the
   enforcing, because they fire inside subagents. The body is a TOML multi-line literal string. A body that contains
   `'''` falls back to an escaped basic string.
5. **MCP from one projection.** `sync-runtime-mcp.cjs` already wrote `mcp.codex.toml` and the marked block of an
   existing `.codex/config.toml`. `syncRuntimeMcp` now runs for OpenCode and for Codex, and the Codex installer creates
   an empty config first, so the block lands there. Uninstall takes the block out and deletes the file only when
   nothing else is left.
6. **Trust is read, never written.** `codexTrust` reads `[projects."<dir>"] trust_level = "trusted"` and any
   `[hooks.state."<dir>/.codex/hooks.json:…"]` entry from `CODEX_HOME/config.toml`, for both the path and its real path.
7. **A Codex allow is `{}`.** A live run with the installed kit showed that Codex marks `permissionDecision: "allow"`
   as a failed hook and still runs the call. `{}`, no output, a deny, and a warn (`systemMessage` + `additionalContext`,
   which reaches the model) all count as completed. So `asdd gate` answers an allowed Codex call with `{}`, and Claude
   Code keeps its `allow`.
8. **Main-thread orchestrator.** Codex has no `--agent` flag. Its subagents are spawned from the main session
   (`collaborationspawn_agent`), so `dispatch.codex` is `main-thread`.

## Traceability

| REQ | Code | Test |
|---|---|---|
| REQ-001 | `cli/test/fixtures/runtimes/codex/`; `hook-owner.mjs` `CLAUDE_SHAPED_OWNERS`, `OWN_HOOKS.codex` | `runtime-codex.test.mjs` REQ-001 |
| REQ-002 | `runtimes.mjs` `codex()`, `syncRuntimeMcp`, `installCodexHooks`, `renderCodexAgents`; `agent-frontmatter.mjs` `renderCodex`; `uninstall.mjs`; `contribution-points.json` | REQ-002 tests; `install.sh` |
| REQ-003 | `edit-gate.mjs` `patchPaths`, `decideEdit`; `command-gate.mjs` (Codex allow `{}`), `verify-on-stop.mjs`, `boot.mjs` via the owner rule | REQ-003 tests |
| REQ-004 | `doctor.mjs` `codexTrust`, `codex-trust`, `VERIFY_HOOK_RUNTIMES` | REQ-004 tests |
