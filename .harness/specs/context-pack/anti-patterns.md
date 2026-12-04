# Anti-pattern findings: context-pack

**Author:** asdd-spec-agent
**Model/Tool:** claude-opus-5-5 (skill `anti-pattern-detection`)
**Date:** 2026-11-27 (Spec phase, re-run on 1.1.0 after the validation correction pass; replaces the discovery run,
summarized at the end)

Draft: `requirements.md` 1.1.0 (REQ-001…REQ-012; changed: REQ-001, REQ-002, REQ-004, REQ-005, REQ-007, REQ-008,
REQ-009, REQ-010, REQ-012, Definitions). Glossary: `glossary.md`, `docs/architecture/domain-model.md`
(section "Context pack").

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

Clean: REQ-001, REQ-002, REQ-003, REQ-004, REQ-005, REQ-006, REQ-007, REQ-008, REQ-009, REQ-010, REQ-011, REQ-012

## Matches judged not a violation

- **AP-1, REQ-003/REQ-009/REQ-011:** `codegraph status --json`, `asdd knowledge sync --check`, and the vendor header
  are existing interfaces the capability names (Q3, Q9); the requirement is the observable verdict or statement.
- **AP-1, REQ-012 "arguments as an array with no shell":** counter-case: it constrains the implementation. It holds
  as not a violation: the capability's Security NFR states it, and a test can observe it (spawn spy).
- **AP-1, Definitions "Symbol id" and REQ-008 "UTF-16 code unit comparison":** output contract and tie-break needed
  for byte-identical output (BEH-07) and for requesting dropped ids; the domain model leaves the symbol id form to Spec.
- **AP-4:** "excerpt" is defined (the node's Knowledge index chunk, REQ-001); "warm" is defined (one unmeasured run,
  REQ-011); "p95" is defined (nearest-rank over 10 runs); "estimated tokens" is defined (Definitions, REQ-006).
- **AP-5, REQ-006 second criterion and REQ-010 second criterion:** ubiquitous by intent (hold on every run).
- **AP-6:** every "list"/"state" criterion names the item, its fields, or its label.
- **AP-4 (1.1.0):** "worst verdict" is defined (Definitions, verdict order); `no evidence` (REQ-004 AC2),
  `degraded source` (REQ-009 AC5), and `invalid scope path` (REQ-002 AC3) are printed labels with their trigger stated.
- **AP-1 (1.1.0), REQ-007 exit status 0/2:** observable CLI contract, PO decision Q-S4; not an implementation choice.
- **AP-7:** 10 functional REQs (REQ-001…REQ-010) plus 2 NFR REQs; at most 5 criteria per REQ (1.1.0: REQ-002, REQ-004, REQ-005,
  REQ-009 at 5); 7 entities (Context
  pack, Pack item, Contrast verdict, Requirement, Feature, Knowledge index, Codegraph index). AC and spec section are
  Knowledge-index node kinds, not separate entities. At the limit, not over it.
- **AP-8:** every criterion has "the system" as subject; drops are stated as "the system shall drop". 1.1.0 fixed
  the two criteria whose `shall` subject was not the system (REQ-001 AC3, REQ-012 AC4; validation EARS-001).

## Spec assumptions (not anti-patterns; for the PO)

Q-S1 (REQ-005 verdict derivation), Q-S2 (slice-mode query terms and lexical score), Q-S3 (mandatory parts over the
budget). Each is testable as written and marked `ASSUMPTION — CONFIRMATION REQUIRED` in `requirements.md`.

## Discovery run (history)

The discovery run on `capability.md` scored 1.0 with findings F-1…F-4 resolved (F-1: BEH-05 order, now pinned in
REQ-008; F-2: stale index = `sync --check` fails, REQ-009; F-3: verdict rules, REQ-004; F-4: former BEH-10 removed).

Gate: QG-SPC-02 (score ≥ 0.70, no unresolved CRITICAL): PASS.

Score: 1.0
