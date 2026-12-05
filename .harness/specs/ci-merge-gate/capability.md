# ci-merge-gate — Capability (backfilled from lite spec.md on escalation)

**Author:** asdd-lite-agent
**Model/Tool:** claude-opus-5-5

Source: [`spec.md`](./spec.md), [`intent.md`](./intent.md); audit
[`../executable-contracts/capability.md`](../executable-contracts/capability.md) (B-09…B-12, SCOPE-03).

## Outcome

An installed project can get a merge-gate workflow that runs its tests, then `asdd sync` and `asdd check`, on pull
requests; `asdd doctor` warns while no CI file runs `asdd check` and says to make the job a required status check.

## Behaviors

- **B-09** — `asdd install --ci github|gitlab` writes the merge gate once (REQ-001…003). Done in lite (TASK-001).
- **B-10** — `asdd doctor` `ci-gate` WARN/ok (REQ-004). Done in lite (TASK-002).
- **B-11** — `generate_ci_gate` returns the shipped template (REQ-005). Open: TASK-004 (`tools/spec-drift`).
- **B-12** — required-status-check query through `gh`: cut (see `spec.md` → Assumptions).

## Why escalated

`E1-scope-spread`: the mapped files span `cli/`, `tools/` and `README.md`; lite allows one top-level module. The
`cli/` part (TASK-001…003) was finished in lite; TASK-004 (`tools/`) and TASK-005 (`README.md`) continue under the full
pipeline from Validation. Second blocker for the Tech Lead: DRIFT-02 on passing features of other open slices whose
`scope_paths` cover files this slice must edit (see the escalation checkpoint).
