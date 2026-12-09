# runtime-native-hooks — Design (lite)

## Decisions

1. **Kiro gets rendered JSON agents, not links.** Kiro 3.9 ignores `.md` agents. `renderKiro` in
   `agent-frontmatter.mjs` writes the V3 shape Kiro keeps as is: `tools` plus `permissions.rules`, with no
   `allowedTools`, because a V2 file is rewritten and leaves a `.bak` behind. The prompt stays one `file://` reference to
   `.agents/agents/`, so there is still a single source. Skills are `skill://` resources. The kit hooks go inside every
   agent, because Kiro's hooks live in the agent file. `renderKiroAgents` removes the kit's old `.md` links and writes
   through `writeGenerated`, so a changed file is kept and uninstall removes the agents by their recorded hashes.
2. **OpenCode gets one plugin from a kit template.** `cli/runtimes/opencode/asdd-plugin.js` is copied to
   `.opencode/plugins/asdd.js` (`writeGenerated`, recorded in `versions.mjs`). It uses the OpenCode 2 API seen in the
   capture: `tool.hook('execute.before')` and a throw to block, `session.hook('experimental.idle')`,
   `session.get().parentID` and `session.synthetic`. It resolves asdd the same way the hooks do: the project's
   `node_modules/.bin`, then the kit repository's `cli/`, then the PATH.
3. **Claude-shaped payloads, owner-labeled.** Neither runtime has a payload of its own, so both send Claude Code's shape,
   which every gate already understands. `CLAUDE_SHAPED_OWNERS` in `hook-owner.mjs` turns a Claude-shaped call made with
   `--owner=kiro|opencode` into that runtime (`callRuntime`). The call never steps aside for Claude Code's copy, and its
   span carries the right runtime.
4. **Loop guard in Verify-on-Stop.** Kiro's `stop` and OpenCode's idle continuation have no limit like Cursor's
   `loop_limit`. For Claude-shaped owners, `verify-on-stop.mjs` counts blocks per (root, owner, session) in the OS temp
   folder. The 4th stop is a `guard-skip`, and a pass or a skip resets the count.
5. **New files under a symlinked root.** The Kiro and OpenCode tests exposed a bug: `repoRelative` resolved only an
   existing parent folder. A new file in a new folder under `/var` (a link to `/private/var` on macOS) was therefore
   "outside the project" and got no decision. It now resolves the nearest existing ancestor.
6. **Devin by payload, in its own flat file.** Devin runs its own `.devin/hooks.v1.json` and Claude Code's
   `.claude/settings.json`, but not Cursor's hooks (live log with all runtimes installed). Claude Code's `Bash` and
   `Write|Edit` matchers never fire under Devin, so the gate and edit gate need Devin's own entries (`exec`,
   `edit|write`). Claude Code's Stop and SessionStart do fire, so `isDevinPayload` (no `transcript_path`, no `cwd`; with
   `prompt_id`, or with SessionStart `source`) makes `callRuntime` return `devin`. `defersToOwner` then makes Claude
   Code's copy step aside when Devin's hook is installed, and labels the span `devin` when it is not. Boot answers Devin
   with JSON `additionalContext`, the only form the capture showed reaching the model. Devin needs no stop counter,
   because it runs a stop hook once per turn. `uninstall` reads the flat file as the event map.
7. **Rendered Devin agents, main-thread orchestrators.** Devin enforces `tools:` and reads `.devin/agents/` first, so
   links to the canonical agents would grant every tool. `renderDevin` writes the Claude Code allowlist plus Devin's
   native names (`exec`, `run_subagent`, the `mcp_*` tools). Devin and OpenCode both lack a nested dispatch (no
   `run_subagent` in a subagent; OpenCode depth 1), so the implementation agent's `dispatch` is `main-thread` there.
   OpenCode only lets `--agent` select a `mode: all` agent, so the orchestrator is `all` and the rest stay `subagent`.
8. **Instruction shadows are reported, never fixed.** Junie, Kimi Code and Codex each read a local file instead of the
   root `AGENTS.md`. `asdd doctor` warns when that file does not mention `AGENTS.md`, and the adopter adds the line. The
   Junie and Kimi checks run only when that runtime is installed. Codex reads its override whether or not the kit
   installed a Codex layer, so that check always runs.

## Traceability

| REQ | Code | Test |
|---|---|---|
| REQ-001 | `cli/test/fixtures/runtimes/kiro/`, `cli/test/fixtures/runtimes/opencode/` | `runtime-native-hooks.test.mjs` REQ-001 |
| REQ-002 | `agent-frontmatter.mjs` `renderKiro`; `runtimes.mjs` `kiroHooks`, `renderKiroAgents`, `kiro()` | REQ-002 tests |
| REQ-003 | `hook-owner.mjs` `CLAUDE_SHAPED_OWNERS`, `callRuntime`; `command-gate.mjs`; `edit-gate.mjs` (owner label, `repoRelative`); `verify-on-stop.mjs` loop guard | REQ-003 tests |
| REQ-004 | `cli/runtimes/opencode/asdd-plugin.js`; `runtimes.mjs` `opencode()`; `versions.mjs` | REQ-004 tests |
| REQ-005 | `cli/test/fixtures/runtimes/devin/`; `hook-owner.mjs` `isDevinPayload`, `callRuntime`, `defersToOwner`; `boot.mjs` `bootOutput`; `runtimes.mjs` `installDevinHooks`; `uninstall.mjs` | REQ-005 tests; `install.sh` |
| REQ-006 | `agent-frontmatter.mjs` `renderDevin`, `renderOpenCode` mode; `runtimes.mjs` `devin()`; `asdd-implementation-agent.md` `dispatch` | REQ-006 tests; `install.sh` |
| REQ-007 | `doctor.mjs` `agentsShadows`, `VERIFY_HOOK_RUNTIMES` | REQ-007 tests (runtime-native-hooks, runtime-boot-dispatch) |
