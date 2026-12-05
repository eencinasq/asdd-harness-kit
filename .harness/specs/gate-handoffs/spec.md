# gate-handoffs — Spec (lite)

**Author:** asdd-lite-agent
**Model/Tool:** claude-opus-5-5
**Date:** 2026-12-05

## Intent

Apply the steering proposals the Tech Lead accepted on 2026-12-05. SP-014 (with SP-017, SP-020, SP-021, SP-022 and
SP-024, same root cause): `deriveGates` (`cli/src/harness/sync-state.mjs:226`) turns any non-empty `concerns` of a
`phase_completed` session into a WARN gate (`:231-233`). Agents put next-phase handoffs in `concerns`, so those WARNs
need Tech Lead overrides without any defect behind them. A separate optional `handoffs` array lets an agent record
handoffs without a WARN. SP-015: QG-SPEC-08 counts a requirement with no error-behavior criterion as error-path covered
when the coverage report says so and cites the criteria.

## Requirements

- **REQ-001.** When a `phase_completed` session carries a non-empty `handoffs` array and no `concerns`, `deriveGates`
  shall set that phase's gate to `PASS` and copy the entries to `gates[phase].handoffs`, in order.
- **REQ-002.** When a `phase_completed` session carries a non-empty `concerns` array, `deriveGates` shall set that
  phase's gate to `WARN`, with or without `handoffs`.
- **REQ-003.** `deriveGates` shall not add `handoffs` entries to `gates[phase].concerns` or use them in the gate
  status. A `phase_blocked`, `override` or `dissent` session keeps its current behavior.
- **REQ-004.** If a `phase_completed` session has no `handoffs` field, or `handoffs` is not a non-empty array, then
  `deriveGates` shall write no `handoffs` key on the gate, so manifests of existing slices are regenerated unchanged.
- **REQ-005.** QG-SPEC-08 in `cli/steering/quality-gates.exec.md` and its installed copy shall count a requirement as
  error-path covered when (a) a test pins one of its error-behavior (`If … then …`) criteria, or (b) none of its
  criteria is an error-behavior criterion and the coverage report states `error path: n/a (no error-behavior
  criterion)` citing the criteria. The 95% threshold is unchanged.
- **REQ-006.** `cli/steering/quality-gates.md` and its installed copy shall state, right after QG-GATE-02, that a
  next-step item owned by a later phase or agent goes in the session's `handoffs` array, never in `concerns`, and that
  `handoffs` do not make the gate WARN. No always-loaded steering file shall grow. This was decided by the TL on
  2026-12-05 (option a) and replaces the `session-loop.md` line.

## Scope

- **In:** `cli/src/harness/sync-state.mjs` (`deriveGates`) and its vendored copies under `tools/*/src/harness/`
  (only through `asdd kit vendor`); `cli/src/harness/sync-state.test.mjs`; `cli/steering/quality-gates.exec.md` and
  `.harness/steering/quality-gates.exec.md` (through `asdd kit self`); `cli/steering/quality-gates.md` and its
  installed copy, for REQ-006 (TL decision 2026-12-05).
- **Out:** the `cli/steering/session-loop.md` line. `session-loop.md` is `inclusion: always`. The kit measures 36,624
  always-loaded bytes, and `cli/test/guidance.test.mjs:114` requires fewer than 36,627, so there are 2 bytes of room.
  The line goes back to the Tech Lead as a handoff. Also out: agent profile text, `validators/manifest.mjs` type
  checking of `handoffs`, `validators/phase-chain.mjs` (it already reads `concerns` only), keeping `acknowledged_by`
  across re-runs (SP-014 "Out of this change"), `docs/architecture/domain-model.md`, and the proposal files' status.

## Domain placement

- Concepts: **Session** (new optional attribute `handoffs` on `phase_completed`) and **Gate state** (PASS/WARN/BLOCK
  derivation, QG-GATE-02). Layer: harness lib `cli/src/harness/` (generated-state derivation). Gate rule text:
  `cli/steering/quality-gates.exec.md`. Concrete artifacts specified: `deriveGates` and the QG-SPEC-08 line. No new
  module, no new domain term.

## Assumptions

- Each `handoffs` entry is free text that names the owning phase or agent and the item, as `concerns` entries are.
  `deriveGates` copies the entries without validating them.
- `validators/phase-chain.mjs:57-58` already gives WARN only for `concerns`, so a handoffs-only completion is PASS
  there too. No change is needed.
- Applying the proposals (`status: applied`, `applied_commit`) is done by the main session after the commit.
