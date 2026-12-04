# context-pack-adoption — Intent

Follow-up split from `context-pack` (PO decision 2026-11-27, discovery Q1). `context-pack` ships the
`asdd context` command. This slice makes agents use it and measures the effect. **Depends on:** `context-pack`
reaching DONE, because the ids agents cite must be stable first.

Carried behaviors (were `context-pack` BEH-08…10):

1. **Boot step.** The 13 agent profiles (`cli/agents/asdd-*.md`) start each phase with `asdd context` instead of
   their whole-file boot reads (`structure.md`, `product.md`, `domain-model.md`, `registry.json`, related specs).
   `cli/steering/knowledge.md` states one rule for knowledge and codegraph that points to `asdd context`. KNO-07 is
   reworded so "stale index" means `asdd knowledge sync --check` fails (discovery Q9).
2. **Sensor.** `context_refs` is an array field on the `phase_completed` session file and holds node ids only
   (`req:`, `ac:`, `spec:`, `feature:`, `file:`), never chunk ids. A validator under
   `cli/src/harness/validators/` reports a `phase_completed` session of an `in_progress` slice that cites no
   `context_refs`, or cites an id that does not resolve in the knowledge index. Severity comes from
   `.harness/config/project.json` and defaults to `warn`. Closed slices are exempt (SP-003). (Discovery Q4.)
3. **Measurement.** Prerequisite: the Stop-hook usage span is attributed to the active slice and phase. Today
   108 of 110 usage spans have `slice_id`/`phase` null, so `costFromSpans` (`cli/src/harness/cost-lib.mjs`) cannot
   compare per slice or phase. Once attributed, `asdd status --metrics --json` shows `metrics.cost.by_phase` rows
   to compare phases before and after adoption. The PO sets the reduction target. (Discovery Q6.)

Mapped files (to be confirmed in discovery):
- `cli/agents/*.md` — boot step.
- `cli/steering/knowledge.md` — merged rule and KNO-07 wording; the "context pack" term in KNO-03 becomes
  "slice bundle" (discovery Q2, through the Domain agent).
- `cli/src/harness/validators/context-refs.mjs` (new) and its test — the sensor.
- `cli/src/harness/verify-on-stop.mjs` and its test, `cli/src/harness/cost-lib.mjs` — span attribution.
- `tools/knowledge/src/harness/cost-lib.mjs` — vendored copy (`asdd kit vendor`).
- `docs/architecture/domain-model.md` — the `context_refs` term.

Not in scope: the `asdd context` command itself (`context-pack`); an MCP tool for the pack (discovery Q8);
moving harness data to an external database.
