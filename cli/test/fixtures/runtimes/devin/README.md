# Devin hook payloads — live capture

- **method:** `live-capture`
- **runtime:** `devin` 3000.16.16 (Devin CLI, headless `-p --permission-mode accept-edits`, Free plan), macOS, 2026-12-08
- **how:** a throwaway git project, trusted interactively by the user, whose `.devin/hooks.v1.json` wired every event
  to a script that saved stdin. The agent read a file, ran a shell command, edited and created files, and dispatched
  one subagent (`run_subagent`).
- **sanitized:** workspace root → `/workspace/project`, `session_id` → a fixed name, `prompt_id` → a fixed id. Nothing
  else changed.

## What the capture showed (used by runtime-native-hooks REQ-005)

| Topic | What Devin does |
|---|---|
| hooks file | `.devin/hooks.v1.json` holds the event map itself, with no `"hooks"` wrapper (with the wrapper, nothing loads). Devin **also** runs `.claude/settings.json` (project and `~/.claude`), but not `.cursor/hooks.json` |
| payload | Claude Code's events and fields, never `transcript_path` or `cwd`. A tool event carries `prompt_id`, and SessionStart carries `source` |
| tool names | `read`, `exec` (`tool_input.command`), `edit` (`file_path`, `old_string`, `new_string`), `write` (`file_path`, `content`), `run_subagent` |
| matchers | Devin's own names match (`exec`, `edit\|write`). Claude Code's `Bash`, `Write\|Edit\|NotebookEdit` and `Read` **never** match, so `.claude/settings.json`'s gate and edit gate do not run under Devin |
| PreToolUse answer | Claude's `hookSpecificOutput.permissionDecision: "deny"` blocked the call (`Tool rejected: <reason>`), and the file was not created |
| Stop answer | `{"decision":"block","reason"}` made the agent continue. A stop hook runs once per turn (Devin's own loop limit) |
| SessionStart answer | plain stdout is **dropped**. Claude's JSON `hookSpecificOutput.additionalContext` reached the model |
| subagent tools | a subagent's `read` fires the same PreToolUse, so the gates cover subagents. No `SubagentStop` fired |
| unsupported | Devin skips `SubagentStart`, `PostToolUseFailure`, `StopFailure`, `PostToolBatch` from Claude settings (log) |

A live run of the installed kit (`claude,devin`, `drift.edit_gate: enforce`, `HARNESS_GATE_MODE=readonly`) showed:
- a shell write was blocked;
- a write outside the editing slice was blocked;
- a mapped write went through;
- the boot summary reached the model;
- a failing check at Stop made Devin continue.

Every span was labeled `devin`, with no duplicate from Claude Code's copy.
