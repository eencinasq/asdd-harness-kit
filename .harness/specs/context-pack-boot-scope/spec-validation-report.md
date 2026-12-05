# Spec Validation Report: context-pack-boot-scope

**Author:** asdd-validation-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent; `node cli/bin/asdd.mjs context` (boot), `asdd knowledge`
ids check, `node -e` call of `steeringFrontMatter`, `git diff`, grep/sed of `requirements.md` 1.0.1, `capability.md`,
`cli/agents/`, `.harness/steering/` front matter; `asdd sync|check`)

| Field | Value |
|---|---|
| Report version | 2.0.0 (run 2; run 1 kept below as history) |
| Date | 2026-12-04 |
| Requirements validated | `requirements.md` 1.0.1, Status READY, REQ-001…REQ-005 (all MUST), Appendix A |
| Slice | `context-pack-boot-scope` |
| Gate decision | PASSED (`QG-VAL-04`) |
| Risk assessment | LOW |
| Validation confidence score | 0.86 |
| Auto-approval eligible | No (governance PEER-REVIEW-ONLY) |
| Blocking / High / Medium / Low | 0 / 0 / 0 / 1 new in run 2 (plus DOM-001…DOM-003 routed to the Domain agent, 3 run-1 LOW deferred) |

Entry gate (`QG-DEC-09`): the spec gate is PASS (session 006, `phase_completed`, no concerns). Boot step:
`asdd context context-pack-boot-scope` exit 0, no `degraded:` line.

Uncertainty factors:
1. The ≥ 25% target (PO Q-V3) still rests on what-if runs (28.98% and 30.33%), not a tool run. The margin is about 4
   points. Appendix A drops `domain-layer*.md` for Validation and Knowledge, which my 28.98% run kept, so the real
   margin can only be larger. The only item it adds is `tech.md` for two profiles, about 0.2 points.
2. DOM-001…DOM-003 are accepted (Q-V4) but are not yet in `domain-model.md`. The requirements cite them as pending,
   and their wording depends on the Domain agent's text.

## Gate Decision

PASSED. Run 2 has no BLOCKING and no HIGH finding, and confidence is 0.86 (≥ 0.75), so `QG-VAL-04` applies.
`QG-VAL-05`: run 1 had no BLOCKING finding. All 16 run-1 findings are resolved or explicitly deferred (table below).
One new LOW finding (VAL2-001) is in a Design note, not in a requirement. Handoff: `asdd-domain-agent` (DOM-001…DOM-003),
then `asdd-design-agent`.

## Run 2: resolution of run-1 findings

