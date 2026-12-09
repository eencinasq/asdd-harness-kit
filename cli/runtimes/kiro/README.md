# Kiro runtime adapter

`asdd install --runtime=kiro` wires the Kiro CLI:

- **Agents:** `.kiro/agents/asdd-*.json`, rendered from `.agents/agents/`. Kiro CLI loads JSON agents only and ignores
  linked `.md` files, so the installer removes the kit's earlier `.md` links. It keeps an agent file you added yourself.
  Each agent is written in Kiro's V3 shape, because Kiro rewrites a V2 `allowedTools` agent and leaves a `.bak`:
  - `prompt`: the canonical agent file (`file://`).
  - `tools` and `permissions.rules`: taken from the agent's `capabilities`. Writes are limited to `write_paths` when the
    agent declares them. Only the orchestrator gets `invoke_sub_agent`.
  - `resources`: `AGENTS.md` and the agent's skills (`skill://`). A Kiro custom agent loads only what it declares.
  - `includeMcpJson`: only for agents that may use MCP.
- **Hooks:** inside every rendered agent, each with `--owner=kiro`:
  - `agentSpawn` → `asdd boot`;
  - `preToolUse` `shell` → `asdd gate`;
  - `preToolUse` `write` → `asdd gate-edit`;
  - `stop` → `asdd verify`.

  Kiro keeps hooks per agent, so they run in the `asdd-*` agents only. Kiro's default agent gets no kit hooks. A
  subagent's tool calls fire the same `preToolUse` hooks.
- **Skills:** `.kiro/skills` links to `.agents/skills`.
- **MCP:** `.kiro/settings/mcp.json` links to `.agents/mcp/mcp.json`.

Edit `.agents/agents/`, not the rendered files. `asdd install` regenerates them and keeps a copy you changed unless you
pass `--force`.

Kiro sends Claude Code-shaped payloads and obeys Claude Code's answers, and it never runs `.claude/settings.json`. The
live capture behind this adapter is in `cli/test/fixtures/runtimes/kiro/`. Headless runs (`chat --no-interactive`) fire
hooks only with `--trust-all-tools`.

The orchestrator dispatches nested (`dispatch.kiro: nested`). In a live run, a subagent launched another subagent, so
the orchestrator can run as a subagent too. It also runs as the main agent (`kiro-cli chat --agent
asdd-implementation-agent`). Its `subagent: allow` permission rule lets it dispatch without asking.

Two things the live run showed:

- **Engine.** Headless `kiro-cli chat --no-interactive` uses the v2 engine, which does not load V3 agents ("Mode … not
  found"). Pass `--agent-engine v3`.
- **Subagent permissions.** A subagent keeps its own `tools`, but its `permissions.rules` are not applied. Its calls are
  approved by the rules of the agent that started the session. A subagent's `write_paths` limit is therefore advisory
  on Kiro. The kit's edit gate (`asdd gate-edit`) still checks every write, because a subagent's tool calls fire the
  same hooks.
