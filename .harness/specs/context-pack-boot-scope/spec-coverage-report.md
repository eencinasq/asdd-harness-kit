# Spec Coverage Report: context-pack-boot-scope

**Author:** asdd-qa-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent; `node cli/bin/asdd.mjs context|knowledge sync [--check]|knowledge trace|knowledge search|kit measure-boot [--slice] --check|kit agents-lint|kit self --check|kit vendor --check|mutate --json|drift --requirements|sync|check`, `npm test` (once), `node --test` per spec file, `semgrep --config .semgrep/architecture`, git diff/show, grep/cmp; scratch probes: two-pack timer, 63f08c8 module adoption check; codegraph not used)

Report version: 2 (QA re-run scoped to UNCOV-001..003; run 1 kept below as history)
Requirements version: 1.0.1 (READY) | Design 1.0.0 (READY) | Tasks 1.1.0 (16/16 `[x]`, tracker 16/16 `passing`)
Implementation: session 014 phase_completed, session 015 override (TL eencinas: TASK-015 gate PASS 31.23%, `match: no` known limitation); QA run 1 session 016 BLOCKED; fix checkpoint session 017 (TL option a)
Commit audited: `9f03a04` plus the uncommitted fix (`measure-boot-context.mjs`, its test, `context-pack-boot-scope-guidance.test.mjs`), `measurement.md` (unchanged, 31.23%), tracker, tasks.md, sessions 014-017
Date: 2026-12-04
Boot: `node cli/bin/asdd.mjs context context-pack-boot-scope` exit 0, no `degraded:` line (no boot fallback)

## Gate Decision

**PASSED** (run 2). QG-SPEC-03..06: no BLOCK — MUST requirement coverage 5/5 and MUST EARS coverage 22/22 (21 by
test, REQ-003 AC2 by TL waiver); spec-related tests 100/100 in the re-run files, `npm test` 839/839. QG-SPEC-07: no
SHOULD (100% by QG-SPEC-02). QG-SPEC-08: spec coverage 5/5. QG-DOM-06: no HIGH domain-placement finding. KL-001
(slice `--check` `match: no`) stays TL-accepted (session 015) and is owned by `context-pack-query-hygiene`; it is not
a gate criterion of `QG-SPEC-*`.

## Run 2 summary

| Metric | Target | Actual (run 2) |
|---|---|---|
| Repository suite `npm test` | exit 0 | exit 0: 839 tests, 839 pass, 0 fail, 0 skipped, 0 todo |
| Spec-related tests (re-run, sequential, `--test-timeout=60000`) | 100% pass | `cli/test/context-pack-boot-scope-guidance.test.mjs` 35/35; `cli/src/harness/measure-boot-context.test.mjs` 65/65 |
| MUST requirement coverage | 100% | 5/5 |
| MUST EARS coverage | 100% | 22/22 (REQ-003 AC2 waived by TL) |
| Spec coverage (happy + error path) | 95% | 5/5 |
| Probes QA-001..QA-004 | — | unchanged from run 1 (code change touches only the no-report `--check` path) |

## Prior findings (run 1 → run 2)

| ID | Severity | Run 1 | Run 2 status | Evidence |
|---|---|---|---|---|
| UNCOV-001 | HIGH | REQ-005 AC5: `--slice --check` exited 0 with no report | **RESOLVED** | `measure-boot-context.mjs:929-937` (`requireReport`; exit 1 when `--slice` and no report), CLI wiring `:971` (`requireReport: values.slice !== undefined`); tests `measure-boot-context.test.mjs:942-970` (gate PASS + no report + `requireReport` → exit 1; adoption reading C2 without `requireReport` still exit 0; matching report → exit 0) and the following TASK-014 CLI test "`--slice --check` without a report exits 1"; probe `kit measure-boot --slice context-pack-boot-scope --check <scratch>/no-such-report-2.md` → gate PASS (ratio 0.324110), `match: n/a (no measurement.md)`, **exit 1** |
| UNCOV-002 | LOW | REQ-001 AC2 grep asserted on 7 profiles only | **RESOLVED** | `context-pack-boot-scope-guidance.test.mjs:99-113`: regex of the AC2 grep over every `cli/agents/*.md` (≥ 15 files), with a non-vacuity control (matches the `63f08c8` design profile) |
| UNCOV-003 | LOW | REQ-003 AC2 process rule, no test possible | **WAIVED (TL eencinas)** | tasks.md "QA follow-up (2026-12-04, TL option a)"; checkpoint session 017; trigger still never occurred (QA-002 diff empty) |
| KL-001 | MEDIUM (TL-accepted) | slice `--check` `match: no` | open, accepted | follow-up `context-pack-query-hygiene` |
| KL-002 | INFO | adoption `--check` `match: no`, identical with `63f08c8` module | open, known limitation | same follow-up |
| OBS-001 | LOW | 17 DRIFT-01 on run-attribution fixtures (`774d836`) | open, not this slice | — |
| OBS-002 | LOW | semgrep `arch.no-global-manifest` on a pre-existing comment | open, not this slice | — |

