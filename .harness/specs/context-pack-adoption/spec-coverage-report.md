# Spec Coverage Report: context-pack-adoption

**Author:** asdd-qa-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent; `node cli/bin/asdd.mjs context|knowledge sync|sync|kit measure-boot --check [--json]|mutate|drift|kit vendor --check|check`, `node --test` per file, `npm test`, `semgrep --config .semgrep`, grep/sed; codegraph MCP not used)

Report version: 2 (QA re-run; run 1 kept below as history)
Requirements version: 1.3.2 (READY; Spec session 022, override 025, Validation run 4 PASSED session 023) | Design 1.0.0 (READY) | Tasks 1.0.0 (30/30 `[x]`)
Implementation: session 026 phase_completed (TASK-008 rule 10, TASK-016 F-02 option b)
Commit audited: `2d7484b` plus the uncommitted working-tree changes of sessions 022-026 (`cli/src/harness/measure-boot-context.mjs`, its test, measurement.md, requirements.md, spec-validation-report.md, tracker)
Date: 2026-12-04

## Gate Decision

**PASSED** (run 2). QG-SPEC-03..06: no BLOCK; QG-SPEC-07: no SHOULD (100% by QG-SPEC-02); QG-SPEC-08: spec coverage
6/6 = 100%; QG-DOM-06: no HIGH domain-placement finding; boundary gate `npm test` exit 0. F-01 and F-02 are RESOLVED;
no decision is pending. Scope of run 2: F-01/F-02 resolution, reworded REQ-001 AC6 and REQ-005 AC3, `npm test`,
CON-005 (informational). Coverage of the other ACs is unchanged from run 1 (re-executed, all green).

## Run 2 summary

| Metric | Target | Actual (run 2) |
|---|---|---|
| Spec-related tests | 100% pass | 112/112 in 5 re-run files: measure-boot-context 24/24 (+6 new), run-attribution 23/23, verify-on-stop 13/13, guidance 12/12, context-refs 40/40 |
| Repository suite `npm test` | exit 0 | exit 0: 763 tests, 763 pass, 0 fail, 0 skipped, 0 todo |
| MUST requirement coverage | 100% | 6/6 |
| MUST EARS coverage | 100% | 36/36 |
| Spec coverage (happy + error) | 95% | 6/6 |
| REQ-001 AC8 (in `npm test`) | ≤ 3 s p95, ≤ 8,000 tokens | p95 1,609 ms, 7,694 tokens |
| Requirements drift | no FAIL | PASS, clean, 86 files |

## REQ-006 AC5 re-run (run 2)

Sequence: `node cli/bin/asdd.mjs knowledge sync` (3,472 nodes) → `node cli/bin/asdd.mjs sync` (registry regenerated,
82 slices) → `node cli/bin/asdd.mjs kit measure-boot --check` (print-only; `measurement.md` not written by QA):

| | `measurement.md` (commit `2d7484b`, generated 2026-12-04T12:42:48Z) | QA re-run |
|---|---|---|
| Before sum | 4,648,148 | 4,648,148 |
| After sum | 4,356,055 | 4,356,055 |
| Reduction | 6.28% | 6.28% |
| Gate (after ≤ before) | PASS | PASS |
| Match | | **yes** |

The pinning was exercised live: `.harness/state/registry.json` is 38,623 bytes after this run's `sync`, the Pinned
table records 38,627 bytes, and the totals still match. The 6.28% equals the run-1 QA estimate for F-01 (a).

## Prior findings (run 1) and status

