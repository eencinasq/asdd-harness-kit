# Design: context-pack-boot-scope — narrower boot reads, measured and gated

**Author:** asdd-design-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent; `node cli/bin/asdd.mjs context` (slice and query mode),
`codegraph explore`, `node -e` call of `steeringFrontMatter`, grep/sed/wc/cmp of `cli/agents/`, `.agents/agents/`,
`.harness/steering/*.md`, `cli/src/harness/measure-boot-context.mjs`, `cli/registry/contribution-points.json`,
`cli/test/*.test.mjs`; `node cli/bin/asdd.mjs kit measure-boot --check`, `asdd sync|check`)

Design version: 1.0.0
Status: READY
Requirements version: 1.0.1 (READY; `spec-validation-report.md` 2.0.0 PASSED)
Domain model version: section "Context pack boot scope" (`docs/architecture/domain-model.md:256-288`, Domain session
008) and section "Context pack adoption" (CPA-4, CPA-5, Boot step `:183`)
Design confidence score: 0.87
Uncertainty Factors: (1) The ≥ 0.25 gate is still unproven by a tool run (what-if 28.98%–30.33%); the design cannot
change that, only measure it. (2) The `asdd context` part of each after set is a live run, so `--check` match depends on
the Knowledge index state, as in the adoption method (inherited, not new). (3) NFR-001 (two-pack p95 ≤ 3 s) is a QA
probe, not a test, until the TL promotes it (OQ-1).
Last updated: 2026-12-04
Owner: Tech Lead (squad)

---

## Verified current behavior (probes, 2026-12-04, working tree at `63f08c8` + uncommitted slice docs)

| Claim | Evidence |
|---|---|
| 7 whole-dir profiles list `.harness/steering/` as one Mandatory row | `grep -n '\| \`.harness/steering/\` *\|' cli/agents/*.md`: validation `:102`, domain `:99`, design `:105`, task-planning `:104`, implementation `:115`, refactor `:107`, knowledge `:110` |
| Knowledge boot step keeps `registry.json`; Inputs list it and `specs/*/design.md` as Mandatory | `cli/agents/asdd-knowledge-agent.md:61` ("still read `registry.json`"), `:102`, `:104` |
| 15 of 15 `.agents/agents/` copies are byte-identical | `cmp` loop over `cli/agents/*.md`: no difference |
| Profile sizes leave room under A-019 (20,000 bytes) | `wc -c`: largest touched is implementation 17,325; knowledge 12,161 |
| `steeringFrontMatter` returns `inclusion: null` for `_steering-profile.md` and `_template-profile.md` (VAL2-001) | `node -e` over `.harness/steering/*.md`: `_steering-profile.md null`; the file has no front matter (`:3-4` "carries no frontmatter"); front-matter regex `measure-boot-context.mjs:287` needs a leading `---` |
| Front matter reproduces Appendix A rows (a) and (b) for all 7 profiles | same probe: `always` = README, controls, manifest, security-rules, session-loop, skills (the `AGENTS.md` kernel); tags match each row's column (b) |
| The adoption after set keeps `registry.json` and every `design.md` for Knowledge (rule 10) | `isReferenceRead` `measure-boot-context.mjs:456-463`, `isKnowledgePhaseInput` `:453` |
| The adoption method ignores `degraded:` lines; it fails only on exit ≠ 0 | `measure()` `:556-560` checks `r.status` only |
| Report path is the positional `[out]`, default the adoption report | `run()` `:768`, `DEFAULT_OUT` `:433`; registry `cli/registry/contribution-points.json:1791-1803` |
| Knowledge pack query works today | `asdd context "design decision ADR context-pack-boot-scope"`: exit 0, no `degraded:` line, 17,469 bytes (≈ 4,368 estimated tokens) |
| Adoption `--check` passes today (REQ-005 AC6 baseline) | `node cli/bin/asdd.mjs kit measure-boot --check`: `before 4648148 after 4356055 reduction 6.28%`, `gate: PASS`, `match: yes`, exit 0, 8.1 s; its report (`context-pack-adoption/measurement.md:1-12`) has no `Method:` line, commit `2d7484b` |
| `measure()` blast radius is local | `codegraph explore`: callers `checkMeasurement`, `writeMeasurement`, `run`; tests `measure-boot-context.test.mjs` only |
| Existing two-run p95 precedent | `cli/test/context-pack-adoption-guidance.test.mjs:136-163` (AC8: 1 warm-up + 10 runs, p95 ≤ 3000 ms, skip on stale index) |

## 1. Architecture Overview

