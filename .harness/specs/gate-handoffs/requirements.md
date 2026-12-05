# gate-handoffs — Requirements (backfilled from spec.md on escalation)

**Author:** asdd-lite-agent
**Model/Tool:** claude-opus-5-5

- **REQ-001** (MUST). When a `phase_completed` session carries a non-empty `handoffs` array and no `concerns`, `deriveGates`
  shall set that phase's gate to `PASS` and copy the entries to `gates[phase].handoffs`, in order.
- **REQ-002** (MUST). When a `phase_completed` session carries a non-empty `concerns` array, `deriveGates` shall set that
  phase's gate to `WARN`, with or without `handoffs`.
- **REQ-003** (MUST). `deriveGates` shall not add `handoffs` entries to `gates[phase].concerns` or use them in the gate status.
  A `phase_blocked`, `override` or `dissent` session keeps its current behavior.
- **REQ-004** (MUST). If a `phase_completed` session has no `handoffs` field, or `handoffs` is not a non-empty array, then
  `deriveGates` shall write no `handoffs` key on the gate.
- **REQ-005** (MUST). QG-SPEC-08 (`cli/steering/quality-gates.exec.md` and its installed copy) shall count a requirement as
  error-path covered when (a) a test pins one of its error-behavior (`If … then …`) criteria, or (b) none of its
  criteria is an error-behavior criterion and the coverage report states `error path: n/a (no error-behavior
  criterion)` citing the criteria. The 95% threshold is unchanged.
- **REQ-006** (MUST). `cli/steering/quality-gates.md` and its installed copy shall state, right after QG-GATE-02, that a
  next-step item owned by a later phase or agent goes in the session's `handoffs` array, never in `concerns`, and that
  `handoffs` do not make the gate WARN. No always-loaded steering file shall grow (TL decision 2026-12-05, option a).
