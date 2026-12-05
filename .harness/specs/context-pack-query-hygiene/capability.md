# Capability: context-pack-query-hygiene — boot query packs keep their budget for decisions, and `kit measure-boot --check` reproduces its reports

**Author:** asdd-discovery-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent; `node cli/bin/asdd.mjs context` (slice mode, query mode with
`--budget 100000000 --json`), `node cli/bin/asdd.mjs kit measure-boot --check` (both methods), scratch simulations over
the query-pack output and `.harness/knowledge/chunks.jsonl` with `lexicalScore`/`tokenize` of
`cli/src/harness/knowledge-query.mjs`, grep/sed reads; the codegraph MCP server failed to connect and the slice pack
covered the code side)
**Date:** 2026-12-05
**Status:** CONVERGED — PO accepted the recommendations Q1–Q5 and assumptions A-1…A-4 ("si", eencinas,
2026-12-04, relayed by the coordinator session); A-3 is to be proved in Design/Implementation
**Capability ID:** CAP-004 (behaviors BEH-01…BEH-05)

## Category
IMPROVEMENT

## Scope
- Pitch ID: ad-hoc (follow-up of `context-pack-boot-scope` TASK-015, TL decision 2026-12-04 option c, and the Design
  follow-up "option (b)" in `context-pack-boot-scope` tasks.md 1.1.0; intent.md)
- Scope ID: none — single-scope intent `context-pack-query-hygiene` (Problem 1 + Problem 2 bundled by the TL;
  A-1, PO-confirmed)
- Scope class: must_have

## Problem Statement
The Knowledge agent boots from a slice pack plus the query pack `asdd context "design decision ADR <slice-id>"`
(`context-pack-boot-scope` REQ-002). Today that query pack holds 734–1,659 estimated tokens of an 8,000 budget for 7 of
the 8 baseline slices, because the budget cut keeps the longest prefix of the cut order (`context-pack` REQ-008 AC1;
`fitBudget`, `cli/src/harness/context-pack.mjs:962-994`) and one Pack item larger than the remaining budget ends the
pack. The blocking items are indexed generated reports: `measurement.md` "Per-pair file lists" sections of 49,601 and
58,950 estimated tokens, `spec-validation-report.md` sections up to 5,531. Each `.md` file under
`.harness/specs/<slice>/` is indexed per `## ` section with no size cap (`scanKnowledge`,
`cli/src/harness/knowledge-lib.mjs:158-190`). Separately, the Kit maintainer cannot reproduce a written boot measurement:
`asdd kit measure-boot --check` resolves set globs against the working tree and runs `asdd context` live, so both
reports print `match: no`.

## Business Context
The query pack exists to give the Knowledge agent the design decisions of the slice and of the slices it touches
(`context-pack-boot-scope` REQ-002). With 1–2 items it returns almost none, and the agent boots blind to cross-slice
conflicts while the measured boot figure (31.23%) still counts the pack as a replacement for full reads
(`docs/knowledge-base/slices/context-pack-boot-scope.md` KL-001, L-3). The two official figures (6.28%, 31.23%) are the
evidence of two shipped slices; a `--check` that can never print `match: yes` makes them unverifiable (KL-002, failure
log signature `design:adoption-check-live-inputs-not-reproducible`, lesson L-1, SP-018/SP-019 proposed).

## Current implementation audit

