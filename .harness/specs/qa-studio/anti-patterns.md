# Anti-pattern report: qa-studio requirements

**Author:** asdd-spec-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent)
**Date:** 2026-11-26

**Draft judged:** `.harness/specs/qa-studio/requirements.md` 1.2.5 (REQ-001…REQ-010; ID 011 retired, N-03 deferred).
**Glossary:** `.harness/specs/qa-studio/glossary.md` rev 4 (plus Failure signature, Failure class), `docs/architecture/domain-model.md`.

**History:**
- Discovery: `capability.md` rev 2 was judged 0.875, `QG-DIS-04` PASS (session `003-phase_completed-discovery.json`).
- Spec 1.0.0: 0.75, with AP-4 and AP-6 unresolved (session 004).
- Spec 1.1.0: 0.875, with AP-4 unresolved (session 005). Validation (`spec-validation-report.md` 1.0, session 007)
  re-rated AP-4 F1/F2 as MEDIUM and raised RSK-003 on the AP-7 criteria dimension.
- Spec 1.2.0: this report. It applies the validation revision and the Tech Lead/PO decisions of
  `sess-qa-studio-008`.
- Spec 1.2.1: re-judged after adding REQ-004 c16 (OI-7, `sess-qa-studio-010`). The criterion is EARS (Where), names
  its actors (QA Studio, the host agent), and has an observable output (the brief and a reviewable change). No new
  finding; the score is unchanged.
- Spec 1.2.2: re-judged after the re-validation follow-ups (`sess-qa-studio-012`: AMB-009, CON-004, TRC-005).
  - REQ-003 c2 and REQ-004 c12 name the MCP host model as the producer, and c3/c4 name "the MCP host", which settles
    AP-8.
  - REQ-006 c3 is a Where/When EARS form.
  - The convention set (AP-4 F2) now carries a fold-in obligation (OI-4a) but is still undefined, so it stays the one
    unresolved finding.
  - No new finding; the score is unchanged.
- Spec 1.2.3: re-judged after the design fold-in (D-1, `sess-qa-studio-016`): REQ-004 c17, c18 and REQ-008 c5. AP-4
  F2 is resolved because c5 now names the convention set. c17 and c18 are judged under AP-1 Finding 6 and AP-4
  Finding 1. No `PENDING_DEFINITION` remains in a criterion.
- Spec 1.2.4: re-judged after the host change (`sess-qa-studio-029`). REQ-006 c5 lists three named hosts, so AP-3 has
  no vague actor. REQ-010 c1 and c2 keep their EARS form with three named clients, which removes a design-open note.
  The Deferred entry is not a requirement. No new finding; the score is unchanged.
- Spec 1.2.5: re-judged after the default-path change (`sess-qa-studio-390`, `spike-report.md` §S4). REQ-003 c1
  and REQ-004 c16 are When criteria, and REQ-003 c12 is a Where criterion; each names its actor and an observable
  output (a brief or a reviewable change). `playwright-mcp` and `test-agents` are option names the Tech Lead decided
  (AP-1: not a violation). No new finding; the score is unchanged.

## Summary

| Pattern | Severity | Occurrences | Unresolved |
|---|---|---|---|
| AP-1 Solution masquerading as requirement | CRITICAL | 6 matches | 0 |
| AP-2 Missing acceptance criteria | CRITICAL | 0 | 0 |
| AP-3 Vague actor | HIGH | 2 matches | 0 |
| AP-4 Undefined subjective term | HIGH | 2 (both resolved: c15, c17, c18; c5) | 0 |
| AP-5 Missing trigger or event | MEDIUM | 0 | 0 |
| AP-6 Non-testable outcome | HIGH | 2 matches (not violations) | 0 |
| AP-7 Mega-capability | CRITICAL | 1 match (at the limits; not a violation under the Tech Lead ruling) | 0 |
| AP-8 Passive voice hiding the actor | MEDIUM | 1 (fixed in this draft) | 0 |

Clean: REQ-001, REQ-002, REQ-005, REQ-009, REQ-010
Findings: REQ-003 (AP-1, AP-3, AP-8 fixed), REQ-004 (AP-1, AP-4 F1 resolved), REQ-006 (AP-1, AP-6), REQ-007 (AP-1,
AP-6), REQ-008 (AP-1, AP-4 F2 resolved)

## Findings

### AP-4 Undefined subjective term (HIGH)

**Finding 1: REQ-004, the grouping of failed results ("probable cause" in capability B-04).**
- Verdict: **resolved** (floor in 1.2.0, full rule in 1.2.3).
- In 1.1.0 this was unclear: "each failed result in exactly one group" also held for one group per result.
- In 1.2.0, c15 adds the floor: results with the same error message and the same failing location share a group.
  With c1, that rule is testable, and the degenerate grouping fails it. "Probable cause" no longer appears in any
  criterion.
- In 1.2.3, c17 (failure signature) and c18 (connection failure per host) state the full rule (design ADR-005, D-1).
  Every term is defined in the criterion or the glossary. "Failure class" is derived from the error message alone,
  and its connection classes are listed in c18, so two results with the same message always get the same class.
  OI-2 is closed.

**Finding 2: REQ-008 c5, the convention set.**
- Verdict in 1.2.2: **unclear** (the set was `PENDING_DEFINITION`).
- **Resolved in 1.2.3:** c5 lists the set item by item, which design ADR-009 decided and D-1 folded in. It requires a
  detected value or "none" for each item, so the criterion can pass or fail. OI-4a is closed.

