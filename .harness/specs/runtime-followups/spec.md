# runtime-followups — Spec (lite)

## Intent

An audit of the 58 runtime-layer proposals found three items that need no runtime access or decision and were still
open:

- **X-4 (coexistence):** the conformance test in runtime-coexistence REQ-004 checks that no rendering grants an agent a
  tool its `capabilities` deny. It covers only Claude Code, Cursor and OpenCode. The Kiro, Devin and Codex renderers
  came later and are not checked.
- **X-3 (coexistence):** nobody has measured whether OpenCode lists each kit skill once when all eight runtimes are
  installed and several folders link to `.agents/skills`.
- **P-8 and C-8 (Claude Code, Cursor):** runtime-boot-dispatch ADR-001 defers Agent Teams for Claude Code only. Cursor's
  proposal C-8 asks for the same criterion in the same ADR, and the ADR still counts seven runtimes.

Not in this slice:
- **P-2 (`context: fork`):** Claude Code reads the key. Agent Skills validators outside Claude Code reject keys outside
  the spec, and `.agents/skills` is the canonical source that every runtime reads. This is a decision for the Tech Lead.
- **P-7 (`asdd install --mcp`):** it changes what the package installs. It waits for the Tech Lead.
- **X-4, Cursor part:** finding which copy Cursor picks when two agents share a name needs the Cursor IDE.

Mapped:
- `cli/test/runtime-followups.test.mjs` (new)
- `package.json` (the test list)
- `cli/runtimes/opencode/README.md`
- `.harness/specs/runtime-boot-dispatch/adr/ADR-001-defer-agent-teams.md`
- `cli/runtimes/kiro/README.md`
- OpenCode boot: `cli/runtimes/opencode/asdd-plugin.js` and its installed copy `.opencode/plugins/asdd.js` (with its hash
  in `.harness/config/installed-versions.json`), `cli/src/harness/hook-owner.mjs` and its vendored copy
  `tools/jev-gate/src/harness/hook-owner.mjs`, `cli/test/fixtures/runtimes/opencode/` (`session.context.json`, README),
  `README.md`
- Kiro dispatch: `cli/src/install/agent-frontmatter.mjs` (`KIRO_PERMISSION`), `cli/agents/asdd-implementation-agent.md` and
  `.agents/agents/asdd-implementation-agent.md` (`dispatch.kiro`), `.kiro/agents/asdd-implementation-agent.json` (with its
  hash in `.harness/config/installed-versions.json`), `cli/runtimes/kiro/README.md`, `cli/test/fixtures/runtimes/kiro/README.md`

## Requirements

### REQ-001: Kiro, Devin and Codex renderings never exceed the capabilities

- WHEN the kit renders a shipped agent for Kiro, the rendering SHALL list only the tools and permissions that the
  agent's `capabilities` allow. It SHALL limit writes to `write_paths` when the agent declares them, and it SHALL add
  `invoke_sub_agent` and `includeMcpJson` only when the agent may use sub-agents or MCP.
- WHEN the kit renders a shipped agent for Devin, the rendering SHALL carry a non-empty `tools` allowlist with only the
  tools the `capabilities` allow. It SHALL add `run_subagent` and Devin's MCP tools only when allowed.
- WHEN the kit renders a shipped agent for Codex, the envelope note SHALL name only the tools the `capabilities` allow.
- WHEN a renderer is added to `RENDERERS`, the conformance test SHALL fail until it covers the new renderer.

### REQ-002: OpenCode lists each kit skill once with all runtimes installed

- WHEN all eight runtimes are installed in one project, OpenCode SHALL list each kit skill exactly once. The
  measurement and its method SHALL be recorded in `cli/runtimes/opencode/README.md`.

### REQ-003: One parallel-execution decision for Claude Code and Cursor

- The ADR that defers Agent Teams SHALL also cover Cursor's async sub-agents and background agents (C-8), with the same
  revisit conditions, and SHALL count eight runtimes.

### REQ-004: The Kiro adapter README matches what the installer writes

- The Kiro runtime README SHALL describe the rendered JSON agents, their `tools`, `permissions`, `resources` and kit
  hooks, and SHALL say that Kiro's default agent gets no kit hooks. It SHALL no longer say that agents are linked or that
  the kit generates no hooks.

### REQ-005: OpenCode gets the boot summary

The re-analysis of 2026-12-08 found that OpenCode was the only runtime with kit hooks and no boot: no proposal covered
it. A live capture (opencode v2.4.6) showed that a plugin's `session.hook('context')` receives `system[]` before every
model call, and that a text part pushed there reaches the model.

- WHEN a root OpenCode session calls the model, the kit plugin SHALL add the `asdd boot --owner=opencode` summary as one
  more system part, and SHALL run `asdd boot` once per session.
- WHEN the session is a subagent's (it has a `parentID`), the plugin SHALL add nothing.
- IF `asdd` is missing or `asdd boot` fails, THEN the plugin SHALL add nothing and SHALL NOT throw.

### REQ-006: Kiro's orchestrator dispatch mode is verified

`dispatch.kiro` was `unverified`. A live run (kiro-cli 3.9.0, engine v3, no trust flag) showed that a Kiro subagent can
launch another subagent, but only when a `subagent: allow` permission rule approves `invoke_sub_agent`.

- The orchestrator SHALL declare `dispatch.kiro: nested`.
- WHEN the kit renders an agent that may use sub-agents for Kiro, the rendering SHALL add the `subagent: allow`
  permission rule. It SHALL add that rule to no other agent.
- The Kiro adapter README SHALL record two findings: headless runs need `--agent-engine v3`, and a subagent's own
  permission rules are not applied.
