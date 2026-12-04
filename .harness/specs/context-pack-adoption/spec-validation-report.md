# Spec Validation Report: context-pack-adoption

**Author:** asdd-validation-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent; `node cli/bin/asdd.mjs knowledge trace|sync`,
`node cli/bin/asdd.mjs check`, targeted reads and greps of the working tree; codegraph MCP not connected this run)

| Field | Value |
|---|---|
| Report version | 4.0.0 (run 4; runs 3, 2, and 1 kept below as history) |
| Date | 2026-12-04 |
| Requirements validated | `requirements.md` 1.3.2, Status READY, REQ-001…REQ-006 (all MUST). Run 4 covers only the 1.3.2 amendment made during QA: the Definitions "Reference reads" and "Phase input", Appendix A rule (10) and its knowledge row, REQ-001 AC6, and REQ-005 AC3 |
| Slice | `context-pack-adoption` |
| Gate decision | PASSED (`QG-VAL-04`) |
| Risk assessment | LOW |
| Validation confidence score | 0.88 |
| Auto-approval eligible | No (governance PEER-REVIEW-ONLY) |
| Blocking / High / Medium / Low | 0 / 0 / 0 / 1 new in run 4 |

Entry gate (`QG-DEC-09`): the spec gate is PASS (session 022).

Uncertainty factors:
1. Run 4 is scoped to the amendment, as instructed. The criteria that 1.3.2 leaves unchanged were validated in runs
   2 and 3.
2. REQ-005 AC3 now takes its meaning from `design.md` §3.3. If that design section is later edited, the requirement's
   meaning changes without a new spec version.

## Gate Decision

PASSED. Run 4 finds no BLOCKING and no HIGH finding, and the validation confidence is 0.88 (≥ 0.75), so `QG-VAL-04`
applies. `QG-VAL-05`: no run had a BLOCKING finding. The run-3 findings AMB-011 and CON-004 are resolved, and ACT-004
was resolved in Design. The one new LOW finding (CON-005) is logged for the next revision. It is not a concern.

## Run 4 (requirements.md 1.3.2, 2026-12-04)

### Summary

The F-01 (a) change agrees with itself and with the rest of the spec. With `registry.json` and every
`.harness/specs/*/design.md` reclassified as phase inputs for the Knowledge agent:
- the "Reference reads" exception, the "Phase input" definition, rule (10), and the knowledge row all say the same
  thing;
- REQ-001 AC3 keeps reading phase inputs in full, so the Knowledge agent keeps both;
- rule (8) counts both files on both sides of REQ-006, so the Knowledge profile's after total will exceed its before
  total by the size of the pack. REQ-006 AC3 lists such profiles, and the pass decision stays on the sum, so this is
  not a defect.

The shipped Knowledge profile already matches: `cli/agents/asdd-knowledge-agent.md:61` says "still read
`registry.json` … in full", and its Inputs table marks `registry.json` and `.harness/specs/*/design.md` Mandatory
(`:102`, `:104`). The other profiles are unchanged; rule (10) says so in its last sentence.

### Run-3 Finding Resolution Check

| Run-3 ID | Severity | Status | Evidence |
|---|---|---|---|
| ACT-004 | MEDIUM | RESOLVED (Design) | `design.md` §3.5 and line 63: `measure-boot-context.mjs` has "a write mode and a print-only `--check` mode" |
| AMB-011 | LOW | RESOLVED | REQ-001 AC6: "the Pipeline agent shall make the reference reads its profile lists as replaced (REQ-001 AC7)" |
| CON-004 | LOW | RESOLVED (residual CON-005) | REQ-005 AC3: "cannot be determined, meaning exactly one of the failure outcomes F1…F6 of `design.md` §3.3 … after the run's first session-file append, a null is correct only for those outcomes" |

Findings still deferred: DOM-002 (Domain) and CON-002, RSK-002, RSK-003 (Design). The manifest shows `domain` and
`design` PASS, so those phases have handled them.

### Findings

**CON-005 — LOW — REQ-005 AC3 vs `design.md` §3.3 F6 and REQ-005 AC5**
Evidence: AC3 says "meaning exactly one of the failure outcomes F1…F6 … then the kit shall write `slice_id` and
`phase` as null". `design.md:153` defines F6 as "host not usage-exposing (no transcript): rule 1 or null (AC5)", and
REQ-005 AC5 says "with `slice_id` and `phase` attributed by the same rule or null". Under F6, the design and AC5 allow
a non-null slice through rule 1 (`HARNESS_SLICE_ID`), but AC3 requires null. The conflict only touches the hook span
on Cursor and Devin, which carries no usage, and it does not affect SM-1. "Exactly one of" also reads as if two
outcomes at once were excluded.
Correction: "…meaning one of the failure outcomes F1…F5 of `design.md` §3.3 (F6 follows AC5)…". Alternatively, keep
F6 in the list and add "except F6, where AC5's rule 1 applies".

No other defects in the amended text. No DUP, DOM, EARS, NFR, or TRC findings. All amended ACs remain When/If…shall
statements, and the Changelog 1.3.2 entry traces both changes to F-01 (a) and Q-D3.

---

## Run 3 (requirements.md 1.3.1, 2026-11-29) — history

Run 3 header: report 3.0.0, gate PASSED (`QG-VAL-04`), confidence 0.85, new 0 BLOCKING / 0 HIGH / 1 MEDIUM (ACT-004) / 2 LOW.

### Summary

