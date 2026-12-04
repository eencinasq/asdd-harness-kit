# Spec Coverage Report: context-pack

**Author:** asdd-qa-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent; node --test, npm test, asdd drift/knowledge trace/check, kit vendor --check, semgrep, codegraph 1.6.2)
**Date:** 2026-11-29
**Requirements version audited:** 1.3.0 (READY). 1.2.0 (REQ-012 AC1/AC2) and 1.3.0 (Definitions "Code file", REQ-008 AC1/AC2/AC4, "Estimated tokens", "Dropped summary") were **not re-validated by the Validation agent**: `spec-validation-report.md` covers 1.1.0 only (see OBS-005).
**Design:** design.md 1.0.0 READY (header still cites requirements 1.1.0; ADR-005 amended inline 2026-11-29: linear scan over every k).
**Tasks:** tasks.md cites REQ-012 AC numbers of 1.1.0 (old AC2..AC5 = AC3..AC6 of 1.2.0). This report and the test names use 1.2.0/1.3.0 numbering.

## Gate Decision
PASSED_WITH_WARNINGS

No BLOCK criterion of QG-SPEC-03..06 applies (tests executed, 100% pass, MUST and EARS coverage 100%). QG-SPEC-08 returns WARN: spec coverage (happy AND error path per requirement) is 11/12 = 91.7% < 95%, because REQ-011 has no error-path test (UNCOV-001). No HIGH domain-placement finding (QG-DOM-06). TL sign-off required (QG-GATE-04).

## Summary
| Metric | Target | Actual | Status |
|--------|--------|--------|--------|
| Spec-related test pass rate | 100% | 100%: `node --test cli/src/harness/context-pack.test.mjs` 108/108 (0 fail, 0 skipped, codegraph 1.6.2); `node --test --test-name-pattern="context-pack TASK-001" cli/src/harness/sync-knowledge.test.mjs` 7/7; TASK-014 p95 verification exit 0 (see OBS-006) | PASS |
| Full suite (`npm test`, binding QG-BIND-01) | exit 0 | exit 0; tests 644, pass 644, fail 0, skipped 0 | PASS |
| MUST requirement coverage | 100% | 12/12 (REQ-001..REQ-012) | PASS |
| EARS criteria coverage (MUST) | 100% | 46/46 | PASS |
| SHOULD requirement coverage | ≥ 95% | none in spec → 100% (QG-SPEC-02) | PASS |
| Spec coverage (happy + error path) | ≥ 95% | 11/12 = 91.7% (REQ-011 no error path) | WARN |
| COULD requirement coverage | INFO | none in spec | INFO |
| Mutation (QG-SPEC-11) | INFO | `Mutation command` unconfigured in quality-gates.project.md → INFO, coverage unchanged | INFO |
| REQ-011 p95 | ≤ 3000 ms | 814 ms (scratch copy, fresh index, verification command exit 0); 975 ms on the working repo with Knowledge stale | PASS |

Other checks run this session: `asdd drift --slice context-pack --requirements` PASS (clean, files 17, compliance 1); `asdd knowledge trace req:context-pack:REQ-001..012` each found with ≥ 1 passing Feature; `asdd kit vendor --check` OK; `asdd check` exit 0.

## Coverage Matrix (requirements 1.3.0)

Test references are `cli/src/harness/context-pack.test.mjs:<line>` unless stated. H = happy path, E = error/edge path.

