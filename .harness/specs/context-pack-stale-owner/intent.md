# context-pack-stale-owner — Intent

Prerequisite of `context-pack-adoption` BEH-01 (PO decision 2026-11-29, adoption discovery Q1 option a). Follow-up of
`context-pack` QA OBS-001 / Knowledge (`docs/knowledge-base/slices/context-pack.md`, "Cross-slice conflict /
follow-up", item 1).

**Problem.** `asdd context` marks a file `stale` through REQ-004 AC1 channel 1 when any Feature covering it, in any
slice, has a stale `evidence_hash`. Hub files (`package.json`, `cli/README.md`, `cli/src/harness/sync-knowledge.mjs`,
`cli/registry/contribution-points.json`, `cli/src/commands.mjs`) are covered by Features of many finished slices
(34 stale Features in 23 slices on 2026-11-29), so a slice's own fresh Features, files and Requirements show `stale`
and the pack does not say why. Once agents boot from the pack (adoption BEH-01), every boot pack carries that noise.

**Behavior wanted.**
1. When a Pack item's `stale` verdict comes from channel 1, the pack names the owner Feature(s) whose evidence is
   stale, as `feature:<slice-id>:<feature-id>` ids, in text and `--json`, in a deterministic order.
2. The list of owners per item is bounded (like the dropped summary) so a hub file does not blow the budget.
3. The verdicts themselves do not change; this only explains them.

**Out of scope.** Re-stamping the stale Features of finished slices, or excluding closed slices from channel 1 (a
policy change to REQ-004 AC1; separate hygiene intent). Any adoption behavior (`context-pack-adoption`).

**Mapped files (to be confirmed):**
- `cli/src/harness/context-pack.mjs` — owner attribution in `evaluateVerdicts` / rendering.
- `cli/src/harness/context-pack.test.mjs` — tests.
- `.harness/specs/context-pack/requirements.md` — only if the lite spec decides the context-pack requirements must
  be amended instead of specified here (REQ-004 / §6.2 output contract).
