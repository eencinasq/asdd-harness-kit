# Spec Coverage Report: context-pack-query-hygiene

**Author:** asdd-qa-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent; `node cli/bin/asdd.mjs context|knowledge sync|knowledge trace|kit measure-boot [--slice] [--check]|mutate --json|drift --requirements|sync|check`, `npm test` (once), `node --test --test-timeout=60000` per file (serial), `semgrep --config .semgrep`, git diff/worktree/blame, scratch probe scripts for QA-001..QA-003; codegraph not used: the slice touches two modules whose only importers are their tests and the CLI)

Report version: 1
Requirements version: 1.0.1 (READY) | `context-pack` requirements 1.5.1 (REQ-008 amendment) | Design READY | Tasks READY (14/14 `[x]`)
Implementation: session 018 phase_completed; session 020 override (TL eencinas, implementation gate WARN acknowledged)
Commit audited: `2d69f1c` (clean working tree; implementation in `690a005`)
Date: 2026-12-05 (UTC clock 2026-12-05T02:28Z)
Boot: `node cli/bin/asdd.mjs context context-pack-query-hygiene` exit 0, no `degraded:` line (no boot fallback)

## Gate Decision

**PASSED.** QG-SPEC-03: spec-related tests executed (273). QG-SPEC-04: pass rate 100% (273/273 in the three slice
files; `npm test` 764/764 + 135/135). QG-SPEC-05: MUST requirement coverage 5/5 (+ amendment REQ-008). QG-SPEC-06:
MUST EARS coverage 30/30 (25 slice criteria + 5 `context-pack` REQ-008 amendment criteria; 21 by test, 9 by live
probe or live probe + test as the spec assigns them to QA). QG-SPEC-07: no SHOULD requirements. QG-SPEC-08: spec
coverage 5/5 (100%). QG-SPEC-11: mutation `unconfigured` (INFO). QG-DOM-06: no HIGH domain-placement finding.

## Summary

| Metric | Target | Actual |
|---|---|---|
| `node --test cli/src/harness/context-pack.test.mjs` | 100% pass | 129/129, 8.0 s |
| `node --test cli/src/harness/measure-boot-context.test.mjs` | 100% pass | 109/109, 56.3 s |
| `node --test cli/test/context-pack-boot-scope-guidance.test.mjs` | 100% pass | 35/35 |
| `npm test` (once) | exit 0 | exit 0: 764/764 pass + 135/135 pass, 0 fail, 0 skipped, 0 todo (2 min 07 s) |
| MUST requirement coverage | 100% | 5/5 |
| MUST EARS coverage | 100% | 30/30 |
| Spec coverage (happy + error path) | >= 95% | 5/5 |
| `asdd knowledge trace` (REQ-001..005, `context-pack` REQ-008) | found | all `found: true` |
| `asdd drift --requirements` DRIFT-03/04 | none | none (DRIFT-01 only, branch-wide, see F-5) |
| `asdd mutate --slice … --json` | — | `unconfigured` (INFO) |

## Live probes (QA handoff QA-001..QA-005)

Order: `asdd knowledge sync` (4505 nodes, 4695 chunks) at `2d69f1c`, then the probes; QA-004 repeated after one extra
`asdd knowledge sync`. No live pack printed `degraded:`.

**QA-001 (REQ-001 AC2, REQ-002 AC2)** — `asdd context "design decision ADR <slice>" --budget 8000`, text and JSON; Report
order checked on the kept items, on the dropped ids, and on the full cut order (`--budget 100000000`, verdicts from it):

| Baseline slice | size | dropped | AC2 (>= 7,000) | Report-before-spec violations (kept/dropped/full) |
|---|---|---|---|---|
| context-pack | 7,983 | 66 | PASS | 0/0/0 (5 Report items) |
| mutation-testing | 8,000 | 48 | PASS | 0/0/0 |
| cli-args | 7,996 | 45 | PASS | 0/0/0 |
| telemetry-emitters | 7,995 | 49 | PASS | 0/0/0 |
| platform-contract | 7,999 | 49 | PASS | 0/0/0 |
| kit-hygiene | 7,996 | 51 | PASS | 0/0/0 |
| cost-metrics | 7,998 | 50 | PASS | 0/0/0 |
| tracker-binding | 7,998 | 49 | PASS | 0/0/0 |

Min 7,983 (baseline before the slice: 734–1,659 for 7 of 8). Violation count over the 8 packs = 0. All sizes <= 8,000
(REQ-001 AC3).

**QA-002 (REQ-002 AC3)** — `asdd knowledge sync` in a scratch worktree at `1db2845` (pre-slice code) with the current
`.harness/specs/` copied in, versus the index at `2d69f1c`. Chunks per doc type, both sides identical:
`measurement` 13, `spec-coverage-report` 107, `spec-validation-report` 136, `code-review-report` 8. `git diff 1db2845
2d69f1c -- cli/src/harness/knowledge*.mjs` is empty. Worktree removed.

**QA-003 (REQ-001 AC5, AC4)** — 1 warm-up + 10 runs of `asdd context context-pack`: 639, 639, 639, 647, 647, 642, 651,
656, 647, 632 ms; nearest-rank p95 **656 ms** (<= 3,000). The 10 outputs and the warm-up output are byte-identical (1
distinct output).