| Area | Status | Evidence (this run, HEAD 4bced8e) |
|---|---|---|
| Query-pack crowding (Problem 1) | **conflicting** — reproduced | `asdd context "design decision ADR context-pack"`: 1,233 est. tokens, "4 kept, 72 dropped", first dropped `spec:context-pack-boot-scope:measurement#e785d980` (49,601 tokens, score 0.860, verdict `stale`, 5th in cut order). Same query for `context-pack-adoption`: 5,531 tokens, 6 kept (measurement 7th). For `context-pack-boot-scope`: 7,947 tokens, 12 kept (measurement 15th, after the budget was nearly used) — this is why KL-001 looked latent at the last Knowledge boot. |
| Spread over the baseline | **conflicting** | Simulated query packs (header ≈ 120 tokens): context-pack 1,055; mutation-testing 904; telemetry-emitters 1,659; cli-args 1,287; kit-hygiene 734; cost-metrics 1,049; platform-contract 1,287; tracker-binding 1,049; context-pack-boot-scope 7,775. |
| Indexed oversized chunks | **implemented** (no cap) | 1,173 spec-side chunks. Chunks > 8,000 tokens: `measurement` 2 (58,950; 49,601), `tasks` 3 (`## Tasks` sections: 13,653 adoption; 9,487 telemetry-emitters; 8,850 boot-scope). Largest per report type: `spec-validation-report` 5,531 (6 chunks > 2k), `spec-coverage-report` 4,054 (2 > 2k), `code-review-report` 487, `anti-patterns` 1,303, `glossary` 517, `lessons` 1,053. |
| Cut order and fit | **implemented** as specified | `compareItems` (`context-pack.mjs:758-760`: verdict rank, score desc, id asc); `fitBudget` keeps `best` = largest k whose prefix fits (`:984-987`). `SPEC_HITS = 25` (`:63`); `lexicalScore` = 0.7 coverage + 0.3 capped tf, no length or doc-type weight (`knowledge-query.mjs:46-56`). Contract: `context-pack` requirements 1.4.0 REQ-008 AC1 ("longest prefix"). |
| Query relevance | **partial** | Of the 25 spec hits, own-slice chunks: boot-scope 20, adoption 8, telemetry 7, mutation 4, context-pack 3, kit-hygiene 2, cost-metrics 2, cli-args/platform-contract/tracker-binding 0. The query is cross-slice by design (boot-scope REQ-002 on-demand read); see Q3. |
| `--check`, adoption (Problem 2) | **conflicting** — reproduced | `kit measure-boot --check`: before 4,725,948 / after 4,434,218 (6.17%) vs recorded 4,648,148 / 4,356,055 (6.28%), `match: no`, exit 1, 5.4 s. Notes: `.harness/specs/context-pack-boot-scope/design.md` and `docs/knowledge-base/steering-proposals/SP-019.md` untracked at 2d7484b and read live. Cause: `expandGlob`/`directMarkdown` list the working tree (`measure-boot-context.mjs:310-336`); tokens of tracked files already come from the commit (`:636-660`). |
| `--check`, boot-scope (Problem 2) | **conflicting** — reproduced | `kit measure-boot --slice context-pack-boot-scope --check`: before 4,821,412 (= recorded), after 3,262,984 vs recorded 3,315,790 (32.32% vs 31.23%), `match: no`, exit 1, 9.9 s. Only the live packs drift (`defaultContextRunner`, `:614-620`, called per slice and per extra pack, `:707-723`). |
| Pack outputs already recorded | **implemented** (unused by `--check`) | Both reports list each pack in "Per-pair file lists" as `` `asdd context <arg> --budget 8000 (stdout)` <tokens> ``: adoption 8 distinct packs (88 lines), boot-scope 16 distinct packs (8 slice + 8 query, 96 lines). `parseReport` (`:881-909`) reads only commit, totals, per-pair tokens, and the Pinned table. |
| Copies | **implemented** | `context-pack.mjs` has no vendored copy; `knowledge-lib.mjs` has 3 (`tools/jev-gate`, `tools/knowledge`, `tools/spec-drift`). |
| Verification | **unknown** for the fix; tests exist | `cli/src/harness/context-pack.test.mjs`, `cli/src/harness/measure-boot-context.test.mjs` (not run in Discovery; run serially with `--test-timeout`, lesson L-2). |
| Harness state | phase `discovery`, `in_progress`, mode full | `.harness/state/slices/context-pack-query-hygiene/manifest.json`; tasks.md is the empty placeholder. |

