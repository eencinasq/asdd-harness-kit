# runtime-coexistence — Spec (lite)

## Intent

A project can install one runtime or all seven (`claude, cursor, opencode, kiro, devin, junie, kimi`), and a runtime
the kit did not install can still open it (Cursor runs Claude Code hooks from `.claude/settings.json` by default).
Pin with tests what already works when they coexist, and close the one gap found while checking it: a Cursor-shaped
`preToolUse` payload (`hook_event_name: "preToolUse"`, `tool_input.command`) reaches `asdd gate` through an imported
Claude hook, the gate finds no command, and it allows `rm -rf /`. Local runtime-layer proposals under
`docs/knowledge-base/runtime-proposals/` are working notes: never committed, never published.

Mapped: `cli/src/harness/command-gate.mjs`, `tools/jev-gate/src/harness/command-gate.mjs` (vendored copy, `asdd kit vendor`), `cli/test/runtime-coexistence.test.mjs`, `cli/test/install.sh`,
`package.json` (test list, npm exclusion), `.gitignore`

## Requirements

- **REQ-001.** When the installer runs with all seven runtimes in one project, it shall create every runtime's wiring
  without skipping a file; a second identical run shall create and update nothing; `asdd check` shall exit 0; and
  `asdd uninstall` shall remove the runtime folders it created.
- **REQ-002.** For the same command, `asdd gate` shall return the same allow/deny decision for every payload shape it
  accepts (Claude `PreToolUse`, Cursor `beforeShellExecution`, and a camelCase `preToolUse` with `tool_input.command`).
- **REQ-003.** When a hook payload carries a command in `tool_input.command` under an event name other than
  `PreToolUse`, `asdd gate` shall evaluate that command, and on deny shall write a verdict every supported runtime
  reads (`permission` and `hookSpecificOutput`) and exit 2.
- **REQ-004.** For every agent the kit ships, each rendered runtime file shall grant no tool its canonical
  `capabilities` deny: Claude `tools` within the allowed set and `Agent` only for the orchestrator, Cursor
  `readonly: true` exactly when the agent may not write, OpenCode edits denied outside `write_paths` and sub-agents
  denied except for the orchestrator.
- **REQ-005.** The Cursor steering rule shall stay `alwaysApply: true` and shall not restate the INIT sequence of
  `AGENTS.md`.
- **REQ-006.** Files under `docs/knowledge-base/runtime-proposals/` shall be ignored by git and excluded from the npm
  package.
