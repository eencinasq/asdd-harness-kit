# Requirements: QA Studio — story to traced automated tests

**Author:** asdd-spec-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent)

Spec version: 1.2.7
Status: READY
Scope: ad-hoc (Tech Lead request 2026-11-25) / no scope ID (must_have: MH-01…MH-07; nice_to_have: N-01, N-02;
N-03 deferred to a follow-up slice)
Governance Mode: RFC-ASYNC
Spec confidence score: 0.95
Uncertainty Factors:
1. P0 spike items remain on MUST paths, and contingencies are now decided for two of them
   (`sess-qa-studio-008`):
   - The `serve` host bridge (REQ-006 c3). If it is infeasible, `serve` renders the text summaries as HTML (c7).
   - Generator and healer path (REQ-003 c1, c12; REQ-004 c12, c16). Since 1.2.5 the default is the brief plus
     Playwright MCP, which the spike verified (`spike-report.md` §S4, `sess-qa-studio-390`). Playwright Test Agents
     is an explicit option that the spike did not verify.
   - Still open (OI-5): whether a host-side generator's file writes can be held until the engineer accepts the change
     (REQ-003 c4). If they cannot, c4 needs a PO decision.
2. The Design deferrals accepted in `sess-qa-studio-008` are decided by design ADR-004…ADR-007 and ADR-009
   (`design.md` §4.3). The grouping rule and the `init` convention set are folded in as REQ-004 c17, c18 and REQ-008
   c5 (D-1, `sess-qa-studio-016`). No `PENDING_DEFINITION` remains in a criterion. The anti-pattern score is 1.0.
3. Resolved: the seven entities are in `docs/architecture/domain-model.md`, section "QA Studio (kit tool)" (Domain
   Gate PASS, `sess-qa-studio-014`). The "(new, flagged)" labels below date from 1.0.0 and are kept for history.
4. The slice sits at all three AP-7 limits:
   - 8 capability behaviors, the criteria dimension as the Tech Lead ruled it (RSK-003, `sess-qa-studio-008`).
   - 10 functional REQs.
   - 7 entities.
   Any added behavior goes to a follow-up slice.

Last updated: 2026-12-08
Owner: Tech Lead (squad). Decision records: `sess-qa-studio-006` (Q-1…Q-10, OI-1, N-03), `sess-qa-studio-008`
(validation decisions), `sess-qa-studio-010` (OI-7), `sess-qa-studio-464` (project root from client roots) and
`sess-qa-studio-489` (Testability view only for a finished review), all human checkpoints by eencinas.

**Sources:** [`capability.md`](capability.md) rev 2 (B-01…B-08, N-01, N-02; N-03 deferred; NFRs; Q-1…Q-10),
[`intent.md`](intent.md) (MH-01…MH-07, no-gos, Mapped files widened by Q-7 and CON-003),
[`spec-validation-report.md`](spec-validation-report.md) 1.0 (`sess-qa-studio-007`), and the checkpoint
`sess-qa-studio-008`.
**Glossary:** [`glossary.md`](glossary.md) (rev 4). **Anti-pattern gate:** [`anti-patterns.md`](anti-patterns.md).

## Changelog

### 1.2.7 (2026-12-08): the Testability view opens once, with the finished review

Decision record: human checkpoint `sess-qa-studio-489` (Tech Lead, 2026-12-08). The testability review tool was
linked to the Testability view, so a host that renders views opened one for every step: the extracted criteria with
no verdict, each refused submission, and the accepted review. The review now runs without a view, and a separate
display tool opens the view once, as spec-drift's PR review does (work tools carry no view; `pr_review_status` opens
the dashboard). This revision is recorded as a checkpoint, so the slice stays in `implementation`. No REQ is
renumbered.
- **REQ-001 c3:** the view shows the accepted review, through the review display tool.
- **REQ-001 c7 (new):** no view opens while the review is in progress.

### 1.2.6 (2026-12-08): the server follows the project the MCP client has open

Decision record: human checkpoint `sess-qa-studio-464` (Tech Lead, 2026-12-08). Design: ADR-010, which supersedes
ADR-007 decisions 2 and 5. A user-level entry with `QA_STUDIO_PROJECT_ROOT` set to `${workspaceFolder}` made every tool
fail in a host that does not expand the variable, and an entry without the variable worked on the kit checkout only.
QA Studio now resolves the root as spec-drift does. This revision is recorded as a checkpoint, so the slice stays in
`implementation`. No REQ is renumbered.
- **REQ-007 c6:** split into the explicit variable (c6) and two new criteria: c9 (a blank or unexpanded value counts
  as unset) and c10 (a set value that is not an existing absolute directory still fails closed).
- **REQ-007 c8:** an entry with no usable variable now operates on the first `file://` root the MCP client reports,
  else on the working directory. The kit checkout is no longer a fallback.
- **REQ-007 c11 (new):** every result names the root and its source.
- **REQ-007 Description and Open note:** one user-level entry serves every project; the kit checkout's own entry
  follows the same rule.
- **REQ-010 c1:** the project-root variable is printed per client: `${workspaceFolder}` for `cursor`, `"$PWD"` for
  `claude-code`, none for `claude-desktop`, and the absolute path when `--project` is given.
- **CON-003** (1.2.0) is amended: the kit-checkout entry operates on the project the host has open.

### 1.2.5 (2026-11-26): default generator and healer path is `playwright-mcp`

Decision record: human checkpoint `sess-qa-studio-390` (Tech Lead, 2026-11-26). Evidence: `spike-report.md` §S4. Mode
A held on the brief plus Playwright MCP path for the generator and the healer on Cursor, Claude Desktop and Claude
Code Desktop. S4 has no `test-agents` rows, so that path is unverified. This revision is recorded as a checkpoint, so
the slice stays in `implementation`. No REQ is renumbered, and the roles of existing criteria are swapped:
- **REQ-003 c1:** the default for a web case is now the generation brief plus Playwright MCP.
- **REQ-003 c12:** Playwright Test Agents is now the explicit `test-agents` option, unverified by the spike.
- **REQ-003 c11:** names both paths as host-side runs.
- **REQ-004 c16:** the default fix-test for a web test is now the healing brief plus Playwright MCP.
- **REQ-004 c12:** points to c16, with the Playwright Test Agents healer as the explicit `test-agents` option.
- The REQ-003 Description and header factor 1 are updated to match.

### 1.2.4 (2026-11-26): VS Code Copilot removed from the mandatory v1 hosts

Decision record: human checkpoint `sess-qa-studio-029` (Tech Lead/PO, 2026-11-26; amends Q-1). The mandatory v1
hosts are now Cursor (user-level config), Claude Desktop and Claude Code Desktop. VS Code Copilot moves to a
follow-up slice. This revision is recorded as a checkpoint, so the slice stays in `implementation`. No REQ is
renumbered.
- **REQ-006:** the Actor line and c5 list the three mandatory hosts.
- **REQ-010:** `vscode` is dropped from the client list. Three clients remain (`cursor`, `claude-code`,
  `claude-desktop`), matching `spec-drift config`, and the TRC-004 Open note is removed.
