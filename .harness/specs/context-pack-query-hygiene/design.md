# Design: context-pack-query-hygiene — query packs keep their budget, `kit measure-boot --check` reproduces its reports

**Author:** asdd-design-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent; `node cli/bin/asdd.mjs context` (boot), `codegraph explore`
(shell), `git archive`/`ls-tree`/`cat-file` through a scratch probe, grep/sed reads of `context-pack.mjs`,
`measure-boot-context.mjs`, `knowledge-lib.mjs`)

Design version: 1.0.0
Status: READY
Requirements version: 1.0.1 (slice) · `context-pack` requirements 1.5.1 (REQ-008 AC1–AC6, Definitions "Cut order",
"Generated report item")
Domain model version: section "Context pack query hygiene" (`docs/architecture/domain-model.md:290` ff., Domain phase
session 010); canonical term **Report item** (alias "Generated report item" in the two spec texts)
Design confidence score: 0.88
Uncertainty Factors: (1) REQ-001 AC2 (≥ 7,000 estimated tokens per Knowledge query pack with drops) rests on the
Discovery simulation (7,984–7,997); the fit rule is exact, the item mix at the shipping commit is not known yet.
(2) `--check` reproduction at a Recorded commit needs that commit's git objects; a shallow clone exits 2 (CI checks out
with `fetch-depth: 0`, `.github/workflows/harness-invariants.yml:13`). (3) The edit of `context-pack` design.md
(TRC-001) lies outside this run's write boundary; it is handed off (section 11, ADR-001 Consequences).
Last updated: 2026-12-05
Owner: Tech Lead (squad)

---

## 0. A-3 proof (RSK-001, done first)

Capability assumption A-3: each Measurement report can be reproduced from the git objects of its Recorded commit, its
Pinned table, and its own Pack lines. Probed **before** the rest of this design with a scratch script (not committed,
scratchpad only) that imports the current `cli/src/harness/measure-boot-context.mjs` and calls `measure()` with:

- root = a scratch directory filled by `git archive <Recorded commit>` (only files tracked at that commit) plus each
  Pinned-table path written as a placeholder of its recorded byte count;
- `treeReader` = `defaultTreeReader(<repo>, <Recorded commit>)` (`git ls-tree -r -z`, `git cat-file --batch`, argument
  arrays, no shell; `GIT_DIR` set to the repo);
- `contextRunner` = a stub that returns `4 × tokens` bytes for each pack argument, `tokens` taken from the report's Pack
  lines (`` - `asdd context <arg> --budget 8000 (stdout)` <tokens> ``); no `asdd context` run.

| Report | Recorded commit | Pack lines | Before sum | After sum | Reduction | `reportMatches` (88 pairs) | Unpinned / missing packs | Wall |
|---|---|---|---|---|---|---|---|---|
| adoption | `2d7484b2995d…` | 8 distinct | 4,648,148 | 4,356,055 | 6.28% | true | 0 / 0 | 882 ms |
| boot-scope | `9f03a04399f5…` | 16 distinct | 4,821,412 | 3,315,790 | 31.23% (ratio 0.312278) | true | 0 / 0 | 895 ms |

Both equal the recorded sums exactly and every per-pair value matches. **A-3 holds**; no escalation. The boot-scope probe
also ran `checkAppendixA` against the tree at `9f03a04` without drift. The design below turns the probe into the
product path (no scratch tree on disk: REQ-003 AC7) and into the first test (TASK order in section 9.4).

## 1. Architecture Overview

Two kit components change, both pure functions behind the existing CLI commands. In `context-pack.mjs` the budget cut
becomes the **Fit rule** (`context-pack` REQ-008 AC1 1.5.1: visit every Pack item once in Cut order, keep it when the
complete output with it fits) and the comparator becomes **mode-dependent** (query mode ranks Report items last within
their Contrast verdict; slice mode keeps the 1.4.0 order). In `measure-boot-context.mjs` `--check` stops measuring the
working tree and live packs: it resolves read sets through a **commit file view** (files tracked at the Recorded commit
plus the Pinned table) and takes pack sizes from the report's **Pack lines**; afterwards it runs each recorded pack live
only to print the **Pack drift** line, which never changes gate, match, or exit status. Indexing (`knowledge-lib.mjs`)
does not change.

## 2. Component Map

Binding: `.harness/steering/domain-layer.project.md` — Harness layer `cli/src/harness/**` (use cases, no imports
outside itself), Delivery = the asdd CLI, Ports = file formats (`measurement.md` is a kit-only state file of its
slice).

