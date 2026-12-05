# Requirements: context-pack-query-hygiene — query packs keep their budget, `kit measure-boot --check` reproduces its reports

**Author:** asdd-spec-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent; `node cli/bin/asdd.mjs context` (boot), `asdd knowledge
search`, skills `domain-language-extraction`, `anti-pattern-detection`; grep/sed reads of `context-pack.mjs`,
`measure-boot-context.mjs`, `knowledge-lib.mjs`; codegraph MCP not used, the slice pack covered the code side)

Spec version: 1.0.1
Status: READY
Scope: ad-hoc / `context-pack-query-hygiene` (must_have)
Governance Mode: PEER-REVIEW-ONLY
Spec confidence score: 0.86
Uncertainty Factors: (1) Terms the domain model does not hold yet: Generated report, Query pack, Set glob, Recorded
commit, Pack output, Pinned table, Per-pair file lists, Pack drift (glossary `new`; Domain agent to rule, validation
DOM-001/DOM-002). (2) A-3
(the adoption report is reproducible from git objects plus its own content) is unproved; REQ-003 AC5/AC6 make a
failure detectable as `match: no`, they do not assume success (validation RSK-001: Design writes the A-3 proof test
first). (3) The generated-report rule keeps the Contrast verdict as the first key and applies in query mode only
(`context-pack` 1.5.0 Definitions "Cut order"); PO question SQ-1 open.
Last updated: 2026-12-05 (errata 1.0.1)
Owner: Tech Lead (squad)

Source: `.harness/specs/context-pack-query-hygiene/capability.md` CAP-004, BEH-01…BEH-05, Non-Functional Requirements,
PO answers Q1–Q5 (eencinas, 2026-12-04). Out of scope: own-slice query relevance (known limitation KL-Q3), `SPEC_HITS`,
semantic ranking, `knowledge search` ranking, new reduction targets, rewriting either `measurement.md`.

The `asdd context` contract change (BEH-01, BEH-02) is normative in `.harness/specs/context-pack/requirements.md`
1.5.0 (REQ-008, Definitions "Generated report item", "Cut order"); REQ-001 and REQ-002 here state the observable result
on this repository and cite those criteria.

## Definitions

- **Baseline slices:** the 8 slices of the measured pairs of both measurement methods: `cli-args`, `context-pack`,
  `cost-metrics`, `kit-hygiene`, `mutation-testing`, `platform-contract`, `telemetry-emitters`, `tracker-binding`
  (`## Per-pair tokens` of `.harness/specs/context-pack-boot-scope/measurement.md` and
  `.harness/specs/context-pack-adoption/measurement.md`).
- **Knowledge query pack:** the Context pack printed by `asdd context "design decision ADR <slice-id>" --budget 8000`
  (query mode; `context-pack-boot-scope` REQ-002).
- **Generated report item:** as defined in `context-pack` requirements 1.5.1: a `spec:` Pack item whose Knowledge
  index chunk doc type is `measurement`, `spec-coverage-report`, `spec-validation-report`, or `code-review-report`
  (PO Q2). Every other `spec:` item is specification.
- **Shipping commit:** the commit QA verifies for this slice.
- **Measurement report:** `.harness/specs/context-pack-adoption/measurement.md` (adoption method) or
  `.harness/specs/context-pack-boot-scope/measurement.md` (boot-scope method), unchanged from HEAD 4bced8e.
- **Recorded commit:** the commit in the report's `- Commit:` line (adoption `2d7484b`, boot-scope `9f03a04`).
- **Set glob:** a glob or directory entry of a measured read set (for example `.harness/specs/*/design.md`).
- **Pinned table:** the report section `## Pinned (not tracked at the measured commit)`.
- **Pack line:** a line of the report section `## Per-pair file lists` of the form
  `` - `asdd context <arg> --budget 8000 (stdout)` <tokens> ``; its `<tokens>` is the recorded pack output size.
- **Pack drift:** the sum over the method's distinct packs of (live estimated tokens − recorded pack-line tokens).

---

## Feature: Query pack budget

### REQ-001: A query pack is not cut short by one oversized Pack item

**Category:** IMPROVEMENT
**Source:** BEH-01 (PO Q1 option d3)
**Description:** When a Pack item does not fit the remaining budget, the Knowledge query pack still keeps later Pack
items that fit, so it fills at least 7,000 of 8,000 estimated tokens when its matching items exceed the budget.
**Actor:** Knowledge agent (a Pipeline agent running the Boot step query pack)

