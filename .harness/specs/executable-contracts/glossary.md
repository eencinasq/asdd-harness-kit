# executable-contracts — Glossary

**Author:** asdd-discovery-agent
**Model/Tool:** claude-opus-5-5
**Date:** 2026-11-27
**Source text:** `.harness/specs/executable-contracts/intent.md` (the only PO input). Comparison: `docs/architecture/domain-model.md`.

Every entry cites the intent section it comes from. Labels: `matches` (domain model has it with this meaning), `new`
(absent from the model), `contradicts`. Code locations are not sources for definitions; they appear only in
`capability.md`.

## Core domain entities

- **Requirement** — an EARS statement with a `REQ-*` id; a MUST requirement is the unit whose coverage this work
  changes. source: intent §1, Outcome. Label: `matches` (domain-model.md "Requirement"). Confidence: high.
- **Feature** — lists the requirements it implements (`req_ids`); DRIFT-03 counts a MUST as covered when a feature lists
  it and a test mentions it. source: intent §1. Label: `matches` ("Feature"). Confidence: high.
- **Binding** — the project's own slot in `quality-gates.project.md` (`Contract command`, `Mutation command`) through
  which a project names its own tool. source: intent Not in scope, Mapped files. Label: `matches` ("Binding").
  Confidence: high.
- **Test binding (requirement-to-test link)** — the link that makes one test "the test that asserts the requirement".
  Today the link is a mention of the id in a test file. source: intent §1, Outcome ("bound to it"), Open questions.
  Label: `new`. Confidence: medium — `ASSUMPTION — CONFIRMATION REQUIRED`: the link is carried by the REQ id in the test
  name, read from a test report (see Open questions Q-G1).
- **Executed test** — a test that ran and passed in a verification run; a comment or a skipped test is not one.
  source: intent §1, Outcome. Label: `new`. Confidence: high (the intent states the contrast).
- **Contract** — an API or interface definition the project declares (OpenAPI; event = AsyncAPI; GraphQL;
  gRPC/protobuf). source: intent §2, Outcome. Label: `new`. Confidence: medium.
- **Contract kind** — the family of a contract (HTTP/OpenAPI, event/AsyncAPI, GraphQL, gRPC/protobuf) a project
  declares. source: intent §2, Outcome ("for the contract kinds a project declares"). Label: `new`. Confidence: medium —
  which kinds are in v1 is open (Q-G2).
- **Contract binding** — a Binding that checks one Contract kind. source: intent Outcome ("a contract binding detects
  schema drift and breaking changes"). Label: `new` as a term; the `Contract command` slot exists under "Binding".
  Confidence: medium.
- **Merge gate** — a CI job that runs the harness checks on a pull request and can block its merge. source: intent §3,
  Outcome. Label: `new`. Confidence: high.
- **Installed project** — the repository the installer wrote into; the outcome requires it to have a merge gate.
  source: intent Outcome. Label: `matches` ("Installed project"). Confidence: high.
- **Installer** — writes files into the Installed project; today writes no CI workflow. source: intent §3. Label:
  `matches` ("Installer"). Confidence: high.
- **Module** — `http-api` is the module whose `openapi` adapter is shallow. source: intent §2. Label: `matches`
  ("Module"). Confidence: high.

## Personas

- **Adopter** — installs the kit and decides whether to make the merge gate a required status check. source: intent §3,
  Not in scope ("the kit reports, the adopter decides"). Label: `matches` (product.md "Adopting engineer" / "Tech Lead
  (adopter)"). Confidence: medium — `ASSUMPTION — CONFIRMATION REQUIRED`: the decision to require the check belongs to
  the Tech Lead (adopter), not every adopting engineer.
- **Architecture reviewer** — scored rubric criterion 1d. source: intent preamble. Label: `new` (not an actor of the
  product; source of the intent only). Confidence: low.

## Domain events

- **Breaking change** — a change to a Contract against the base branch that breaks an existing consumer. source: intent
  §2, Outcome. Label: `new`. Confidence: medium — `ASSUMPTION — CONFIRMATION REQUIRED`: "breaking" is the definition of
  the bound tool (oasdiff, buf), not one the kit writes.
- **Schema drift** — the code's request/response shape no longer matches the declared Contract schema. source: intent
  Outcome. Label: `new`. Confidence: low — the intent does not say whether drift is code-vs-contract or
  contract-vs-base.

## Business rules

- **Covered only through an executed, passing, bound test** — a MUST requirement counts as covered only through a test
  that executed and passed and is bound to it. source: intent Outcome. Label: `new` (sharpens `QG-SPEC-01`, which a
  human applies). Confidence: high.
- **Project binds its own tool** — no contract tool ships as a kit dependency. source: intent Not in scope. Label:
  `matches` (product.md business rule 5). Confidence: high.
- **Unconfigured is not a pass** — implied by the precedent the intent cites. source: intent Not in scope
  ("as with `Contract command` and `Mutation command`"). Label: `matches`. Confidence: medium.
- **The kit reports, the adopter decides** — the kit never changes branch protection. source: intent Not in scope.
  Label: `new`. Confidence: high.

## Metrics

- **Rubric criterion 1d "executable specs and contracts"** — current 1/2. Target not stated. source: intent preamble.
  Label: `new`. Confidence: medium — target 2/2 is `ASSUMPTION — CONFIRMATION REQUIRED`.

## Acronyms

- **REQ** — requirement id prefix. source: intent §1. Label: `matches`.
- **MUST** — requirement priority. source: intent §1. Label: `matches`.
- **CI** — continuous integration. source: intent §3. `PENDING_DEFINITION` in the text; standard expansion assumed.
- **DRIFT-03 / DRIFT-04 / CONVERGE** — spec-drift and converge sensor codes. source: intent §1, Mapped files. Label:
  `matches` (controls.md "Spec drift").

## Terms to avoid

- **"tested"** without qualifier — say **executed test** (ran and passed) or **mentioned** (id appears in a test file).
  source: intent §1.
- **"contract check"** without kind — say which Contract kind and whether it is an existence check (method + path) or a
  schema/breaking-change check. source: intent §2.
- **"CI gate"** for the scheduled audit — `harness-audit.yml.example` is the scheduled audit, not the Merge gate.
  source: intent §3.

## Open questions

1. Test binding: carried by the REQ id in a test-report test name, or by a verification run that lists exercised ids?
   (intent Open questions; capability Q-PO-2)
2. Which Contract kinds are in v1? (capability Q-PO-4)
3. Is Breaking change the bound tool's definition, or must the kit define it? (capability Q-PO-4)
4. Schema drift: code-vs-contract, contract-vs-base, or both? (capability Q-PO-4)
5. Who decides the required status check: the Tech Lead (adopter) only? (capability Q-PO-5)
6. CI expansion is `PENDING_DEFINITION` in the text (assumed standard).
7. Rubric 1d target 2/2 is an assumption.
