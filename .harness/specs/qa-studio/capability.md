# Capability: QA Studio — story to traced automated tests

**Author:** asdd-discovery-agent · **Model/Tool:** claude-opus-5-5 · 2026-11-25
**Status:** CONVERGED — Discovery Gate PASS (`QG-DIS-04`: confidence 0.88, anti-pattern score 0.875) after the Tech Lead/PO answered Q-1…Q-10 on 2026-11-25
**Revision:** 2 (rev 1 was BLOCK at 0.78, session `sess-qa-studio-002`)
**Source:** `.harness/specs/qa-studio/intent.md` · Glossary: `glossary.md` · Anti-patterns: `anti-patterns.md`

## Category
PRODUCT (new kit tool under `tools/`, kit-checkout only)

## Scope
- Pitch ID: ad-hoc (Tech Lead request 2026-11-25)
- Scope ID: none — one slice, delivered in internal waves P0–P3 (intent §Appetite)
- Scope class: must_have (MH-01…MH-07); nice-to-haves marked `(~)` below are cuttable

## Problem Statement
QA automation engineers receive acceptance criteria after the code is built, keep test cases outside the repository,
write Playwright (web) and Bruno (API) tests by hand, triage local and GitHub Actions failures one by one, and cannot
say which requirement is covered by which automated test. No tool they can use inside their coding agent combines
testability review, repo-versioned cases, automation for both frameworks, coverage and triage.

## Business Context
Shift-left testing for the QA automation team: testability findings reach the PO and Developer before
implementation, and coverage becomes answerable from the repository. Tech Lead decision 2026-11-25 (`--full`): the
slice adds a new `tools/` MCP server, a kit MCP registration and cross-cutting docs. It reuses, by reference only, the
`tools/spec-drift` MCP App pattern and the `bruno` / `playwright-e2e` module conventions.

**Tech Lead-settled constraints (not re-opened here; recorded so Design does not lose them):** location
`tools/qa-studio`, same toolchain as `tools/spec-drift` (NestJS + `@modelcontextprotocol/ext-apps` + Vite single-file
views); four views (Testability, Cases, Coverage, Triage); four MCP prompts (`qa-review`, `qa-cases`, `qa-automate`,
`qa-triage`); v1 frameworks Playwright TS (via Playwright Test Agents and Playwright MCP, not reimplemented) and Bruno;
results from Allure and Bruno JUnit/JSON; not published to npm; registered in `cli/mcp/mcp.json`.

**PO/Tech Lead decisions 2026-11-25 (Q-1…Q-10, below):** the `jev-gate` distribution model (kit-checkout only,
excluded from npm `files`, host-level registration with an absolute path + project-root env, never a project
`.agents/mcp/mcp.json` entry); the QA Studio server never runs tests in v1 (the host agent or CI does; QA Studio reads
results); `qa/` holds cases + config only.

## Actors
- **QA automation engineer:** requests a testability review, edits and approves test cases, requests automation, reviews generated changes, triages failures, reads coverage.
- **Developer:** receives testability findings and the test-id contract; runs the generated tests.
- **PO:** receives criterion rewrite suggestions.
- **Tech Lead:** decides gate mode (warn-only in v1) and which MCP hosts are supported.
- **MCP host** (system actor), mandatory in v1 (Q-1, amended 2026-11-26 sess-qa-studio-029): Cursor (user-level config), Claude Desktop / Claude Code Desktop; VS Code Copilot deferred to a follow-up slice. Each renders the views or, where it does not (Claude Code Desktop rendering is a P0 spike item), is served by the text answer + `serve` (B-06).

## Domain Entities Involved
All are **new** to `docs/architecture/domain-model.md` (which models the harness only). Decided (Q-8): the Domain
phase adds them as a separate bounded context **"QA Studio (kit tool)"**.
- **Requirement reference:** the story/criterion ID a test case traces to; the QA Studio term, distinct from the model's `Requirement` (EARS `REQ-*` of a Slice) — see glossary §Conflicts.
- **Test case:** positive/negative/boundary, web/API scenario; proposed → approved; one YAML file `qa/cases/<requirement-ref>/TC-NNN.yaml` (Q-2).
- **Automated test:** a Playwright test (link: `@TC-NNN` tag) or a Bruno request (link: `meta { tags: [TC-NNN] }`), in the project's detected Playwright `testDir` / Bruno collection (Q-2, Q-4).
- **Test result:** an Allure (Playwright) or Bruno JUnit/JSON outcome, local or from a GitHub Actions run.
- **Failure group:** failed test results sharing a probable cause, with evidence and actions.
- **QA Studio project config:** what `init` detects (frameworks, test locations, conventions, environment allowlist), stored in `qa/` (Q-4).
Value objects: testability verdict, case link, coverage row, coverage gap, reviewable change (glossary).