**Acceptance Criteria (EARS):**
- When a Pipeline agent runs `asdd context` and a Pack item in cut order does not fit the budget, the system shall drop
  that item and keep each later item in cut order that still fits (verification on this repository of
  `context-pack` REQ-008 AC1, 1.5.0; normative text there).
- When the Knowledge agent runs the Knowledge query pack for each Baseline slice after `asdd knowledge sync` at the
  shipping commit, and the
  printed dropped count of that pack is greater than 0, the system shall print a size of at least 7,000 estimated
  tokens (today 734–1,659 for 7 of 8, capability audit).
- When the system prints any Context pack under this rule, the system shall print a size of at most the budget, except
  in the `over budget` case (verification of `context-pack` REQ-007 and REQ-008 AC4).
- When `asdd context` runs twice with the same arguments on the same working tree and indexes, the system shall print
  byte-identical output (verification of `context-pack` REQ-010).
- While the Knowledge index and the Codegraph index are warm (one unmeasured run first), when `asdd context
  context-pack` runs 10 times on this repository, the system shall complete with a nearest-rank p95 wall time of at most
  3,000 ms (verification of `context-pack` REQ-011).

**Domain Entities:** Context pack, Pack item, Knowledge index, Pipeline agent; Knowledge query pack (new, uncertainty 1)
**Non-Functional Classification:** PERFORMANCE (context size, wall time), RELIABILITY (determinism)
**Priority:** MUST
**Traceability:** capability.md → Functional Scope → BEH-01; Success Metrics (≥ 7,000); NFR Performance, Determinism

### REQ-002: Generated reports do not displace specification in query packs

**Category:** IMPROVEMENT
**Source:** BEH-02 (PO Q1 option b, Q2)
**Description:** In a query pack, Generated report items come after every other Pack item of the same Contrast
verdict, and they stay in the Knowledge index.
**Actor:** Knowledge agent

**Acceptance Criteria (EARS):**
- When the system orders the Pack items of a query-mode Context pack, the system shall place every Generated report
  item after every other Pack item of the same Contrast verdict (verification of `context-pack` 1.5.1 Definitions "Cut
  order" and REQ-008 AC6).
- When the Knowledge agent runs the Knowledge query pack for each Baseline slice after `asdd knowledge sync` at the
  shipping commit, the system
  shall list no Generated report item before a `spec:` item of a `design`, `requirements`, or `tasks` chunk with the
  same Contrast verdict, among the kept items and in the dropped summary (count over the 8 packs = 0).
- When `asdd knowledge sync` indexes `.harness/specs/` at the shipping commit, the Knowledge index shall hold, per doc
  type `measurement`, `spec-coverage-report`, `spec-validation-report`, and `code-review-report`, the same count of
  chunks as `asdd knowledge sync` produces for the same files without this slice's change (the slice changes no
  indexing).
- When the system orders the Pack items of a Context pack, the system shall keep the Contrast verdict order `gap`,
  `stale`, `unspecified`, `implemented` as the first ordering key; a Generated report item of an earlier verdict stays
  before a specification item of a later verdict (verification of `context-pack` 1.5.1 Definitions "Cut order").

**Domain Entities:** Context pack, Pack item, Contrast verdict, Knowledge index; Generated report (new, uncertainty 1)
**Non-Functional Classification:** PERFORMANCE (context size)
**Priority:** MUST
**Traceability:** capability.md → BEH-02; Open Questions Q1, Q2; Out of Scope (`knowledge search` ranking)

## Feature: Reproducible boot measurement

### REQ-003: `kit measure-boot --check` reproduces a written Measurement report

**Category:** IMPROVEMENT
**Source:** BEH-03 (PO Q4)
**Description:** `--check` measures against the report's recorded commit, Pinned table, and Pack lines, so an unchanged
report prints `match: yes` and is not rewritten.
**Actor:** Kit maintainer (QA agent runs it as evidence)

**Acceptance Criteria (EARS):**
- When the Kit maintainer runs `asdd kit measure-boot --check` or `asdd kit measure-boot --slice <id> --check` and the
  Measurement report names a Recorded commit, the system shall resolve each Set glob against the files tracked at the
  Recorded commit plus the paths of the Pinned table, and shall count no file that is neither tracked at the Recorded
  commit nor named in the Pinned table in any before or after read set (totals and per-pair values).
