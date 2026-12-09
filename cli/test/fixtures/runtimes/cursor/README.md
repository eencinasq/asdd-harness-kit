# Cursor hook payloads — live capture

- **method:** `live-capture`
- **runtime:** `cursor-agent` 2026.10.01-e373342 (Cursor CLI, headless `-p --force`), macOS, 2026-12-08
- **how:** a throwaway git project whose `.cursor/hooks.json` wired every event to a script that saved stdin; the agent
  read a file, ran a shell command, edited and created files, and dispatched one subagent (`Task`).
- **sanitized:** workspace root → `/workspace/project`, `user_email` → `user@example.com`, `transcript_path` replaced.
  Nothing else changed.

## What the capture showed (used by runtime-cursor-hooks)

| Event | Fired | Shape used by the kit |
|---|---|---|
| `sessionStart` | yes | `{"additional_context": "…"}` reached the model (asked for a code word only the hook gave, it answered it) |
| `preToolUse` | yes, every tool | `tool_name` `Write` for both edits and new files, absolute `tool_input.file_path`; `matcher: "Write"` filters out `Read`/`Shell`/`Task` |
| `preToolUse` answer | — | `{"permission":"deny","user_message","agent_message"}` blocked the write (file not created); empty stdout let it through; an `allow` with `agent_message` did **not** reach the model |
| `beforeReadFile` | yes, on every agent read | `file_path` (absolute) and `content` |
| `afterFileEdit` | yes | `file_path`, `edits[]` (after the fact: never a guard) |
| subagent tools | yes | a subagent's `Read`/`Write` fire the same `preToolUse` (other `generation_id`), so the edit gate covers subagents |
| `stop`, `subagentStart`, `subagentStop` | **no** (headless `-p`) | only `sessionEnd` (`reason: "completed"`) fired at the end |

Not captured here: the Cursor IDE agent (it may name more edit tools, and is where `stop` is documented to fire). The
kit decides only on payloads it has seen: `CURSOR_EDIT_TOOLS = ['Write']` in `cli/src/harness/edit-gate.mjs`.
