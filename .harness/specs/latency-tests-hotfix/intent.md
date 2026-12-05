# Intent: latency-tests-hotfix

## Source

- **Pitch ID:** ad-hoc (cooldown fix) — Tech Lead decision 2026-11-26
- **Scope ID:** none

## Problem

The SP-002 full suite (`npm test`) fails 4 latency assertions (p99 ≤ 50 ms) in `cli/src/harness/command-gate.test.mjs`,
`cli/src/harness/telemetry-lib.test.mjs` and `cli/src/harness/telemetry-observe.test.mjs` because those files run in
the same parallel `node --test` invocation as ~45 other test files. The same files pass in isolation (3/3 serial runs,
135/135). The BLOCK stops slice `qa-studio` at Task Planning (failure-log signature
`test-suite:latency-p99-under-parallel-load`).

## Desired Outcome

`npm test` exits 0 with the latency budgets unchanged: the three latency-sensitive files run in their own serial
`node --test --test-concurrency=1` step after the parallel step.

## Must-have outcomes

- **MH-01:** When `npm test` runs, the three latency-sensitive test files shall run in a separate serial step, and the full suite shall report 0 failures.

## No-gos

- No change to any latency threshold or test body; no test skipped or removed.

## Mapped files

- `package.json` (`scripts.test` only)
- Slice records: `.harness/specs/latency-tests-hotfix/**`, `.harness/features/latency-tests-hotfix.features.json`, `.harness/state/slices/latency-tests-hotfix/sessions/**`

## Depends on

- none
