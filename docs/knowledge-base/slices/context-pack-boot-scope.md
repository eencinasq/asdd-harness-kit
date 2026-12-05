# Slice notes: context-pack-boot-scope — tag-scoped steering, Knowledge two-pack boot, measure-boot `--slice`

**Author:** asdd-knowledge-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent; `asdd context` (slice + query pack), `asdd learn`, `asdd knowledge status|trace`, `asdd sync`, `asdd check`, grep/sed/awk reads of the working tree)
**Date:** 2026-12-05
**Phase:** knowledge (after QA session 018, PASSED, spec-coverage-report.md version 2)

Inputs: requirements.md 1.0.1, design.md 1.0.0 (ADR-001..006), tasks.md 1.1.0, measurement.md (commit 9f03a04),
spec-coverage-report.md v2, sessions 001–018, `docs/agent-failure-log.md` (1 entry for this slice, signature
`design:adoption-check-live-inputs-not-reproducible`), `docs/dissent-log.md` (no entry for this slice), `asdd learn`
(64 patterns), SP-014..SP-019, `.harness/specs/context-pack-query-hygiene/intent.md`.

## Outcome

- **Tag-scoped steering (REQ-001, PO Q2: `AGENTS.md` INIT step 4 wins).** 7 whole-dir profiles (validation, domain,
  design, task-planning, implementation, refactor, knowledge) now load `inclusion: always` files, `inclusion: auto`
  files tagged with their phase, and the steering files named in the profile. They no longer load the whole
  `.harness/steering/` directory. The per-profile sets are listed in measurement.md "Tag-scoped steering sets". The tool
  derives them from front matter and exits 2 when they drift from Appendix A (design ADR-004). A test runs the REQ-001
  AC2 grep over every `cli/agents/*.md` (QA UNCOV-002, guidance test :99-113).
- **Knowledge two-pack boot (REQ-002).** The Knowledge agent boots from `asdd context <slice-id>` plus
  `asdd context "design decision ADR <slice-id>"`. It reads another slice's `design.md` only when a Pack item id is
  `spec:<slice>:design[#…]`. It reads `registry.json` and every `design.md` only on boot fallback. This **reverses
  context-pack-adoption Appendix A rule 10** (PO Q3; see the back pointer in
  `docs/knowledge-base/slices/context-pack-adoption.md:59`). Accepted risk: a cross-slice conflict that only a full read
  of another design would show can be missed. The on-demand read is the mitigation.
- **`asdd kit measure-boot --slice <id>` (REQ-005).** `MEASURE_METHODS` is keyed by slice id, and adoption is the
  default entry (ADR-001). The boot-scope gate is `BOOT_SCOPE_MIN_REDUCTION = 0.25`, an unrounded Kit verification
  threshold (ADR-002, PO Q-V3). `--slice` mode exits 2 on a `degraded:` line, an unknown slice, or Appendix A drift. In
  `--check`, it exits 1 when the report is missing (`requireReport`, `cli/src/harness/measure-boot-context.mjs:937,971`).
- **Adoption parity.** No test runs the live adoption `--check`. Instead, a test proves parity with 63f08c8: the new
  module's adoption result deep-equals the result of the 63f08c8 module loaded through `git show`, and
  `renderReport` is byte-identical (TL option c, tasks.md 1.1.0, TASK-007/014).
- **Invariants held.** `cli/src/harness/context-pack.mjs` is unchanged since 63f08c8 (REQ-003, QA-002).
  `AGENTS.md` and `.harness/steering/` are untouched (REQ-004). Two-pack boot p95 is 1,696 ms over 10 samples
  (QA-001, NFR-001 probe, limit 3,000 ms).

## Measured result: 31.23% at 9f03a04, gate ≥ 25% PASS

`measurement.md` (write mode, commit 9f03a04): before 4,821,412, after 3,315,790, reduction **31.23%** (ratio
0.312278, unrounded). The TL accepted this as the official figure (override session 015, option c).

Per profile (sums over the 8 baseline slices, computed from measurement.md "Per-pair tokens"):

