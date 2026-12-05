# Spec Validation Report: ci-merge-gate

**Author:** asdd-validation-agent
**Model/Tool:** claude-opus-5-5

| Field | Value |
|-------|-------|
| Report version | 1.0 (first validation; no prior report) |
| Date | 2026-11-27 |
| Requirements validated | `requirements.md` (backfilled on escalation, mtime 2026-11-27T13:29Z): REQ-001…005, AC-001…005, all MUST; EARS text in `spec.md` → Requirements |
| Slice | `ci-merge-gate` (lite → escalated: E1-scope-spread, E5-implementation-blocked) |
| Phase chain (`QG-DEC-09`) | spec gate PASS (sess-ci-merge-gate-002) — Validation may start |
| Gate decision | **PASSED** (`QG-VAL-04`) |
| Risk assessment | LOW for the requirements; MEDIUM for the slice (see Section 9) |
| Validation confidence | 0.85 |
| Uncertainty factors | (1) AC-001…005 are not in EARS form (EARS-001): `QG-SPC-03` makes that a Spec-gate BLOCK, and the Spec gate was passed under lite rules, which have no formal gates — rated MEDIUM here because every AC is a concrete, already-passing check; the Tech Lead may judge it stricter. (2) Global `asdd check` exits 1 on DRIFT-02 / QG-LEARN-04 FAILs attributed to other slices (`asdd check --slice ci-merge-gate` exits 0); session 013 records that this slice's edits reopened DRIFT-02 in other slices. (3) The GitHub template's security posture (NFR-001) has no requirement; judged MEDIUM, not HIGH. |
| Auto-approval eligible | No (escalated slice; MEDIUM findings need Tech Lead sign-off) |
| Findings | BLOCKING 0 · HIGH 0 · MEDIUM 3 · LOW 9 |
| Anti-pattern score | 1.0 ([`anti-patterns.md`](./anti-patterns.md)) |

## Gate Decision

**PASSED** — `QG-VAL-04`: no BLOCKING or HIGH finding in the slice and validation confidence 0.85 ≥ 0.75. `QG-VAL-05`
does not apply (no prior report). The three MEDIUM findings (EARS-001, NFR-001, TRC-001) do not change the decision;
they should be resolved by the Spec Agent with Tech Lead sign-off, and NFR-001 changes a project-owned seed that is
never refreshed, so it is cheapest to fix before the first release that ships `--ci`.

## Summary

The five MUST requirements are specific, testable, and each maps to a passing feature and a test that names its ID;
every behavioral claim was checked in the working tree (installer, doctor, MCP tool, templates, tests) and holds. The
gaps are form and completeness, not correctness: the acceptance criteria are test assertions rather than EARS
statements, `requirements.md` carries no status, and nothing constrains the security posture of the workflow the
Installer writes into an adopter's repository.

## Verification performed (ground truth)

| Claim | Evidence (working tree) |
|-------|-------------------------|
| `--ci` other than github/gitlab fails before any write (REQ-002) | `cli/src/install/options.mjs:66-68` (throws in option parsing); `cli/test/install.sh:703-707` (target stays empty) |
| Create-once write, GitLab existing file untouched + example named (REQ-001) | `cli/src/install/index.mjs:198-208` (`ctx.copyFile(…,'create')`, warn path), called at `:424` from `runInstall`; `cli/test/install.sh:708-734` |
| Examples ship without `--ci` (REQ-002) | `cli/registry/contribution-points.json:422-435` (two `refresh` rows, `self: false`); `cli/test/install.sh:210-213, 424` |
| Tests → sync → check, on PR/MR (REQ-003) | `cli/templates/ci/harness-gates.github.yml:7-9, 22-38`; `cli/templates/ci/harness-gates.gitlab-ci.yml:14-25`; `cli/test/install.sh:693-702` |
| Doctor `ci-gate` warn/ok, `check-config` excluded (REQ-004) | `cli/src/doctor.mjs:32-48` (`RUNS_CHECK`, `ciGateFile`), `:175-183`; `cli/test/install.sh:735-747` |
| `generate_ci_gate` returns the shipped template bytes; unknown provider → error (REQ-005) | `tools/spec-drift/src/audit/ci-templates.ts:14, 22-40`; `tools/spec-drift/src/audit/ci-templates.spec.ts`; package ships `cli/templates/**` and `tools/spec-drift/src/**` (`package.json` → `files`) |
| REQ ↔ feature trace | `asdd knowledge trace req:ci-merge-gate:REQ-00{1..5}`: every REQ has ≥ 1 feature edge (TASK-001…005, all `passing`) |

## Section 1: Ambiguity Detection