| ID | Severity | Status (run 2) | Evidence |
|---|---|---|---|
| F-01 | MEDIUM | **RESOLVED** (PO/TL "a + c") | requirements 1.3.2: Knowledge `registry.json` and `.harness/specs/*/design.md` are phase inputs (Definitions, Appendix A rule 10, knowledge row (P)); measurement re-run keeps them on both sides: MB "TASK-008 rule 10 knowledge after set keeps registry.json and every design.md of the before set", "rule 10 other profiles still drop registry.json from the after set" (pass); reduction now 6.28%, gate PASS; reduction work moved to `context-pack-boot-scope` (option c). |
| F-02 | MEDIUM | **RESOLVED** (option b) | untracked set files pinned by recorded byte count, tracked files read at the commit: MB "TASK-016 F-02 (b) untracked files rewritten after the report are pinned: match yes", "the Pinned section lists each untracked set file with its byte count", "missing from the Pinned table is read live with a note", "F-02 a tracked file edited in the working tree after the commit does not change the totals" (all pass); live re-run `match: yes` after `sync`. |
| F-03 | LOW | OPEN (unchanged, accepted TL option a) | 3-byte always-loaded headroom (`cli/test/guidance.test.mjs:114-116`); no always-loaded file changed in run 2. |
| F-04 | LOW | OPEN (INFO, intended) | `readUsageSpans` runtime regex; unchanged. |
| F-05 | LOW | OPEN | fallback location (`evidence` / output) still asserted by grep, not by GD TASK-030. |
| F-06 | LOW | OPEN | SubagentStop payload verified on 2.1.283 strings only (ADR-001). |
| OBS-001 | LOW | OPEN | semgrep `arch.no-global-manifest` still fires on the comment at `cli/src/harness/measure-boot-context.mjs:19`; not in the boundary gate. |

## Reworded criteria (requirements 1.3.2)

| AC | New text (summary) | Test(s) | Result |
|---|---|---|---|
| REQ-001 AC6 | query-mode fallback: make the reference reads its profile lists as replaced (AC7), state the cause in its output | GD "TASK-030 13 of 13 profiles ... state the boot step, replaced and kept reads, and the fallback" (query-mode command, `degraded:`, "boot fallback", replaced `structure.md`/`product.md` in shaping + spike blocks and copies) | COVERED (location part: F-05) |
| REQ-005 AC3 | null only for F1…F6 (design §3.3); after the first append a null is correct only for those outcomes | RA TASK-011 F1 (4 forms), F1 > 64 MiB, F2, F3, F4, F6, "never falls back to the single in_progress slice", unknown `HARNESS_SLICE_ID` → null; RA TASK-006 two-slice F5; RA TASK-019 "determinable post-append runs carry their slice and phase (3/3), one null span per F1-F6"; VS TASK-014 F1/F4 null spans | COVERED |

## CON-005 (validation run 4, LOW, informational)

REQ-005 AC3 lists F6 among null outcomes, while `design.md:153` and REQ-005 AC5 allow rule 1 (`HARNESS_SLICE_ID`)
under F6. The implementation follows design/AC5: RA "TASK-011 F6 without a transcript: rule 1 or null" and VS
"TASK-014 Cursor (no transcript) takes the F6 path; HARNESS_SLICE_ID gives env" (both pass). Read literally, AC3
would require null there; QA records this as a spec-text conflict for the next revision (Validation's correction:
"F1…F5 (F6 follows AC5)"), not as a coverage gap. Only the usage-less hook span on Cursor/Devin is affected; SM-1 is
not.

## Domain placement (run 2)

Changed code: `cli/src/harness/measure-boot-context.mjs` imports only `./commands.mjs` and `node:` built-ins (Harness
layer, no outward dependency). No HIGH finding. `asdd mutate` unchanged: `unconfigured` (INFO).

---

## Run 1 (requirements 1.3.1, report version 1, superseded)

### Run 1 gate decision (superseded)

**PASSED** (QG-SPEC-03..06: no BLOCK; QG-SPEC-07: no SHOULD requirement, 100% by QG-SPEC-02; QG-SPEC-08: spec
coverage 6/6 = 100%; QG-DOM-06: no HIGH domain-placement finding; boundary gate `npm test` exit 0).

Open for Tech Lead / PO decision (not a coverage gate input, see Findings): F-01 (Knowledge profile keeps reads that
REQ-001 Definitions class as reference reads; disputed meaning, escalated), F-02 (REQ-006 AC5 re-run `match: no`).

### Summary

