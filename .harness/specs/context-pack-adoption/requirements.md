# Requirements: context-pack-adoption — agents boot from the Context pack, cite it, and the effect is measured

**Author:** asdd-spec-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent; skills `domain-language-extraction`, `anti-pattern-detection`;
`node cli/bin/asdd.mjs knowledge search|context`, `codegraph explore`, `node cli/bin/asdd.mjs check`)

Spec version: 1.3.2
Status: READY
Scope: ad-hoc / `context-pack-adoption` (must_have)
Governance Mode: PEER-REVIEW-ONLY
Spec confidence score: 0.87
Uncertainty Factors: (1) Terms not yet in `docs/architecture/domain-model.md`: **Pipeline agent** (actor of REQ-001,
REQ-002, REQ-003; validation DOM-001), `context_refs` (Session attribute), usage span (Span with
`attributes.usage`), boot step; the "slice bundle" rename is applied by REQ-002 (Domain agent). (2) REQ-005: the
slice-determining signal and the sub-agent usage path are a Design decision and unproven at the runtime code path
(`verify-on-stop.mjs:98` reads only the payload `transcript_path`; `.claude/settings.json` registers `Stop` only).
(3) REQ-006: capability aligned to Q-V5 (b)/(c) and Q-V6 on
2026-11-29; the real reduction is unmeasured (Spec estimate ≈ 5%).
Last updated: 2026-12-04
Owner: Tech Lead (squad)

Source: `.harness/specs/context-pack-adoption/capability.md` CAP-002, BEH-01…BEH-06, Non-Functional Requirements,
Success Metrics (status CONVERGED, PO answers Q1–Q5 of 2026-11-29); validation report run 1
(`spec-validation-report.md`, PASSED_WITH_WARNINGS) and PO/TL answers Q-V1…Q-V4 (eencinas, 2026-11-29).
**Value of this slice (PO, Q-V5, 2026-11-29):** the boot step (REQ-001, REQ-002), the `context_refs` sensor
(REQ-003, REQ-004), and usage attribution (REQ-005), plus a no-regression boot-context measurement (REQ-006). The
token-reduction target is owned by slice `context-pack-boot-scope`.
Out of scope: the `asdd context` command and its output (slice `context-pack`), owner attribution of `stale`
(slice `context-pack-stale-owner`), widening what the pack replaces and a gated reduction target (slice
`context-pack-boot-scope`), an MCP tool for the pack, editing past session files (MAN-09), re-stamping stale
Features of finished slices.

## Changelog