| Component | Type | Responsibility |
|---|---|---|
| `cutComparator(mode)` + `compareQueryItems` (`cli/src/harness/context-pack.mjs`, next to `compareItems` :758) | Harness use case (pure) | Returns the Cut order comparator of the run's mode: slice → `compareItems` unchanged (verdict, score desc, id); query → verdict, then specification item before Report item, then score desc, then id. |
| `isReportItem` + `REPORT_DOC_TYPES` (`context-pack.mjs`) | Harness value object (pure) | A `spec:` item whose chunk doc type (from `chunk.node` `spec:<slice>:<docType>`, `knowledge-lib.mjs:168-169`) is `measurement`, `spec-coverage-report`, `spec-validation-report`, or `code-review-report` (closed, frozen list). |
| `specItem` (`context-pack.mjs:70`) | Harness use case | Also records the internal field `doc_type` on `spec:` items; `itemText`/`itemJson` whitelist their fields, so the field is never printed (REQ-010 byte identity). |
| `fitBudget` (`context-pack.mjs:962`, rewritten) | Harness use case (pure) | Fit rule: one pass over the cut order with an incremental size of "kept so far + this item, every other item dropped"; returns the kept mask, the kept count, `overBudget`, and the output. |
| `renderPack` / `renderUnsized` / `droppedSummary` / `packLengths` / `sortedParents` (`context-pack.mjs:784-940`) | Harness use case (pure) | Take the mode comparator and a kept mask (a number `k` still means the prefix of length `k`), so kept items print in cut order, dropped ids are the first 20 dropped in cut order, and parents sort with the mode comparator (REQ-008 AC2, AC6). |
| `commitFs(root, commit, pinned)` / `workTreeFs(root)` (`measure-boot-context.mjs`, new) | Harness port (file view) | `{ isFile, readText, list }` over either the working tree (write mode, today's behavior) or the tracked files of a commit plus Pinned paths (`--check` with a Recorded commit). |
| Set resolvers `resolveRef`, `expandGlob`, `directMarkdown`, `bindingPath`, `linkedPitch`, `acceptedProposals`, `steering-tagged`, `tagScopedSet`, `checkAppendixA` (`measure-boot-context.mjs:310-500`) | Harness use case | Read only through the file view passed in (default `workTreeFs(root)`), so the same rules resolve Set globs against either source. |
| `parseReport` (`measure-boot-context.mjs:881`, extended) | Harness port parser | Also returns `packs: Map<arg, tokens>` from Pack lines and `packConflicts` (an arg with two different token values). |
| `measure` (`measure-boot-context.mjs:682`, extended) | Harness use case | Takes a `fs` file view and a `packTokens(arg)` source instead of calling the context runner directly; write mode passes the live source, `--check` the recorded one. |
| `recordedPacks(parsed)` / `livePacks(root, runner, method)` (new) | Harness use case | Pack size sources: recorded (Pack line tokens; a missing arg is collected, never run) and live (spawn `asdd context`, estimate, degraded check as today). |
| `checkMeasurement` (`measure-boot-context.mjs:929`, extended) | Harness use case | With a Recorded commit: `commitFs` + recorded packs, gate, match (missing/conflicting Pack line → match `no`); then `packDrift`; exit code decided before drift. Without report or commit: today's behavior. |
| `packDrift(root, method, packs, runner)` (new) | Harness use case | Runs each distinct pack of the method live once, returns `{ tokens, packs, degraded }` or `{ unavailable: label, status }`; catches every error. |
| `run` (`measure-boot-context.mjs:951`) | Delivery (CLI) | Prints notes (stderr), totals, gate, match, then the Pack drift line (stdout); JSON adds `check.pack_drift`. |

No new file, no new dependency, no state file format change. `knowledge-lib.mjs` (the only vendored file of the three;
`asdd kit vendor --check`: "OK vendored harness libs match cli/src/harness") is not edited; `context-pack.mjs` and
`measure-boot-context.mjs` have no vendored copies under `tools/*/src/harness/`.

## 3. Service Boundaries

### 3.1 `asdd context` (shipped, Process context)

Pipeline: `parseContextArgs` → `buildContextPack` → `evaluateVerdicts` → `fitBudget` → stdout (`run`, `context-pack.mjs:1004-1010`).
Only the last step and the sort it uses change. Contract: `context-pack` REQ-007/REQ-008/REQ-010 and REQ-011 (p95
≤ 3,000 ms). Failure behavior unchanged: degraded sources are printed, the over-budget case keeps 0 items and is marked,
the post-render assertion `size > budget` throws (exit 1, nothing on stdout).

**Cut order (mode-dependent).** `pack.opts.mode` selects the comparator once per run; every sort in the run uses it
(cut, render, dropped summary, `packLengths`, `sortedParents`). Keys, query mode:
1. `rankOf(item)` (verdict order `gap`, `stale`, `unspecified`, `implemented`; first key always, REQ-002 AC4);
2. `isReportItem(item) ? 1 : 0`;
3. `score` descending;
4. `byId` (UTF-16 code units).
Slice mode skips key 2, so its candidate set and order are byte-for-byte the 1.4.0 ones; only the kept set may grow
(Fit rule). `compareItems` keeps its name, export, and 1.4.0 meaning (slice comparator); `compareQueryItems` is added.

**Fit rule** (REQ-008 AC1, ADR-001). Inputs precomputed once as today: `sorted` (mode comparator), `itemBytes[i]`,
`droppedBytes`, per-type suffix counts `suffix[i]` (counts of `sorted[i..n)`), `fixed` (bytes of the k = 0 render minus
its varying part). State while visiting `i = 0 … n-1`: kept count `kc`, kept bytes `kb`, dropped-before list `db`
(indices `< i`, first 20 only), dropped-before count `dc` and per-type counts `dt`.

For item `i`, the candidate output keeps `kc+1` items and drops `db ∪ [i+1, n)`:
`bytes(i) = fixed + digits(kc+1) + digits(dc + n-i-1) + kb + itemBytes[i] − jsonComma + droppedBytesOf(summary)`,
where `summary` = count `dc + n-i-1`, per type `dt + suffix[i+1]`, ids = first 20 of `db` then `sorted[i+1..]`.
Keep `i` when `estimateTokens(bytes(i)) ≤ budget`; else append `i` to the dropped state. After the pass:
- at least one item kept → the output is the candidate of the last kept item (same set), rendered once and asserted
  `≤ budget` (REQ-007, REQ-008 AC4 reading);
- none kept → the all-dropped output; `overBudget` when its size exceeds the budget (REQ-008 AC4), as today.

Cost: one visit per item, ≤ 20 id lengths per visit (the summary is bounded), O(n·20) additions with no render inside
the loop; today's loop is O(n) over k with a summary per k, so the bound is the same order (section 9).

### 3.2 `asdd kit measure-boot` (kit-only, Distribution context)

Write mode (no `--check`) is unchanged: HEAD, working-tree file view, live packs, writes the report (REQ-004 uses it
with a scratch path).

`--check` with a report that names a Recorded commit (both reports do):
1. Validate the commit string `^[0-9a-f]{7,40}$` (else exit 2 before any git run; SEC-09).
2. `commitFs`: tracked set from one `git ls-tree -r -z --name-only <commit>`; directories derived from the path list;
   `readText(rel)` for a tracked path via `git cat-file blob <commit>:<rel>` (memoized; the implementation may batch
   with `cat-file --batch` as `defaultTreeReader` does); Pinned paths are files for `isFile`/`list` only. A resolver
   that needs the **text** of a Pinned-only path throws exit 2 (`cannot reproduce: <path> is pinned by bytes only`);
   never a live working-tree read. Paths neither tracked nor pinned do not exist (REQ-003 AC1); `unpinned` is always
   empty in this mode.
3. `recordedPacks`: each pack argument the method needs (one per baseline slice + `extraPacks`) maps to its Pack line
   tokens. A missing argument → note naming the pack, match `no`, exit 1 (AC4); two Pack lines of one argument with
   different tokens → note, match `no`, exit 1. No `asdd context` run (AC2).
4. `measure()` with `commitFs` and the recorded source → totals, gate (`method.gate`), match (`reportMatches`), exit
   code (as today: 0 only for gate PASS and match not `no`).
5. `packDrift` (REQ-005) after step 4; its result is printed only.

`--check` without a report, or a report with no `- Commit:` line, keeps today's path (HEAD, working tree, live packs;
reading C2), because there is nothing recorded to reproduce; Pack drift is not printed (REQ-005 AC1 needs Pack lines).

