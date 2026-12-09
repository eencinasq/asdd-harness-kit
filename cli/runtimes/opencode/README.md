# OpenCode runtime adapter

The canonical agents and skills stay under `.agents`. The installer renders `.opencode/agents/asdd-*.md` with
`mode: subagent`, ordered `permissions` (edits denied outside the agent's `write_paths`, sub-agents denied except for the
orchestrator), and `steps`; links `.opencode/skills`; and maintains the project-level `opencode.json` MCP projection.

The plugin `.opencode/plugins/asdd.js` wires the kit hooks: tool `shell` → `asdd gate`, tools `edit`/`write` →
`asdd gate-edit`, session idle → `asdd verify`, and session context → `asdd boot`. The boot summary runs once per root
session and joins the system prompt of each model call; subagent sessions get none.

Invoke agents by name, e.g. `asdd-discovery-agent`. Edit `.agents/agents/`, not the rendered files.

**Skills appear once.** With all eight runtimes installed, the project has several links to `.agents/skills`
(`.opencode/skills`, `.claude/skills` and others). OpenCode v2.4.6 still lists each kit skill once, from
`.opencode/skills`, because it keeps one skill per name. Measured with `opencode serve` and `GET /api/skill`
(runtime-followups REQ-002, coexistence X-3). So the installer keeps the `.opencode/skills` link.