The slice is two changes on existing artifacts, no new module. (1) Guidance: the Inputs steering row of 7 whole-dir
profiles becomes the Tag-scoped steering set selection rule, and the Knowledge profile's Boot step runs a second,
query-mode pack and stops reading `registry.json` and other slices' `design.md`. (2) Measurement:
`measure-boot-context.mjs` gains a **method table** keyed by slice id; the adoption method stays the default entry
(unchanged numbers, path, and `after ≤ before` gate), and the boot-scope entry reuses the same pairing, pinning, and
before set but applies an extra after-set transform and a ≥ 0.25 unrounded reduction gate (Kit verification threshold).
`asdd context` is not changed (REQ-003).

## 2. Component Map

| Component | Type | Responsibility |
|---|---|---|
| Whole-dir profiles ×6 (`cli/agents/asdd-{validation,domain,design,task-planning,implementation,refactor}-agent.md`) | Guidance document (agent prompt) | Inputs steering row states the Tag-scoped steering set rule for the profile's phase tag (§3.1) |
| Knowledge profile (`cli/agents/asdd-knowledge-agent.md`) | Guidance document (agent prompt) | Two-pack Boot step, on-demand `design.md` reads, fallback, accepted risk, rewritten Inputs rows (§3.2) |
| `.agents/agents/<same name>` ×7 | Installed copy | Byte-identical copy of each changed profile |
| `MEASURE_METHODS` table in `cli/src/harness/measure-boot-context.mjs` | Kit-only configuration (Distribution) | Registers `context-pack-adoption` (default) and `context-pack-boot-scope`; each entry: report path, after-set transform, extra packs, gate, degraded policy (§3.3, ADR-001) |
| `BOOT_SCOPE_STEERING` (Appendix A transcription) + `tagScopedSet()` | Kit-only configuration + pure function | Derives each whole-dir row from working-tree front matter plus the profile's (c) names; fails on drift from the transcription (§3.4, ADR-004) |
| `BOOT_SCOPE_MIN_REDUCTION = 0.25` | Kit verification threshold | Boot-scope gate constant, comment cites PO Q-V3 and CPA-5 (ADR-002) |
| `measure()` / `writeMeasurement()` / `checkMeasurement()` / `renderReport()` / `parseReport()` | Kit-only tool functions | Take a `method` argument; default = adoption entry, so existing callers and tests keep their behavior |
| `run()` + registry entry `kit.measure-boot` (`cli/registry/contribution-points.json`) | CLI adapter | New `--slice <id>` string flag; `[out]` semantics per ADR-003 |
| `cli/src/harness/measure-boot-context.test.mjs` | Kit test | New cases (§9, handoffs) |
| `.harness/specs/context-pack-boot-scope/measurement.md` | Generated report (write target of Implementation) | Boot-scope result, recorded commit, pinned table, method id, steering rows |

Domain placement (binding `domain-layer.project.md`, domain-model "State ownership" `:282-284`): Tag-scoped steering
set and Out-of-scope steering are guidance state (profile text + requirements Appendix A; no projection); the 0.25
Kit verification threshold is kit-only configuration with no projection (a constant, not a steering slot). No approved
placement exception is needed.

## 3. Service Boundaries

### 3.1 Whole-dir profile steering row (REQ-001, REQ-004)

Each of the 6 non-Knowledge whole-dir profiles replaces exactly its Inputs line `| Steering rules | \`.harness/steering/\` | Mandatory |`
with:

```
| Steering rules (tag-scoped set) | `.harness/steering/` `inclusion: always` files, `inclusion: auto` files tagged `<phase>`, and the steering files named in this profile; not `structure.md`, `product.md` (Boot step) | Mandatory |
```

`<phase>` per profile: `validation`, `domain`, `design`, `task_planning`, `implementation`, `refactor` (Knowledge:
`knowledge`, §3.2). The cell starts with `` `.harness/steering/` `` followed by a space and a backtick, so the REQ-001 AC2
grep (`` `.harness/steering/` *| ``) prints nothing. No other line changes: Boot step text already states boot step,
replaced reads, kept reads, and fallback (asserted by `context-pack-adoption-guidance.test.mjs:105-125`), and the
fallback ("make exactly those reference reads") never reads Out-of-scope steering. `domain-model.md` keeps its Gate
input wording in Spec/Validation/Design and its Write target role in Domain (no edit there). Discovery, Lite, Spec, QA:
untouched. The row has no number, so `checkCutoffs` (`cli/src/kit/guidance.mjs:97`) stays clean. Profiles are not
always-loaded; `AGENTS.md` and `inclusion: always` files are not edited, so the byte cap stays 36,624 / < 36,627.

### 3.2 Knowledge profile (REQ-002, REQ-004)

