# Spec Coverage Report: gate-handoffs

**Author:** asdd-qa-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent; `node cli/bin/asdd.mjs context|mutate|drift --requirements|knowledge trace|kit vendor --check|kit self --check|sync|check`, `node --test --test-timeout=60000` per file, `npm test`, `codegraph explore`, grep/sed)

Report version: 2 (QA re-run after TASK-004; run 1 BLOCKED, summarized under Prior findings)
Requirements: REQ-001..REQ-006, all MUST (validation PASSED, session 012) | Design: lite design.md | Tasks: TASK-001..004 (tracker: passing)
Commit audited: `455dafb` (clean tree)
Date: 2026-12-05

## Gate Decision

**PASSED** (run 2). QG-SPEC-03/04: spec tests executed, 100% pass. QG-SPEC-05: MUST requirement coverage 6/6 = 100%.
QG-SPEC-06: MUST EARS criteria coverage 9/9 = 100%. QG-SPEC-07: no SHOULD (100% by QG-SPEC-02). QG-SPEC-08: spec
coverage 6/6 = 100% (error path pinned for REQ-004; `n/a` cited for the others, per SP-015). QG-SPEC-11: mutation
`unconfigured` (INFO). QG-DOM-06: no HIGH domain-placement finding.

## Summary

| Metric | Target | Actual |
|---|---|---|
| Spec-related tests pass rate | 100% | 100% (sync-state 29/29, guidance 10/10, mutation-testing 4/4; pattern `gate-handoffs` 7/7) |
| `npm test` | exit 0 | exit 0; node --test 771/771 and 135/135, 0 fail |
| MUST requirement coverage | 100% | 6/6 |
| MUST EARS criteria coverage | 100% | 9/9 |
| SHOULD coverage | 95% | n/a (none; 100% by QG-SPEC-02) |
| Spec coverage (happy + error path) | 95% | 6/6 |
| Mutation (QG-SPEC-11) | - | `unconfigured` (INFO); no disable comments added |

## Requirement coverage

| REQ | Criterion | Test (`cli/src/harness/sync-state.test.mjs` unless noted) | Status | Error path |
|---|---|---|---|---|
| REQ-001 | PASS gate + `handoffs` copied in order | `:53` | covered | n/a (no error-behavior criterion): REQ-001 is an event-driven `When … shall` criterion |
| REQ-002 | concerns give WARN with or without handoffs | `:61` | covered | n/a (no error-behavior criterion): REQ-002 is `When … shall` |
| REQ-003 (a) | handoffs not in `concerns` nor status | `:53`, `:61`, `:92` | covered | n/a (no error-behavior criterion): REQ-003 is ubiquitous `shall not` / `keeps` |
| REQ-003 (b) | `phase_blocked`, `override`, `dissent` keep current behavior | `:42` (override), `:92` (phase_blocked and dissent, exact gate objects, `handoffs` present) | covered | - |
| REQ-004 | no `handoffs` key when absent/empty/non-array | `:70` | covered | pinned (the `If … then` criterion, `:70`) |
| REQ-005 | QG-SPEC-08 clauses (a), (b), 95% threshold, both copies | `:110` | covered | n/a (no error-behavior criterion): REQ-005 is ubiquitous `shall count` |
| REQ-006 (a) | line right after QG-GATE-02, both copies | `:82` | covered | n/a (no error-behavior criterion): REQ-006 is ubiquitous `shall state` |
| REQ-006 (b) | no always-loaded steering file grows | `:121` (`quality-gates.md` is `inclusion: auto`; `session-loop.md` has no `handoffs` line, both copies) + `cli/test/guidance.test.mjs:114` (total < 36627 B) | covered | - |

Test quality: the new tests assert exact gate objects (`deepEqual`) and exact rule text; they would fail if the branch or
text changed (TASK-004 recorded 7 RED mutations). None mocks `deriveGates` or asserts private state.

Source verified in the working tree: `deriveGates` at `cli/src/harness/sync-state.mjs:226-262`, handoffs line `:240`.
QG-SPEC-08 identical at `quality-gates.exec.md:39` in `cli/steering/` and `.harness/steering/`; REQ-006 line identical at
`quality-gates.md:68` in both. `kit vendor --check` OK; `kit self --check` OK. TASK-004 changed only
`cli/src/harness/sync-state.test.mjs` under `cli/` and `tools/`.

## Prior findings (run 1, commit `8ada02f`)

| ID | Severity | Requirement | Run 2 status | Evidence |
|---|---|---|---|---|
| UNCOV-001 | HIGH | REQ-005 | RESOLVED | `sync-state.test.mjs:110` asserts clauses (a), (b) and 95% in both copies |
| UNCOV-002 | MEDIUM | REQ-003 (b) | RESOLVED | `sync-state.test.mjs:92` pins phase_blocked and dissent with `handoffs` present |
| OBS-001 | LOW | - | OPEN (not this slice) | `drift --requirements`: DRIFT-01 on other slices' files vs `main`; no DRIFT-02..04 for this slice |
| OBS-002 | LOW | REQ-006 (b) | RESOLVED for this slice | `sync-state.test.mjs:121` per file; a per-file byte check of `session-loop.md` stays a handoff |

## Observations

- **Domain placement.** `Active findings: none` (`quality-gates.project.md:40`); changes stay in the harness lib layer
  (`cli/src/harness/`) and portable steering, as `design.md` states; boundary gate `npm test` exit 0. No finding.
- **Defect review adjunct.** No `code-review-report.md` for this slice.