## Actors
- **Knowledge agent** (Pipeline agent of the knowledge phase): runs the query pack at boot and reads another slice's
  `design.md` only when a Pack item id names it (`context-pack-boot-scope` REQ-002).
- **Pipeline agent** (any agent that runs `asdd context`, `context-pack` requirements Actors): receives slice and
  query packs under the budget.
- **Kit maintainer** (runs `asdd kit measure-boot`, `context-pack-boot-scope` REQ-005): writes and checks boot
  measurement reports.
- **QA agent**: runs the `--check` commands and the re-measurement as verification evidence.

## Domain Entities Involved
- **Context pack / Pack item / Contrast verdict / Budget / Estimated tokens / cut order / dropped summary**: defined in
  `context-pack` requirements 1.4.0 Definitions; BEH-01 and BEH-02 change which items a query pack keeps.
- **Knowledge index chunk (spec-side, `spec:<slice>:<doc-type>#<hash>`)**: the unit ranked and cut; BEH-02 classifies
  some by doc type.
- **Generated report** (new term, glossary.md): a file under `.harness/specs/<slice>/` written by an agent or tool as
  evidence of a phase, not as specification: `measurement.md`, `spec-coverage-report.md`, `spec-validation-report.md`,
  `code-review-report.md` (PO Q2). `anti-patterns.md`, `glossary.md`, `lessons.md`, `intent.md`, `capability.md`, and
  `tasks.md` stay specification.
- **Boot measurement report (`measurement.md`)** with its recorded commit, Per-pair tokens, Pinned table, and Per-pair
  file lists (`context-pack-adoption` REQ-006; `context-pack-boot-scope` REQ-005): BEH-03 reads more of it.
- **Measurement method** (`MEASURE_METHODS` entry: adoption, boot-scope): unchanged.

## Functional Scope (Behaviors)
- **BEH-01 — A query pack is not cut short by one oversized item.** When a Pipeline agent runs `asdd context` in query
  mode and a Pack item does not fit the remaining budget, the pack still keeps later items in cut order that fit,
  so a query pack whose matching items exceed the budget holds at least 7,000 estimated tokens of an 8,000 budget
  (simulated today: 7,984–7,997 for all 10 sampled slices). PO Q1 option (d3); amendment of `context-pack` REQ-008 AC1
  (1.4.0 → 1.5.0) through the Spec agent, plus Design.
- **BEH-02 — Generated reports do not displace specification in query packs.** When a query pack ranks spec-side
  items, chunks of generated reports (`measurement.md`, `spec-coverage-report.md`,
  `spec-validation-report.md`, `code-review-report.md`; PO Q2) come after every other spec-side item of the same verdict, so the
  Knowledge agent's query pack keeps design, requirements, and tasks sections before any report section. PO Q1
  option (b), in the same `context-pack` 1.5.0 amendment; reports stay in the Knowledge index.
- **BEH-03 — `kit measure-boot --check` reproduces a written report.** When the Kit maintainer runs `--check` (either
  method), set globs and directory listings resolve against the files tracked at the report's recorded commit plus the
  report's Pinned table, and each pack's estimated tokens come from the report's Per-pair file lists; the check prints
  `match: yes` and exits 0 for the unchanged `context-pack-adoption` (6.28%) and `context-pack-boot-scope` (31.23%)
  reports, and their recorded figures are not rewritten.
- **BEH-04 — Re-measurement after the fix.** When the slice ships, the QA agent re-measures the boot-scope method at
  HEAD into a scratch path; the live reduction is ≥ 25% (PO Q-V3, `BOOT_SCOPE_MIN_REDUCTION`), and the official
  figures stay 6.28% and 31.23% as restated in the slice's QA evidence; no new official report (PO Q5).
- **BEH-05 — Live pack drift is visible (PO Q4: included).** `--check` prints, without affecting the exit code, the live pack drift (sum of
  live minus recorded pack tokens) so a crowding regression stays visible.

