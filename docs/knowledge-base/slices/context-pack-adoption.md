# Slice notes: context-pack-adoption — agents boot from `asdd context`, cite `context_refs`, and attribute usage

**Author:** asdd-knowledge-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent; `asdd context`, `asdd learn`, `asdd knowledge status`, `asdd sync`, `asdd check`, grep/sed reads of the working tree)
**Date:** 2026-12-04
**Phase:** knowledge (after QA session 027, PASSED, no concerns)

Inputs: requirements.md 1.3.2, design.md (ADR-001..006), spec-coverage-report.md (report version 2),
spec-validation-report.md 4.0.0, measurement.md, sessions 001–027, `docs/agent-failure-log.md` (3 context-pack-adoption
entries), `docs/dissent-log.md` (no entries), `asdd learn` (62 patterns), SP-014..SP-018.

## Outcome

- **Boot step.** All 13 profiles in `cli/agents/` name `asdd context` (grep: 13 files). The 11 slice-mode profiles replace
  their reference reads with the pack and fall back to the reads, stating "boot fallback: <cause>", when the command is
  missing, exits non-zero, or prints a `degraded:` line; shaping and spike-researcher use query mode and write no session.
- **`context_refs` sensor (live).** `cli/src/harness/validators/context-refs.mjs`, wired into `asdd check` as CTX-REFS
  (`cli/src/harness/check-invariants.mjs:21`, keys `drift.context_refs` and `drift.context_refs_cutover`, ADR-004).
  **First real catch:** Spec session 022 (requirements 1.3.2) had no `context_refs`. The Spec agent had started before its
  profile carried the rule. The TL added the refs in override session 025, the ADR-004 remedy. The sensor worked as
  designed on a real run.
- **Run attribution, including sub-agents.** Usage spans carry `slice_id`/`phase` from the run's own session-file
  append (ADR-002); a `SubagentStop` hook records sub-agent usage through the same verify command (ADR-001;
  `cli/src/install/runtimes.mjs:225`, `.claude/settings.json:24`). The classifier blocked delegating the
  `.claude/settings.json` edit, so the main session did TASK-015 itself with the user's explicit permission.
- **64 MiB span window.** `cli/src/harness/cost-lib.mjs:25` `MAX_USAGE_SCAN_BYTES` (chunked usage scan, ADR-006).
- **`asdd kit measure-boot`** (`cli/registry/contribution-points.json:1791`, `cli/src/harness/measure-boot-context.mjs`):
  a paired per-profile boot-context measurement with a print-only `--check` mode (ADR-005).

## Measured boot reduction: 6.28%, gate = no regression

At HEAD 2d7484b the estimated tokens went from 4,648,148 to 4,356,055, a 6.28% reduction. The gate is "no regression"
(PO Q-V6), so it PASSES. 29 of the 88 pairs read more after the change (domain, qa, refactor, knowledge profiles).
`kit measure-boot --check` prints `match: yes` after `knowledge sync` and `sync` (QA session 027).

How the number changed:

| Figure | Source | What it counted |
|---|---|---|
| 83% (median 78%) | 2026-11-29 main-session benchmark, capability.md:33–37 | only the reads the pack replaces, against the pack size |
| ≈ 5% | Spec estimate, Q-V5 (session 009, requirements 1.2.0) | also counted the reads the boot step keeps, on both sides |
| 19.33% | first measurement (774d836) | Knowledge profile measured as if it dropped `registry.json` and every `design.md` |
| 6.28% | after QA F-01 (requirements 1.3.2, Appendix A rule 10) | Knowledge reads `registry.json` and every `design.md` as phase inputs, kept on both sides |

### L-1 — State the measurement method before quoting a reduction

- **What happened.** The same change was quoted as 83%, ≈ 5%, 19.33%, and 6.28%. Each number was correct for its own
  method. The PO set a ≥ 70% target (Q5, capability.md:38) from the 83% figure, and the target had to be superseded when
  kept reads were counted. QA then found that the measured Knowledge profile was not the shipped one (F-01), which cut
  19.33% to 6.28%.
- **Lesson (changes future decisions).** Before quoting or gating on a reduction, state three things: (1) the
  measurement is paired per profile and slice, (2) reads the agent keeps are counted on both sides, (3) generated files
  are pinned (see L-2). A target is set only after that statement. A benchmark that counts only the replaced reads is an
  upper bound, not a forecast.
- **Where the real reduction goes.** Slice `context-pack-boot-scope`. Its intent
  (`.harness/specs/context-pack-boot-scope/intent.md:24-28`) records the Knowledge reads carried from F-01 (option c).
  It leaves the new target to the PO ("a measured, gated reduction target set by the PO", :21-22). The original ≥ 70%
  is recorded only in capability.md:38, marked superseded. Discovery for boot-scope should restate it or replace it.
- **Rule 10 reversed for the Knowledge agent.** `context-pack-boot-scope` REQ-002 reverses Appendix A rule 10 of
  `.harness/specs/context-pack-adoption/requirements.md`: `registry.json` and other slices' `design.md` leave the
  Knowledge boot. It boots from the slice pack plus `asdd context "design decision ADR <slice-id>"`. It reads another
  design only on demand, by Pack item id. It reads `registry.json` and all designs only on boot fallback.

### L-2 — Generated, gitignored state makes a measurement non-reproducible (F-02)