| Metric | Target | Actual |
|---|---|---|
| Spec-related tests executed | > 0 (QG-SPEC-03) | 155 tests in 7 slice-related files, all executed |
| Spec-related test pass rate | 100% (QG-SPEC-04) | 155/155 (100%) |
| Repository suite `npm test` | exit 0 | exit 0: 757 tests, 757 pass, 0 fail, 0 skipped, 0 todo |
| MUST requirement coverage | 100% (QG-SPEC-05) | 6/6 (REQ-001..006) |
| MUST EARS criteria coverage | 100% (QG-SPEC-06) | 36/36 ACs (8+4+3+8+8+5) |
| SHOULD coverage | 95% (QG-SPEC-07) | n/a, no SHOULD (100% by QG-SPEC-02) |
| Spec coverage (happy + error path per REQ) | 95% (QG-SPEC-08) | 6/6 = 100% |
| Mutation (QG-SPEC-11) | `pass` when bound | `unconfigured` (INFO; no `Mutation command` bound); 0 disable comments added |
| Requirements drift | no FAIL | `asdd drift --slice context-pack-adoption --requirements`: PASS, clean, 86 files |

Per-file runs (`timeout 300 node --test <file>`, all exit 0): `validators/context-refs.test.mjs` 40/40,
`run-attribution.test.mjs` 23/23, `measure-boot-context.test.mjs` 18/18, `cli/test/context-pack-adoption-guidance.test.mjs`
12/12, `cost-lib.test.mjs` 13/13, `verify-on-stop.test.mjs` 13/13, `telemetry-observe.test.mjs` 36/36.

### Coverage Matrix

Test names are prefixed `context-pack-adoption TASK-NNN`. Files: CR = `cli/src/harness/validators/context-refs.test.mjs`,
RA = `cli/src/harness/run-attribution.test.mjs`, MB = `cli/src/harness/measure-boot-context.test.mjs`,
GD = `cli/test/context-pack-adoption-guidance.test.mjs`, VS = `cli/src/harness/verify-on-stop.test.mjs`,
CL = `cli/src/harness/cost-lib.test.mjs`.

### REQ-001 (MUST) Boot step: COVERED (profile-text level; see F-01, F-05)

| AC | Test(s) | Result |
|---|---|---|
| AC1 slice mode runs `asdd context <slice-id>` first | GD TASK-030 "13 of 13 profiles ... state the boot step" (regex `asdd\S* context <slice-id>` per slice-mode block, src + copy) | pass |
| AC2 query mode `asdd context "<query>"` | GD TASK-030 (query-mode regex, shaping + spike) | pass |
| AC3 no reference reads on a good pack; phase input + write target in full | GD TASK-030 (replaced `structure.md`, `product.md`; "in full" kept-reads clause) | pass; F-01 |
| AC4 Spec/Validation/Design keep `domain-model.md` as gate input | GD TASK-030 "Spec, Validation and Design keep domain-model.md as gate input" | pass |
| AC5 slice-mode fallback, cause in `evidence` | GD TASK-030 (`degraded:` + "boot fallback" asserted); location `evidence` verified by grep in 11/11 profiles, not by the test | pass; F-05 |
| AC6 query-mode fallback in output | GD TASK-030; location ("tracker output", "findings report") verified by grep only | pass; F-05 |
| AC7 13 of 13 profiles + `.agents/agents` copies | GD TASK-030 (`checked.length === 13`, byte-identical copies), GD TASK-025 copies | pass |
| AC8 ≤ 3 s p95, ≤ 8,000 tokens | GD TASK-030 AC8 (1 warm-up + 10 runs, fresh index) | pass: p95 992 ms / 1,817 ms (standalone / in `npm test`), 7,649 tokens |

### REQ-002 (MUST) Knowledge steering: COVERED

| AC | Test(s) | Result |
|---|---|---|
| AC1 one rule, Knowledge index + codegraph, `asdd context` first | GD TASK-007 "exactly one rule naming asdd context first" | pass |
| AC2 KNO-07 by `sync --check`, no `generated_at` | GD TASK-007 "KNO-07 defines staleness by asdd knowledge sync --check" | pass |
| AC3 "slice bundle", never "context pack" (knowledge.md incl. Queries row, KNO-03; spec + implementation profiles) | GD TASK-007 "slice bundle, never context pack" | pass |
| AC4 copies identical | GD TASK-007 "installed copies match their cli sources byte for byte" | pass |

