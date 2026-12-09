# Kiro hook payloads — live capture

- **method:** `live-capture`
- **runtime:** `kiro-cli` 3.9.0, headless `chat --no-interactive --trust-all-tools`, macOS, 2026-12-08
- **how:** a throwaway git project with one native (V3) JSON agent in `.kiro/agents/` whose `hooks` wired every trigger
  to a script that saved stdin; the agent read a file, ran a shell command, edited and created files, and dispatched one
  subagent (`invoke_sub_agent`).
- **sanitized:** workspace root → `/workspace/project`, `session_id` → a fixed id. Nothing else changed.

## What the capture showed (used by runtime-native-hooks)

| Trigger (agent JSON) | Payload `hook_event_name` | Shape used by the kit |
|---|---|---|
| `agentSpawn` | `SessionStart` | stdout reached the model as context (asked for a code word only the hook gave, it answered it) |
| `userPromptSubmit` | `UserPromptSubmit` | `prompt` |
| `preToolUse` | `PreToolUse` | Claude-shaped: `tool_name` `execute_bash` (`tool_input.command`), `fs_write` (absolute `tool_input.path`, `text`), `read_file`, `invoke_sub_agent` |
| `preToolUse` answer | — | Claude's `hookSpecificOutput.permissionDecision: "deny"` blocked the call, and so did exit 2 |
| matchers | — | `shell` matches `execute_bash`, `write` matches `fs_write` (tool names in the agent JSON: `read`, `write`, `shell`) |
| `stop` | `Stop` | `running_jobs[]`; Claude's `{"decision":"block","reason"}` made the agent continue |
| subagent tools | yes | a subagent's `read_file` fires the same `preToolUse`, so the gates cover subagents |

Also seen: the `.md` agents a runtime links are ignored (JSON agents only); an agent written with the V2 `allowedTools`
key is rewritten by Kiro to V3 with a `.bak` left behind, so the kit writes V3 (`permissions.rules`); Kiro does not run
`.claude/settings.json` hooks; headless runs fire hooks only with `--trust-all-tools`.

The payloads look like Claude's, so the kit tells them apart by the hook's `--owner=kiro` flag
(`CLAUDE_SHAPED_OWNERS` in `cli/src/harness/hook-owner.mjs`), not by the payload.

## Orchestrator dispatch (runtime-followups REQ-006)

- **runtime:** `kiro-cli` 3.9.0, headless `chat --no-interactive --agent-engine v3`, **no trust flag**, macOS, 2026-12-08
- **how:** three V3 agents in a throwaway project. `outer` (main agent) and `mid` had only `invoke_sub_agent`, and
  `leaf` had only `read`. `secret.txt` held a code word that only `leaf` could read.

| Run | Result |
|---|---|
| default headless engine (v2) with `--agent outer` | `Mode 'outer' not found`; the kit's own agents fail the same way, so V3 agents need `--agent-engine v3` |
| v3, no permission rule for subagents | `invoke_sub_agent` rejected: a non-interactive run cannot approve it |
| v3, `{ "capability": "subagent", "effect": "allow" }` on `outer` and `mid` | `outer` → `mid` → `leaf` ran: a subagent (`mid`) launched another subagent, so dispatch nests |
| `leaf` as the main agent, its own `fs_read: allow` | read the file |
| `leaf` as a sub-subagent, its own `fs_read: allow` | read rejected: a subagent's own `permissions.rules` were not applied |
| same, with `fs_read: allow` on `outer` and `mid` too (neither has a `read` tool) | `leaf` read the file, and the code word came back: approval follows the launching session's rules, while each agent keeps its own `tools` |