Boot step paragraph (`:61`) is rewritten to state, in this order:
1. Exempt reads; run `asdd context <slice-id>` then `asdd context "design decision ADR <slice-id>"` (`node <asdd> …`).
2. When both exit 0 with no `degraded:` line: do not read `structure.md`, `product.md`, `domain-model.md` as reference,
   nor `registry.json` or another slice's `design.md`; read the slice's own `design.md` and slice `manifest.json`, the
   slice specs and sessions it curates, learning patterns, failure and dissent logs, and write targets in full.
3. On demand: read `.harness/specs/<other-slice-id>/design.md` in full only when a Pack item's id is
   `spec:<other-slice-id>:design` or `spec:<other-slice-id>:design#…`.
4. Fallback: if either run is missing, exits ≠ 0, or prints a `degraded:` line, make the reference reads, read
   `registry.json` and `.harness/specs/*/design.md` in full, and state "boot fallback: <cause>" in the next session's
   `evidence`.
5. Accepted risk (PO Q3): a cross-slice conflict visible only in a full read of another slice's `design.md` can be
   missed; mitigation is the on-demand read of step 3.

The phrase "still read `registry.json`" disappears. Inputs table: `registry.json` row → `| Global index (boot fallback
only) | ... | Reference |`; `.harness/specs/*/design.md` row is split into `| Slice design | \`.harness/specs/<slice-id>/design.md\` | Mandatory |`
and `| Other slices' designs | \`.harness/specs/<other-slice-id>/design.md\` | On demand (Pack item \`spec:<id>:design\`) or boot fallback |`;
steering row per §3.1 with tag `knowledge`. The query string is named once and carries no number; the budget flag is
not written in the profile (default budget applies, CPB-1).

### 3.3 Measurement method table (REQ-005; ADR-001)

`MEASURE_METHODS` maps a slice id to an entry:

| Field | `context-pack-adoption` (default) | `context-pack-boot-scope` |
|---|---|---|
| `reportPath` | `.harness/specs/context-pack-adoption/measurement.md` (= `DEFAULT_OUT`) | `.harness/specs/context-pack-boot-scope/measurement.md` |
| pairs / before set | `BASELINE_SLICES` × `SLICE_MODE_PROFILES`, `resolveBeforeSetDetailed` at `PINNED_COMMIT` `6783123`, B4 pinning | identical (same functions, same constants) |
| `extraPacks(slice)` | none | `[{ arg: "design decision ADR <slice>", profiles: ['asdd-knowledge-agent'] }]` |
| `failOnDegraded` | `false` (unchanged behavior) | `true`: a slice or query pack stdout matching `/^degraded:/m` → exit 2 |
| `isAfterRead(rel, slice, profile)` | `!isReferenceRead(rel, slice, profile)` (unchanged) | adoption predicate, then: drop `.harness/steering/<f>.md` not in the profile's `BOOT_SCOPE_STEERING` row (whole-dir profiles only); for Knowledge also drop `registry.json` and `.harness/specs/<id>/design.md` with `<id>` ≠ baseline slice |
| `gate(result)` | `after_sum ≤ before_sum` | `before_sum > 0 && (before_sum − after_sum) / before_sum ≥ BOOT_SCOPE_MIN_REDUCTION` (unrounded) |
| `knownIncrease(pair)` | — | `pair.profile === 'asdd-qa-agent'` → label "known increase (PO Q5)" |

Per baseline slice the tool runs `contextRunner(root, slice, 8000)` once (as today) and, for the boot-scope method,
`contextRunner(root, "design decision ADR <slice>", 8000)` once; both stdouts are counted as pack files of the after set
(path label `asdd context "design decision ADR <slice>" --budget 8000 (stdout)`). The existing runner already passes
its second argument positionally, so no new runner is needed. All pack runs happen before any report write; any failure
throws `codeError(..., 2)` and writes nothing (atomic `writeReport` unchanged).

`--slice <id>` with no entry → exit 2 (`measure-boot: no registered method for slice <id>; registered: …`) before any
git or pack run. Without `--slice` the adoption entry is used: same code path, same output bytes, same gate line.

### 3.4 Tag-scoped steering set in the tool (D-1, D-4 corrected; ADR-004)

`tagScopedSet(root, profile, phase, named)` = `.harness/steering/*.md` (direct, working tree, reading A4) whose
`steeringFrontMatter().inclusion === 'always'`, ∪ those with `inclusion === 'auto'` and `tags` ∋ `phase`, ∪ `named`
(column (c)), minus `structure.md`, `product.md`. **D-4 correction (VAL2-001):** `_steering-profile.md` and
`_template-profile.md` have no front matter, so `steeringFrontMatter` returns `inclusion: null` and they fall in no row;
no special case is coded. `BOOT_SCOPE_STEERING` transcribes Appendix A (7 rows: phase, (b) files, (c) files with their
profile anchor). At run start the tool compares the derived set with the transcribed row for each of the 7 profiles and
checks each (c) file name occurs in the working-tree profile text; any difference → exit 2 naming the profile and the
extra/missing files ("Appendix A drift: amend the spec", REQ-003 style). The report lists the 7 rows it used.