## 4. Data Model

### 4.1 Entities and Persistence Models

| Domain Entity | Persistence Model | Table / Collection | Notes |
|---|---|---|---|
| Context pack, Pack item, Report item, Cut order, Fit rule, Print order | none (derived, transient, stdout only) | — | `doc_type` is an in-memory field of a `spec:` item, never printed |
| Knowledge index chunks | `.harness/knowledge/chunks.jsonl` (generated) | `node` `spec:<slice>:<docType>` | read only; format and doc types unchanged (REQ-002 AC3) |
| Measurement report (Recorded commit, Pinned table, Pack lines, per-pair values) | `.harness/specs/context-pack-{adoption,boot-scope}/measurement.md` | Markdown sections `- Commit:`, `## Pinned (…)`, `## Per-pair file lists`, `## Per-pair tokens` | read only by `--check`; never written by `--check` (REQ-003 AC7); official figures 6.28% / 31.23% fixed (CPQ-4) |
| Pack drift | none (stdout / JSON only) | — | information only (CPQ-1) |

### 4.2 Database Migrations Required

| Migration | Type | Description |
|---|---|---|
| None | — | No schema, index, or report format change. The Pack line format is already written by `renderReport` (`measure-boot-context.mjs:828`). |

## 5. Sequence Diagrams

