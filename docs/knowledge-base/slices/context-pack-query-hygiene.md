# Slice notes: context-pack-query-hygiene — fit rule, Report items last in query packs, reproducible `measure-boot --check`

**Author:** asdd-knowledge-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent; `asdd context` (slice + query pack), `asdd learn`, `asdd knowledge status|trace`, `asdd kit measure-boot` (scratch path only), `asdd sync`, `asdd check`, git log/show/diff, grep/sed/awk/node reads of the working tree)
**Date:** 2026-12-05
**Phase:** knowledge (after QA session 021, PASSED, spec-coverage-report.md)

Inputs: intent.md, capability.md (CAP-004 BEH-01..05), requirements.md 1.0.1, design.md 1.0.0 (ADR-001..004), tasks.md
1.0.0, spec-coverage-report.md, sessions 001–021, `context-pack` requirements 1.5.1 / design 1.1.0 and amendment
`.harness/specs/context-pack/amendments/2026-12-05T00-34-58-856Z.md`, `docs/agent-failure-log.md` (no entry for this
slice), `docs/dissent-log.md` (no entries), `asdd learn` (71 patterns), SP-014..SP-024, git history 958f99e..c30c327.

## Outcome

- **Fit rule (REQ-001; `context-pack` REQ-008 AC1 1.5.0, PO Q1 d3).** `fitBudget` visits the items in cut order and
  keeps every item whose candidate output still fits the budget. It no longer stops at the longest fitting prefix
  (`cli/src/harness/context-pack.mjs:1020`, design ADR-001). This supersedes `context-pack` design ADR-005 in part
  (design 1.1.0, TASK-011).
- **Report items last within their verdict in query mode (REQ-002, PO Q1 b / Q2).** `REPORT_DOC_TYPES` = measurement,
  spec-coverage-report, spec-validation-report, code-review-report (`context-pack.mjs:72`). `isReportItem` is at `:75`.
  `cutComparator(mode)` (`:803`) sorts by verdict first, then spec items before Report items, then score, then id. The
  query-mode cut, render, dropped summary, and parent order all use it. Slice mode keeps the 1.4.0 `compareItems`
  (`:785`). Reports stay indexed; QA-002 found identical chunk counts per doc type before and after the slice.
- **Reproducible `kit measure-boot --check` (REQ-003, ADR-003).** `--check` now reproduces the report from three
  sources: the git objects of the Recorded commit (`commitFs`, `measure-boot-context.mjs:693`, `ls-tree`/`cat-file`
  with argument arrays), the report's Pinned table, and its Pack lines (`recordedPacks`, `:763`). It runs no
  `asdd context` for the match and writes nothing. A missing or conflicting Pack line gives `match: no` and exit 1.
- **Pack drift line (REQ-005, ADR-004).** After `match:`, `--check` prints one summed, signed line:
  `pack drift: <+N|-N> estimated tokens (live minus recorded, <p> packs; not gated)` (`packDrift` `:790`,
  `packDriftLine` `:1115`). The exit code is decided before the drift is computed (`:1097`).
- **A-3 proved.** The unchanged adoption report reproduces from git objects plus the report. Design proved it first
  in a scratch probe, and TASK-001 proved it as a test (RED until TASK-012). Exact sums: adoption 4,648,148 /
  4,356,055 (6.28%), boot-scope 4,821,412 / 3,315,790 (31.23%), `match: yes`, exit 0, no `asdd context` run.

## Results

| Measure | Before this slice | After (QA, session 021) | Target |
|---|---|---|---|
| Knowledge query pack size, 8 baseline slices, budget 8,000 | 734–1,659 for 7 of 8 (crowded by Report items) | **7,983–8,000** for all 8 | ≥ 7,000 (REQ-001 AC2) |
| Report item kept or dropped before a spec item of equal verdict | — | 0 over 8 packs (kept/dropped/full cut order) | 0 (REQ-002 AC2) |
| `asdd context` p95 (10 runs after a warm-up) | 541–611 ms (Design probe) | **656 ms**, 11 byte-identical outputs | ≤ 3,000 ms (REQ-001 AC5) |
| `kit measure-boot --check` (adoption) | `match: no`, exit 1 | `match: yes`, exit 0, before and after an extra `knowledge sync` (6.3–6.6 s) | REQ-003 |
| `--slice context-pack-boot-scope --check` | `match: no`, exit 1 | `match: yes`, exit 0, same (12.0–12.1 s) | REQ-003 |