- **1.3.2 (2026-12-04, spec amendment during QA; PO/TL eencinas "a + c" on QA F-01; Q-D3):**
  - QA F-01 option (a): for the Knowledge agent profile, `.harness/state/registry.json` and every slice's
    `design.md` (`.harness/specs/*/design.md`) are **phase inputs**, not reference reads (mandatory inputs of its
    phase, `cli/agents/asdd-knowledge-agent.md:61,102,104`). Changed: Definitions "Reference reads" and "Phase
    input"; Appendix A new rule (10) and the knowledge row marks both (P). REQ-001 AC3 and the REQ-006 before/after
    sets therefore keep them on both sides for that profile. No AC text changed for this item.
  - Expected effect on the REQ-006 measurement: the measured reduction drops from 19.33% to about 6% (QA estimate
    6.28%, `spec-coverage-report.md` F-01); the no-regression gate (Q-V6) still holds. Implementation re-measures.
  - QA F-01 option (c): the reduction of the Knowledge agent's boot reads (registry, all-slice designs) moves to slice
    `context-pack-boot-scope`, whose intent already records it.
  - Q-D3 / AMB-011: REQ-001 AC6 reworded to the design.md reading ("shall make the reference reads its profile
    lists as replaced (REQ-001 AC7)"; 1.3.1 had a garbled "make the reads of the reference reads").
  - Q-D3 / CON-004: REQ-005 AC3 pins "cannot be determined" to the failure outcomes F1…F6 of `design.md` §3.3;
    after a run's first session-file append, a null is correct only for those outcomes.
  - AC wording changed only in REQ-001 AC6 and REQ-005 AC3.
- **1.3.1 (2026-11-29, validation run 2 correction pass, PO/TL eencinas "si"):**
  - CON-003 / Q-V6 (PO): the REQ-006 gate "no regression (summed after ≤ summed before)" is a PO decision; the
    "main-session interpretation" wording is removed (REQ-006 AC2, this Changelog's 1.3.0 note stays as history).
  - ACT-003 / Q-V7 (TL, option a): REQ-006 AC1 and new AC5 — the Implementation agent builds the measurement tool
    and writes `measurement.md` as a task output; the QA agent re-runs the tool and records the comparison in
    `spec-coverage-report.md` (no QA boundary change). AC2 and AC4 reworded to that actor.
  - AMB-009 / Q-V8 (TL): REQ-005 AC1–AC2 state the rule per span (spans at or after the run's first session-file
    append carry the slice and phase; spans before it may be null); AC8 tests that rule; SM-1 counts the same spans.
  - AMB-010: REQ-001 AC5–AC6 fall back to "the reference reads its profile lists as replaced (REQ-001 AC7)", not the
    commit-pinned profile.
  - TRC-003: header uncertainty factor (3) updated (capability aligned).
  - No other AC wording changed.
- **1.3.0 (2026-11-29, PO answer to Q-V5, eencinas "si, y abri c"):**
  - Q-V5 (b) for this slice: "Kept reads" defined (before set minus reference reads); the after set now counts
    them, so before and after both hold every read REQ-001 keeps, paired per profile (Appendix A rule 8 updated;
    other rules unchanged).
  - Q-V5 (c) split out as full slice `context-pack-boot-scope` (depends on this slice DONE): widening what the pack
    replaces and the real reduction target.
  - REQ-006: the ≥ 70% gate is removed. The PO set no new percentage; **interpretation by the main session, stated
    as such:** the gated criterion is no regression (summed after ≤ summed before over 8 baseline slices × 11
    slice-mode profiles); `measurement.md` records the actual reduction and the per-profile list, and still lists
    profiles whose after exceeds before. The `by_phase` post-ship metric (SM-2) is unchanged.
  - Scope and traceability: this slice's value is stated as boot step + sensor + attribution (header "Value of this
    slice", Coverage, REQ-006 Traceability); capability BEH-06 / Success Metrics "≥ 70%" is superseded by Q-V5 and
    traced to `context-pack-boot-scope`.
  - The Q-V5 question is closed (section "Question for the PO" removed; decision under "PO and TL decisions
    applied").
- **1.2.0 (2026-11-29, validation correction pass, PO/TL "si"):**
  - AMB-001 (HIGH): Definitions "Before set" / "After set" and Appendix A (per-profile before set, resolution
    rules, Q-V2); REQ-006 AC1 cites them; Spec/Validation/Design count `domain-model.md` on both sides (Q-V4).
  - AMB-002: REQ-001 AC5 falls back on any exit status other than 0 or a `degraded:` line (Q-V1).
  - AMB-003: REQ-005 AC1 triggers on each `Stop` and records the cumulative usage; REQ-005 AC8 counts runs (by runtime
    session id or sub-agent id), attributed when the run's last usage span is.
  - AMB-004: Definitions "Slice-bound run" counts only the run's own appends; a sub-agent's append does not make its
    parent slice-bound.
  - CON-001: REQ-001 AC4 — Spec, Validation and Design read `domain-model.md` whole as a gate input (Q-V4);
    Definitions "Reference reads" exclude that read.
  - ACT-001: REQ-001 AC6 — query-mode agents state the fallback in their output; REQ-003 AC3 covers the 11 slice-mode
    profiles; query-mode profiles write no `context_refs`.
  - ACT-002: REQ-005 AC1–AC2 limited to hosts whose hook exposes token usage; AC5 states the Cursor/Devin result.
  - TRC-001: REQ-002 AC3 covers every line of `cli/steering/knowledge.md` (Queries table row and KNO-03).
  - TRC-002: REQ-005 AC8 and REQ-006 AC1–AC4 name the report (`measurement.md`, QA of this slice) and verify the
    logic on fixtures and the shipped profiles; the live ≥ 95% and the `by_phase` comparison over ≥ 5 slices move to
    "Post-ship success metrics" with an owner and a place.
  - DOM-001: "Pipeline agent" flagged as a pending domain term (Uncertainty Factors).
  - Q-V3: REQ-001 AC5 records a boot fallback in session `evidence`, not `concerns`.
  - LOW fixed: AMB-005 (REQ-004 AC2 prefix finding), AMB-006 (REQ-004 AC3–AC4 values and invalid value), AMB-007
    (REQ-004 AC5 only with a cutover date), AMB-008 (REQ-001 AC1 exempt reads), EARS-001 (REQ-005 AC8, REQ-006 AC2
    actor as subject), NFR-001 (REQ-004 AC8 p95 over 10 runs), NFR-002 (REQ-005 AC6 "the hook that records").
  - LOW deferred: DOM-002 (Domain agent adds the pending terms), CON-002 (whether telemetry-emitters REQ-017 rules 1
    and 2 remain valid signals: Design, with the BEH-05 signal; "never guessed" binds it), RSK-002 (remedy when the
    sensor severity is `fail`: Design), RSK-003 (1 MiB span window: Design), RSK-004/RSK-005 (informational).
- **1.1.0 (2026-11-29):** PO answers Q-S1 (a), Q-S2, Q-S3 applied; baseline slice ids recorded; status READY.
- **1.0.0 (2026-11-29):** first draft from CAP-002.

## Dependencies

- **`context-pack`** (DONE 2026-11-29, requirements 1.3.0): provides `asdd context`, Pack item ids, slice and query
  mode, the `degraded:` line, the 8,000 default budget (REQ-007) and the 3 s p95 bound (REQ-011). Not re-specified.
- **`context-pack-stale-owner`** (created 2026-11-29, mode lite, phase discovery): prerequisite of **REQ-001 only**
  (capability Q1 a). Its behavior (the pack names the owner Feature behind a channel-1 `stale`) is specified in that
  slice, not here. Task Planning shall not schedule REQ-001 tasks before that slice is DONE. REQ-002…REQ-006 do not
  depend on it.
- **Downstream:** `context-pack-boot-scope` (created 2026-11-29, full) depends on this slice DONE and reuses the
  REQ-006 paired per-profile method for its gated reduction target.

## Definitions

- **Pipeline agent:** an agent running one of the 13 profiles below (pending domain term, DOM-001).
- **Slice-mode profile:** one of the 11 profiles `cli/agents/asdd-{discovery,lite,spec,validation,domain,design,
  task-planning,implementation,qa,refactor,knowledge}-agent.md`. **Query-mode profile:** `asdd-shaping-agent.md` and
  `asdd-spike-researcher.md` (no slice, no session file). Together: the 13 profiles (capability Success Metrics).
- **Reference reads:** whole-file reads of `.harness/steering/structure.md`, `.harness/steering/product.md`,
  `.harness/state/registry.json`, `docs/architecture/domain-model.md` read as reference, and spec files of other
  slices (`.harness/specs/<other-slice-id>/**`) (capability BEH-01), except the Knowledge agent's phase inputs
  (`registry.json`, `.harness/specs/*/design.md`; PO/TL F-01 a, 1.3.2). The whole-file read of `domain-model.md` by the
  Spec, Validation and Design agents is a **gate input**, not a reference read (TL, Q-V4); for the Domain agent it is
  its write target.
- **Phase input:** the files under `.harness/specs/<slice-id>/` that the profile's Inputs table (or, for Lite, its
  Project Context list) names for its phase (e.g. `intent.md` for Discovery, `capability.md` for Spec); for the
  Knowledge agent also `.harness/state/registry.json` and every slice's `design.md` (`.harness/specs/*/design.md`),
  the cross-slice inputs its phase curates (PO/TL F-01 a, 1.3.2). **Write
  target:** a non-code file the profile's Operational Boundary lets it write (e.g. `domain-model.md` for the Domain
  agent). Reads that are neither reference reads, gate inputs, phase inputs, nor write targets (e.g. the slice's own
  `manifest.json`, `AGENTS.md`) are unchanged by this slice.
- **Degraded pack:** a Context pack whose text output has a line starting with `degraded:`
  (`cli/src/harness/context-pack.mjs:832`), or whose `--json` output has a non-empty `degraded` array.
- **Knowledge-index node id:** a string with prefix `req:`, `ac:`, `spec:`, `feature:`, or `file:` (form:
  `cli/steering/knowledge.md` "Node ids"). An id **resolves** when the Knowledge index holds a node with that id.
  Chunk ids (`chunk:…`), symbol ids (`sym:…`), and `slice:`, `session:`, `log:` ids are not citable node ids here.
- **Closed slice:** a Slice whose `status` is `DONE`, `PARKED`, or `ABANDONED` (SP-003).
- **Cutover date:** an ISO-8601 timestamp stored in `.harness/config/project.json` next to the sensor severity; key
  names are a Design decision.
- **Usage-exposing host:** a Runtime hook host whose hook payload gives the kit token usage; today Claude Code only
  (`cli/src/harness/cost-lib.mjs:24` `USAGE_RUNTIMES`). Cursor and Devin are not.
- **Run:** a main session (keyed by runtime session id) or a sub-agent run (keyed by its agent id) of a Runtime hook
  host. **Slice-bound run:** a run whose own tool calls appended at least one session file under
  `.harness/state/slices/<slice-id>/sessions/` of exactly one slice (PO, Q-S2). A session file appended by a
  sub-agent run counts only for that sub-agent run, not for its parent main session (AMB-004).
- **Estimated tokens:** ceil(UTF-8 byte length / 4) (capability BEH-06; same rule as context-pack).
- **Baseline slices:** `context-pack`, `mutation-testing`, `cli-args`, `telemetry-emitters`, `platform-contract`,
  `kit-hygiene`, `cost-metrics`, `tracker-binding` (the 8 slices of the 2026-11-29 baseline, capability Business
  Context; slice ids from the main-session benchmark of 2026-11-29, confirmed by the PO 2026-11-29).
- **Pre-adoption profile:** the text of a profile at commit `6783123` (3.15.0, before this slice; `cli/agents/` is
  unchanged since then in the working tree of 2026-11-29).
- **Before set** (per baseline slice and slice-mode profile; PO, Q-V2): the files of Appendix A, resolved by its
  rules; it holds the phase input and the write target. **Kept reads:** the files of the before set that are not
  reference reads (phase input, write target, gate input, and unchanged reads such as `AGENTS.md` and
  `.harness/steering/*.md`). **After set** (PO, Q-S1 a and Q-V5 b; TL, Q-V4): the `asdd context <slice-id>` text
  output at budget 8,000 plus the kept reads.
- **Pre-adoption snapshot:** the `metrics.cost.by_phase` values in capability.md Business Context
  (2026-11-29T23:52Z).

---

## Feature: Agent guidance

### REQ-001: Pipeline agents start each phase with the boot step

**Category:** IMPROVEMENT
**Source:** BEH-01 (must-have)
**Description:** Each of the 13 profiles tells its Pipeline agent to run `asdd context` first and to use the Context
pack in place of its reference reads, keeping its phase input, write target, and gate input.
**Actor:** Pipeline agent

**Acceptance Criteria (EARS):**
- When a Pipeline agent of a slice-mode profile starts a phase on a slice, the Pipeline agent shall run
  `asdd context <slice-id>` before any context read other than its profile, the files its runtime loads on its own
  (`AGENTS.md`, `CLAUDE.md`, `inclusion: auto` steering), and the manifest gate check (`QG-DEC-09`).
- When a Pipeline agent of a query-mode profile starts its work, the Pipeline agent shall run
  `asdd context "<query>"` before any context read other than those same exempt reads.
- When `asdd context` has exited 0 at boot with a pack that is not a degraded pack, the Pipeline agent shall not make
  the reference reads and shall still read its phase input and its write target in full.
- When a Spec, Validation or Design agent starts a phase, the Pipeline agent shall read
  `docs/architecture/domain-model.md` in full as a gate input (TL, Q-V4).
- If `asdd context` is not available, exits with any status other than 0, or prints a degraded pack at boot, then a
  slice-mode Pipeline agent shall make the reference reads its profile lists as replaced (REQ-001 AC7) and shall
  state the fallback and its
  cause in the `evidence` of its next session file, not in `concerns` (PO Q-V1, TL Q-V3).
- If the same boot condition occurs for a query-mode Pipeline agent, then the Pipeline agent shall make the reference
  reads its profile lists as replaced (REQ-001 AC7) and shall state the fallback and its cause in its output (the
  Shaping agent's tracker output, the Spike researcher's report) (Q-D3, AMB-011).
- When the boot step ships, each of the 13 profiles under `cli/agents/` and its copy under `.agents/agents/` shall
  state the boot step, the replaced reference reads, the kept reads, and the fallback (13 of 13: 11 slice mode,
  2 query mode).
- While `asdd context` runs at the default budget, the boot step shall add at most 3 s p95 per phase and the boot
  pack shall be at most 8,000 estimated tokens (context-pack REQ-007, REQ-011).

**Domain Entities:** Context pack, Pack item, Guidance document, Slice, Session; Pipeline agent, boot step (pending
domain terms)
**Non-Functional Classification:** PERFORMANCE (context size, boot latency), RELIABILITY (fallback)
**Priority:** MUST
**Dependency:** `context-pack-stale-owner` DONE (capability Q1 a)
**Traceability:** capability.md → Functional Scope → BEH-01; Non-Functional Requirements → Performance (3 s, 8,000);
Success Metrics (13 of 13); validation AMB-002, AMB-008, CON-001, ACT-001, AMB-010; Q-V1, Q-V3, Q-V4

### REQ-002: Knowledge steering states one rule and the slice bundle term

**Category:** IMPROVEMENT
**Source:** BEH-02 (must-have)
**Description:** `cli/steering/knowledge.md` states one rule for the Knowledge index and codegraph that points to
`asdd context`, rewords KNO-07, and says "slice bundle" for the `asdd knowledge slice` output.
**Actor:** Pipeline agent (reader of the steering file)

**Acceptance Criteria (EARS):**
- When the slice ships, `cli/steering/knowledge.md` shall contain exactly one rule that covers both the Knowledge
  index and codegraph and names `asdd context` as the first call.
- When the slice ships, KNO-07 shall state that the index is stale when `asdd knowledge sync --check` fails and
  shall not refer to `generated_at`.
- When the slice ships, no line of `cli/steering/knowledge.md` (the Queries table row included, KNO-03 included),
  `cli/agents/asdd-spec-agent.md`, or `cli/agents/asdd-implementation-agent.md` shall call the `asdd knowledge slice`
  output "context pack", and each of them that names that output shall call it "slice bundle".
- When the slice ships, `.harness/steering/knowledge.md` and the `.agents/agents/` copies shall carry the same text
  as their `cli/` sources.

**Domain Entities:** Guidance document, Knowledge index, Slice bundle, Context pack
**Non-Functional Classification:** MAINTAINABILITY (terminology)
**Priority:** MUST
**Traceability:** capability.md → Functional Scope → BEH-02; Current implementation audit → KNO rules
(`cli/steering/knowledge.md:27,41,50`, `asdd-spec-agent.md:85`, `asdd-implementation-agent.md:72,92`); validation
TRC-001

## Feature: Context references sensor

### REQ-003: phase_completed sessions cite the node ids the agent relied on

**Category:** FEATURE
**Source:** BEH-03 (must-have)
**Description:** A slice-mode Pipeline agent's `phase_completed` session carries `context_refs`, an array of the
Knowledge-index node ids it relied on.
**Actor:** Pipeline agent (slice mode)

**Acceptance Criteria (EARS):**
- When a slice-mode Pipeline agent writes a `phase_completed` session, the Pipeline agent shall include
  `context_refs`, a non-empty array of Knowledge-index node ids that the agent relied on in that phase.
- When a Pipeline agent writes `context_refs`, the Pipeline agent shall write only Knowledge-index node ids and shall
  not write chunk ids, symbol ids (`sym:`), excerpts, or file content.
- When the slice ships, each of the 11 slice-mode profiles shall instruct its Pipeline agent to write `context_refs`
  on its `phase_completed` session with the id rules above; the 2 query-mode profiles write no session file and no
  `context_refs`.

**Domain Entities:** Session, Pack item, Knowledge index; Pipeline agent, `context_refs` (pending domain terms)
**Non-Functional Classification:** SECURITY (ids only), TRACEABILITY
**Priority:** MUST
**Traceability:** capability.md → Functional Scope → BEH-03; Non-Functional Requirements → Security (`context_refs`
holds ids only); validation ACT-001

### REQ-004: `asdd check` reports missing or unresolved context references

**Category:** FEATURE
**Source:** BEH-04 (must-have)
**Description:** A validator of `asdd check` reports each in-scope `phase_completed` session that has no
`context_refs` or cites an id that is not a resolving Knowledge-index node id, at the configured severity.
**Actor:** Tech Lead (configures the severity and cutover date; reads `asdd check`)

**Acceptance Criteria (EARS):**
- When `asdd check` runs, the validator shall report one finding, naming the slice id and session file, for each
  `phase_completed` session of an `in_progress` slice whose `timestamp` is at or after the cutover date and whose
  `context_refs` is absent or empty, for every writer (agent or human).
- When `asdd check` runs, the validator shall report one finding, naming the slice id, session file, and id, for each
  `context_refs` entry of such a session whose prefix is not `req:`, `ac:`, `spec:`, `feature:`, or `file:`, and,
  while the Knowledge index exists, for each entry that does not resolve.
- When the validator reports a finding, the validator shall use the severity set in `.harness/config/project.json`,
  one of `info`, `warn`, `fail`.
- If `.harness/config/project.json` sets no severity for the validator or a value outside `info`, `warn`, `fail`,
  then the validator shall report its findings as WARN and, for an invalid value, one WARN finding naming it.
- If no Knowledge index exists when `asdd check` runs and a cutover date is set, then the validator shall report one
  INFO finding naming the missing index in place of the per-id findings.
- When `asdd check` runs, the validator shall report nothing for a session of a closed slice or a session whose
  `timestamp` is before the cutover date.
- If `.harness/config/project.json` sets no cutover date, then the validator shall report no per-session finding
  (PO, Q-S3).
- When `asdd check` runs on this repository, the validator shall add at most 1 s, measured as the p95 difference in
  `asdd check` wall time with and without the validator over 10 runs.

**Domain Entities:** Session, Slice, Knowledge index, Gate state; `context_refs` (pending domain term)
**Non-Functional Classification:** PERFORMANCE (≤ 1 s), GOVERNANCE (MAN-09: no past session is edited)
**Priority:** MUST
**Traceability:** capability.md → Functional Scope → BEH-04; Non-Functional Requirements → Performance (≤ 1 s);
Success Metrics (0 findings at or after the cutover date); validation AMB-005, AMB-006, AMB-007, NFR-001

## Feature: Usage attribution and measurement

### REQ-005: Usage spans carry the slice and phase of the run, including sub-agent runs

**Category:** FEATURE
**Source:** BEH-05 (must-have)
**Description:** On a usage-exposing host, each usage span of a main session or a sub-agent run carries the
`slice_id` and `phase` of the slice that run worked on, and both stay null when that slice cannot be determined.
**Actor:** Runtime hook host

**Acceptance Criteria (EARS):**
- When Verify-on-Stop runs on a `Stop` of a main session on a usage-exposing host, the kit shall record the session's
  cumulative token usage in a usage span, shall give every such span emitted at or after the run's first
  session-file append the `slice_id` and `phase` of that slice (also while more than one slice is `in_progress`),
  and may write them as null in spans emitted before that append (TL, Q-V8).
- When a usage-exposing host ends a sub-agent run, the kit shall record that sub-agent run's token usage in a usage
  span under the same rule: `slice_id` and `phase` of the slice when the span is emitted at or after the sub-agent
  run's first session-file append, null allowed before it (TL, Q-V8).
- If the slice a run worked on cannot be determined, meaning exactly one of the failure outcomes F1…F6 of
  `design.md` §3.3, then the kit shall write `slice_id` and `phase` as null in its usage span and shall not guess
  them; after the run's first session-file append, a null is correct only for those outcomes (Q-D3, CON-004).
- When the kit records the usage of a main session, the kit shall not include the token usage of its sub-agent runs
  in that span (DERIVED from "records that run's token usage").
- When Verify-on-Stop runs on a host that is not usage-exposing (Cursor, Devin), the kit shall write its `hook` span
  without `attributes.usage`, with `slice_id` and `phase` attributed by the same rule or null.
- If attribution or usage capture fails, then the hook that records the usage span shall exit 0, shall write its
  payload unchanged, and shall emit its span without `attributes.usage` or with null `slice_id` and `phase`.
- When the kit writes a usage span, the span shall carry no transcript path, prompt text, or absolute path.
- When the QA agent runs the attribution measurement on a fixture set of usage spans and session files, the
  measurement shall report the number of usage spans emitted at or after their run's first session-file append and
  the share of them with the `slice_id` and `phase` of that run's slice, matching the share computed by hand for
  that fixture (same rule as AC1–AC2).

**Domain Entities:** Span, Slice, Phase, Runtime hook host; usage span (pending domain term)
**Non-Functional Classification:** RELIABILITY (fail-open), SECURITY (no paths or prompt text), OBSERVABILITY
**Priority:** MUST
**Traceability:** capability.md → Functional Scope → BEH-05 (signal: Design, Q4 a); Non-Functional Requirements →
Performance (Verify-on-Stop fail-open), Security; Success Metrics (≥ 95%, see Post-ship success metrics); validation
AMB-003, AMB-004, ACT-002, NFR-002, EARS-001, TRC-002, AMB-009 (TL Q-V8)

### REQ-006: Before/after boot-context measurement and per-phase cost report

**Category:** IMPROVEMENT
**Source:** BEH-06 (must-have)
**Description:** When the boot step ships, a measurement tool built by the Implementation agent measures the before
and after sets on the 8
baseline slices, paired per profile with the kept reads on both sides, gates only on no regression, and reports the
actual reduction and `metrics.cost.by_phase` without gating them.
**Actor:** Implementation agent (builds the tool, writes `measurement.md`); QA agent (re-runs and compares in
`spec-coverage-report.md`); PO (judges the comparison); Tech Lead (post-ship report)

**Acceptance Criteria (EARS):**
- When the Implementation agent runs the measurement tool on the shipped profiles, the tool shall write
  `.harness/specs/context-pack-adoption/measurement.md` with, for each baseline slice and each slice-mode profile,
  the resolved file list and estimated tokens of the before set (Appendix A) and of the after set, and the commit it
  ran on (PO Q-S1 a, Q-V2, Q-V5 b; TL Q-V4).
- When the measurement completes, the tool shall record in `measurement.md` the actual reduction of the after sum
  against the before sum over 8 baseline slices × 11 slice-mode profiles, and the QA agent shall pass this criterion
  only when the after sum is at most the before sum (no regression; PO decision Q-V6; no percentage gated in this
  slice).
- When a profile's after exceeds its before (e.g. QA and Refactor, which make no reference read today), the
  measurement shall list that profile and both values; the pass decision stays on the sum.
- When `measurement.md` is written, the tool shall include the pre-adoption snapshot and the
  `metrics.cost.by_phase` output of `asdd status --metrics --json` at that time, labelled "reported, not gated", and
  the QA agent shall not use those values in any gate decision.
- When the QA agent verifies REQ-006, the QA agent shall re-run the measurement tool built by the Implementation
  agent on the same commit and shall record in `spec-coverage-report.md` whether its totals match `measurement.md`
  (TL, Q-V7 a; no change to the QA Operational Boundary).

**Domain Entities:** Context pack, Slice, Phase, Guidance document; usage span (pending domain term)
**Non-Functional Classification:** COST, OBSERVABILITY
**Priority:** MUST
**Traceability:** capability.md → Functional Scope → BEH-06; Business Context (baseline, pre-adoption snapshot);
Success Metrics "≥ 70%" superseded by PO Q-V5 (b)/(c) → gated reduction target in `context-pack-boot-scope`;
PO Q-V6 (no regression); validation AMB-001, EARS-001, TRC-002, CON-003, ACT-003

---

## Post-ship success metrics (capability Success Metrics; not acceptance criteria of this slice)

Observed only after other slices run with the boot step, so neither QA nor Knowledge of this slice can see them
(validation TRC-002). Owner: Tech Lead. Place: section "Adoption results" of
`docs/knowledge-base/slices/context-pack-adoption.md`, written when at least 5 slices have recorded a
`phase_completed` session at or after the cutover date.

- **SM-1:** at least 95% of the usage spans emitted at or after their run's first session-file append (main
  sessions and sub-agent runs, REQ-005 AC8 method, TL Q-V8) carry that run's `slice_id` and `phase` (today 2 of 154
  usage spans have any non-null `slice_id`).