Version 1.3.1 resolves all five run-2 findings, and each fix matches the PO and Tech Lead answers (Q-V6, Q-V7 a,
Q-V8). The fix for ACT-003 creates one new MEDIUM finding: QA is told to re-run a tool whose only stated behavior is
writing `measurement.md`, a file outside QA's write boundary. The other two findings are minor: a garbled sentence in
REQ-001 AC6, and an unclear precedence between REQ-005 AC1 and AC3.

### Run-2 Finding Resolution Check

| Run-2 ID | Severity | Status | Evidence in 1.3.1 |
|---|---|---|---|
| ACT-003 | HIGH | RESOLVED; new ACT-004 | REQ-006 Actor "Implementation agent (builds the tool, writes `measurement.md`); QA agent (re-runs and compares in `spec-coverage-report.md`)"; AC1, AC2, AC4 name "the tool"; new AC5. Implementation may write it as a task `scope_paths` output (`asdd-implementation-agent.md:57`) |
| AMB-009 | MEDIUM | RESOLVED | REQ-005 AC1 and AC2 give spans "emitted at or after the run's first session-file append" the slice and allow null before it (TL Q-V8). AC8 counts the same spans. SM-1 uses the same rule |
| CON-003 | MEDIUM | RESOLVED | REQ-006 AC2 "(no regression; PO decision Q-V6 …)". `capability.md:39` "the no-regression gate confirmed by the PO in Q-V6". The two documents now agree |
| AMB-010 | LOW | RESOLVED (wording defect in AC6, see AMB-011) | REQ-001 AC5 and AC6 fall back to "the reference reads its profile lists as replaced (REQ-001 AC7)" |
| TRC-003 | LOW | RESOLVED | The requirements header's uncertainty factor (3) now reads "capability aligned to Q-V5 (b)/(c) and Q-V6" |

Findings deferred in run 2 stay deferred: DOM-002 to the Domain agent; CON-002, RSK-002, and RSK-003 to Design.

### Section 1: Ambiguity Detection

**AMB-011 — LOW — REQ-001 AC6**
Evidence: "then the Pipeline agent shall make the reads of the reference reads its profile lists as replaced (REQ-001
AC7)". The text-substitution edit doubled "reads of the reference reads". The meaning can still be recovered from
AC5.
Correction: "…shall make the reference reads its profile lists as replaced (REQ-001 AC7) and shall state…".

### Section 4: Conflicting Requirements

**CON-004 — LOW — REQ-005 AC1 vs AC3**
Evidence: AC1 says the kit "shall give every such span emitted at or after the run's first session-file append the
`slice_id` and `phase` of that slice". AC3 says "If the slice a run worked on cannot be determined, then the kit shall
write `slice_id` and `phase` as null". After the append, AC1 requires the slice, while AC3 allows null when the slice
cannot be determined. A test can't tell whether a null after the append is a defect. SM-1's 95% allows such nulls
after ship, but AC8 sets no threshold.
Correction: add to AC3: "…this includes spans emitted at or after the append only when attribution fails (AC6);
otherwise AC1 applies". Alternatively, state the in-slice fixture expectation in AC8 (for example, 100% on the
fixture).

### Section 5: Undefined Actors or Behaviors

**ACT-004 — MEDIUM — REQ-006 AC1 vs AC5**
Evidence: AC1 says "the tool shall write `.harness/specs/context-pack-adoption/measurement.md`". AC5 says "the QA agent
shall re-run the measurement tool … on the same commit and shall record in `spec-coverage-report.md` whether its
totals match `measurement.md` (… no change to the QA Operational Boundary)". The only behavior the spec gives the tool
is writing `measurement.md`. When QA re-runs it, QA rewrites a spec file. QA's boundary is "writes only
`spec-coverage-report.md` and session files. Read-only on … specs" (`cli/agents/asdd-qa-agent.md:53`), and its
negative check (`:161`) then fails. If the re-run reproduces `measurement.md` byte for byte, git shows no change. But
the AC1 contents include the `by_phase` output "at that time", which changes between runs, so the file will differ.
Correction: add to AC1 or AC5: "The tool shall also print the totals to stdout without writing any file (for example
`--check`); the QA agent shall use that mode". Alternatively, have QA write the re-run's output only into
`spec-coverage-report.md`.

### Sections 2, 3, 6, 7, 8

No new findings in the changed criteria.
- **EARS:** REQ-005 AC1 and AC2 use "may write them as null" as a permission inside a shall statement. The trigger and
  the mandatory response are still present, so this is not a violation. REQ-006 AC5 is a When/shall statement.
- **Domain:** no new entities. "Implementation agent" and "QA agent" are profile names.
- **Traceability:** REQ-005 and REQ-006 cite AMB-009, CON-003, ACT-003, and the answers Q-V6, Q-V7, and Q-V8.

### Section 9: Risk Assessment Details

The main risks were resolved in runs 1–2 (RSK-001), or are deferred to Design (RSK-002, RSK-003) and informational
(RSK-004, RSK-005). RSK-006 (a weak no-regression gate) is now a recorded PO decision (Q-V6). Run 3 adds no new risk.

### Section 10: Agile Governance Recommendation

- **Model:** PEER-REVIEW-ONLY, with Tech Lead sign-off for ACT-004 through an `override` of the validation gate.
- **Path:** Design takes ACT-004 as a design decision (a print-only mode for the tool) and CON-004 as a test-fixture
  rule. The Spec agent fixes AMB-011 and CON-004 in the next revision. No further validation run is needed unless an
  AC's meaning changes.
- **Handoffs:** to `asdd-domain-agent` (DOM-002, the four pending terms) with this report, then to
  `asdd-design-agent` (ACT-004, CON-002, RSK-002, RSK-003, the BEH-05 signal). Task Planning: REQ-001 waits for
  `context-pack-stale-owner` DONE, and `measurement.md` goes in an Implementation task's `scope_paths`.