### 5.1 Query pack with the Fit rule (happy path)

```mermaid
sequenceDiagram
    participant A as Knowledge agent
    participant CLI as asdd context
    participant B as buildContextPack
    participant F as fitBudget
    A->>CLI: asdd context "design decision ADR slice" --budget 8000
    CLI->>B: build and evaluate verdicts (mode query)
    B-->>CLI: Pack items with doc_type on spec items
    CLI->>F: fitBudget(pack, 8000, text)
    F->>F: sort with cutComparator(query)
    loop each item i in cut order
        F->>F: size of kept plus i, all others dropped
        alt fits budget
            F->>F: keep i
        else does not fit
            F->>F: drop i and continue
        end
    end
    F->>F: render once, assert size within budget
    F-->>CLI: output
    CLI-->>A: Context pack on stdout, exit 0
```

### 5.2 Fit rule error paths

```mermaid
sequenceDiagram
    participant CLI as asdd context
    participant F as fitBudget
    CLI->>F: fitBudget(pack, budget, format)
    alt no item fits and the all-dropped output exceeds the budget
        F-->>CLI: k 0, overBudget true, output marked over budget
        CLI-->>CLI: print, exit 0 (REQ-008 AC4)
    else rendered size exceeds the budget (defect)
        F-->>CLI: throw Error
        CLI-->>CLI: nothing on stdout, exit 1
    end
```

### 5.3 `kit measure-boot --check` (happy path and drift)

```mermaid
sequenceDiagram
    participant M as Kit maintainer
    participant R as run
    participant C as checkMeasurement
    participant G as git (argument array, no shell)
    participant X as asdd context (live)
    M->>R: asdd kit measure-boot --slice context-pack-boot-scope --check
    R->>C: method, report path
    C->>C: parseReport: commit, pinned, packs, sums, pairs
    C->>G: ls-tree -r -z --name-only commit
    G-->>C: tracked paths
    C->>G: cat-file blob commit:path (set resolution reads)
    G-->>C: file texts
    C->>C: measure with commitFs and recorded pack tokens
    C->>C: gate, match, exit code
    loop each distinct pack of the method
        C->>X: asdd context arg --budget 8000
        X-->>C: stdout, status
    end
    C-->>R: totals, gate, match, exitCode, pack_drift
    R-->>M: totals, gate PASS, match yes, pack drift line, exit 0
```

### 5.4 `--check` error paths

```mermaid
sequenceDiagram
    participant R as run
    participant C as checkMeasurement
    participant G as git
    participant X as asdd context (live)
    R->>C: --check
    alt commit string not hex
        C-->>R: error exit 2, no git run
    else commit object missing (shallow clone)
        C->>G: ls-tree commit
        G-->>C: non-zero
        C-->>R: error exit 2
    else Pack line missing or conflicting
        C-->>R: note naming the pack, match no, exit 1
    else computed value differs from the report
        C-->>R: match no, exit 1
    end
    opt report reproduced, live pack fails
        C->>X: asdd context arg
        X-->>C: non-zero status
        C-->>R: pack drift unavailable, failed pack named, exit code unchanged
    end
```

## 6. API Interfaces

No HTTP API. CLI surfaces (kit-local and shipped):

`asdd context <slice-id|query> [--budget <n>] [--json]` (shipped)
Purpose: print one Context pack within the budget.
Auth: no (local read of the indexes).

| Change | Before | After |
|---|---|---|
| Kept set | longest prefix of the cut order that fits | Fit rule: every item in cut order that still fits (REQ-008 AC1) |
| Order, query mode | verdict, score, id | verdict, specification before Report item, score, id |
| Order, slice mode | verdict, score, id | unchanged |
| `items: <k> kept, <m> dropped`, dropped summary format | unchanged | dropped ids = first 20 dropped in cut order, may lie between kept items |
| Exit codes | 0 printed pack; 2 usage; 1 internal | unchanged |

`asdd kit measure-boot [out] [--slice <id>] [--check] [--json]` (kit-only)
Purpose: write or reproduce a Measurement report.
Auth: no.