**QA-004 (REQ-003 AC3, AC5, AC7; REQ-005 AC1, AC4)**

| Run | exit | match | totals | pack drift line | wall |
|---|---|---|---|---|---|
| `kit measure-boot --check` | 0 | yes | 4,648,148 → 4,356,055, 6.28%, gate PASS | `+781 … 8 packs; not gated` | 6.6 s |
| `--slice context-pack-boot-scope --check` | 0 | yes | 4,821,412 → 3,315,790, 31.23%, gate PASS (0.312278) | `+1570 … 16 packs; not gated` | 12.0 s |
| after extra `knowledge sync`: `--check` | 0 | yes | identical | `+781` | 6.3 s |
| after extra `knowledge sync`: `--slice … --check` | 0 | yes | identical | `+1570` | 12.1 s |

`git diff --exit-code` on both `measurement.md` exits 0; `git status --porcelain` empty after the runs. Each run <= 60 s.

**QA-005 (REQ-004)** — `asdd kit measure-boot <scratchpad>/live-boot-scope.md --slice context-pack-boot-scope` (scratch
path outside the repository): exit 0, stdout `before 5678161 after 3635026 reduction 35.98%`; the written report states
`- Gate: PASS (reduction >= 25%, ratio 0.359823 unrounded)`. Live 35.98% is a **non-official re-measurement**; the
official figures stay **6.28%** (adoption) and **31.23%** (boot-scope). `git status --porcelain -- .harness/specs/`
lists nothing (no new or changed `measurement.md`). REQ-004 AC2 (phase_blocked on FAIL) not triggered.

## Requirement → test map

Test names abbreviated; "cp" = `cli/src/harness/context-pack.test.mjs`, "mb" = `cli/src/harness/measure-boot-context.test.mjs`.

| Criterion | Evidence | Status |
|---|---|---|
| REQ-001 AC1 (= cp REQ-008 AC1) | cp T004 oracle sweep (5 packs × text/JSON × ~200 budgets, asserts a kept-after-dropped case), T004 oversized-then-small, T002 masks; cp TASK-012 sweep | covered |
| REQ-001 AC2 | QA-001 (8/8 >= 7,000) | covered (live) |
| REQ-001 AC3 (REQ-007, REQ-008 AC4) | cp T004 sweeps assert size <= budget unless over budget; T004 "none kept … over budget" | covered |
| REQ-001 AC4 (REQ-010) | cp T004 "two runs byte-identical"; QA-003 (11 identical outputs) | covered |
| REQ-001 AC5 (REQ-011) | QA-003 p95 656 ms | covered (live) |
| REQ-002 AC1 (REQ-008 AC6, Cut order) | cp T006 isReportItem/REPORT_DOC_TYPES; T008 compareQueryItems, query-mode kept/dropped/parents | covered |
| REQ-002 AC2 | QA-001 (0 violations) | covered (live) |
| REQ-002 AC3 | QA-002 (equal counts); cp T006 specItem | covered (live) |
| REQ-002 AC4 | cp T008 "Report item … before a later verdict"; T008 slice-mode byte-identical | covered |
| REQ-003 AC1 | mb T005 commitFs (untracked unpinned paths do not exist), T007 before sets tracked-or-pinned, T012 untracked not counted, F-02 (b) adapted | covered |
| REQ-003 AC2 | mb T001 + T010 + T012 with a throwing `contextRunner` | covered |
| REQ-003 AC3 | mb T001 (match yes, exit 0); QA-004 before/after extra sync | covered |
| REQ-003 AC4 | mb T012 missing Pack line (adoption and boot-scope) → match no, exit 1 | covered |
| REQ-003 AC5 | mb T001 exact sums 4,648,148 / 4,356,055; QA-004 | covered |
| REQ-003 AC6 | mb T012 conflicting Pack lines → match no; adoption TASK-016 mismatch tests | covered |
| REQ-003 AC7 | mb T001 `git diff --exit-code` on the report; TASK-016 snapshot tests (no write); QA-004 | covered |
| REQ-003 AC8 | mb T012 two runs identical totals | covered |
| REQ-003 AC9 | mb T005 no `execSync(` / no `shell: true`, unsafe commit rejected before any git run | covered |
| REQ-004 AC1 | QA-005 (gate PASS, exit 0); mb T010 write path | covered (live) |
| REQ-004 AC2 | QA-005 gate PASS → condition not met; process rule | covered (process) |
| REQ-004 AC3 | this report (figures restated), `git status -- .harness/specs/` empty | covered (process) |
| REQ-005 AC1 | mb T013/T014 drift +N/-N line after `match:`; QA-004 line printed | covered |
| REQ-005 AC2 | mb T013 drift ± leaves gate, match, exitCode equal; T014 exit codes equal | covered |
| REQ-005 AC3 | mb T013 failing 2nd pack / throwing runner → unavailable, named; T014 exit unchanged | covered |
| REQ-005 AC4 | QA-004 6.3–12.1 s per method | covered (live) |
| cp REQ-008 AC2 (dropped between kept) | cp T002 masks, T004 `(+m more)` boundary vs oracle | covered |
| cp REQ-008 AC4 (over budget) | cp T004 none-kept; TASK-012 sweep | covered |
| cp REQ-008 AC5 (decision inputs only) | cp T004 determinism; T006 doc_type does not change render | covered |
| cp REQ-008 AC6 (parent order) | cp T008 parent ids follow the Report rule (text and JSON) | covered |