### Questions for PO / Tech Lead (run 3)

- **Q-V9 (Tech Lead, ACT-004):** Do you accept that the measurement tool has a print-only mode for QA's re-run, to be
  fixed in Design?

---

## Run 2 (requirements.md 1.3.0, 2026-11-29) — history

Run 2 header: report 2.0.0, gate PASSED_WITH_WARNINGS (`QG-VAL-02`), confidence 0.82, new 0 BLOCKING / 1 HIGH (ACT-003) / 2 MEDIUM / 2 LOW.

### Summary

Versions 1.2.0 and 1.3.0 resolve every run-1 finding in scope. Each finding appears in the Changelog with its fix, and
I checked each fix against the AC text.

- **Before set:** Appendix A now defines it, and its rules give the same file list to anyone who follows them.
- **Degraded pack:** the definition matches the code (`context-pack.mjs:832`, `degraded:` lines).
- **REQ-006:** now a no-regression check, consistent with the aligned capability (BEH-06 and Success Metrics marked
  superseded).

The fix for TRC-002 introduced one new defect. It makes the QA agent write `measurement.md`, which is outside QA's
Operational Boundary. Smaller new findings:
- When an early usage span of a slice-bound run counts as attributed.
- Who decided the no-regression threshold.
- A stale uncertainty factor.
- The fallback refers to a profile text that installed projects cannot see.

### Prior Finding Resolution Check (run 1 → 1.3.0)

| Run-1 ID | Severity | Status | Evidence in 1.3.0 |
|---|---|---|---|
| AMB-001 | HIGH | RESOLVED | Definitions "Before set", "Kept reads", "After set"; Appendix A rules 1–9 and per-profile table; REQ-006 AC1 writes the resolved list and commit (Q-V2, Q-V5 b) |
| AMB-002 | MEDIUM | RESOLVED | REQ-001 AC5 "exits with any status other than 0, or prints a degraded pack"; Definition "Degraded pack" matches `context-pack.mjs:830-832` |
| AMB-003 | MEDIUM | RESOLVED | REQ-005 AC1 "runs on a `Stop` … cumulative token usage"; AC8 counts runs by their last usage span. Residual: AMB-009 (new) |
| AMB-004 | MEDIUM | RESOLVED | Definitions "Slice-bound run": "own tool calls"; a sub-agent append "counts only for that sub-agent run" |
| CON-001 | MEDIUM | RESOLVED | REQ-001 AC4 (Spec, Validation, Design read `domain-model.md` in full as gate input); Definitions "Reference reads" exclude it; Appendix A marks it G on both sides |
| ACT-001 | MEDIUM | RESOLVED | REQ-001 AC6 (query-mode fallback in output); REQ-003 AC3 "11 slice-mode profiles … query-mode profiles write no session file and no `context_refs`" |
| ACT-002 | MEDIUM | RESOLVED | Definition "Usage-exposing host" (`cost-lib.mjs:24`); REQ-005 AC1–AC2 scoped; AC5 states the Cursor/Devin result |
| TRC-001 | MEDIUM | RESOLVED | REQ-002 AC3 "no line of `cli/steering/knowledge.md` (the Queries table row included, KNO-03 included)"; Traceability cites `:27,41,50` |
| TRC-002 | MEDIUM | RESOLVED, with a new defect | In-slice checks (REQ-005 AC8 fixture, REQ-006 AC1–AC4 `measurement.md`) and Post-ship SM-1…SM-3 with owner and place. New: ACT-003 (QA boundary) |
| DOM-001 | MEDIUM | RESOLVED (spec side); Domain handoff | "Pipeline agent" flagged pending in Uncertainty Factors and Definitions; the `domain-model.md` entry is the Domain agent's |
| AMB-005 | LOW | RESOLVED | REQ-004 AC2 prefix finding; the definition excludes `slice:`, `session:`, `log:` |
| AMB-006 | LOW | RESOLVED | REQ-004 AC3–AC4 `info`, `warn`, `fail`; an invalid value gives WARN plus one finding |
| AMB-007 | LOW | RESOLVED | REQ-004 AC5 "and a cutover date is set" |
| AMB-008 | LOW | RESOLVED | REQ-001 AC1 exempts the profile, runtime-loaded files, and the `QG-DEC-09` check |
| CON-002 | LOW | DEFERRED → Design | Changelog 1.2.0 and Notes for Design: whether REQ-017 rules 1–2 remain valid is part of the BEH-05 signal decision; REQ-005 AC3 "shall not guess" binds it |
| EARS-001 | LOW | RESOLVED | REQ-005 AC8 "the measurement shall report"; REQ-006 AC2 "the QA agent shall record" |
| NFR-001 | LOW | RESOLVED | REQ-004 AC8 "p95 difference … over 10 runs" |
| NFR-002 | LOW | RESOLVED | REQ-005 AC6 "the hook that records the usage span" |
| DOM-002 | LOW | DEFERRED → Domain | boot step, usage span, `context_refs`, Pipeline agent still absent from `domain-model.md` (`grep -c` 0 / 0 / pending / 0) |
| RSK-001 | MEDIUM (risk) | RESOLVED | Q-V3: REQ-001 AC5 records the fallback in `evidence`, "not in `concerns`" |
| RSK-002 | MEDIUM (risk) | DEFERRED → Design | Notes for Design: remedy when the sensor severity is `fail` |
| RSK-003 | MEDIUM (risk) | DEFERRED → Design | Notes for Design: `cost-lib.mjs:22` 1 MiB window vs SM-1/SM-2 |
| RSK-004, RSK-005 | LOW (risk) | INFORMATIONAL | `context-pack-stale-owner` still in discovery; sub-agent capture path is still Design's |