| Output (`--check`, text) | Stream | Wording |
|---|---|---|
| totals | stdout | `before <n> after <n> reduction <p>%` (unchanged) |
| gate | stdout | `gate: PASS|FAIL (<method label>)` (unchanged) |
| match | stdout | `match: yes|no` / `match: n/a (no measurement.md)` (unchanged) |
| Pack drift | stdout, after `match:` | `pack drift: <signed> estimated tokens (live minus recorded, <p> packs; not gated)`; `<signed>` is `+N` for N ≥ 0, `-N` below 0; with degraded live packs `…, <d> degraded; not gated)` |
| Pack drift unavailable | stdout | `pack drift: unavailable (asdd context <arg> --budget 8000 exited <status>; not gated)`, `<arg>` quoted as in the Pack line when it holds a space; the first failing pack is named and no further pack runs |
| missing Pack line | stderr | `note: <report> has no Pack line for asdd context <arg> --budget 8000; match: no` |
| conflicting Pack lines | stderr | `note: <report> has Pack lines with different tokens for asdd context <arg> --budget 8000; match: no` |

| Exit | When |
|---|---|
| 0 | gate PASS and match `yes` (or `n/a` outside `--slice`, reading C2) — any Pack drift |
| 1 | gate FAIL, match `no` (incl. missing/conflicting Pack line), `--slice` without report |
| 2 | unknown method, invalid commit string, git failure, Appendix A drift at the Recorded commit, Pinned-only text needed |

JSON (`--json`, not a parity surface): `check.pack_drift` = `{ "tokens": <int>, "packs": <int>, "degraded": <int> }` or
`{ "unavailable": "<label>", "status": <int|null> }`; absent when no Pack line exists.

## 7. Security Design

- **SEC-09 (validate untrusted input at trust boundaries).** The report is repository data: the commit string is checked
  against `^[0-9a-f]{7,40}$` before it reaches git (blocks an argument such as `--output=…`); Pinned paths and Pack
  line arguments are only Map keys, never opened or passed to a shell; a Pack line argument reaches `asdd context` only
  in the drift step, as one element of an argument array (`spawnSync(process.execPath, [CLI, 'context', arg, …])`), and
  only when it equals an argument the method itself derives (baseline slice id or `extraPacks`), so report text never
  chooses what runs.
- **No shell (REQ-003 AC9).** Every git call uses `execFileSync('git', [...])` with an argument array (as
  `measure-boot-context.mjs:263`, `:638-657`); tracked paths with a newline are rejected (fail closed, exit 2) because
  `cat-file --batch` is line-framed.
- **No write (REQ-003 AC7, CPQ-2).** `--check` has no write call: no scratch tree (the probe's `git archive` extraction is
  replaced by the in-memory `commitFs`), no temp file, no report rewrite; `asdd context` writes nothing by contract.
- **No sensitive data** is read or logged: the output holds counts, paths, and pack arguments (SEC-05).
- Report items stay indexed (REQ-002 AC3); no data is removed from the Knowledge index.

## 8. Observability Design

| Signal | Name | Emitted by | When | Payload |
|---|---|---|---|---|
| CLI line | `items: <k> kept, <m> dropped` + dropped summary | `asdd context` | every pack | counts, per-type counts, first 20 dropped ids |
| CLI line | `pack drift: …` | `kit measure-boot --check` | report with Pack lines | signed integer, pack count, degraded count, or the failed pack |
| CLI note (stderr) | `note: … no Pack line …` / `… different tokens …` | `kit measure-boot --check` | missing / conflicting Pack line | report path, pack label |
| JSON field | `check.pack_drift` | `kit measure-boot --check --json` | as above | as above |

No new telemetry span: both commands are short CLI runs; the existing usage spans of the agent that calls them are
unchanged.

## 9. Non-Functional Design

### 9.1 Performance

- `asdd context` p95 ≤ 3,000 ms (REQ-001 AC5, `context-pack` REQ-011): measured today 541–611 ms per
  `asdd context context-pack` run (3 runs, warm). The Fit rule adds O(n·20) integer additions and no render inside the
  loop; the precomputation (sort, `packLengths`) is the same as today.
- `--check` ≤ 60 s per method (REQ-005 AC4): reproduction 882 ms (adoption) / 895 ms (boot-scope) in the A-3 probe
  (including a `git archive` the product path does not do), plus the live drift runs: 8 / 16 packs at about 0.6 s each,
  about 5 s / 10 s.

### 9.2 Reliability and determinism

- Byte identity (REQ-001 AC4, REQ-010): the Fit rule depends only on the cut order, the precomputed lengths, and the
  budget; no time, Map iteration over unsorted keys, or locale compare.
- `--check` repeatability (REQ-003 AC3, AC8): its inputs are git objects of a fixed commit, the unchanged report, and
  the pinned profile texts at `PINNED_COMMIT`; no Knowledge or Codegraph index is read for totals, gate, or match, so an
  extra `asdd knowledge sync` cannot change them. Pack drift is the only live part and is not gated (CPQ-1).