### 3.5 Failure behaviors

| Condition | Mode | Result |
|---|---|---|
| `--slice` names no registered method | both | exit 2, no report, no measurement |
| baseline slice spec dir missing, git failure, `asdd context` exit ≠ 0 | both | exit 2, no report (unchanged) |
| pack stdout has a line starting `degraded:` (slice or query pack) | boot-scope | exit 2, no report |
| Appendix A drift (§3.4) | boot-scope | exit 2, no report |
| report's `Method:` differs from the method run | `--check` | `match: no`, exit 1 |
| gate FAIL or `match: no` | `--check` | exit 1 |
| per-pair increase (incl. QA known increase) | both | listed; exit code unchanged (CPA-5) |
| `asdd status --metrics` fails | write | reported as unavailable (B3, unchanged) |

## 4. Data Model

### 4.1 Entities and Persistence Models

| Domain Entity | Persistence Model | Table / Collection | Notes |
|---|---|---|---|
| Tag-scoped steering set | Profile Inputs row (text) + `BOOT_SCOPE_STEERING` constant | `cli/agents/*.md`, `.agents/agents/*.md`, `measure-boot-context.mjs` | Row in the profile states the rule; the constant transcribes Appendix A and is drift-checked against front matter (§3.4) |
| Out-of-scope steering | none (complement, computed) | — | Never persisted; the report's steering-row table shows each kept set |
| Kit verification threshold (0.25) | `BOOT_SCOPE_MIN_REDUCTION` constant | `measure-boot-context.mjs` | Kit-only; cites PO Q-V3, CPA-5; no projection (domain-model `:284`) |
| Boot-scope measurement (report) | Markdown report | `.harness/specs/context-pack-boot-scope/measurement.md` | Same sections as the adoption report plus `- Method: \`context-pack-boot-scope\``, gate line with the unrounded ratio, `## Tag-scoped steering sets` (7 rows), regressions table with a Label column |
| Adoption measurement (report) | Markdown report | `.harness/specs/context-pack-adoption/measurement.md` | Unchanged; no `Method:` line is read as the adoption method (back-compatible) |
| Session | JSON | `.harness/state/slices/<id>/sessions/*.json` | Unchanged; Knowledge `evidence` carries "boot fallback: <cause>" when it falls back |

Report additions parsed by `parseReport`: `^- Method: \`([^\`]+)\`` (absent → `context-pack-adoption`). Gated values
stay `Before sum`, `After sum`, and `## Per-pair tokens` (reading C1); the ratio line is informative and recomputed on
`--check`, never parsed.

### 4.2 Database Migrations Required

| Migration | Type | Description |
|---|---|---|
| None | — | No database. The adoption report needs no rewrite (absent `Method:` = adoption). |

## 5. Sequence Diagrams

### 5.1 Knowledge agent boot (happy path and fallback)

```mermaid
sequenceDiagram
    participant K as Knowledge agent
    participant C as asdd context
    participant FS as Repository files
    K->>FS: exempt reads (profile, runtime files, QG-DEC-09 manifest check)
    K->>C: asdd context {slice-id}
    C-->>K: slice pack (exit 0, no degraded line)
    K->>C: asdd context "design decision ADR {slice-id}"
    C-->>K: query pack (exit 0, no degraded line)
    K->>FS: read own design.md, slice manifest.json, curated specs and sessions, logs, write targets in full
    opt Pack item id is spec:{other-id}:design or a section of it
        K->>FS: read .harness/specs/{other-id}/design.md in full (on demand, not measured)
    end
    alt either run missing, exit not 0, or degraded line
        K->>FS: reference reads + registry.json + .harness/specs/*/design.md in full
        K->>FS: next session evidence states boot fallback and cause
    end
```

### 5.2 `asdd kit measure-boot --slice context-pack-boot-scope [--check]`