Note: the fix deviates from `design.md:264` ("match `n/a` → 0") for `--slice` mode only; requirements take precedence
(Tier 1). The Knowledge agent may record the design delta; no design edit is required by this gate.

## Handoff (run 2)

PASSED → `asdd-knowledge-agent` with this report. No CRITICAL/HIGH structural finding for Refactor.

---

# Run 1 (history)

## Run 1 gate decision

**BLOCKED.** QG-SPEC-05 (MUST requirement coverage 2/5 < 100%) and QG-SPEC-06 (MUST EARS coverage 19/22 < 100%)
return BLOCK. QG-SPEC-03/04 do not apply (spec tests executed; 836/836 pass). No HIGH domain-placement finding
(QG-DOM-06). The deciding gap is UNCOV-001 (HIGH): REQ-005 AC5 says `--check` "shall exit 0 only when the report
exists"; the implementation exits 0 with no report (`match: n/a`), and a test asserts that opposite behavior. The
implementation follows design.md:264 (`--check` gate PASS and match `yes`/`n/a` → 0), which contradicts the
requirement (Tier 1 wins). UNCOV-002 and UNCOV-003 are LOW and can be closed by a test or a TL waiver.

## Summary

| Metric | Target | Actual |
|---|---|---|
| Repository suite `npm test` | exit 0 | exit 0: 836 tests, 836 pass, 0 fail, 0 skipped, 0 todo (+ shell harness scripts green) |
| Spec-related tests | 100% pass | 155/155: context-pack-boot-scope-guidance 34/34, measure-boot-context 63/63 (60 slice-tagged lines), guidance 10/10, agents-lint 13/13, registry 35/35 |
| MUST requirement coverage | 100% | 2/5 (REQ-002, REQ-004 fully; REQ-001, REQ-003, REQ-005 have an uncovered criterion) |
| MUST EARS coverage | 100% | 19/22 |
| SHOULD coverage | 95% | n/a (no SHOULD; 100% by QG-SPEC-02) |
| Spec coverage (happy + error path) | 95% | 5/5 REQs have happy and error-path tests (error paths: exit 2 guards, Appendix A drift, gate FAIL, mismatch, whole-dir row absence) |
| Mutation (QG-SPEC-11) | bound → pass | `unconfigured` (INFO; 1 file `cli/src/harness/measure-boot-context.mjs`); no disable comments added |
| Requirements drift (DRIFT-03/04) | none | none; 17 DRIFT-01 FAILs are OBS-001 (not this slice) |
| NFR-001 (QA-001) two-pack boot p95 | ≤ 3,000 ms | 1,696 ms |

## Requirement → test map