- Fail closed: missing Pack line, missing commit object, Pinned-only text needed → never `match: yes`.

### 9.3 Compatibility

- Slice-mode packs: same order, possibly more kept items (the 1.5.1 note). The kept set is not required to contain the
  1.4.0 longest prefix (ADR-001).
- The official figures are reproduced from Pack lines, so the changed live packs do not move them (CPQ-4); REQ-004's
  live re-measurement goes to a scratch path.

### 9.4 Verification plan (inputs pinned for Task Planning, lesson L-1/L-2)

1. **First test (RSK-001, before any other change):** in `cli/src/harness/measure-boot-context.test.mjs`, run
   `checkMeasurement` on the repository with the unchanged adoption report, a `contextRunner` that throws (proves AC2),
   and a stub drift runner: before 4,648,148, after 4,356,055, reduction 6.28, match `yes`, exit 0, and
   `git diff --exit-code` on the report. Same for boot-scope: 4,821,412 / 3,315,790, ratio ≥ 0.25. It fails on today's
   code (live packs, working tree) and passes after the change; if it cannot pass, the Implementation agent escalates
   to the TL and never rewrites the report (REQ-003 process note).
2. Fit rule unit tests on synthetic packs: an oversized item followed by small ones (later items kept); all-dropped
   over-budget; JSON comma accounting; the summary `(+m more)` boundary; determinism (two runs byte-identical).
3. Comparator tests: Report item after a specification item of the same verdict in query mode, before a specification
   item of a later verdict; slice mode equals `compareItems` 1.4.0 on the same items; parents sorted with the mode
   comparator.
4. `--check` tests: missing Pack line → note, `match: no`, exit 1; conflicting Pack lines → `match: no`; a set file
   untracked at the commit and not pinned is not counted; Pinned-only text → exit 2; invalid commit → exit 2 without
   git; drift failure → unavailable line, exit code equal to the run without drift; drift never changes exit for ±N.
5. Repository checks at the shipping commit (QA): REQ-001 AC2 (8 Knowledge query packs with drops ≥ 7,000), REQ-002 AC2
   (0 Report items before a `design`/`requirements`/`tasks` spec item of the same verdict, kept and dropped), REQ-002 AC3
   (chunk count per Report doc type equal with and without the change), REQ-001 AC5 (10 runs, nearest-rank p95),
   REQ-004 (scratch measurement, gate PASS, no `measurement.md` change), REQ-005 AC4 (≤ 60 s per method).
6. Run `node --test` files serially with `--test-timeout` (lesson L-2).

## 10. Requirements Traceability

| Requirement | Component(s) | Notes |
|---|---|---|
| REQ-001 AC1 | `fitBudget` (Fit rule), `renderPack`/`droppedSummary` kept mask | `context-pack` REQ-008 AC1, AC2 |
| REQ-001 AC2 | `fitBudget`, `cutComparator(query)` | ≥ 7,000 for Knowledge query packs with drops; QA check 9.4 item 5 |
| REQ-001 AC3 | `fitBudget` post-render assertion; over-budget branch | REQ-007, REQ-008 AC4 |
| REQ-001 AC4 | `fitBudget`, `cutComparator` (no locale, no time) | REQ-010 byte identity |
| REQ-001 AC5 | `fitBudget` O(n·20) loop | p95 ≤ 3,000 ms; today 541–611 ms |
| REQ-002 AC1 | `compareQueryItems`, `isReportItem`, `REPORT_DOC_TYPES`, `specItem.doc_type` | query mode only |
| REQ-002 AC2 | `compareQueryItems` used by cut, render, dropped summary | count over 8 packs = 0 |
| REQ-002 AC3 | no change to `knowledge-lib.mjs` | per-doc-type chunk counts equal |
| REQ-002 AC4 | `compareQueryItems` key 1 = verdict rank | Report item of an earlier verdict stays first |
| REQ-003 AC1 | `commitFs`, Set resolvers through the file view | tracked at Recorded commit + Pinned table only |
| REQ-003 AC2 | `recordedPacks`, `measure(packTokens)` | no `asdd context` for totals, gate, match |
| REQ-003 AC3 | `checkMeasurement` (no index input) | `match: yes`, exit 0, also after an extra sync |
| REQ-003 AC4 | `recordedPacks` missing-arg path, `run` note | fail closed, exit 1, either method |
| REQ-003 AC5 | `checkMeasurement` + A-3 proof (section 0) | 4,648,148 / 4,356,055, 6.28% |
| REQ-003 AC6 | `reportMatches` (unchanged) | any differing total or per-pair value → `match: no`, exit 1 |
| REQ-003 AC7 | `checkMeasurement` (no write; in-memory `commitFs`) | `git diff --exit-code` on both reports |
| REQ-003 AC8 | `commitFs` over fixed git objects | identical totals twice |
| REQ-003 AC9 | `commitFs` / `defaultTreeReader` `execFileSync` arrays | no shell |
| REQ-004 AC1 | write mode unchanged (`writeMeasurement`, `[out]` scratch path) | QA procedure, gate `BOOT_SCOPE_MIN_REDUCTION` |
| REQ-004 AC2 | QA procedure | `phase_blocked` with totals on FAIL |
| REQ-004 AC3 | QA procedure; `--check` writes nothing | official 6.28% / 31.23%, no new `measurement.md` |
| REQ-005 AC1 | `packDrift`, `run` drift line | wording section 6 |
| REQ-005 AC2 | `checkMeasurement` decides exit before `packDrift` | CPQ-1 |
| REQ-005 AC3 | `packDrift` unavailable path | failed pack named |
| REQ-005 AC4 | `packDrift` + reproduction cost | ≤ 60 s per method |