- **§Deferred:** adds VS Code Copilot host support.

### 1.2.3 (2026-11-26): design fold-in (D-1)

This revision folds design text into the spec, as override `sess-qa-studio-016` (D-1) directs, from
`design.md` §14. It is recorded as a checkpoint, so the slice stays in `task_planning`. No REQ is renumbered, and no
behavior is added beyond the design text.
- **REQ-004:** new c17 (failure signature grouping) and c18 (connection-failure grouping per host). The Open note
  cites c15, c17 and c18 (ADR-005) and design §4.3. OI-2 is closed.
- **REQ-008:** c5 is replaced by the convention-set text. The three Open points are decided (ADR-009). OI-4a is
  closed.
- **Open notes** that marked `PENDING_DEFINITION` now cite the deciding ADR:
  - REQ-001 verdict scale: ADR-004.
  - REQ-002 reference format, statuses and flaky flag: ADR-004.
  - REQ-003 allowlist shape: ADR-004, ADR-007.
  - REQ-005 results locations: ADR-009.
  - REQ-006 PII masking: ADR-006.
  - REQ-007 project-root variable: ADR-007.
  - REQ-009 slice-qualified format: ADR-004.
  - OI-3 and OI-4 are closed.
- **Header:** uncertainty factors 2 and 3 updated (Design decided, Domain phase done).

### 1.2.2 (2026-11-26): re-validation follow-ups

Fixes the three items that re-validation (`sess-qa-studio-012`) left for the spec agent. No REQ is renumbered, no
behavior is added, and the validation gate stays PASS.
- **AMB-009:** REQ-003 c2 and REQ-004 c12 now say that the MCP host model writes Bruno requests and regenerated `.bru`
  content, and QA Studio validates them under REQ-003 c3, c8 and c10 before it presents the reviewable change (Q-5).
  §Conventions and REQ-003 c3/c4 name the host as the producer.
- **CON-004:** REQ-006 c3 now opens with "Where `serve` has a built-in host bridge", so c7 is its fallback.
- **TRC-005:** the convention set moves to open item OI-4a, with the same fold-in-before-Task-Planning obligation as
  OI-2.

### 1.2.1 (2026-11-26): OI-7 decided

Decision record: `sess-qa-studio-010` (PO). New criterion REQ-004 c16: where the host has no Playwright Test Agents
healer, fix-test for a web test returns a healing brief, and the host agent edits the test with Playwright MCP as a
reviewable change. OI-7 is closed. No other criterion changes.

### 1.2.0 (2026-11-26): validation revision

This revision resolves the findings that `spec-validation-report.md` 1.0 routes to the spec agent, and applies the
Tech Lead/PO decisions in `sess-qa-studio-008`. No REQ is renumbered.

- **CON-001 (HIGH):**
  - REQ-003 c1 and REQ-004 c12 now have the MCP host agent run Playwright Test Agents. QA Studio passes the
    environment allowlist (REQ-003 c13) and shows the result as a reviewable change.
  - The allowlist is checked before generation (REQ-003 c14).
  - REQ-003 c11 and REQ-004 c8 stay on QA Studio itself.
- **ACT-001 (HIGH):** REQ-008 c6 protects case files and existing config values when `qa/` already exists, and c7
  covers the case where no framework is detected.
- **AMB-001:** a grouping floor, REQ-004 c15.
- **AMB-002:** REQ-008 c1 is split: frameworks and locations stay in c1, and conventions move to c5.
- **AMB-003** (PO: no cache in `qa/`): REQ-005 c1 reads the newest result from the configured results locations on
  each call; c10 covers a project with no results location configured.
- **AMB-004:** REQ-006 c1 now applies to every tool result.
- **AMB-005:** REQ-009 c1 qualifies harness references by their slice.
- **AMB-006:** new criteria REQ-002 c8 (where the requirement reference comes from) and c9 (safe path segment,
  SEC-09).
- **AMB-007:** an Open note on REQ-001.
- **CON-002:** REQ-004 c14 (the flaky flag does not change `status`) and REQ-005 c9 (only missing or invalid listed
  fields exclude a case).
- **CON-003:** the REQ-007 Description is scoped to target projects. c7 names the kit checkout's
  `.agents/mcp/mcp.json` and its projections, and states which project the kit-checkout entry operates on.
- **NFR-001** (PO: test data is Internal and may contain PII): new criterion REQ-006 c8, with no raw bodies or
  attachments. REQ-004 c3 and c13 refer to it.
- **NFR-002:** §Conventions now names the judgement producer and the point where the synchronous budget is measured.
  New criteria REQ-001 c6 and REQ-002 c10 validate what the host submits.
- **NFR-003:** an Open note on REQ-007.
- **TRC-001:** REQ-008 c8 records the detected hosts as the environment allowlist.
- **TRC-002:** `(SHOULD)` and `(COULD)` are added to the REQ-009 and REQ-010 headings.
- **TRC-003:** stale claims about the decision record are corrected (`sess-qa-studio-006`, `-008`).
- **TRC-004:** a REQ-010 note that the `vscode` output has no `spec-drift` precedent.
- **RSK-001** (PO): new criterion REQ-006 c7, the HTML text-summary fallback for `serve`.
- **RSK-002** (PO and validation): REQ-003 gains an automation tool entry and c12 (the generation brief). REQ-006 c5
  now defines "answer" as performing the REQ's behavior.
- **ACT-002:** REQ-004 c13 and c14 cover failed results that carry no case link.
- **EARS-001:** REQ-002 c2 is rewritten as a system response.
- **DOM-001:** the header now counts seven entities.

### 1.1.0 (2026-11-25): PO answers to the spec questions

Decision record: `sess-qa-studio-006`. OI-1 was closed (REQ-004 c12–c14), and N-03 was deferred (ID 011 retired).

### 1.0.0 (2026-11-25): first spec

Eleven requirements (IDs 001…011). Spec Gate PASS at 0.86 (session `004-phase_completed-spec.json`).

## Conventions

- **QA Studio** is the system under specification: the `tools/qa-studio` MCP server, its CLI `qa-studio`, and its
  views.
- **The engineer** is the QA automation engineer.
- **Judgements and generated content:** testability verdicts, suggested rewrites, proposed test cases,
  failure-group labels, Bruno requests and regenerated `.bru` content are produced by the MCP host model through the QA Studio prompts (`qa-review`, `qa-cases`, `qa-automate`,
  `qa-triage`). QA Studio's tools then validate, store and render them. The QA Studio server calls no model of its own
  (validation NFR-002).
