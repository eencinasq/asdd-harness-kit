# mcp-user-install — Tasks

**Author:** asdd-task-planning-agent (coordinator session, inline)
**Model/Tool:** claude-opus-5-5 (Claude Code)
Tasks version: 1.1.0 · Status: READY · Design: `design.md` 1.2.0
Task planning confidence score: 0.86
Uncertainty factors: (1) TASK-002/003 bundle evidence needs the tools' `node_modules` (present in this checkout);
(2) TASK-007 is verification only since `main` 1de8e60 shipped qa-studio client roots; (3) the shared files (`package.json`, registry, `main.mjs`,
`README.md`) carry other slices' uncommitted work: re-read before editing.

## Wave 1 (parallel: disjoint scopes)
- [ ] TASK-001 Bundler `cli/src/kit/mcp-bundle.mjs` + spec-drift CI templates from the bundle (REQ-001) — design §2
- [ ] TASK-004 `cli/src/mcp/{install,clients,node}.mjs` + `cli/test/mcp-install.test.mjs` (REQ-003…006, NFR-001/002) — design §3
- [ ] TASK-006 knowledge roots (REQ-008) — design §4

## Wave 2
- [ ] TASK-002 `cli/test/mcp-bundles.test.mjs`: contents, size, no bare imports, handshake (REQ-001 AC3, REQ-002 AC3) — depends TASK-001
- [ ] TASK-005 Registry `commands.control.mcp`, dispatch, help, completion; registry test (REQ-007 AC1) — depends TASK-004
- [ ] TASK-007 qa-studio client roots from the bundle: verification only, upstream ADR-010 (REQ-009) — depends TASK-002

## Wave 3
- [ ] TASK-003 Package: `files`, `prepack`, `prepublishOnly`, `test`; `cli/test/install.sh` pack check (REQ-002) — depends TASK-001, TASK-002, TASK-005
- [ ] TASK-008 Docs: `cli/mcp/README.md`, `README.md`, tool READMEs, runtime proposals, domain model (REQ-007 AC2) — depends TASK-003, TASK-006, TASK-007
- [ ] TASK-009 AMB-004 as spec-drift: knowledge treats a blank or unexpanded `${…}` `HARNESS_ROOT` as unset (`tools/knowledge/src/config/env.schema.ts`, `tools/knowledge/test/workspace.e2e-spec.ts`) (REQ-008 AC4)