| ID | Severity | REQ | Evidence | Correction |
|----|----------|-----|----------|------------|
| AMB-001 | LOW | REQ-002 | "When `asdd install` runs without `--ci`, the Installer … shall ship both merge-gate templates to `.harness/examples/`" — silent on the `--ci` case, yet REQ-001/AC-001 ("prints the example path") rely on the GitLab example existing when `--ci gitlab` is passed. The code ships the examples on every install (`contribution-points.json:422-435`). | Restate: "The Installer shall ship both merge-gate templates to `.harness/examples/` on every install; when `asdd install` runs without `--ci`, it shall write nothing under `.github/` and no `.gitlab-ci.yml`." |
| AMB-002 | LOW | REQ-003 | "shall run the project's tests" — what "the project's tests" are is defined only in `spec.md` → Assumptions (npm when `package.json` exists, otherwise fail with "set this step to your test command"). TL accepted the Node-first step (sess-ci-merge-gate-014). | Add to AC-003: "and when no `package.json` exists the test step exits non-zero with `set this step to the project's test command`". |
| AMB-003 | LOW | REQ-004 | "no file under `.github/workflows/` … runs `asdd check`" — the matching rule (`asdd`/`asdd-harness-kit`/`asdd.mjs` + `check`, not `check-config`, commented lines ignored, top-level `*.y{a,}ml` only) lives in `spec.md` → Assumptions and `doctor.mjs:33`; AC-004 pins only the `check-config` exclusion. | Move the matching rule into REQ-004 or AC-004, including "a commented-out line does not count". |

## Section 2: Duplicate Requirements

None. REQ-001 (with `--ci`) and REQ-002 (without / invalid `--ci`) partition the install cases; REQ-005 restates no
Installer behavior.

## Section 3: Missing Domain Model Definitions

| ID | Severity | REQ | Evidence | Correction |
|----|----------|-----|----------|------------|
| DOM-001 | LOW | REQ-001…004 | "merge-gate templates", "merge gate" — defined in `../executable-contracts/glossary.md` ("Merge gate — a CI job that runs the harness checks on a pull request and can block its merge") but not in `docs/architecture/domain-model.md`. `design.md` → Domain impact records the decision: "None … no Ubiquitous Language term is added"; the write uses the existing Installer policy `create` (project-owned seed) defined at `domain-model.md:19-20`. | No domain change required. Optional: when the Domain Agent next touches the Distribution context, add "Merge gate" as a project-owned seed of the Installer. **Does not need the domain agent for this slice.** |

## Section 4: Conflicting Requirements

None. Checked: REQ-001's `.github/` write against the Installer's "examples only" rule (`cli/src/install/phases.mjs:214`
— that comment scopes to the example rows and still holds) and against the ownership contract ("a file the kit cannot
prove it wrote is never overwritten"): REQ-001 is stricter (never overwritten, even with `--force`), so no conflict.

## Section 5: Undefined Actors or Behaviors

| ID | Severity | REQ | Evidence | Correction |
|----|----------|-----|----------|------------|
| ACT-001 | LOW | REQ-003 | `requirements.md` header: "Actor for REQ-001…003: the Installer"; but REQ-003's subject is "The shipped merge-gate templates", and the runtime actor is the CI provider (GitHub Actions / GitLab CI). | Header: "REQ-003: the shipped templates (executed by the adopter's CI provider)". |
| ACT-002 | LOW | REQ-001 | "When the adopter runs `asdd install <dir> --ci github`" — "adopter" is a `product.md` persona ("Tech Lead (adopter)" / "Adopting engineer"), not a domain-model term; pinned enough for the trigger. | None required; optionally cite the persona. |

## Section 6: EARS Format Violations

| ID | Severity | REQ | Evidence | Correction |
|----|----------|-----|----------|------------|
| EARS-001 | MEDIUM | REQ-001…005 (AC-001…005) | The criteria are test assertions, not EARS statements, e.g. AC-001 "after `asdd install <dir> --ci github`, `.github/workflows/harness-gates.yml` is byte-equal to …"; AC-003 "in each template the non-comment `npm test` line precedes `asdd sync` …". `QG-SPC-03` requires ACs to follow an EARS pattern. Content is precise and each AC is already a passing check, so the risk is conformance, not ambiguity. | Restate each AC with trigger and response, keeping the checks, e.g. AC-001: "When `asdd install <dir> --ci github` runs in a target with no `.github/workflows/harness-gates.yml`, the Installer shall write it byte-equal to `cli/templates/ci/harness-gates.github.yml` and record it in `seeded_files`; when the file exists, the Installer shall leave it byte-equal, also with `--force`." |
| EARS-002 | LOW | REQ-002 | Compound: a normal-path event ("When `asdd install` runs without `--ci`") and an unwanted-behavior case ("when `--ci` names any value other than …, … shall fail") in one requirement. | Split the second clause into the unwanted-behavior pattern: "If `--ci` names a value other than `github` or `gitlab`, then the Installer shall exit non-zero with `unknown --ci: <value>` and write no file." |
| EARS-003 | LOW | REQ-005 | AC-005 requires "an unknown provider returns an error payload", which REQ-005 does not state; the missing-template error payload (`design.md` → Risks, `ci-templates.ts:27-33`) is specified nowhere. | Add: "If `generate_ci_gate` is called with any other provider, or the template file is missing, then it shall return an error payload and no `content`." |

## Section 7: Non-Functional Requirement Quality

