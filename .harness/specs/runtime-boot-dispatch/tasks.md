# runtime-boot-dispatch — Tasks (lite)

| Task | Requirements | Scope |
|------|--------------|-------|
| TASK-001 `CLAUDE.md` imports `AGENTS.md` | REQ-001, REQ-002, REQ-003 | `cli/src/install/claude-md.mjs`, `cli/src/install/runtimes.mjs`, `cli/src/uninstall.mjs`, `cli/src/doctor.mjs`, `CLAUDE.md`, `cli/test/runtime-boot-dispatch.test.mjs`, `cli/test/install.sh`, `package.json` |
| TASK-002 Orchestrator dispatch mode per runtime | REQ-004, REQ-005, REQ-006 | `cli/agents/asdd-implementation-agent.md`, `cli/agents/_runtime-template.md`, `.agents/agents/*`, `.claude/agents/asdd-implementation-agent.md`, `.cursor/agents/asdd-implementation-agent.md`, `cli/src/kit/agents-lint.mjs`, `cli/src/harness/harness-status.mjs`, `cli/runtimes/claude/README.md`, `cli/test/runtime-boot-dispatch.test.mjs`, `cli/test/agents-lint.test.mjs`, `cli/test/context-pack-boot-scope-guidance.test.mjs` |
| TASK-003 Doctor names a project with no automatic check | REQ-007 | `cli/src/doctor.mjs`, `cli/test/runtime-boot-dispatch.test.mjs` |
