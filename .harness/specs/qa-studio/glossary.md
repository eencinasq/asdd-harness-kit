# Glossary: qa-studio

**Author:** asdd-discovery-agent · **Model/Tool:** claude-opus-5-5 · 2026-11-25 · rev 2 (Tech Lead/PO decisions Q-1…Q-10, `capability.md`)
**Rev 4 additions (spec 1.2.0, validation decisions `sess-qa-studio-008`):** the entries Generation brief and Results location, by asdd-spec-agent, claude-opus-5-5, 2026-11-26.
**Rev 3 additions (section "Spec terms"):** **Author:** asdd-spec-agent · **Model/Tool:** claude-opus-5-5 · 2026-11-25. These are terms that `requirements.md` uses and that capability rev 2 states without defining them as glossary entries.
**Source text:** `.harness/specs/qa-studio/intent.md` (cited as `intent §<section>`). **Model:** `docs/architecture/domain-model.md`.

The kit's domain model covers the harness only (contexts *Process* and *Distribution*). Every QA Studio term below is
`new` to it; decided (Q-8): they form a separate bounded context "QA Studio (kit tool)", written by the Domain agent. Term **Requirement** is the exception:
it already exists in the model with a narrower meaning (see Conflicts).

## Core domain entities

- **Test case**: a scenario that verifies one requirement, of kind positive, negative or boundary, and of type web or API; proposed by QA Studio, edited and approved by the QA automation engineer, stored as one YAML file `qa/cases/<requirement-ref>/TC-NNN.yaml` (id, title, requirement_ref, kind, type, priority, preconditions, steps, expected, status; Q-2) and traced to its requirement reference. Lifecycle: proposed → approved (→ automated). source: intent §Must-have MH-02, MH-03, MH-05. label: new. confidence: high. The states between "proposed" and "approved" (draft, rejected, deprecated) are ASSUMPTION — CONFIRMATION REQUIRED.
- **Requirement reference**: the identifier a test case is traced to (a story or acceptance criterion; `REQ-NNN` when the harness adapter is used). source: intent §MH-02, §Nice-to-haves. label: new — the QA Studio term, kept distinct from the model's `Requirement` (Q-8). confidence: high. Sources in v1: Markdown/plain-text AC, `REQ-NNN` via the harness adapter (Q-3); its ID format outside the harness is ASSUMPTION — CONFIRMATION REQUIRED (Design).
- **Automated test**: a Playwright test (web) or a Bruno request (API) that carries a test case ID as its link. source: intent §MH-03. label: new. confidence: high.
- **Test result**: the outcome of an automated test from Playwright Allure results or a Bruno JUnit/JSON report, produced locally or downloaded from a GitHub Actions run. source: intent §MH-04, §MH-05. label: new. confidence: high.
- **Failure group**: a set of failed test results that share a probable cause, shown with their evidence. source: intent §MH-04. label: new. confidence: medium. How "probable cause" is computed is ASSUMPTION — CONFIRMATION REQUIRED.
- **Store folder**: the target project's `qa/` folder; holds approved test cases and QA Studio config only — automated tests live in the project's detected Playwright `testDir` / Bruno collection. source: intent §MH-02, §Open questions (decided Q-4). label: new. confidence: high.

## Value objects

- **Testability verdict**: per acceptance criterion, whether it can be verified, with a suggested rewrite when it cannot. source: intent §MH-01. label: new. confidence: high. The verdict scale (binary vs graded) is ASSUMPTION — CONFIRMATION REQUIRED.
- **Case link**: the test case ID an automated test carries: Playwright `@TC-NNN` tag; Bruno `meta { tags: [TC-NNN] }`. source: intent §MH-03, §Open questions (decided Q-2). label: new. confidence: high.
- **Coverage row**: requirement → case → test → last result. source: intent §MH-05. label: new. confidence: high.
- **Coverage gap**: an approved test case without an automated test. source: intent §MH-05. label: new. confidence: high.
- **Reviewable change**: a proposed file write shown to the engineer as a diff before it is written. source: intent §MH-03, §Rabbit holes. label: new. confidence: high.
- **Environment allowlist**: the configured set of hosts generated tests and Bruno environments may target; part of the QA Studio project config in `qa/` (Q-4). source: intent §No-gos. label: new. confidence: medium. Its exact shape is for Design.

