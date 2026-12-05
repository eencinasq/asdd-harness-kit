# req-test-binding — Intent

Split from `executable-contracts` (SCOPE-01; PO decision 2026-11-27, ad-hoc work from the 3.15.0 architecture review,
not a bet). Audit and evidence: [`../executable-contracts/capability.md`](../executable-contracts/capability.md).
Depends on `ci-merge-gate`: its workflow runs the tests (writing the report) before `asdd check`.

Problem: a requirement counts as tested when any test file mentions its id. `mentionedRequirementIds`
(`cli/src/harness/drift-lib.mjs:298-315`) runs `\b<id>\b` over the full text of every test file; DRIFT-03 counts a MUST
as covered when a feature lists it and a test mentions it (`:470`). The same function feeds CONVERGE-02
(`converge-lib.mjs:56-66`, run by `asdd check` at `check-invariants.mjs:98-103`), `spec-source-lib.mjs:42-53`, and the
DRIFT-01 test exemption (`drift-lib.mjs:409`). REQ ids are not slice-scoped, so another slice's test can cover a
requirement (`docs/agent-failure-log.md:40`, `drift:req-id-collision-across-slices`). No harness code reads test results.

Outcome: a MUST requirement counts as covered only when a test bound to it, in its own slice, executed and passed in the
project's test report.

PO decisions:
- Q-PO-2 binding: a new `Test report` binding points to JUnit XML (`node --test`, jest-junit, pytest, Surefire,
  go-junit-report). A test case binds to a REQ when its name contains the REQ id (the TDD skill's convention,
  `cli/skills/test-driven-development/SKILL.md:41-42`), and to a slice when its file is inside the `scope_paths` of a
  feature that lists that id. Only a passing case counts; failed, skipped, or absent do not.
- Q-PO-3 severity: with the binding unfilled, keep the mention rule but label it `mention-only` (WARN), never executed
  coverage. With it bound and no passing case: DRIFT-03 FAIL and CONVERGE-02 FAIL. A missing or unreadable report is
  `unconfigured` or `error`, never covered. CI, where the report is produced in the same job, is the authoritative run.

Mapped files:
- `cli/src/harness/drift-lib.mjs`, `cli/src/harness/converge-lib.mjs`, `cli/src/harness/spec-source-lib.mjs` and their
  tests; vendored copies via `asdd kit vendor`.
- `cli/templates/bindings/quality-gates.project.md`, `.harness/steering/quality-gates.project.md` — `Test report` slot.
- `cli/steering/quality-gates.exec.md`, `.harness/steering/quality-gates.exec.md` — DRIFT-03/04 and QG-SPEC wording.
- `cli/agents/asdd-qa-agent.md`, `cli/skills/test-driven-development/SKILL.md`.
- `README.md`, `cli/README.md`, `docs/architecture/domain-model.md` — terms Test report, Test binding, Executed test.

Not in scope: report formats other than JUnit XML in v1; mutation testing (already `asdd mutate`); contract checks
(`executable-contracts`).