## Functional Scope (Behaviors)
Each behavior traces to one must-have; EARS wording is the intent's, refined.

- **B-01 Testability review (MH-01).** When a QA automation engineer requests a testability review of a story's acceptance criteria, QA Studio shall return every criterion with a testability verdict and, for each criterion it judges not verifiable, a suggested rewrite addressed to the PO.
- **B-02 Case design and approval (MH-02).** When a QA automation engineer requests test cases for a story, QA Studio shall propose positive, negative and boundary cases, each typed web or API; and when the engineer approves a case in the Cases view, QA Studio shall write it as `qa/cases/<requirement-ref>/TC-NNN.yaml` carrying its requirement reference. Requirements are read from Markdown/plain-text acceptance criteria (Q-3).
- **B-03 Automation as a reviewable change (MH-03).** When a QA automation engineer requests automation of an approved test case, QA Studio shall produce a Playwright test (web case) through Playwright Test Agents, or a Bruno request (API case), that carries the case ID, and shall show it as a reviewable change; QA Studio writes no file until the engineer accepts it. QA Studio does not run the test: the MCP host agent or CI runs it (Q-5). The MCP host agent runs Playwright Test Agents; where they are unavailable, QA Studio returns a generation brief and the host agent writes the test with Playwright MCP (RSK-002, sess-qa-studio-008).
- **B-04 Failure triage (MH-04).** When Playwright Allure results or a Bruno JUnit/JSON report exist locally or in a downloaded GitHub Actions artifact, QA Studio shall read them (never producing them), group the failed results by probable cause, show each group's evidence, and offer fix-test, report-bug and mark-flaky actions. Reads that exceed the synchronous budget (large reports, artifact downloads) return a `runId` that the host polls (Q-5).
- **B-05 Coverage (MH-05).** When a QA automation engineer asks for coverage, QA Studio shall show requirement → case → test → last result rows and name every approved case without an automated test; `qa-studio check` shall print the same gaps and exit 0 (warn only in v1).
- **B-06 Fallbacks (MH-06).** If the MCP host does not render MCP App views, then each QA Studio tool result shall carry a text summary naming every item the view would show (IDs, verdicts, counts, gaps); and `qa-studio serve` shall show the same four views on a loopback address through a minimal built-in host bridge (Q-6; feasibility is a P0 spike item). If the serve host bridge is infeasible, serve renders the text summaries as plain HTML on loopback (RSK-001, sess-qa-studio-008).
- **B-07 Harness independence (MH-07).** QA Studio shall run against a project with no harness installed: its runtime shall not import `cli/` and shall not read `.harness/`, except the optional requirements adapter N-01, which is used only when `.harness/specs` exists. No project install step writes a QA Studio entry into `.agents/mcp/mcp.json` (Q-7).
- **B-08 Project initialization (Appetite P1, rabbit hole "layouts vary").** When a QA automation engineer runs `qa-studio init` in a target project, QA Studio shall report the detected frameworks (Playwright, Bruno), test locations and conventions, and create the store folder and its config without changing existing test files.

Entry points (TL-settled delivery constraint, not a separate behavior): B-01…B-04 are each reachable as an MCP
prompt (`qa-review`, `qa-cases`, `qa-automate`, `qa-triage`); per-host slash-command listing is a P0 spike item.
B-02 and B-05 are also reachable from the CLI (`init`, `coverage`, `check`, intent §Appetite P1).

Nice-to-haves (cuttable):
- **(~) N-01** Optional harness requirements adapter: `REQ-NNN` from `.harness/specs/*/requirements.md` (a v1 requirements source when present, Q-3).
- **(~) N-02** `qa-studio config --client <cursor|vscode|claude-code|claude-desktop>` prints the resolved host config (as `spec-drift config` does, `tools/spec-drift/bin/spec-drift.mjs:10`).
- **(~) N-03** Gherkin `.feature` files as a requirements source. DEFERRED to a follow-up slice — decided_by: Tech Lead/PO 2026-11-25 (keeps the slice at 10 functional REQs; requirements.md 1.1.0 §Deferred).

## Current implementation audit