- **Synchronous budget:** 10 s at the 95th percentile on a target project with at most 500 test cases and 5,000 test
  results (Q-9).
  - It is measured at the QA Studio server, from receipt of the tool call to the tool result.
  - It excludes host-model generation time and the work the host agent does outside QA Studio.
- **Results locations:** the paths to Playwright Allure results and Bruno JUnit or JSON reports that the QA Studio
  project config records. QA Studio reads them on each call and keeps no result cache in `qa/` (PO, AMB-003).
- Criteria are numbered c1, c2, … within each REQ.
- `PENDING_DEFINITION` marks a fact that a later phase decides. Its owner is named next to it. Each one listed here
  was accepted as a Design deferral in `sess-qa-studio-008`.

---

## Feature: Testability review (MH-01)

### REQ-001: Testability verdict for every acceptance criterion

**Category:** FEATURE
**Source:** MH-01
**Description:** QA Studio returns a testability verdict for each acceptance criterion of a story. For each criterion
judged not verifiable, it also returns a suggested rewrite for the PO.
**Actor:** QA automation engineer (requests the review); MCP host model (produces the judgement); PO (receives the
rewrites); Developer (receives the findings)

**Acceptance Criteria (EARS):**
- c1. When the engineer invokes the `qa-review` MCP prompt or the testability review tool with a story's acceptance
  criteria as Markdown or plain text, QA Studio shall return each acceptance criterion of that story exactly once.
  Each criterion shall carry exactly one testability verdict.
- c2. When a testability verdict states that a criterion is not verifiable, QA Studio shall attach a suggested rewrite
  of that criterion, addressed to the PO.
- c3. Where the MCP host renders MCP App views, when the review display tool is called with the identifier of an
  accepted review, QA Studio shall show that review, with every verdict and rewrite, in the Testability view.
- c4. When the engineer calls the testability review tool, QA Studio shall return its result within the synchronous
  budget.
- c5. If the supplied text contains no acceptance criterion, then QA Studio shall return a result that says no
  criterion was found, and shall return no verdict.
- c6. If a review result submitted to the testability review tool leaves out a criterion of the supplied text, or
  gives a criterion more than one verdict, then QA Studio shall reject the result and shall name that criterion.
- c7. While a testability review is in progress, that is, when the testability review tool returns the criteria to
  judge, a refusal or an accepted review, QA Studio shall not open the Testability view for that result. The
  accepted result shall name the review display tool and the review identifier (`sess-qa-studio-489`).

**Open:** none. The verdict scale is decided by design ADR-004 (`design.md` §4.3): `verifiable`,
`partially_verifiable`, `not_verifiable`. The latter two trigger the c2 rewrite (AMB-007).
**Domain Entities:** Requirement reference (new, flagged); value object Testability verdict (new, flagged)
**Non-Functional Classification:** USABILITY, PERFORMANCE
**Priority:** MUST
**Traceability:** capability.md B-01, Entry points (`qa-review`), NFR Performance; intent MH-01, Appetite P1;
validation NFR-002, AMB-007

---

## Feature: Case design and approval (MH-02)

### REQ-002: Proposed test cases, approved into the store folder

**Category:** FEATURE
**Source:** MH-02
**Description:** QA Studio proposes typed positive, negative and boundary test cases for a story. When the engineer
approves a case, QA Studio writes it as one YAML file in the store folder, traced to a requirement reference that is
a safe path segment.
**Actor:** QA automation engineer; MCP host model (produces the proposals)

**Acceptance Criteria (EARS):**
- c1. When the engineer invokes the `qa-cases` MCP prompt or the case proposal tool with a story's acceptance criteria
  as Markdown or plain text, QA Studio shall return proposed test cases in status `proposed`. Each case shall carry
  exactly one kind (`positive`, `negative` or `boundary`), exactly one type (`web` or `API`), and the requirement
  reference it verifies.
- c2. Where the MCP host renders MCP App views, QA Studio shall show the proposed test cases in the Cases view. It
  shall accept an edit to every field listed in c4 before the engineer approves the case.
- c3. While a test case is in status `proposed`, QA Studio shall not write it to the store folder.
- c4. When the engineer approves a test case, QA Studio shall write it as one YAML file
  `qa/cases/<requirement-ref>/TC-NNN.yaml`. The file shall have the fields `id`, `title`, `requirement_ref`, `kind`,
  `type`, `priority`, `preconditions`, `steps`, `expected` and `status`. Its `status` shall be `approved`, and its
  `requirement_ref` shall equal the case's requirement reference.
- c5. When QA Studio assigns a `TC-NNN` ID to an approved test case, QA Studio shall choose an ID that no other test
  case file in the store folder uses (DERIVED from glossary "TC-NNN: test case ID pattern").
- c6. If a test case needs a credential, then QA Studio shall write the name of the environment variable that holds it
  into the case file, never the credential's value (SEC-04, SEC-05).
- c7. When the engineer calls the case proposal tool, QA Studio shall return its result within the synchronous
  budget.
- c8. If the supplied acceptance criteria carry no requirement reference, and the harness adapter (REQ-009) supplies
  none, then QA Studio shall ask the engineer for the requirement reference. It shall propose no test case until the
  engineer supplies one (AMB-006).