**Official figures are unchanged:** 6.28% (context-pack-adoption, commit 2d7484b) and 31.23% (context-pack-boot-scope,
commit 9f03a04). Both `measurement.md` files are byte-identical. The slice did not rewrite a report (CPQ-4).

### The live 35.98% is not an official figure

QA-005 re-measured boot scope live and wrote the report to a scratch path: before 5,678,161, after 3,635,026,
**35.98%**, gate PASS (ratio 0.359823). It is a probe of REQ-004 and does not replace 31.23%. It measures a different,
larger tree, so the two figures do not compare.

**Why it rose (re-measured in this run to a scratch path: 35.99%, before 5,678,609, after 3,634,992; per-file delta
against the 9f03a04 report).** The rise comes from the before side. The tree grew after the origin/main merge, and the
full reads that the packs replace grew with it:

| File | Δ before (all pairs) | Δ after (all pairs) |
|---|---|---|
| `docs/architecture/domain-model.md` (qa-studio and query-hygiene sections) | +489,536 | +244,768 |
| `.harness/specs/qa-studio/design.md` (Knowledge full design reads) | +161,840 | 0 |
| `.harness/specs/context-pack-query-hygiene/design.md` | +72,008 | 0 |
| `.harness/state/registry.json` | +53,760 | 0 |
| All files | **+857,197** | **+319,202** |

The Knowledge query pack is **not** the cause. Its tokens moved from 63,143 (recorded Pack lines at 9f03a04, 7,604–7,981
per slice) to 63,931 live (7,976–8,000), only +788. When 9f03a04 was written, `measurement.md` was not yet indexed, so
the recorded query packs were never crowded. Crowding (KL-001 of context-pack-boot-scope, ≈ 1,230 tokens per pack)
appeared only in live runs afterwards. Removing it **adds** about 6,700 after-tokens per Knowledge pair. That lowers a
live reduction; it does not raise it.

> **Correction to the coordinator brief.** The brief said the live figure rose "because the Knowledge query pack is no
> longer crowded". The per-file diff contradicts that: the after side of the Knowledge query packs grew by 788 tokens,
> while the before side grew by 857,197 tokens of full reads. This note records the measured cause.

## Known limitations and findings

| ID | Severity | Item | Route |
|---|---|---|---|
| F-1 | LOW | Test names cite the wrong AC numbers. In `context-pack.test.mjs`, T004 says "REQ-001 AC4" for the over-budget test (REQ-001 AC3) and "REQ-001 AC5" for the determinism test (REQ-001 AC4). T008 says "REQ-002 AC2" for unit tests of a criterion that is checked live. The assertions are correct; only traceability is affected. | Rename in a later slice (Refactor or the next touch of the file) |
| F-2 | LOW | Two adapted DONE-slice test names no longer fit. `context-pack-stale-owner TASK-002 … largest fitting k` now uses the Fit-rule oracle. Guidance `context-pack-boot-scope TASK-001 … unchanged since the baseline` is now bounded to `63f08c8..4bced8e` (TL Q-1). Kept by TL decision; the assertions still pin the original requirements. | Rename in a later slice |
| F-3 | LOW | `kit measure-boot` write mode returns 0 whatever the gate (`cli/src/harness/measure-boot-context.mjs:1150-1153`, verified: `writeMeasurement` then `return 0`; pre-existing). REQ-004 AC2 ("exits non-zero" → `phase_blocked`) cannot fire in that mode. QA read the gate from the written report instead. | Spec/Design: make write mode exit 1 on gate FAIL, or reword REQ-004 AC2 to read the report's Gate line |
| KL-Q3 | — | Own-slice relevance in the query pack is out of scope (PO Q3). | Not routed |
| OBS-1 | INFO | `measure-boot-context.test.mjs` runtime rose from about 15 s to 43–56 s (more git-object fixtures). | Watch; within `--test-timeout=60000` |
| OBS-2 | INFO | Pack notes name the absolute report path (implementation concern). | Not routed |
| OBS-3 | INFO | `context-pack` design ADR-005 keeps its binary-search title and alternatives. Its status line marks it superseded in part by ADR-001 of this slice. | Next Design touch of `context-pack` |