## Spec terms (rev 3)

Each entry below cites capability rev 2, which is the source for these terms. None is a new entity; each one is a
value object or a qualifier of an entity above.

- **Orphan automated test**: an automated test whose case link names no approved test case. source: capability §Success Metrics ("zero orphans in `check`", Q-10). label: new. confidence: high.
- **runId**: the handle QA Studio returns when a results read (report parsing, GitHub Actions artifact download) cannot finish within the synchronous budget; the MCP host polls it. source: capability §B-04, §Non-Functional Requirements Performance (Q-5). label: new. confidence: high.
- **Test location**: where automated tests live in the target project, either the detected Playwright `testDir` or the Bruno collection, which the QA Studio project config can override. source: capability §Domain Entities "Automated test", §B-08 (Q-4). label: new. confidence: high.
- **Write allowlist**: the paths QA Studio may write after an accepted reviewable change: the store folder and the test locations. It is distinct from the environment allowlist, which lists hosts. source: capability §Non-Functional Requirements Security. label: new. confidence: high.
- **Text summary**: the text a QA Studio tool result carries for hosts that do not render views, naming every item the view would show, at most 8 KB inline, with the rest paged. source: capability §B-06, §Non-Functional Requirements Performance (Q-9). label: new. confidence: high.
- **Flaky flag**: a marker in a test case file stating that the case's automated test fails intermittently. It is set only through a reviewable change produced by the mark-flaky triage action. Its field name and value format are for Design, because Q-2 lists no such field. source: PO decision OI-1, 2026-11-25 (`requirements.md` REQ-004 c14). label: new. confidence: medium.
- **Generation brief**: what QA Studio returns for an approved web test case on the default `playwright-mcp` path (since `sess-qa-studio-390`; the explicit `test-agents` option uses Playwright Test Agents instead). It holds the case steps, suggested locators and the environment allowlist, and the host agent writes the test from it with Playwright MCP. The result is still a reviewable change tagged `@TC-NNN`. source: PO decision RSK-002, `sess-qa-studio-008` (`requirements.md` REQ-003 c12). label: new. confidence: high.
- **Failure signature**: the grouping key of a failed test result: its failure class, the normalized first line of its error message, and its failing location. Failed test results with equal signatures share a failure group. source: design §14 / ADR-005, folded in by D-1 `sess-qa-studio-016` (`requirements.md` REQ-004 c17). label: new. confidence: high.
- **Failure class**: a category of a failed test result derived from its error message alone. The connection failure classes are connection refused, DNS failure, TLS failure, navigation timeout and HTTP 5xx, and results of those classes against one host share a group. source: design ADR-005 (`requirements.md` REQ-004 c17, c18). label: new. confidence: high.
- **Healing brief**: what QA Studio returns for fix-test on a web test on the default `playwright-mcp` path (since `sess-qa-studio-390`; the explicit `test-agents` option uses the Playwright Test Agents healer instead). It holds the failed step, the error, the evidence and the environment allowlist, and the host agent edits the test from it with Playwright MCP, as a reviewable change. source: PO decision OI-7, `sess-qa-studio-010` (`requirements.md` REQ-004 c16). label: new. confidence: high.
- **Results location**: a path, recorded in the QA Studio project config, to Playwright Allure results or a Bruno JUnit/JSON report. QA Studio reads it on each call and keeps no result cache in `qa/`. source: PO decision AMB-003, `sess-qa-studio-008` (`requirements.md` §Conventions, REQ-005 c1). label: new. confidence: high. How it is filled is for Design.
- **View**: one of the four MCP App views (Testability, Cases, Coverage, Triage) shown in an MCP host or by `qa-studio serve`. source: capability §Business Context (Tech Lead constraints), §B-06. label: new. confidence: high.

## Personas

