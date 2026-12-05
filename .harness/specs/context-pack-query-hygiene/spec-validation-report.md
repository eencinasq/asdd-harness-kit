# Spec Validation Report: context-pack-query-hygiene

**Author:** asdd-validation-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent; `node cli/bin/asdd.mjs context context-pack-query-hygiene`
(boot, exit 0, no `degraded:` line), `codegraph explore` (shell), `asdd knowledge trace`, `git diff`, grep/sed reads of
`context-pack.mjs`, `knowledge-lib.mjs`, `measure-boot-context.mjs` and both `measurement.md` reports)

Report version: 2.0.0 (run 2; run 1 = 1.0.0, PASSED_WITH_WARNINGS)
Date: 2026-12-05
Validated: `.harness/specs/context-pack-query-hygiene/requirements.md` 1.0.1 (READY, REQ-001…REQ-005; Spec checkpoint
session 008) against `capability.md` CAP-004; `.harness/specs/context-pack/requirements.md` 1.5.1 (REQ-008 AC1/AC2/
AC4/AC5/AC6, Definitions "Generated report item", "Cut order", "Dropped summary"; context-pack session 028) against
context-pack REQ-006/007/010/013 and `docs/architecture/domain-model.md`
Slice: `context-pack-query-hygiene` (manifest phase `domain`; discovery and spec gates WARN with TL overrides)
Risk assessment: LOW-MEDIUM (A-3 still unproved, owned by Design)
Validation confidence score: 0.86
Uncertainty factors: (1) A-3 is unproved: REQ-003 AC5 may fail on the adoption report. AC6 and the process note make a
failure detectable and send it to the TL. (2) The ≥ 7,000 token target (REQ-001 AC2) comes from a Discovery simulation,
not from a run of the 1.5.x rule. (3) New domain terms are pending the Domain agent (DOM-001).
Auto-approval eligible: yes for this gate (0 BLOCKING, 0 HIGH). DOM-001 is deferred to Domain; TRC-001 and RSK-001 are
deferred to Design.
Counts (open in run 2): BLOCKING 0 · HIGH 0 · MEDIUM 0 · LOW 2. Deferred to the next phases: DOM-001 (MEDIUM),
DOM-002 (LOW), TRC-001 (LOW), RSK-001 (MEDIUM).

## Gate Decision

**PASSED** (gate state PASS). Run 2 finds no BLOCKING and no HIGH finding in any MUST requirement, and confidence is
0.86 (≥ 0.75), so `QG-VAL-04` applies. `QG-VAL-01`, `QG-VAL-02`, and `QG-VAL-03` do not apply. `QG-VAL-05`: run 1 had no
BLOCKING finding. Its HIGH finding AMB-001 is resolved in 1.0.1 (Section 10). The two open LOW findings are wording
issues. The two deferred MEDIUM items belong to phases that come later (Domain: DOM-001; Design: RSK-001), as the run-1
governance recommendation and the 1.0.1 Changelog record.

## Summary

The errata close every run-1 finding that falls to Spec. REQ-003 AC4 now fails closed (`match: no`, exit 1, either
method). REQ-004 judges the printed gate and the exit status. Context-pack 1.5.1 REQ-008 AC6 makes the print order
normative, and it matches the code. The AC renumbering in REQ-003 (5 → 5/6, 6…8 → 7…9) is applied in the Coverage
table. One stale AC number remains in `anti-patterns.md`, and the requirements text still lists SQ-1 as open although
the PO resolved it (two LOW findings).

## Section 1: Ambiguity Detection

### AMB-008 — LOW — SQ-1 still listed as open
- Evidence: `requirements.md` 1.0.1 header, Uncertainty Factors: "…(`context-pack` 1.5.0 Definitions "Cut order"); PO
  question SQ-1 open." Open questions: "**SQ-1** (REQ-002 AC1, AC4; …). … Recommendation: (i)".
- The PO resolved it as option (i): reports rank last within their own verdict, query mode only (eencinas 2026-12-05,
  recorded in spec override session `006-override-spec.json`). The 1.5.0 changelog of context-pack also still says
  "slice question SQ-1". This validation treats SQ-1 as **resolved (i)**. The text already implements (i): Definitions
  "Cut order", REQ-002 AC1 and AC4.