| Run-1 finding | Status in 1.0.1 | Evidence |
|---|---|---|
| AMB-001 HIGH | Resolved | Appendix A has 7 rows. Definitions, REQ-001 AC1, and REQ-005 AC2 point at it. The rows match the front matter and the profile text (check below) |
| AMB-004 HIGH | Resolved | REQ-003 AC1 is now `git diff 63f08c8..HEAD -- cli/src/harness/context-pack.mjs`, which prints nothing today (HEAD = `63f08c8`) |
| AMB-002 | Resolved | REQ-001 AC1 gives the Inputs-row text as the selection rule |
| AMB-003 | Resolved (PO Q-V1) | REQ-002 AC2: "may read" another slice's design only when a Pack item id is `spec:<slice>:design` or `spec:<slice>:design#…`. Packs emit the `#` form (for example `spec:context-pack-boot-scope:capability#0b5347d2`). On-demand reads are outside the measured set |
| AMB-005 | Resolved | REQ-005 AC7: a `degraded:` line in the slice pack or the query pack gives exit 2 |
| AMB-006 (a, b) | Resolved | AC5 uses the unrounded ratio and requires the report to exist |
| AMB-006 (c) | Deferred to Design | Deferred list; AC1 fixes the default path |
| AMB-007, AMB-008 | Resolved | REQ-004 AC4 compares byte size with `63f08c8`; REQ-002 AC3 makes the Boot step Reference reads on fallback |
| CON-001 | Resolved | REQ-001 AC1 and Appendix A exclude `structure.md` and `product.md` |
| CON-002 | Resolved | REQ-002 Traceability cites the INIT step 2 override |
| ACT-001, ACT-002 | Resolved | PO removed from the REQ-005 Actor line; REQ-003 AC2 names the next owner in `concerns` |
| EARS-001 | Resolved | REQ-001 AC1 and AC3 and REQ-002 AC1 use "When the slice ships" |
| NFR-001 | Deferred to QA (D-3) | About 1.65 s measured in run 1; the TL may promote it to a criterion |
| TRC-001 | Deferred (needs TL) | Touching the closed adoption spec, or adding a knowledge-base entry, is outside the Spec agent's boundary |
| TRC-002 | Resolved | REQ-001 AC4 keeps the Boot step text of the 4 unchanged profiles |
| DOM-001…DOM-003 | Routed (Q-V4 accepted) | Requirements cite them as pending; the Domain agent writes `domain-model.md` |
| RSK-001 | Resolved (PO Q-V3) | Target lowered to ≥ 25% in REQ-005 (title, Description, AC5). `capability.md` NFR, Success Metrics, and BEH-05 now say 25%, and Q1 is marked superseded (aligned by the main session) |

## Run 2: Appendix A consistency check

I checked each row against the steering front matter (`inclusion`/`tags` of the 22 files) and against a grep of each
profile for the steering file names it mentions:
- Column (a) has the 6 kernel files, which match `AGENTS.md` INIT step 1.
- Column (b): every file listed is `inclusion: auto` with the phase tag (`task_planning` spelling). No tagged file is
  missing. `structure.md` (tagged `design`) is excluded for Design.
- Column (c): all named files are covered. The profiles name `tech.md` (Implementation :187, Task Planning :65) and
  `quality-gates.md` (Domain :120, Design :64 and :124, Knowledge :65). The other names they use, `product.md` and
  `structure.md` (Reference reads), and kernel files such as `skills.md`, `manifest.md`, `security-rules.md`, and
  `session-loop.md`, are already in (a) or excluded.
- REQ-001 AC1 (the rule text in the profile) and REQ-005 AC2 (the tool keeps only the row) both point at the same
  table, and the table states that a row changes only by a spec amendment.

REQ-004 AC1 "15 of 15 copies identical": this corrects a fact and is not a new behavior. `cli/agents/` holds 15 files
(13 profiles, `README.md`, `_runtime-template.md`). `cmp` found all 15 identical in run 1. The criterion still applies
only to profiles this slice changes. No finding.

## Run 2: new findings

### VAL2-001: LOW, Design note D-4 and Spec uncertainty factor (3) (not a requirement)
- **Evidence:** D-4 reads "`steeringFrontMatter` (`measure-boot-context.mjs:286`) reads `_steering-profile.md` as
  `inclusion: always`". The function matches front matter only at the start of the file (`/^---\r?\n…/`, no `m` flag).
  `_steering-profile.md` starts with `# Steering Profile` and has no front matter, so its `inclusion: always | auto`
  at line 23 sits inside a body example. Calling the function on the file returns
  `{"inclusion":null,"tags":[]}`.
- **Impact:** This is not a defect in a requirement. The tool's reader already agrees with Appendix A, which puts the
  file in no row. The note could lead Design to add an exclusion it does not need.
- **Correction:** In 1.0.2, or as a Design errata, reword D-4 to: "`steeringFrontMatter` returns `inclusion: null` for
  `_steering-profile.md` and `_template-profile.md`, matching Appendix A; no special case is needed". Drop
  uncertainty factor (3).

No other new defect. Sections Duplicates, Conflicts, Actors, EARS, NFR, and Traceability have no new findings in run 2.

## Run 2: Agile Governance Recommendation

