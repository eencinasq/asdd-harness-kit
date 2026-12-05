# Spec Validation Report: context-pack

**Author:** asdd-validation-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent; skill `anti-pattern-detection`; targeted reads only)

| Field | Value |
|---|---|
| Report version | 1.1.0 (run 2; run 1 = 1.0.0, kept below as history) |
| Date | 2026-11-27 |
| Requirements validated | `requirements.md` 1.1.0, Status READY, REQ-001…REQ-012 (all MUST) |
| Slice | `context-pack` |
| Gate decision | PASSED (`QG-VAL-04`) |
| Risk assessment | LOW |
| Validation confidence score | 0.85 |
| Auto-approval eligible | No (governance PEER-REVIEW-ONLY; 1 MEDIUM finding wants TL sign-off) |
| Blocking / High / Medium / Low | 0 / 0 / 1 / 3 (run 2 open findings, DOM-001 included) |

Uncertainty factors:
1. CON-004 reads BEH-04 "It is shown on the Feature and on each of its files" as a display requirement, not only as a
   rule source; under the other reading it is no finding.
2. REQ-009 AC5 and REQ-005 AC3 are Spec derivations confirmed here as consistent with the capability; the PO has not
   confirmed them explicitly (requirements.md Uncertainty Factors 1-2).
3. Targeted reads only (instruction: no repo exploration): no code path was re-checked in this run; all findings are
   text-vs-text.

## Gate Decision

PASSED. Run 2 finds no BLOCKING and no HIGH finding in any MUST requirement, and the validation confidence is 0.85
(≥ 0.75), so `QG-VAL-04` applies. `QG-VAL-01` and `QG-VAL-02` are not met. `QG-VAL-05`: run 1 had no BLOCKING finding,
and its only HIGH finding (CON-001) is resolved. Open: AMB-005 (MEDIUM, should be fixed; Design may proceed with TL
sign-off), AMB-006 and CON-004 (LOW), and DOM-001 (LOW, Domain agent, outside this run).

## Run 2 (requirements.md 1.1.0, 2026-11-27)

### Summary

Revision 1.1.0 resolves all ten run-1 findings in scope. The verdict logic no longer fails open: Requirements and
Features roll up the worst verdict, and nothing is `implemented` under a degraded Codegraph index. The revision adds no
BLOCKING or HIGH conflict. Three small findings come from the new roll-up text: the word "parent" in REQ-005 AC1 runs
in two directions, the exit-2 trigger "otherwise invalid" is vague, and the roll-up hides `stale` on a Feature that
also has a `gap` file.

### Section 1: Ambiguity Detection

**AMB-005 — MEDIUM — REQ-005 AC1 vs REQ-005 AC3/AC4**
Evidence: AC1 "When more than one REQ-004 rule, or more than one parent, gives a verdict to a Pack item, the system
shall give it the worst verdict among them"; AC3 "give [a Feature] the worst verdict among its own REQ-004 verdict and
the verdicts of its files". In AC3/AC4 verdicts flow up from children (files to Feature, Features to Requirement). AC1
lets a parent give its verdict down. If a Feature's rolled-up verdict is read as "given" to its files, the definition
is circular: Feature F has files `a` (missing, `gap`) and `b` (exists). F becomes `gap`, then `b` inherits `gap` from F.
`b` should be `implemented` under REQ-005 AC2 and BEH-04. Two implementations can pass AC1 and print different verdicts.
Correction: in REQ-005 AC1, replace "or more than one parent, gives a verdict" with "or more than one parent through
REQ-004 AC1 (`stale` to files) or REQ-005 AC5 (Requirement to AC and spec section, file to symbol), gives a verdict".
Add: "A Feature's or Requirement's rolled-up verdict (AC3, AC4) shall not be given to its files or Features."

**AMB-006 — LOW — REQ-007 AC3**
Evidence: "If `--budget` is given a value that is not a positive integer, or the arguments are otherwise invalid, then
the system shall ... exit with status 2". The text does not say which arguments are "otherwise invalid" (no
positional argument, an unknown flag, two positionals, `--budget` given twice), so no test can be derived from that part.
Correction: list the invalid cases in AC3, or replace "or the arguments are otherwise invalid" with "or the arguments
violate the command contract Design records (Q-S4)". Design then owns the list and the Test agent cites it.

### Section 2: Duplicate Requirements

None. DUP-001 is resolved (REQ-010 AC2 cites REQ-012 AC4).

### Section 3: Missing Domain Model Definitions

