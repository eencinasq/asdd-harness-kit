# gate-handoffs — Spec Validation Report

**Author:** asdd-validation-agent
**Model/Tool:** claude-opus-5-5

| Field | Value |
|---|---|
| Report version | 1.0 |
| Date | 2026-12-05 |
| Requirements validated | `requirements.md` REQ-001..REQ-006 (backfilled on escalation from lite, no version field) |
| Slice | gate-handoffs (escalated, E1; phase `qa`) |
| Risk assessment | LOW. The change is already implemented and tested. Validation runs after implementation. |
| Validation confidence score | 0.85 |
| Uncertainty factors | (1) The requirements have no MUST/SHOULD/COULD priority, so this report treats all six as MUST. (2) The manifest has no `spec` gate. The lite `discovery` gate (PASS) covers the spec, so the QG-DEC-09 predecessor is inferred. (3) The requirements were backfilled after the code was written, so they may describe the code rather than an independent intent. |
| Auto-approval eligible | Yes (no BLOCKING or HIGH finding) |
| Counts | BLOCKING 0, HIGH 0, MEDIUM 2, LOW 4 |

## Gate Decision

**PASSED** (QG-VAL-04): no BLOCKING or HIGH finding, and confidence 0.85 ≥ 0.75.

## Summary

REQ-001..REQ-006 match the accepted SP-014 and SP-015 proposals and the TL decision of 2026-12-05 (option a), and the
working tree matches them. The only gaps are a missing priority field, a Session row in the domain model that does not
list `handoffs` yet, and some baseline and convention wording.

## Section 1: Ambiguity Detection

- **AMB-001 (LOW). REQ-003:** "A `phase_blocked`, `override` or `dissent` session keeps its current behavior." The
  phrase "current behavior" has no fixed baseline. The baseline in effect is `cli/src/harness/sync-state.mjs:242-257` at
  5ff3650. **Correction:** cite that baseline, or say "unchanged from before SP-014".
- **AMB-002 (LOW). REQ-006:** "No always-loaded steering file shall grow." The measure and baseline are not named.
  **Correction:** name the always-loaded total of 36624 B, measured by `cli/test/guidance.test.mjs`, as the baseline.

## Section 2: Duplicate Requirements

None. REQ-003's first sentence partly restates REQ-001 and REQ-002, but from the `concerns` side. It is not a duplicate.

## Section 3: Missing Domain Model Definitions

- **DOM-001 (MEDIUM).** REQ-001 adds a `handoffs` attribute to `phase_completed` sessions and to `gates[phase]`. The
  Session row in `docs/architecture/domain-model.md:11` lists `concerns` and `context_refs` but not `handoffs`. Gate state
  (Value Objects) does not say that only `concerns` decide WARN. **Correction (Knowledge phase):** add to the Session row
  "`handoffs` (optional, `phase_completed`; next-step items owned by a later phase or agent; listed on the gate, never
  WARN)". This is not a new term, and design.md "Domain impact" already hands it off.

## Section 4: Conflicting Requirements

- **CON-001 (LOW). REQ-006 vs. intent.md item 2:** intent.md says "One line in `cli/steering/session-loop.md`", while
  REQ-006 places the line after QG-GATE-02 in `cli/steering/quality-gates.md`. The TL decision (option a) resolves this.
  It is recorded in SP-014 "Decision" and in session 011, but intent.md was not amended. **Correction:** add a note to
  intent.md pointing to the TL decision, or leave it as is. The decision record already wins.

## Section 5: Undefined Actors or Behaviors

None. The actors (pipeline agents, QA agent, Tech Lead) are named in capability.md.

## Section 6: EARS Format Violations

- **EARS-001 (MEDIUM). REQ-001..REQ-006:** no requirement has a priority, but the Requirement entity requires
  `priority` (MUST/SHOULD/COULD), and QG-VAL-01 and QG-VAL-02 depend on it. **Correction:** mark REQ-001..REQ-006 MUST.
  intent.md "Done when" requires all of them.
- **EARS-002 (LOW). REQ-003, second sentence:** this is a constraint with no EARS pattern. **Correction:** "When a
  `phase_blocked`, `override` or `dissent` session is processed, `deriveGates` shall derive the gate as it did before
  SP-014."

## Section 7: Non-Functional Requirement Quality

There is no performance or security NFR. REQ-006's budget constraint is covered by AMB-002.

## Section 8: Traceability Gaps

- **TRC-001 (LOW). REQ-001 vs. intent.md and SP-014 "Change":** both sources say "each entry names the owning phase or
  agent and the item", but no requirement pins that entry shape, and `deriveGates` copies entries verbatim
  (`sync-state.mjs:240`). **Correction:** state in REQ-001 that the shape is a convention and is not validated (this is
  current behavior), or add a SHOULD requirement for the `<owner>: <item>` form.
- Coverage of the requirements:
  - REQ-001..REQ-004 are covered by TASK-001 and `cli/src/harness/sync-state.test.mjs:53,61,70`. The code is at
    `sync-state.mjs:229-241`.
  - REQ-005 is covered by TASK-002. QG-SPEC-08 is identical in `cli/steering/quality-gates.exec.md:39` and
    `.harness/steering/quality-gates.exec.md:39`.
  - REQ-006 is covered by TASK-003. The line is at `cli/steering/quality-gates.md:68`, and the installed copy is
    identical.
  - `asdd knowledge trace req:gate-handoffs:REQ-001` resolves.

## Section 9: Risk Assessment Details

- **RSK-001 (LOW).** Validation runs after implementation because the slice was escalated from lite. A
  `phase_completed: validation` would move the derived phase back from `qa` (`derivePhase`, `sync-state.mjs:95-103`), so
  this run is recorded as a `checkpoint`.
- **RSK-002 (LOW).** DRIFT-02 on telemetry-phase2 TASK-002 (implementation gate
  concern) is outside this slice. It is not a requirements defect.

## Section 10: Prior Finding Resolution Check

No prior validation report exists. Nothing to re-check (QG-VAL-05 does not apply).

## Section 11: Agile Governance Recommendation

- **Model:** lightweight. The Tech Lead acknowledges MEDIUM findings at QA sign-off, and no override is needed for this
  gate.
- **Rationale:** these are accepted proposals with tests in place. The findings are about documentation quality.
- **SLA:** apply EARS-001 and DOM-001 before Knowledge closes the slice.