- **SM-2:** `metrics.cost.by_phase` per phase over those ≥ 5 slices, next to the pre-adoption snapshot; reported, not
  gated.
- **SM-3:** `asdd check` reports 0 `context_refs` findings on `phase_completed` sessions at or after the cutover date.

## Coverage

| Capability item | Requirement |
|---|---|
| BEH-01 | REQ-001 |
| BEH-02 | REQ-002 |
| BEH-03 | REQ-003 |
| BEH-04 | REQ-004 |
| BEH-05 | REQ-005 |
| BEH-06 | REQ-006 |
| NFR Performance: boot ≤ 3 s p95, pack ≤ 8,000 | REQ-001 AC8 |
| NFR Performance: sensor ≤ 1 s | REQ-004 AC8 |
| NFR Performance: Verify-on-Stop fail-open | REQ-005 AC6 |
| NFR Security: span content, ids only | REQ-005 AC7, REQ-003 AC2 |
| Success Metrics: 13 of 13 profiles | REQ-001 AC7 |
| Success Metrics: ≥ 70% | superseded (PO Q-V5): REQ-006 AC2 no regression; target in `context-pack-boot-scope` |
| Success Metrics: ≥ 95%, by_phase, 0 findings | SM-1, SM-2, SM-3 (mechanism: REQ-005 AC8, REQ-006 AC4, REQ-004) |