PEER-REVIEW-ONLY. No TL override is needed (PASSED). Next: the Domain agent writes DOM-001…DOM-003, then Design.
Design should take VAL2-001 into account. The TL decides TRC-001 and whether NFR-001 becomes a criterion.

---

## Run 1 history (report 1.0.0 on requirements 1.0.0; superseded by run 2)

**Author:** asdd-validation-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent; `node cli/bin/asdd.mjs context` (boot, slice mode, and the
Knowledge query probe), `asdd kit measure-boot --check`, `asdd kit agents-lint`, `asdd knowledge trace|search`,
`codegraph status|explore`, a scratch what-if over `measure()` of `cli/src/harness/measure-boot-context.mjs`,
grep/sed/cmp/wc reads of `cli/agents/`, `.agents/agents/`, `.harness/steering/`, `AGENTS.md`, `cli/test/guidance.test.mjs`)

| Field | Value |
|---|---|
| Report version | 1.0.0 (run 1) |
| Date | 2026-12-04 |
| Requirements validated | `requirements.md` 1.0.0, Status READY, REQ-001…REQ-005 (all MUST) |
| Slice | `context-pack-boot-scope` |
| Gate decision | PASSED_WITH_WARNINGS (`QG-VAL-02`) |
| Risk assessment | MEDIUM |
| Validation confidence score | 0.80 |
| Auto-approval eligible | No (governance PEER-REVIEW-ONLY; HIGH findings open) |
| Blocking / High / Medium / Low | 0 / 2 / 6 / 8 |

Entry gate (`QG-DEC-09`): the spec gate is PASS (session 004, `phase_completed`, no concerns).
Boot step: `asdd context context-pack-boot-scope` exit 0, no `degraded:` line.

Uncertainty factors:
1. The ≥ 28% gate (REQ-005) rests on what-if estimates, not a tool run. Discovery estimated 30.33%. This run's
   independent scratch estimate is 28.98% (HEAD `63f08c8`; it keeps `quality-gates*.md` and `domain-layer*.md` for all 7
   whole-dir profiles and counts the query pack at 8,000). The margin is 1.0 to 2.3 points, and it depends on how
   AMB-001 is resolved.
2. The meaning of "on demand" in REQ-002 AC2 (AMB-003) is a PO question. The answer changes how much the measured
   saving for the Knowledge agent reflects what the agent actually reads.
3. Code was checked for the measurement module, the 7 profile rows, the Knowledge profile, and the guidance tests. Other
   profile body text was checked only by grep.

### Run 1 — Gate Decision

PASSED_WITH_WARNINGS. There is no BLOCKING finding, and there are 2 HIGH findings (AMB-001, AMB-004), so `QG-VAL-02`
applies. The confidence is 0.80 (≥ 0.75), so `QG-VAL-03` does not add a WARN. `QG-VAL-05`: no prior report exists.
Before Design starts, either the Spec agent issues 1.0.1 with the corrections below (recommended, because both HIGH
fixes are textual), or the Tech Lead records an `override` session for the validation phase.

### Run 1 — Summary

The five requirements trace one to one to BEH-01…BEH-05. Each has EARS criteria, and the numbers they cite are correct
in the working tree: the 7 whole-dir rows, `asdd-knowledge-agent.md:61,102,104`, `measure-boot-context.mjs:433,449-458`,
`guidance.test.mjs:109,114`, 36,624 bytes, and 15/15 profile copies byte-identical. The adoption
`measure-boot --check` exits 0 today, at 8.1 s. Two defects carry risk into Design. First, the tag-scoped steering set
counts only steering files named in "Inputs rows", but the profiles' body text relies on more files. Second, REQ-003's
verification command shows a 1,013-line diff on this branch before any Feature exists. The 28% cutoff and the
Knowledge agent's second pack also need domain-model updates, which go to the Domain agent.

### Run 1 — Section 1: Ambiguity Detection

