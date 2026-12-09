# runtime-native-hooks — Tasks (lite)

| Task | Requirements | Scope |
|------|--------------|-------|
| TASK-001 Live Kiro and OpenCode fixtures | REQ-001 | `cli/test/fixtures/runtimes/kiro/`, `cli/test/fixtures/runtimes/opencode/`, `cli/test/runtime-native-hooks.test.mjs` |
| TASK-002 Kiro native JSON agents with the kit hooks | REQ-002 | `cli/src/install/agent-frontmatter.mjs`, `cli/src/install/runtimes.mjs`, `cli/agents/_runtime-template.md`, `.agents/agents/_runtime-template.md`, `.kiro/agents/`, `cli/test/runtime-native-hooks.test.mjs`, `cli/test/install.sh` |
| TASK-003 Claude-shaped owners and the stop loop guard | REQ-003 | `cli/src/harness/hook-owner.mjs`, `tools/jev-gate/src/harness/hook-owner.mjs`, `cli/src/harness/command-gate.mjs`, `tools/jev-gate/src/harness/command-gate.mjs`, `cli/src/harness/edit-gate.mjs`, `cli/src/harness/verify-on-stop.mjs`, `cli/test/runtime-native-hooks.test.mjs` |
| TASK-004 OpenCode plugin | REQ-004 | `cli/runtimes/opencode/asdd-plugin.js`, `cli/src/install/runtimes.mjs`, `cli/src/kit/versions.mjs`, `.opencode/plugins/asdd.js`, `README.md`, `package.json`, `cli/test/runtime-native-hooks.test.mjs` |
| TASK-005 Devin hooks and payload detection | REQ-005 | `cli/test/fixtures/runtimes/devin/`, `cli/src/harness/hook-owner.mjs`, `tools/jev-gate/src/harness/hook-owner.mjs`, `cli/src/harness/command-gate.mjs`, `tools/jev-gate/src/harness/command-gate.mjs`, `cli/src/harness/edit-gate.mjs`, `cli/src/harness/verify-on-stop.mjs`, `cli/src/harness/boot.mjs`, `cli/src/install/runtimes.mjs`, `cli/src/uninstall.mjs`, `.devin/hooks.v1.json`, `README.md`, `cli/test/install.sh`, `cli/test/runtime-native-hooks.test.mjs` |
| TASK-006 Devin rendered agents and main-thread orchestrators | REQ-006 | `cli/src/install/agent-frontmatter.mjs`, `cli/src/install/runtimes.mjs`, `cli/agents/asdd-implementation-agent.md`, `.agents/agents/asdd-implementation-agent.md`, `cli/agents/_runtime-template.md`, `.agents/agents/_runtime-template.md`, `cli/agents/README.md`, `README.md`, `.devin/agents/`, `.opencode/agents/`, `cli/test/install.sh`, `cli/test/install-lifecycle.test.mjs`, `cli/test/runtime-native-hooks.test.mjs` |
| TASK-007 Doctor instruction-shadow warning | REQ-007 | `cli/src/doctor.mjs`, `cli/test/runtime-native-hooks.test.mjs`, `cli/test/runtime-boot-dispatch.test.mjs` |

Order: TASK-001 → TASK-003 → TASK-002 and TASK-004 (the installers wire what the commands answer) → TASK-005 (added
when the Devin capture became possible) → TASK-006 and TASK-007 (independent).
