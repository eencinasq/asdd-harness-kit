# Anti-pattern findings: context-pack-adoption

**Author:** asdd-spec-agent
**Model/Tool:** claude-opus-5-5 (skill `anti-pattern-detection`)
**Date:** 2026-12-04 (Spec amendment during QA, re-run on 1.3.2 after QA F-01 (a + c) and Q-D3; replaces the earlier Spec runs and
the Discovery run, summarized at the end)

Draft: `requirements.md` 1.3.2 (REQ-001…REQ-006; changed in 1.3.2: REQ-001 AC6, REQ-005 AC3, Definitions "Reference
reads" and "Phase input", Appendix A rule 10 and knowledge row. Changed in 1.3.1: REQ-001 AC5–AC6, REQ-005 AC1, AC2, AC8,
REQ-006 Description, Actor, AC1, AC2, AC4, new AC5, SM-1, header factor (3). Changed in 1.3.0: REQ-006 Description, AC1–AC3, Traceability;
Definitions "Kept reads"/"After set"; Appendix A rule 8; scope header; Coverage. 1.2.0 changes judged in the previous
run are kept below). Glossary: `glossary.md`,
`docs/architecture/domain-model.md`.

| Pattern | Severity | Occurrences | Unresolved |
|---|---|---|---|
| AP-1 Solution masquerading as requirement | CRITICAL | 0 | 0 |
| AP-2 Missing acceptance criteria | CRITICAL | 0 | 0 |
| AP-3 Vague actor | HIGH | 0 | 0 |
| AP-4 Undefined subjective term | HIGH | 0 | 0 |
| AP-5 Missing trigger or event | MEDIUM | 0 | 0 |
| AP-6 Non-testable outcome | HIGH | 0 | 0 |
| AP-7 Mega-capability | CRITICAL | 0 | 0 |
| AP-8 Passive voice hiding the actor | MEDIUM | 0 | 0 |

Clean: REQ-001, REQ-002, REQ-003, REQ-004, REQ-005, REQ-006

## Findings

None unresolved. Occurrences fixed in this pass (each from the validation report, run 1):

- **AP-4, REQ-006 "the files the pre-adoption profile reads at boot" (AMB-001):** defined by "Before set" and
  Appendix A (rules and per-profile list, PO Q-V2).
- **AP-4, REQ-001 "exits 2" / degraded pack (AMB-002):** any status other than 0 or a `degraded:` line (Q-V1), with
  "Degraded pack" defined against `context-pack.mjs:832`.
- **AP-6, REQ-005 AC5 "95% of the usage spans" (AMB-003, EARS-001):** the unit is now runs, attributed by their last
  usage span; the AC names the QA agent and a fixture; the live 95% is SM-1 with an owner and a place (TRC-002).
- **AP-3, REQ-001 AC4 / REQ-003 AC3 for query-mode profiles (ACT-001):** the output each query-mode agent writes is
  named; `context_refs` is limited to the 11 slice-mode profiles.
- **AP-6, REQ-005 on hosts without usage (ACT-002):** limited to usage-exposing hosts; the Cursor/Devin result stated.
- **AP-8 / AP-3, REQ-006 "the report" (TRC-002):** named artifact (`measurement.md`) and actor (QA agent); post-ship
  values owned by the Tech Lead.

## Matches judged not a violation

- **AP-1, REQ-005 AC3 "the failure outcomes F1…F6 of `design.md` §3.3" (1.3.2):** counter-case: a requirement that
  cites a design section borrows a design choice. It holds as not a violation: the PO/TL pinned that reading (Q-D3,
  CON-004) to make "cannot be determined" decidable; the outcomes are observable conditions (missing transcript,
  module failure, more than one slice), not a mechanism.
- **AP-4, "Phase input" for the Knowledge agent (1.3.2):** named files (`registry.json`, `.harness/specs/*/design.md`),
  Appendix A rule 10; decidable for REQ-001 AC3 and REQ-006.
- **AP-8, REQ-001 AC6 (1.3.2):** the garbled 1.3.1 wording is replaced by an active sentence with the actor named.

- **AP-3, REQ-006 (1.3.1):** actors now match their profiles' boundaries: Implementation agent builds the tool and
  writes `measurement.md`; the QA agent re-runs it and writes only `spec-coverage-report.md` (ACT-003, Q-V7 a).
- **AP-6, REQ-005 AC1 "may write them as null in spans emitted before that append" (1.3.1):** a permission, not a
  vague outcome; the testable rule is the at-or-after part, which AC8 checks on a fixture (AMB-009, Q-V8).
- **AP-4, REQ-001 AC5–AC6 "the reference reads its profile lists as replaced" (1.3.1):** defined by AC7 and
  Definitions "Reference reads"; no commit lookup needed in an Installed project (AMB-010).

- **AP-1, REQ-001 `asdd context` and the `degraded:` line, REQ-004 "validator" and `project.json` values
  `info|warn|fail`, REQ-005 "Verify-on-Stop", REQ-006 `measurement.md`:** existing components or the report the
  validation asked to name; each requirement states the observable result. The BEH-05 signal stays in Design.
  Counter-case for `measurement.md`: a file path is a design choice. It holds as not a violation: TRC-002 requires a
  named artifact so QA can verify the criterion inside this slice.
- **AP-6, REQ-003 AC1 "the node ids the agent relied on":** the observable part (non-empty array of citable node ids
  that resolve, REQ-004) is testable; "relied on" states intent as accepted in BEH-03.
- **AP-6, REQ-006 AC2 "no regression" (1.3.0):** observable (after sum ≤ before sum over a resolved, recorded file
  list). Counter-case: a gate this weak barely tests value. It holds as not a violation: the outcome is testable, and
  the PO moved the reduction target to `context-pack-boot-scope` (Q-V5 c); Changelog states the threshold is the
  PO's decision (Q-V6, 1.3.1).
- **AP-4, "Kept reads" (1.3.0):** defined as the before set minus the reference reads, both of which are defined.
- **AP-8, "When the slice ships, X shall contain …":** the subject is the file whose content is checked.
- **AP-7:** 6 requirements; at most 8 criteria each (REQ-001, REQ-004, REQ-005 have 8); ≤ 7 entities each.

## Spec assumptions

All PO/TL decisions closed (Q-S1…Q-S3, Q-V1…Q-V8, F-01 a + c, Q-D3). No `PENDING_DEFINITION` or `ASSUMPTION`
marker in `requirements.md` 1.3.2.

## History

- Spec 1.3.1 (2026-11-29): score 1.0; validation run 2 (CON-003, ACT-003, AMB-009, AMB-010, TRC-003).
- Spec 1.3.0 (2026-11-29): score 1.0; Q-V5 (b)/(c) applied.
- Spec 1.2.0 (2026-11-29): score 1.0; validation run 1 findings fixed (AMB-001…TRC-002).
- Spec 1.0.0/1.1.0 (2026-11-29): score 1.0; AP-4 "related specs" and AP-6 after-side count fixed by Q-S1.
- Discovery (2026-11-29): 0.75, then 1.0 after Q1–Q5 (F-1 AP-6 BEH-06, F-2 AP-4 BEH-01).

Score: 1.0
