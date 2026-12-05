# Requirements: context-pack-boot-scope — Pipeline agents boot from a narrower set of kept reads, measured and gated

**Author:** asdd-spec-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent; skills `domain-language-extraction`, `anti-pattern-detection`;
`node cli/bin/asdd.mjs context` (slice and query mode), `node cli/bin/asdd.mjs knowledge search`, grep/sed/cmp reads
of `cli/agents/`, `.agents/agents/`, `.harness/steering/*.md` front matter, `cli/src/harness/measure-boot-context.mjs`,
`cli/test/guidance.test.mjs`; `node cli/bin/asdd.mjs sync|check`)

Spec version: 1.0.1
Status: READY
Scope: ad-hoc / `context-pack-boot-scope` (must_have)
Governance Mode: PEER-REVIEW-ONLY
Spec confidence score: 0.88
Uncertainty Factors: (1) The ≥ 25% gate (PO Q-V3) rests on scratch what-if estimates (Discovery 30.33%, Validation
28.98%), not a tool run; the Appendix A table keeps `tech.md` for two profiles and drops `domain-layer*.md` for
Validation and Knowledge, so the tool result can differ from both estimates. (2) **Kept read**, the out-of-scope
steering outcome, the **Kit verification threshold** term, and per-pack Boot step limits are pending the Domain agent
(DOM-001…DOM-003, accepted by Q-V4); the requirements are written to match them. (3) Appendix A follows the `AGENTS.md`
INIT kernel list for `inclusion: always` (6 files), while the measurement's front-matter reader reads
`_steering-profile.md` as `always` (Design note D-4).
Last updated: 2026-12-04
Owner: Tech Lead (squad)

Source: `.harness/specs/context-pack-boot-scope/capability.md` CAP-003, BEH-01…BEH-05, Non-Functional Requirements,
Success Metrics (status CONVERGED, PO answers Q1–Q5 of 2026-12-04), and the PO/TL/Domain answers Q-V1…Q-V4 of
2026-12-04 to `spec-validation-report.md` 1.0.0. Depends on `context-pack-adoption` (DONE 2026-12-04): Boot step (its
REQ-001), `asdd kit measure-boot` and its report (its REQ-006, Appendix A).
Out of scope (capability Out of Scope): the boot step mechanism and the `context_refs` sensor; owner attribution of
`stale`; shrinking phase inputs, write targets, or the 8,000 pack budget; the query-mode profiles (Shaping agent, Spike
researcher); `docs/knowledge-base/*.md` reads (S4); quality-gate section lookup (S3) and kernel digest (S5); a
per-profile no-regression rule.

## Definitions

- **Whole-dir profiles:** the 7 slice-mode profiles whose Inputs table lists `.harness/steering/` as one Mandatory
  row today: `asdd-validation-agent` (`cli/agents/asdd-validation-agent.md:102`), `asdd-domain-agent` (`:99`),
  `asdd-design-agent` (`:105`), `asdd-task-planning-agent` (`:104`), `asdd-implementation-agent` (`:115`),
  `asdd-refactor-agent` (`:107`), `asdd-knowledge-agent` (`:110`) (grep verified 2026-12-04).
- **Tag-scoped steering set** of a whole-dir profile: the row of that profile in Appendix A. Each row is the union of
  (a) the `inclusion: always` files of the `AGENTS.md` INIT kernel, (b) the `inclusion: auto` files whose `tags`
  contain the profile's phase (`AGENTS.md` INIT step 4; `task_planning` spelling), and (c) the steering files the
  profile names anywhere in its text, minus the Reference reads its Boot step replaces (`structure.md`, `product.md`).
- **Out-of-scope steering** (pending Domain agent, DOM-001): a `.harness/steering/*.md` file outside the profile's
  Tag-scoped steering set. It is read neither at boot nor on fallback.
- **Query-mode pack:** a Context pack produced by `asdd context "<query>"` (Profile mode query of the command, not of
  the agent; `domain-model.md` → Context pack).
- **Knowledge pack query:** the literal query `design decision ADR <slice-id>`, where `<slice-id>` is the slice the
  Knowledge agent curates (Spec decision, handoff 2; probe `asdd context "design decision ADR telemetry-emitters"`:
  exit 0, 6,435 estimated tokens, design sections of 8 other slices among the items).
