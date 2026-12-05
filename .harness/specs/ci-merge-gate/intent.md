# ci-merge-gate — Intent

Split from `executable-contracts` (SCOPE-03; PO decision 2026-11-27, ad-hoc work from the 3.15.0 architecture review,
not a bet). Audit and evidence: [`../executable-contracts/capability.md`](../executable-contracts/capability.md).
Order: first of the three slices; `req-test-binding` depends on this workflow running the tests before `asdd check`.

Problem: an installed project has no CI that blocks a merge. The installer never writes to the target's `.github/`
(`cli/src/install/phases.mjs:214`); examples go to `.harness/examples/` (`cli/registry/contribution-points.json:409-417`);
`generate_ci_gate` returns text only (`tools/spec-drift/src/audit/ci-templates.ts:58-66`); `asdd doctor` has no CI check
(`cli/src/doctor.mjs:38-162`). SPT-04 (`cli/steering/spec-drift.md:43`) links a workflow path that does not exist in an
installed project.

Outcome: an installed project can get a merge-gate workflow that runs its tests, then `asdd sync` and `asdd check`, on
pull requests; `asdd doctor` warns when no CI file runs `asdd check` and says to make the job a required status check.

PO decisions (Q-PO-5):
- The installer writes `.github/workflows/harness-gates.yml` (or the GitLab job) only when the adopter passes
  `--ci github|gitlab`; written once, then project-owned (never overwritten). Without the flag it ships to
  `.harness/examples/` only. This is a deliberate exception to "the installer never touches `.github/`".
- `asdd doctor` reports `ci-gate` WARN until some CI file runs `asdd check`, with the next step.
- One template source for the installer and `generate_ci_gate`.
- Cuttable: with `gh` available, `asdd doctor` reports whether the job is a required status check, else `unknown`.

Mapped files:
- `cli/src/install/` (the `--ci` option and the workflow write), `cli/registry/contribution-points.json`.
- `cli/src/doctor.mjs` — the `ci-gate` check.
- `tools/spec-drift/src/audit/ci-templates.ts` — reads the shared template (format only this file; never run a
  folder-wide formatter over `tools/spec-drift`).
- A shipped workflow template under `cli/templates/` (new).
- `cli/steering/spec-drift.md`, `.harness/steering/spec-drift.md` — the SPT-04 link.
- `cli/test/install.sh`, `README.md`, `cli/README.md`.

Not in scope: changing branch protection on a remote repository (the kit reports, the adopter decides); CI providers
other than GitHub and GitLab.