Closed by this slice: context-pack-boot-scope **KL-001** (query-pack crowding) and **KL-002** (adoption `--check` not
reproducible; failure-log signature `design:adoption-check-live-inputs-not-reproducible`, LP-30a330d2 watching, 1
occurrence).

## Lessons

### L-1: Commit phase artifacts before a merge, and re-check the `npm test` file list after it

- **What happened.** Merge 958f99e (origin/main into feat/context-pack) resolved all 7 conflicted files by taking
  main's side. Three things were lost. Six test files of the context-pack slices dropped out of the `npm test` script:
  `context-pack.test.mjs`, `run-attribution.test.mjs`, `validators/context-refs.test.mjs`,
  `measure-boot-context.test.mjs`, `context-pack-adoption-guidance.test.mjs`, `context-pack-boot-scope-guidance.test.mjs`
  (verified: `git diff 958f99e 1d8a10d -- package.json`). This branch's `domain-model.md` sections were dropped. The
  failure-log entries and feature fields of both sides were dropped. The slice's planning artifacts and the
  `context-pack` 1.5.1 amendment were uncommitted, so the merge reverted them too. The domain section "Context pack
  query hygiene" was rebuilt from session 010 evidence and the specs (session 014, commit 2d683b8), not recovered byte
  for byte. The main session redid the merge as a 3-way resolution (1d8a10d), reconciled trackers (1db2845), and
  halted Implementation until then (session 015).
- **Why it matters.** `npm test` still exited 0 after the bad merge, because the dropped files simply did not run. A
  green suite hid 6 files of lost coverage.
- **Lesson.** Commit every phase artifact (specs, sessions, domain sections, amendments) before a merge. After a
  merge, compare the `npm test` file list with the pre-merge list (`git diff <pre-merge> HEAD -- package.json`).
  Resolve append-only logs and multi-slice docs as a union, never by taking one side. One event; below the
  3-occurrence rule, so no pattern and no proposal. If it recurs, sign a failure-log entry
  (e.g. `merge:one-sided-resolution-drops-branch-work`) so `asdd learn` can count it.

### L-2: DRIFT-03 false positive from a wrapped line that starts with a cited REQ id

- **What happened.** After the slice entered QA, `asdd check` failed DRIFT-03: "MUST requirement REQ-008 has no
  feature". `parseRequirements` (`cli/src/harness/drift-lib.mjs:259-268`, verified) treats any line whose first token
  (after optional `-`, `*`, `#`, `|`, `**`) is `REQ-…` as a requirement of the slice. A wrapped continuation line of
  REQ-001 AC1 began with "REQ-008 AC1, 1.5.0; …", a citation of `context-pack` REQ-008, not a requirement owned by
  this slice (session 019). The agent did not add REQ-008 to a feature's `req_ids`, which would have been false
  traceability. The line was re-wrapped so that it begins with `` `context-pack` REQ-008 ``
  (`requirements.md:66-67`, verified in the working tree).
- **Lesson.** When a spec cites another slice's REQ id, never let the id start a wrapped line; prefix it with the slice
  name. The parser could also require a heading or a list marker at the start of a requirement line. That is a
  sensor change for a later slice; one event, so no proposal.

### L-3: Concurrent `node --test` runs still hang; the lock wrapper worked

- **What happened.** Implementation and QA ran every test file serially through a lock wrapper with
  `--test-timeout=60000` (sessions 018, 021). Concurrent runs over the same tree hung again, as they did in
  context-pack-boot-scope (its L-2). Both sources are coordinator reports; there is no failure-log entry.
- **Lesson.** Keep the boot-scope L-2 rule: one `node --test` per tree at a time, with `--test-timeout`, behind a lock.
  This is the second observed event and is still unsigned. The next agent that sees a hang signs a failure-log entry
  (signature `test-runner:concurrent-node-test-hang`) so the 3-occurrence rule can count it.

### L-4: Check a stated cause against the per-file data before recording it

- **What happened.** The explanation handed to this phase for the live 35.98% (an uncrowded query pack) was the
  opposite of the measured effect (see Results). The per-file diff of two reports took one scratch run and one script.
- **Lesson.** Before recording why a measured figure changed, diff the per-file or per-pair tables of the two reports.
  Record the measured cause.

### L-5: Hand-stamped timestamps recur