- **Boot-scope method:** the measurement method of REQ-005: the adoption method (pairs, pinned before set at
  `6783123`, kept reads on both sides, generated files pinned) with the replaced reads of REQ-001 and REQ-002.
- **Adoption method:** the method of `context-pack-adoption` REQ-006 and its Appendix A rules 1–10, unchanged.

## Feature: Agent guidance

### REQ-001: Whole-dir profiles load only their tag-scoped steering set

**Category:** IMPROVEMENT
**Source:** BEH-01 (must-have); PO Q2 (`AGENTS.md` INIT step 4 wins)
**Description:** Each whole-dir profile states the selection rule of its tag-scoped steering set instead of the whole
`.harness/steering/` directory, and every other read keeps its current class.
**Actor:** Pipeline agent (whole-dir profiles); Implementation agent (edits the profiles)

**Acceptance Criteria (EARS):**
- When the slice ships, each whole-dir profile's Inputs table shall state its steering input as the selection rule
  "`.harness/steering/` `inclusion: always` files, `inclusion: auto` files tagged `<phase>`, and the steering files
  named in this profile", whose result is that profile's Appendix A row, except the Reference reads its Boot step
  replaces (`structure.md`, `product.md`), and shall not list `.harness/steering/` as a whole-directory Mandatory row.
- When the slice ships, `grep -n '| \`.harness/steering/\` *|' cli/agents/*.md` shall print no line.
- When the slice ships, the Spec, Validation, and Design profiles shall keep `docs/architecture/domain-model.md` as a
  Gate input read in full, and the Domain profile shall keep it as its Write target (TL Q-V4).
- When the slice ships, the Discovery, Lite, Spec, and QA profiles shall keep their steering rows and their Boot step
  text unchanged (Discovery `:68` and Spec `:65` already scope by tag).

**Domain Entities:** Pipeline agent, Boot step, Boot read classes (Gate input, Write target, Reference read), Guidance
document (`inclusion`, tags), Phase; Kept read and Out-of-scope steering (pending Domain agent, DOM-001)
**Non-Functional Classification:** PERFORMANCE (boot context)
**Priority:** MUST
**Traceability:** capability.md → Functional Scope → BEH-01; Current implementation audit "Steering scope in
profiles"; Estimates S2; Open Questions Q2; validation AMB-001, AMB-002, CON-001, EARS-001, TRC-002

---

### REQ-002: The Knowledge agent boots without `registry.json` and every `design.md`

**Category:** IMPROVEMENT
**Source:** BEH-02 (must-have); PO Q3; PO Q-V1; reverses `context-pack-adoption` requirements 1.3.2 Appendix A rule 10
**Description:** The Knowledge agent replaces `registry.json` and other slices' `design.md` with the slice pack plus
one query-mode pack, and reads another slice's `design.md` only when a pack item is that slice's design id.
**Actor:** Knowledge agent (Pipeline agent of the knowledge phase); Implementation agent (edits the profile)

**Acceptance Criteria (EARS):**
- When the slice ships, the Knowledge profile shall direct the Knowledge agent to run `asdd context <slice-id>` and
  then `asdd context "design decision ADR <slice-id>"`, and to read its own slice's `design.md` and slice
  `manifest.json` in full.
- When both packs exit 0 with no `degraded:` line, the Knowledge agent shall not read
  `.harness/state/registry.json` or any `.harness/specs/<other-slice-id>/design.md`, except that it may read an
  `.harness/specs/<other-slice-id>/design.md` in full when a Pack item's id is `spec:<other-slice-id>:design` or a
  section id of it (`spec:<other-slice-id>:design#…`); such on-demand reads are outside the measured boot set
  (REQ-005).
- If either pack run is unavailable, exits non-zero, or prints a `degraded:` line, then the Knowledge agent shall make
  the Reference reads of its Boot step, read `registry.json` and `.harness/specs/*/design.md` in full, and state
  "boot fallback: <cause>" in the `evidence` of its next Session.
- When the slice ships, the Knowledge profile Inputs table shall not list `registry.json` or
  `.harness/specs/*/design.md` as Mandatory, and its boot step shall not state "still read `registry.json`"
  (today `cli/agents/asdd-knowledge-agent.md:61,102,104`).