## 11. Architecture Decision Records (ADRs)

Inline ADRs (convention of the earlier `context-pack*` designs). Steering consulted for each: `domain-layer.md` +
`domain-layer.project.md` (Harness layer, no outside imports), `security-rules.md` (SEC-05, SEC-09),
`quality-gates.phases.md` (QG-DES-01…04), `.harness/steering/knowledge.md` (index read-only at boot).

### ADR-001: Fit rule as one incremental pass over the cut order

**Status:** Accepted · **Date:** 2026-12-05 · **Supersedes in part:** `context-pack` design ADR-005 (longest prefix,
`.harness/specs/context-pack/design.md:608-613`) and §3.5 (`:179` "The cut keeps a prefix of this order").

**Context:** `context-pack` REQ-008 AC1 1.5.1 replaces the longest prefix with "keep an item when the complete output of
the items kept so far plus that item, every other item dropped, fits". Today `fitBudget` tries every prefix length
(`context-pack.mjs:985-986`), so one large early item caps the pack at 734–1,659 tokens for 7 of 8 Knowledge query packs.

Decision drivers: D1 exact output size per item (size digits and dropped summary included); D2 byte identity
(REQ-010); D3 p95 ≤ 3,000 ms (REQ-011); D4 one render and the existing post-render assertion.

**Alternatives:**
- (a) Incremental pass with a bounded dropped-summary state (chosen): D1 exact (same arithmetic as today's `varying(k)`
  generalized to a mask), D2 pure, D3 O(n·20), D4 one render.
- (b) Render the full output per item: D1 exact, D3 O(n²) bytes — packs with hundreds of slice-mode items would cost
  a render each; rejected on D3.