- When `--check` needs the estimated tokens of a Pack output, the system shall take them from the report's Pack line
  for that pack and shall run no `asdd context` to compute the totals, the gate, or the match.
- When the Kit maintainer runs `asdd kit measure-boot --check` and `asdd kit measure-boot --slice
  context-pack-boot-scope --check` at the shipping commit, and again after one extra `asdd knowledge sync`, the system
  shall print `match: yes` and exit with status 0 for each run.
- If the Measurement report has no Pack line for a pack the method needs, then the system shall name that pack in a
  note, print `match: no`, and exit with status 1, for either method (PO SQ-2, 2026-12-05: fail closed).
- When `--check` runs on the unchanged adoption Measurement report, the system shall print before and after sums equal
  to the report's recorded sums (4,648,148 and 4,356,055; reduction 6.28%).
- If any total or per-pair value that `--check` computes differs from the Measurement report, then the system shall
  print `match: no` and exit with status 1.
- When `--check` runs, the system shall write no file, and `git diff --exit-code` on both Measurement reports shall exit
  0 (official figures 6.28% and 31.23% unchanged).
- When `--check` runs twice on the same commit for the same report, the system shall print identical totals.
- When `--check` reads git objects, the system shall start `git` with an argument array and no shell.

Process note (not an AC): AC5 and AC6 prove A-3 instead of assuming it. If AC5 fails on the unchanged adoption report,
the Implementation agent escalates to the TL and does not rewrite the report (capability A-3; validation RSK-001: Design
writes this test first).

**Domain Entities:** Measurement method; Measurement report, Recorded commit, Set glob, Pinned table, Pack line (new,
uncertainty 1)
**Non-Functional Classification:** RELIABILITY (reproducibility), PERFORMANCE, SECURITY
**Priority:** MUST
**Traceability:** capability.md → BEH-03; Success Metrics (`match: yes`, exit 0, after an extra sync); NFR
Performance, Security, Determinism; Assumptions A-3

### REQ-004: Re-measure boot scope after the fix without a new official report

**Category:** IMPROVEMENT
**Source:** BEH-04 (PO Q5, Q-V3)
**Description:** The QA agent re-measures the boot-scope method at the shipping commit into a scratch path; the live
reduction stays at or above 25% and the official figures stay 6.28% and 31.23%.
**Actor:** QA agent

**Acceptance Criteria (EARS):**
- When the slice reaches QA, the QA agent shall run `asdd kit measure-boot <scratch path> --slice
  context-pack-boot-scope` at the shipping commit with a scratch path outside `.harness/specs/`, and the system shall
  print gate `PASS` and exit with status 0 (boot-scope gate: unrounded reduction ≥ 0.25, `BOOT_SCOPE_MIN_REDUCTION`,
  CPA-5).
- If the run prints gate `FAIL` or exits non-zero, then the QA agent shall record `phase_blocked` for QA with the
  printed totals.
- When the QA agent records QA evidence, the QA agent shall state 6.28% (adoption) and 31.23% (boot-scope) as the
  official figures and the live value as a non-official re-measurement, and `git status --porcelain -- .harness/specs/`
  shall list no new or changed `measurement.md`.

**Domain Entities:** Measurement method; Measurement report (new, uncertainty 1)
**Non-Functional Classification:** PERFORMANCE (boot context size)
**Priority:** MUST
**Traceability:** capability.md → BEH-04; Success Metrics (≥ 25%); Open Questions Q5

### REQ-005: `--check` shows live Pack drift without changing the exit code

**Category:** IMPROVEMENT
**Source:** BEH-05 (PO Q4: included)
**Description:** `--check` also runs each recorded pack live and prints the Pack drift as information only.
**Actor:** Kit maintainer

**Acceptance Criteria (EARS):**
- When `--check` runs with a Measurement report that holds Pack lines, the system shall run each of the method's
  distinct packs live and print one line with the Pack drift as a signed integer of estimated tokens (line wording:
  Design).
- When the system prints the Pack drift, the system shall leave the gate, the match, and the exit status as REQ-003
  decides them, for any drift value.
- If a live pack run exits non-zero, then the system shall print the Pack drift line as unavailable with the failed
  pack named, and shall leave the exit status as REQ-003 decides it.
- When `--check` runs on this repository, the system shall complete within 60 s per method, the live Pack drift runs
  included (today 5.4 s adoption, 9.9 s boot-scope without them).