### REQ-003 (MUST) `context_refs`: COVERED

| AC | Test(s) | Result |
|---|---|---|
| AC1 non-empty array on `phase_completed` | GD TASK-025 (11 profiles: rule names `phase_completed`); enforcement CR TASK-009 (missing/empty refs finding) | pass |
| AC2 ids only, never `chunk:`/`sym:`/text | GD TASK-025 (allowed + forbidden prefixes, `never \`chunk:\``); CR TASK-013 prefix findings; CR TASK-009/013 no echo of session content | pass |
| AC3 11 slice-mode instruct; 2 query-mode none | GD TASK-025 (11 carry rule; 2 query-mode do not mention `context_refs`) | pass |

### REQ-004 (MUST) `asdd check` validator: COVERED

| AC | Test(s) | Result |
|---|---|---|
| AC1 one finding per in-scope session w/o refs, every writer | CR TASK-009 severity info/warn/fail "one ... per in-scope session", "exactly at the cutover is in scope" | pass |
| AC2 prefix finding; unresolved-id finding while index exists | CR TASK-013 (prefix at 3 severities, "one finding per prefixed id absent from the index", all allowed prefixes resolving → none) | pass |
| AC3 configured severity info/warn/fail | CR TASK-009 + TASK-013 at each severity; CR TASK-017 fail exits 1 | pass |
| AC4 absent → WARN; invalid → WARN + one WARN naming it | CR TASK-009 "absent severity defaults to WARN", "invalid severity warns once" | pass |
| AC5 no index + cutover → one INFO | CR TASK-013 index absent / unreadable; CR TASK-004 INFO channel (exit code unchanged) | pass |
| AC6 closed slice / pre-cutover → nothing | CR TASK-009 "closed slices and pre-cutover sessions are exempt" | pass |
| AC7 no cutover → no per-session finding | CR TASK-009 "missing cutover", "missing project.json" | pass |
| AC8 ≤ 1 s p95 added | CR TASK-020 (1 warm-up + 10 runs on this repo) | pass (implementation reported p95 8 ms) |

ADR-004 override waiver: CR TASK-017 (11 tests, positive and 9 negative cases).

### REQ-005 (MUST) Usage attribution: COVERED

| AC | Test(s) | Result |
|---|---|---|
| AC1 Stop main session: cumulative usage, slice/phase after first append | VS TASK-014 "Stop over the Write-append transcript ... bound to slice a, phase design"; RA TASK-006 (write/heredoc/subagent bound, cat-read/foreign-prefix/no-append not-bound, two-slice F5) | pass |
| AC2 sub-agent run | VS TASK-018 "SubagentStop ... subagent-usage span bound to slice b, phase spec"; contract test with the 2.1.283 fixture; CL TASK-005 agent_id in usage | pass (ADR-001: payload verified on binary strings only, F-06) |
| AC3 undeterminable → null, never guessed | RA TASK-011 "never falls back to the single in_progress slice", HARNESS_SLICE_ID unknown → null, F1-F6 | pass |
| AC4 main session excludes sub-agent usage | VS TASK-018 "AC4: a Stop over the main transcript counts only that transcript"; CL TASK-005 "separate runs, no double count" | pass |
| AC5 non-usage host: hook span without usage | VS TASK-014 "Cursor (no transcript) takes the F6 path"; VS cost-metrics REQ-001 "other runtimes do not" | pass |
| AC6 fail-open | VS TASK-014 "throwing or missing attributeRun keeps the payload and exit, span null with F4"; unreadable transcript F1; VS TASK-018 unreadable agent transcript → span without usage | pass |
| AC7 no transcript path / prompt / absolute path | VS TASK-014 (`doesNotMatch` transcript path, session path, tool input); VS TASK-018 (`.jsonl`, `subagents`, prompt `"go"`) | pass |
| AC8 AC8 measurement on fixture | RA TASK-019 "determinable post-append runs carry their slice and phase (3/3), one null span per F1-F6" | pass (100%, hand-computed fixture) |

Post-ship SM-1..SM-3: not QA-gated (requirements "Post-ship success metrics"); not evaluated.