- When the slice ships, the Knowledge profile shall state the accepted risk (a cross-slice conflict visible only in a
  full read of another slice's `design.md` can be missed) and its mitigation (the on-demand read above) (PO Q3).

**Domain Entities:** Pipeline agent, Boot step (per-pack limits pending Domain agent, DOM-003), Context pack, Pack
item, Knowledge index, Degraded pack, Session (`evidence`), Slice, Boot read classes (Reference read, Phase input)
**Non-Functional Classification:** PERFORMANCE (boot context; ≤ 8,000 estimated tokens per pack at the default
budget)
**Priority:** MUST
**Traceability:** capability.md → Functional Scope → BEH-02; audit "Knowledge boot reads", "Query-mode pack";
Estimates S1; Open Questions Q3; validation AMB-003, AMB-008, CON-002, DOM-003, EARS-001; reversal of
`.harness/specs/context-pack-adoption/requirements.md` 1.3.2 Appendix A rule 10 (PO/TL F-01 option a, 2026-12-04),
which keeps describing the adoption method and its report (REQ-005 AC6); dropping `registry.json` is the Boot step's
override of `AGENTS.md` INIT step 2, as in `context-pack-adoption` REQ-001

---

### REQ-003: Pack additions go through a context-pack spec amendment

**Category:** IMPROVEMENT
**Source:** BEH-03 (must-have); PO Q4; TL Q-V2
**Description:** The slice changes no `asdd context` behavior; a pack addition any agent finds necessary to drop a
read is raised to the Spec agent as a context-pack spec amendment.
**Actor:** Implementation agent; Spec agent (receives the amendment)

**Acceptance Criteria (EARS):**
- When the slice ships, `git diff 63f08c8..HEAD -- cli/src/harness/context-pack.mjs` shall print nothing (`63f08c8`
  is HEAD at the spec session 004).
- If a Pipeline agent of this slice finds that a read can be dropped only by a Context pack addition, then that agent
  shall record a `phase_blocked` Session whose `concerns` name the read, the addition, and the Spec agent as the next
  owner, instead of editing `asdd context`.

**Domain Entities:** Context pack, Pipeline agent, Session, Requirement
**Non-Functional Classification:** MAINTAINABILITY
**Priority:** MUST
**Traceability:** capability.md → Functional Scope → BEH-03; Out of Scope (S3, S5); Open Questions Q4; validation
AMB-004, ACT-002

---

### REQ-004: Changed profiles state their reads, match their copies, and keep the guidance caps

**Category:** IMPROVEMENT
**Source:** BEH-04 (must-have)
**Description:** Each profile this slice changes states its boot step, replaced reads, kept reads, and fallback; its
`.agents/agents/` copy is byte-identical; no always-loaded text is added.
**Actor:** Implementation agent; QA agent (verifies)

**Acceptance Criteria (EARS):**
- When a profile under `cli/agents/` is changed by this slice, the profile shall state its boot step, its replaced
  reads, its kept reads, and its fallback, and `cmp` of it against `.agents/agents/<same name>` shall report no
  difference (15 of 15 copies identical on 2026-12-04).
- When the slice ships, `node cli/bin/asdd.mjs kit agents-lint` shall exit 0.
- When the slice ships, `cli/test/guidance.test.mjs` shall pass, including the always-loaded steering plus `AGENTS.md`
  byte test (`< 36,627`, `:114`; 36,624 today) and the no-cutoff test for shipped agent prompts (`:109`).
- When the slice ships, the byte size of `AGENTS.md` and of each `inclusion: always` steering file shall be ≤ its size
  at `63f08c8`.

**Domain Entities:** Guidance document, Always-loaded steering, Pipeline agent, Boot step, Boot read classes
**Non-Functional Classification:** MAINTAINABILITY, PERFORMANCE (always-loaded budget)
**Priority:** MUST
**Traceability:** capability.md → Functional Scope → BEH-04; NFR Performance (byte cap); Success Metrics (11 of 11
profiles, agents-lint); audit "Always-loaded byte cap"; validation AMB-007

---

## Feature: Measurement

### REQ-005: `asdd kit measure-boot` gains a slice-scoped mode that gates the boot-scope method at ≥ 25%

**Category:** IMPROVEMENT
**Source:** BEH-05 (must-have); PO Q1 (a), Q5 (a); PO Q-V3 (target ≥ 25%, supersedes Q1's 28%); Spec decision,
handoff 1
**Description:** `asdd kit measure-boot --slice context-pack-boot-scope` measures the boot-scope method, writes its own
report, and gates on a total actual reduction of at least 25%; the command without `--slice` keeps the adoption method,
report path, and gate.
**Actor:** Implementation agent (builds the mode, writes `measurement.md`); QA agent (re-runs `--check`)

**Acceptance Criteria (EARS):**
- When the Implementation agent runs `asdd kit measure-boot --slice context-pack-boot-scope`, the tool shall measure
  the 8 baseline slices × 11 slice-mode profiles of the adoption method, with the before set pinned at `6783123`,
  kept reads counted on both sides, and generated files pinned by recorded byte count, and shall write
  `.harness/specs/context-pack-boot-scope/measurement.md` with each pair's resolved before and after files, their
  estimated tokens, and the measured commit.
- When the tool builds a whole-dir profile's after set in the boot-scope method, the tool shall keep, of the
  `.harness/steering/*.md` files, only that profile's Appendix A row, and shall otherwise apply the Reference reads of
  the adoption method.
- When the tool builds the Knowledge agent's after set in the boot-scope method, the tool shall drop
  `.harness/state/registry.json` and every `.harness/specs/<id>/design.md` with `<id>` other than the baseline slice,
  and shall add the stdout of `asdd context "design decision ADR <slice-id>" --budget 8000` for that slice.
- When the measurement completes, the report shall state the total actual reduction over all 88 pairs and shall list
  every pair whose after exceeds its before with both values, labelling the QA agent's pairs "known increase (PO Q5)".
- When `asdd kit measure-boot --slice context-pack-boot-scope --check` runs, the command shall exit 0 only when the
  report exists, the unrounded ratio `(before − after) / before` is ≥ 0.25, and the report's totals and per-pair
  tokens match the run, and shall exit 1 otherwise; a per-pair increase shall not change the exit code.
- When `asdd kit measure-boot --check` runs without `--slice`, the command shall apply the adoption method, the
  `after ≤ before` gate, and `.harness/specs/context-pack-adoption/measurement.md`, and shall exit 0 on that report
  at its recorded commit.
- If `--slice` names a slice with no registered method, or an `asdd context` run of the measurement exits non-zero or
  prints a line starting `degraded:` (slice pack or Knowledge query pack), then the command shall exit 2 and shall
  write no report.

**Domain Entities:** Context pack, Degraded pack, Pipeline agent, Slice, Phase, Guidance document, Boot read classes;
Kept read (pending Domain agent, DOM-001); Kit verification threshold (pending Domain agent, DOM-002)
**Non-Functional Classification:** PERFORMANCE, OBSERVABILITY
**Priority:** MUST
**Traceability:** capability.md → Functional Scope → BEH-05; NFR Performance (target, pinned `6783123`; capability Q1's
≥ 28% superseded by PO Q-V3 ≥ 25%); Success Metrics; audit "Measurement tool" (`measure-boot-context.mjs:433` default
path, `:449-458` hard-coded classes and rule 10); Open Questions Q1, Q5, "For Spec" item 1; validation AMB-001,
AMB-005, AMB-006 (a, b), ACT-001, DOM-002, RSK-001

---

## Appendix A: Tag-scoped steering set per whole-dir profile

Built from `.harness/steering/*.md` front matter and grep of `cli/agents/asdd-<name>-agent.md` at `63f08c8`
(2026-12-04). Columns: (a) `inclusion: always` kernel files per `AGENTS.md` INIT step 1, identical for every row:
`README.md`, `controls.md`, `manifest.md`, `security-rules.md`, `session-loop.md`, `skills.md`; (b) `inclusion: auto`
files whose `tags` contain the phase; (c) steering files the profile names in its text that (a) and (b) miss. The
Reference reads `structure.md` and `product.md` are excluded from every row (Boot step; CON-001). `_steering-profile.md`
and `_template-profile.md` (grammar and template) and `templates/` are in no row.

| Profile | Phase tag | (b) auto files tagged with the phase | (c) named in profile text | Evidence for (c) |
|---|---|---|---|---|
| `asdd-validation-agent` | `validation` | `knowledge.md`, `quality-gates.md`, `quality-gates.phases.md`, `quality-gates.project.md` | none | — |
| `asdd-domain-agent` | `domain` | `domain-layer.md`, `domain-layer.project.md`, `quality-gates.phases.md` | `quality-gates.md` | `asdd-domain-agent.md:120` |
| `asdd-design-agent` | `design` | `design-system.md`, `domain-layer.md`, `domain-layer.project.md`, `quality-gates.phases.md`, `tech.md` (`structure.md` excluded) | `quality-gates.md` | `asdd-design-agent.md:64,124` |
| `asdd-task-planning-agent` | `task_planning` | `domain-layer.md`, `domain-layer.project.md`, `knowledge.md`, `quality-gates.exec.md`, `quality-gates.md`, `quality-gates.phases.md`, `quality-gates.project.md` | `tech.md` | `asdd-task-planning-agent.md:65` |
| `asdd-implementation-agent` | `implementation` | `domain-layer.md`, `domain-layer.project.md`, `knowledge.md`, `quality-gates.exec.md`, `quality-gates.md`, `quality-gates.project.md`, `spec-drift.md` | `tech.md` | `asdd-implementation-agent.md:187` |
| `asdd-refactor-agent` | `refactor` | `domain-layer.md`, `domain-layer.project.md`, `knowledge.md`, `quality-gates.exec.md`, `quality-gates.md`, `quality-gates.project.md`, `spec-drift.md` | none | — |
| `asdd-knowledge-agent` | `knowledge` | `knowledge.md`, `quality-gates.learn.md` | `quality-gates.md` | `asdd-knowledge-agent.md:65` |

A row changes only by a spec amendment: a later `tags` edit or a new steering file name in a profile is a REQ-003-style
amendment to this table, not a silent change of the after set (D-1).

## Post-ship success metric (capability Success Metrics; not an acceptance criterion)

Knowledge-phase `cache_read_tokens` per run in `asdd status --metrics` lower than the pre-adoption snapshot, reported
by the Knowledge agent.

## Coverage

| Capability item | REQ |
|---|---|
| BEH-01 | REQ-001 (Appendix A) |
| BEH-02 | REQ-002 |
| BEH-03 | REQ-003 |
| BEH-04 | REQ-004 |
| BEH-05 | REQ-005 (Appendix A) |
| NFR Performance (target ≥ 25% per PO Q-V3, pinned before set) | REQ-005 |
| NFR Performance (pack ≤ 8,000 per pack; boot step limits unchanged) | REQ-002, REQ-005 |
| NFR Performance (always-loaded < 36,627 bytes) | REQ-004 |
| NFR Security (no new data class) | no change; no REQ |
| Success Metrics (gate exit 0; 11 of 11 profiles; agents-lint) | REQ-005, REQ-001, REQ-002, REQ-004 |

## Spec decisions (Discovery handoffs)

1. **`measure-boot` support: a slice-scoped mode** (`--slice <slice-id>`), not only a second replaced-class table.
   The two methods differ in four places: replaced classes (REQ-001 steering, REQ-002 Knowledge), the added
   query-mode pack, the gate (`after ≤ before` vs ≥ 25%), and the report path. A mode bundles all four under one
   selector; the default (no `--slice`) keeps every adoption value, so the adoption report still `--check`s (REQ-005
   AC6). The replaced-class table becomes one entry per method inside the mode. The argument is registry-declared
   (`cli/registry/contribution-points.json`, generated help and completion).
2. **Knowledge pack query:** the profile states the literal `asdd context "design decision ADR <slice-id>"`. It is
   reproducible from the slice id alone, so REQ-005 runs the same string per baseline slice and counts its actual
   stdout instead of a flat 8,000. The probe for `telemetry-emitters` returned the design sections of 8 other slices.
   The profile text names the query once and holds no numeric cutoff (REQ-004 AC3).

## Notes for Design (not requirements)

- D-1: Steering tags are read from the working tree (adoption reading A4). Appendix A fixes the after set per profile;
  Design decides whether the tool derives it from front matter plus a per-profile list of (c) files and fails on drift
  from Appendix A, or transcribes Appendix A, and whether the report records each row.
- D-2: The 25% value is a Kit verification threshold (DOM-002, pending Domain agent): a method constant in
  `measure-boot-context.mjs` citing PO Q-V3, or a `quality-gates.project.md` slot. Not in shipped steering or agent
  prompts.
- D-3: Boot step time for the Knowledge agent now spans two pack runs; the adoption limit (≤ 3 s p95 per phase) is
  unchanged and its verification is QA's (NFR-001 deferred; measured about 1.65 s combined).
- D-4: `steeringFrontMatter` (`measure-boot-context.mjs:286`) reads `_steering-profile.md` as `inclusion: always`
  (its line is `inclusion: always | auto  # …`). Appendix A column (a) follows the `AGENTS.md` INIT kernel list instead;
  the tool must match Appendix A.

## Deferred validation findings (LOW; no one-line fix or outside the Spec agent's boundary)

- AMB-006 (c): relation of the positional `[out]` to `--slice` — Design decides (the report path in AC1 is the
  default).
- NFR-001: 3 s p95 with two packs — stays QA's (D-3); TL may promote it to a criterion.
- TRC-001: back pointer from `context-pack-adoption` Appendix A rule 10 — needs TL approval to touch a closed slice's
  spec, or a Knowledge-agent entry in `docs/knowledge-base/slices/context-pack-adoption.md`.

## Changelog

- **1.0.1 (2026-12-04, asdd-spec-agent)** — validation correction pass (`spec-validation-report.md` 1.0.0, PO/TL/Domain
  answers Q-V1…Q-V4 by eencinas).
  - AMB-001 (HIGH): added Appendix A (7 rows: always files, phase-tagged auto files, steering files named anywhere in the
    profile); Definitions, REQ-001 AC1, and REQ-005 AC2 point at it.
  - AMB-004 (HIGH, TL Q-V2): REQ-003 AC1 now `git diff 63f08c8..HEAD -- cli/src/harness/context-pack.mjs` prints
    nothing.
  - AMB-002: REQ-001 AC1 states the selection rule as the Inputs row text.
  - AMB-003 (PO Q-V1): REQ-002 AC2 permits (not requires) a full read of another slice's `design.md` only when a Pack
    item id is `spec:<other-slice-id>:design` or one of its section ids (`#…`; the form packs emit); trace results no
    longer trigger it; on-demand reads are outside the measured boot set.
  - AMB-005: REQ-005 AC7 adds a `degraded:` line in `--slice` mode → exit 2.
  - CON-001: REQ-001 AC1 and Appendix A exclude the Reference reads the Boot step replaces.
  - DOM-001…DOM-003 (Domain Q-V4): Out-of-scope steering defined; Kit verification threshold and per-pack Boot step
    limits cited as pending Domain agent; NFR wording "per pack".
  - RSK-001 / PO Q-V3: target lowered from ≥ 28% to ≥ 25% (REQ-005 title, Description, AC5; Coverage; Spec decision 1;
    D-2). Capability Q1 (≥ 28%) is superseded by Q-V3 (≥ 25%); `capability.md` is Discovery's file and is aligned by
    the main session.
  - LOW one-line fixes: AMB-006 (a, b) unrounded ratio and report must exist; AMB-007 byte size ≤ size at `63f08c8`
    (AC4 trigger now "When the slice ships"); AMB-008 fallback makes the Boot step Reference reads; CON-002 INIT step 2
    override cited; ACT-001 PO removed from REQ-005 Actor; ACT-002 `concerns` name the next owner; EARS-001 ship
    trigger in REQ-001 AC1/AC3 and REQ-002 AC1; TRC-002 REQ-001 AC4 keeps the 4 unchanged profiles' Boot step text.
    REQ-004 AC1 copy count corrected to 15 of 15 (cmp re-run).
  - Deferred: AMB-006 (c), NFR-001, TRC-001 (see above).
- **1.0.0 (2026-12-04, asdd-spec-agent)** — initial READY spec.