| REQ / AC | Test(s) (file:line) or probe | Status |
|---|---|---|
| REQ-001 AC1 tag-scoped row, no whole-dir row (7 profiles) | `cli/test/context-pack-boot-scope-guidance.test.mjs:100-123` (TASK-003/004/005 rows, no whole-dir row, only the row changed vs `63f08c8`), `:132-136` (Knowledge); Appendix A rows `measure-boot-context.test.mjs:505-564` | Covered |
| REQ-001 AC2 `grep -n '\| \`.harness/steering/\` *\|' cli/agents/*.md` prints nothing | test asserts it for the 7 changed profiles only (`:58-61,107,135`); probe: grep over all 15 files exit 1, no line | **UNCOV-002** (partial) |
| REQ-001 AC3 domain-model kept (Spec/Validation/Design gate input, Domain write target) | Validation/Design/Domain: `:110-115` (file equals baseline with only the row replaced); Spec: `:86-97` (Boot step equals baseline, which names domain-model.md as gate input) | Covered |
| REQ-001 AC4 Discovery/Lite/Spec/QA rows and Boot step unchanged | `:86-97`; probe `git diff --stat 63f08c8` lists none of the 4 | Covered |
| REQ-002 AC1 two packs in order, own design.md + manifest.json | `:138-147`, `:149-157` | Covered |
| REQ-002 AC2 no registry/other designs; on-demand by `spec:<id>:design` | `:138-147` (`spec:<other-slice-id>:design`), `:163-180` (Inputs: on-demand/fallback row) | Covered (profile text; runtime compliance not statically testable, INFO) |
| REQ-002 AC3 fallback reads + "boot fallback" evidence | `:149-157` | Covered (profile text) |
| REQ-002 AC4 not Mandatory; no "still read `registry.json`" | `:159-161`, `:163-180` | Covered |
| REQ-002 AC5 accepted risk + mitigation | `:149-157` (`accepted risk`, `cross-slice conflict`) | Covered |
| REQ-003 AC1 `git diff 63f08c8..HEAD -- context-pack.mjs` empty | `:64-68`; probe QA-002 (0 bytes HEAD and working tree) | Covered |
| REQ-003 AC2 pack addition → `phase_blocked` to Spec agent | no test (process obligation); evidence: trigger never occurred (AC1 diff empty; the only `phase_blocked` of implementation, session 011, concerns the adoption `--check`, not a pack addition) | **UNCOV-003** |
| REQ-004 AC1 boot step / replaced / kept / fallback; cmp copies | `:47-56` `assertCopies` (cmp + `.claude`/`.cursor` renders) per changed profile; `:110-115` pins the 6 profiles' unchanged Boot step; Knowledge `:138-157`; probe cmp 15/15 identical | Covered |
| REQ-004 AC2 `kit agents-lint` exit 0 | `cli/test/agents-lint.test.mjs:50`; probe exit 0 (15 agents) | Covered |
| REQ-004 AC3 `guidance.test.mjs` passes (byte cap, no-cutoff) | `cli/test/guidance.test.mjs` 10/10, registered in `npm test` (TASK-009) | Covered |
| REQ-004 AC4 AGENTS.md and always files ≤ size at `63f08c8` | `:70-84` | Covered |
| REQ-005 AC1 88 pairs, pinned before set, report content | `measure-boot-context.test.mjs:715-806` (TASK-008), `:865-919` (TASK-012); report has 88 pairs at `9f03a04` | Covered |
| REQ-005 AC2 whole-dir after set = Appendix A row | `:726-743`, `:763-768` | Covered |
| REQ-005 AC3 Knowledge drops registry/other designs, adds query pack | `:745-761`, `:808-845` | Covered |
| REQ-005 AC4 total reduction + labelled increases | `:865-919` | Covered |
| REQ-005 AC5 exit 0 only when report exists, ratio ≥ 0.25, match | gate and mismatch: `:921-975`, `:612-624`, `:271` (adoption mismatch path, same `checkMeasurement`); **"report exists" clause: contradicted** — `:942-958` asserts exit 0 with no report | **UNCOV-001** |
| REQ-005 AC6 no `--slice` keeps adoption method/gate/report | parity with the `63f08c8` module `:661-713`, `:1130-1160`; `:987`; probe QA-004 below | Covered (live `match: no` is KL-002) |
| REQ-005 AC7 unknown slice / pack failure / `degraded:` → exit 2, no report | `:1010-1050`, `:1052-1068`, `:847-860`, `:778-806`; probe `--slice no-such-slice --check` exit 2 | Covered |

## Uncovered Detail

| ID | Severity | REQ / AC | Missing | Evidence | Owner |
|---|---|---|---|---|---|
| UNCOV-001 | HIGH | REQ-005 AC5 (MUST) | Behavior and test for "exit 0 only when the report exists": `--check` with no report must exit 1 | `cli/src/harness/measure-boot-context.mjs:934-935` (`match` `n/a` → exit 0 on PASS); `measure-boot-context.test.mjs:942-958` asserts `exitCode 0` with no report; probe: `kit measure-boot --slice context-pack-boot-scope --check <scratch>/no-such-report.md` → `match: n/a (no measurement.md)`, exit 0. Source of the deviation: design.md:264 (inherited adoption "Reading C2"). | Implementation (or Spec, if the TL amends AC5) |
| UNCOV-002 | LOW | REQ-001 AC2 (MUST) | A test that runs the AC2 grep over every `cli/agents/*.md` (today only the 7 changed profiles are asserted) | probe grep exit 1, no line (all 15 files) | Implementation |
| UNCOV-003 | LOW | REQ-003 AC2 (MUST) | Process obligation with no test possible; trigger did not occur | see map | TL (waiver) |