| REQ | AC | Pinned by | H/E |
|-----|----|-----------|-----|
| REQ-001 | AC1 slice-mode req/ac/spec items | :435, :463 | H |
| | AC2 query-mode hits with score | :478, :503, :534 (no match) | H, E |
| | AC3 excerpt = chunk text | :546; :564 (degraded missing index) | H, E |
| REQ-002 | AC1 Req → Features → files | :602 | H |
| | AC2 dir/glob expansion | :626 | H, E (missing literal) |
| | AC3 absolute / `..` scope path | :645 | E |
| | AC4 file under two Features = one item | :663 | H |
| | AC5 dangling Feature link | :676 | E |
| REQ-003 | AC1 traced-file symbols | :1043, :1136 | H, E |
| | AC2 query-term symbols | :1064, :1083 | H |
| | AC3 `not indexed` | :1096, :1109 | E |
| | AC4 vendored left out + count | :1043, :1162, :1219 | E |
| REQ-004 | AC1 `stale` Feature + files | :1271, :1428 | H, E |
| | AC2 no evidence → label, not stale | :1256, :1428 | E |
| | AC3 Req without Feature → gap | :1636 | E |
| | AC4 missing / 0-symbol code file → gap (1.3.0 "Code file") | :1302, :1460 (`1.3.0 REQ-004 AC4`) | E |
| | AC5 non-owned query symbol → unspecified | :1350, :1363 | H, E |
| REQ-005 | AC1 worst verdict | :1302, :1336, :1530 | H |
| | AC2 `implemented` fallback | :1530, :1555 | H |
| | AC3 Feature roll-up, no file → gap | :1619, :1555 | H, E |
| | AC4 Requirement roll-up | :1555, :1636 | H, E |
| | AC5 AC/spec/symbol inherit | :1636, :1671, :1350, :1336; exactly one verdict :1731, :1715 | H, E |
| REQ-006 | AC1 size = ceil(bytes/4), `estimated tokens` | :1823, :1845, :1854, :1861, :1941, :1987 | H, E (digit boundary, over budget) |
| | AC2 label not `tokens` alone; not from/to cost metrics | goldens :1845/:1854/:1906 pin the exact label; size == ceil(printed bytes/4) asserted across sweeps (:1941, :1987) and fixture end-state unchanged (:2180, :2196) | H |
| REQ-007 | AC1 default 8000 | :176; e2e header `budget 8000` :2180/:2196; sweep :1987 | H |
| | AC2 `--budget <n>` | :187, :1987 | H |
| | AC3 usage errors exit 2 (U1..U8) | :162 (22 parametrized cases), :199 | E |
| | AC4 pack printed → exit 0 | :1987 (over budget), :2180, :2196 (degraded); :2210 (internal error exit 1, never a degraded pack) | H, E |
| REQ-008 | AC1 cut order + longest fitting prefix | :1806, :1987 (brute force every k, text+JSON), :2027, :2072 | H, E |
| | AC2 bounded dropped summary (1.3.0) | :2072 (`1.3.0 REQ-008 AC1 AC2`), :1845, :2059 | H |
| | AC3 `dropped: 0 items` | :1854, :1987 | H |
| | AC4 over budget | :2059, :1861, :1987 | E |
| REQ-009 | AC1 Knowledge missing/stale + files | :329, :343, :358, :373; sync-knowledge.test.mjs TASK-001 (7 tests) | E |
| | AC2 `codegraph missing` | :864 | E |
| | AC3 `not initialized` | :880, :893, :904, :974 | E |
| | AC4 never "no prior art" | :1869, :1845, :1957 | E |
| | AC5 degraded Codegraph → gap, no implemented | :1318, :1715, :1109 | E |
| REQ-010 | AC1 byte-identical text + JSON | :1957, :1372, :2180, :2196 | H, E (degraded) |
| | AC2 no time/duration/pid | :2112 (forbidden `Date`, `hrtime`, `performance.now`, `process.pid`) + determinism reruns | H |
| REQ-011 | AC1 p95 ≤ 3.0 s | TASK-014 verification command (1 warm-up + 10 runs, nearest-rank, exits 1 above 3000 ms) | H only (UNCOV-001) |
| REQ-012 | AC1 end-state unchanged, transient -wal/-shm gone (1.2.0) | :99, :2180, :2196 | H, E |
| | AC2 opens no file for writing (1.2.0) | :2112 (no write APIs), :1162 (open read-only, ≤ 512 bytes) | H |
| | AC3 argv array, no shell | :939, :966 | H |
| | AC4 no network | :2112 (no http/https/net import, no fetch, no env-loader), :939 (no env passed) | H |
| | AC5 repo-relative paths | :754, :1957, e2e `assertStableRuns` | H |
| | AC6 `.env*` never opened | :727, :1197, :1287, :1428 | E |

## Uncovered Requirements
| ID | Requirement | Missing Coverage | Severity |
|----|-------------|------------------|----------|
| UNCOV-001 | REQ-011 (p95 ≤ 3 s) | Error path: no test measures wall time with a degraded source (Knowledge stale, Codegraph missing/not initialized). The only check is the TASK-014 verification command, which requires a non-degraded run. MUST/EARS coverage is complete; this drives QG-SPEC-08 WARN only. Ad-hoc QA measurement (not a test): 975 ms p95 on this repo with Knowledge stale. | MEDIUM |