```mermaid
sequenceDiagram
    participant U as Implementation or QA agent
    participant R as run()
    participant T as MEASURE_METHODS
    participant M as measure()
    participant C as asdd context
    participant G as git at measured commit
    U->>R: kit measure-boot --slice context-pack-boot-scope [--check]
    R->>T: lookup slice id
    alt no registered method
        T-->>R: undefined
        R-->>U: exit 2, no report
    else method found
        T-->>R: boot-scope entry
        R->>M: measure(method)
        M->>M: derive tag-scoped sets, compare with Appendix A transcription
        alt drift
            M-->>R: codeError exit 2
            R-->>U: exit 2, no report
        else rows match
            loop each of 8 baseline slices
                M->>C: context {slice} --budget 8000
                M->>C: context "design decision ADR {slice}" --budget 8000
                alt exit not 0 or a line starts with degraded:
                    M-->>R: codeError exit 2
                end
            end
            M->>G: ls-tree and cat-file of before and after files
            M-->>R: pairs, sums, ratio
            alt write mode
                R->>U: write measurement.md atomically, exit 0
            else check mode
                R->>R: gate ratio at least 0.25 unrounded and match report incl. Method
                R-->>U: exit 0 on PASS and match, else exit 1
            end
        end
    end
```

## 6. API Interfaces

CLI only (no HTTP). Registry entry `kit.measure-boot` (`cli/registry/contribution-points.json:1791`):

`asdd kit measure-boot [out] [--slice <id>] [--check] [--json]`

| Input | Type | Meaning |
|---|---|---|
| `[out]` | positional, optional | Report path; overrides the selected method's `reportPath` in both modes (ADR-003). Help text: "report path (default: the method's report; without --slice .harness/specs/context-pack-adoption/measurement.md)" |
| `--slice <id>` | string flag, new | Selects `MEASURE_METHODS[id]`; absent → `context-pack-adoption` |
| `--check` | boolean | Write nothing; print totals, `gate:` and `match:` lines |
| `--json` | boolean | JSON result (adds `method`, `ratio`) |

| Exit | Meaning |
|---|---|
| 0 | write mode done; or `--check` gate PASS and match `yes`/`n/a` |
| 1 | `--check` gate FAIL, or match `no` (totals, per-pair tokens, or `Method:` differ) |
| 2 | usage/environment: unknown `--slice`, missing baseline slice, git, pack exit ≠ 0, `degraded:` (boot-scope), Appendix A drift |

`--check` gate line: adoption `gate: PASS|FAIL (after <= before)` (unchanged bytes); boot-scope
`gate: PASS|FAIL (reduction >= 25%, ratio 0.xxxxxx unrounded)`. `asdd context` is consumed, not changed (REQ-003).

## 7. Security Design

- No new data class, secret, network call, or permission (capability NFR Security). The tool reads git objects and
  working-tree files under the kit root and spawns the local CLI with `spawnSync` argument arrays (no shell), so the
  query string is not shell-interpolated.
- `--slice` is matched against the fixed `MEASURE_METHODS` keys before use; it never becomes a path component.
- Report writes stay atomic (temp + rename) and inside the selected path; `security-rules.md` unaffected.
- Profile edits add no instruction to read outside the repository; on-demand reads are bounded to
  `.harness/specs/<id>/design.md` named by a Pack item id.

## 8. Observability Design

| Signal | Name | Emitted by | When | Payload |
|---|---|---|---|---|
| Report | `context-pack-boot-scope/measurement.md` | `writeMeasurement` | write mode | method, commit, sums, ratio, per-pair files and tokens, steering rows, pinned table, regressions with labels |
| Stdout | totals + `gate:` + `match:` lines | `run()` | `--check` | before, after, rounded %, unrounded ratio |
| Stderr | `note: … read live` / error cause | `run()` | unpinned file / exit 2 | path or cause |
| Session evidence | "boot fallback: <cause>" | Knowledge agent | fallback | cause (missing command, exit code, degraded) |
| Session `context_refs` | pack ids used | Knowledge agent | `phase_completed` | unchanged rule (`CTX-REFS`) |
| Post-ship metric | Knowledge `cache_read_tokens` | `asdd status --metrics` | Knowledge agent reports | not gated (requirements post-ship metric) |

## 9. Non-Functional Design

- **Performance (boot):** target total actual reduction ≥ 25% over 88 pairs, gated by the tool. Per-pack budget 8,000
  estimated tokens (CPB-1); the Knowledge phase runs two packs (query probe ≈ 4,368 tokens).
- **NFR-001 (two-pack time, deferred to QA; decision 4):** QA runs a probe on a fresh index (`asdd knowledge sync
  --check` exit 0, else re-sync first): 1 warm-up + 10 samples; each sample = wall time of `asdd context
  context-pack-boot-scope` followed by `asdd context "design decision ADR context-pack-boot-scope"` (sequential, as the
  agent runs them); p95 = sorted[ceil(0.95·n) − 1], the AC8 method of
  `context-pack-adoption-guidance.test.mjs:136-163`. QA records series and p95 in its session `evidence`; p95 > 3,000 ms
  is a QA finding routed to the TL (Domain limit "≤ 3 s p95 over all pack runs of a phase"), not a gate FAIL, because the
  TL has not made it a criterion. No kit test is added for it unless the TL promotes it (OQ-1).