### AP-1 Solution masquerading as requirement (CRITICAL)

**Finding 1: technologies.** These are Playwright, Playwright Test Agents, Playwright MCP, Bruno, Allure, JUnit/JSON,
GitHub Actions, MCP prompts and MCP App views.
- Verdict: not a violation.
- Why: the intent names them, or the Tech Lead/PO decided them: Playwright MCP in the RSK-002 decision,
  `sess-qa-studio-008`.

**Finding 2: the external data contract.** This covers REQ-002 c4 (file path and fields) and REQ-003 c1/c2 (the
`@TC-NNN` tag and `meta { tags }`).
- Verdict: not a violation.
- Why: Q-2 and Q-4 fix it, and the engineer edits these files.

**Finding 3: mechanisms decided as contracts.** These are REQ-006 c2 (8 KB), c3 (host bridge), c4 (loopback) and c7
(HTML fallback), and REQ-004 c5 (`runId`).
- Verdict: not a violation.
- Why: they are Q-5, Q-6 and Q-9, and RSK-001 in `sess-qa-studio-008`.

**Finding 4: kit surfaces.** These are REQ-007 c4, c5, c7 and c8: `cli/test/install.sh`, the npm package,
`cli/mcp/mcp.json`, the kit checkout's `.agents/mcp/mcp.json` and `sync-runtime-mcp.cjs`.
- Verdict: not a violation.
- Why: Q-7 and the CON-003 widening of intent Mapped files name them as the distribution contract.

**Finding 5: path-segment characters, Playwright `baseURL` and Bruno environment hosts.** These appear in REQ-002 c9
and REQ-008 c8.
- Verdict: not a violation.
- Counter-case: a list of forbidden characters is a validation design.
- Why it does not hold: the list is the minimum floor SEC-09 needs for a value that becomes a path segment, and the
  format beyond it stays with Design. `baseURL` and Bruno environment hosts are where the project already records the
  hosts that the allowlist must contain (TRC-001). The actor's own tools name them.

**Finding 6: REQ-004 c17 normalization details; REQ-008 c5 "read statically without running project code".** The
details are the placeholders for numbers, UUIDs, hexadecimal identifiers of 8 or more characters, ISO timestamps and
query strings, and the failing-location rule.
- Verdict: not a violation.
- Counter-case: the normalization tokens and static reading are implementation choices.
- Why it does not hold: the Tech Lead directed this text into the spec (D-1, `sess-qa-studio-016`) as the testable
  form of the grouping rule and the convention report. Without the tokens, "equal failure signature" would not be
  checkable. Static reading follows the decided rule that QA Studio runs no project code (Q-5).

### AP-3 Vague actor (HIGH)

**Finding 1: "the engineer".**
- Verdict: not a violation. §Conventions defines it as the QA automation engineer.

**Finding 2: "MCP host model" and "MCP host agent" (REQ-001…REQ-004).**
- Verdict: not a violation. §Conventions names the host model as the producer of judgements. The glossary persona
  MCP host covers both the model and its agent loop, which runs the tests (Q-5).

### AP-6 Non-testable outcome (HIGH)

**Finding 1: REQ-006 c5, "perform the behavior of each MUST prompt and tool".**
- Verdict: not a violation.
- Why: the result is observable. Each of those REQs' criteria is run in each mandatory host, and the criterion states
  that an error result fails it (RSK-002).

**Finding 2: REQ-007 c3, "provide every MUST behavior".**
- Verdict: not a violation.
- Why: the test is those REQs' criteria run on a project with no `.harness/`.

### AP-7 Mega-capability (CRITICAL)

**Finding 1: 8 capability behaviors, 10 functional REQs (8 MUST, 1 SHOULD, 1 COULD), and 7 entities.** The entity
count of seven includes Store folder (DOM-001).
- Verdict: not a violation. The slice sits at all three limits.
- The criteria dimension: the Tech Lead ruled in `sess-qa-studio-008` (RSK-003) that "criteria" counts capability
  behaviors, so the count is 8, which is not more than 8. This is a human ruling, not an agent's reading. The
  per-REQ EARS criteria (up to 15 in REQ-004) are not counted against AP-7.
- Validation's literal FR count is 10, which is not more than 10. Entities are 7, which is not more than 7.
- Residual: any added behavior, FR or entity crosses a limit and goes to a follow-up slice. The Tech Lead is filing a
  Learning-gate proposal to clarify the skill wording (`sess-qa-studio-008`).

### AP-8 Passive voice hiding the actor (MEDIUM)

**Finding 1: REQ-003 c3 and c4, first draft of 1.2.0, "When an automated test is produced".**
- Verdict: violation, **fixed in this draft.** The producer differs: the host agent in c1 and c12, QA Studio in c2.
- Fix applied: "When the MCP host agent or QA Studio produces an automated test under c1, c2 or c12".

### Checked, no finding

- **AP-2:** every REQ has EARS criteria.
- **AP-5:** every criterion opens with When, If, While or Where, verified by grep. Invariants use the state-driven
  pattern: REQ-003 c11, REQ-004 c8, REQ-006 c4/c6/c8, REQ-007 c1/c2.

Scoring: (8 − 0 patterns with an unresolved finding) / 8 = 1.0. It was 0.875 in 1.1.0…1.2.2, with AP-4 unresolved.

Gate: `QG-SPC-02` is not triggered (score ≥ 0.70, no unresolved CRITICAL). No unresolved HIGH finding remains.

Score: 1.0
