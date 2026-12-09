# runtime-coexistence — Tasks (lite)

| Task | Requirements | Scope |
|------|--------------|-------|
| TASK-001 Gate evaluates any `tool_input.command` payload | REQ-002, REQ-003 | `cli/src/harness/command-gate.mjs`, `cli/test/runtime-coexistence.test.mjs` |
| TASK-002 Coexistence tests: agents envelope, Cursor rule, seven runtimes install | REQ-001, REQ-004, REQ-005 | `cli/test/runtime-coexistence.test.mjs`, `cli/test/install.sh`, `package.json` |
| TASK-003 Proposals stay local | REQ-006 | `.gitignore`, `package.json` |