## PO and TL decisions applied

- **1.1.0 (eencinas, 2026-11-29):** Q-S1 (a) per-profile pairing; Q-S2 slice-bound run ground truth; Q-S3 no cutover
  date means no per-session finding; baseline slice ids recorded.
- **1.2.0 (eencinas, 2026-11-29, "si"):** Q-V1 fallback on any non-zero exit or a `degraded:` line; Q-V2 before set
  (Appendix A); Q-V3 fallback in `evidence`; Q-V4 Spec, Validation, Design keep the whole `domain-model.md` read as a
  gate input.
- **1.3.0 (eencinas, 2026-11-29, "si, y abri c"):** Q-V5 (b) kept reads counted on both sides in this slice; (c)
  new slice `context-pack-boot-scope` owns widening the replaced reads and the reduction target; REQ-006 gates no
  regression (main-session interpretation in 1.3.0; confirmed as a PO decision by Q-V6 in 1.3.1).
- **1.3.1 (eencinas, 2026-11-29, "si"):** Q-V6 (PO) no-regression gate for REQ-006 confirmed; Q-V7 (TL, a)
  Implementation builds the tool and writes `measurement.md`, QA re-runs and compares; Q-V8 (TL) per-span
  attribution rule from the run's first session-file append.
- **1.3.2 (eencinas, 2026-12-04, "a + c"):** QA F-01 (a) Knowledge agent's `registry.json` and all `design.md` are
  phase inputs (Appendix A rule 10); (c) reduction of those reads moves to `context-pack-boot-scope`; Q-D3 readings
  of AMB-011 and CON-004 folded into REQ-001 AC6 and REQ-005 AC3.
