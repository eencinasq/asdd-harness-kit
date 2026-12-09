# Codex runtime adapter

`asdd install --runtime=codex` (alias `codex-cli`) wires the OpenAI Codex CLI:

- **Memory and skills:** Codex reads `AGENTS.md` and `.agents/skills/` itself, so the installer adds no rules file and no
  skills link.
- **MCP:** `.agents/mcp/mcp.codex.toml` and the marked MCP block of `.codex/config.toml`, projected from
  `.agents/mcp/mcp.json`. The installer creates `.codex/config.toml` with that block only. Everything outside the block
  stays the project's: `sandbox_mode`, `approval_policy` and `model` are never written.
- **Agents:** `.codex/agents/asdd-*.toml`, rendered from `.agents/agents/` (`name`, `description`, the body as
  `developer_instructions`). Codex enforces no per-agent tool field, so the envelope opens the instructions and the kit
  hooks do the checking.
- **Hooks:** `.codex/hooks.json`:
  - `SessionStart` → `asdd boot`;
  - `PreToolUse` `Bash` → `asdd gate`;
  - `PreToolUse` `apply_patch` → `asdd gate-edit`;
  - `Stop` → `asdd verify`.

  Each hook runs with `--owner=codex`. A project that declares `[hooks]` in `.codex/config.toml` gets no `hooks.json`.

## Trust

Codex ignores a project's `.codex/` folder (MCP, agents, hooks) until you trust the project. It runs each hook only after
you approve that hook. Both happen in the `codex` TUI, and Codex records them in your `~/.codex/config.toml`. The kit
never writes that file. Changing a kit hook, for example after an upgrade, asks for approval again. `asdd doctor`
reports a project that Codex does not trust and hooks that are not approved yet.

A hook that fails is reported by Codex and the call still runs: the hooks fail open. A common cause is the `node` on
Codex's PATH being older than 22, which `asdd` needs. `asdd doctor` checks the Node version it runs with, not the one
Codex inherits.

Live capture and findings: `cli/test/fixtures/runtimes/codex/README.md`.