- **Tool cost:** boot-scope adds 8 query-pack runs to today's 8 (adoption `--check` 8.1 s measured) — about 2× wall time.
- **Reliability/reproducibility:** before set pinned at `6783123`; tracked after files read at the recorded commit;
  untracked files pinned by byte count (B4); pack stdout is live (inherited; Uncertainty factor 2).
- **Maintainability:** one module, one table; adoption path is the default entry so existing tests stay green; all
  changed profiles copied byte-for-byte; A-019 cap 20,000 bytes per profile respected (largest touched 17,325).
- **Always-loaded budget:** no edit to `AGENTS.md` or `inclusion: always` files (REQ-004 AC3, AC4).

## 10. Requirements Traceability

| Requirement | Component(s) | Notes |
|---|---|---|
| REQ-001 | Whole-dir profiles ×6 + Knowledge steering row, `.agents/agents` copies | §3.1; AC2 grep empty; domain-model rows untouched; Discovery/Lite/Spec/QA untouched |
| REQ-002 | Knowledge profile, `.agents/agents/asdd-knowledge-agent.md` | §3.2, §5.1; query literal; on-demand `spec:<id>:design` reads; fallback; accepted risk |
| REQ-003 | No change to `cli/src/harness/context-pack.mjs`; escalation rule | Tool consumes `asdd context` only; a needed pack addition → `phase_blocked` naming read, addition, Spec agent |
| REQ-004 | All 7 changed profiles + copies; `AGENTS.md`/always files untouched | §3.1–3.2; agents-lint, guidance tests, `cmp`, byte sizes ≤ `63f08c8` |
| REQ-005 | `MEASURE_METHODS`, `BOOT_SCOPE_STEERING`, `tagScopedSet`, `BOOT_SCOPE_MIN_REDUCTION`, `measure`/`check`/`render`/`parseReport`, `run()`, registry entry | §3.3–3.5, §6; AC1–AC4 boot-scope entry; AC5 gate; AC6 default entry unchanged (baseline `match: yes`); AC7 exit 2 |

## 11. Architecture Decision Records (ADRs)

Inline per `structure.md:56` and the `context-pack-adoption` design precedent, in the `documentation-and-adrs` format.

### ADR-001: One measurement module with a method table keyed by slice id

**Status:** Accepted · **Date:** 2026-12-04

**Context:** REQ-005 needs a second method that shares pairing, pinning, and the before set with the adoption method,
while the default command keeps the adoption numbers, path, and gate (AC6). Drivers: D1 adoption `--check` stays
`match: yes` on its report; D2 no duplication of the pinned before-set rules (A1–A8, B1–B4); D3 AC7 "no registered
method" must be a closed, testable set; D4 small blast radius (`codegraph`: callers local to the module).

**Options:** (a) method table in `measure-boot-context.mjs`, adoption as default entry — meets D1–D4. (b) a new module
`measure-boot-scope.mjs` importing the old one — D2 met, but a second CLI entry or a dispatcher is needed and the
"registered method" set is implicit (D3 weak). (c) boolean flags/second hard-coded class table inside `measure()` —
D1 met, D3 weak, the next method adds more branches. (d) JSON config file — adds a file format and a loader for two
entries.

**Decision:** (a). `measure()`, `writeMeasurement()`, `checkMeasurement()`, `renderReport()` take `method` (default
the adoption entry); the boot-scope entry adds `extraPacks`, `failOnDegraded`, an after-read predicate composed over
`isReferenceRead`, its gate, and its known-increase label.

**Strongest argument against:** the module (792 lines) grows and mixes two slices' rules; a reader must know which
entry a reading (A8/rule 10) belongs to. Mitigation: the reversal of rule 10 lives only in the boot-scope predicate, and
the header comment lists the boot-scope readings under their own heading.

**Consequences:** adoption output bytes unchanged; new methods are one entry; tests cover both entries.
**Steering consulted:** `tech.md`, `domain-layer.md` + `domain-layer.project.md` (adapters only touch git/CLI),
`quality-gates.md` (no Gate rule touched).

### ADR-002: The 0.25 boot-scope gate is a method constant, compared unrounded

**Status:** Accepted · **Date:** 2026-12-04

**Context:** DOM-002 defines the 0.25 cutoff as a Kit verification threshold whose location Design chooses (method
constant, kit test, or a kit Binding slot such as `quality-gates.project.md`). Drivers: D1 never in shipped Guidance
documents (Gate rule term, `checkCutoffs`); D2 cites PO Q-V3; D3 no always-loaded or tagged-steering bytes; D4 gate
reproducible from code at the recorded commit.

