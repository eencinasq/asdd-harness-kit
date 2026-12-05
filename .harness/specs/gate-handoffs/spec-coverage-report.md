# Spec Coverage Report: gate-handoffs

**Author:** asdd-qa-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent; `node cli/bin/asdd.mjs context|mutate|drift --requirements|knowledge trace|kit vendor --check|kit self --check|sync|check`, `node --test --test-timeout=60000` per file, `npm test`, `codegraph explore`, grep/sed)

Report version: 1
Requirements: REQ-001..REQ-006, all MUST (validation PASSED, session 012) | Design: lite design.md | Tasks: TASK-001..003 (tracker: passing)
Commit audited: `8ada02f` (clean tree)
Date: 2026-12-05

## Gate Decision

**BLOCKED.** QG-SPEC-05: MUST requirement coverage 4/6 = 66.7% (< 100%). QG-SPEC-06: MUST EARS criteria coverage
6/9 = 66.7% (< 100%). QG-SPEC-03/04: spec tests executed, 100% pass. QG-SPEC-07: no SHOULD (100% by QG-SPEC-02).
QG-SPEC-08: spec coverage 4/6 = 66.7% (WARN, subsumed by BLOCK). QG-DOM-06: no HIGH domain-placement finding.
Redirect: `asdd-implementation-agent` (UNCOV-001, UNCOV-002).

## Summary

| Metric | Target | Actual |
|---|---|---|
| Spec-related tests pass rate | 100% | 100% (sync-state 26/26, guidance 10/10, mutation-testing 4/4; pattern `gate-handoffs` 4/4) |
| `npm test` | exit 0 | exit 0; node --test 768/768 and 135/135, 0 fail |
| MUST requirement coverage | 100% | 4/6 (REQ-003 partial, REQ-005 none) |
| MUST EARS criteria coverage | 100% | 6/9 |
| SHOULD coverage | 95% | n/a (none; 100% by QG-SPEC-02) |
| Spec coverage (happy + error path) | 95% | 4/6 |
| Mutation (QG-SPEC-11) | - | `unconfigured` (INFO); no disable comments added |

## Requirement coverage

| REQ | Criterion | Test | Status | Error path |
|---|---|---|---|---|
| REQ-001 | PASS gate + `handoffs` copied in order | `cli/src/harness/sync-state.test.mjs:53` | covered | n/a (no error-behavior criterion): REQ-001 is an event-driven `When … shall` criterion |
| REQ-002 | concerns give WARN with or without handoffs | `sync-state.test.mjs:61` | covered | n/a (no error-behavior criterion): REQ-002 is `When … shall` |
| REQ-003 (a) | handoffs not in `concerns` nor status | `sync-state.test.mjs:53,61` (`concerns` deepEqual) | covered | n/a (no error-behavior criterion): REQ-003 is ubiquitous `shall not` / `keeps` |
| REQ-003 (b) | `phase_blocked`, `override`, `dissent` keep current behavior | `override` only: `sync-state.test.mjs:42`; `phase_blocked` and `dissent` branches of `deriveGates` (`sync-state.mjs:242-258`): no test | **UNCOV-002** | - |
| REQ-004 | no `handoffs` key when absent/empty/non-array | `sync-state.test.mjs:70` | covered | pinned (the `If … then` criterion, `sync-state.test.mjs:70`) |
| REQ-005 (a,b) | QG-SPEC-08 error-path rule in source and installed copy; 95% unchanged | none in the suite (only a grep in the feature's `verification`) | **UNCOV-001** | - |
| REQ-006 (a) | line right after QG-GATE-02 in both copies | `sync-state.test.mjs:82` | covered | n/a (no error-behavior criterion): REQ-006 is ubiquitous `shall state` |
| REQ-006 (b) | no always-loaded steering file grows | `cli/test/guidance.test.mjs:114` (total < 36627 B, measured 36624 B); changed file `quality-gates.md` is `inclusion: auto` | covered (see OBS-002) | - |

Source verified in the working tree: `deriveGates` at `cli/src/harness/sync-state.mjs:226-262`, handoffs line `:240`.
QG-SPEC-08 text identical at `cli/steering/quality-gates.exec.md:39` and `.harness/steering/quality-gates.exec.md:39`.
REQ-006 line identical at `cli/steering/quality-gates.md:68` and `.harness/steering/quality-gates.md:68`.
`kit vendor --check` OK (3 vendored `sync-state.mjs` match); `kit self --check` OK.

## Uncovered Detail

- **UNCOV-001 HIGH, REQ-005 (MUST).** No executed test asserts the amended QG-SPEC-08 text (clauses (a), (b), and the
  unchanged 95% threshold) in `cli/steering/quality-gates.exec.md` and its installed copy. The TASK-002 grep is a
  verification command, not a test in the suite, and does not check clause (a) or the threshold. Precedent for pinning
  gate text: `cli/test/mutation-testing.test.mjs:28` (QG-SPEC-11). Missing: happy path. Owner: asdd-implementation-agent.
- **UNCOV-002 MEDIUM, REQ-003 second sentence (MUST).** No test pins `deriveGates` for `phase_blocked` (BLOCK, concerns,
  no `handoffs` key) or `dissent` (WARN, note appended) sessions; only `override` is pinned (`sync-state.test.mjs:42`).
  Missing: happy path for the two branches, ideally with a `handoffs` field present. Owner: asdd-implementation-agent.

## Observations

- **OBS-001 LOW.** `asdd drift --slice gate-handoffs --requirements` reports 152 DRIFT-01 against base `main` for files of
  other slices on branch `feat/context-pack` (e.g. `tools/qa-studio/*`); no DRIFT-03/04 for this slice. Not this slice.
- **OBS-002 LOW.** REQ-006 (b) is pinned by an aggregate cap with 3 bytes of room, not per file; a growth of 1-2 bytes in
  one always-loaded file would pass. Acceptable for this slice; noted for the Knowledge phase.
- **Domain placement.** `Active findings: none` (`quality-gates.project.md:40`); changed code stays in the harness lib
  layer (`cli/src/harness/`) and portable steering, as `design.md` states; boundary gate `npm test` exit 0. No finding.
- **Defect review adjunct.** No `code-review-report.md` for this slice.