## Observations
| ID | Finding | Evidence | Severity | Route |
|----|---------|----------|----------|-------|
| OBS-001 | Cross-slice `stale` on this repo. `asdd context context-pack` reports TASK-001/002/003/015 and REQ-003/007/009/012 (and their ACs/sections) `stale`, although each of those four context-pack Features recomputes to its recorded `evidence_hash` (fresh). The `stale` reaches their files through REQ-004 AC1 / design §3.4 step 2 channel 1 from Features of other slices that share the files with old evidence (e.g. cli-args TASK-002 on `cli/src/harness/sync-knowledge.mjs`; agents-spec TASK-005, asdd-p0..p4, intent-intake TASK-004 on `package.json`/`cli/README.md`; platform-contract TASK-001..006 on `cli/registry/contribution-points.json`). The behavior matches REQ-004 AC1 as written ("that Feature and each of its files") and is not an implementation defect. Effects: a fresh slice looks stale; the output does not name which owner made a file stale. | Hash recompute via `scope-lib.mjs` `evidenceHash` over all `.harness/features/*.features.json` this session; live pack reproduced on the working repo and on a scratch copy with a fresh index | MEDIUM | PO/Spec (limit channel 1 or attribute the stale owner, follow-up slice) and squad tracker hygiene for stale DONE-slice Features |
| OBS-002 | AC and spec-section items print an empty parents list while their verdict comes from the parent Requirement(s) (design §3.4 step 5). Not a violation of Definitions "Pack item identity": these items are reached from the Knowledge index match, not traced from a Requirement item, and identity (one item per id) holds. The verdict rule itself is pinned (:1636). A reader cannot see which Requirement gave the verdict. | `context-pack.mjs:72` (parents `[]`), `:679-686` (parentVerdict), `:703` | LOW | Design/PO decision whether to print verdict parents |
| OBS-003 | Design §3.3 says chunks are filtered by `node_id`; the store exposes `node`. Code uses `c.node` and tests read real synced store fixtures, so behavior is verified; the design text is stale. | `.harness/knowledge/chunks.jsonl` line 1 (`"node":`), `context-pack.mjs:82` | LOW | Design agent (text fix) |
| OBS-004 | JSON over-budget edge: over budget is judged on the unflagged k = 0 output; the flagged JSON (`true`) is 1 byte shorter than unflagged (`false`), so at a 4-byte boundary a pack can print `over_budget: true` while its printed size equals the budget. Consistent with REQ-008 AC4 read as "mandatory parts alone exceed"; pinned by the sweep (:1987 asserts `sizes[0] > budget`). | `context-pack.mjs:933-937` | LOW | PO to confirm the reading (no change needed if confirmed) |
| OBS-005 | Spec amendments 1.2.0 and 1.3.0 not re-validated by the Validation agent; design header still cites requirements 1.1.0 (ADR-005 amended inline); tasks.md uses 1.1.0 REQ-012 AC numbers. | requirements.md Changelog; spec-validation-report.md (1.1.0); design.md:7; tasks.md | MEDIUM | TL acknowledgment; Validation re-run on the 1.2.0/1.3.0 delta recommended |
| OBS-006 | REQ-011 is checked by a feature verification command, not by a test in `npm test`. On the working repo its "no degraded line" precondition failed this session (exit 2) because the gitignored Knowledge index was stale: `tasks.md` mtime 19:18:39 is later than the 19:16:33 sync. QA did not sync the repo (outside the QA boundary). On a byte copy in the scratchpad with `asdd knowledge sync` run there, the unchanged verification command exited 0: 789..814 ms, p95 814 ms. On the working repo (Knowledge stale): p95 975 ms. Not counted as a test failure: the precondition is environment state, and the AC's "warm" (one unmeasured run) was met. | commands and outputs in this session | LOW | Coordinator: run `asdd knowledge sync` before the Knowledge phase |
| OBS-007 | REQ-012 AC2/AC4 are pinned by static source assertions plus the read-only open test and end-state snapshots; there is no runtime network probe. That codegraph's own status/files/query/context calls do not use the network rests on the task-planning source read of codegraph 1.6.2. | :2112, :1162, :99; manifest task_planning evidence | LOW | Accept; revisit on codegraph upgrade |
| OBS-008 | Mutation testing unconfigured (`Mutation command: …`). | quality-gates.project.md | INFO | — |

No failing test exists in any file, so QG-SPEC-10 has nothing to exclude.

## Domain Placement Findings
Binding: `Active findings: none` (QG-BIND-05) → domain-layer.md + domain-layer.project.md only, files in the slice diff (QG-DOM-01).

| File | Finding | Severity |
|------|---------|----------|
| `cli/src/harness/context-pack.mjs` | Harness layer; imports only `node:` built-ins and siblings in `cli/src/harness` (`commands`, `knowledge-check`, `knowledge-lib`, `knowledge-query`, `knowledge-store`, `scope-lib`, `validators/paths`); no `.agents` import. No finding. | — |
| `cli/src/harness/knowledge-check.mjs` + vendored copies in `tools/{knowledge,jev-gate,spec-drift}/src/harness/` | Imports `node:fs`, `node:path`, `./knowledge-lib.mjs` only; `asdd kit vendor --check` OK. No finding. | — |
| Boundary gate | `npm test` exit 0; `semgrep --config .semgrep/architecture` on both new files: 0 findings. | — |

## Code Review Notes
No `code-review-report.md` exists for this slice; no adjunct findings to carry.

## Recommendation
PROCEED to Knowledge after TL sign-off of the WARN (QG-GATE-04): UNCOV-001 (REQ-011 error path), OBS-005 (1.2.0/1.3.0 not re-validated), OBS-001 (cross-slice stale reading of REQ-004 AC1). No CRITICAL/HIGH structural finding → no Refactor handoff.