| Area | Status | Evidence | Decision it informs |
|---|---|---|---|
| QA Studio itself | missing | no `tools/qa-studio/`; `ls tools/` → jev-gate, knowledge, spec-drift | New capability; nothing to preserve |
| MCP App tool → view link | implemented (reusable pattern) | `tools/spec-drift/src/common/mcp/mcp-app.util.ts:22-25` (`appToolMeta` sets `ui.resourceUri` + legacy key), `:28-36` (`readAppHtml` serves a Vite single-file from `dist/`); used by `src/audit/audit.tools.ts:64…140` | B-01…B-06 views follow it |
| Text fallback | partial | `tools/spec-drift/src/audit/audit.tools.ts:37-42` returns `content[].text` = full JSON + `structuredContent`; README: results kept < 8 KB so Cursor renders inline | B-06 needs a human summary, not raw JSON |
| MCP prompts | implemented (pattern) | `tools/spec-drift/src/analysis/analysis.prompts.ts` (`@Prompt` from `@nestjs/mcp`) | Entry points (prompts) |
| Localhost view fallback | conflicting | prior slice `ui-drift-dead-link` (knowledge index): an MCP App page in a plain browser "stays on 'Waiting for the tool result…' forever"; embedding needs the ext-apps host bridge | Decided Q-6: `serve` ships a minimal host bridge (P0 spike) |
| Playwright conventions | implemented (module) | `cli/modules/playwright-e2e/skills/playwright-e2e-testing/SKILL.md:33,75` — test titles name `REQ-NNN`; locator priority `getByTestId` first (`references/pipeline.md:284`); no Allure reporter (`references/patterns.md:252` uses `--reporter=list`) | Decided Q-2: `@TC-NNN` tag (the module's `REQ-NNN` title convention stays for harness projects); Allure must be configured in target projects |
| Bruno conventions | implemented (module) | `cli/modules/bruno/skills/bruno-api-testing/SKILL.md:18,31-32,66` — collection default `docs/bruno/`, `REQ-NNN` in name or docs block, JUnit/JSON run report | Decided Q-2/Q-4: `meta { tags: [TC-NNN] }`; requests go in the detected collection, not `qa/` |
| Kit MCP registration | implemented | `cli/mcp/mcp.json` (knowledge, spec-drift, jev-gate); `cli/mcp/README.md`: projects get an empty `mcp.json`, tools stay in the kit | Registration is kit-checkout only |
| Installer vs a project entry | conflicting | `cli/src/install/phases.mjs:335-343` unions every `tools/*` dir into `KIT_TOOL_SERVERS`; `:396-407` deletes a project `.agents/mcp/mcp.json` entry whose args contain `tools/qa-studio/`; `:415-425` deletes a project `tools/qa-studio` dir | Decided Q-7: host-level registration only, never `.agents/mcp/mcp.json`; `cli/test/install.sh` asserts it |
| npm package contents | implemented (no change needed) | `package.json` `files` names only `tools/{spec-drift,knowledge}`, so `tools/qa-studio` is excluded, like `jev-gate` | Decided Q-7: `jev-gate` model |
| Verification | unknown | no tests exist for the new tool | Spec/Design define proof per wave |
| Harness state | — | slice `qa-studio`, phase `discovery`, mode `full`, one `phase_started` session; `tasks.md` placeholder | Next: Spec after this gate |

## Out of Scope
From the intent's no-gos, plus explicit boundaries:
- npm publication and inclusion in the kit's npm `files`; QA Studio is installed from the kit checkout (`pnpm install && pnpm build`).
- Running tests from the QA Studio server (Q-5); a project `.agents/mcp/mcp.json` registration (Q-7).
- Cypress and TestCafe adapters (later slice).
- Jira, Xray, TestRail integration; a shared (multi-user) HTTP server; a blocking CI gate.
- Reimplementing Playwright's planner/generator/healer or Playwright MCP.
- Server-side execution of LLM-generated arbitrary code; secrets in tool output (SEC-04/SEC-05); test runs against hosts outside the configured environment allowlist.
- Changes to `tools/spec-drift`, `tools/knowledge`, `tools/jev-gate` or `cli/` code beyond the MCP registration and the `cli/test/install.sh` assertion (Mapped files widened by Q-7).
- Reading or writing harness state (`.harness/state`, sessions, features) from QA Studio.
- Pulling scope from other tools (spec-drift's PR review, traceability matrix).

## Non-Functional Requirements
### Performance
v1 targets, decided by the Tech Lead/PO 2026-11-25 (Q-9):
- Inline tool result text ≤ 8 KB; the rest paged (spec-drift's budget for Cursor inline rendering, `cli/mcp/README.md`).
- Synchronous tool calls (review, propose cases, coverage, triage grouping) return within p95 ≤ 10 s on a project with ≤ 500 test cases and ≤ 5,000 test results; anything longer (report parsing, GitHub Actions artifact download) returns a `runId` and is polled (Q-5).
- `qa-studio check` completes in ≤ 15 s on the same project size.
### Security
- No secrets in tool output, logs, case files or generated tests: credentials come from the environment or a secret store (SEC-04, SEC-05; Bruno skill `SKILL.md:24`).
- File writes only after an accepted reviewable change, and only inside an allowlist of paths (store folder, the project's test and collection folders) (intent §Rabbit holes).
- `serve` binds to the loopback address only, single user, no authentication surface (intent no-go: no shared HTTP server).
- The server runs no tests (Q-5). Generated Playwright tests and Bruno environments name only hosts in the environment allowlist (intent §No-gos). Input from requirements, reports and case files is untrusted data (SEC-09).
- Data classification: test cases and results are project-internal; reports may contain PII from test data — the text summary shows IDs and messages, not raw request/response bodies (DECIDED: test data is Internal and may contain PII; no raw bodies or attachments in summaries, view results or bug text — NFR-001, sess-qa-studio-008).
### Compatibility
- Runtime: Node ≥ 24.22.1 and pnpm, as `tools/spec-drift` (`package.json` `engines`, `.nvmrc` 24.22.2) — `ASSUMPTION — CONFIRMATION REQUIRED` (intent; Design confirms, non-blocking).
- Hosts (Q-1, mandatory; amended 2026-11-26 sess-qa-studio-029): Cursor (user-level `~/.cursor/mcp.json`), Claude Desktop / Claude Code Desktop (VS Code Copilot deferred to a follow-up slice); views where the host renders them, text + `serve` where it does not.

## Success Metrics
Decided by the Tech Lead/PO 2026-11-25 (Q-10); measured on one pilot project over the first 4 weeks:
- ≥ 80 % of approved test cases of pilot stories have an automated test carrying their case ID (from `qa-studio check`).
- 100 % of automated tests created through QA Studio trace to an approved case (zero orphans in `check`).
- Median time from "cases approved" to "automated test passing" per story ≤ 1 working day.
- 100 % of pilot stories get a testability review of their acceptance criteria before implementation starts.

## Open Questions
Q-1…Q-10 were answered by the Tech Lead/PO on 2026-11-25 (decided_by recorded in `intent.md` §Open questions).

| Q | Decision | Differs from discovery recommendation? |
|---|---|---|
| Q-1 Hosts | Cursor (user-level), Claude Desktop / Claude Code Desktop — mandatory (VS Code Copilot deferred, amended 2026-11-26 sess-qa-studio-029); Claude Code Desktop rendering confirmed by the P0 spike, text + `serve` otherwise | Yes: Claude hosts mandatory, not best-effort |
| Q-2 Case schema and link | `qa/cases/<requirement-ref>/TC-NNN.yaml` (id, title, requirement_ref, kind, type, priority, preconditions, steps, expected, status); Playwright `@TC-NNN` tag; Bruno `meta { tags: [TC-NNN] }`; requirement ref only in the case file | No |
| Q-3 Requirements sources | Markdown/plain-text AC + harness adapter N-01 when `.harness/specs` exists; Gherkin stays N-03 | No |
| Q-4 Store folder | `qa/` = cases + config only; tests in the detected Playwright `testDir` / Bruno collection, overridable | No |
| Q-5 Who runs tests | Server never runs tests in v1; host agent or CI runs them; `runId` only for long parsing / artifact downloads | No |
| Q-6 `serve` | Must-have with a minimal built-in host bridge; feasibility is a P0 spike item | No |
| Q-7 Distribution | `jev-gate` model; host-level registration (absolute path + project-root env); `cli/test/install.sh` asserts no project entry (Mapped files widened) | No |
| Q-8 Domain | Separate bounded context "QA Studio (kit tool)", term "Requirement reference" | No |
| Q-9 NFRs | As listed under Non-Functional Requirements | No |
| Q-10 Success metrics | As listed under Success Metrics | No |

Still open, non-blocking (carried to later phases, not PO questions):
- **P0 spike outcomes (Design/Task Planning):** Claude Code Desktop view rendering; the `serve` host bridge (Q-6); prompts as slash commands per host. If the bridge proves infeasible, MH-06 cannot be met as written — that would return to the PO.
- **Design decides:** failure-group "probable cause" rule (AP-4 F-3; recommended deterministic error signature + location, LLM only labels), testability verdict scale, case states beyond proposed/approved, PII handling in text summaries, Node ≥ 24.22.1 + pnpm confirmation.
- **Domain phase:** write the "QA Studio (kit tool)" context into `docs/architecture/domain-model.md` (Q-8).

## Confidence Score
0.88 — `QG-DIS-04` PASS (confidence ≥ 0.85 and anti-pattern score 0.875 ≥ 0.85; no unresolved CRITICAL).
Rev 1 scored 0.78; Q-1…Q-10 removed the contract, conflict and target gaps. Remaining uncertainty factors: two P0
spike unknowns now on the must-have path (Claude Code Desktop rendering under a mandatory host, and the `serve` host
bridge, against prior evidence from slice `ui-drift-dead-link`); one unclear AP-4 finding ("probable cause", B-04,
for Design); six new domain entities to be modeled in the Domain phase. Scope note: 7 must-haves across 4 views,
CLI and server sit at the AP-7 limit (8 behaviors, 6 entities); any new behavior goes to a follow-up slice.
