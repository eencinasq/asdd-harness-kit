# Claude Code runtime adapter

The installer renders `.claude/agents/asdd-*.md` from the canonical `.agents/agents/` files: each gets `tools` from its
`capabilities` (an auditor without `Edit`, `Agent` only for the orchestrator), or `disallowedTools` when it needs MCP
tools, plus `maxTurns`. It links `.claude/skills` to `.agents/skills`, exposes the shared MCP configuration as `.mcp.json`
at the project root, wires the Stop (verify), SubagentStop (verify, usage only) and PreToolUse (command gate) hooks, and
creates `CLAUDE.md` that imports `AGENTS.md` (`@AGENTS.md`, so Claude Code loads it every session). Edit `.agents/agents/`, not the rendered files.

Two more hooks close gaps the model would otherwise have to remember:

- `PreToolUse` (matcher `Write|Edit|NotebookEdit`) runs `asdd gate-edit`: an edit to a file that no editing slice maps
  (the DRIFT-01 mapping) gets a warning when it happens instead of a FAIL at Stop. `drift.edit_gate` in
  `.harness/config/project.json` (or `HARNESS_EDIT_GATE`) sets the mode: `warn` (default), `enforce` (deny), `off`.
- `SessionStart` runs `asdd boot`, which adds a budgeted summary to the session (the always-loaded steering files, the
  open slices with phase and mode, the next ready feature). It is fail-open: without `asdd` it prints nothing.

Every kit hook names its owner (`--owner=claude`). Cursor also runs the hooks in `.claude/settings.json`; when Cursor is
installed too, a Claude hook that Cursor triggers steps aside for Cursor's own gate and verify hooks, so each check runs
once. With only Claude Code installed, Cursor still runs the Claude hooks.

It also wires a `PostToolUse` hook (matcher `Read|Skill`) that runs `asdd observe claude` to record steering and skill
loads in `.harness/state/telemetry/spans.jsonl`; the hook is fail-open (no `failClosed`, timeout 10) and exits 0 with no
output even when `asdd` is not installed.

## MCP servers

In an installed project `.mcp.json` links to `.agents/mcp/mcp.json`, which the installer seeds empty on purpose: agents
run `asdd <command>` for the same checks (`asdd drift`, `asdd knowledge`, `asdd audit`), so the MCP layer is optional.
Add your own servers there; the installer keeps them. The kit's own MCP servers (`tools/`) run only from a kit
checkout.

## Implementation phase: run the orchestrator as the main thread

A Claude Code sub-agent cannot start sub-agents, so `asdd-implementation-agent` dispatched as a sub-agent cannot dispatch
its tasks (`dispatch.claude: main-thread` in its frontmatter). Start it as the session's main agent:

```bash
claude --agent asdd-implementation-agent
```

When it runs as a sub-agent anyway, it returns a dispatch plan (one contract per ready task) to its caller and edits no
product files; the caller dispatches each contract.

## Cloud environments (claude.ai/code, Claude Desktop Code tab)

A PO/PM without a local clone shapes against the repository in a Claude Code cloud environment ([Play O](../../../docs/PLAYBOOK.md#play-o--po-or-pm-shapes-into-the-tracker)).
The grounding step needs the asdd CLI, a codegraph index, and the knowledge index. Set this as the environment's setup
script (or run it once at the start of the session):

```bash
# kit checkout
bash cli/runtimes/claude/cloud-setup.sh
# project (asdd-harness-kit as a devDependency)
npm ci && bash node_modules/asdd-harness-kit/cli/runtimes/claude/cloud-setup.sh
```

Steps: prerequisites (node ≥ 22) → asdd CLI → MCP servers (only in a kit checkout, where `tools/` exists: Node ≥ 24.22.1
and pnpm) → codegraph (`npm i -g codegraph` when missing, then `codegraph init` or `codegraph sync`) → `asdd knowledge sync`
→ `asdd doctor` (report only). It stops with a non-zero exit at the first failed step and is safe to re-run.
`--plan` prints the steps and `--check` reports each prerequisite; neither changes anything.

| Variable | Use |
|---|---|
| `ASDD_NODE24_BIN` | Directory with a Node ≥ 24.22.1 `node`, when the `node` on PATH is older (kit checkout only) |
| `HARNESS_AUTHOR` | Author name for learning summaries (else the configured user name) |
| `HARNESS_GATE_MODE` | Set `HARNESS_GATE_MODE=readonly` for a PO/PM shaping session: the command gate allows only read commands (Play O) |

The installer does not copy the script into projects: it ships in the npm package under `cli/runtimes/claude/`.