### Section 1: Ambiguity Detection

**AMB-009 — MEDIUM — REQ-005 AC1, AC2 vs AC8**
Evidence: AC1 says the span's `slice_id` and `phase` "are those of the slice the run worked on when the run is
slice-bound". By definition, a run is slice-bound because its own tool calls "appended at least one session file".
Agents usually append that file at the end of the phase, so the Stops before it come before the defining event. AC1,
read per span, asks the kit to attribute those early spans too. AC8 checks only "the share whose last usage span has
non-null `slice_id` and `phase`". cost-lib gives each snapshot's delta to that snapshot's slice
(`cost-lib.mjs:8-10`), so early null spans put their tokens in the `null` row of `by_phase` (SM-2) even when SM-1
passes.
Correction: state the rule for every span. For example: "Each usage span emitted at or after the run's first
session-file append shall carry that slice; spans before it may be null". Or require every span of the run to carry
the slice, and leave the signal to Design. Make AC8 test the same rule.

**AMB-010 — LOW — REQ-001 AC5, AC6**
Evidence: the fallback is "shall make the reads of its pre-adoption profile". Definitions define the pre-adoption
profile as "the text of a profile at commit `6783123`". An installed project's agent has no kit git history. After AC7
ships, its profile no longer lists those reads as boot reads.
Correction: "…shall make the reference reads its profile lists as replaced (REQ-001 AC7)".

### Section 2: Duplicate Requirements

No findings.

### Section 3: Missing Domain Model Definitions

No new findings. DOM-002 is deferred to the Domain agent (see the table above). "QA agent" (the REQ-006 actor) is a
profile name, the same as the other agent names. It is not a new entity.

### Section 4: Conflicting Requirements

**CON-003 — MEDIUM — REQ-006 AC2 (no-regression threshold) vs `capability.md` Business Context and Success Metrics**
Evidence: requirements Changelog 1.3.0: "The PO set no new percentage; **interpretation by the main session, stated
as such:** the gated criterion is no regression". REQ-006 AC2: "no regression; main-session interpretation of PO
Q-V5, no percentage gated in this slice". `capability.md:38-40`, aligned by the main session, attributes the same rule
to the PO: "**Superseded 2026-11-29 (PO, spec Q-V5 b/c):** … so this slice gates on no regression". The two
documents disagree about who set the threshold of a gated MUST criterion. The option the PO accepted, Q-V5 (b) in
session 009, read "count kept reads on both sides and set a new target"; the PO did not name the target.
Correction: the PO confirms "no regression (summed after ≤ summed before)" as the REQ-006 gate, or names a
percentage (Q-V6). Then record it as a PO decision in both documents and remove "main-session interpretation".

### Section 5: Undefined Actors or Behaviors

**ACT-003 — HIGH — REQ-006 AC1, AC2, AC4**
Evidence: AC1: "the QA agent runs the measurement on the shipped profiles, the measurement shall write
`.harness/specs/context-pack-adoption/measurement.md`". AC2: "the QA agent shall record in `measurement.md`". The QA
profile (`cli/agents/asdd-qa-agent.md:53`) has this Operational Boundary: "writes only
`.harness/specs/<slice-id>/spec-coverage-report.md` and session files. Read-only on code, tests, and specs". Its
Convergence check 5 (`:161`) fails on any path changed outside that boundary. A gated MUST criterion is assigned to
an actor that its own profile forbids from producing the artifact. The QA phase would either break its boundary or
record `phase_blocked`. Also, no AC says who builds the measurement tool (script or command).
Correction (pick one):
- (a) Implementation builds the measurement and writes `measurement.md` as a task output. QA re-runs it, compares it
  with `measurement.md`, and records the result in `spec-coverage-report.md`. Reword AC1 and AC2 with that actor.
- (b) Add to REQ-001 AC7, or a new AC: "the QA profile's Operational Boundary also allows writing
  `.harness/specs/<slice-id>/measurement.md`".

### Section 6: EARS Format Violations

No findings. Every new or reworded AC (REQ-001 AC4–AC6, REQ-004 AC2–AC5 and AC8, REQ-005 AC1, AC5, AC8, REQ-006
AC1–AC4) has a When or If trigger and a shall response by a named actor or system.

### Section 7: Non-Functional Requirement Quality

No new findings. REQ-004 AC8 and REQ-005 AC6 are now measurable and bounded.

### Section 8: Traceability Gaps

**TRC-003 — LOW — requirements.md header, Uncertainty Factor (3)**
Evidence: "`capability.md` BEH-06 and Success Metrics still state ≥ 70%, superseded here … (capability not edited by
Spec)". `capability.md` has since been aligned: lines 38-40 mark the target superseded, line 102-106 BEH-06 says "no
regression", and lines 132-134 Success Metrics say "Boot context no larger than before". The uncertainty factor is
stale. Coverage row "Success Metrics: ≥ 70% | superseded" still matches.
Correction: in the next revision, reword factor (3) to "capability aligned to Q-V5 (b)/(c) on 2026-11-29; real
reduction unmeasured (Spec estimate ≈ 5%)".

Traceability is otherwise complete:
- `asdd knowledge trace req:context-pack-adoption:REQ-001` resolves.
- Coverage maps BEH-01…06, the NFRs, and Success Metrics, with SM-1…SM-3 for post-ship values.
- Downstream slice `context-pack-boot-scope` exists (`intent.md`, `tasks.md`, manifest) and names this slice as its
  dependency.

