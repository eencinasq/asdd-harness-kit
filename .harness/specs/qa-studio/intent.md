# Intent: qa-studio

## Source

- **Pitch ID:** ad-hoc (Tech Lead request 2026-11-25 — QA automation team tool, shift-left testing)
- **Scope ID:** none — one slice; delivery is phased inside it (see Appetite)
- **Betting state:** n/a (Tech Lead decision 2026-11-25, `--full` because it adds a new `tools/` server, a runtime MCP entry, and cross-cutting docs)

## Problem

The QA automation team works at the end of the lifecycle: acceptance criteria reach them already implemented, test
cases live outside the repository, Playwright (web) and Bruno (API) tests are written by hand, failures from local runs
and GitHub Actions (Allure) are triaged one by one, and nobody can say which requirement is covered by which automated
test. Existing tools cover parts only — Playwright Test Agents (planner/generator/healer), Playwright MCP, `cy.prompt()`,
community TestRail/Qase MCP servers, SaaS AI-testing platforms — and none combines testability review, cases versioned
in the repo, multi-framework automation, coverage, and triage inside the coding agent the QA already uses.

## Desired Outcome

A QA engineer, inside a coding agent (Cursor, VS Code Copilot, Claude Code Desktop) or Claude Desktop, takes one user
story from acceptance criteria to automated, passing, traced tests: reviews testability, approves test cases stored in
the project's repo, automates them (Playwright for web, Bruno for API), triages failures, and sees requirement →
case → test → result coverage — through interactive MCP App views, with a text fallback where views do not render.

## Appetite

Phased inside the slice; Design and Task Planning order the waves:

- **P0 spike:** MCP App rendering per host (Cursor global config, VS Code, Claude Code Desktop) using the existing
  `spec-drift` view; MCP prompts as slash commands per host; Playwright Test Agents on a real project; schemas
  (test case, config, test↔case link).
- **P1:** core + CLI (`init`, `coverage`, `check`) + prompts `qa-review`, `qa-cases`.
- **P2:** MCP server + views Cases and Coverage + `serve` (localhost fallback).
- **P3:** `qa-automate` (Playwright via Playwright Test Agents; Bruno `.bru` generation) + view Triage (Allure + Bruno reports, local and GitHub Actions).

## Must-have outcomes

- **MH-01:** When a QA engineer asks for a testability review of a story's acceptance criteria, QA Studio shall list each criterion with a testability verdict and a suggested rewrite for the ones that cannot be verified.
- **MH-02:** When a QA engineer asks for test cases for a story, QA Studio shall propose cases (positive, negative, boundary; web or API) that the engineer edits and approves in a view, and shall store approved cases as files under the project's `qa/` folder, each traced to its requirement reference.
- **MH-03:** When a QA engineer asks to automate an approved case, QA Studio shall produce a Playwright test (web) or a Bruno request (API) that carries the case ID as its link, and shall present it as a reviewable change before it is written.
- **MH-04:** When test results exist (Playwright Allure results or a Bruno JUnit/JSON report, local or downloaded from a GitHub Actions run), QA Studio shall group failures by probable cause with their evidence and offer fix-test, report-bug, and mark-flaky actions.
- **MH-05:** When asked for coverage, QA Studio shall show requirement → case → test → last result and name every approved case without an automated test; `qa-studio check` shall report the same gaps from the command line (warn only in v1).
- **MH-06:** If the host does not render MCP App views, then every QA Studio tool shall still answer with a useful text summary, and `qa-studio serve` shall offer the same views on localhost.
- **MH-07:** QA Studio shall run against any project without the harness: it shall not import `cli/` or read `.harness/` at runtime, except through an optional requirements adapter that is used only when `.harness/specs` exists.

## Nice-to-haves (~)

- Optional harness requirements adapter (`REQ-NNN` from `.harness/specs/*/requirements.md`).
- `qa-studio config --client <cursor|vscode|claude-code|claude-desktop>` printing resolved host config (as `spec-drift config` does).
- Gherkin `.feature` requirements source. — DEFERRED to a follow-up slice (decided_by: Tech Lead/PO 2026-11-25).

## No-gos

- No npm publication; installed from the kit checkout like `tools/spec-drift` (`pnpm install && pnpm build`).
- No Cypress or TestCafe adapters in this slice (later slice).
- No Jira/Xray/TestRail integration; no shared HTTP server; no blocking CI gate (warn only).
- No reimplementation of Playwright's planner/generator/healer or Playwright MCP — integrate them.
- No execution of LLM-generated arbitrary code by the server; no secrets in tool output (SEC-04/SEC-05); no test runs against hosts outside the configured environment allowlist.
- No changes to `tools/spec-drift`, `tools/knowledge`, `tools/jev-gate` or `cli/` code beyond the MCP registration below.

## Rabbit holes

- Host MCP App support differs and regresses (Cursor reports; Claude Code unconfirmed) → P0 spike first; text + localhost fallbacks are must-haves, not polish.
- Writing files from hosts without edit tools (Claude Desktop) → server-side `apply_changes` limited to an allowlist and shown as a diff first.
- Long test runs exceed tool timeouts → async `runId` + polling.
- Generic projects vary in layout → `init` detects frameworks and conventions; generation imitates the project's existing tests.

## Actors

- **QA automation engineer:** reviews criteria, approves cases, automates, triages.
- **Developer:** receives testability findings and the test-id contract; runs the generated tests.
- **PO:** receives criteria rewrite suggestions.
- **Tech Lead:** decides gate mode and host support.

## Mapped files

Design narrows this list; nothing outside it changes.

