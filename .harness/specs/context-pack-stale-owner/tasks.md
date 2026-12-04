# context-pack-stale-owner — Tasks (lite, single wave)

**Author:** asdd-lite-agent
**Model/Tool:** claude-opus-5-5
**Date:** 2026-12-03

## TASK-001 — Stale owners in evaluateVerdicts (REQ-002, REQ-004)

- **Description:** every `stale` item of `evaluateVerdicts` carries `stale_from`, the sorted ids of the stale owners
  (file, Feature, Requirement, AC / spec section, symbol); non-`stale` items carry none; verdicts and labels unchanged;
  still pure and idempotent.
- **Files:** `cli/src/harness/context-pack.mjs`, `cli/src/harness/context-pack.test.mjs`
- **Verification:** `node --test --test-name-pattern="context-pack-stale-owner TASK-001" cli/src/harness/context-pack.test.mjs`;
  `node --test cli/src/harness/context-pack.test.mjs`

## TASK-002 — Render stale owners, bounded, inside the budget (REQ-001, REQ-003, REQ-005)

- **Description:** text ` stale from …[ (+m more)]` before ` parents`; JSON `stale_from` / `stale_from_count` after
  `parents`; at most `STALE_OWNER_LIMIT` (20) ids; fitBudget keeps size = ceil(bytes/4) ≤ budget with owners present.
- **Files:** `cli/src/harness/context-pack.mjs`, `cli/src/harness/context-pack.test.mjs`
- **Verification:** `node --test --test-name-pattern="context-pack-stale-owner TASK-002" cli/src/harness/context-pack.test.mjs`;
  `node --test cli/src/harness/context-pack.test.mjs`; `node cli/src/harness/context-pack.mjs context-pack` (real repo,
  `[stale]` lines name owners); `npm test`
