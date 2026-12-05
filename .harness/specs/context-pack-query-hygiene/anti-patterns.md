# Anti-pattern report: context-pack-query-hygiene (capability CAP-004, requirements 1.0.0)

**Author:** asdd-discovery-agent
**Model/Tool:** claude-opus-5-5 (skill `anti-pattern-detection`)
**Date:** 2026-12-05
**Draft:** `.harness/specs/context-pack-query-hygiene/capability.md` (re-scored after PO answers Q1–Q5, CONVERGED
text); glossary: `glossary.md`

| # | Pattern | Severity | Occurrences | Unresolved |
|---|---|---|---|---|
| AP-1 | Solution masquerading as requirement | CRITICAL | 1 | 0 |
| AP-2 | Missing acceptance criteria | CRITICAL | 0 | 0 |
| AP-3 | Vague actor | HIGH | 0 | 0 |
| AP-4 | Undefined subjective term | HIGH | 0 | 0 |
| AP-5 | Missing trigger or event | MEDIUM | 0 | 0 |
| AP-6 | Non-testable outcome | HIGH | 0 | 0 |
| AP-7 | Mega-capability | CRITICAL | 0 | 0 |
| AP-8 | Passive voice hiding the actor | MEDIUM | 0 | 0 |

## Findings

- **AP-1, BEH-03, verdict: not a violation.** Quote: "set globs and directory listings resolve against the files
  tracked at the report's recorded commit plus the report's Pinned table, and each pack's estimated tokens come from
  the report's Per-pair file lists". Counter-case: this names an implementation. It does not hold as a violation: the
  intent itself states the behavior in these terms (Behavior 2, "set globs resolve against the recorded commit's
  tracked files, and pack outputs … are recorded in the report and reused by `--check`"), and the observable is
  `match: yes`. Mechanisms for BEH-01/BEH-02 (prefix vs skip, rank vs exclude) are left to Q1 and Spec/Design.
- **AP-2.** Capabilities carry no EARS criteria by template; each behavior states an observable result and numeric
  target (BEH-01 ≥ 7,000 tokens; BEH-03 `match: yes`, exit 0; BEH-04 ≥ 25%). Not a violation at capability level.
- **AP-3.** Actors are named (Knowledge agent, Pipeline agent, Kit maintainer, QA agent); "user" does not occur.
- **AP-4.** NFRs carry numbers (p95 ≤ 3,000 ms; ≤ 60 s per `--check`; byte-identical output).
- **AP-7.** 5 behaviors (BEH-05 now in scope, PO Q4), 5 entities: below the 10 FR / 7 entity limits. Two problems in
  one capability are A-1, PO-confirmed.
- **Re-score (PO answers).** BEH-01/02 now name the chosen mechanisms (skip-fit, rank below) as the PO's decision for a
  `context-pack` amendment; counter-case AP-1: they read as solutions. Not a violation: the observable results stay
  (≥ 7,000 tokens; no report chunk before a spec chunk of equal verdict), and the PO chose the contract-level behavior
  that `asdd context` output exposes; Design keeps the code mechanism.

Clean: BEH-01, BEH-02, BEH-03, BEH-04, BEH-05

Rule: QG-DIS-04 for the anti-pattern score (≥ 0.85); the phase gate is decided by QG-DIS-01 on confidence.

Discovery score (capability, history): 1.0

## Spec stage (requirements 1.0.0 and `context-pack` requirements 1.5.0 amendment)

**Author:** asdd-spec-agent
**Model/Tool:** claude-opus-5-5 (skill `anti-pattern-detection`)
**Date:** 2026-12-05
**Draft:** `.harness/specs/context-pack-query-hygiene/requirements.md` 1.0.0 (REQ-001…REQ-005);
`.harness/specs/context-pack/requirements.md` 1.5.0 (Definitions "Generated report item", "Cut order", "Dropped
summary"; REQ-008 AC1, AC2, AC4, AC5)

| # | Pattern | Severity | Occurrences | Unresolved |
|---|---|---|---|---|
| AP-1 | Solution masquerading as requirement | CRITICAL | 3 | 0 |
| AP-2 | Missing acceptance criteria | CRITICAL | 0 | 0 |
| AP-3 | Vague actor | HIGH | 0 | 0 |
| AP-4 | Undefined subjective term | HIGH | 1 | 0 |
| AP-5 | Missing trigger or event | MEDIUM | 0 | 0 |
| AP-6 | Non-testable outcome | HIGH | 0 | 0 |
| AP-7 | Mega-capability | CRITICAL | 1 | 0 |
| AP-8 | Passive voice hiding the actor | MEDIUM | 0 | 0 |

### Findings (Spec stage)

- **AP-1, `context-pack` REQ-008 AC1 (1.5.0), verdict: not a violation.** Quote: "visit the items once in cut order
  … keep an item when the complete output of the items kept so far plus that item … is within the budget". Counter-case:
  this is an algorithm. It does not hold: the criterion fixes which Pack items the output contains, which a Pipeline
  agent observes and REQ-010 needs to be deterministic; 1.4.0 AC1 ("longest prefix") was stated at the same level, and
  the PO chose this contract (Q1 d3). The code mechanism (`fitBudget` loop) stays with Design.
- **AP-1, REQ-003 AC1/AC2, verdict: not a violation.** Quote: "resolve each Set glob against the files tracked at the
  Recorded commit plus the paths of the Pinned table"; "take them from the report's Pack line". Counter-case: names
  inputs of an implementation. It does not hold: the PO decided the comparison inputs (Q4) and the capability states
  them (BEH-03, Discovery AP-1); the observable is `match: yes` and no working-tree-only file in the read set.
- **AP-1, REQ-003 AC8, verdict: not a violation.** Quote: "start `git` with an argument array and no shell". This is the
  capability's Security NFR, a constraint the problem names, not a design choice of this Spec.
- **AP-4, REQ-001 AC5, verdict: not a violation.** "warm" is defined in the same sentence (one unmeasured run first).
- **AP-7, REQ-003, verdict: resolved.** The draft had 9 criteria; the 60 s bound moved to REQ-005 AC4 (covers every
  `--check` run), leaving 8. 5 requirements, 5 entity groups: below the limits.
- **AP-2, AP-5.** Every criterion is EARS (When / If / While); no ubiquitous criterion without a trigger.
- **AP-3.** Actors: Knowledge agent, Pipeline agent, Kit maintainer, QA agent (domain model and capability Actors).
- **AP-6.** Each outcome is a printed value, a count, an exit status, or a `git` command result.
- **Not anti-patterns (uncertainty, for the PO):** REQ-003 AC4 is derived (SQ-2); the report rule's verdict and mode
  scope (SQ-1); new terms awaiting the Domain agent.

Clean: REQ-001, REQ-002, REQ-004, REQ-005; REQ-003 after the AP-7 fix; `context-pack` REQ-008 (1.5.0)

Rule: QG-SPC-02 (anti-pattern score ≥ 0.70, no unresolved CRITICAL); phase gate QG-SPC-01/04 on confidence.

Spec 1.0.0 score (history): 1.0

## Spec stage re-run (requirements 1.0.1 and `context-pack` 1.5.1 errata, 2026-12-05)

**Author:** asdd-spec-agent · **Model/Tool:** claude-opus-5-5 (skill `anti-pattern-detection`)

| # | Pattern | Severity | Occurrences | Unresolved |
|---|---|---|---|---|
| AP-1 | Solution masquerading as requirement | CRITICAL | 1 | 0 |
| AP-2 | Missing acceptance criteria | CRITICAL | 0 | 0 |
| AP-3 | Vague actor | HIGH | 0 | 0 |
| AP-4 | Undefined subjective term | HIGH | 0 | 0 |
| AP-5 | Missing trigger or event | MEDIUM | 0 | 0 |
| AP-6 | Non-testable outcome | HIGH | 0 | 0 |
| AP-7 | Mega-capability | CRITICAL | 1 | 0 |
| AP-8 | Passive voice hiding the actor | MEDIUM | 0 | 0 |

- **AP-1, `context-pack` REQ-008 AC6 (1.5.1), verdict: not a violation.** Quote: "print the kept Pack items in cut
  order of the run's mode". Counter-case: it describes rendering. It does not hold: the order is observable output and
  REQ-010 byte-identity depends on it (validation AMB-003).
- **AP-7, REQ-003, verdict: not a violation.** REQ-003 has 9 criteria again after the EARS-001 split (AC5/AC6). AP-7
  counts criteria of a capability; CAP-004 has 5 behaviors and 5 requirements. The 1.0.0 trim (60 s bound in REQ-005
  AC4) stays.
- **AP-5.** The new and changed criteria use When / If; the A-3 escalation is a process note, not an AC (EARS-001).
- **AP-6.** REQ-003 AC4 and REQ-004 AC1/AC2 now name printed values and exit status (AMB-001, AMB-002).
- Other patterns: unchanged from the 1.0.0 run; changed text adds no actor, subjective term, or passive voice.

Clean: REQ-001, REQ-002, REQ-003, REQ-004, REQ-005; `context-pack` REQ-008 (1.5.1)

Rule: QG-SPC-02 (anti-pattern score ≥ 0.70, no unresolved CRITICAL).

Score: 1.0