- New project: `tools/qa-studio/**` (server, CLI, views, tests, README) — same layout and toolchain as `tools/spec-drift`.
- MCP registration: `cli/mcp/mcp.json` and the files `cli/mcp/sync-runtime-mcp.cjs` projects from it (`.mcp.json`, runtime MCP configs).
- Docs: `cli/mcp/README.md` (server section), `README.md` (tools row).
- Slice records: `.harness/specs/qa-studio/**`, `.harness/features/qa-studio.features.json`, `.harness/state/slices/qa-studio/sessions/**`.
- Widened 2026-11-25 by PO decision (discovery Q-7):
  - Install test: `cli/test/install.sh` — add `qa-studio` to the "no project MCP entry" assertion (QA Studio follows the
    `jev-gate` model: kit-checkout only, host-level registration). `package.json` `files` needs no change: it names only
    `tools/{spec-drift,knowledge}`, so `tools/qa-studio` is already excluded from the npm package.
- Widened 2026-11-26 by PO decision (validation CON-003):
  - Kit-checkout MCP config: `.agents/mcp/mcp.json` and the runtime files `cli/mcp/sync-runtime-mcp.cjs` generates from it
    (the kit checkout's own `qa-studio` entry; target projects still get none).
- Widened 2026-11-26 by Tech Lead decision (kit self records, TASK-108/112):
  - `.harness/config/installed-versions.json`, `.harness/config/project.json` — keep the hashes `asdd kit self` writes for `.agents/mcp/*`.
- Widened 2026-11-26 by Tech Lead/PO decision (design D-4):
  - CI: `.github/workflows/harness-invariants.yml` — run the `tools/qa-studio` tests (incl. 10 s / 15 s budgets and boundary tests) in CI.

## Depends on

- none (reuses the `tools/spec-drift` MCP App pattern and the `bruno` / `playwright-e2e` module conventions by reference, not by import)

## Open questions

Decisions from discovery (`capability.md` Q-1…Q-10):

- DECIDED (was PENDING_DEFINITION, Q-1): mandatory v1 hosts are Cursor (user-level `~/.cursor/mcp.json`), VS Code
  Copilot, and Claude Desktop / Claude Code Desktop. The P0 spike confirms Claude Code Desktop view rendering; where
  views do not render, text + `serve` (MH-06) is the supported path, and the host stays in scope. decided_by: Tech Lead/PO 2026-11-25 AMENDED 2026-11-26 (Tech Lead/PO, sess-qa-studio-029): VS Code Copilot removed from the mandatory v1 hosts (not installed); mandatory v1 hosts are Cursor, Claude Desktop and Claude Code Desktop; VS Code Copilot moves to a follow-up slice.
- DECIDED (was PENDING_DEFINITION, Q-2): one YAML file per case, `qa/cases/<requirement-ref>/TC-NNN.yaml` (id, title,
  requirement_ref, kind, type, priority, preconditions, steps, expected, status); Playwright link = `@TC-NNN` tag;
  Bruno link = `meta { tags: [TC-NNN] }`; the requirement ref lives only in the case file. decided_by: Tech Lead/PO 2026-11-25
- DECIDED (was PENDING_DEFINITION, Q-3): v1 requirements sources are Markdown/plain-text acceptance criteria plus the
  harness adapter when `.harness/specs` exists; Gherkin stays a nice-to-have. decided_by: Tech Lead/PO 2026-11-25
- DECIDED (was ASSUMPTION, Q-4): `qa/` is the store folder and holds cases + QA Studio config only; generated tests go
  in the project's detected Playwright `testDir` and Bruno collection, overridable. decided_by: Tech Lead/PO 2026-11-25
- DECIDED (Q-5): the server never runs tests in v1; the host agent or CI runs them and QA Studio only reads results;
  `runId` polling only for long parsing and GitHub Actions artifact downloads. decided_by: Tech Lead/PO 2026-11-25
- DECIDED (Q-6): `serve` is a must-have with a minimal built-in host bridge; feasibility is a P0 spike item. decided_by: Tech Lead/PO 2026-11-25
- DECIDED (Q-7): `jev-gate` model — kit-checkout only, excluded from npm `files`; host-level registration with an
  absolute path + project-root env; `cli/test/install.sh` asserts no project entry (Mapped files widened). decided_by: Tech Lead/PO 2026-11-25
- DECIDED (Q-8): separate bounded context "QA Studio (kit tool)", term "Requirement reference" (Domain phase writes it). decided_by: Tech Lead/PO 2026-11-25
- DECIDED (Q-9): NFRs — inline result ≤ 8 KB; synchronous tool p95 ≤ 10 s at 500 cases / 5,000 results; `check` ≤ 15 s;
  `serve` loopback only. decided_by: Tech Lead/PO 2026-11-25
- DECIDED (Q-10): success metrics — 4-week pilot: ≥ 80 % approved cases automated with their case ID; 0 automated
  tests without an approved case; median ≤ 1 working day approved → passing; 100 % pilot stories testability-reviewed
  before implementation. decided_by: Tech Lead/PO 2026-11-25
- ASSUMPTION — CONFIRMATION REQUIRED (still open, non-blocking; Design confirms): Node ≥ 24.22.1 and pnpm, as `tools/spec-drift`.

## Intent fitness

- **one_outcome:** yes (story → traced, passing automated tests, assisted by QA Studio)
- **lite_fit:** no — new `tools/` server, MCP runtime registration, docs; `--full` decided by the Tech Lead 2026-11-25
- **ears_ready:** yes (MH-01…MH-07, decided_by: Tech Lead 2026-11-25)
- **self_contained:** yes
- **status:** fit
- **decided_by:** Tech Lead (2026-11-25)
