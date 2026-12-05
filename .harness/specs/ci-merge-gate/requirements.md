# ci-merge-gate — Requirements (backfilled from lite spec.md on escalation)

**Author:** asdd-lite-agent
**Model/Tool:** claude-opus-5-5

The EARS statements are those of [`spec.md`](./spec.md) → Requirements, unchanged (all MUST). Actor for REQ-001…003:
the Installer (`asdd install`); REQ-004: `asdd doctor`; REQ-005: the spec-drift MCP tool `generate_ci_gate`.

| REQ | Behavior | Statement (short) | Acceptance criterion | Task |
|-----|----------|-------------------|----------------------|------|
| REQ-001 | B-09 | `--ci github\|gitlab` creates the workflow from the shipped template when missing; never overwrites | AC-001: after `asdd install <dir> --ci github`, `.github/workflows/harness-gates.yml` is byte-equal to `cli/templates/ci/harness-gates.github.yml` and listed in `seeded_files`; a project edit survives a rerun with `--force`; `--ci gitlab` with an existing `.gitlab-ci.yml` leaves it byte-equal and prints the example path | TASK-001 |
| REQ-002 | B-09 | Without `--ci`: nothing under `.github/`, no `.gitlab-ci.yml`, templates in `.harness/examples/`; a bad `--ci` fails before any write | AC-002: a plain install has no `.github/` and no `.gitlab-ci.yml`, and both `.harness/examples/harness-gates.*.example` equal the templates; `--ci=jenkins` exits non-zero with `unknown --ci: jenkins` and the target stays empty | TASK-001, TASK-003 |
| REQ-003 | B-09 | Templates run on pull requests: project tests, then `asdd sync`, then `asdd check` | AC-003: in each template the non-comment `npm test` line precedes `asdd sync`, which precedes `asdd check`, and the trigger names `pull_request` / `merge_request_event` | TASK-001 |
| REQ-004 | B-10 | `asdd doctor` `ci-gate` WARN with the next step and "required status check" until a CI file runs `asdd check`; ok with its path | AC-004: doctor prints `warn  ci-gate: no CI file runs asdd check` naming `--ci github\|gitlab` and `required status check` when no workflow/`.gitlab-ci.yml` runs it (`check-config` alone does not count); `ok    ci-gate: <path> runs asdd check` otherwise | TASK-002, TASK-003 |
| REQ-005 | B-11 | `generate_ci_gate` returns the content of the same shipped template file | AC-005: for `github` and `gitlab`, `content` equals the bytes of `cli/templates/ci/harness-gates.github.yml` / `harness-gates.gitlab-ci.yml`; an unknown provider returns an error payload | TASK-004 |

Tests that name these IDs: `cli/test/install.sh` (REQ-001…004), `cli/test/registry.test.mjs` (REQ-002),
`tools/spec-drift/src/audit/ci-templates.spec.ts` (REQ-005). B-12 is cut (Tech Lead, 2026-11-27).