**Options:** (a) `export const BOOT_SCOPE_MIN_REDUCTION = 0.25` in the boot-scope entry with a comment citing PO Q-V3 and
CPA-5 — D1–D4 met. (b) `quality-gates.project.md` slot — it is a steering Guidance document tagged for 5 phases, so it
adds bytes to their tag-scoped sets and turns a kit-only cutoff into project guidance (fails D1, D3; domain-model
projection "no" for 0.25). (c) the constant in the test file only — the CLI `--check` could not gate (fails D4).

**Decision:** (a). Gate: `before_sum > 0 && (before_sum − after_sum) / before_sum >= 0.25` on integers, no rounding;
the printed percentage stays rounded to 2 decimals for reading only.

**Strongest argument against:** a TL changing the target must edit code, not a config slot. Accepted: the value is a
PO decision recorded in a spec, and code review is the right gate for it.

**Consequences:** boundary tests: ratio exactly 0.25 → PASS; a ratio that prints 25.00% but is below 0.25 → FAIL.
**Steering consulted:** `quality-gates.md`, `quality-gates.project.md`, `domain-layer.project.md`.

### ADR-003: `[out]` overrides the method's report path; reports carry their method (AMB-006c)

**Status:** Accepted · **Date:** 2026-12-04

**Context:** `[out]` is today the report path (default the adoption report). With `--slice`, AC1 names a default
report path. Drivers: D1 one meaning for `[out]` across modes (generated help, completion); D2 a boot-scope run must not
silently overwrite or validate against the adoption report; D3 adoption report and `--check` stay valid as written.

**Options:** (a) `[out]` overrides in both modes; add `- Method: \`<id>\`` to new reports; `--check` reports `match: no`
when the report's method differs (absent = adoption) — D1–D3 met. (b) reject `[out]` with `--slice` (exit 2) — D2 met,
D1 broken (meaning depends on another flag), tests that write to temp paths lose the override. (c) `[out]` ignored with
`--slice` — silent, fails D1 and D2.

**Decision:** (a).

**Strongest argument against:** write mode with `[out]` pointed at the adoption report still overwrites it. Accepted:
the overwrite is explicit, atomic, and the next adoption `--check` reports `match: no` (method differs), so it cannot pass
silently; the file is under git.

**Consequences:** `parseReport` reads `Method:`; `reportMatches` compares it; registry gains `slice` (string) and new
`out` help text; `cli/README.md` measure-boot line updated.
**Steering consulted:** `tech.md`, `skills.md` (`api-and-interface-design` not applicable: CLI, not HTTP).

### ADR-004: Derive tag-scoped sets from front matter and fail on drift from the Appendix A transcription (D-1, D-4)

**Status:** Accepted · **Date:** 2026-12-04

**Context:** AC2 makes Appendix A the after set; D-1 asks derive-and-check vs transcribe; D-4 claimed a special case for
`_steering-profile.md` (VAL2-001: wrong). Drivers: D1 the after set equals Appendix A exactly; D2 a later `tags` edit is
an amendment, not a silent change (Appendix A closing rule); D3 no special cases that hide behavior.

**Options:** (a) transcribe only — D1 met, D2 fails silently on tag drift. (b) derive only — D2 fails (a tag edit moves
the after set without an amendment). (c) transcribe and derive; mismatch → exit 2 naming profile and files — D1–D3 met.

**Decision:** (c). Derivation uses `steeringFrontMatter` unchanged; files without front matter (`_steering-profile.md`,
`_template-profile.md`) return `inclusion: null` and fall in no row, matching Appendix A; no special case (VAL2-001).
Column (c) files carry an anchor that must occur in the working-tree profile text.

**Strongest argument against:** a harmless tag edit in an unrelated steering file can block the measurement until the
spec is amended. Accepted: that is the Appendix A rule, and the error names the fix.

**Consequences:** report lists the 7 rows used; drift test with a fixture steering dir.
**Steering consulted:** `_steering-profile.md` (grammar), `AGENTS.md` INIT steps 1 and 4, `structure.md`.

### ADR-005: Knowledge boot = slice pack + one fixed query pack; other designs read only by Pack item id

**Status:** Accepted · **Date:** 2026-12-04

**Context:** REQ-002 (PO Q3, Q-V1) reverses `context-pack-adoption` Appendix A rule 10 for the Knowledge agent.
Drivers: D1 no `asdd context` change (REQ-003); D2 reproducible from the slice id; D3 bounded per pack (CPB-1); D4 a
documented escape hatch for cross-slice conflicts.