No `UNCOV-NNN`. Mutation-tool disable comments added by the slice: none.

## Review of tests adapted in DONE slices

| Test | Change | Still pins its original requirement? |
|---|---|---|
| cp `context-pack-stale-owner TASK-002 REQ-005 … budget sweep matches the brute-force largest fitting k …` | reference switched to the Fit-rule oracle; now also asserts `output` equals the oracle | **Yes.** stale-owner REQ-005 (fit counts stale-owner text, size `ceil(bytes/4)` <= budget unless over budget): the per-budget `size <= budget` assertion over the full sweep and the final `stale from` presence are kept; the oracle renders through `renderPack` with the stale owners, so their bytes are counted. Name is stale (F-2). |
| cp `TASK-012 REQ-008 … budget sweep … brute-force reference over every k` and `TASK-012 ADR-005 …` | reference switched to the oracle; dropped ids = unkept mask | **Yes**, for the amended REQ-008 AC1 (1.5.0). The oracle is independent of `fitBudget` (re-renders each visit). |
| mb `context-pack-boot-scope TASK-007 adoption parity` | strips `packs_missing`, `packs_conflicting`, `pack_drift` before deepStrictEqual and pins them to `[]`, `[]`, `{tokens:0,packs:1,degraded:0}` | **Yes.** Every pre-existing field is still compared strictly with the 63f08c8 module; the new fields are pinned, not ignored. |
| mb `context-pack-boot-scope TASK-014 adoption parity` | filters at most one `pack drift:` line, asserted to be the last line | **Yes.** All other lines are deepStrictEqual to the old module; exit codes equal. |
| mb `context-pack-adoption TASK-016 F-02 (b)` | expectation inverted to REQ-003 AC1 (not counted, no note, match no) | Superseded by REQ-003 AC1 by design (tasks TASK-012); now pins the new rule. |
| guidance `context-pack-boot-scope TASK-001 REQ-003 AC1 context-pack.mjs is unchanged since the baseline` | bounded to `63f08c8..4bced8e` | **Yes, historically**: still proves the file did not change during the boot-scope slice; it no longer guards later changes (intended, TL Q-1). Name is stale (F-2). |

## Domain placement

Slice diff code files: `cli/src/harness/context-pack.mjs`, `cli/src/harness/measure-boot-context.mjs` (+ tests). Harness
layer (`domain-layer.project.md`): both import only `node:*` and siblings in `cli/src/harness` — conform. `semgrep
--config .semgrep` on both: 1 result, `no-global-manifest` at `measure-boot-context.mjs:19`, a doc comment from
`774d836` (outside the slice diff, false positive) — INFO. No HIGH finding.

## Findings

| ID | Severity | Finding |
|---|---|---|
| F-1 | LOW | Test-name AC labels do not match requirements 1.0.1 numbering: cp T004 "REQ-001 AC4" asserts over budget (REQ-001 AC3), "REQ-001 AC5" asserts determinism (REQ-001 AC4); cp T008 "REQ-002 AC2" labels unit tests of the live criterion. Traceability noise only; assertions are correct. |
| F-2 | LOW | Stale names on adapted DONE-slice tests: stale-owner TASK-002 ("largest fitting k"), boot-scope TASK-001 guidance ("unchanged since the baseline"). Kept by TL decision; assertions still pin the original requirements. |
| F-3 | LOW | Write mode of `kit measure-boot` prints the gate only in the written report and returns 0 whatever the gate (`measure-boot-context.mjs:1150-1153`, pre-existing). REQ-004 AC2's "exits non-zero" branch cannot fire in write mode; the gate must be read from the report (done in QA-005). |
| F-4 | INFO | `measure-boot-context.test.mjs` file runtime 56.3 s this run (implementation: ~43 s; was ~15 s); individual tests stay under the 60 s per-test timeout. |
| F-5 | INFO | `asdd drift --requirements` reports 159 DRIFT-01 for files changed on the branch versus `main` (origin/main merge, other slices, e.g. `tools/qa-studio/**`); none is a slice file; no DRIFT-03/04. |
| F-6 | INFO | Live pack drift +781 (adoption, 8 packs) and +1,570 (boot-scope, 16 packs): the Fit rule fills packs that were cut short; not gated by design (REQ-005 AC2). |
| F-7 | INFO | QG-SPEC-11: `asdd mutate` status `unconfigured`. |

No `code-review-report.md` exists for this slice (no adjunct findings to carry).

## Handoff

- **handoff → `asdd-knowledge-agent`:** gate PASSED; input this report.
- No CRITICAL/HIGH structural finding → no Refactor handoff. F-1/F-2 may be fixed by renames in a later slice.
