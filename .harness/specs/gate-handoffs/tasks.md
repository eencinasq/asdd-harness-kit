# gate-handoffs — Tasks (lite, single wave)

**Author:** asdd-lite-agent
**Model/Tool:** claude-opus-5-5
**Date:** 2026-12-05

## TASK-001 — `handoffs` on phase_completed gates (REQ-001..REQ-004)

- **Description:** `deriveGates` copies a non-empty `handoffs` array of a `phase_completed` session to
  `gates[phase].handoffs`. The status stays PASS unless `concerns` is non-empty, and there is no key when the array
  is absent or empty. Vendored copies are refreshed with `asdd kit vendor`.
- **Files:** `cli/src/harness/sync-state.mjs`, `cli/src/harness/sync-state.test.mjs`,
  `tools/jev-gate/src/harness/sync-state.mjs`, `tools/knowledge/src/harness/sync-state.mjs`,
  `tools/spec-drift/src/harness/sync-state.mjs`
- **Verification:** `node --test --test-timeout=60000 --test-name-pattern="gate-handoffs" cli/src/harness/sync-state.test.mjs`;
  `node --test --test-timeout=60000 cli/src/harness/sync-state.test.mjs`; `node cli/bin/asdd.mjs kit vendor --check`

## TASK-002 — QG-SPEC-08 error-path coverage (REQ-005)

- **Description:** amend QG-SPEC-08 in `cli/steering/quality-gates.exec.md` as SP-015 specifies, then refresh the
  installed copy with `asdd kit self`.
- **Files:** `cli/steering/quality-gates.exec.md`, `.harness/steering/quality-gates.exec.md`
- **Verification:** `grep -c "error path: n/a (no error-behavior criterion)" cli/steering/quality-gates.exec.md .harness/steering/quality-gates.exec.md`
  (1 each); `node cli/bin/asdd.mjs kit self --check`; `node --test --test-timeout=60000 cli/test/guidance.test.mjs`

## TASK-003 — Handoffs guidance line after QG-GATE-02 (REQ-006; TL decision 2026-12-05, option a)

- **Description:** add one line right after QG-GATE-02 in `cli/steering/quality-gates.md` (`inclusion: auto`). It
  says that a next-step item owned by a later phase or agent goes in `handoffs`, never in `concerns`. Refresh the
  installed copy with `asdd kit self`. The always-loaded size stays unchanged. This replaces the SP-014
  `session-loop.md` line, which would have exceeded the always-loaded cap.
- **Files:** `cli/steering/quality-gates.md`, `.harness/steering/quality-gates.md`, `cli/src/harness/sync-state.test.mjs`
- **Verification:** `node --test --test-timeout=60000 --test-name-pattern="gate-handoffs" cli/src/harness/sync-state.test.mjs`;
  `node cli/bin/asdd.mjs kit self --check`; `node --test --test-timeout=60000 cli/test/guidance.test.mjs`

## TASK-004 — QA coverage tests (UNCOV-001 REQ-005, UNCOV-002 REQ-003, OBS-002 REQ-006 b)

- **Description:** add tests only; behavior does not change.
  - Pin the QG-SPEC-08 text in both copies: clause (a), clause (b), and the unchanged 95% threshold.
  - Pin `deriveGates` `phase_blocked` and `dissent` with a `handoffs` field present: the gate is unchanged and
    handoffs are not concerns.
  - Pin per file that `quality-gates.md` is `inclusion: auto` and that `session-loop.md` carries no `handoffs` line.
  - The behavior already exists, so each test is shown to fail on a temporary mutation (text or branch), then
    reverted.
- **Files:** `cli/src/harness/sync-state.test.mjs`
- **Verification:** `node --test --test-timeout=60000 --test-name-pattern="gate-handoffs" cli/src/harness/sync-state.test.mjs`;
  `node --test --test-timeout=60000 cli/src/harness/sync-state.test.mjs`