- **QA automation engineer**: reviews criteria, approves cases, automates, triages. source: intent §Actors. label: new. confidence: high.
- **Developer**: receives testability findings and the test-id contract; runs the generated tests. source: intent §Actors. label: new (the model's "Adopting engineer" is a harness persona, not this one). confidence: high.
- **PO**: receives criteria rewrite suggestions. source: intent §Actors. label: new. confidence: high.
- **Tech Lead**: decides gate mode and host support. source: intent §Actors. label: matches (`product.md` "Tech Lead (adopter)"). confidence: high.
- **MCP host**: the coding agent or chat app that runs QA Studio and may or may not render its views; all mandatory in v1 (Q-1, amended by `sess-qa-studio-029`): Cursor, Claude Desktop / Claude Code Desktop; VS Code Copilot is deferred to a follow-up slice. It also runs the tests (Q-5). source: intent §Desired Outcome, §MH-06. label: new (close to the model's "Runtime hook host" but not the same role). confidence: high.

## Domain processes

- **Testability review** (`qa-review`): read a story's acceptance criteria → verdict per criterion → rewrite suggestions. source: intent §MH-01, §Appetite P1. label: new. confidence: high.
- **Case design** (`qa-cases`): propose cases → engineer edits/approves in a view → store under `qa/`. source: intent §MH-02, §Appetite P1. label: new. confidence: high.
- **Automation** (`qa-automate`): approved case → Playwright test via Playwright Test Agents, or Bruno `.bru` request → reviewable change → write. source: intent §MH-03, §Appetite P3. label: new. confidence: high.
- **Triage** (`qa-triage`): read results → group failures → fix-test / report-bug / mark-flaky. source: intent §MH-04, §Appetite P3. label: new. confidence: high.

## Business rules

- **Harness independence**: QA Studio does not import `cli/` nor read `.harness/` at runtime, except via the optional requirements adapter when `.harness/specs` exists. source: intent §MH-07. label: new. confidence: high.
- **Warn-only check**: `qa-studio check` reports gaps and never blocks in v1. source: intent §MH-05, §No-gos. label: new. confidence: high.
- **Write only after review**: generated tests are shown as a reviewable change before they are written. source: intent §MH-03. label: new. confidence: high.
- **No server-executed generated code**: the server does not execute LLM-generated arbitrary code and runs no tests in v1; the MCP host or CI runs them and QA Studio reads results. source: intent §No-gos (decided Q-5). label: new. confidence: high.

## Acronyms

- **MCP**: Model Context Protocol (expansion not in the intent; known from `cli/mcp/README.md`). source: intent §Problem. label: matches (`product.md`). confidence: high.
- **TC-NNN**: test case ID pattern. source: intent §Open questions (decided Q-2). label: new. confidence: high.

## Terms to avoid

- **"user"**: say QA automation engineer, Developer, or PO (intent §Actors). source: intent §Actors. label: new. confidence: high.
- **"test"** alone: say test case (the approved scenario) or automated test (the Playwright/Bruno artifact). source: intent §MH-02, §MH-03. label: new. confidence: high.

## Conflicts

- **Requirement**: source: `domain-model.md` Core Entities vs intent §MH-02, §MH-07. The domain model defines it as "an EARS statement with a stable `REQ-*` ID" belonging to a Slice (`domain-model.md` Core Entities). The intent uses it for any story/acceptance-criterion reference in a project without the harness (intent §MH-02, §MH-07). Resolved (Q-8): the QA Studio meaning is named "Requirement reference" in its own bounded context; `Requirement` keeps its harness meaning.

## Open questions

Decided by the Tech Lead/PO 2026-11-25: case link (Q-2), store folder (Q-4), test execution (Q-5), the Requirement
conflict (Q-8). Still open, for Design (non-blocking):

1. Test case lifecycle states beyond proposed/approved (ASSUMPTION — CONFIRMATION REQUIRED).
2. Requirement reference ID format outside the harness (ASSUMPTION — CONFIRMATION REQUIRED).
3. Testability verdict scale (ASSUMPTION — CONFIRMATION REQUIRED).
4. Failure group "probable cause" method (ASSUMPTION — CONFIRMATION REQUIRED).
5. Environment allowlist shape (Design).