- Entry gates: discovery override (session 005), spec override (session 007).

## Notes for Design (not requirements)

- `cost-lib.mjs:22` reads only the last 1 MiB of `spans.jsonl` (1,040,835 B on 2026-11-29); SM-1/SM-2 may need spans
  that have left that window (RSK-003).
- Prior rule: telemetry-emitters REQ-017 (attribution by `HARNESS_SLICE_ID`, else exactly one `in_progress` slice,
  `telemetry-lib.mjs:295`). Whether rules 1 and 2 remain valid signals under "never guessed" (REQ-005 AC3) is part of
  the BEH-05 signal decision (CON-002).
- Remedy when the sensor severity is `fail` and a human `phase_completed` lacks `context_refs` (sessions are
  append-only, MAN-09): Design (RSK-002).

---

## Appendix A: Before set per slice-mode profile (PO, Q-V2)

**Resolution rules.** (1) The before set of a profile is the files its pre-adoption profile names in its Inputs table
rows (Mandatory, and conditional or Optional rows when the file exists for the baseline slice) and in its Tier 1
list; Lite has no Inputs table, so its Tier 1 list and Project Context steps 1–4 are used. (2) `[spec-name]` and
`<slice-id>` resolve to the baseline slice. (3) A directory counts as every `.md` file directly in it (not its
subdirectories: `.harness/steering/templates/` is not counted). (4) A glob counts every matching file. (5) "always +
<phase>-tagged" steering counts each `.harness/steering/*.md` whose frontmatter has `inclusion: always` or lists
the phase in `tags`. (6) "+ binding" / "binding listed in steering README" resolves through `project.json`
`bindings` (`domain-layer.project.md`, `quality-gates.project.md`). (7) Repository source, tests, "the current working
tree", test results, and command output (`codegraph`, `asdd learn`, `asdd knowledge patterns`) are excluded.
(8) The kept reads (phase input, write target, gate input, and every other before-set file that is not a reference
read) are counted in the before set and in the after set (Q-V5 b). (9) A file counted twice by
two rows counts once. The measurement records the resolved list (REQ-006 AC1).