## Out of Scope
- Changing which reads profiles replace or which steering a profile loads (`context-pack-boot-scope`; intent).
- New reduction targets; the gates stay `after ≤ before` (adoption) and ≥ 25% (boot-scope) (intent).
- Changing the query text of the Knowledge boot or making it own-slice only (PO Q3). Known limitation KL-Q3: a query
  pack may hold none of the slice's own chunks (0 of 25 spec hits for cli-args, platform-contract, tracker-binding at
  4bced8e); the Knowledge agent reads its own `design.md` in full.
- Embedding/semantic ranking, `SPEC_HITS`, and the slice-mode item set.
- Rewriting the two existing `measurement.md` reports or their official figures (BEH-03).
- `knowledge search` ranking and the MCP knowledge tools.

## Non-Functional Requirements
### Performance
- `asdd context` p95 wall time ≤ 3,000 ms over 10 samples after 1 warm-up (`context-pack` REQ-011; last two-pack boot
  p95 1,696 ms, `context-pack-boot-scope` QA-001).
- `kit measure-boot --check` ≤ 60 s per method on this repository (today 5.4 s adoption, 9.9 s boot-scope); with
  recorded packs it runs no `asdd context` for the match.
### Security
- No new inputs, no shell, no network: `asdd context` stays read-only and repo-relative (`context-pack` REQ-012);
  `measure-boot` keeps reading git objects with `execFileSync('git', …)` argument arrays (no shell interpolation).
  Data classification: repository-internal.
### Determinism
- Same index and arguments give byte-identical `asdd context` output (`context-pack` REQ-010); two `--check` runs on
  any later commit give identical totals for the same report.

## Success Metrics
- Knowledge query packs of the 8 baseline slices: each ≥ 7,000 estimated tokens at budget 8,000, measured by running
  the query 8 times at the shipping commit (baseline today: 734–1,659 for 7 of 8).
- No generated-report chunk is kept in a query pack before a design, requirements, or tasks chunk of equal verdict
  (count over the same 8 runs = 0).
- `kit measure-boot --check` and `kit measure-boot --slice context-pack-boot-scope --check`: `match: yes`, exit 0, at
  the shipping commit and again after one extra `asdd knowledge sync` (today: `match: no` for both).
- Live boot-scope re-measurement ≥ 25% (estimate ≈ 30.7–31.3%, see Estimates).

## Estimates (this run)

| Option (Problem 1) | Knowledge query pack, 8 baseline slices (est. tokens) | Contract touched | Files | Effort |
|---|---|---|---|---|
| Today (longest prefix) | 734–1,659 (7 slices), 7,775 (boot-scope) | — | — | — |
| (a) Exclude generated reports from the index | 4,088–7,948; adoption stays 5,888 (tasks chunk 13,653 still blocks) | Knowledge index (no spec slice found that owns `scanKnowledge`); `asdd knowledge search` loses reports | `knowledge-lib.mjs` + 3 vendored copies + test | S (≈ 0.5 d) |
| (b) Rank generated reports below other spec-side items | same as (a) (4,088–7,948) | `context-pack` REQ-008 AC1 amendment | `context-pack.mjs` + test | S (≈ 0.5 d + Spec amendment) |
| (c) Scope the query (own slice or doc type) | own slice: 2,081–7,985, 0 spec items for 3 slices with no matching own chunk | new flag or query rule → REQ-001/REQ-007 amendment; conflicts with boot-scope REQ-002 cross-slice read | `context-pack.mjs`, Knowledge profile | M (≈ 1–1.5 d) |
| (d1) Cap/split chunks at index (≤ 1,500 tokens) | with (a): 7,193–7,953 | chunk ids of split sections change | `knowledge-lib.mjs` + 3 copies | M (≈ 1 d) |
| (d2) Cap excerpt per Pack item (1,500) | 6,964–7,965 | REQ-001 excerpt amendment | `context-pack.mjs` | S–M |
| (d3) Keep later items that fit (skip, not stop) | 7,984–7,997 (all 10 sampled) | REQ-008 AC1 amendment; slice packs also change | `context-pack.mjs` (`fitBudget`) + test | S (≈ 0.5 d) |
| **Chosen (b)+(d3)** (PO Q1), one `context-pack` amendment 1.5.0 | ≈ 7,980–8,000, reports last | REQ-008 AC1 | `context-pack.mjs` + test | M (≈ 1 d incl. Spec/Design) |

