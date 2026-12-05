# gate-handoffs — Intent

Applies two steering proposals accepted by the Tech Lead (eencinas) on 2026-12-05.

**SP-014 (with SP-017, SP-020, SP-021, SP-022, SP-024; same root cause).** `deriveGates` in
`cli/src/harness/sync-state.mjs` (QG-GATE-02, ~line 230) turns any non-empty `concerns` array of a `phase_completed`
session into a WARN gate that needs a TL override (QG-GATE-04 / QG-DEC-09). Agents list next-phase handoffs in
`concerns`, so most WARNs in the context-pack slices were handoffs, not unresolved concerns. Change:
1. `phase_completed` sessions may carry an optional `handoffs` array (each entry names the owning phase or agent and
   the item). `deriveGates` copies it to `gates[phase].handoffs`; it does **not** make the gate WARN. `concerns`
   keeps its meaning (an unresolved concern → WARN).
2. One line (TL option a, 2026-12-05: placed right after QG-GATE-02 in `cli/steering/quality-gates.md`, inclusion: auto, because the always-loaded `session-loop.md` has 2 bytes of budget; originally planned for `cli/steering/session-loop.md`) (and its installed copy): "a handoff owned by a later phase goes in
   `handoffs`, never `concerns`". QG-GATE-02 needs no wording change. Agent profile text is out of scope unless the
   always-loaded budget allows it (session-loop.md is tagged steering, not always-loaded — check).

**SP-015.** QG-SPEC-08 in `cli/steering/quality-gates.exec.md` (and its installed copy): a requirement counts as
error-path covered when (a) a test pins one of its error-behavior (`If … then …`) criteria, or (b) none of its criteria
is an error-behavior criterion and the coverage report states `error path: n/a (no error-behavior criterion)` citing
the criteria. The 95% threshold is unchanged.

**Done when:** tests pin (1) (handoffs-only session → gate PASS with handoffs listed; concerns → WARN unchanged), the
steering lines are present in source and installed copies (`kit self --check`), `npm test` and `asdd check` exit 0,
and SP-014, SP-017, SP-020, SP-021, SP-022, SP-024 and SP-015 are marked `applied` with `applied_commit`.

**Mapped files:** `cli/src/harness/sync-state.mjs` (vendored copies, if any, via `asdd kit vendor`),
`cli/src/harness/sync-state.test.mjs`, `cli/steering/session-loop.md`, `cli/steering/quality-gates.exec.md`, their
`.harness/steering/` copies, and the seven proposal files.