| ID | Severity | REQ | Evidence | Correction |
|----|----------|-----|----------|------------|
| NFR-001 | MEDIUM | REQ-001, REQ-003 | No requirement constrains the security posture of the workflow the Installer writes into an adopter's repository. The shipped GitHub template (`cli/templates/ci/harness-gates.github.yml:7-38`) declares no `permissions:` (the job token gets the repository default, which may be read/write on `push`), references actions by mutable major tag (`actions/checkout@v4`, `actions/setup-node@v4`), and installs `asdd-harness-kit` at a version read from the checked-out `project.json`. Because the file is a create-once seed (REQ-001), whatever ships is never refreshed in adopters' repositories. Untrusted PR text is passed through `env:` (`:31-34`), not interpolated into `run:` — that part is correct. | Add an NFR (as behavior, not a design choice): "The shipped merge-gate templates shall request only read access to the repository contents and shall not interpolate pull-request–controlled text into a shell command." Leave tag-vs-SHA pinning to Design. |
| NFR-002 | LOW | REQ-004 | The offline property of `asdd doctor` is implied by the B-12 cut rationale ("adds a network call to an offline doctor") but not stated. | Optional: "The `ci-gate` check shall read local files only (no network)." |

## Section 8: Traceability Gaps

| ID | Severity | REQ | Evidence | Correction |
|----|----------|-----|----------|------------|
| TRC-001 | MEDIUM | all | `requirements.md` has no status line (the domain model's Requirement carries `priority` and `status`; `QG-SPC-04` sets `READY` on a passing Spec gate). Priority is covered ("all MUST"); status is absent, so the "not DRAFT" pre-condition is judged from the manifest spec gate (PASS) instead of the document. | Add `**Status:** READY` (and a Priority column or keep "all MUST") to the header. |
| TRC-002 | LOW | — | The SPT-04 link fix (intent → Problem: "SPT-04 … links a workflow path that does not exist in an installed project"; TASK-003 scope `cli/steering/spec-drift.md`) has no requirement; TASK-003 traces it to "REQ-002, REQ-004 (docs)". | Add an AC under REQ-002: "`SPT-04` in `cli/steering/spec-drift.md` names only paths that exist in an installed project." |
| TRC-003 | LOW | REQ-005 | `capability.md` → B-11: "Open: TASK-004 (`tools/spec-drift`)" — stale; TASK-004 is `passing` (sess-ci-merge-gate-016). | Update to "Done (TASK-004)". |
| TRC-004 | LOW | all | The knowledge graph titles each REQ with the Behavior column ("B-09") instead of the statement (`asdd knowledge trace req:ci-merge-gate:REQ-001` → `"title": "B-09"`), because the table puts Behavior before Statement. | Optional: put the Statement column right after REQ, so searches by behavior text hit the requirement. |

## Section 9: Risk Assessment Details

| ID | Level | Risk | Mitigation / owner |
|----|-------|------|--------------------|
| RSK-001 | MEDIUM | This slice's edits reopened DRIFT-02 on passing features of other open slices (sess-ci-merge-gate-013, -019: microkernel-polish, qa-studio, semgrep-union, steering-conformance, telemetry-phase2). Global `asdd check` currently exits 1 (DRIFT-02 ×4 on TASK-002…005 of other slices, QG-LEARN-04 ×2 on telemetry-emitters); `asdd check --slice ci-merge-gate` exits 0 ("suppressed 3 finding(s) attributable to other slices"). Note: `asdd drift --slice ci-merge-gate --requirements` prints the same DRIFT-02 lines without slice names, which reads as if they were this slice's. | Owners of those slices re-verify; Tech Lead tracks before merge. Not a requirements defect. |
| RSK-002 | MEDIUM | Create-once seed: a later template fix (e.g. NFR-001) never reaches projects that already ran `--ci`. Accepted by the PO (Q-PO-5) and TL (sess-014). | Fix NFR-001 before release; consider a doctor hint when the seed differs from the shipped template (new slice, not this one). |
| RSK-003 | LOW | Doctor false negative when CI runs asdd through a wrapper script. | WARN only, never FAIL (`design.md` → Risks). |
| RSK-004 | LOW | Non-Node projects fail the gate until they edit the test step. | Intended; message names the fix (`harness-gates.github.yml:24-27`). |

## Section 10: Prior Finding Resolution Check

No prior `spec-validation-report.md` for this slice; no dissent recorded for it (`open_dissents: 0`). Lite self-review
was refused by the permission system (sess-ci-merge-gate-015, -019); this is the first independent validation.

## Section 11: Agile Governance Recommendation

- **Model:** Tech Lead sign-off (no PO decision needed: Q-PO-5 already covers the `.github/` write and B-12 is cut).
- **Rationale:** zero BLOCKING/HIGH; three MEDIUM findings are document fixes (EARS-001, TRC-001) and one template
  hardening (NFR-001) that is cheap now and permanent once shipped (RSK-002).
- **SLA:** resolve NFR-001 before the release that ships `--ci`; EARS-001/TRC-001 at the next `requirements.md`
  revision, before QA closes the slice.
- **Next phase:** Design (no domain change needed — DOM-001 is LOW and optional). Design already exists (lite, WARN
  acknowledged by TL override sess-ci-merge-gate-014).
