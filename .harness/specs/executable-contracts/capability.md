# Capability: executable contracts (split proposal)

**Author:** asdd-discovery-agent
**Model/Tool:** claude-opus-5-5
**Date:** 2026-11-27
**Status:** DRAFT — AWAITING CLARIFICATION. `SCOPE_SPLIT_REQUIRED`: the intent holds three observable outcomes. This file
is the evidence and the proposed split for the PO; it is not one capability for all three, and the Spec agent shall not
start from it. Gate: BLOCK (`QG-DIS-01`, confidence 0.60).

## Category
IMPROVEMENT — three sensor gaps found by an architecture review of 3.15.0 (rubric criterion 1d = 1/2).

## Scope
- Pitch ID: ad-hoc (architecture review of 3.15.0; the intent has no `Source` section and no betting state —
  `ASSUMPTION — CONFIRMATION REQUIRED`, Q-PO-1)
- Scope ID: none yet — proposed SCOPE-01, SCOPE-02, SCOPE-03 below
- Scope class: must_have for each proposed scope (the intent's Outcome sentence names all three)

## Problem Statement

The kit's spec-first promise is that the spec and the API contracts are executable and that a deterministic harness
validates them before merge. Three sensors check the shape of that link, not the link:

1. **Requirement coverage is a text match.** `mentionedRequirementIds` (`cli/src/harness/drift-lib.mjs:298-315`) reads
   every test file and records a REQ id when the regex `\b<id>\b` (`:301`) matches anywhere in the text — a comment or a
   skipped test is enough. DRIFT-03 counts a MUST as covered when a feature lists it and a test mentions it
   (`drift-lib.mjs:470`); DRIFT-04 warns when no test mentions it (`:479-483`). The same function feeds CONVERGE-02
   (`converge-lib.mjs:37`, `:56-66`, WARN unless `--strict`), which `asdd check` runs (`check-invariants.mjs:98-103`),
   the spec-source coverage view (`spec-source-lib.mjs:42-53`), and the DRIFT-01 exemption for unmapped test files
   (`drift-lib.mjs:409`). REQ ids are per-slice but the match is repository-wide, so a test from another slice covers a
   REQ with the same number: recorded failure `drift:req-id-collision-across-slices` (`docs/agent-failure-log.md:40`,
   slice kit-hygiene OBS-001). The only executed-test rule is human: `QG-SPEC-01` (`cli/steering/quality-gates.exec.md:32`)
   and the QA agent charter (`cli/agents/asdd-qa-agent.md:51`).
2. **The contract check is shallow and off the merge path.** The `openapi` adapter
   (`cli/modules/http-api/adapters/openapi.mjs`) either runs the bound `Contract command` and treats a non-zero exit as
   drift (`:52-75`, `:106-107`), or, with only `OpenAPI spec` bound, checks that each `METHOD /path` a requirement cites
   exists in the JSON (`:77-100`; operations are method + normalized path only, `:87-90`). Schemas, status codes, and
   breaking changes are checked only if the project's own command does it; there is no adapter for AsyncAPI, GraphQL,
   or protobuf (`cli/modules/http-api/module.json` contributes one adapter). The adapter runs only through the
   `spec-drift` MCP tool `verify_spec_compliance` (`tools/spec-drift/src/audit/audit.service.ts:265-286` loads adapters,
   `:289-341` runs them); `asdd check` and `asdd drift` never call it, so even a strong contract command cannot block a
   merge.
3. **No merge gate is installed.** The installer never touches the target's `.github/`
   (`cli/src/install/phases.mjs:214`); the two examples go to `.harness/examples/`
   (`cli/registry/contribution-points.json:409-417`), and `harness-audit.yml.example` is the scheduled audit. The only
   merge-gate text is returned by `generate_ci_gate` (`tools/spec-drift/src/audit/ci-templates.ts:6-55`; text only,
   "Write the file only when a mapped task names this path", `:58-66`). `asdd doctor` has no CI check (its check ids:
   node, git, npm, codegraph, semgrep, gh, project, install, changed, kit-files, kit-dirs, cli, legacy-cli, gitignore,
   legacy, kit, bindings, knowledge, harness-deps — `cli/src/doctor.mjs:38-162`). Nothing tells the adopter to make the
   job a required status check. Side finding: `SPT-04` (`cli/steering/spec-drift.md:43`) links
   `.github/workflows/harness-audit.yml.example`, a path that does not exist in an installed project.

## Business Context

Rubric criterion 1d scores 1/2; the three gaps are the stated reasons. The kit's product principle "machine-checkable
over prose: a rule that matters gets a sensor in `asdd check`" (`.harness/steering/product.md`) is not met for coverage
(gap 1) and contracts (gap 2), and the sensors that exist do not reach a merge decision (gap 3). The mutation-testing
slice (3.15.0) added test strength on top of the mention rule but left the mention rule itself in place
(`.harness/specs/mutation-testing/capability.md`, Problem).

## Current implementation audit

| Area | Status | Evidence | Decision it informs |
|---|---|---|---|
| REQ ↔ test link | `partial` (mention only) | `drift-lib.mjs:298-315`, `:470`; `converge-lib.mjs:56-66` | SCOPE-01 binding mechanism |
| Cross-slice REQ id collision | `conflicting` | `drift-lib.mjs:301` (no slice qualifier); `agent-failure-log.md:40` | SCOPE-01 namespacing |
| Test-to-REQ convention | `implemented` (guide) | `cli/skills/test-driven-development/SKILL.md:41-42` (REQ id in the test name), `:75` (`grep -rl`) | SCOPE-01 reuses the test-name convention |
| Executed-test rule | `partial` (human only) | `quality-gates.exec.md:32` (`QG-SPEC-01`); `asdd-qa-agent.md:51` | SCOPE-01 turns it into a sensor |
| Test results read by any harness code | `missing` | no JUnit/TAP reader under `cli/src`; `tools/qa-studio` reads Allure/Bruno results but is a kit tool outside the harness | SCOPE-01 is new code; possible reuse is a design question |
| OpenAPI existence check | `implemented`, verification `unknown` beyond `openapi.test.mjs` | `openapi.mjs:77-100` | SCOPE-02 keeps it as zero-config fallback |
| Schema / status / breaking change | `missing` (unless the project's command does it) | `openapi.mjs:52-75` | SCOPE-02 binding vs built-in |
| AsyncAPI / GraphQL / protobuf | `missing` | `module.json` `contributes.adapters` = `adapters/` (one file) | SCOPE-02 v1 kinds |
| Contract check on the merge path | `missing` | adapters only in `audit.service.ts:289-341` (MCP) | SCOPE-02 wiring into `asdd check` |
| CI merge gate in installed project | `missing` | `phases.mjs:214`; `contribution-points.json:409-417` | SCOPE-03 |
| Merge gate text | `implemented` (MCP text only) | `ci-templates.ts:6-66` | SCOPE-03 single template source |
| Doctor CI check | `missing` | `doctor.mjs:38-162` | SCOPE-03 |
| Kit's own merge gate | `implemented`; required-check status `unknown` | `.github/workflows/harness-invariants.yml` (`pull_request`, `asdd check --record`) | dogfooding of SCOPE-03 |
| Harness state | slice `executable-contracts`, phase `discovery`, mode `full`, no features | `.harness/state/slices/executable-contracts/manifest.json` | next agent |

## Proposed split (`SCOPE_SPLIT_REQUIRED`)

Discovery does not split; this is a proposal for `product-delivery` or the PO (Q-PO-1). Each scope has one observable
outcome and can ship and be demonstrated alone. Split by outcome, not by layer.

| Proposed scope | Slice (proposed) | One observable outcome | Mapped files (narrowed from the intent) | Mode |
|---|---|---|---|---|
| SCOPE-01 Executed requirement coverage | `req-test-binding` (new) | `asdd drift --requirements`, `asdd converge`, and `asdd check` count a MUST requirement as covered only when a test bound to that requirement in that slice executed and passed in the bound test report | `cli/src/harness/drift-lib.mjs`, `converge-lib.mjs`, `spec-source-lib.mjs` (+ tests), `cli/templates/bindings/quality-gates.project.md`, `cli/steering/quality-gates.exec.md`, `cli/agents/asdd-qa-agent.md`, `cli/skills/test-driven-development/SKILL.md`, vendored copies via `asdd kit vendor` | full (changes a sensor's meaning for every slice) |
| SCOPE-02 Contract depth | `executable-contracts` (this slice, narrowed) | For each contract kind a project binds, `asdd check` reports schema drift or a breaking change against the drift base as a finding, and an unbound declared kind as `unconfigured` | `cli/modules/http-api/adapters/openapi.mjs` (+ test), `module.json`, `cli/src/harness/` (contract run from `asdd check`), `tools/spec-drift/src/audit/audit.service.ts`, bindings template, `quality-gates.exec.md`, `cli/modules/README.md` | full |
| SCOPE-03 Installed merge gate | `ci-merge-gate` (new) | An installed project has a CI workflow that runs `asdd check` on pull requests, and `asdd doctor` reports when it is missing and tells the adopter to make it a required status check | `cli/src/install/`, `cli/registry/contribution-points.json`, `cli/src/doctor.mjs`, `tools/spec-drift/src/audit/ci-templates.ts`, a shipped workflow template, `cli/steering/spec-drift.md` (`SPT-04` link), `README.md`, `cli/test/install.sh` | lite candidate (one module of the installer + doctor), `--full` only if the PO wants the `.github/` write policy recorded as a design decision |

Recommended order: SCOPE-03 first (smallest; it is the path that makes the other two block a merge), then SCOPE-01,
then SCOPE-02. Dependency: SCOPE-01 needs a test report in CI, so SCOPE-03's workflow template must run the project's
tests (writing the report) before `asdd check`; SCOPE-02 needs no other scope to work locally.

## Actors
- Coding agent: writes tests that carry the REQ id; runs `asdd check` / `asdd converge` before setting a feature
  `passing`.
- QA agent (`asdd-qa-agent`): applies `QG-SPEC-*` coverage; today counts executed tests by hand.
- Adopting engineer: installs the kit, fills the `Test report` (proposed) and contract bindings, runs `asdd doctor`.
- Tech Lead (adopter): owns the bindings and decides whether the merge gate is a required status check
  (`ASSUMPTION — CONFIRMATION REQUIRED`).
- Kit maintainer: dogfoods the change on the kit's own slices and CI.

## Domain Entities Involved
- Requirement (matches): its MUST coverage changes meaning (SCOPE-01).
- Feature (matches): `req_ids` and `scope_paths` scope which tests may cover a REQ (SCOPE-01).
- Binding (matches): new slots `Test report` (SCOPE-01) and per-kind contract commands (SCOPE-02).
- Gate rule (matches): `QG-SPEC-01` gains a sensor; a new or amended `QG-*` rule carries the contract finding.
- Module (matches): `http-api` (SCOPE-02).
- Installer, Installed project (match): SCOPE-03.
- New terms flagged for the Domain phase (`glossary.md`): Test binding, Executed test, Contract kind, Contract binding,
  Breaking change, Schema drift, Merge gate. Test report is a further new term. No new entity is adopted here.

## Functional Scope (Behaviors)

All behaviors are `PROPOSED — VALIDATION REQUIRED` until the PO answers Q-PO-1…5; each carries its proposed scope.

- **B-01 (SCOPE-01).** When the `Test report` binding is filled and a slice is in `qa` or `knowledge` (or
  `--requirements` is passed), `asdd drift` shall count a MUST requirement as covered only when the report holds a test
  case that names that REQ id, belongs to that slice (Q-PO-2), and passed; a failed, skipped, or absent case leaves it
  uncovered (DRIFT-03 FAIL).
- **B-02 (SCOPE-01).** When a feature is `in_progress` or `passing` and lists a REQ id, `asdd converge` shall report
  CONVERGE-02 when the bound report has no passing case for that id in that slice.
- **B-03 (SCOPE-01).** When the `Test report` binding is unfilled, the sensors shall keep the mention rule and shall
  label the result `mention-only` (WARN), never as executed coverage (Q-PO-3).
- **B-04 (SCOPE-01).** When a bound report file is missing or unreadable, the sensors shall report it as `unconfigured`
  or `error`, never as covered.
- **B-05 (SCOPE-02).** When a project binds a command for a contract kind, `asdd check` shall run it for slices in
  `implementation` or `qa` and shall report a non-zero exit as a contract finding that names the kind and, when the
  output cites `METHOD /path`, the requirement that cites it.
- **B-06 (SCOPE-02).** When a contract command runs, it shall receive the drift base ref (`Drift base branch` /
  `HARNESS_DRIFT_BASE`) so the bound tool can compare against the base branch.
- **B-07 (SCOPE-02).** When the project declares a contract kind with no bound command, the check shall report that kind
  as `unconfigured`, which is not a pass.
- **B-08 (SCOPE-02).** When only `OpenAPI spec` is bound, the existing method-and-path existence check shall keep
  working unchanged.
- **B-09 (SCOPE-03).** When the adopter installs the kit, the Installer shall provide a merge-gate workflow (path policy:
  Q-PO-5) that runs the project's tests and then `asdd sync` and `asdd check` on pull requests.
- **B-10 (SCOPE-03).** When `asdd doctor` runs in an installed project with no CI file that runs `asdd check`, it shall
  report `ci-gate` WARN with the next step, including making the job a required status check.
- **B-11 (SCOPE-03).** When `generate_ci_gate` is called, it shall return the same workflow text the Installer ships
  (one template source).
- ~ **B-12 (SCOPE-03, nice-to-have, cuttable).** When `gh` is available and authenticated, `asdd doctor` shall report
  whether the merge-gate job is a required status check on the default branch; otherwise it reports `unknown`.

## Out of Scope
- Running a mock server or consumer-driven contract tests (Pact) — a later Shift-Left slice (intent).
- Changing branch protection on a remote repository; the kit reports, the adopter decides (intent).
- Shipping a contract tool, test reporter, or XML library as a kit dependency (intent; product.md rule 5).
- A built-in breaking-change differ for any contract kind (recommended; Q-PO-4).
- Test strength (mutation) — done in slice `mutation-testing`.
- Fixing the pre-existing DRIFT-02 findings of slice `telemetry-phase2`.

## Non-Functional Requirements
### Performance
- SCOPE-01: reading the bound test report adds at most 1 s to `asdd check` for a report of 5,000 test cases on the
  kit's CI runner (`ubuntu-latest`). `ASSUMPTION — CONFIRMATION REQUIRED` (no baseline measured).
- SCOPE-02: a contract command keeps the existing 300 s timeout (`openapi.mjs:19`); a timeout is `error`, not a pass.
### Security
- Contract and test-report bindings are project-owned files edited by the Tech Lead; the commands run with `shell: true`
  as today (`openapi.mjs:53`). Classification: Internal.
- The shipped workflow passes PR fields through `env:`, never interpolated into `run:` (as `ci-templates.ts:27-30`
  already does), and requests no secrets (`SEC-04`, `SEC-09`).
- No new runtime dependency (product.md rule 5); report parsing is dependency-free.

## Success Metrics
- Rubric criterion 1d: 1/2 → 2/2 at the next architecture review (`ASSUMPTION — CONFIRMATION REQUIRED`).
- SCOPE-01: fixtures where the REQ id appears only in a comment, a skipped test, a failing test, or another slice's test
  count 0 MUST requirements as covered; the failure signature `drift:req-id-collision-across-slices` does not recur.
- SCOPE-02: a fixture with a breaking OpenAPI change against the base yields one contract finding from `asdd check`; an
  unbound declared kind yields `unconfigured`.
- SCOPE-03: `cli/test/install.sh` finds the merge-gate workflow (or its example, per Q-PO-5) in a fresh install;
  `asdd doctor` prints `ci-gate` WARN in an installed project without it.

## Open Questions

Questions for the PO (at most five). Each has the evidence, the impact of a wrong guess, a recommended default, and the
smallest useful answer.

- **Q-PO-1 — Split and source.** Evidence: three outcomes in one Outcome sentence; each maps to different code
  (Problem 1-3). Impact: one slice would exceed AP-7 (mega-capability) and block on the slowest scope. Recommended:
  split into three slices as in the table; keep `executable-contracts` for SCOPE-02; record the source as ad-hoc
  (architecture review), not a bet. Answer: "split as proposed" / "keep one" / other names.
- **Q-PO-2 — How a test binds to a REQ.** Evidence: TDD skill puts the REQ id in the test name
  (`SKILL.md:41-42`); no harness code reads test results. Impact: picks the reader and what every adopter must
  configure. Recommended: a `Test report` binding (a JUnit XML path or glob, the format most runners emit: `node --test
  --test-reporter=junit`, jest-junit, pytest `--junitxml`, Surefire, go-junit-report). A case binds to a REQ when its
  name holds the id; it belongs to the slice when its file lies in a `scope_paths` entry of a feature that lists the
  id. Answer: "JUnit report" / "verification run lists ids" / other.
- **Q-PO-3 — Severity when not bound or stale.** Evidence: precedents treat unbound as `unconfigured`, INFO or WARN,
  never a pass (`quality-gates.project.md` template, `Mutation command`). Impact: a hard FAIL breaks every adopter who
  has not filled the binding. Recommended: unbound → keep the mention rule labelled `mention-only` (WARN); bound → no
  passing case is DRIFT-03 FAIL and CONVERGE-02 FAIL; CI is the authoritative run (report produced in the same job).
  Answer: "as recommended" / "FAIL when unbound".
- **Q-PO-4 — Contract kinds and mechanism.** Evidence: `Contract command` already exists; adapters run only through
  MCP (`audit.service.ts:289-341`). Impact: built-in diffing would add per-kind parsers against product.md rule 5.
  Recommended: binding, not built-in; replace the single slot with named per-kind commands (`openapi=…`,
  `asyncapi=…`, `graphql=…`, `proto=…`, like `Audit commands`), documented examples for oasdiff, AsyncAPI CLI diff,
  graphql-inspector, `buf breaking`; v1 runs any bound kind and ships examples for OpenAPI and protobuf; run from
  `asdd check`, not MCP only; schema drift means contract-vs-base. Answer: kinds for v1, and "binding" / "built-in".
- **Q-PO-5 — Where the merge gate goes.** Evidence: the Installer never touches `.github/` (`phases.mjs:214`); product
  rule 1 (never overwrite a project-owned file). Impact: writing into `.github/` changes an installer convention and can
  surprise adopters. Recommended: write `.github/workflows/harness-gates.yml` (or the GitLab job) only with an explicit
  `--ci github|gitlab` install option, as a create-once project-owned file; otherwise ship it to `.harness/examples/`;
  `asdd doctor` warns in both cases until a CI file runs `asdd check`; required-check status via `gh` is nice-to-have
  (B-12). Answer: "opt-in flag" / "always write" / "example + doctor only".

## Confidence Score
0.60 — BLOCK (`QG-DIS-01`). Uncertainty factors: three outcomes in one intent (`SCOPE_SPLIT_REQUIRED`); five PO
decisions open (Q-PO-1…5); seven new domain terms; no betting state in the intent; NFR targets are assumptions; anti-
pattern AP-7 (mega-capability) unresolved until the split (`anti-patterns.md`).
