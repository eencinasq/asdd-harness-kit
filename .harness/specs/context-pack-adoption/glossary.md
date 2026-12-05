# Glossary: context-pack-adoption

**Author:** asdd-discovery-agent
**Model/Tool:** claude-opus-5-5 (skill `domain-language-extraction`)
**Date:** 2026-11-29
**Source text:** `.harness/specs/context-pack-adoption/intent.md` (cited as `intent §<n>` for carried behavior n,
`intent:header`, `intent:mapped`, `intent:out`). Compared with `docs/architecture/domain-model.md` (working tree).

## Core domain entities

- **Context pack** — the output of `asdd context`; agents start each phase with it. source: intent §1, intent:header.
  Comparison: `matches` (domain-model.md "Context pack", added by `context-pack`). Confidence: high.
- **Pack item** — an entry of a Context pack whose id an agent cites. source: intent §2 (node id prefixes
  `req:`, `ac:`, `spec:`, `feature:`, `file:`). Comparison: `matches` (domain-model.md "Pack item"); note the model
  also lists `sym:` ids, which the intent does not list for `context_refs`. Confidence: medium.
- **Session** (`phase_completed` session file) — carries the new `context_refs` field. source: intent §2.
  Comparison: `matches` (domain-model.md "Session"; `context_refs` is a new attribute). Confidence: high.
- **Slice** — `in_progress` slices are checked; closed slices are exempt. source: intent §2, §3. Comparison:
  `matches`. Confidence: high.
- **Span** (Stop-hook usage span) — the Verify-on-Stop `hook` span that carries token usage; its `slice_id`/`phase`
  are null today in 108 of 110 cases. source: intent §3. Comparison: `matches` (domain-model.md "Span",
  `slice_id`/`phase` nullable). "Usage span" as a name is `new` (the model has no sub-type for a Span with
  `attributes.usage`). Confidence: medium.
- **Knowledge index** — where every `context_refs` id must resolve. source: intent §2. Comparison: `matches`
  (domain-model.md "Context pack" section, `.harness/knowledge/`). Confidence: high.
- **Agent profile** (Guidance document) — the 13 files `cli/agents/asdd-*.md` that get the boot step. source:
  intent §1. Comparison: `matches` "Guidance document" (agent prompt). Confidence: high.
- **Slice bundle** — the `asdd knowledge slice` output, renamed from "context pack" in KNO-03. source:
  intent:mapped. Comparison: `matches` (domain-model.md "Slice bundle", rename pending, owned by this slice).
  Confidence: high.

## Personas