| Profile | Before | After | Change |
|---|---|---|---|
| knowledge | 1,161,495 | 479,461 | −58.7% (per pair −47.4% to −66.6%) |
| lite | 320,266 | 206,180 | −35.6% |
| implementation | 533,032 | 362,450 | −32.0% |
| discovery | 368,452 | 254,366 | −31.0% |
| validation | 456,530 | 321,964 | −29.5% |
| design | 473,913 | 340,011 | −28.3% |
| task-planning | 399,728 | 305,506 | −23.6% |
| domain | 353,231 | 291,833 | −17.4% |
| refactor | 280,828 | 254,942 | −9.2% |
| spec | 335,138 | 308,852 | −7.8% |
| qa | 138,799 | 190,225 | **+37.1%** (all 8 pairs; known increase, PO Q5) |

Note: the coordinator's brief gave the Knowledge figure as −63%. The aggregate computed from measurement.md is −58.7%.
The per-pair maximum is −66.6% (platform-contract). This table uses the figure computed from the report.

Target history: ≥ 70% (set from the adoption capability benchmark; the ceiling is ≈ 64.6%, capability.md:52,81, so 70%
is unreachable) → ≥ 28% (PO Q1, discovery) → **≥ 25%** (PO Q-V3, validation; the scratch estimates were 28.98–30.33%).

Cumulative figures, both against the pre-adoption baseline 6783123: context-pack-adoption 6.28% (its own run at 2d7484b,
before 4,648,148) and this slice 31.23% (run at 9f03a04, before 4,821,412). The two before sums differ because the
measured tree grew between the runs. So 31.23% is the cumulative reduction at 9f03a04, not a figure to add to 6.28%.

## Known limitations and open items

| ID | Item | Owner / route |
|---|---|---|
| KL-001 | `kit measure-boot --slice context-pack-boot-scope --check` prints `match: no` (31.23% recorded vs ≈ 32.3% live). Once `measurement.md` is indexed, it ranks first in the Knowledge query pack and crowds it out: ≈ 7,900 → ≈ 1,230 tokens ("4 kept, 71 dropped"). **This degrades the real Knowledge boot, not just the measurement.** The query pack exists to surface design decisions, and it currently returns almost none for this slice. TL-accepted (session 015). | slice `context-pack-query-hygiene` (intent written, Problem 1 + 2) |
| KL-002 | The adoption `--check` drifts (`match: no`, QA-004: before 4,725,948 / after 4,434,218 vs the recorded 4,648,148 / 4,356,055). The 63f08c8 module gives the same output on the same tree. Cause: live `specs/*/design.md` glob plus pack growth (failure log, `design:adoption-check-live-inputs-not-reproducible`). | `context-pack-query-hygiene` (Problem 2, option b) |
| ERR-001 | `design.md:264` (Exit table) says `--check` exits 0 with match `n/a`. In `--slice` mode the code exits 1 without a report, per REQ-005 AC5 (requirements take precedence). The code comment at `measure-boot-context.mjs:924-927` records the deviation. | design.md erratum at the next Design touch (handoff) |
| OBS-001 | DRIFT-01 on `cli/test/fixtures/run-attribution/*`, committed by context-pack-adoption (774d836). | none (pre-existing) |
| OBS-002 | semgrep `arch.no-global-manifest` false positive on the comment at `measure-boot-context.mjs:19`, pre-existing at 63f08c8. | Refactor (reword the comment) |
| UNCOV-003 | REQ-003 AC2 is a process obligation. The TL waived it. | none |

Observed during this run: the query pack `asdd context "design decision ADR context-pack-boot-scope"` kept 12 items
(7,947 tokens). `measurement.md#e785d980` was among the dropped items, so the crowding depends on index state and
ranking. It is not stable. Do not treat this run as evidence that KL-001 is fixed.

## Lessons

### L-1 — Plan how a verification command will be reproduced before it becomes a gate

- **What happened.** TASK-007's verification was the live adoption `kit measure-boot --check`. Its inputs move with the
  working tree (`specs/*/design.md` glob, `asdd context` stdout). The slice's own new `design.md` added 8 × 8,863
  tokens, so the check failed for reasons outside the task code. Implementation blocked (session 011, confidence 0.6).
  The TL chose option c: a deterministic parity test now, and option b (pin inputs) moved to a follow-up slice.
- **Lesson.** When Task Planning puts a measurement or snapshot command in `verification`, it states what makes the
  command reproduce. Inputs are pinned to a commit or recorded in the report. If they cannot be pinned, the command is
  a QA probe, not a task check. This is SP-019 (LP-088cc4d8, escalation view) and SP-018 (LP-c1649146). Both are
  `proposed` and wait for the TL.

