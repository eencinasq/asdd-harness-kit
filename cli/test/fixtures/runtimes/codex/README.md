# Codex CLI hook payloads — live capture

- **method:** `live-capture`
- **runtime:** `codex` 0.174.0 (OpenAI Codex CLI, ChatGPT login, headless `codex exec -s workspace-write`), macOS,
  2026-12-08
- **how:** a throwaway git project, trusted interactively by the user. The user also approved its hooks.
  - `.codex/hooks.json` wired every event to a script that saved stdin. A control file could change the answer
    without changing the trusted hook command.
  - `.claude/settings.json` wired the same events to the same script under another label.
  - The agent ran a shell command, created and edited a file with `apply_patch`, and spawned a subagent from
    `.codex/agents/probe.toml`.
- **sanitized:** the project root becomes `/path/to/project`, the home folder `/Users/user`, and the subagent's
  encrypted task message `<encrypted task message>`. Nothing else changed.

## What the capture showed (used by runtime-codex)

| Topic | What Codex does |
|---|---|
| trust | An untrusted project ignores all of `.codex/` ("Untrusted project-local configuration is disabled"). In a trusted project, each hook entry runs only after the user approves it. The approval is a hash per entry, kept in `~/.codex/config.toml` under `[hooks.state]` |
| hooks file | `.codex/hooks.json` with Claude Code's `{"hooks": {Event: [{matcher?, hooks: [{type, command}]}]}}` shape |
| `.claude/settings.json` | **not** run: no Claude-labelled capture in any run. Nothing is duplicated when both runtimes are installed |
| payload | Claude Code's shape **with** `transcript_path` (under `~/.codex/sessions/`) and `cwd`, plus `turn_id`, `model` and `permission_mode` |
| shell | `tool_name: "Bash"`, `tool_input.command` — exactly Claude Code's |
| edits | `tool_name: "apply_patch"`, `tool_input.command` = the patch text (`*** Add File: <path>`, `*** Update File: <path>`); one patch may touch several files |
| PreToolUse answer | `hookSpecificOutput.permissionDecision: "deny"` and exit 2 (stderr reason) both blocked the call; the reason reached the model. `permissionDecision: "allow"` is reported as a **failed** hook, and the call still runs. `{}`, no output, and a warn (`systemMessage` + `additionalContext`, whose text reached the model) count as completed |
| failed hook | a hook that exits non-zero without a decision (for example `asdd` on Node 20: "needs Node.js 22") is reported as failed, and Codex runs the call: the hooks fail **open** |
| Stop answer | `{"decision":"block","reason"}` made the agent continue the turn; the next Stop carried `stop_hook_active: true` |
| SessionStart answer | plain stdout **and** JSON `hookSpecificOutput.additionalContext` both reached the model |
| subagents | `collaborationspawn_agent` (`agent_type` = the TOML `name`) and `collaborationwait_agent`. The subagent's own tool calls fire PreToolUse/PostToolUse with `agent_id` and `agent_type`, so the gates cover subagents. `SubagentStart` and `SubagentStop` fire |
| agent envelope | `sandbox_mode = "read-only"` in an agent TOML did **not** stop that subagent from writing through Bash under `-s workspace-write`. The agent file cannot be trusted to limit tools |

A live run of the installed kit (`--runtime=codex`, `drift.edit_gate: enforce`) showed the following:
- the boot summary reached the model;
- `HARNESS_GATE_MODE=readonly` blocked `touch`;
- a patch outside the editing slice was blocked, and a mapped patch went through;
- a failing check at Stop made Codex continue the turn, and the next Stop (`stop_hook_active`) went through;
- every span was labeled `codex`.