### Section 9: Risk Assessment Details

- **RSK-006 (LOW):** The no-regression gate is weak. Reference reads are replaced, and kept reads are equal on both
  sides. So the gate passes when the pack sum is at most the reference-read sum (Spec estimate before ≈ 4.23 M, after
  ≈ 4.04 M). It shows that the pack is not larger than what it replaces. It says nothing about savings, which belong to
  `context-pack-boot-scope`. This follows from Q-V5 and is not a defect.
- RSK-002 and RSK-003 are deferred to Design. RSK-004 and RSK-005 are informational (see the table).

### Section 10: Agile Governance Recommendation

- **Model:** PEER-REVIEW-ONLY, plus a Tech Lead `override` for this WARN.
- **Path:**
  1. The Tech Lead picks the ACT-003 option.
  2. The PO answers Q-V6 (CON-003).
  3. The Spec agent applies them, with AMB-009, AMB-010 and TRC-003, in 1.3.1. A run 3 is needed only if the AC
     wording changes beyond those corrections.
  4. Then the Domain agent (DOM-002), then Design (CON-002, RSK-002, RSK-003, the BEH-05 signal).

  To proceed now, Design takes ACT-003 and AMB-009 as open items under the override.
- **Handoffs:** to `asdd-domain-agent` with this report (DOM-002), then `asdd-design-agent`. The profile routes to
  the Domain agent when DOM- items are open, so that handoff is listed in the session concerns together with each
  open finding (`QG-VAL-02`).

### Questions for PO / Tech Lead (run 2)

- **Q-V6 (PO, CON-003):** Is "no regression (summed after ≤ summed before)" your gate for REQ-006, or do you want a
  percentage?
- **Q-V7 (Tech Lead, ACT-003):** Who writes `measurement.md`? Either (a) Implementation writes it and QA re-runs and
  compares, or (b) this slice widens QA's Operational Boundary.
- **Q-V8 (Tech Lead or Design, AMB-009):** Must the usage spans of a slice-bound run that come before its first
  session-file append carry the slice, or may they be null?

---

## Run 1 (requirements.md 1.1.0, 2026-11-29) — history

Run 1 header: report 1.0.0, gate PASSED_WITH_WARNINGS (`QG-VAL-02`), confidence 0.80,
0 BLOCKING / 1 HIGH / 9 MEDIUM / 9 LOW.

### Summary

Requirements 1.1.0 covers BEH-01…BEH-06 and the capability's NFRs. Every acceptance criterion uses an EARS keyword,
and the code facts the spec states hold in the working tree. One gated number is not reproducible: the ≥ 70% target in
REQ-006 depends on a "before" file set that the spec does not list. The other findings fall into four groups:

- Boot-step edge cases: exit codes other than 0 and 2, a degraded pack, and query-mode profiles that write no
  session file.
- A conflict between dropping whole-file `domain-model.md` reads and the gates that need the domain model.
- REQ-005 wording that does not match how Verify-on-Stop runs (once per turn, and only on runtimes that expose usage).
- Post-ship criteria with no named report or verifier.

### Section 1: Ambiguity Detection

**AMB-001 — HIGH — REQ-006 AC1, AC2**
Evidence: AC1: "the estimated tokens of the files the pre-adoption profile reads at boot (before)". The spec defines
the "Pre-adoption profile" (commit `6783123`) but not the set of files that profile "reads at boot". The profiles do
not give a fixed set:
- `cli/agents/asdd-validation-agent.md` Inputs lists a directory (`.harness/steering/`, Mandatory) and Optional rows.
- `asdd-qa-agent.md:66` Tier 1 lists "`AGENTS.md`, `.harness/steering/quality-gates.md` + binding, `requirements.md`,
  and the current working tree and test results".
- `asdd-refactor-agent.md:67` lists "the current working tree".

Two people running the measurement can pick different before sets and get different sums, so the gated ≥ 70% result
(AC2) can come out either way.
Correction: add a "Before set" definition, for example: "the files named in the Mandatory rows of the pre-adoption
profile's Inputs table and its Tier 1 list, resolved for the baseline slice; a directory counts as every `*.md`
directly in it [or: is excluded]; an Optional row counts when its file exists for the baseline slice; source code,
'working tree', and test results are excluded". Alternatively, commit the per-profile file list as a table, or as the
output of the measurement script, and cite that as the definition. State that the before set includes the phase input
and write target, so that both sides count them.

**AMB-002 — MEDIUM — REQ-001 AC3, AC4**
Evidence: AC3 covers "has exited 0" and AC4 covers "is not available or exits 2". No criterion covers any other exit
status (a crash with 1, a signal, a timeout). context-pack REQ-007 AC4 also says "When the system prints a Context
pack, degraded or not, it shall exit with status 0". So with a pack that states "no index" or a stale index, AC3 still
forbids the reference reads.
Correction: in AC4, replace "exits 2" with "exits with any status other than 0". Then add a PO decision (Q-V1) on
degraded packs, for example: "If the pack states a missing or stale Knowledge index, then the Pipeline agent shall
make the reads of its pre-adoption profile and shall state the fallback in `concerns`."