#### AMB-001 — HIGH — REQ-001 AC1 (and Definitions "Tag-scoped steering set", REQ-005 AC2)
- **Evidence:** AC1 reads "the steering files its other Inputs rows name", and Definitions reads "the steering files
  another row of the same profile names". The whole-dir profiles also depend on steering files that their body text
  names, outside the Inputs table, and that their phase tag does not select:
  `cli/agents/asdd-implementation-agent.md:187` ("Follow the project's code conventions … named in
  `.harness/steering/tech.md`"; `tech.md` tags: `discovery`, `design`), `asdd-task-planning-agent.md:65` (`tech.md`
  test commands), `asdd-domain-agent.md:120` (`QG-DMN-*` "in `.harness/steering/quality-gates.md`";
  `quality-gates.md` is not tagged `domain`), `asdd-design-agent.md:64,124`, and `asdd-knowledge-agent.md:65`
  (`quality-gates.md` is not tagged `design` or `knowledge`).
- **Impact:** If REQ-001 is read literally, files these agents are told to apply are dropped. REQ-005 AC2 must compute
  the same set by machine, and "Inputs rows" versus "named anywhere" gives two different after sets and two different
  reductions.
- **Correction:** Replace the third component with one enumerated per-profile list, for example an appendix table
  "Tag-scoped steering set per whole-dir profile" with 7 rows. Build each row from: the `inclusion: always` files, the
  `inclusion: auto` files whose `tags` contain the phase (`task_planning` spelling), and the steering files the profile
  names anywhere in its text. Then point REQ-001 AC1 and REQ-005 AC2 at that table, as `context-pack-adoption`
  Appendix A does for the before set. This also settles Design note D-1.

#### AMB-002 — MEDIUM — REQ-001 AC1 "the profile … shall name, as its steering input, …"
- **Evidence:** "name" does not say whether the shipped profile (`cli/agents/`, installed into projects) lists file
  names, or states the selection rule (`AGENTS.md` INIT step 4: "only `tags` intersecting the phase").
- **Correction:** State the form. Recommended: the Inputs row states the rule: "`.harness/steering/` `inclusion: always`
  files, `inclusion: auto` files tagged `<phase>`, and `<files named in this profile>`". File names that are bindings
  stay generic, so a later `tags` edit does not make the profile stale.

#### AMB-003 — MEDIUM — REQ-002 AC2 "except a `design.md` whose slice or node id a Pack item or an `asdd knowledge trace` result names, which it shall read on demand"
- **Evidence:** Every Pack item id contains a slice id. The probe `asdd context "design decision ADR context-pack-adoption"`
  (exit 0, 7,978 estimated tokens) lists items of `context-pack-adoption`, `context-pack-stale-owner`,
  `context-pack-boot-scope`, `rule-coverage`, `asdd-p3`, and `asdd-p4`. "Slice … id" therefore obliges a read of the
  `design.md` of each of these slices. "shall read on demand" leaves open whether "on demand" means "when the curation
  task needs it" or "whenever named". REQ-005 AC3 counts none of these reads.
- **Correction:** Narrow the trigger to node ids `spec:<other-slice-id>:design` (or `…:design#…` section ids). Reword
  the response: "may read that `design.md` in full when its curation decision concerns that slice". Add "on-demand
  reads are outside the measured boot set (REQ-005)". PO question Q-V1.

#### AMB-004 — HIGH — REQ-003 AC1 "`git diff main...HEAD -- cli/src/harness/context-pack.mjs` on the slice branch shall show no change made by this slice's Features"
- **Evidence:** On `feat/context-pack` today, `git diff --stat main...HEAD -- cli/src/harness/context-pack.mjs` prints
  `1 file changed, 1013 insertions(+)`. The whole file is new on this branch (`774d836`, `context-pack` /
  `context-pack-adoption`). The command never prints nothing, and "made by this slice's Features" cannot be read from
  its output. The anti-pattern fix AP-6 ("fixed base `main`") does not hold on this branch.
