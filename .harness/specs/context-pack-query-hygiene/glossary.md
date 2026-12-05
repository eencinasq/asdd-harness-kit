# Glossary: context-pack-query-hygiene

**Author:** asdd-discovery-agent
**Model/Tool:** claude-opus-5-5 (skill `domain-language-extraction`)
**Date:** 2026-12-05
**Source text:** `.harness/specs/context-pack-query-hygiene/intent.md` (cited as intent); comparison base:
`.harness/specs/context-pack/requirements.md` 1.4.0 Definitions (cited as context-pack) and
`docs/architecture/domain-model.md` (not changed).

## Core domain entities
- **Query-mode pack (query pack)** — a Context pack built from a free-text query; the Knowledge agent's boot query is
  `asdd context "design decision ADR <slice-id>"`. source: intent Problem 1. label: matches (context-pack "query
  mode"). confidence: high.
- **Generated report** — a large file under `.harness/specs/*/` such as measurement, coverage, or validation reports
  that can crowd a query pack. source: intent Problem 1 ("Any large generated report under `.harness/specs/*/`
  (measurement, coverage, validation reports)"); list fixed by PO Q2: `measurement.md`, `spec-coverage-report.md`,
  `spec-validation-report.md`, `code-review-report.md`. label: new. confidence: high.
- **Knowledge index** — the index `asdd knowledge sync` builds and from which spec-side items are ranked. source:
  intent Problem 1, Behavior 1. label: matches (context-pack "Knowledge index"). confidence: high.
- **Measurement report (`measurement.md`)** — the written boot measurement that `--check` reproduces. source: intent
  Problem 2, Behavior 2. label: matches (context-pack-adoption REQ-006). confidence: high.
- **Set glob** — a pattern in a measured read set, e.g. `.harness/specs/*/design.md`, resolved to files. source: intent
  Problem 2. label: new. confidence: high.
- **Recorded commit** — the commit a measurement report names; `--check` resolves set globs against its tracked files.
  source: intent Behavior 2. label: new. confidence: high.
- **Pack output** — the stdout of one `asdd context` run (per slice and per query) counted in a measurement. source:
  intent Behavior 2. label: new. confidence: high.

## Personas
- **Knowledge agent** — boots with the query pack. source: intent Problem 1. label: matches. confidence: high.

## Domain processes
- **Re-measure** — run both measurement methods again after the fix and restate the official boot-scope value. source:
  intent Behavior 3; PO Q5: written to a scratch path, 31.23% stays official. label: new. confidence: high.

## Business rules
- **Boot-scope gate ≥ 25%** — the boot-scope reduction stays at or above 25%. source: intent Behavior 3 (PO Q-V3).
  label: matches (`BOOT_SCOPE_MIN_REDUCTION`). confidence: high.
- **Amendment rule** — a change to `asdd context` output is decided in Spec as an amendment to `context-pack`. source:
  intent Behavior 1. label: matches. confidence: high.

## Metrics
- **Query pack size** — estimated tokens of the query pack; ≈ 7,900 before crowding, ≈ 1,230 after. source: intent
  Problem 1. label: matches (context-pack "Estimated tokens"). confidence: high.
- **Match** — `match: yes|no` of `kit measure-boot --check`; 31.23% at write vs 32.32% at check. source: intent
  Problem 2. label: matches. confidence: high.

## Terms to avoid
- **"crowded"** without a size — use "query pack size in estimated tokens". source: intent Problem 1. label: new.
  confidence: medium.

## Spec additions (asdd-spec-agent, 2026-12-05)

- **Pack line** — a `## Per-pair file lists` line `` - `asdd context <arg> --budget 8000 (stdout)` <tokens> `` of a
  measurement report; its tokens are the recorded pack output size. source: capability BEH-03; requirements
  Definitions. label: new. confidence: high.
- **Pinned table** — the report section `## Pinned (not tracked at the measured commit)`. source: capability BEH-03;
  `measure-boot-context.mjs:817`. label: new. confidence: high.
- **Pack drift** — sum over a method's distinct packs of live minus recorded pack-line estimated tokens. source:
  capability BEH-05. label: new. confidence: high.
- **Baseline slices** — the 8 slices of both methods' measured pairs. source: capability Success Metrics; both
  `measurement.md` Per-pair tokens. label: new. confidence: high.

## Open questions
- None open. Generated report list resolved by PO Q2; re-measure rule resolved by PO Q5 (eencinas, 2026-12-04).