**Options:** (a) fixed literal `design decision ADR <slice-id>` + on-demand reads by `spec:<id>:design[#…]` ids — D1–D4.
(b) agent-chosen queries — fails D2 and cannot be measured. (c) keep reading all designs — no reduction (fails the
capability goal). (d) add a "designs" section to `asdd context` — fails D1 (would be a REQ-003 amendment).

**Decision:** (a), with the fallback reading `registry.json` and all `design.md` and the accepted-risk sentence.

**Strongest argument against:** a conflict that the query ranking does not surface is missed (PO-accepted risk).

**Consequences:** two pack runs per Knowledge boot (NFR-001, ADR-006); measured after set adds the query stdout and drops
`registry.json` and other designs; on-demand reads are outside the measured set.
**Steering consulted:** `knowledge.md`, `quality-gates.learn.md`, `quality-gates.md`.

### ADR-006: NFR-001 two-pack p95 is verified by a QA probe, not a new test or gate

**Status:** Accepted (until TL decides OQ-1) · **Date:** 2026-12-04

**Context:** Domain limit "≤ 3 s p95 over all pack runs of a phase"; requirements defer NFR-001 to QA (D-3); the TL has
not made it a criterion. Drivers: D1 do not create an acceptance criterion Design does not own; D2 a repeatable,
documented method; D3 comparable with the adoption AC8 measurement.

**Options:** (a) QA probe per §9, result in QA evidence, > 3,000 ms → finding to TL — D1–D3. (b) extend the AC8 kit test
to two runs per sample — D2, D3 met, but makes it a gate in `npm test` without TL approval (fails D1). (c) no check.

**Decision:** (a); (b) is the ready upgrade if the TL promotes it.

**Strongest argument against:** a probe is not rerun in CI, so a later regression is unseen until the next QA run.

**Consequences:** QA evidence carries series and p95; Task Planning adds a QA verification task, no code task.
**Steering consulted:** `quality-gates.md` (QA gate), `quality-gates.phases.md`.

## Handoffs to Task Planning (not concerns)

1. Profiles: edit 6 steering rows (§3.1) and the Knowledge profile (§3.2); `cp` each to `.agents/agents/`; verify
   `cmp` 15/15, REQ-001 AC2 grep empty, `asdd kit agents-lint`, `node --test cli/test/guidance.test.mjs
   cli/test/context-pack-adoption-guidance.test.mjs`, `wc -c AGENTS.md` and `inclusion: always` files ≤ `63f08c8`.
2. Tool: `MEASURE_METHODS`, `BOOT_SCOPE_STEERING` + `tagScopedSet` + drift check, `BOOT_SCOPE_MIN_REDUCTION`, query-pack
   runs, degraded check (boot-scope only), `Method:` line, steering-row and labelled regressions sections, `--slice` in
   `run()` and `cli/registry/contribution-points.json`, `cli/README.md` line; regenerate whatever help/completion the
   registry feeds (kit self/regen check).
3. Tests (`measure-boot-context.test.mjs`): unknown slice → 2, no write; degraded slice or query pack → 2, no write;
   Appendix A drift → 2; gate boundary 0.25 exact PASS and rounded-25.00%-but-below FAIL; per-pair increase leaves exit
   code; QA label; Knowledge after set drops registry and other designs and adds query stdout; default (no `--slice`)
   output identical to today; `Method:` mismatch → match no; `[out]` override in both modes.
4. Run: `asdd kit measure-boot --slice context-pack-boot-scope` (writes the report), then `--check` (exit 0 needed);
   `asdd kit measure-boot --check` still exit 0 on the adoption report.
5. REQ-003: `git diff 63f08c8..HEAD -- cli/src/harness/context-pack.mjs` empty at QA.
6. QA: NFR-001 probe per §9 / ADR-006.

## Open questions for PO / TL (non-blocking; Design defaults applied)

- **OQ-1 (TL):** promote NFR-001 to a criterion? If yes, extend the AC8 test to time slice + query pack per sample
  (ADR-006 option b). Default: QA probe only.
- **OQ-2 (TL):** the Design profile's Execution Flow still says "Analyze `steering/` for non-negotiable patterns"
  (and similar prose in other whole-dir profiles). REQ-001 scopes only the Inputs row; Design leaves the prose as is.
  Default: unchanged (a wording follow-up if the TL wants it).
- **OQ-3 (TL, from TRC-001):** back pointer from `context-pack-adoption` Appendix A rule 10 to this slice — Knowledge
  agent entry in `docs/knowledge-base/slices/context-pack-adoption.md` (default) unless the TL allows touching the closed
  spec.