- **Correction:** Pin the base to the commit at which this slice's spec was accepted. Example: "`git diff 63f08c8..HEAD
  -- cli/src/harness/context-pack.mjs` prints nothing", where `63f08c8` is HEAD at the spec session (004). An
  alternative: "no Feature of this slice lists `cli/src/harness/context-pack.mjs` in `scope_paths`, and `git log
  63f08c8..HEAD -- cli/src/harness/context-pack.mjs` prints nothing".

#### AMB-005 — MEDIUM — REQ-005 AC7 (with AC1, AC3)
- **Evidence:** AC7 maps only "an `asdd context` run … exits non-zero" to exit 2. A Degraded pack exits 0
  (`domain-model.md` → Degraded pack; `context-pack.mjs` `degraded`), and `measure()` counts its stdout as is
  (`measure-boot-context.mjs:553-557`). Under the Boot step, a degraded pack makes the agent fall back to the Reference
  reads. A degraded run therefore shrinks the after set that the 28% gate judges, while the agent would actually read
  more.
- **Correction:** Add to AC7: "or a pack of the boot-scope run (slice pack or Knowledge query pack) prints a line
  starting `degraded:`". Leave the no-`--slice` adoption behavior unchanged, which AC6 already pins.

#### AMB-006 — LOW — REQ-005 AC5 "exit 0 only when the total actual reduction is at least 28% and the report's totals and per-pair tokens match the run"
- **Evidence:** (a) `reduction_pct` is rounded to 2 decimals (`measure-boot-context.mjs:589`), so 27.995% shows as
  28.00%. (b) With no report present, the adoption `--check` exits by the gate alone (reading C2, `:740-751`). AC5
  implies exit 1 instead, and does not say so. (c) The existing positional `[out]` (`:755`) and `--slice` are not
  related by any criterion.
- **Correction:** State that the comparison uses the unrounded ratio, `(before − after) / before ≥ 0.28`. State that
  with no report, `--check` exits 1, or by the gate alone. State whether `[out]` overrides the slice report path.

#### AMB-007 — LOW — REQ-004 AC4 "no Feature of this slice shall add bytes to `AGENTS.md` or to an `inclusion: always` steering file"
- **Evidence:** It is unclear whether "add bytes" means a net increase or any insertion. The capability says "byte-neutral
  or smaller".
- **Correction:** "the byte size of `AGENTS.md` and of each `inclusion: always` steering file at ship is ≤ its size at
  `63f08c8`".

#### AMB-008 — LOW — REQ-002 AC3 fallback
- **Evidence:** The fallback names only `registry.json` and `.harness/specs/*/design.md`. The Knowledge profile's
  current fallback also makes the generic Reference reads (`structure.md`, `product.md`, `domain-model.md` as
  reference; `asdd-knowledge-agent.md:61`).
- **Correction:** "… shall make the Reference reads of its Boot step and read `registry.json` and
  `.harness/specs/*/design.md` in full …".

### Run 1 — Section 2: Duplicate Requirements

None. `asdd knowledge search` finds no prior REQ with the same behavior. The adoption REQ-006 method is extended
(REQ-005 AC6), not duplicated.

### Run 1 — Section 3: Missing Domain Model Definitions

#### DOM-001 — MEDIUM — REQ-001, REQ-005 (Boot read classes; "kept read")
- **Evidence:** `domain-model.md` defines kept reads inside the Boot step attributes: "kept reads (Phase input, Write
  target, Gate input, and unchanged reads such as `AGENTS.md`)". So the requirements use **Kept read** consistently,
  and it needs no new class value. A steering file outside the Tag-scoped steering set is a different case. It is not a
  Reference read: the Reference read list is closed (`structure.md`, `product.md`, `registry.json`, `domain-model.md` as
  reference, other slices' specs), and no pack replaces it or brings it back on fallback. It is not a kept read
  either. Boot read classes have no value for it.
- **Correction (Domain agent):** Confirm Kept read as the defined complement of the replaced reads. Add a fourth
  outcome, for example "**Out-of-scope steering**: an `inclusion: auto` steering file whose `tags` miss the phase and
  that the profile does not name. Not read at boot (`AGENTS.md` INIT step 4), also not on fallback." Record the
  Knowledge agent's reclassification: `registry.json` and other slices' `design.md` move from Phase input (adoption
  rule 10) to Reference read, which the domain model's Reference read list already covers.

#### DOM-002 — MEDIUM — REQ-005 AC5 (28% cutoff) versus Gate rule and CPA-4
- **Evidence:** The Gate rule is defined as "the only home of a numeric cutoff" (`domain-model.md:14`). CPA-4 reads
  "Measurement is reported, not gated; REQ-006 gates only on no regression". REQ-005 adds a 28% exit-code gate. The
  rule's enforced scope is narrower than its wording. `kit-hygiene` TASK-004 and `guidance.test.mjs:109`
  (`checkCutoffs`) scan the shipped agent prompts and skills only. Kit-only code already holds cutoffs: the byte cap is
  `36627` in `guidance.test.mjs:114`, and `after_sum <= before_sum` is in `measure-boot-context.mjs:749`.
  `measure-boot` is a kit-only command (Distribution context).
- **Finding:** The requirement is valid as written, because it fixes behavior and not where the value lives. The
  domain model is what needs changing: it overstates the rule and limits CPA-4 to adoption REQ-006.
- **Correction (Domain agent):** Scope "only home of a numeric cutoff" to Guidance documents (Process, shipped). Add a
  Distribution term, for example "**Kit verification threshold**: a numeric cutoff in kit-only code or tests that cites
  its PO decision (`36,627` bytes, ≥ 28% boot-scope reduction)". Add an invariant that pairs with CPA-4 for the
  boot-scope method: gated on the total reduction ≥ 28% (PO Q1 a), a per-pair increase is reported and not gated (PO
  Q5). For D-2 this supports a method constant in `measure-boot-context.mjs` that cites PO Q1, and rules out shipped
  steering and agent prompts. A `quality-gates.project.md` slot is also allowed, because that file is a kit Binding
  with `inclusion: auto`. Design chooses.

#### DOM-003 — MEDIUM — REQ-002 AC1 versus Boot step definition
- **Evidence:** `domain-model.md` Boot step: "run `asdd context <slice-id>` (slice mode) **or** `asdd context
  "<query>"` (query mode)", with "limits ≤ 3 s p95 per phase and ≤ 8,000 estimated tokens". Profile mode `query`
  belongs only to Shaping and Spike. REQ-002 has a slice-mode profile run both packs, so 2 × ≤ 8,000 tokens in one
  phase. Read per phase, the domain model's token limit is exceeded. The capability NFR says "≤ 8,000 estimated tokens
  per pack".
- **Correction (Domain agent):** Amend the Boot step. A slice-mode profile may add query-mode packs that its profile
  names (the Knowledge agent: one, the Knowledge pack query). The token limit applies per pack. The 3 s p95 applies to
  all pack runs of the phase. Measured today: slice pack 0.80–0.83 s, query pack 0.82–0.84 s, 3 runs each, so about
  1.65 s combined.

### Run 1 — Section 4: Conflicting Requirements

#### CON-001 — MEDIUM — REQ-001 AC1 versus the Boot step (REQ-001 Description "every other read keeps its current class")
- **Evidence:** `structure.md` and `tech.md` are `inclusion: auto` with tag `design`. Under AC1, the Design profile
  must name `structure.md` as its steering input. Its Boot step (`asdd-design-agent.md:60`) says: on a clean pack,
  "do not read `structure.md`, `product.md` …". The same profile would then both require and forbid the same read.
- **Correction:** Add to AC1: "…except the Reference reads its Boot step replaces (`structure.md`, `product.md`)". This
  matches REQ-005 AC2's "otherwise apply the Reference reads of the adoption method".

#### CON-002 — LOW — REQ-002 AC2 versus `AGENTS.md` INIT step 2
- **Evidence:** `AGENTS.md:14` makes the generated `registry.json` boot step 2 for every agent. PO Q2 sets "`AGENTS.md`
  INIT wins" for steering, while REQ-002 drops `registry.json` for the Knowledge agent. This is the same override
  that the adoption Boot step already applies to the other profiles (domain-model Reference read). The precedent
  holds, but the precedence is stated only for step 4.
- **Correction:** In REQ-002 Traceability, cite that the Boot step overrides INIT step 2 for `registry.json`, as in
  `context-pack-adoption` REQ-001, so the two precedence statements do not read as contradictory.

### Run 1 — Section 5: Undefined Actors or Behaviors

#### ACT-001 — LOW — REQ-005 Actor "PO"
- **Evidence:** The Actor line lists the PO, but no criterion of REQ-005 has the PO as subject. PO Q1 and Q5 are inputs,
  not behaviors.
- **Correction:** Remove the PO from the Actor line, or move it to Source.

#### ACT-002 — LOW — REQ-003 AC2 "a `phase_blocked` Session … addressed to the Spec agent"
- **Evidence:** A Session has no addressee attribute (`domain-model.md` Session key attributes).
- **Correction:** "…a `phase_blocked` Session whose `concerns` name the read, the pack addition, and the Spec agent as
  the next owner".

### Run 1 — Section 6: EARS Format Violations

#### EARS-001 — LOW — REQ-001 AC1, AC3; REQ-002 AC1
- **Evidence:** "When a Pipeline agent … starts a phase, the profile it follows shall name …". The trigger is a runtime
  event, but the response is a static property of a document, checked by inspection at ship time.
- **Correction:** Use the ship trigger that the other criteria use: "When the slice ships, each whole-dir profile shall
  name …".

### Run 1 — Section 7: Non-Functional Requirement Quality

#### NFR-001 — LOW — REQ-002 NFR classification, capability NFR "Boot step limits unchanged: ≤ 3 s p95 per phase"
- **Evidence:** No criterion verifies the 3 s p95 limit with two pack runs (Design D-3 hands it to QA). The measured
  margin is large (about 1.65 s, kit repo only).
- **Correction:** Add to REQ-002: "the slice pack and the Knowledge query pack together complete in ≤ 3 s p95 over ≥ 20
  runs on the kit repository", or have the TL accept D-3 as QA-only.

### Run 1 — Section 8: Traceability Gaps

#### TRC-001 — LOW — REQ-002 reversal of `context-pack-adoption` 1.3.2 Appendix A rule 10
- **Evidence:** The reversal is traced forward: REQ-002 Source and Traceability, capability BEH-02, PO Q3, PO/TL F-01
  a. Rule 10 (`context-pack-adoption/requirements.md:446-449`) still says that `registry.json` and every `design.md`
  "are phase input (P) of the Knowledge agent", with no pointer back. After ship, the Knowledge profile will contradict
  it. Rule 10 still correctly describes the adoption method (REQ-005 AC6).
- **Correction:** Add a back pointer without editing the closed slice's criteria. Options: a Knowledge-agent entry in
  `docs/knowledge-base/slices/context-pack-adoption.md`, or a one-line errata note under rule 10 ("describes the
  adoption method only; the Knowledge profile is changed by `context-pack-boot-scope` REQ-002"), made by the Spec
  agent with TL approval.

#### TRC-002 — LOW — capability Success Metrics "11 of 11 slice-mode profiles … state the new kept and replaced reads" versus REQ-004 AC1 (changed profiles only) and REQ-001 AC4 (4 unchanged)
- **Evidence:** The 4 unchanged profiles (Discovery, Lite, Spec, QA) already state a Boot step from adoption, and no
  criterion checks them. `agents-lint` (`cli/src/kit/agents-lint.mjs`) has no Boot step rule, so REQ-004 AC1 is checked
  only by inspection.
- **Correction:** Either add "the 4 unchanged profiles keep their adoption Boot step text" to REQ-001 AC4, or have the
  PO restate the metric as "8 changed profiles".

### Run 1 — Section 9: Risk Assessment Details

- **RSK-001 — MEDIUM — 28% gate margin (REQ-005 AC5).** Discovery estimated 30.33%. This run's scratch estimate is
  28.98% (before 4,654,652 live at HEAD, after 3,305,916, 8 pairs above their before value, all QA). The real query
  pack is ≤ 8,000 tokens (7,978 for the `context-pack-adoption` probe, 6,435 in Spec's probe), so that term can only
  raise the margin, by at most about 0.2 points. Keeping body-named steering (AMB-001) or a later `tags` edit lowers
  it. If the tool run comes in below 28%, REQ-005 fails, and the slice needs a PO decision (Q-V3), not a workaround.
- **RSK-002 — LOW — Adoption report reproducibility (REQ-005 AC6).** `asdd kit measure-boot --check` exits 0 today
  (before 4,648,148, after 4,356,055, 6.28%, match: yes, 8.1 s). Its after set includes live `asdd context` stdout
  (`measure-boot-context.mjs:58`), so later Knowledge-index growth can change `match` without this slice changing
  any code. Profile edits do not affect it, because the before set is read from `6783123`.
- **RSK-003 — LOW — Measurement does not read the changed profiles.** `measure()` derives the after set from the
  pinned before set minus classes (`:577-578`). REQ-005 is a model of REQ-001 and REQ-002, not a reading of the new
  profiles. Keeping the two consistent depends on AMB-001's single enumerated list.
- **RSK-004 — LOW — Always-loaded cap.** 36,624 / 36,627 bytes (verified with `wc -c`). No REQ adds text, and REQ-004
  AC3 and AC4 guard it.

Overall risk: MEDIUM. No security impact (packs and profiles hold repository text only).

### Run 1 — Section 10: Prior Finding Resolution Check

No prior `spec-validation-report.md` for this slice. `QG-VAL-05` does not apply.

### Run 1 — Section 11: Agile Governance Recommendation

- **Governance model:** PEER-REVIEW-ONLY (as declared). The Domain agent runs next because of DOM-001…DOM-003.
- **Rationale:** Both HIGH findings are textual corrections inside REQ-001, REQ-003, and REQ-005, and need no new PO
  decision. AMB-003 and RSK-001 need PO answers (Q-V1, Q-V3).
- **Recommended path:** The Spec agent issues 1.0.1 (AMB-001, AMB-004, and the MEDIUM fixes), and Validation re-runs
  the changed criteria. Alternatively, the TL records an `override` for the validation phase, and AMB-001 and AMB-004
  are carried into Design as binding notes.
- **SLA:** Spec revision and re-validation within 1 working day. PO answers to Q-V1 and Q-V3 are needed before Design
  finalizes REQ-005.

#### Questions

- **Q-V1 (PO):** In REQ-002, should the Knowledge agent read another slice's `design.md` whenever a pack item names it,
  or only when its curation decision concerns that slice? The answer decides AMB-003.
- **Q-V2 (TL):** For REQ-003 AC1, should the base commit be `63f08c8` (HEAD at the spec session) or the slice's first
  Implementation commit?
- **Q-V3 (PO):** If the boot-scope tool run measures below 28% (estimated margin 1.0–2.3 points), should the slice
  block, or will the PO re-decide the target after seeing the per-category breakdown?
- **Q-V4 (Domain agent):** Do you accept DOM-001…DOM-003: the out-of-scope steering outcome, the Kit verification
  threshold term with the boot-scope invariant, and per-pack Boot step limits?