### REQ-006 (MUST) Boot-context measurement: COVERED (re-run recorded, see F-02, F-03)

| AC | Test(s) / evidence | Result |
|---|---|---|
| AC1 tool writes `measurement.md` (file lists, tokens, commit) | MB TASK-008 (Appendix A before set qa/lite, 8×11 exports), TASK-012 (88 pairs, ceil(bytes/4), budget 8000, report write), TASK-016 default mode | pass |
| AC2 reduction recorded; pass only when after ≤ before | MB TASK-012 sums/label; TASK-016 gate in `--check`; QA re-run below | pass: gate PASS on both runs |
| AC3 profiles with after > before listed | MB TASK-012 report; QA re-run: 22 regressions listed (domain, qa, refactor) | pass |
| AC4 pre-adoption snapshot + `by_phase` "reported, not gated" | MB TASK-012 "label"; TASK-016 "--check ignores by_phase and generated-at differences" | pass; not used in this gate |
| AC5 QA re-runs and records match | MB TASK-016 (match yes / no / n/a); QA re-run below | recorded: `match: no` (F-02) |

**QA re-run (REQ-006 AC5).** `node cli/bin/asdd.mjs knowledge sync` (exit 0, 3,464 nodes) then
`node cli/bin/asdd.mjs kit measure-boot --check` (print-only, exit 1 because of `match: no`; `measurement.md` not
written):

| | `measurement.md` (commit `774d836`) | QA re-run (commit `2d7484b`) |
|---|---|---|
| Before sum | 4,647,980 | 4,647,812 |
| After sum | 3,749,364 | 3,749,364 (identical) |
| Reduction | 19.33% | 19.33% |
| Gate (after ≤ before) | PASS | PASS |
| Pairs after > before | 22 | 22 |
| Match | | **no** |

Cause, verified per pair (`--json`): all 56 pairs whose before set holds `.harness/state/registry.json` differ by
exactly 3 tokens (9,654 → 9,651), 56 × 3 = 168. `registry.json` is gitignored (`.gitignore:21`) and regenerated by
`asdd sync`, so the before set is not pinned by the commit. No other file differs; the after sum matches exactly. The
commits also differ (`774d836` → `2d7484b` changes no profile or measured spec file: `.claude/settings.json`,
PROGRESS, the tracker, tasks.md, measurement.md, session 020, the installer, `install.sh`).

### Uncovered Detail

None. No `UNCOV-NNN`: every MUST requirement and EARS criterion has at least one executed, passing test asserting its
observable result.

### Findings