DOM-001 (LOW, run 1) remains open for the Domain agent and was not re-checked in this run (instruction). No new DOM
finding. The labels added in 1.1.0 (`no evidence`, `degraded source`, `not indexed`, `invalid scope path`) are output
labels, not Contrast verdicts. The domain model's "exactly one per Pack item" and its four-value set are unchanged.
The domain-model invariant "it fails closed (... a missing or unindexed codegraph is stated in the pack ...)" is
consistent with REQ-009 AC5.

### Section 4: Conflicting Requirements

**CON-004 — LOW — REQ-005 AC1/AC3 vs capability BEH-04 `stale`**
Evidence: BEH-04 (and domain model): "`stale`: the Feature's recomputed `evidence_hash` differs from the recorded one
... It is shown on the Feature and on each of its files." REQ-005 AC3: a Feature gets "the worst verdict among its own
REQ-004 verdict and the verdicts of its files". Verdict order: `gap` before `stale`. So a stale Feature with one missing
file shows `gap`, and so does that file. The pack no longer shows that the evidence changed. In run 1, the CON-001
correction limited the roll-up to "a Feature that is not `stale`". Severity is LOW for three reasons: the drift still
surfaces (`gap` sorts first, REQ-008), BEH-04's "exactly one verdict" forces a choice, and the PO approved the
worst-verdict refinement of Q-S1.
Correction (pick one): (1) in REQ-004 AC1 add "and shall label that Feature and each of its files `stale evidence`
when their verdict is another verdict". The label is not a verdict, the same pattern as `no evidence`. (2) Record in
requirements.md that `gap` overrides the shown `stale`, as a PO-accepted reading of BEH-04.

