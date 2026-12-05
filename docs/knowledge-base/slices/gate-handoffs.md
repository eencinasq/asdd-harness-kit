# Slice notes: gate-handoffs — `handoffs` no longer turn a gate WARN (SP-014); QG-SPEC-08 error path n/a (SP-015)

**Author:** asdd-knowledge-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent; `asdd context` (slice + query pack), `asdd learn`, `asdd sync`, `asdd check`, git log, grep/sed/node reads of the working tree)
**Date:** 2026-12-05
**Phase:** knowledge (escalated slice, after QA session 016, PASSED)

Inputs: design.md (lite), manifest.json, sessions 001–016, spec-validation-report.md, spec-coverage-report.md,
`docs/agent-failure-log.md` (no entry for this slice), `docs/dissent-log.md` (no entries), `asdd learn` (71 patterns),
SP-001, SP-014, SP-015, SP-018, SP-019, SP-023.

## Outcome

- **SP-014** (with SP-017, SP-020, SP-021, SP-022, SP-024, all on control `cli/src/harness/sync-state.mjs`) and
  **SP-015** (QG-SPEC-08 error path n/a) are `applied` in 5ff3650. `deriveGates` copies a non-empty `handoffs` array to
  the gate and keeps the status on `concerns` only (`cli/src/harness/sync-state.mjs:229-240`).
- The SP-014 guidance line went in c5a6cee, right after QG-GATE-02 in `quality-gates.md` (inclusion auto;
  `.harness/steering/quality-gates.md:68`). This was TL option a: always-loaded steering had only 2–3 bytes of room
  under the `cli/test/guidance.test.mjs:114` cap (`< 36627`, measured 36624 B).
- Effect: the first sessions that used `handoffs`, validation 012 and QA 016, needed no TL override. The QA gate is PASS
  with three handoffs and empty `concerns`.
- DOM-001 is closed. The Session row of `docs/architecture/domain-model.md:11` now lists the optional `handoffs`
  attribute and says it does not affect the gate.

## Lessons

- **L-1: an always-loaded budget with about 3 bytes left blocks guidance edits.** A one-line rule could not go where
  the proposal named it (`session-loop.md`), so a TL decision was needed. Only the aggregate cap guards growth; there
  is no per-file check. A follow-up should free budget (trim always-loaded text) or record a decision on the cap before
  the next guidance proposal that targets an always-loaded file.
- **L-2: a lite slice that touches vendored code escalates on E1 scope spread.** The vendored `tools/*/src/harness/`
  copies and the installed `.harness/steering` copy push the scope across 3 top-level modules (`.harness`, `cli`,
  `tools`), even though those copies are mechanical. This adds to LP-a9dc05fe (`proposed`, SP-001 on
  `.harness/steering/asdd-lite.md`). Plan the escalation (capability.md and requirements.md) up front when the change
  sits in a vendored lib.
- **L-3: concerns vs. handoffs.** Implementation session 008 put a real cross-slice issue (DRIFT-02 on
  telemetry-phase2) in `concerns` and next steps in `handoffs`. The gate is WARN for the concern, not for the handoffs.
  This is the split SP-014 intends. Before the field existed, the same handoff text caused WARN gates and TL overrides.

## Open (not decided here)

- Implementation gate (session 008) is **WARN** on the DRIFT-02 concern and has no TL override (QG-DEC-09). This is
  left to the Tech Lead.
- Per-file byte check for always-loaded `session-loop.md`: handed off (the test lives in `cli/test/`, outside this
  agent's boundary).
- SP-018, SP-019, SP-023 stay `proposed`. They need eval results before the TL decides.

## Confidence watchdog (INFO, QG-DEC-10)

Validation confidence 0.85 (session 012). Uncertainty debt came from the requirements being backfilled after the code
(lite to escalated) and from the missing priorities (EARS-001, fixed in 8ada02f). No other phase recorded a score.

## Learning loop

`asdd learn`: 5 open patterns (LP-b05001e2, LP-eb7bb53b, LP-7cfcb3eb, LP-c5d0eb9a, LP-e19c5fd7). This slice contributed
to none of them. The patterns it contributed to are LP-a9dc05fe (`proposed`), LP-e9c4ddb0 (`rejected`), and LP-320d1f1f
(`watching`). QG-LEARN-04 holds and no new proposal is needed.