- (c) Knapsack-style best fill: maximizes tokens but breaks the cut-order guarantee of AC1 and REQ-008 AC5 ("only the cut
  order, the output of each candidate set, and the budget"); rejected.
- (d) Keep the longest prefix and then fill greedily after it: guarantees the 1.4.0 prefix is a subset, but is not what
  AC1 states (an item that fits at its visit must be kept); rejected.

**Strongest argument against:** the greedy pass can keep a different set than the 1.4.0 prefix in slice mode (the
`(+m more)` tail makes size non-monotone in k, so an item that fails at its visit could have fit in a longer prefix).
Accepted: AC1 and the 1.5.1 note allow the slice-mode kept set to change; the official figures do not depend on live
packs (ADR-003).

**Consequences:** `fitBudget` returns a kept mask; `renderPack` accepts a mask (a number still means a prefix, so
existing callers and tests keep working); the dropped summary lists dropped ids in cut order, possibly between kept
ones. **TRC-001 handoff:** `context-pack` design.md 1.0.0 :179 and ADR-005 (:608-613) must be amended to point to this
ADR (design 1.1.0, ADR-005 status "Amended by context-pack-query-hygiene ADR-001"); this run's write boundary is this
slice's `design.md`, so the edit is a `context-pack` Design checkpoint the TL assigns (open question OQ-1).

### ADR-002: Mode-dependent comparator chosen once per run

**Status:** Accepted · **Date:** 2026-12-05

**Context:** REQ-002 / `context-pack` Definitions "Cut order" 1.5.1: in query mode only, Report items come after every
other item of the same verdict; verdict stays the first key; print order and parent order follow the same order
(REQ-008 AC6). Today one mode-blind `compareItems` (`:758`) feeds five call sites.

Decision drivers: D1 slice mode byte-identical order to 1.4.0; D2 one order per run for cut, print, dropped ids, and
parents (AC6); D3 classification from indexed data only, no new index field (REQ-002 AC3).

**Alternatives:**
- (a) `cutComparator(mode)` returning `compareItems` (slice) or `compareQueryItems` (query), passed to every sort
  (chosen): D1 by construction, D2 one source, D3 doc type from `chunk.node`.
- (b) A Report penalty on the lexical score: breaks the verdict-first rule only if the penalty is large, mixes two keys,
  and changes printed scores; rejected on D2/printed bytes.
- (c) Drop Report items from query packs or the index: violates REQ-002 AC3 and CPQ-3 (reorder, not remove); rejected.
- (d) Apply the rule in both modes: PO SQ-1 (i) scoped it to query mode; rejected on D1.

**Strongest argument against:** the doc-type list is a closed literal in code; a new generated report type needs a code
and spec change. Accepted: the list is closed by PO Q2 and the domain model ("a change is a spec amendment").

**Consequences:** `specItem` carries an internal `doc_type`; `sortedParents`, `packLengths`, `renderUnsized`,
`droppedSummary`, and `fitBudget` take the comparator; `compareItems` keeps its export and meaning.

### ADR-003: `--check` reproduces from git objects, the Pinned table, and Pack lines; live packs only as Pack drift

**Status:** Accepted · **Date:** 2026-12-05 · **Amends:** `context-pack-boot-scope` design (reading B4/F-02 `--check`
path: working-tree Set globs and live packs).

**Context:** Today `--check` resolves Set globs in the working tree (`measure-boot-context.mjs:319`) and runs every pack
live (`:614`), so any later change of the tree, the index, or `asdd context` (including ADR-001) turns an unchanged
report into `match: no`. PO Q4: match on the recorded data, never rewrite the report; SQ-2: fail closed on a missing
Pack line. A-3 was proved first (section 0): exact sums and 88/88 pairs for both reports.

Decision drivers: D1 reproducibility independent of working tree and indexes (AC1–AC3, AC8); D2 no write (AC7); D3 fail
closed (AC4, AC6); D4 no shell (AC9); D5 drift still visible (REQ-005).

**Alternatives:**
- (a) In-memory `commitFs` file view over git objects + recorded Pack lines (chosen): D1–D5; the same resolvers serve
  write mode through `workTreeFs`, so the method rules exist once.
- (b) Extract the Recorded commit to a temp tree (the probe's way): proven equal, but writes files (D2) and costs a
  full archive per run; rejected for the product, kept as the A-3 evidence method.
- (c) `git worktree add`: writes `.git` metadata and a tree (D2); rejected.
- (d) Re-run packs live at HEAD and accept a tolerance: not reproducible (D1), and a tolerance would hide drift as a
  match; rejected.
- (e) Rewrite the reports with today's values: forbidden (REQ-003 process note, CPQ-4).

**Strongest argument against:** `--check` no longer proves that today's `asdd context` still yields the recorded pack
sizes. Answered by the Pack drift line (ADR-004) and by REQ-004's live scratch re-measurement in QA.

**Consequences:** resolvers take a file view argument (default `workTreeFs(root)`); `measure()` takes a pack-size
source; `checkAppendixA` at the Recorded commit uses the same view; a report naming a commit absent from the clone exits
2; `unpinned` notes no longer occur when a commit is recorded.

### ADR-004: Pack drift as one summed, signed, ungated line

**Status:** Accepted · **Date:** 2026-12-05

**Context:** REQ-005: print the Pack drift (requirements Definitions: sum over the method's distinct packs of live minus
recorded tokens) as a signed integer on one line; never change gate, match, or exit; name a failing pack.

Decision drivers: D1 exit code decided before drift (CPQ-1); D2 one line, stable wording; D3 ≤ 60 s per method.

**Alternatives:**
- (a) One summed line after `match:`, explicit sign, `not gated` suffix, first failing pack named and the rest skipped
  (chosen): D1 by ordering and a catch-all, D2, D3 (8/16 runs).
- (b) One line per pack: more detail, but REQ-005 AC1 asks for one line and the per-pack detail is in the live report a
  write-mode run produces; rejected.
- (c) Drift as a warning exit code: violates AC2; rejected.

**Strongest argument against:** a sum can hide offsetting per-pack changes (+500 and −500 print `+0`). Accepted as
information only; the JSON field could add per-pack values later without changing the text line.

**Consequences:** live runs use the existing `defaultContextRunner` (argument array); degraded live packs are counted
and labeled `<d> degraded`; tests inject the drift runner.

### Open questions

- **OQ-1 (TL):** who amends `context-pack` design.md :179 and ADR-005 (TRC-001) — a `context-pack` Design checkpoint
  by asdd-design-agent, or a TL-allowed edit in this phase? This design states the replacement text (ADR-001).
- **OQ-2 (Spec, LOW, inherited):** AMB-008 / TRC-003 and the alias "Generated report item" → "Report item" in the two
  spec texts (Domain handoff); no design impact.