Revision check, no other new conflict:
- REQ-005 AC4 ("`implemented` only when every Feature and every file traced from it is `implemented`") is consistent
  with BEH-04 `implemented`. It is stricter than an existential reading of "traced to a Feature", and PO Q-S1 ("worst
  verdict wins") accepts it.
- REQ-009 AC5 vs REQ-004 AC1: a stale file under a degraded index gets `gap` by the worst-verdict rule. This is
  consistent.
- BEH-06 ("names each degraded source and its state") is covered by REQ-009 AC1-AC3 and the `degraded source` label.
  AC5 adds no state that BEH-06 forbids.
- REQ-007 AC1/AC2 now give way to REQ-008 AC4 (CON-002). REQ-002 AC3 prints no path text, consistent with REQ-010 AC2
  and REQ-012 AC4 (CON-003).

### Section 5: Undefined Actors or Behaviors

None. ACT-001 is resolved (REQ-007 AC3/AC4). The actor is still "Pipeline agent".

### Section 6: EARS Format Violations

None. EARS-001 is resolved: REQ-001 AC3 and REQ-012 AC4 now have "the system" as the subject of `shall`. REQ-009 AC5
uses the state form (`While`). REQ-006 AC2 and REQ-010 AC2 use the ubiquitous form.

### Section 7: Non-Functional Requirement Quality

None. REQ-011 and REQ-012 are unchanged from 1.0.0, and the run-1 assessment stands.

### Section 8: Traceability Gaps

None. The Coverage table adds BEH-04 → REQ-009 (AC5) and PO Q-S4 → REQ-007. Each changed REQ cites the run-1 finding
it resolves.

### Section 9: Risk Assessment Details

**RSK-001 — closed.** Run 1's risk (drift reported as `implemented`) is removed by REQ-005 AC2-AC4 and REQ-009 AC5.
**RSK-002 — LOW.** AMB-005: a circular reading of "parent" would print false `gap` on healthy files. It fails safe:
it never prints a false `implemented`. Mitigation: fix AMB-005, or Design pins the direction of each rule, and the Test
agent adds the fixture "Feature with one missing and one existing file".

### Section 10: Prior Finding Resolution Check

| Prior | Severity | Status | Evidence in 1.1.0 |
|---|---|---|---|
| CON-001 | HIGH | RESOLVED | REQ-005 AC2: fallback only for "a traced file [that] exists and no REQ-004 rule and no REQ-009 AC5 rule gives it a verdict". AC3 and AC4 use the worst verdict for Feature and Requirement. Q-S1 is refined. |
| AMB-001 | MEDIUM | RESOLVED | Definitions "Pack item identity", "Verdict order / worst verdict"; REQ-002 AC4/AC5; REQ-005 AC1 (direction: see new AMB-005) |
| AMB-002 | MEDIUM | RESOLVED | REQ-009 AC5 (see verdict (b) below) |
| AMB-003 | MEDIUM | RESOLVED | REQ-004 AC1 "has a recorded `evidence_hash`"; AC2 "shall not give it the verdict `stale` and shall label it `no evidence`" |
| AMB-004 | LOW | RESOLVED | Definitions "Estimated tokens" (complete output, size and dropped list included, larger value on digit change); REQ-008 AC1 "the size and the dropped-id list of that prefix included" |
| CON-002 | MEDIUM | RESOLVED | REQ-007 AC1/AC2 "except in the over-budget case REQ-008 AC4 defines" |
| CON-003 | MEDIUM | RESOLVED | REQ-002 AC3 "with the slice id and the Feature id of that entry only, shall not print the entry text, and shall not read it" |
| DUP-001 | LOW | RESOLVED | REQ-010 AC2 "paths follow REQ-012 AC4" |
| ACT-001 | LOW | RESOLVED | REQ-007 AC3 (exit 2), AC4 (exit 0, degraded or not); vague trigger, see AMB-006 |
| EARS-001 | LOW | RESOLVED | REQ-001 AC3 "the system shall print the text of that node's Knowledge index chunk"; REQ-012 AC4 "the system shall print it repository-relative" |
| DOM-001 | LOW | OPEN (Domain agent; not part of this run) | — |

**Verdict on the two Spec derivations (instruction item 3):**

- **(a) REQ-005 AC3, a Feature whose `scope_paths` cover no file gets `gap`: CONSISTENT, not new scope.** If a
  `scope_paths` entry resolves to nothing on disk, this is BEH-04's own `gap` ("a traced file that is missing on
  disk"). If the Feature has an empty `scope_paths` or only absolute (invalid) entries, the only alternative is
  `implemented` by vacuous truth over "whose files exist and have indexed symbols". That is the fail-open defect of
  CON-001. The rule adds no verdict, no source, and no command, and it stays inside the four-value set. PO confirmation
  is good practice (requirements.md Uncertainty Factor 2) but does not block Design.
- **(b) REQ-009 AC5, a degraded Codegraph index gives traced files `gap` with label `degraded source`, and nothing gets
  `implemented`: CONSISTENT, not new scope.** BEH-04 `implemented` requires files that "have indexed symbols", which a
  degraded index cannot show. BEH-04 `gap` is the verdict for "0 indexed symbols". BEH-06 and the domain-model invariant
  require fail-closed behavior. A fifth verdict (`unverified`, run-1 option) would be new scope and a domain-model
  change, and the Spec did not take it. The label carries out BEH-06's "names each degraded source". One side effect
  is accepted: non-code files (`.md`, `.json`) also become `gap` while degraded. This follows from the "Code file"
  definition depending on the index, and it fails safe.

### Section 11: Agile Governance Recommendation

- Governance model: PEER-REVIEW-ONLY (as declared). No TL `override` is needed (gate PASSED).
- Rationale: 0 BLOCKING, 0 HIGH. AMB-005 (MEDIUM) has a one-sentence fix. It can go into a Spec 1.1.1, or Design can
  pin the direction of each rule with TL sign-off.
- SLA: AMB-005 before the Test phase derives REQ-005 tests. AMB-006 and CON-004 at the next Spec revision. DOM-001 at
  the next domain touch.

---

## Run 1 (requirements.md 1.0.0) — history

Run 1 header: report 1.0.0, gate PASSED_WITH_WARNINGS (`QG-VAL-02`), risk MEDIUM, confidence 0.82,
0 / 1 / 5 / 5 findings. Run 1 gate decision: one HIGH finding (CON-001), no BLOCKING finding. It needed a TL
`override` or a Spec fix before Design. The Spec fixed it in 1.1.0 (run 2, Section 10).

### Run 1 summary

The requirements are precise, EARS-shaped, fully traced to BEH-01…07 and the NFRs, and carry the PO decisions
Q-S1…Q-S3. The main defect is in the verdict fallback (REQ-005): a Requirement or Feature that no REQ-004 rule decides
falls through to `implemented`, which contradicts the `implemented` definition in REQ-004, capability BEH-04 and the
domain model. The other findings are conflicts at edges (budget floor, absolute paths) and undefined cases.

### Run 1 — Section 1: Ambiguity Detection

**AMB-001 — MEDIUM — REQ-005 AC2, REQ-008 AC1/AC2, REQ-010**
Evidence: REQ-002 AC1 "under each Feature, the files its `scope_paths` cover"; REQ-005 AC2 "a file takes that of its
Feature"; PO decision Q-S1 "inherit from the traced-from item, worst verdict wins". A file covered by two Features (or
a Feature implementing two matched Requirements) is either one Pack item with two parents or two items with the same
id. The text does not say which, and "worst verdict wins" is in the PO note but not in any acceptance criterion.
REQ-008's id tie-break and dropped-id list assume unique ids.
Correction: add to REQ-005: "When a Pack item traces from more than one item, the system shall give it the first of
`gap`, `stale`, `unspecified`, `implemented` among their verdicts." Add to REQ-002 or Definitions: "Each Pack item id
appears at most once in a Context pack" (or state that it repeats per parent and how REQ-008 counts it).

