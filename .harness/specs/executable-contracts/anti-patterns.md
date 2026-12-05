# executable-contracts — Anti-pattern report

**Author:** asdd-discovery-agent
**Model/Tool:** claude-opus-5-5
**Date:** 2026-11-27
**Draft:** `.harness/specs/executable-contracts/capability.md` (DRAFT — AWAITING CLARIFICATION). Glossary:
`.harness/specs/executable-contracts/glossary.md`.

## Summary

| Pattern | Severity | Occurrences | Unresolved |
|---|---|---|---|
| AP-1 Solution masquerading as requirement | CRITICAL | 2 | 0 |
| AP-2 Missing acceptance criteria | CRITICAL | 0 | 0 |
| AP-3 Vague actor | HIGH | 1 | 0 |
| AP-4 Undefined subjective term | HIGH | 1 | 1 |
| AP-5 Missing trigger or event | MEDIUM | 0 | 0 |
| AP-6 Non-testable outcome | HIGH | 1 | 0 |
| AP-7 Mega-capability | CRITICAL | 1 | 1 |
| AP-8 Passive voice hiding the actor | MEDIUM | 0 | 0 |

Clean: B-02, B-04, B-06, B-07, B-08, B-10, B-11, B-12 (AP-5: every behavior carries a WHEN; AP-2 does not apply at
Discovery, where no EARS criteria are required yet — Spec writes them).

## Findings

### F-1 — AP-7 Mega-capability (CRITICAL) — unresolved
- **Text:** intent Outcome: "a MUST requirement counts as covered only through a test that executed … a contract
  binding detects schema drift … and an installed project has a CI merge gate"; draft B-01…B-12 across three scopes.
- **Why it meets the criterion:** three independent observable outcomes, 12 behaviors (> 10 FRs) and 7 new terms plus 7
  existing entities in one capability.
- **Counter-case:** the three share one theme (rubric 1d) and one merge path. It does not hold: each scope ships and
  can be demonstrated alone, touches disjoint code (drift/converge libs; http-api adapter; installer/doctor), and the
  intent itself asks whether to split.
- **Fix:** split into SCOPE-01/02/03 as proposed in the draft; PO decides (Q-PO-1). Stays unresolved until then.

### F-2 — AP-1 Solution as requirement (CRITICAL) — resolved
- **Text:** B-01 "JUnit XML" (in Q-PO-2) and Q-PO-4 tool names (oasdiff, `buf breaking`, graphql-inspector).
- **Verdict:** not a violation in the behaviors: B-01 says "bound test report", B-05 says "bound command"; the tool and
  format names sit only in the PO questions as recommended defaults and examples, the same way the existing
  `Mutation command` slot lists Stryker/mutmut/PIT.
- **Counter-case kept:** if Spec copies "JUnit XML" into a requirement, it becomes AP-1 unless the PO's answer fixes
  the format as the contract. Fix: Spec keeps the format in the binding contract only after Q-PO-2.

### F-3 — AP-4 Undefined subjective term (HIGH) — unresolved
- **Text:** "breaking change" and "schema drift" (B-05, glossary).
- **Why:** neither has a definition the text states; the draft defers "breaking" to the bound tool, which is an
  assumption.
- **Counter-case:** delegating the definition to the bound tool is the precedent (`Mutation command` defers "survivor"
  to the tool). Holds only if the PO confirms it.
- **Fix:** PO confirms "breaking = the bound tool's verdict; schema drift = contract vs base" (Q-PO-4).
  `PENDING_DEFINITION` until then.

### F-4 — AP-3 Vague actor (HIGH) — resolved
- **Text:** intent "the adopter decides".
- **Verdict:** resolved in the draft: Tech Lead (adopter) for the required-check decision, Adopting engineer for install
  and bindings (product.md personas); the split of roles is marked `ASSUMPTION — CONFIRMATION REQUIRED`.

### F-5 — AP-6 Non-testable outcome (HIGH) — resolved
- **Text:** intent "a contract binding detects schema drift and breaking changes".
- **Verdict:** resolved in B-05/B-07: observable result is a contract finding from `asdd check` naming the kind, or
  `unconfigured`; success metric names a fixture.

## Gate

Score: 0.75

Two patterns unresolved (AP-7 CRITICAL, AP-4 HIGH). `QG-DIS-02` applies: an unresolved CRITICAL anti-pattern → BLOCK
and flag for PO review (independent of the score, which alone would be WARN under `QG-DIS-03`).