### L-2 — Run test files serially, with `--test-timeout`

- **What happened.** Concurrent `node --test` runs (several agents or files at once over the same repo state) caused a
  47-minute hang and two stream-watchdog stalls. The main session finished the UNCOV-001/002 fix itself after the
  implementation coordinator stalled (checkpoint 017). QA run 2 ran test files one at a time with
  `--test-timeout=60000` and finished (session 018). Source: coordinator report. There is no failure-log entry.
- **Lesson.** Agents run one test file at a time with `--test-timeout`, and never start a second `node --test` while
  another is running on the same tree. This is one event, below the 3-occurrence rule, so there is no pattern and no
  proposal. If it happens again, sign a failure-log entry so `asdd learn` can count it.

### L-3 — Generated reports under `.harness/specs/` pollute query packs

- **What happened.** `measurement.md`, `spec-coverage-report.md`, and `spec-validation-report.md` are indexed as spec
  chunks. A large report outranks design sections and takes up the pack budget (KL-001). This run's query pack also
  ranked `spec-coverage-report#62a41023` above several design sections.
- **Lesson.** Treat any generated report under `.harness/specs/<slice>/` as a candidate to crowd the pack. Until
  `context-pack-query-hygiene` ships, a Knowledge or Design boot that sees mostly report chunks in its query pack
  states that in `evidence`. It then reads `design.md` of its own slice in full, which the profile already requires.

### L-4 — Session timestamps come from the clock, not by hand

- **What happened.** Sessions 002–005 had hand-stamped timestamps. The main session corrected them to the file write
  times. `asdd sync` orders events by timestamp, so a wrong stamp can reorder phases.
- **Lesson.** Take the timestamp from `date -u` at write time. This session uses the real clock.

## Confidence watchdog (INFO, QG-DEC-10)

Discovery 0.74 (blocked) → 0.88 → Spec 0.87 → Validation 0.80 → Spec 0.88 → Validation 0.86 → Domain 0.88 → Design
0.87 → Task planning 0.85 → Implementation 0.6 (blocked) → 0.85 → 0.82 → QA (blocked, then PASSED). Every phase named
the same root cause of uncertainty debt: the ≥ 25% gate rested on scratch estimates until TASK-015. The adoption
`--check` depends on live inputs, and that blocked Implementation and stayed as KL-001/KL-002. Confidence dropped only
at the block and recovered after the TL decision.

## Learning loop

- `asdd learn` (2026-12-05): 64 patterns, 5 open: LP-b05001e2 (`warn:CONVERGE-02`), LP-eb7bb53b (`command:rm -rf`),
  LP-7cfcb3eb (`warn:DRIFT-04`), LP-c5d0eb9a (`command:git push --force`), LP-e19c5fd7 (`command:sudo`). Each has
  `slices: []`, so this slice contributed to none, and QG-LEARN-04 is satisfied.
- Patterns this slice contributed to, all with a decided or pending proposal (not decided here):
  - LP-c1649146 (`blocked:phase:implementation`) → SP-018, proposed.
  - LP-bade7092 (`blocked:phase:discovery`) → SP-016, proposed.
  - LP-088cc4d8 (`escalation:E5-implementation-blocked`) → SP-019, proposed.
  - LP-e9c4ddb0 → SP-009, rejected.
  - LP-85b118ac (`override:implementation`, 2) and LP-30a330d2 (failure signature, 1) are watching.
- SP-014, SP-015, and SP-017 link patterns that other slices contributed to. All of SP-014..SP-019 stay `proposed` for
  the Tech Lead.
- No new proposal: no open pattern lists this slice.
- Dissent log: no entry for this slice. No cross-slice conflict on a domain entity. `context-pack-query-hygiene` is a
  follow-up that this slice handed off to, not a conflicting slice in progress.

## Handoffs

- `context-pack-query-hygiene`: owns KL-001 and KL-002 (query-pack hygiene for generated reports, reproducible
  `--check`, re-measure, restate the official figure ≥ 25%).
- Next Design touch of this slice: erratum for `design.md:264` (`--slice --check` without a report exits 1, REQ-005 AC5).