- Correction (next Spec errata, not blocking): change the header to "PO SQ-1 resolved (i), 2026-12-05, session 006",
  and change the Open questions entry to "**SQ-1** — resolved by the PO 2026-12-05: (i)", matching the SQ-2 entry.

No other ambiguity. Run-1 AMB-001…AMB-007 are resolved (Section 10).

## Section 2: Duplicate Requirements

No findings. DUP-001 is resolved: REQ-001 AC1/AC3/AC4/AC5 and REQ-002 AC1/AC4 now read "verification of `context-pack`
…; normative text there".

## Section 3: Missing Domain Model Definitions

- **DOM-001 — MEDIUM — deferred to the Domain agent (unchanged).** These terms are still not in
  `docs/architecture/domain-model.md`: Generated report item, Knowledge query pack, Set glob, Recorded commit, Pack
  line, Pinned table, Pack drift, Measurement report, and Cut order / Dropped summary as domain terms. The correction is
  the run-1 one: Generated report item as a derived classification of Pack item; Measurement report with Recorded
  commit, Pinned table, and Pack line as its attributes (kit-only, Distribution); Pack drift as a derived value object
  that never decides gate or exit (REQ-005 AC2).
- **DOM-002 — LOW — deferred to the Domain agent.** "Generated report" collides with the "generated" state
  classification. The Domain agent should add a Terms-to-avoid note.

## Section 4: Conflicting Requirements

No findings. Rechecked for 1.5.1:
- The new REQ-008 AC6 (print order) agrees with AC2 (the dropped ids are in cut order) and with REQ-010: the order is a
  function of mode and items only.
- AC6 matches current behavior: `renderUnsized` sorts kept items with `compareItems` (`context-pack.mjs:849-851`).
  `sortedParents` (`:784-791`) orders item parents by the cut comparator, puts item parents before non-item parents, and
  orders non-item ids by JavaScript string comparison (UTF-16 code units). Implementation only has to make the
  comparator mode-aware.
- CON-001 is resolved by the Definitions note (slice-mode candidate set unchanged, kept set may change) and the
  requirements Coverage row.
- REQ-003 AC2 (no `asdd context` for totals, gate, or match) vs REQ-005 AC1 (live runs for drift only): consistent.
  REQ-003 AC4 (`match: no`, exit 1) vs REQ-005 AC2/AC3 (exit status as REQ-003 decides): consistent.

## Section 5: Undefined Actors or Behaviors

No findings.

## Section 6: EARS Format Violations

No findings. EARS-001 is resolved: REQ-003 AC5 is a When-AC, AC6 is an If-then AC, and the A-3 escalation is a
process note outside the ACs. REQ-004 AC2 is an If-then on the printed gate or exit status.

**AP-7 reading on REQ-003 (9 criteria), agreed.** AP-7 (Mega-capability) counts the behaviors and entities of a
capability: CAP-004 has 5 behaviors, 5 requirements, and 5 entity groups, which is below the 10 / 7 limits
(`anti-patterns.md` Spec 1.0.1 run). Nine criteria in one requirement is not AP-7. Each REQ-003 criterion tests one
observable (read set, pack-token source, match, missing line, sums, mismatch, no write, repeatability, no shell). They
do not need a split for Design or QA.

## Section 7: Non-Functional Requirement Quality

No findings. The bounds are unchanged from run 1: REQ-001 AC5 p95 ≤ 3,000 ms; REQ-005 AC4 ≤ 60 s per method;
security in REQ-003 AC9; determinism in REQ-001 AC4 and REQ-003 AC8.

## Section 8: Traceability Gaps

### TRC-003 — LOW — `anti-patterns.md` cites the old AC number
- Evidence: `.harness/specs/context-pack-query-hygiene/anti-patterns.md:76` "**AP-1, REQ-003 AC8, verdict: not a
  violation.** Quote: "start `git` with an argument array and no shell"". After the 1.0.1 renumbering that criterion is
  REQ-003 **AC9**, and AC8 is now "identical totals".