**AMB-003 — MEDIUM — REQ-005 AC1, AC5**
Evidence: AC1 says "When a Runtime hook host ends a main session". In the code, Verify-on-Stop records "the session's
cumulative token usage" on each Claude `Stop` (`cli/src/harness/verify-on-stop.mjs:96-108`; `cost-lib.mjs:8`
"consecutive snapshots in time order"). `spans.jsonl` holds 169 usage spans for 9 runtime sessions, up to 37 for one
session. The trigger "ends a main session" therefore does not match the code: one session emits many usage spans.
AC5 then says "95% of the usage spans of slice-bound runs", which counts spans rather than runs, so a long session
weighs more.
Correction: in AC1, use "When Verify-on-Stop runs on a `Stop` of a main session of a slice-bound run, the kit shall
record the session's cumulative usage in a usage span whose …". In AC5, state the unit, for example: "at least 95% of
the usage spans" or "at least 95% of slice-bound runs, counted by runtime session id".

**AMB-004 — MEDIUM — Definitions "Slice-bound run", REQ-005 AC1, AC5**
Evidence: "a run is slice-bound when it appended at least one session file under
`.harness/state/slices/<slice-id>/sessions/` of exactly one slice". In this repository, the main (coordinator) session
dispatches phase sub-agents, and the sub-agent writes the session file (sessions 003, 006). The definition does not
say whether a file that a sub-agent appended also makes its parent main session slice-bound. That choice changes the
AC5 denominator, and with it which coordinator tokens a slice is charged.
Correction: "A run is slice-bound when its own tool calls appended at least one session file of exactly one slice. A
session file appended by a sub-agent run counts only for that sub-agent run."

**AMB-005 — LOW — Definitions "Knowledge-index node id", REQ-003 AC1, REQ-004 AC2**
Evidence: The definition allows only `req:`, `ac:`, `spec:`, `feature:`, and `file:`. `cli/steering/knowledge.md:31-32`
also lists `slice:`, `session:`, and `log:` as node ids. REQ-004 AC2 reports only ids that do not resolve, so a
`slice:…` or `session:…` id passes the sensor even though REQ-003 does not allow it.
Correction: add to REQ-004: "…and one finding for each entry whose prefix is not one of `req:`, `ac:`, `spec:`,
`feature:`, `file:`". Otherwise, rename the definition to "citable node id" and allow the other prefixes in REQ-003.

**AMB-006 — LOW — REQ-004 AC3, AC4**
Evidence: "the validator shall use the severity set in `.harness/config/project.json`". The allowed values are not
listed, and a value outside them has no defined result. Today `project.json` uses `"drift": {"contract": "warn"}` as
its pattern.
Correction: list the values, for example `info | warn | fail`. Add: "If the configured severity is not one of them,
then the validator shall report its findings as WARN and one finding naming the invalid value."

**AMB-007 — LOW — REQ-004 AC5 vs AC7**
Evidence: AC7 says "sets no cutover date … shall report no per-session finding". AC5 says "If no Knowledge index exists
… report one INFO finding naming the missing index". When neither the cutover date nor the index exists, the spec does
not say whether the INFO finding is reported.
Correction: append to AC5: "…when at least one session is in scope (a cutover date is set)". Or state that the INFO
finding is reported regardless.

**AMB-008 — LOW — REQ-001 AC1, AC2**
Evidence: "shall run `asdd context <slice-id>` before any other context read". Several reads come before any agent
action: the runtime loads `AGENTS.md`, `CLAUDE.md`, and `inclusion: auto` steering, and the agent reads its own
profile. `QG-DEC-09` also requires reading the manifest `gates` "Before starting a phase". AC1 does not say whether
these reads count as "context reads".
Correction: "before any context read other than its profile, the files the runtime loads, and the manifest gate check
(`QG-DEC-09`)".

### Section 2: Duplicate Requirements

No findings. `asdd knowledge search "context_refs session sensor cutover"` returned only this slice's own nodes. The
only overlap is REQ-001 AC6, which cites context-pack REQ-007 and REQ-011 on purpose and does not re-specify them.

### Section 3: Missing Domain Model Definitions

**DOM-001 — MEDIUM — REQ-001, REQ-002, REQ-003 (Actor)**
Evidence: "**Actor:** Pipeline agent". `grep -c "Pipeline agent" docs/architecture/domain-model.md` prints 0. The term
is defined only in `.harness/specs/context-pack-adoption/glossary.md:34` and `context-pack/glossary.md:30`.
requirements.md flags boot step, usage span, and `context_refs` as pending, but not "Pipeline agent".
Correction: the Domain agent adds **Pipeline agent** (Actor: one of the 13 profiles running a phase, with slice mode
and query mode) to `domain-model.md`. Until then, the Spec agent adds it to the requirements' Uncertainty Factors
(`QG-SPC-03`).

**DOM-002 — LOW — REQ-001, REQ-003, REQ-005, REQ-006 (known pending)**
Evidence:
- "boot step (pending domain term)", "`context_refs` (pending domain term)", "usage span (pending domain term)".
- `domain-model.md`: "boot step" 0 hits, "usage span" 0 hits; `context_refs` appears only as "**pending, owned by
  slice `context-pack-adoption`**" (line 132).
- "Slice bundle" is defined at line 134, so REQ-002's entity exists.
Correction: none in requirements.md. Handoff to the Domain agent: add the three terms. This finding stays open until
then.

### Section 4: Conflicting Requirements

**CON-001 — MEDIUM — REQ-001 AC3, Definitions "Reference reads" and "Phase input", vs QG-SPC-03 and the Validation profile**
Evidence: Reference reads include "`docs/architecture/domain-model.md` read as reference". A phase input is limited to
"the files under `.harness/specs/<slice-id>/`". AC3 says "the Pipeline agent shall not make the reference reads".

