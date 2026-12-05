# context-pack — Glossary

**Author:** asdd-discovery-agent
**Model/Tool:** claude-opus-5-5 (skill `domain-language-extraction`)
**Date:** 2026-11-27
**Source text:** `.harness/specs/context-pack/intent.md` (cited as `intent §<n>` for the numbered list, `intent ¶<n>` for paragraphs)
**Model compared:** `docs/architecture/domain-model.md`

## Core domain entities

- **Context pack** — the answer of one `asdd context <slice-id|query> [--budget <tokens>]` run: spec-side items,
  traces, code-side symbols, one contrast verdict per item, and the ids left out by the budget. Lifecycle:
  computed per run; persistence `ASSUMPTION — CONFIRMATION REQUIRED` (not stated; assumed never written, like the
  Profile report). source: intent ¶3, §1–§5. Model: `new`; **conflict**: `cli/steering/knowledge.md:27,41` and
  `cli/agents/asdd-spec-agent.md:85`, `asdd-implementation-agent.md:72,92` already call the output of
  `asdd knowledge slice` a "context pack". Confidence: low (two meanings in the kit).
- **Pack item** — one entry of a Context pack, identified by a knowledge node id (`req:`, `ac:`, `spec:`, `feature:`,
  `file:`) or a code symbol. source: intent §1–§5 ("per item", "list what was left out by id"). Model: `new`.
  Confidence: medium (`ASSUMPTION — CONFIRMATION REQUIRED`: the id form of a code-side item is not stated).
- **Requirement** — source: intent §1, §2, §4. Model: `matches` (Requirement entity).
- **Feature** — source: intent §2, §4. Model: `matches` (Feature entity); the model lists `evidence_commit`, the code
  stamps `evidence_hash` (`cli/src/harness/sync-state.mjs:569-570`): the model is out of date on this attribute.
- **Knowledge index** — the generated graph under `.harness/knowledge/` that `knowledge search/slice/trace` query.
  source: intent ¶1, ¶2. Model: `new` (not an entity in `domain-model.md`; defined in `cli/steering/knowledge.md`).
- **Codegraph index** — the `.codegraph/` symbol index the `codegraph` CLI queries. source: intent ¶2, §3.
  Model: `new` (external tool; not a kit entity).

## Personas

- **Pipeline agent** — one of the 13 ASDD agent profiles (`cli/agents/asdd-*.md`) that boots a phase. source: intent
  ¶4 ("agent profiles", "13 profiles"). Model: `new` as an actor name (the model has no actor list for the process
  context). Confidence: high.
- **Kit maintainer / Tech Lead** — compares before/after token usage. source: intent ¶4 ("Before/after is measured").
  `ASSUMPTION — CONFIRMATION REQUIRED`: the text names no reader of the measurement; borrowed from the cost-metrics
  capability actors.

## Domain events

- **Pack requested** — an agent runs `asdd context`. source: intent ¶3. Model: `new`; `ASSUMPTION — CONFIRMATION
  REQUIRED` whether it emits a Span (intent is silent).

## Business rules

- **Contrast verdict** — exactly one of four values per Pack item. source: intent §4. Model: `new`.
  - **implemented** — REQ traced, symbols present. source: intent §4.
  - **gap** — REQ with no file, or a traced file that lost its symbols. source: intent §4. "lost its symbols" has no
    baseline in either index: `PENDING_DEFINITION`.
  - **unspecified** — matching code no REQ covers. source: intent §4.
  - **stale** — file changed after its feature's `evidence_hash`. source: intent §4.
- **Budget cut** — items are cut by relevance until the pack fits `--budget`; left-out items are listed by id.
  source: intent §5. Unit "tokens" has no counting method: `PENDING_DEFINITION`.
- **Fail closed** — no index, stale `generated_at`, or missing/unindexed codegraph makes the pack say so and never
  report "no prior art" (KNO-07). source: intent ¶6. Model: `matches` `cli/steering/knowledge.md` Escalation.
  "stale `generated_at`" has no threshold: `PENDING_DEFINITION`.
- **context_refs** — the pack ids a phase artifact cites as relied on; `asdd check` requires them. source: intent ¶4.
  Model: `new`. Carrier (session file vs artifact header) `ASSUMPTION — CONFIRMATION REQUIRED`.

## Metrics

- **Token spans per slice and phase** — the cost-metrics measurement. source: intent ¶4. Current/target values: not
  given by the text.

## Terms to avoid

- **"context pack" for `asdd knowledge slice` output** — once this slice lands, use "slice bundle" for that output (the
  `knowledge-query.mjs:199` docstring calls it a "Context bundle") and reserve "context pack" for `asdd context`.
  `ASSUMPTION — CONFIRMATION REQUIRED`.

## Open questions

1. Conflict: "context pack" already names the `asdd knowledge slice` output (knowledge.md:27, KNO-03). Rename that
   one to "slice bundle", or name the new one differently?
2. `PENDING_DEFINITION`: what is the baseline for "a traced file that lost its symbols"?
3. `PENDING_DEFINITION`: how are "tokens" counted for `--budget`?
4. `PENDING_DEFINITION`: what age of `generated_at` is "stale"?
5. `ASSUMPTION — CONFIRMATION REQUIRED`: where does `context_refs` live (session file field or artifact header)?
6. `ASSUMPTION — CONFIRMATION REQUIRED`: is the Context pack ever persisted, and does a run emit a Span?