- c9. If a requirement reference is not a single safe path segment, then QA Studio shall reject it, name it, and write
  no file. A reference is not a safe path segment when it is empty, is `.` or `..`, starts with `.`, or contains `/`,
  `\` or a control character (SEC-09, AMB-006).
- c10. If a proposal submitted to the case proposal tool has a case without exactly one kind, exactly one type, or a
  requirement reference, then QA Studio shall reject that case and shall name the missing or invalid field.

**Open:** none. Design ADR-004 (`design.md` §4.3) decides three points:
- the requirement reference format, which is stricter than the c9 floor;
- the case statuses: `approved` is the only stored status;
- the flaky flag format.
**Domain Entities:** Test case, Requirement reference, Store folder (all new, flagged)
**Non-Functional Classification:** SECURITY, PERFORMANCE
**Priority:** MUST
**Traceability:** capability.md B-02, Entry points (`qa-cases`), NFR Security, NFR Performance; intent MH-02; Q-2, Q-3,
Q-4; validation AMB-006, EARS-001, NFR-002

---

## Feature: Automation as a reviewable change (MH-03)

### REQ-003: Automated test proposed as a reviewable change and written only on acceptance

**Category:** FEATURE
**Source:** MH-03
**Description:** For an approved test case, the engineer gets a Playwright test (web) or a Bruno request (API) that
carries the case link.
- For web cases, by default, the MCP host agent writes the test with Playwright MCP from a generation brief. When the
  engineer explicitly chooses the `test-agents` option, the host agent generates it with Playwright Test Agents.
- For API cases, the MCP host model writes the Bruno request.
- QA Studio limits generation to the environment allowlist and validates what the host produces.
- QA Studio shows the test as a reviewable change and writes it only after acceptance, inside the write allowlist.
- QA Studio itself runs nothing.
**Actor:** QA automation engineer (requests, reviews, accepts); MCP host agent and model (generate web tests and
Bruno requests, and run tests outside QA Studio); CI (runs tests)

**Acceptance Criteria (EARS):**
- c1. When the engineer invokes the `qa-automate` MCP prompt or the automation tool for an approved web test case
  without choosing the `test-agents` option, QA Studio shall return a generation brief from which the MCP host agent
  writes a Playwright test with Playwright MCP. The brief holds the case steps, suggested locators and the environment
  allowlist. The test shall be tagged `@TC-NNN` with that case's ID, and QA Studio shall present it as a reviewable
  change under c4 (CON-001, Q-5, RSK-002). This is the default path, verified by the P0 spike (`spike-report.md` §S4:
  Mode A held on Cursor, Claude Desktop and Claude Code Desktop; `sess-qa-studio-390`).
- c2. When the engineer invokes the `qa-automate` MCP prompt or the automation tool for an approved API test case,
  QA Studio shall direct the MCP host model to write a Bruno request whose `meta` block carries `tags: [TC-NNN]` with
  that case's ID. QA Studio shall validate the request under c3, c8 and c10 before it presents the reviewable change
  (AMB-009; Q-5: the QA Studio server calls no model).
- c3. When the MCP host produces an automated test under c1, c2 or c12, QA Studio shall check that it carries the
  case link and does not carry the requirement reference (Q-2: the requirement reference lives only in the case file).
- c4. When the MCP host produces an automated test under c1, c2 or c12, QA Studio shall present it to the engineer as a reviewable change that shows
  the target path and the diff. QA Studio shall write no file before the engineer accepts that change.
- c5. When the engineer accepts the reviewable change, QA Studio shall write the file into the test location: the
  Playwright `testDir` or the Bruno collection that `qa-studio init` detected, or the location the QA Studio project
  config sets when it sets one (Q-4).
- c6. If the engineer rejects the reviewable change, then QA Studio shall write no file.
- c7. If a reviewable change targets a path outside the write allowlist, then QA Studio shall refuse to write it and
  shall name that path. The write allowlist is the store folder, the Playwright test location and the Bruno
  collection.
- c8. If a generated Playwright test or Bruno environment names a host that is not in the environment allowlist of
  the QA Studio project config, then QA Studio shall not offer the change for acceptance, and shall name that host.
- c9. If the engineer requests automation of a test case whose status is not `approved`, then QA Studio shall produce
  no automated test and shall report the case's status.
- c10. If a generated test needs a credential, then QA Studio shall reference the environment variable that holds it,
  and shall not write the credential's value into the test or the Bruno environment (SEC-04, SEC-05).
- c11. While QA Studio produces, presents or writes an automated test, the QA Studio server shall not start any
  process that runs a test or executes generated code. Browser and test runs through Playwright MCP or Playwright
  Test Agents belong to the MCP host agent (Q-5, intent no-go).
- c12. Where the engineer chooses the `test-agents` option for an approved web test case, QA Studio shall direct the
  MCP host agent to generate the Playwright test with Playwright Test Agents. The test shall be tagged `@TC-NNN` and
  presented as a reviewable change under c4. The P0 spike did not verify this option (`spike-report.md` §S4 has no
  `test-agents` rows; `sess-qa-studio-390`).
- c13. When QA Studio directs the MCP host agent to generate or heal a web test, QA Studio shall pass the environment
  allowlist and shall state that the agent may open only hosts in it (CON-001).
- c14. If the environment allowlist in the QA Studio project config is absent or empty, then QA Studio shall not
  direct any generation or healing, and shall report that the allowlist must be set (CON-001: the check runs before
  generation).

**Open:** one point stays open; the other is decided.
- The shape of the environment allowlist is decided by design ADR-004 and ADR-007 (`design.md` §4.3).
- P0 spike (OI-5): whether a host-side generator's file writes can be held until acceptance (c4). If they cannot, c4
  returns to the PO.
**Domain Entities:** Automated test, Test case, QA Studio project config (all new, flagged); value objects Case link,
Reviewable change, Environment allowlist (new, flagged)
**Non-Functional Classification:** SECURITY
**Priority:** MUST
**Traceability:** capability.md B-03, Entry points (`qa-automate`), NFR Security, Out of Scope; intent MH-03, No-gos,
Rabbit holes; Q-2, Q-4, Q-5; validation CON-001, RSK-002; `sess-qa-studio-008` (RSK-002); `sess-qa-studio-390`,
`spike-report.md` §S4

---

## Feature: Failure triage (MH-04)

### REQ-004: Failed results grouped with evidence and triage actions

**Category:** FEATURE
**Source:** MH-04
**Description:** QA Studio reads existing Playwright Allure results and Bruno JUnit or JSON reports, from local paths
or from a GitHub Actions run. It puts each failed test result into one failure group, with results that share an
error message and failing location kept together. It shows each group's evidence and offers the fix-test, report-bug
and mark-flaky actions. QA Studio never produces the results.
**Actor:** QA automation engineer; MCP host agent (heals web tests for fix-test)

**Acceptance Criteria (EARS):**
- c1. When the engineer invokes the `qa-triage` MCP prompt or the triage tool for Playwright Allure results or a Bruno
  JUnit or JSON report at a local path, QA Studio shall read them and shall place each failed test result in exactly
  one failure group.
- c2. When the engineer requests triage of a GitHub Actions run, QA Studio shall download that run's result artifacts
  and shall triage them as c1 does for local results.
- c3. When QA Studio shows a failure group, QA Studio shall show the failed test results in it. For each one it shall
  show the automated test, its case link when the test carries one, and the evidence the report holds for it (at
  least the error message, within the limits of REQ-006 c8). QA Studio shall also offer the fix-test, report-bug and
  mark-flaky actions on the group.
- c4. Where the MCP host renders MCP App views, QA Studio shall show the failure groups in the Triage view.
- c5. If reading the results (report parsing or artifact download) cannot complete within the synchronous budget,
  then QA Studio shall return a `runId` within that budget. When the MCP host polls that `runId`, QA Studio shall
  return the read's status, and the triage result once the read is complete (Q-5).
- c6. When the engineer calls the triage tool on results whose read is complete, QA Studio shall return the failure
  groups within the synchronous budget.
- c7. If a results file cannot be parsed, then QA Studio shall name that file and shall triage the remaining files
  (SEC-09).
- c8. While QA Studio triages, the QA Studio server shall not run any test to produce or refresh a test result (Q-5).
- c9. If an action that the engineer selects changes a file, then QA Studio shall present that change as a reviewable
  change under REQ-003 c4, c6 and c7.
- c10. When the engineer selects report-bug, QA Studio shall not send data to any external tracker (no-go: Jira,
  Xray, TestRail).
- c11. When QA Studio downloads a GitHub Actions artifact, QA Studio shall read the GitHub credential from the
  environment, and shall not include it in any tool output, view or log (SEC-04, SEC-05).
- c12. When the engineer selects fix-test on a failure group, QA Studio shall produce a reviewable change to the
  automated test of each linked failed test result in the group, written under c9 (OI-1, `sess-qa-studio-006`):
  - for a web test, by default through the healing brief and Playwright MCP of c16; where the engineer chooses the
    `test-agents` option, by directing the MCP host agent to heal the test with the Playwright Test Agents healer,
    passing the environment allowlist under REQ-003 c13 and c14 (`sess-qa-studio-390`);
  - for an API test, by directing the MCP host model to regenerate the `.bru` file, which QA Studio validates under
    REQ-003 c3, c8 and c10 before it presents the reviewable change (AMB-009).
- c13. When the engineer selects report-bug on a failure group, QA Studio shall return to the engineer a bug-report
  text with the case ID, the requirement reference, the steps and the evidence of the group's failed test results. It
  shall make no tracker call (c10) and write no file. For each failed test result that carries no case link, the text
  shall say so in place of the case ID and requirement reference (OI-1; ACT-002).
- c14. When the engineer selects mark-flaky on a failure group, QA Studio shall produce a reviewable change that sets
  a flaky flag in the test case file of each linked failed test result's case. The flag shall not change the case's
  `status`. QA Studio shall skip each failed test result that carries no case link and shall name it (OI-1; CON-002,
  ACT-002).
- c15. If two failed test results have the same error message and the same failing location, then QA Studio shall
  place them in the same failure group (AMB-001 floor).
- c16. When the engineer selects fix-test for a web test in a failure group without choosing the `test-agents`
  option, QA Studio shall return a healing brief. The brief holds the failed step, the error, the
  evidence (within the limits of REQ-006 c8) and the environment allowlist. The host agent edits the test from it with
  Playwright MCP, and QA Studio presents the edit as a reviewable change under c9. This is the default healer path,
  verified by the P0 spike (`spike-report.md` §S4; PO OI-7 `sess-qa-studio-010`; default since
  `sess-qa-studio-390`).

- c17. When QA Studio places failed test results in failure groups, QA Studio shall give each failed test result a
  failure signature made of its failure class, the first line of its error message after normalization, and its
  failing location, and shall place failed test results with equal failure signatures in the same failure group.
  Normalization masks personal data as REQ-006 c8 requires, and replaces numbers, UUIDs, hexadecimal identifiers of
  8 or more characters, ISO timestamps and URL query strings with fixed placeholders. The failure class is derived
  from the error message alone. The failing location is the first stack frame inside a test location for a
  Playwright result, and the request file with the failing assertion for a Bruno result (OI-2, design ADR-005).
- c18. If two or more failed test results have a connection failure class (connection refused, DNS failure, TLS
  failure, navigation timeout, or an HTTP 5xx status) against the same host as named in their error messages, then
  QA Studio shall place them in one failure group whatever their failing locations, and shall name that host in the
  group's label (OI-2, design ADR-005).
**Open:** none. The grouping rule is c15, c17 and c18 (Design ADR-005). The format of the flaky flag is in design
§4.3.
**Domain Entities:** Test result, Failure group, Automated test, Test case (all new, flagged); value object Flaky flag
(new, flagged)
**Non-Functional Classification:** PERFORMANCE, SECURITY, RELIABILITY
**Priority:** MUST
**Traceability:** capability.md B-04, Entry points (`qa-triage`), NFR Performance, NFR Security; intent MH-04, Rabbit
holes (async `runId`), No-gos; Q-5; OI-1 (`sess-qa-studio-006`); OI-7 (`sess-qa-studio-010`); validation AMB-001, CON-001, CON-002, ACT-002,
NFR-001

---

## Feature: Coverage (MH-05)

### REQ-005: Coverage rows, gaps, orphans, and a warn-only check

**Category:** FEATURE
**Source:** MH-05
**Description:** QA Studio shows one coverage row per approved test case: the requirement reference, then the case,
then its automated tests, then the last result of each. The last result is read from the configured results
locations on each call. QA Studio names every coverage gap. `qa-studio check` prints the same gaps and the
success-metric counts, and always exits 0.
**Actor:** QA automation engineer; Tech Lead (decided that the gate is warn-only in v1)

**Acceptance Criteria (EARS):**
- c1. When the engineer requests coverage through the coverage tool or `qa-studio coverage`, QA Studio shall return
  one coverage row per approved test case. Each row shall show the requirement reference, the case ID, each automated
  test that carries that case link, and the last result of each of those tests. The last result is the newest result
  for that test in the results locations, read at the time of the request. QA Studio keeps no result cache in `qa/`
  (PO, AMB-003).
- c2. When an automated test in a coverage row has no result in the results locations, QA Studio shall show its last
  result as none.
- c3. When an approved test case has no automated test that carries its case link, QA Studio shall list that case as
  a coverage gap.
- c4. Where the MCP host renders MCP App views, QA Studio shall show the coverage rows and gaps in the Coverage view.
- c5. When `qa-studio check` runs, QA Studio shall print the same coverage gaps that the coverage tool returns for the
  same project state, and shall exit 0 whatever gaps it finds (warn only in v1).
- c6. When `qa-studio check` runs, QA Studio shall print three things (Success Metrics, Q-10):
  - the number of approved test cases;
  - the number of those that have an automated test carrying their case link;
  - every orphan automated test, meaning one whose case link names no approved test case.
- c7. When the engineer calls the coverage tool, QA Studio shall return its result within the synchronous budget.
- c8. When `qa-studio check` runs on a target project with at most 500 test cases and 5,000 test results, QA Studio
  shall complete within 15 s.
- c9. If a case file in the store folder lacks a field listed in REQ-002 c4, or holds an invalid value in one, then
  QA Studio shall name the file and the field, and shall leave that file out of the coverage rows (SEC-09). A field
  not listed there, such as the flaky flag, shall not exclude the file (CON-002).
- c10. If the QA Studio project config records no results location, then QA Studio shall show every last result as
  none and shall state that no results location is configured.

**Open:** none. Design ADR-009 (`design.md` §4.3) decides how the results locations are filled: `init` fills them by
detection, and the engineer may edit them.
**Domain Entities:** Test case, Automated test, Test result, Requirement reference (all new, flagged); value objects
Coverage row, Coverage gap, Case link (new, flagged)
**Non-Functional Classification:** PERFORMANCE, OBSERVABILITY
**Priority:** MUST
**Traceability:** capability.md B-05, Entry points (CLI `coverage`, `check`), NFR Performance, Success Metrics; intent
MH-05, Appetite P1; Q-4, Q-9, Q-10; validation AMB-003, CON-002; `sess-qa-studio-008` (AMB-003)

---

## Feature: Fallbacks and mandatory hosts (MH-06, Q-1, Q-6)

### REQ-006: Text summary, loopback `serve`, and every mandatory host answered

**Category:** FEATURE
**Source:** MH-06
**Description:** Every QA Studio tool result carries a text summary that names every item its view would show, paged
above 8 KB, with no raw bodies or attachments. `qa-studio serve` shows the four views on a loopback address, or their
text summaries as HTML when no host bridge is available. Each mandatory MCP host gets the behavior of every MUST
prompt and tool.
**Actor:** QA automation engineer; MCP host (Cursor, Claude Desktop, Claude Code Desktop); Tech Lead
(decided the hosts)

**Acceptance Criteria (EARS):**
- c1. When a QA Studio tool returns a result, QA Studio shall put a text summary in it that names every item the view
  would show: IDs, verdicts, counts and coverage gaps (AMB-004).
- c2. If a tool result's text summary would exceed 8 KB, then QA Studio shall return at most 8 KB inline, page the
  remaining items, and state in the text how to request the next page. Every item shall appear on exactly one page.
- c3. Where `serve` has a built-in host bridge, when the engineer runs `qa-studio serve`, QA Studio shall serve the
  Testability, Cases, Coverage and Triage views on a loopback address through that bridge, and shall print that address. Each view shall show the
  same result its tool returns to an MCP host (Q-6).
- c4. While `qa-studio serve` runs, QA Studio shall accept connections only on the loopback interface, for one user,
  with no authentication surface (no-go: no shared HTTP server).
- c5. Where the MCP host is Cursor, Claude Desktop or Claude Code Desktop, QA Studio shall perform the
  behavior of each MUST prompt and tool of REQ-001…REQ-005 in that host, through the prompt or the tool. It shall use
  its views where the host renders them, and the text summary of c1 otherwise (Q-1). An error result does not meet
  this criterion (RSK-002).
- c6. While QA Studio writes a tool result, view data or a log line, QA Studio shall not include the value of any
  credential it reads from the environment (SEC-04, SEC-05).
- c7. Where `serve` has no built-in host bridge (a P0 spike outcome), QA Studio shall serve the text summaries of the
  four views as plain HTML on the loopback address, under c4 (PO, RSK-001, `sess-qa-studio-008`).
- c8. While QA Studio writes a text summary, a view's tool result or bug-report text, QA Studio shall not include a
  raw request body, a raw response body or attachment content from a test result. Test data is Internal and may
  contain PII (PO, NFR-001, `sess-qa-studio-008`; SEC-05).

**Open:** none. Design ADR-006 decides how messages that may hold PII are masked: structural exclusion plus
deterministic masking at one choke point. c8 is the floor.
**Domain Entities:** MCP host (new actor, flagged); views over the entities of REQ-001…REQ-005
**Non-Functional Classification:** COMPATIBILITY, SECURITY, PERFORMANCE
**Priority:** MUST
**Traceability:** capability.md B-06, Actors (MCP host), NFR Performance (8 KB), NFR Security (loopback, secrets,
data classification), NFR Compatibility (hosts); intent MH-06, Rabbit holes; Q-1 (amended by `sess-qa-studio-029`), Q-6, Q-9; validation AMB-004,
NFR-001, RSK-001, RSK-002; `sess-qa-studio-008`

---

## Feature: Harness independence and distribution (MH-07, Q-7)

### REQ-007: Runs without the harness; kit-checkout only; host-level registration

**Category:** MODULE
**Source:** MH-07
**Description:** QA Studio runs against a target project with no harness installed. Its runtime does not import the
kit's `cli/` and does not read `.harness/` outside the optional adapter. It is installed only from the kit checkout.
In a target project, it is registered at host level and never in that project's `.agents/mcp/mcp.json`. One host-level
entry serves every project: the server operates on the project the MCP client has open, unless the entry pins one. The
kit checkout's own MCP configs list it, as they list `jev-gate`.
**Actor:** QA automation engineer (registers and runs QA Studio); Tech Lead (decided the distribution model)

**Acceptance Criteria (EARS):**
- c1. While QA Studio runs, its runtime code shall not import any module under the kit's `cli/` directory.
- c2. While QA Studio runs against a target project, QA Studio shall neither write any path under `.harness/` nor
  read one. The one exception is the requirements adapter of REQ-009, which may read
  `.harness/specs/*/requirements.md`, and only when `.harness/specs` exists.
- c3. When QA Studio runs against a target project that has no `.harness/` directory, QA Studio shall provide every
  MUST behavior of REQ-001…REQ-006 and REQ-008.
- c4. When the kit installer runs on a target project, the installer shall not write a `qa-studio` entry into that
  project's `.agents/mcp/mcp.json`. The kit install test (`cli/test/install.sh`) shall fail if such an entry exists
  (Q-7).
- c5. When the kit npm package is packed, the package shall contain no path under `tools/qa-studio/` (Q-7, intent
  no-go).
- c6. Where the engineer registers QA Studio in an MCP host's user-level configuration with the absolute path to the
  kit checkout's QA Studio entry point and the project-root environment variable set to the absolute path of an
  existing directory, the QA Studio server shall operate on the target project that variable names (Q-7).
- c7. When `cli/mcp/mcp.json` and the kit checkout's `.agents/mcp/mcp.json`, with the runtime files
  `cli/mcp/sync-runtime-mcp.cjs` generates from it, are regenerated, they shall include a `qa-studio` server entry
  (Tech Lead constraint; intent Mapped files widened by CON-003).
- c8. Where a `qa-studio` server entry sets no project-root environment variable, the QA Studio server shall operate
  on the first `file://` root that the MCP client reports for `roots/list`, asked before each call. If the client
  reports no such root or does not answer, then the QA Studio server shall operate on its working directory (ADR-010;
  replaces the kit-checkout fallback of CON-003).
- c9. Where the project-root environment variable is blank or still holds an unexpanded `${…}` placeholder, the QA
  Studio server shall treat the variable as not set and shall resolve the project root under c8 (ADR-010).
- c10. If the project-root environment variable is set to a value that c9 does not cover and that is not the absolute
  path of an existing directory, or if the root taken from the MCP client under c8 is not an existing directory, then
  every QA Studio tool shall answer the fault `PROJECT_ROOT_INVALID` naming the value, and QA Studio shall not operate
  on any other root (ADR-007 decision 2, kept by ADR-010).
- c11. When a QA Studio tool returns a result, the first line of its text summary and `structuredContent.project`
  shall name the project root and its source, one of `env`, `client-roots`, `cwd` or `flag` (ADR-007 decision 4,
  AMB-010).

**Open:** one point is decided; one stays an ASSUMPTION.
- The project-root environment variable is `QA_STUDIO_PROJECT_ROOT` (design ADR-007). The server resolves the root
  as the variable, else the MCP client's roots, else the working directory (design ADR-010, same rule as
  `tools/spec-drift`). The CLI resolves it as `--project`, else the variable, else the working directory.
- The Node and pnpm versions are an ASSUMPTION for Design (NFR-003). `tools/spec-drift` uses Node 24.22.2 and the kit
  root uses Node 22.23.3, so the c4, c5 and c7 checks run under the kit's Node 22 while QA Studio runs under its own
  runtime.
**Domain Entities:** none beyond the tool itself; the harness terms Project install and Slice are not touched
**Non-Functional Classification:** PORTABILITY, MAINTAINABILITY
**Priority:** MUST
**Traceability:** capability.md B-07, Business Context (Tech Lead constraints, Q-7), Current implementation audit
(installer, npm `files`), Out of Scope; intent MH-07, No-gos, Mapped files (widened by Q-7 and CON-003); validation
CON-003, NFR-003

---

## Feature: Project initialization (Appetite P1)

### REQ-008: `qa-studio init` detects frameworks and hosts, and creates the store folder without overwriting anything

**Category:** FEATURE
**Source:** MH-02 (store folder), Appetite P1 (`init`), Rabbit holes ("layouts vary")
**Description:** `qa-studio init` reports the detected frameworks, test locations, hosts and conventions. It creates
the store folder with a QA Studio project config that records them. It never changes an existing test file, case file
or config value.
**Actor:** QA automation engineer

**Acceptance Criteria (EARS):**
- c1. When the engineer runs `qa-studio init` in a target project, QA Studio shall report each detected framework
  (Playwright, Bruno) and the test location it detected for that framework (Playwright `testDir`, Bruno collection).
- c2. When the engineer runs `qa-studio init` in a target project that has no store folder, QA Studio shall create the
  store folder `qa/` and a QA Studio project config in it. The config shall record the detected frameworks and test
  locations.
- c3. While `qa-studio init` runs, QA Studio shall not modify or delete any existing test file: Playwright tests, Bruno
  requests, or Bruno environments.
- c4. Where the QA Studio project config sets a test location for a framework, QA Studio shall use that location
  instead of the detected one (Q-4).
- c5. When the engineer runs `qa-studio init` in a target project, QA Studio shall report, for each item of the
  convention set, the value it detected or that it detected none, and shall read every value statically without
  running project code. The convention set is: the Playwright config file, its test directory, its test file suffix,
  its test ID attribute, its base URL, its tag style (`tag` option or title tag) and its page-object folder; the
  Bruno collection root, its environment names and its base-URL variable name; the Allure results directory and the
  Bruno report paths; and the names of the GitHub Actions artifacts that upload them (AMB-002; OI-4a, design
  ADR-009).
- c6. If the store folder already exists when `qa-studio init` runs, then QA Studio shall not modify or delete any test
  case file in it, and shall not change any value already set in the QA Studio project config (ACT-001).
- c7. If `qa-studio init` detects neither Playwright nor Bruno, then QA Studio shall report that no framework was
  detected (ACT-001).
- c8. When `qa-studio init` runs, QA Studio shall report the hosts it detected (the Playwright `baseURL` and the Bruno
  environment hosts). It shall record them as the environment allowlist in the QA Studio project config, unless c6
  applies to an allowlist that is already set (TRC-001).

**Open:** none. Design ADR-009 decides all three points:
- the convention set is c5;
- `init` on an existing store folder adds only absent keys and reports values that differ from detection;
- `init` creates the store folder even when no framework is detected.
**Domain Entities:** QA Studio project config, Store folder (new, flagged); value object Environment allowlist (new,
flagged)
**Non-Functional Classification:** USABILITY, SAFETY
**Priority:** MUST
**Traceability:** capability.md B-08, Domain Entities ("QA Studio project config: … environment allowlist"), Entry
points (CLI `init`); intent Appetite P1, Rabbit holes; Q-4; validation AMB-002, ACT-001, TRC-001

---

## Feature: Nice-to-haves (cuttable when the appetite tightens)

### REQ-009: Harness requirements adapter (SHOULD)

**Category:** FEATURE
**Source:** ~ nice-to-have N-01 (a v1 requirements source when present, Q-3)
**Description:** When the target project has `.harness/specs`, QA Studio offers its `REQ-NNN` requirements, qualified
by slice, as requirement references for testability review and case design.
**Actor:** QA automation engineer

**Acceptance Criteria (EARS):**
- c1. Where the target project has a `.harness/specs` directory, QA Studio shall offer each `REQ-NNN` in
  `.harness/specs/<slice-id>/requirements.md` as a requirement reference for REQ-001 and REQ-002. The reference shall
  be qualified by its slice ID, in a form that is a single safe path segment under REQ-002 c9 (AMB-005).
- c2. While the requirements adapter runs, QA Studio shall read only `.harness/specs/*/requirements.md` under
  `.harness/` (REQ-007 c2).
- c3. If the target project has no `.harness/specs` directory, then QA Studio shall not read any path under
  `.harness/`.

**Open:** none. The slice-qualified format is `<slice-id>.REQ-NNN` (design ADR-004, `design.md` §4.3).
**Domain Entities:** Requirement reference (new, flagged); harness Requirement (exists, read only; see glossary
§Conflicts)
**Non-Functional Classification:** PORTABILITY
**Priority:** SHOULD
**Traceability:** capability.md N-01, B-07; intent Nice-to-haves, MH-07; Q-3; validation AMB-005, TRC-002

### REQ-010: `qa-studio config --client` prints the host configuration (COULD)

**Category:** FEATURE
**Source:** ~ nice-to-have N-02
**Description:** `qa-studio config --client <client>` prints the resolved host-level MCP configuration for one of
three clients, the same three that `spec-drift config` supports.
**Actor:** QA automation engineer

**Acceptance Criteria (EARS):**
- c1. When the engineer runs `qa-studio config --client <cursor|claude-code|claude-desktop>`, QA Studio shall
  print that client's MCP server configuration for QA Studio. Every path shall be resolved to an absolute path. Where
  `--project <dir>` is given, the project-root environment variable shall be set to that directory's absolute path
  (REQ-007 c6). Where it is not given, the variable shall be `${workspaceFolder}` for `cursor`, `"$PWD"` for
  `claude-code`, and absent for `claude-desktop`, so that one entry follows the open project (REQ-007 c8, c9;
  ADR-010).
- c2. If the `--client` value is not one of `cursor`, `claude-code` or `claude-desktop`, then QA Studio shall
  print the accepted values and exit with a non-zero status.

**Open:** none. The client list matches `spec-drift config` (`tools/spec-drift/bin/spec-drift.mjs:10`). A `vscode`
client belongs with the deferred VS Code Copilot host support (§Deferred, `sess-qa-studio-029`).
**Domain Entities:** MCP host (new, flagged)
**Non-Functional Classification:** USABILITY
**Priority:** COULD
**Traceability:** capability.md N-02; intent Nice-to-haves; validation TRC-002, TRC-004; `sess-qa-studio-029`

---

## Deferred (out of scope for this slice)

Nice-to-have N-03, Gherkin `.feature` files as a requirements source, was the COULD requirement with ID 011 in
spec 1.0.0. It is deferred to a follow-up slice (decided_by: Tech Lead/PO 2026-11-25, recorded in
`sess-qa-studio-006`; `capability.md` N-03 and `intent.md` Nice-to-haves say the same). ID 011 is retired in this
slice and is not reused.

The text of the 1.0.0 criterion, for the follow-up slice: "When the engineer supplies a Gherkin `.feature` file to the
testability review or the case proposal, QA Studio shall read each of its scenarios as one acceptance criterion and
shall apply REQ-001 or REQ-002 to it." Its source is capability.md N-03, intent Nice-to-haves, and Q-3.

VS Code Copilot as a mandatory MCP host was part of Q-1 and REQ-006 c5 until spec 1.2.3. It is deferred to a
follow-up slice (decided_by: Tech Lead/PO 2026-11-26, recorded in `sess-qa-studio-029`; `intent.md` Q-1 and
`capability.md` are amended). This covers views, text summaries, prompts and tools in VS Code Copilot, its
user-level registration, and a `vscode` client for `qa-studio config` (REQ-010). VS Code is not installed, and the
VS Code rows of the P0 spike are recorded as not run (S1, S2, S4, S5, S6, S7).

---

## Traceability matrix

| REQ | Behavior | Must-have / decision | NFR lines and validation findings covered | Priority |
|---|---|---|---|---|
| REQ-001 | B-01 | MH-01; entry point `qa-review` | Perf p95 10 s (c4); NFR-002 (c6, §Conventions); AMB-007 (Open) | MUST |
| REQ-002 | B-02 | MH-02; Q-2, Q-3, Q-4 | Perf (c7); Sec no secrets in case files (c6), safe path segment (c9); AMB-006 (c8, c9); EARS-001 (c2); NFR-002 (c10) | MUST |
| REQ-003 | B-03 | MH-03; Q-2, Q-4, Q-5; RSK-002 decision | Sec writes only after acceptance and inside the allowlist (c4, c7); environment allowlist (c8, c13, c14); no secrets (c10); the server runs nothing (c11); CON-001 (c1, c11, c13, c14); RSK-002 (c1, c2 tool entry, c12) | MUST |
| REQ-004 | B-04 | MH-04; Q-5; OI-1 (c12–c14); OI-7 (c16); OI-2 (c17, c18) | Perf `runId` (c5, c6); Sec untrusted reports (c7), no secrets (c11), no tests run (c8); AMB-001 (c15); CON-001 (c12); CON-002 (c14); ACT-002 (c13, c14); NFR-001 (c3) | MUST |
| REQ-005 | B-05 | MH-05; Q-9, Q-10; AMB-003 decision | Perf (c7), `check` 15 s (c8); Sec untrusted case files (c9); AMB-003 (c1, c10); CON-002 (c9) | MUST |
| REQ-006 | B-06 | MH-06; Q-1, Q-6; RSK-001 and NFR-001 decisions | Perf 8 KB (c2); Sec loopback (c4), no secrets (c6), no raw bodies (c8); Compatibility hosts (c5); AMB-004 (c1); RSK-001 (c7); RSK-002 (c5) | MUST |
| REQ-007 | B-07 | MH-07; Q-7; CON-003 decision | Distribution: kit-checkout only, host-level registration; CON-003 (Description, c7, c8); NFR-003 (Open); ADR-010 (c6, c8–c11; `sess-qa-studio-464`) | MUST |
| REQ-008 | B-08 | Appetite P1; Q-4 | Safety: no test file changed (c3), existing `qa/` protected (c6); ACT-001 (c6, c7); AMB-002 (c1, c5); TRC-001 (c8) | MUST |
| REQ-009 | N-01 | Q-3 | AMB-005 (c1); TRC-002 (heading) | SHOULD |
| REQ-010 | N-02 | — | TRC-002 (heading); TRC-004 (Open) | COULD |
| (ID 011 retired) | N-03 | Deferred to a follow-up slice (`sess-qa-studio-006`) | — | — |

These NFR lines and findings are not requirements here:
- Node/pnpm is an ASSUMPTION for Design (REQ-007 Open; NFR-003).
- Success metrics are measured on the pilot project. REQ-005 c6 supplies the counts that `check` reports for the
  first two metrics.
- DOM-001 and DOM-002 go to the Domain phase.
- RSK-003 and GOV-001 are Tech Lead records (`sess-qa-studio-008`).

## Open items

| ID | Item | Owner | Blocks |
|---|---|---|---|
| OI-1 | Triage action outputs. **Closed** (`sess-qa-studio-006`): REQ-004 c12–c14. | PO | — (closed) |
| OI-2 | Full grouping rule (REQ-004). **Closed** (D-1, `sess-qa-studio-016`): REQ-004 c15, c17, c18 (design ADR-005). | Design | — (closed) |
| OI-3 | Verdict scale, case statuses, flaky flag format, requirement reference format. **Closed**: design ADR-004 (`design.md` §4.3). | Design | — (closed) |
| OI-4 | Environment allowlist shape, project-root variable, `init` choices, results-location filling, PII masking. **Closed**: design ADR-004, ADR-006, ADR-007, ADR-009. | Design | — (closed) |
| OI-4a | The `init` convention set. **Closed** (D-1, `sess-qa-studio-016`): REQ-008 c5 (design ADR-009). | Design | — (closed) |
| OI-5 | P0 spike items: whether a host-side generator's file writes can be held until acceptance (REQ-003 c4; if not, PO); the `serve` host bridge (REQ-006 c3, contingency c7); Playwright Test Agents per mandatory host (REQ-003 c1, contingency c12); prompts as slash commands per host (REQ-006 c5, with tool entries as the reachable path). | Design / Task Planning (P0) | REQ-003 c4 returns to the PO if writes cannot be held |
| OI-6 | The installer knows `qa-studio` only from the `tools/` directories of a kit checkout (`cli/src/install/phases.mjs:335-343`). This is harmless under REQ-007 c4. Design notes it, and no `cli/` change is in scope. | Design | — |
| OI-7 | Fix-test for a web test where the MCP host has no Playwright Test Agents healer. **Closed** (`sess-qa-studio-010`): the PO accepted the healing brief, now REQ-004 c16. | PO | — (closed) |