**AMB-002 — MEDIUM — REQ-004 AC3/AC5, REQ-009**
Evidence: "Code file: a file whose extension is the extension of at least one file the Codegraph index lists."
When the Codegraph index is degraded (`codegraph missing` / `not initialized`), no file is a code file, so REQ-004 AC3
never yields `gap` for code files and AC5 ("whose code files all have indexed symbols") holds vacuously: every traced
Requirement becomes `implemented`. REQ-009 only forbids "no prior art"; it does not say what verdicts mean while a
source is degraded. This is the fail-open path BEH-06 is meant to close.
Correction: add to REQ-009: "While the Codegraph index is degraded, the system shall not give the verdict
`implemented` to any Pack item whose verdict depends on indexed symbols, and shall mark it `<chosen verdict>`" (PO
choice: `gap`, or a fifth marker such as `unverified` — the latter needs a domain-model change).

**AMB-003 — MEDIUM — REQ-004 AC1**
Evidence: "When a Feature's recomputed `evidence_hash` differs from its recorded `evidence_hash`". Capability:
"244/248 features carry a hash". For a Feature with no recorded hash (not `passing`), "differs" is undefined.
Correction: add "If a Feature has no recorded `evidence_hash`, then the system shall <not give it `stale` | give it
`stale`>" (pick one).

**AMB-004 — LOW — REQ-006 AC1, REQ-008 AC1**
Evidence: "ceil(UTF-8 byte length of the full output / 4)". The printed size and the dropped-id list are part of the
output they measure, so the size is a fixed point, and REQ-008's "longest prefix that fits" must be computed with the
dropped list of that prefix.
Correction: state "the size is computed over the output with the size field included; when the number's digit count
changes the result, the system shall use the larger value", and "fits" means the whole output for that prefix,
dropped-id list included, is within budget.

### Run 1 — Section 2: Duplicate Requirements

**DUP-001 — LOW — REQ-010 AC2 / REQ-012 AC4**
Evidence: REQ-010 "shall not print ... absolute paths"; REQ-012 "the path shall be repository-relative with forward
slashes". Same constraint in two requirements.
Correction: keep it in REQ-012 and cite it from REQ-010, or accept the overlap (they will share one test).

### Run 1 — Section 3: Missing Domain Model Definitions

**DOM-001 — LOW — domain-model.md "Context pack" (not a requirement defect)**
Evidence: domain model, Pack item: "symbol id form: Spec"; header: "REQ ids are not cited yet"; Context pack
relationship: "cited by phase artifacts through `context_refs` (carrier: Spec/Design)". Requirements now pin
`sym:<repo-relative path>:<line>:<symbol name>` (Definitions), and `context_refs` is out of scope here (capability Out of
Scope, slice `context-pack-adoption`, Q4 open).
Correction (Domain agent, non-blocking, may be done with the next domain touch): record the `sym:` id form, cite
REQ-004/REQ-005 for Contrast verdict, and mark the `context_refs` relationship "pending, `context-pack-adoption`".
This finding does not invalidate the Domain phase: no entity, attribute or invariant the requirements use is missing
or contradicted by the domain model. (CON-001 is a spec defect; the domain model's `implemented` definition is the
correct one.)

### Run 1 — Section 4: Conflicting Requirements

**CON-001 — HIGH — REQ-005 AC2/AC3 vs REQ-004 AC5, capability BEH-04, domain model Contrast verdict**
Evidence: REQ-005 AC2 inherits only "an AC or spec section ... a file ... a symbol"; AC3: "If a Pack item has no item
to trace from and no REQ-004 rule decides it, then the system shall give it the verdict `implemented`." No REQ-004
rule decides (a) a Requirement whose Features are all `stale` or have `gap` files (AC2 covers only "no Feature"),
(b) a Feature that is not `stale` but has missing files. Both fall to AC3 and get `implemented`, and their ACs and spec
sections inherit it. REQ-004 AC5, BEH-04 and the domain model define `implemented` as "traced to a Feature whose files
exist and have indexed symbols, and that is not `stale`". A stale or broken Requirement would be reported as
`implemented` and sorted last by REQ-008 — the drift this slice exists to show.
Correction: add to REQ-004 (or REQ-005): "When a Requirement has Features and none meets the REQ-004 `implemented`
conditions, the system shall give it the worst verdict among its Features and their files", and "a Feature that is not
`stale` takes the worst verdict among its files". Restrict REQ-005 AC3's `implemented` fallback to items with no
parent and no rule, and state which item types can reach it.

