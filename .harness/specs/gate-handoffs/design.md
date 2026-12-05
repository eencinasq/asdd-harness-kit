# gate-handoffs — Design (lite)

**Author:** asdd-lite-agent
**Model/Tool:** claude-opus-5-5
**Date:** 2026-12-05

## What changes

- `cli/src/harness/sync-state.mjs` `deriveGates`, the `phase_completed` branch: the status still depends only on
  `concerns` (QG-GATE-02). When `s.handoffs` is a non-empty array, the gate object also gets
  `handoffs: [...s.handoffs]`. Otherwise no key is added (REQ-004), so `asdd sync` output for existing slices does not
  change. The `phase_blocked`, `override` and `dissent` branches are unchanged.
- `tools/{jev-gate,knowledge,spec-drift}/src/harness/sync-state.mjs`: these copies are vendored. They are regenerated
  with `asdd kit vendor`, never edited by hand, and `asdd kit vendor --check` must pass.
- `cli/src/harness/sync-state.test.mjs`: new `gate-handoffs` tests, written first (RED).
- `cli/steering/quality-gates.exec.md` QG-SPEC-08: the SP-015 definition of error-path covered. The 95% threshold
  stays. The installed copy is refreshed with `asdd kit self`. Unrelated churn such as `installed_at` is restored, and
  `kit self --check` must pass.

## Domain placement

Harness lib layer (`cli/src/harness/`), which derives generated state from append-only sessions. Gate rule text lives
in portable steering (`cli/steering/`). No integration boundary is crossed, and no documented exception is used.

## Domain impact

None as a new term. The existing **Session** entity gains an optional attribute, `handoffs`. Updating the attribute
list in `docs/architecture/domain-model.md:11` is outside this slice's mapped files, so it is handed off.

## ADRs

None. This applies accepted proposals and makes no architectural decision.

## Risks

- **Always-loaded budget:** the SP-014 `session-loop.md` line would push the always-loaded bytes over the
  `guidance.test.mjs` cap (2 bytes of room). Mitigation: the line is left out and handed to the Tech Lead with
  options.
- **Agents unaware of `handoffs`:** without the steering line, agents will keep using `concerns` until a guide lands.
  Mitigation: the code supports the field now, and the guide decision is a handoff.
- **Manifest churn:** writing `handoffs: []` on every gate would rewrite every manifest. Mitigation: REQ-004 (no key
  when empty).
