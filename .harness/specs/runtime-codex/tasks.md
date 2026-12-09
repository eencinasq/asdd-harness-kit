# runtime-codex — Tasks (lite)

| Task | Requirements | Scope |
|------|--------------|-------|
| TASK-001 Live Codex fixtures and the codex owner | REQ-001 | `cli/test/fixtures/runtimes/codex/`, `cli/src/harness/hook-owner.mjs`, `tools/jev-gate/src/harness/hook-owner.mjs`, `cli/test/runtime-codex.test.mjs` |
| TASK-002 Install, agents and uninstall for Codex | REQ-002 | `cli/registry/contribution-points.json`, `cli/src/install/runtimes.mjs`, `cli/src/install/agent-frontmatter.mjs`, `cli/src/uninstall.mjs`, `cli/agents/asdd-implementation-agent.md`, `.agents/agents/asdd-implementation-agent.md`, `cli/agents/_runtime-template.md`, `.agents/agents/_runtime-template.md`, `cli/agents/README.md`, `cli/runtimes/codex/README.md`, `cli/runtimes/README.md`, `README.md`, `cli/src/harness/audit-codebase.mjs`, `cli/test/agents-lint.test.mjs`, `cli/test/registry.test.mjs`, `cli/test/install.sh`, `package.json`, `cli/test/runtime-codex.test.mjs` |
| TASK-003 Codex payloads through the gates | REQ-003 | `cli/src/harness/edit-gate.mjs`, `cli/src/harness/command-gate.mjs`, `tools/jev-gate/src/harness/command-gate.mjs`, `cli/test/runtime-codex.test.mjs` |
| TASK-004 Doctor: Codex trust | REQ-004 | `cli/src/doctor.mjs`, `cli/test/runtime-codex.test.mjs` |

Order: TASK-001 → TASK-003 → TASK-002 (the installer wires what the commands answer) → TASK-004.
