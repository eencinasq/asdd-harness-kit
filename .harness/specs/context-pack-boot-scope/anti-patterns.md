# context-pack-boot-scope — Anti-pattern report

**Author:** asdd-spec-agent (Spec stage); Discovery stage by asdd-discovery-agent
**Model/Tool:** claude-opus-5-5 (skill `anti-pattern-detection`)
**Date:** 2026-12-04
Draft: `.harness/specs/context-pack-boot-scope/requirements.md` 1.0.1 (REQ-001…REQ-005, Appendix A); first run on 1.0.0. Glossary: `glossary.md`.

| # | Pattern | Occurrences | Unresolved |
|---|---------|---:|---:|
| AP-1 | Solution masquerading as requirement | 3 | 0 |
| AP-2 | Missing acceptance criteria | 0 | 0 |
| AP-3 | Vague actor | 0 | 0 |
| AP-4 | Undefined subjective term | 0 | 0 |
| AP-5 | Missing trigger or event | 0 | 0 |
| AP-6 | Non-testable outcome | 3 | 0 |
| AP-7 | Mega-capability | 0 | 0 |
| AP-8 | Passive voice hiding the actor | 0 | 0 |

## Findings (Spec stage)

- **AP-1 (CRITICAL) — not a violation.** REQ-005 names `--slice context-pack-boot-scope`; REQ-002 names the query
  string `design decision ADR <slice-id>`. Counter-case: both fix an implementation choice. Why it does not hold: they
  are the public CLI contract of an existing kit command and the profile text the capability asks Spec to word
  ("For Spec" items 1 and 2), and they are what QA and the profile must state verbatim. Internal structure (method
  table, where the 28% value lives) stays in Notes for Design (D-2). Fix: none.
- **AP-6 (HIGH) — resolved.** Draft REQ-003 AC1 read "`git diff <slice-base>..HEAD`" (no fixed base). Fix applied:
  `git diff main...HEAD` on the slice branch.
- **AP-4:** "narrower" (title) is measured by REQ-005 (≥ 28% total actual reduction, PO Q1 a); no subjective term in
  any criterion.
- **AP-5:** every criterion has a When / If / While trigger; REQ-004 AC4 is state-driven (While the slice is in
  progress).
- **AP-7:** 5 requirements; at most 7 criteria (REQ-005); domain entities per REQ ≤ 7.
- **AP-8:** actors named (Pipeline agent, Knowledge agent, the tool, the command, the Implementation agent).

Clean: REQ-001, REQ-002, REQ-003, REQ-004, REQ-005

## Findings (Spec stage, 1.0.1 re-run, 2026-12-04)

- **AP-1 (CRITICAL) — not a violation.** REQ-001 AC1 quotes the Inputs-row selection rule. Counter-case: it fixes
  profile wording. Why it does not hold: the profile text is the deliverable of BEH-01 and the validator asked for the
  form to be stated (AMB-002); the rule stays generic, Appendix A pins its result. Fix: none.
- **AP-6 (HIGH) — resolved.** 1.0.0 REQ-003 AC1 (`git diff main...HEAD`) never printed nothing on this branch
  (validation AMB-004). Fix applied: fixed base `63f08c8..HEAD`, outcome "prints nothing".
- **AP-6 (HIGH) — resolved.** 1.0.0 REQ-002 AC2 "shall read on demand" had no testable trigger (AMB-003). Fix applied:
  permission bound to a Pack item id `spec:<other-slice-id>:design[#…]` (PO Q-V1).
- **AP-6 (MEDIUM) — resolved.** 1.0.0 REQ-001 AC1 "steering files its other Inputs rows name" gave two possible after
  sets (AMB-001). Fix applied: Appendix A enumerates the 7 rows.
- **AP-5:** REQ-004 AC4 moved from state-driven "While the slice is in progress" to "When the slice ships" with a
  measurable byte comparison; every criterion keeps a When / If trigger.
- **AP-4:** "narrower" is measured by REQ-005 (≥ 25% total actual reduction, PO Q-V3); "on demand" is now defined by
  the Pack item id trigger.
- **AP-3, AP-8:** REQ-005 Actor no longer lists the PO (ACT-001); REQ-003 AC2 names the next owner in `concerns`.

Clean (1.0.1): REQ-001, REQ-002, REQ-003, REQ-004, REQ-005

Discovery stage (capability CAP-003): AP-1 and AP-4 not violations; Discovery score 1.0 (QG-DIS-04 PASS).

Score: 1.0

Gate: QG-SPC-02 PASS (anti-pattern score 1.0, no unresolved CRITICAL).