**Domain Entities:** Context pack, Measurement method; Pack drift (new, uncertainty 1)
**Non-Functional Classification:** RELIABILITY (observability)
**Priority:** MUST
**Traceability:** capability.md → BEH-05; Open Questions Q4

---

## Coverage

| Capability item | REQs |
|---|---|
| BEH-01 | REQ-001; `context-pack` 1.5.0 REQ-008 AC1, AC4, AC5 |
| BEH-02 | REQ-002; `context-pack` 1.5.1 Definitions "Generated report item", "Cut order"; REQ-008 AC6 |
| BEH-03 | REQ-003 |
| BEH-04 | REQ-004 |
| BEH-05 | REQ-005 |
| NFR Performance | REQ-001 AC5, REQ-005 AC4 (covers every `--check` run) |
| NFR Security | REQ-003 AC9; `context-pack` REQ-012 unchanged |
| NFR Determinism | REQ-001 AC4, REQ-003 AC8 |
| Assumption A-3 | REQ-003 AC5, AC6 (failure detectable) + process note |
| KL-Q3 | out of scope |
| Capability Out of Scope "slice-mode item set" | unchanged as the slice-mode candidate item set; the slice-mode kept set may change under `context-pack` REQ-008 AC1 1.5.0 (validation CON-001, PO-accepted via the d3 Estimates row) |

## Current behavior verified (HEAD 4bced8e, working tree)

- Cut order: `compareItems` `cli/src/harness/context-pack.mjs:758-760` (verdict rank, score desc, id asc).
- Longest prefix: `fitBudget` `cli/src/harness/context-pack.mjs:985-986` (`best` = largest k that fits).
- Doc type of a spec chunk = file name without `.md`: `cli/src/harness/knowledge-lib.mjs:168`.
- `--check` measures at the recorded commit with the Pinned bytes but runs packs live and lists Set globs in the
  working tree: `cli/src/harness/measure-boot-context.mjs:929-938` (`checkMeasurement`), `:310-336`
  (`directMarkdown`, `expandGlob`), `:614` (`defaultContextRunner`); exit status from gate and match only (`:937`).

## Open questions for the PO

- **SQ-1** (REQ-002 AC1, AC4; `context-pack` 1.5.0 "Cut order"). Generated reports rank last within their verdict
  (verdict stays the first key) and only in query mode. Options: (i) as written; (ii) after every non-report item of
  every verdict; (iii) also in slice mode. Recommendation: (i): it is what BEH-02 states ("of the same verdict"), and
  with REQ-008 AC1 (d3) an oversized report no longer blocks later items. Design may pin (ii) or (iii) only through a
  further amendment.
- **SQ-2** — resolved by the PO 2026-12-05: fail closed (REQ-003 AC4, `match: no`, exit 1).

## Changelog

- **1.0.1 (2026-12-05)** — Validation correction pass (`spec-validation-report.md`, PASSED_WITH_WARNINGS; PO/TL
  eencinas "si", option a). AMB-001: REQ-003 AC4 fails closed (`match: no`, exit 1, either method; PO SQ-2). AMB-002:
  REQ-004 AC1/AC2 judge the printed gate and exit status, not an unprinted ratio. AMB-004: Generated report item decided
  by chunk doc type only. AMB-005: REQ-003 AC1 "count … in any before or after read set". AMB-006: REQ-001 AC2 and
  REQ-002 AC2 run after `asdd knowledge sync`. AMB-007: REQ-002 AC3 states per-doc-type chunk counts. DUP-001:
  REQ-001 AC1/AC3/AC4/AC5 and REQ-002 AC1/AC4 phrased as verification of the cited `context-pack` criterion. CON-001:
  Coverage note (slice-mode candidate set unchanged, kept set may change). EARS-001: REQ-003 AC5 split into AC5 (When)
  and AC6 (If) plus a process note; REQ-003 AC numbers 6…8 shift to 7…9. Deferred: DOM-001/DOM-002 to the Domain agent;
  TRC-001 and RSK-001 (A-3 proof test first) to Design. AMB-003 is fixed in `context-pack` 1.5.1 (REQ-008 AC6).

- **1.0.0 (2026-12-05)** — Initial Spec, REQ-001…REQ-005 from CAP-004 BEH-01…BEH-05; with `context-pack` requirements
  amendment 1.4.0 → 1.5.0.