- **What happened.** QA session 021 is stamped `2026-12-05T02:40:00.000Z`, a round minute after the real clock time of
  this Knowledge run's boot (`date -u` 02:32:46Z). `asdd sync` orders by file name, so the phase order holds, but the
  stamp does not match the write time. This repeats context-pack-boot-scope L-4.
- **Lesson.** Take every session timestamp from `date -u` at write time.

## Confidence watchdog (INFO, QG-DEC-10)

Discovery 0.78 (blocked) → 0.88 → Spec 0.86 → Validation 0.82 → Spec errata 0.87 → Validation 0.86 → Domain 0.87 →
Design 0.88 → Task planning 0.86 → Domain restore 0.85 → Implementation 0.88 → QA PASSED. Root cause of uncertainty debt:
A-3 (the adoption report reproduces from git objects) was unproven until Design's scratch probe, and the ≥ 7,000 target
rested on a Discovery simulation until QA-001. Design proved A-3 before any task was planned (RSK-001), so it never
blocked Implementation, unlike context-pack-boot-scope. The only confidence dip after Discovery came from the merge
damage (domain restore 0.85), not from the slice's own design.

## Learning loop

- `asdd learn` (2026-12-05): 71 patterns, 5 open: LP-b05001e2 (`warn:CONVERGE-02`), LP-eb7bb53b (`command:rm -rf`),
  LP-7cfcb3eb (`warn:DRIFT-04`), LP-c5d0eb9a (`command:git push --force`), LP-e19c5fd7 (`command:sudo`). Each has
  `slices: []`, so this slice contributed to none, and QG-LEARN-04 is satisfied.
- Patterns this slice contributed to, each with a pending proposal that this phase does not decide:
  - LP-bade7092 (`blocked:phase:discovery`, escape ×7) → SP-016, proposed.
  - LP-d819de62 (`override:spec`, noise ×5) → SP-017, proposed.
  - LP-085e0f80 (`override:discovery`, noise ×3) → SP-020, proposed.
  - LP-85b118ac (`override:implementation`, noise ×3) → SP-024, proposed.
  - LP-4cb42a91 (`override:domain`, ×1) is watching.
- SP-014..SP-024 stay `proposed` for the Tech Lead. This phase writes no new proposal, because no open pattern lists
  this slice.
- Dissent log: no entries. Cross-slice: `context-pack` is the only in-progress slice that shares
  `cli/src/harness/context-pack.mjs`, and its amendment is closed by this phase (below). The DONE slices
  context-pack-adoption, context-pack-boot-scope, and context-pack-stale-owner had tests adapted (QA: their assertions
  still pin their requirements; names stale, F-2). There is no incompatible change to a domain entity, so no dissent
  session.

## `context-pack` amendment 2026-12-05 closed

The amendment `.harness/specs/context-pack/amendments/2026-12-05T00-34-58-856Z.md` reopened `context-pack` for
requirements 1.5.0/1.5.1 (REQ-008 AC1 fit rule, AC2/AC4/AC5/AC6, Definitions "Generated report item" and "Cut order")
and design 1.1.0 (section 3.5 and ADR-005 point to this slice's ADR-001). Its pending Delta item, "Verification evidence
for the new work", is met by this slice's QA (session 021). REQ-001 AC2: 8/8 packs ≥ 7,000. REQ-002 AC2: count 0.
`context-pack.test.mjs`: 129/129, which covers REQ-008 AC1/AC2/AC4/AC5/AC6 (MUST EARS 30/30). `context-pack` TASK-002..014
and TASK-016 were re-stamped by their own unchanged verification at each wave end (session 018). This phase records the
`context-pack` knowledge `phase_completed`, which returns the slice to DONE. The amendment file's checkbox is outside
this agent's write boundary and is left for the coordinator or Spec agent.

## Handoffs

- Tech Lead: SP-014..SP-024 decisions (not decided here).
- Next touch of the tests (Refactor or a later slice): F-1 and F-2 renames.
- Spec/Design (later slice): F-3. Either make write mode exit 1 on gate FAIL, or reword REQ-004 AC2.
- Coordinator or Spec agent: tick the "Verification evidence" box of the `context-pack` amendment, citing session 021.
- Pending Spec edit (inherited, LOW): AMB-008 (SQ-1 still listed open), TRC-003 (anti-patterns.md:76 AC8 → AC9), and
  the alias "Generated report item" → "Report item" in the `context-pack` Definitions and this slice's requirements.
