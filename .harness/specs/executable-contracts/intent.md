# executable-contracts — Intent

Narrowed to SCOPE-02 (contract depth) by PO decision 2026-11-27 (Q-PO-1): ad-hoc work from the 3.15.0 architecture
review, not a bet. The other two outcomes moved to their own slices: `ci-merge-gate` (installed merge gate) and
`req-test-binding` (executed requirement coverage). [`capability.md`](capability.md) still holds the audit and the split
for all three and must be rewritten for this scope when Discovery reruns.

Problem: the API contract check is shallow and never reaches a merge. The `http-api` module's `openapi` adapter only
checks that each cited `METHOD /path` exists in an OpenAPI JSON (`cli/modules/http-api/adapters/openapi.mjs:77-100`). A
bound `Contract command` can already run any tool (non-zero exit = drift, `:52-75`), but adapters run only through the
MCP tool `verify_spec_compliance` (`tools/spec-drift/src/audit/audit.service.ts:265-341`); `asdd check` and `asdd drift`
never call them, so no contract finding can block a merge. There is nothing for AsyncAPI, GraphQL, or gRPC.

Outcome: for each contract kind a project binds, `asdd check` reports schema drift or a breaking change against the
drift base; a declared kind with nothing bound is `unconfigured`, which is not a pass.

PO decisions (Q-PO-4):
- The project binds its own tools; the kit builds no diff engine. The single `Contract command` slot becomes named
  commands per kind (`openapi=…`, `asyncapi=…`, `graphql=…`, `proto=…`).
- Each command receives the drift base (`Drift base branch` / `HARNESS_DRIFT_BASE`) and runs from `asdd check`, not only
  from MCP.
- "Breaking change" means what the bound tool reports; "schema drift" means the contract compared with the base branch.
- The OpenAPI method-and-path existence check stays as the zero-config fallback.
- v1 runs any bound kind, with documented examples for OpenAPI (`oasdiff`) and protobuf (`buf breaking`).

Mapped files:
- `cli/modules/http-api/adapters/openapi.mjs`, `cli/modules/http-api/adapters/openapi.test.mjs`,
  `cli/modules/http-api/module.json`, `cli/modules/README.md`.
- `cli/src/harness/` — the contract run from `asdd check` (file named in Design) and its test; `check-invariants.mjs`.
- `tools/spec-drift/src/audit/audit.service.ts` — the same per-kind commands from `verify_spec_compliance`.
- `cli/templates/bindings/quality-gates.project.md`, `.harness/steering/quality-gates.project.md` — per-kind slots.
- `cli/steering/quality-gates.exec.md`, `.harness/steering/quality-gates.exec.md` — the contract finding rule.
- `README.md`, `cli/README.md`, `docs/architecture/domain-model.md` — terms Contract kind, Contract binding, Breaking
  change, Schema drift.

Not in scope: running a mock server or consumer-driven contract tests (Pact), a later Shift-Left slice; shipping a
contract tool as a kit dependency; the merge gate and requirement coverage (their own slices).
