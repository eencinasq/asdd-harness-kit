# runtime-coexistence — Design (lite)

## What changes

| File | Change |
|------|--------|
| `cli/src/harness/command-gate.mjs` | `runHook` reads the command from `tool_input.command` for any event; `gateRuntime` labels a camelCase `preToolUse` as `cursor`. A payload that is neither Claude `PreToolUse` nor Cursor `beforeShellExecution` gets a combined verdict (`permission`, `user_message`, `agent_message`, `hookSpecificOutput`) and, on deny, exit code 2 with the reason on stderr. Claude and `beforeShellExecution` outputs and exit codes are unchanged. |
| `cli/test/runtime-coexistence.test.mjs` | New: REQ-002…005 against the shipped agents, the shipped steering rule, and `runHook` with a temp root. |
| `cli/test/install.sh` | New block: all seven runtimes in one project, idempotent second run, `asdd check`, `asdd uninstall` (REQ-001). |
| `package.json` | Adds the new test to `npm test`; excludes `docs/knowledge-base/runtime-proposals/**` from `files` (REQ-006). |
| `.gitignore` | Ignores `docs/knowledge-base/runtime-proposals/` (REQ-006). |

## Domain terms

None.

## Decisions

- Exit 2 on the new path only: Claude Code and Cursor both block a hook that exits 2, whatever JSON shape they expect,
  so the generic deny holds without knowing the caller's response contract. The existing paths keep exit 0 (their
  JSON verdict is authoritative and their tests pin it).