**CON-002 — MEDIUM — REQ-007 vs REQ-008 AC4**
Evidence: REQ-007 "the system shall produce output of at most `n` estimated tokens" (unconditional); REQ-008 AC4 "still
print all of them, keep 0 items, and state `over budget`" (output above `n`). A test derived from REQ-007 fails on
the case REQ-008 AC4 requires.
Correction: REQ-007: "...at most `n` estimated tokens, except in the case REQ-008 AC4 defines."

**CON-003 — MEDIUM — REQ-002 AC3 vs REQ-010 AC2 / REQ-012 AC4**
Evidence: REQ-002 AC3 "list it as `invalid scope path`"; REQ-010 AC2 "shall not print ... absolute paths". Whether
the absolute entry itself is printed is not said; printing it breaks REQ-010/REQ-012 (and leaks another machine's
home path, capability "3 are absolute paths from another machine").
Correction: "...list `invalid scope path` with the Feature id and the entry's index in `scope_paths`, and shall not
print the path."

### Run 1 — Section 5: Undefined Actors or Behaviors

**ACT-001 — LOW — Q-S4 (no REQ)**
Evidence: "Q-S4 ... exit 0 whenever a pack prints ..., exit 2 on a usage error, including a `--budget` that is not a
positive integer. Design records it ...; it is not a separate requirement." The behavior is PO-accepted and testable
but has no acceptance criterion, so no test is derived from it.
Correction: add it as an AC to REQ-007 (invalid `--budget` → exit 2) and REQ-009 (degraded pack → exit 0), or confirm
Design's contract is the test source.

Actor: "Pipeline agent" is defined in capability Actors; no other finding.

### Run 1 — Section 6: EARS Format Violations

**EARS-001 — LOW — REQ-001 AC3, REQ-012 AC4**
Evidence: "When the system prints an excerpt, the excerpt shall be ..."; "When the system prints a path, the path
shall be ...". The subject of `shall` is not the system.
Correction: "...the system shall print the text of that node's Knowledge index chunk and not the full file";
"...the system shall print it repository-relative with forward slashes."

All other criteria follow event (`When`), unwanted (`If ... then`), state (`While`) or ubiquitous form.

### Run 1 — Section 7: Non-Functional Requirement Quality

None. REQ-011 states the measure (nearest-rank p95 over 10 warm runs, ≤ 3.0 s, `sync --check` included) and the
procedure; the target is a PO-accepted assumption, recorded as such. REQ-012 is testable per AC. Spot check:
`sync-knowledge.mjs:178-196` (`--check`) only reads and exits; it writes nothing, consistent with REQ-012 AC1.

### Run 1 — Section 8: Traceability Gaps

None blocking. Every REQ cites its BEH/NFR source; the Coverage table maps BEH-01…07 and both NFR groups. Success
metrics map to REQ-010 (byte-identical), REQ-007/008 (budget, dropped ids), REQ-009 (no "no prior art"), REQ-003
(0 vendored as `unspecified`). ACT-001 covers the one untraced PO decision.

### Run 1 — Section 9: Risk Assessment Details

**RSK-001 — MEDIUM** — CON-001 + AMB-002: the verdict logic can report drift as `implemented`. Impact: agents trust a
false `implemented` and skip reading the files the pack should flag. Mitigation: fix REQ-005 before Design, or Design
pins the "worst of Features" rule and the Test agent adds a fixture with a stale-only Requirement and a degraded
codegraph.

### Run 1 — Section 10: Prior Finding Resolution Check

No prior `spec-validation-report.md` for this slice. Spec anti-pattern report (`anti-patterns.md`, Spec phase): score
1.0, 0 unresolved; the findings above are semantic conflicts outside AP-1…AP-8 and do not change that score.

### Run 1 — Section 11: Agile Governance Recommendation

- Governance model: PEER-REVIEW-ONLY (as declared), with one TL checkpoint: an `override` session acknowledging
  CON-001, or a Spec revision 1.0.1 fixing CON-001 (recommended; small edit to REQ-004/REQ-005).
- Rationale: 0 BLOCKING, 1 HIGH with a one-sentence correction; MEDIUM findings can be resolved in the same revision.
- SLA: resolve CON-001 before Design starts; MEDIUM findings before the Test phase derives tests.