The Spec and Validation profiles list `docs/architecture/domain-model.md` as a Mandatory input
(`cli/agents/asdd-spec-agent.md` Inputs; `asdd-validation-agent.md:98`). Their gates need it:
- `QG-SPC-03`: "a requirement names a domain entity absent from the domain model".
- The DOM- section of this report.

The domain model is neither a phase input nor a write target for these profiles, so AC3 removes their whole-file read
of it. Pack items are `req:`, `ac:`, `spec:`, `feature:`, `file:`, or `sym:` (`domain-model.md:133`), so the pack does
not guarantee that the domain model is in it. The definition limits reference reads to "whole-file" reads, so a grep
stays allowed, but no AC says that.
Correction: add to REQ-001: "A Pipeline agent whose gate checks entities against the domain model (Spec, Validation,
Design, Domain) shall read `docs/architecture/domain-model.md` as a gate input; this read is not a reference read."
Count it on the after side of REQ-006 for those profiles. Otherwise, state explicitly that these agents look up domain
terms by targeted search, not by a whole-file read.

**CON-002 — LOW — REQ-005 AC1, AC3 vs telemetry-emitters REQ-017 (`cli/src/harness/telemetry-lib.mjs:288-305`)**
Evidence: Rule 2 of `attribute()` reads: "exactly one `in_progress` slice in registry.json -> that slice + its manifest
phase". REQ-005 AC3 says "If the slice a run worked on cannot be determined, then the kit shall write `slice_id` and
`phase` as null". BEH-05 adds "never guessed". Under rule 2, a run that is not slice-bound is still attributed whenever
exactly one slice is in progress. "Notes for Design" says that AC1 "changes the outcome", but it does not say whether
rule 1 (`HARNESS_SLICE_ID`) and rule 2 stay.
Correction: add to REQ-005: "This requirement supersedes telemetry-emitters REQ-017 rule [2 | 1 and 2]". Otherwise,
state that rules 1 and 2 remain valid signals.

### Section 5: Undefined Actors or Behaviors

**ACT-001 — MEDIUM — REQ-001 AC4, AC5; REQ-003 AC3 (query-mode profiles)**
Evidence: AC4: "shall state the fallback and its cause in the `concerns` of its next session file". REQ-003 AC3: "each
of the 13 profiles shall instruct its Pipeline agent to write `context_refs` on its `phase_completed` session".
`asdd-shaping-agent.md` and `asdd-spike-researcher.md` contain no session-file or `phase_completed` instruction
(`grep -i "session file\|phase_completed\|sessions/"` finds 0 hits). Neither profile has a slice, so neither writes a
session file. The behavior is unrealizable for 2 of the 13 profiles.
Correction: in REQ-001 AC4, add: "A query-mode Pipeline agent shall state the fallback and its cause in its output
artifact (pitch or spike report)". Change REQ-003 AC3 to "each of the 11 slice-mode profiles". For query-mode
profiles, either drop `context_refs` or say where they are written.

**ACT-002 — MEDIUM — REQ-005 AC1, AC2**
Evidence: "When a Runtime hook host ends a main session …, the kit shall record that session's token usage". The
project's runtimes are `cursor`, `claude`, `devin` (`.harness/config/project.json`), but token usage is read only for
Claude Code: `cost-lib.mjs:24` `USAGE_RUNTIMES = ['claude']`, "Every other runtime is `unknown`: never estimated". The
capability Actors line says "Cursor and Devin without usage data". Read literally, AC1 and AC2 cannot be met on two of
the three hosts.
Correction: "When a Runtime hook host whose hook exposes token usage (Claude Code; `USAGE_RUNTIMES`) ends …". Also
state the expected result on Cursor and Devin: no `attributes.usage`, with `slice_id` and `phase` attributed or null.

### Section 6: EARS Format Violations

**EARS-001 — LOW — REQ-005 AC5, REQ-006 AC2**
Evidence: REQ-005 AC5 reads "…at least 95% of the usage spans of slice-bound runs shall have non-null `slice_id` and
`phase`". REQ-006 AC2 reads "the sum of after … shall be at most 30% of the sum of before". In both, the subject of
"shall" is a data quantity, not the system or an actor.
Correction: REQ-005 AC5: "…the measurement shall report the share of usage spans with non-null `slice_id` and `phase`,
and the share shall be at least 95%". Reword REQ-006 AC2 the same way, with "the measurement shall report".

### Section 7: Non-Functional Requirement Quality

**NFR-001 — LOW — REQ-004 AC8**
Evidence: "the validator shall add at most 1 s to its wall time". The AC gives no statistic (single run, median, or
p95), no number of runs, and no comparison method.
Correction: "…at most 1 s, measured as the p95 difference in `asdd check` wall time with and without the validator,
over 10 runs on this repository".

**NFR-002 — LOW — REQ-005 AC6**
Evidence: "If attribution or usage capture fails, then Verify-on-Stop shall exit 0…". Sub-agent usage capture (AC2) is
a Design decision and may run in a different hook, such as a SubagentStop handler (none exists in
`.claude/settings.json` today, which has `Stop` only). As written, the fail-open rule would not bind that hook.
Correction: "…then the hook that records the usage span shall exit 0, shall write its payload unchanged, …".

### Section 8: Traceability Gaps