## Probe results (tasks.md 1.1.0 QA handoff)

`node cli/bin/asdd.mjs knowledge sync` (3,532 nodes, 8,202 edges) then `knowledge sync --check` exit 0 before every
`--check`.

| Probe | Command | Result |
|---|---|---|
| QA-001 (NFR-001) | 1 warm-up + 10 samples of `asdd context context-pack-boot-scope` then `asdd context "design decision ADR context-pack-boot-scope"` | PASS: series ms 1696, 1664, 1680, 1673, 1649, 1647, 1643, 1665, 1642, 1649 (warm-up 1678); p95 = sorted[9] = 1,696 ms ≤ 3,000; median 1,649; exit 0/0, no `degraded:`; estimated tokens 7,861 and 7,665 (≤ 8,000 per pack) |
| QA-002 (REQ-003 AC1) | `git diff 63f08c8..HEAD -- cli/src/harness/context-pack.mjs` | PASS: empty (working tree also empty) |
| QA-003 (REQ-005 AC5) | `kit measure-boot --slice context-pack-boot-scope --check` | exit 1: before 4,821,412, after 3,262,981, reduction 32.32%, gate PASS (ratio 0.323231), `match: no` (report: after 3,315,790, 31.23%). TL-accepted known limitation (KL-001) |
| QA-003 (REQ-005 AC6) / QA-004 | `kit measure-boot --check` (adoption) | exit 1: before 4,725,948, after 4,434,218, 6.17%, gate PASS, `match: no` (report at `2d7484b`: 4,648,148 / 4,356,055). The `63f08c8` module run on the same tree (scratch import, same root) returns identical numbers and `match: no` → caused by working-tree globs / live pack growth, not this slice (KL-002, known limitation, not a FAIL) |
| AC7 probe | `kit measure-boot --slice no-such-slice --check` | exit 2 |
| AC5 probe | `--slice context-pack-boot-scope --check <nonexistent path>` | exit 0, `match: n/a` → UNCOV-001 |

## Findings

| ID | Severity | Finding | Route |
|---|---|---|---|
| UNCOV-001 | HIGH | See Uncovered Detail | redirect → asdd-implementation-agent, or TL spec amendment |
| UNCOV-002 | LOW | See Uncovered Detail | asdd-implementation-agent |
| UNCOV-003 | LOW | See Uncovered Detail | TL waiver |
| KL-001 | MEDIUM (TL-accepted, session 015) | The slice's own `--check` exits 1 on `match: no` (live 32.32% vs recorded 31.23%); the ≥ 25% gate holds in both | follow-up slice `context-pack-query-hygiene` |
| KL-002 | INFO | Adoption live `--check` `match: no`, identical with the `63f08c8` module | follow-up (b) / `context-pack-query-hygiene` |
| OBS-001 | LOW | `drift --requirements` exit 1: 17 DRIFT-01 on `cli/test/fixtures/run-attribution/transcripts/*` (last changed in `774d836`, context-pack-adoption; `git diff 63f08c8` empty for them); no DRIFT-03/04 | not this slice; main session |
| OBS-002 | LOW | `semgrep .semgrep/architecture` flags `arch.no-global-manifest` at `measure-boot-context.mjs:19` (a doc comment), line identical at `63f08c8` | not this slice |
| INFO-001 | INFO | `asdd mutate` `unconfigured` (QG-SPEC-11 INFO) | — |
| INFO-002 | INFO | REQ-002 AC2/AC3 runtime agent compliance is pinned at profile-text level only (planned uncertainty of TASK-006) | — |

## Domain placement

Slice diff code: `cli/src/harness/measure-boot-context.mjs` (Harness layer) imports only `node:*` and `./commands.mjs`
(sibling) — conforms to the binding (Harness depends on nothing outside itself); `kit vendor --check` OK; no
`.agents` import. Profiles, rendered copies, registry and README are guidance/registry files. No HIGH finding.

## Defect review (adjunct)

No `code-review-report.md` for this slice; nothing carried.

## Handoff

BLOCKED → redirect to `asdd-implementation-agent` for UNCOV-001 (and UNCOV-002), unless the TL decides AC5 should
follow design.md:264 — then a Spec amendment of REQ-005 AC5 (and Validation) precedes a QA re-run. UNCOV-003 needs a
TL waiver or an accepted "not testable" ruling.