| ID | Severity | Item | Detail | Route |
|---|---|---|---|---|
| F-01 | MEDIUM (escalated: disputed meaning) | Implementation deviation (1), REQ-001 AC3 | `cli/agents/asdd-knowledge-agent.md:61` keeps `registry.json` and, via its Inputs table (`:102`, `:104`), every slice's `design.md`. REQ-001 Definitions class both as reference reads (other slices' spec files, `registry.json`), so for the Knowledge profile AC3 holds only if they count as its phase input, which the Definition limits to `.harness/specs/<slice-id>/`. GD TASK-030 checks only `structure.md`/`product.md`, so it does not detect this. Consequence for REQ-006: the measurement after set for the Knowledge profile drops these reads (design §3.1 skip list), so it measures a profile that is not the shipped one. QA recomputation with the shipped Knowledge reads: after ≈ 4,356,007 (+606,643), reduction ≈ 6.28%; the no-regression gate still PASSES. | TL/PO decision (see below) |
| F-02 | MEDIUM | REQ-006 AC5 / deviation (3) | `--check` reports `match: no` after any `asdd sync`: the before set reads the gitignored, regenerated `registry.json` from the working tree, so the totals are not reproducible on a commit. Implementation's index-freshness note is necessary but not sufficient. | Implementation / Refactor (pin or exclude generated state), TL |
| F-03 | LOW | Deviation (2), always-loaded budget | `context_refs` is documented in `cli/steering/knowledge.md` (TL option a, recorded tasks.md line 35); GD TASK-025 pins it. Always-loaded steering has 3 bytes of headroom under the kit-hygiene REQ-013 cap (`cli/test/guidance.test.mjs:114-116`, `size < 36627`); any next edit to an always-loaded file fails `npm test`. Accepted by TL; reported as a risk. | TL (next slice touching always-loaded steering) |
| F-04 | LOW | Deviation (4), `readUsageSpans` | Non-usage lines still yield `{runtime}` via a regex (CL TASK-010 "lines without "usage":{ are not parsed but still report their runtime"). Pinned by a test, behavior intended (unknown-runtime reporting kept); no REQ violated. | none (INFO-level) |
| F-05 | LOW | Test strength, REQ-001 AC5/AC6 | GD TASK-030 asserts "boot fallback" and `degraded:` but not where the cause is stated (`evidence`, not `concerns`; tracker output; findings report). All 13 profiles state the right place (grep, this run). Profile-text coverage is the deliverable; runtime agent behavior (AC1-AC6) is not machine-testable here. | Implementation (optional test tightening) |
| F-06 | LOW | REQ-005 AC2 / TASK-015 | SubagentStop payload fields (`agent_id`, `agent_transcript_path`, `hook_event_name`) are verified only against Claude Code 2.1.283 binary strings via a fixture contract test (ADR-001). TASK-015 (installer + `.claude/settings.json` SubagentStop entry, `install.sh` assertion RED→GREEN) done by the main session with the user's permission; `install.sh` runs in `npm test` (pass). A live SubagentStop run is not part of this gate. | Post-ship SM-1 |
| OBS-001 | LOW | Domain placement / Semgrep | `semgrep --config .semgrep` on the slice's changed `cli/src` files reports `arch.no-global-manifest` (ERROR) at `cli/src/harness/measure-boot-context.mjs:19`: a JSDoc comment containing the backticked string `.harness/state/manifest.json` matches the rule's `pattern-regex`. A false positive (comment, no file access). Semgrep is not part of the binding's boundary gate (`npm test`, quality-gates.project.md:68) nor of `.github/workflows`; `asdd drift` reports clean. Not HIGH under QG-DOM-03/04. | Refactor (reword the comment) |
| INFO | INFO | QG-SPEC-11 | `asdd mutate --slice context-pack-adoption --json`: `unconfigured`; 8 files listed; no mutation-tool disable comments added. | none |

Domain placement (binding `domain-layer.project.md`): imports of the slice's changed harness files stay inside
`cli/src/harness` (`measure-boot-context.mjs` → `./commands.mjs`; `verify-on-stop.mjs` lazy `./run-attribution.mjs`,
`./cost-lib.mjs`, `./telemetry-lib.mjs`; `context-refs.mjs`, `run-attribution.mjs`, `cost-lib.mjs` node built-ins only);
`cli/src/install/runtimes.mjs` imports Installer and Shared only; `asdd kit vendor --check` OK. No HIGH finding.

Defect review adjunct: no `code-review-report.md` exists for this slice; nothing carried.

### Decision Needed (F-01)

- **Context:** REQ-001 AC3 forbids reference reads after a good pack; the Knowledge agent's mandatory inputs are
  cross-slice (`registry.json`, other slices' `design.md`), which the Definitions class as reference reads.
- **Options:** (a) accept the profile as is and amend requirements (1.3.2) to name the Knowledge agent's cross-slice
  inputs as phase inputs, and re-run the measurement with the shipped Knowledge reads (≈ 6.28%, gate PASS);
  (b) change the Knowledge profile to use the pack/`asdd knowledge` for those inputs (Implementation rework, REQ-001
  re-test); (c) hand to `context-pack-boot-scope`, which owns widening what the pack replaces.
- **Recommendation:** (a) now plus (c) for the reduction; it keeps the Knowledge agent working and makes
  `measurement.md` describe the shipped profiles (REQ-006 AC1 "on the shipped profiles").
- **Decision Needed:** Tech Lead / PO choose (a), (b) or (c) before Knowledge closes the slice.

### Handoff

- **→ asdd-knowledge-agent:** gate PASSED; pass this report. F-01 decision outstanding.
- **→ asdd-refactor-agent (optional):** F-02 (generated state in the before set), OBS-001 (comment wording). No
  CRITICAL/HIGH structural finding.