Problem 2 (BEH-03): parse the Per-pair file lists' pack lines and the per-pair before lists; resolve `glob:`/directory
rows against `git ls-tree` of the recorded commit ∪ Pinned paths; `measure-boot-context.mjs` + test only: M (≈ 1 d).
Impact on the live boot-scope figure of the recommended fix: query packs grow by ≈ 55,000 tokens over 8 pairs and slice
packs by at most ≈ 250 × 88 ≈ 22,000 → live after ≈ 3,318,000–3,340,000 of 4,821,412 → ≈ 30.7–31.2% (≥ 25%). Simulation
caveat: per-item sizes from the text output; header and dropped summary approximated as 120 tokens.

## Assumptions (PO-confirmed 2026-12-04)
- **A-1** — Both problems stay in this one slice, as the TL bundled them; BEH-04 depends on BEH-01/02 (pack sizes)
  and BEH-03 (a check that ignores live packs).
- **A-2** — The `tasks.md` `## Tasks` sections (7,351–13,653 tokens) are specification, not generated reports; under
  (d3) they stop blocking without being demoted.
- **A-3** — The two existing reports are reproducible from their own content plus git objects (boot-scope's before sum
  already matches live, 4,821,412; adoption's before drift comes from files absent at 2d7484b). Confirmed as the
  working premise; **to be proved in Design/Implementation** by the BEH-03 test. If it fails, the Implementation agent
  escalates to the TL instead of rewriting a report.
- **A-4** — Every change to `asdd context` output goes through a `context-pack` requirements amendment by the Spec agent
  (1.4.0 → 1.5.0).

## Open Questions
Resolved by the PO ("si", eencinas, 2026-12-04, relayed by the coordinator session):
1. **Q1** — (b) rank generated reports below other spec-side items + (d3) keep later items that still fit the budget,
   in one `context-pack` amendment 1.5.0 through the Spec agent, plus Design.
2. **Q2** — Generated reports = `measurement.md`, `spec-coverage-report.md`, `spec-validation-report.md`,
   `code-review-report.md`; `anti-patterns.md`, `glossary.md`, `lessons.md`, `intent.md`, `capability.md`, `tasks.md`
   stay specification.
3. **Q3** — Own-slice relevance out of scope; recorded as known limitation KL-Q3 (Out of Scope).
4. **Q4** — `--check` compares against recorded pack tokens plus the recorded commit's tracked files and the Pinned
   table; no report rewrite; BEH-05 (live drift note, exit code unchanged) included.
5. **Q5** — QA writes the live boot-scope measurement to a scratch path gated at ≥ 25% and restates 31.23% as official
   in QA evidence; no new official report.

Open for Design (not blocking Discovery): the exact position of report chunks in the cut order when verdicts differ
(BEH-02 states "same verdict"); how BEH-05 drift is worded; A-3 proof.

## Confidence Score
0.88 — Uncertainty factors: A-3 unproved for the adoption report (deferred to Design/Implementation); pack-size
estimates come from a scratch simulation (header and dropped summary approximated at 120 tokens); the interaction of
(b) with verdict ranks is a Design decision; codegraph MCP unavailable this run (the slice pack covered the code side).
Discovery Gate: PASS (QG-DIS-04: confidence 0.88 ≥ 0.85, anti-pattern score 1.0).
