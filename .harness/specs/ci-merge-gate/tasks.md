# ci-merge-gate — Tasks

**Author:** asdd-lite-agent
**Model/Tool:** claude-opus-5-5

Single wave, serial (lite). Boundary check for every implementation task (`domain-layer.project.md`): `npm test`
(Gate command) and `semgrep --test .semgrep` + `semgrep --config .semgrep --error` when Semgrep is installed.

| Task | Requirements | Scope | Verification |
|------|--------------|-------|--------------|
| TASK-001 Shared merge-gate templates and `asdd install --ci github\|gitlab` (create-once), examples otherwise | REQ-001, REQ-002, REQ-003 | `cli/templates/ci/`, `cli/src/install/options.mjs`, `cli/src/install/index.mjs`, `cli/registry/contribution-points.json`, `cli/versions.json`, `cli/test/install.sh` | `bash cli/test/install.sh`; `node --test cli/test/registry.test.mjs cli/test/cli.test.mjs` |
| TASK-002 `asdd doctor` `ci-gate` check | REQ-004 | `cli/src/doctor.mjs`, `cli/test/install.sh` | `bash cli/test/install.sh`; `node cli/bin/asdd.mjs doctor . --json` (kit repo: ok) |
| TASK-003 SPT-04 names the installed path; `cli/README.md` documents `--ci` and `ci-gate` | REQ-002, REQ-004 (docs) | `cli/steering/spec-drift.md`, `cli/README.md` | `node cli/bin/asdd.mjs kit self --check`; `node cli/bin/asdd.mjs kit guidance` |
| TASK-004 `generate_ci_gate` reads the shared template | REQ-005 | `tools/spec-drift/src/audit/ci-templates.ts`, `tools/spec-drift/src/audit/ci-templates.spec.ts` | `cd tools/spec-drift && node --import tsx --test src/audit/ci-templates.spec.ts && npx tsc --noEmit && npx biome check src/audit/ci-templates.ts` |
| TASK-005 Root `README.md`: `--ci`, `ci-gate`, `generate_ci_gate` row | REQ-001, REQ-004, REQ-005 (docs) | `README.md` | `node cli/bin/asdd.mjs kit guidance` |

TASK-004 and TASK-005 leave `cli/` (`tools/`, `README.md`): starting either opens `E1-scope-spread`. Per the design
risk, the slice is escalated before TASK-004 starts.

B-12 (required-status-check query through `gh`) is cut — see `spec.md` → Assumptions.
