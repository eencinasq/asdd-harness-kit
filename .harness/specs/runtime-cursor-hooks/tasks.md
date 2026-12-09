# runtime-cursor-hooks — Tasks (lite)

| Task | Requirements | Scope |
|------|--------------|-------|
| TASK-001 Live Cursor fixtures and one owner flag per hook | REQ-001 | `cli/test/fixtures/runtimes/cursor/`, `cli/src/install/runtimes.mjs`, `cli/test/runtime-cursor-hooks.test.mjs` |
| TASK-002 Edit gate answers Cursor's preToolUse(Write) | REQ-002 | `cli/src/harness/edit-gate.mjs`, `cli/src/harness/hook-owner.mjs`, `tools/jev-gate/src/harness/hook-owner.mjs`, `cli/test/runtime-hooks.test.mjs`, `cli/test/runtime-cursor-hooks.test.mjs` |
| TASK-003 Session boot answers Cursor's sessionStart | REQ-003 | `cli/src/harness/boot.mjs`, `cli/test/runtime-cursor-hooks.test.mjs` |
| TASK-004 Installer wires Cursor gate-edit and boot | REQ-004 | `cli/src/install/runtimes.mjs`, `cli/src/install/phases.mjs`, `cli/src/install/index.mjs`, `cli/src/uninstall.mjs`, `cli/runtimes/cursor/hooks.json`, `.cursor/hooks.json`, `README.md`, `cli/test/runtime-cursor-hooks.test.mjs`, `package.json` |

Order: TASK-001 → TASK-002 and TASK-003 → TASK-004 (the installer wires what the commands answer).