(10) **Knowledge profile (1.3.2, PO/TL F-01 a):** `.harness/state/registry.json` and every `.harness/specs/*/design.md`
(the slice's own and every other slice's) are phase input (P) of the Knowledge agent, not reference reads; by rule (8)
they are counted in both the before set and the after set of that profile. For every other profile, rules (1)–(9)
are unchanged (`registry.json` and other slices' spec files stay reference reads).

| Profile | Before set (P = phase input, W = write target, G = gate input) |
|---|---|
| discovery | `AGENTS.md`; steering always + `discovery`-tagged; `intent.md` (P); `registry.json`; slice `manifest.json`; pitch linked from `intent.md` (when present); `domain-model.md` (Optional); `spec-validation-report.md` (Optional); `.harness/features/<slice-id>.features.json` (when present); `capability.md`, `glossary.md`, `anti-patterns.md` (W, when present) |
| lite | `AGENTS.md`; `asdd-lite.md`; `session-loop.md`; `structure.md`; `product.md`; `manifest.md`; `domain-layer.md` + `domain-layer.project.md`; `registry.json`; slice `manifest.json`; `domain-model.md`; `intent.md` (P); `spec.md`, `design.md`, `tasks.md` (W, when present) |
| spec | `AGENTS.md`; steering always + `spec`-tagged; `capability.md` (P); `intent.md`; `registry.json`; slice `manifest.json`; `domain-model.md` (G); `requirements.md` (Optional, W); `spec-validation-report.md` (Optional); `anti-patterns.md`, `glossary.md` (W, when present) |
| validation | `AGENTS.md`; `.harness/steering/*.md` (includes `quality-gates.md` + binding); `requirements.md`, `capability.md` (P); `registry.json`; slice `manifest.json`; `domain-model.md` (G); `spec-validation-report.md` (Optional, W); `docs/dissent-log.md` (Optional); `anti-patterns.md` (W, when present) |
| domain | `AGENTS.md`; `.harness/steering/*.md`; `domain-layer.md` + binding; `requirements.md`, `capability.md`, `spec-validation-report.md` (P); `domain-model.md` (W); `glossary.md` (W, when present) |
| design | `AGENTS.md`; `.harness/steering/*.md`; `domain-layer.md` + binding; `quality-gates.md`; `requirements.md`, `spec-validation-report.md` (P); `registry.json`; slice `manifest.json`; `domain-model.md` (G); `docs/architecture/*.md`; `design.md` (W, when present) |
| task-planning | `AGENTS.md`; `session-loop.md`; `.harness/steering/*.md`; `domain-layer.md` + binding; `design.md`, `requirements.md` (P); `domain-model.md`; `tasks.md` (W, when present); `.harness/features/<slice-id>.features.json` (W, when present) |
| implementation | `AGENTS.md`; `session-loop.md`; `.harness/steering/*.md`; `domain-layer.md` + binding; `tasks.md`, `design.md`, `requirements.md` (P); `registry.json`; slice `manifest.json`; `domain-model.md`; `.harness/features/<slice-id>.features.json`, `docs/agent-failure-log.md` (W) |
| qa | `AGENTS.md`; `quality-gates.md` + `quality-gates.project.md`; `domain-layer.md` + binding; `requirements.md`, `design.md`, `tasks.md` (P); `spec-coverage-report.md` (W, when present) |
| refactor | `AGENTS.md`; `.harness/steering/*.md`; `domain-layer.md` + binding; `design.md`, `requirements.md` (P); the accepted steering proposal the slice names (when present) |
| knowledge | `AGENTS.md`; `.harness/steering/*.md` (includes `quality-gates.md`); `registry.json` (P, rule 10); slice `manifest.json`; `.harness/specs/*/design.md` (P, rule 10); `docs/agent-failure-log.md`; `docs/dissent-log.md`; `docs/knowledge-base/steering-proposals/SP-*.md`; `docs/knowledge-base/*.md`; `docs/knowledge-base/slices/<slice-id>.md` (W, when present) |