- **Pipeline agent** — one of the 13 ASDD agent profiles running a phase. source: intent §1 ("the 13 agent
  profiles"). Comparison: `matches` (actor name used by `context-pack` REQ-001…REQ-012). Confidence: high.
- **PO** — sets the reduction target. source: intent §3 ("The PO sets the reduction target"). Comparison: `new` to
  the actor table (used throughout the kit). Confidence: high.

## Domain events

- **phase_completed** — the session event that must cite `context_refs`. source: intent §2. Comparison: `matches`
  (one of the nine session events). Confidence: high.
- **Stop** (runtime Stop hook) — emits the usage span. source: intent §3. Comparison: `matches` (Verify-on-Stop,
  Runtime hook host). Confidence: high.

## Domain processes

- **Boot step** — the first action of a phase: run `asdd context` instead of whole-file boot reads. source: intent §1.
  Comparison: `new`. Replaces reference reads; keeps the phase input and the write target (PO, Q2).
  Confidence: medium.
- **Span attribution** — giving the usage span the active slice and phase. source: intent §3. Comparison: `matches`
  REQ-017 attribution rule of `telemetry-emitters` (domain-model.md "Span"); the signal for "active" when several slices are
  `in_progress` is a Design decision; unknown stays null (PO, Q4 a). Confidence: medium.

## Business rules

- **`context_refs` holds node ids only, never chunk ids.** source: intent §2. Comparison: `new`. Confidence: high.
- **Sensor severity comes from `.harness/config/project.json`, default `warn`.** source: intent §2. Comparison:
  `new`. Confidence: high.
- **Closed slices are exempt (SP-003).** source: intent §2. Comparison: `new` for this sensor. Confidence: high.
- **"Stale index" means `asdd knowledge sync --check` fails (KNO-07).** source: intent §1. Comparison: `matches`
  context-pack BEH-06 / domain-model.md "fails closed". Confidence: high.
- **One rule for knowledge and codegraph that points to `asdd context`.** source: intent §1. Comparison: `new`.
  Confidence: medium (rule text not given).

## Metrics

- **`metrics.cost.by_phase`** — rows of token usage per phase from `asdd status --metrics --json`. source: intent §3.
  Current value: 2 rows (`null`, `knowledge`). Reported, not gated (PO, Q5). Comparison: `matches`
  cost-metrics. Confidence: high.
- **Reduction target** — the % fewer tokens after adoption. source: intent §3. Value: ≥ 70% fewer estimated boot-context tokens on the 8 baseline slices (PO, Q5).
  Confidence: high.

## Acronyms

- **KNO-03 / KNO-07** — per-role rules in `cli/steering/knowledge.md`. source: intent §1, intent:mapped.
  Comparison: `matches`. Confidence: high.
- **SP-003** — steering proposal exempting closed slices. source: intent §2. Comparison: `matches`
  (docs/knowledge-base/steering-proposals). Confidence: high.

## Terms to avoid

- **"context pack" for the `asdd knowledge slice` output** — say **slice bundle**. source: intent:mapped.
  Comparison: `matches` domain-model.md "Terms to avoid". Confidence: high.

## Open questions

Resolved by the PO ("acepto", 2026-11-29): boot-step kept and replaced reads (Q2), active slice and sub-agent usage
(Q4 a; the signal is a Design decision), reduction target ≥ 70% estimated boot-context tokens (Q5), `sym:` ids
excluded from `context_refs`. Remaining for the Domain agent: add `context_refs` (Session attribute), "usage span"
(Span with `attributes.usage`, now also written for sub-agent runs), and "boot step" to `domain-model.md`.

## Spec phase additions (asdd-spec-agent, claude-opus-5-5, 2026-11-29)

Terms `requirements.md` 1.0.0 defines for testability; none is a new domain entity. Comparison against
`docs/architecture/domain-model.md` (working tree).

- **Slice-mode profile / Query-mode profile** — the 11 profiles that run `asdd context <slice-id>` and the 2
  (Shaping, Spike researcher) that run query mode. source: capability BEH-01, Success Metrics. Comparison: `new`
  (qualifies Guidance document). Confidence: high.
- **Reference reads / Phase input / Write target** — the replaced and kept boot reads. source: capability BEH-01
  (Q2). Comparison: `new` (part of the pending term "boot step"). Confidence: high.
- **Cutover date** — timestamp next to the sensor severity in `project.json`. source: capability BEH-04 (Q3).
  Comparison: `new`. Confidence: high.
- **Slice-bound run** — a main session or sub-agent run that worked on exactly one slice. source: capability
  BEH-05, Success Metrics. Comparison: `new`; its measurement ground truth was accepted by the PO (Q-S2, 2026-11-29).
  Confidence: high.
- **Closed slice** — `status` DONE, PARKED, or ABANDONED. source: capability BEH-04 (SP-003). Comparison: `matches`
  Slice `status` values. Confidence: high.
- **Pre-adoption snapshot / Baseline slices** — the by_phase values and the 8 slices of the 2026-11-29 baseline.
  source: capability Business Context; slice ids from the main-session benchmark 2026-11-29 (PO-confirmed
  2026-11-29). Comparison: `new` (metrics, not entities). Confidence: high.

Still pending for the Domain agent: `context_refs`, usage span, boot step; "slice bundle" rename (applied by REQ-002).

## Domain phase resolution (asdd-domain-agent, claude-opus-5-5, 2026-11-29)

All pending terms are now in `docs/architecture/domain-model.md`, section "Context pack adoption": **Pipeline agent**
(Actor; DOM-001), **Boot step**, **`context_refs`** (Session attribute), **Usage span** (Span sub-type), and
**Knowledge index** (DOM-002); value objects Profile mode, Knowledge-index node id, Boot read classes, Degraded pack,
Usage-exposing host, Run / Slice-bound run, Run attribution, Cutover date. The "pending, owned by
`context-pack-adoption`" markers in the "Context pack" section are resolved; the "slice bundle" term is settled there,
and the guidance-file wording stays REQ-002 (Implementation). No entry renamed or deleted (no BREAKING_CHANGE).
