# context-pack-query-hygiene — Intent

Follow-up of `context-pack-boot-scope` TASK-015 (TL decision 2026-12-04, option c) and of the Design follow-up
"option (b)" recorded in `context-pack-boot-scope` tasks.md 1.1.0.

**Problem 1 — query packs crowded by reports.** After `asdd knowledge sync` indexes
`.harness/specs/context-pack-boot-scope/measurement.md`, its chunk ranks first for the Knowledge agent's boot query
`asdd context "design decision ADR <slice-id>"` and is dropped for budget: the pack falls from ≈ 7,900 to ≈ 1,230
estimated tokens ("4 kept, 71 dropped"). The Knowledge agent then boots with almost none of the design decisions the
query exists to find. Any large generated report under `.harness/specs/*/` (measurement, coverage, validation reports)
can do the same.

**Problem 2 — `kit measure-boot --check` is not reproducible.** Its after set runs `asdd context` live and resolves set
globs (e.g. `.harness/specs/*/design.md`) against the working tree, so indexing a new file, adding a slice, or index
growth changes the totals: `context-pack-adoption` gives `match: no` (QA probe QA-004) and `context-pack-boot-scope`
gave 31.23% at write time vs 32.32% at check time, `match: no`.

**Behavior wanted (to refine in Discovery).**
1. Query-mode packs used at boot are not displaced by generated reports: either such files are excluded from the
   Knowledge index or ranked below spec and design sections, or the query is scoped — decided in Spec, as an
   amendment to `context-pack` if it changes `asdd context` output.
2. `kit measure-boot --check` reproduces a written report: set globs resolve against the recorded commit's tracked
   files, and pack outputs (per slice and per query) are recorded in the report and reused by `--check`.
3. Re-measure both methods; the boot-scope figure stays ≥ 25% (PO Q-V3) and its official value is restated.

**Out of scope.** Changing which reads profiles replace (`context-pack-boot-scope`); new reduction targets.

**Mapped files (to be confirmed):** `cli/src/harness/sync-knowledge.mjs` and/or `cli/src/harness/context-pack.mjs`
(with their vendored copies and specs), `cli/src/harness/measure-boot-context.mjs` and its test.
