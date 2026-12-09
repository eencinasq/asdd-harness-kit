# runtime-boot-dispatch — Spec (lite)

## Intent

Three gaps found comparing the kit with the five-layer agent model, each safe with one runtime installed or seven:

1. **Boot (memory layer).** The `CLAUDE.md` the installer writes links to `AGENTS.md` but does not import it, so
   Claude Code loads the INIT only when the model chooses to read it. Claude Code imports a file with `@path`. Devin and
   OpenCode also read `CLAUDE.md` and do not understand `@path`, so the current plain-text line stays under the import.
2. **Orchestrator dispatch (subagent layer).** `asdd-implementation-agent` dispatches one context-fresh sub-agent per
   task. Claude Code sub-agents cannot start sub-agents, so the orchestrator must run as the main thread there
   (`claude --agent asdd-implementation-agent`); Cursor allows one nested level. Nothing records this per runtime, and
   nothing tells the team how to start the implementation phase in the runtimes installed in the project.
3. **No automatic check (hook layer).** When every installed runtime lacks a kit `verify` hook (today all but Claude
   Code and Cursor), only CI runs `asdd check`; `asdd doctor` reports a missing CI gate with the same words as anywhere
   else.

Mapped: `cli/src/install/runtimes.mjs`, `cli/src/uninstall.mjs`, `cli/src/install/claude-md.mjs` (new, shared text),
`CLAUDE.md` (this repo's own, rewritten by `asdd install`), `cli/src/doctor.mjs`, `cli/agents/asdd-implementation-agent.md`,
`cli/agents/_runtime-template.md`, `.agents/agents/asdd-implementation-agent.md` and
`.agents/agents/_runtime-template.md` (`asdd kit self` copies), `.claude/agents/asdd-implementation-agent.md` and
`.cursor/agents/asdd-implementation-agent.md` (re-rendered), `cli/src/kit/agents-lint.mjs`,
`cli/src/harness/harness-status.mjs`, `cli/runtimes/claude/README.md`, `cli/test/runtime-boot-dispatch.test.mjs`,
`cli/test/agents-lint.test.mjs`, `cli/test/context-pack-boot-scope-guidance.test.mjs` (baseline check skips the lines REQ-004/006 add), `cli/test/install-lifecycle.test.mjs`, `package.json` (test list)

## Requirements

- **REQ-001.** When the installer writes `CLAUDE.md`, the file shall start with the line `@AGENTS.md` and keep the
  current plain-text instruction to follow `AGENTS.md` below it.
- **REQ-002.** When an existing `CLAUDE.md` is exactly the previous kit one-liner, the installer shall replace it with
  the new text; when it is anything else, the installer shall keep it; uninstall shall remove either kit version.
- **REQ-003.** When Claude Code is an installed runtime and `CLAUDE.md` does not contain `@AGENTS.md`, `asdd doctor`
  shall report a WARN that names the missing import.
- **REQ-004.** The orchestrator agent shall declare a `dispatch` mode (`main-thread`, `nested`, or `unverified`) for
  each of the seven runtimes, and `agents-lint` shall fail an orchestrator without a valid mode for every runtime.
- **REQ-005.** When a slice is in `implementation`, `asdd status` shall list, for each runtime in
  `.harness/config/project.json` → `runtimes`, how the orchestrator runs there (with
  `claude --agent asdd-implementation-agent` for Claude Code).
- **REQ-006.** When the orchestrator has no sub-agent tool, it shall return a dispatch plan (one contract per ready
  task) to its caller and shall not edit product files.
- **REQ-007.** When no CI file runs `asdd check` and no installed runtime has a kit `verify` hook, `asdd doctor`'s
  `ci-gate` WARN shall say that nothing checks the project automatically; the level stays WARN.