**TRC-001 — MEDIUM — REQ-002 AC3**
Evidence: AC3 says "KNO-03, `cli/agents/asdd-spec-agent.md`, and `cli/agents/asdd-implementation-agent.md` shall call
the `asdd knowledge slice` output 'slice bundle'". `cli/steering/knowledge.md:27` (the Queries table) also says
"**context pack without opening files**" for `asdd knowledge slice`, and AC3 does not cover it. The domain model's
Terms to avoid names "(KNO-03, lines 27 and 41)" (`domain-model.md:158-161`). The rename can pass AC3 and still leave
the wrong term in the file. I verified the other cited lines: spec-agent `:85`, implementation-agent `:72` and `:92`,
and knowledge `:41` and `:50`. The `cli/` and `.agents/`/`.harness/` copies are byte-identical today.
Correction: in AC3, change "KNO-03" to "`cli/steering/knowledge.md` (the Queries table row and KNO-03)", or "no line of
`cli/steering/knowledge.md`".

**TRC-002 — MEDIUM — REQ-005 AC5, REQ-006 AC4, AC5**
Evidence: REQ-005 AC5 says "When the usage spans … are counted at the REQ-006 report". REQ-006 AC4 says "When at least
5 slices have written a `phase_completed` session at or after the cutover date, the report shall list…". These
triggers happen only after the slice ships. The QA and Knowledge phases of this slice cannot observe them. The spec
does not say what "the report" is: no path, no owner, no time it is produced. REQ-004 AC7 adds that with no cutover
date, the population is empty.
Correction: name the report artifact (path) and its owner, for example the Tech Lead or the Knowledge agent of a later
slice. State what QA verifies inside this slice: the measurement and attribution logic on fixtures. State where the
live values are recorded later, for example a `checkpoint` session on this slice, or a follow-up intent. Otherwise,
move AC5 and AC4 to Success Metrics and keep only the mechanism ACs as MUST.

Traceability itself is complete: `asdd knowledge trace req:context-pack-adoption:REQ-001` resolves. The Coverage table
maps BEH-01…06, the NFRs, and the Success Metrics, and I found no orphan REQ.

### Section 9: Risk Assessment Details

- **RSK-001 (MEDIUM):** Every boot fallback forces a gate WARN. REQ-001 AC4 puts the fallback in `concerns`, and
  `manifest.md:31` reads "`phase_completed` with non-empty `concerns` … gives `WARN`". Each phase that falls back then
  needs a Tech Lead `override` (`QG-DEC-09`). If this is intended, the PO and Tech Lead should confirm it (Q-V3).
- **RSK-002 (MEDIUM):** If the REQ-004 sensor is set to a failing severity, `asdd check` exits non-zero on any
  in-scope session without `context_refs`. The Stop hook blocks on that exit, so a human `phase_completed` written
  after the cutover would block every session until it is fixed. Session files cannot be edited (MAN-09), so the only
  remedy is a new session. Design should state what remedy is expected.
- **RSK-003 (MEDIUM, already noted for Design):** `cost-lib.mjs:22` reads only the last 1 MiB of `spans.jsonl`
  (`MAX_SPAN_BYTES = 1024 * 1024`). The `by_phase` report over ≥ 5 slices (REQ-006 AC4) and the pre-adoption snapshot
  cover different windows.
- **RSK-004 (LOW):** REQ-001 waits for `context-pack-stale-owner`, which is `in_progress`, lite, in phase discovery,
  and has only `intent.md` and `tasks.md`. REQ-002…006 do not depend on it.
- **RSK-005 (LOW, Design):** Usage capture for sub-agent runs (REQ-005 AC2) is not available today:
  `verify-on-stop.mjs:98` reads only `input.transcript_path`, and `.claude/settings.json` registers only `Stop`.
  REQ-005 AC4 holds today, because the main transcript carries no sub-agent entries (capability audit).

### Section 10: Prior Finding Resolution Check

This slice has no prior validation report, so `QG-VAL-05` does not apply. Discovery F-1 and F-2 and the Spec
anti-pattern run are resolved per `anti-patterns.md` (score 1.0). The dissent log has no entry for this slice.

### Section 11: Agile Governance Recommendation

- **Model:** PEER-REVIEW-ONLY, as declared in requirements.md, plus a Tech Lead `override` session for this WARN.
- **Rationale:** No finding is BLOCKING. AMB-001 decides how a gated number is computed, and AMB-002, ACT-001, AMB-004,
  and CON-001 need PO or Tech Lead choices. These are short text fixes for a requirements 1.2.0. They do not need a new
  discovery.
- **Recommended path:**
  1. The Spec agent applies AMB-001 and the MEDIUM corrections in 1.2.0.
  2. This agent revalidates (run 2).
  3. The Domain agent handles DOM-001 and DOM-002.
  4. Design follows.

  To proceed now, the Tech Lead records an `override` and Design takes AMB-001 as its first open item.
- **SLA:** The PO answers Q-V1…Q-V4 before Design starts.
- **Handoffs (profile routing):** to `asdd-domain-agent` for DOM-001 and DOM-002, with this report; then to
  `asdd-design-agent`. Per `QG-VAL-02`, the session lists each finding as a concern. The profile asks for the Domain
  handoff when DOM- findings exist, so it is added as one concern.

### Questions for PO / Tech Lead (run 1)

- **Q-V1 (PO, AMB-002):** When `asdd context` exits 0 with a degraded pack (no index or a stale index), should the
  agent fall back to its pre-adoption reads?
- **Q-V2 (PO, AMB-001):** Which files form the REQ-006 "before" set? For example: Mandatory Inputs plus Tier 1, with
  directories expanded or excluded, and Optional rows counted only when the file exists.
- **Q-V3 (Tech Lead, RSK-001):** Is a gate WARN on every boot fallback intended? Or should the fallback go in
  `evidence` instead of `concerns`?
- **Q-V4 (Tech Lead, CON-001):** Should Spec, Validation, and Design keep the whole-file read of `domain-model.md` as a
  gate input, or switch to targeted lookups?