- Correction: in the next Spec touch, mark it "REQ-003 AC8 (1.0.0) = AC9 (1.0.1)". `requirements.md` itself is
  consistent: Coverage gives Security AC9, Determinism AC8, and A-3 AC5/AC6, and no other `REQ-003 AC[6-9]` reference
  exists in the slice's requirements.

- **TRC-001 — LOW — deferred to Design (unchanged).** Context-pack `design.md:179` and `:613` still describe the longest
  prefix.
- **TRC-002 — LOW — expected.** No Feature traces exist yet; Task Planning maps REQ-001…REQ-005 and context-pack
  REQ-008 AC1/AC6.

## Section 9: Risk Assessment Details

- **RSK-001 — MEDIUM — deferred to Design.** A-3 is unproved. Design writes the A-3 proof test first. If REQ-003 AC5
  fails, the agent escalates to the TL and does not rewrite the report (process note under REQ-003).
- **RSK-002…RSK-004 — LOW (unchanged, Design).** The greedy fit may not keep a superset of the 1.4.0 prefix. The
  fit-loop cost is bounded by REQ-001 AC5. Slice packs change, and the official figures are protected by the recorded
  Pack lines.

## Section 10: Prior Finding Resolution Check (run 1 → run 2)

| Run-1 finding | Severity | Status | Evidence in 1.0.1 / 1.5.1 |
|---|---|---|---|
| AMB-001 | HIGH | **resolved** | REQ-003 AC4: "name that pack in a note, print `match: no`, and exit with status 1, for either method (PO SQ-2, 2026-12-05: fail closed)"; SQ-2 marked resolved |
| AMB-002 | MEDIUM | **resolved** | REQ-004 AC1 "print gate `PASS` and exit with status 0 (… unrounded reduction ≥ 0.25 … CPA-5)"; AC2 "prints gate `FAIL` or exits non-zero" |
| AMB-003 | MEDIUM | **resolved** | context-pack 1.5.1 REQ-008 AC6 (print order of kept items and parent ids); REQ-002 AC1 cites it |
| AMB-004 | LOW | **resolved** | Definitions "Generated report item (1.5.0; 1.5.1 doc type only)" |
| AMB-005 | LOW | **resolved** | REQ-003 AC1 "count no file … in any before or after read set (totals and per-pair values)" |
| AMB-006 | LOW | **resolved** | REQ-001 AC2, REQ-002 AC2 "after `asdd knowledge sync` at the shipping commit" |
| AMB-007 | LOW | **resolved** | REQ-002 AC3 per-doc-type chunk counts |
| DUP-001 | LOW | **resolved** | "verification of `context-pack` …" wording |
| CON-001 | LOW | **resolved** | context-pack Definitions note; requirements Coverage row |
| EARS-001 | LOW | **resolved** | REQ-003 AC5/AC6 split and process note |
| DOM-001 | MEDIUM | **deferred → Domain** | Changelog 1.0.1 "Deferred" |
| DOM-002 | LOW | **deferred → Domain** | idem |
| TRC-001 | LOW | **deferred → Design** | idem |
| TRC-002 | LOW | expected (Task Planning) | — |
| RSK-001 | MEDIUM | **deferred → Design** | process note under REQ-003 |
| SQ-1 (PO) | — | **resolved (i)** (session 006); text still open → AMB-008 | — |
| SQ-2 (PO) | — | **resolved: fail closed** | REQ-003 AC4 |

No prior BLOCKING finding existed (`QG-VAL-05` satisfied).

## Section 11: Agile Governance Recommendation

- Model: PEER-REVIEW-ONLY. No TL override is needed for this gate (PASS).
- AMB-008 and TRC-003 are wording fixes for the next Spec touch. They do not hold up Domain.
- Next: `asdd-domain-agent` (DOM-001, DOM-002), then `asdd-design-agent` (TRC-001, RSK-001 A-3 proof test first,
  RSK-002/003 fit rule and cost, mode-aware comparator for REQ-008 AC6, drift line wording).
