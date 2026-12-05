# ci-merge-gate — Anti-Pattern Report

**Author:** asdd-validation-agent
**Model/Tool:** claude-opus-5-5
**Date:** 2026-11-27
**Draft:** [`requirements.md`](./requirements.md) (REQ-001…005, AC-001…005; EARS text in [`spec.md`](./spec.md) → Requirements)
**Glossary:** `docs/architecture/domain-model.md`; `../executable-contracts/glossary.md` (Merge gate, Adopter); `.harness/steering/product.md` (personas)

## Summary

| Pattern | Name | Severity | Occurrences | Unresolved |
|---------|------|----------|-------------|------------|
| AP-1 | Solution masquerading as requirement | CRITICAL | 0 | 0 |
| AP-2 | Missing acceptance criteria | CRITICAL | 0 | 0 |
| AP-3 | Vague actor | HIGH | 0 | 0 |
| AP-4 | Undefined subjective term | HIGH | 0 | 0 |
| AP-5 | Missing trigger or event | MEDIUM | 0 | 0 |
| AP-6 | Non-testable outcome | HIGH | 0 | 0 |
| AP-7 | Mega-capability | CRITICAL | 0 | 0 |
| AP-8 | Passive voice hiding the actor | MEDIUM | 0 | 0 |

Score: 1.0

Rule applied: `QG-DIS-04` thresholds (score ≥ 0.85, no unresolved CRITICAL). Informational at Validation: the slice's
Discovery was lite and this pass audits the backfilled draft.

## Verdicts (Step 1)

- **AP-1 — REQ-001, REQ-002, AC-003: not a violation.** Matches: `.github/workflows/harness-gates.yml`,
  `.gitlab-ci.yml`, `npm test`. Counter-case first: these name a file path and a tool. They hold because the problem
  itself names them: the paths are the PO decision Q-PO-5 (`intent.md` → PO decisions) and the providers GitHub/GitLab
  are the in-scope boundary; `npm test` appears only in AC-003 (a check of the shipped template), not in the REQ text,
  which says "the project's tests".
- **AP-2 — all REQs: not a violation.** Each of REQ-001…005 has exactly one AC (AC-001…005). Their form (not EARS) is
  judged in the validation report (EARS-001), not here.
- **AP-3 — REQ-001 "the adopter": not a violation.** Pinned by `product.md` ("Tech Lead (adopter)", "Adopting
  engineer") and `executable-contracts/glossary.md` → Adopter. The system actors (Installer, `asdd doctor`,
  `generate_ci_gate`) are named in `requirements.md` header.
- **AP-4 — none found.** "required status check" is a GitHub term with a fixed meaning; no "fast/secure/simple".
- **AP-5 — REQ-003: not a violation.** "The shipped merge-gate templates shall run on pull requests…" has no
  WHEN/IF; it is a ubiquitous property of a shipped artifact that holds at all times by intent.
- **AP-6 — none found.** Verbs are "create", "leave unchanged", "write nothing", "fail", "report … WARN/ok",
  "return the content" — each with an observable result pinned in its AC.
- **AP-7 — not a violation.** 5 requirements, 5 criteria, entities: Installer, Installed project, merge-gate template,
  CI file, `generate_ci_gate` payload (≤ 7).
- **AP-8 — REQ-001 "the file is project-owned after it is written": not a violation.** The writer is the Installer,
  the subject of the same sentence.

Clean: REQ-001, REQ-002, REQ-003, REQ-004, REQ-005

## Fixes (Step 2)

None: no `violation` or `unclear` verdict.