- **What happened.** `--check` printed `match: no` after any `asdd sync`, because the before set read the regenerated,
  gitignored `registry.json` from the working tree. The first fix excluded untracked generated files (`registry.json`
  and 8 slice `manifest.json`) from both sides. `registry.json` is the largest reference read that 10 profiles drop, so
  excluding it flipped the gate to −4.41% (3,927,820 → 4,100,913; failure log, signature
  `design:measurement-generated-state-exclusion-flips-gate`, session 024). The TL chose option (b): pin each untracked
  file by the byte count recorded at write time (measurement.md Pinned section, 9 files). `--check` reuses those counts,
  so the totals reproduce after `asdd sync` (QA: registry.json 38,623 B live vs 38,627 B pinned).
- **Lesson.** Do not exclude a file from a measurement because it is generated. If the file is part of what is
  measured, pin it to a recorded value. Tracked inputs are read from the measured commit (`git cat-file`).

## Process lessons

- **Agent stalls.** The stream watchdog (600 s) killed agents during long silent commands and while many sub-agents ran
  in parallel. Mitigation used: at most 2 parallel sub-agents, explicit timeouts on long commands, and writing artifacts
  incrementally so a killed run leaves partial work. Design and Task Planning also stopped at the turn limit and had to
  be resumed. These stops are not in the sessions; the coordinator reported them.
- **A spec amendment during QA re-runs three phases.** `asdd sync` derives the phase from the latest phase event, so
  the Spec `phase_completed` (session 022) moved the slice back to validation. One amendment (F-01 rule 10 and Q-D3)
  cost Validation (023), Implementation (024 blocked, 026), and QA (027) again. Lesson: batch spec amendments found in
  QA into one Spec run, and settle measurement-policy questions (F-01, F-02) together.
- **Handoffs in `concerns` force overrides.** Forward handoffs written as `concerns` became gate WARNs that the TL had
  to override again and again (`override:validation`, `override:spec` patterns). SP-014 and SP-017 address this. Later
  sessions (022 onward) put handoffs in `evidence`, and none needed an override for that reason.
- **Scope missed mechanical consequences (again).** TASK-016 (kit command count in `cli/test/registry.test.mjs:367`)
  and TASK-002 (a new telemetry fixture enumerated by `telemetry-observe.test.mjs`) were outside `scope_paths`. This is
  the same signature as in context-pack (`planning:scope-missing-mechanical-consequence`). It has 2 signed entries,
  under the 3-occurrence threshold, so no pattern exists yet. Lesson for Task Planning: when a task registers a
  command or adds a fixture, include the count test and the fixture enumerator in scope.
- **Always-loaded steering budget.** TASK-025 could not document `context_refs` in `manifest.md` (cap 36,627 bytes in
  `cli/test/guidance.test.mjs:114`). The TL moved it to `knowledge.md` (option a). Headroom is now 3 bytes (F-03).

## Open LOW items (not blocking)

| ID | Item | Route |
|---|---|---|
| CON-005 | REQ-005 AC3 lists F6 as null, but design.md:153 F6 and REQ-005 AC5 allow rule 1 attribution on non-usage hosts; the code follows design/AC5. Correct AC3 to F1..F5 or except F6. | next spec revision |
| F-03 | Always-loaded steering has 3 bytes of headroom under kit-hygiene REQ-013. | next slice that edits always-loaded steering |
| F-04 | `readUsageSpans` reports the runtime of non-usage lines with a regex (intended, test-pinned). | none |
| F-05 | GD TASK-030 does not assert where the fallback cause is stated. | optional test tightening |
| F-06 | SubagentStop payload fields are verified only against Claude Code 2.1.283 binary strings; no live run in the gate. | post-ship SM-1 |
| OBS-001 | Semgrep `arch.no-global-manifest` false positive on a JSDoc comment at `measure-boot-context.mjs:19`. | Refactor (reword the comment) |

## Confidence watchdog (INFO, QG-DEC-10)

Discovery 0.70 (blocked) → 0.86 → Spec 0.86–0.88 → Validation 0.80 → 0.82 → 0.85 → Domain 0.88 → Design 0.86 →
Task planning 0.86 → Implementation 0.84/0.86 (blocked) → 0.85 → QA → Spec 0.87 → Validation 0.88 → Implementation 0.80
(blocked) → 0.85 → QA. Validation started low and rose with each spec revision. Implementation dipped at each block.
Root cause of the uncertainty debt: the measurement method (which reads count, generated state) and the sub-agent
capture path were open until Implementation and QA.

## Learning loop

- `asdd learn` (2026-12-04): 62 patterns, 5 open: LP-eb7bb53b (`command:rm -rf`), LP-b05001e2 (`warn:CONVERGE-02`),
  LP-7cfcb3eb (`warn:DRIFT-04`), LP-c5d0eb9a (`command:git push --force`), LP-e19c5fd7 (`command:sudo`). Each has
  `slices: []`, so context-pack-adoption contributed to none and QG-LEARN-04 is satisfied.
- context-pack-adoption contributed to four patterns that already have proposals, all `proposed` and waiting for the
  Tech Lead (not decided here): LP-b1ebd24a → SP-014, LP-bade7092 → SP-016, LP-d819de62 → SP-017,
  LP-c1649146 → SP-018. LP-262b4267 → SP-015 was contributed by context-pack, not this slice.
- No new proposal: no open pattern lists this slice.
- Dissent log: no entries. No cross-slice conflict on a domain entity. `context-pack-boot-scope` depends on this slice;
  it does not conflict with it.
