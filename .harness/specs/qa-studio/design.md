# Design: QA Studio — story to traced automated tests

**Author:** asdd-design-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent)

Design version: 1.0.9
Status: READY
Requirements version: 1.2.2
Domain model version: 1.0.0 (`docs/architecture/domain-model.md`, section "QA Studio (kit tool)", Domain phase 2026-11-26)
Design confidence score: 0.87
Uncertainty Factors:
1. Five P0 spike items (§0) are external host behavior that this repository cannot verify. The worst case is S4: if no
   mandatory host can hold a generator's or healer's writes until acceptance, REQ-003 c4 and REQ-004 c12 return to the
   PO (decision D-2, §13). Every other spike item has a fallback the spec already accepts.
2. The parsers read Allure, Bruno JUnit and Bruno JSON shapes as the vendors document them. No fixture from a real
   project exists in the repository yet. The first P3 task commits fixtures, and the parsers read only keys that a
   committed fixture contains (ADR-005, §12).
3. Two spec fold-ins (OI-2 into REQ-004, OI-4a into REQ-008 c5, exact text in §14) and the natural-key ADR-003
   (Proposed) wait for the spec agent and the Tech Lead before Task Planning freezes `tasks.md`.
Last updated: 2026-11-26 (1.0.1: CLI exit codes for `check` and `init` documented; `vscode` client removed from §6, VS Code deferred from v1 per spec 1.2.4. 1.0.2: `serve` exit 1 when it cannot start; `structuredContent` paged like the text summary, `sess-qa-studio-207`. 1.0.3: Tech Lead decisions `sess-qa-studio-329`, as implemented (`sess-qa-studio-357`): codes `TOO_MANY_LINKED_CASES` and `UPSTREAM_UNAVAILABLE`, GitHub failure behavior, change purposes, Bruno fix-test without file content, path-aware digit masking, cached `/text/triage`. 1.0.4: mark-flaky `case_ids` subset, Tech Lead `sess-qa-studio-358`, implemented `sess-qa-studio-367`. 1.0.5: mark-flaky `not_selected`, Tech Lead `sess-qa-studio-369`, implemented `sess-qa-studio-377`. 1.0.6: default generator and healer `playwright-mcp` (Tech Lead `sess-qa-studio-390`, spec 1.2.5 `sess-qa-studio-391`), spike outcomes in §0. 1.0.7: Allure read concurrency 128 and `UV_THREADPOOL_SIZE` 64 (Tech Lead `sess-qa-studio-438`); §6 `serve --host`, invalid `--project`, `qa_resolve_change` `confirm`. 1.0.8, 2026-12-08: the server follows the project the MCP client has open, ADR-010 supersedes ADR-007 decisions 2 and 5 (Tech Lead `sess-qa-studio-464`, spec 1.2.6): C11 `src/workspace/`, §3.5 project-root rows, §3.6, §6 root sources and `config`, §10 REQ-007 and REQ-010 rows. 1.0.9, 2026-12-08: the Testability view opens once, with the finished review (Tech Lead `sess-qa-studio-489`, spec 1.2.7): `qa_review_testability` carries no view, new tool `qa_show_review`, 14 tools; §3.2, §5.1, §6, §10 REQ-001 row)
Owner: Tech Lead (squad)

**Inputs read:** `requirements.md` 1.2.2 (READY), `spec-validation-report.md` 1.1 (PASSED, `sess-qa-studio-012`),
`docs/architecture/domain-model.md` § QA Studio (kit tool) 1.0.0 (`sess-qa-studio-014`), `intent.md`, `capability.md`
rev 2, `glossary.md` rev 4, `anti-patterns.md`, checkpoints `sess-qa-studio-006`, `-008`, `-010`, `-013`. Steering:
`domain-layer.md`, `domain-layer.project.md`, `security-rules.md`, `tech.md`, `structure.md`, `quality-gates.phases.md`
(QG-DES-01…04), `manifest.md`. Reference implementation, read and not imported: `tools/spec-drift` (code anchors cited
as `file:line`).

**ADR location.** `structure.md` → "ADR index: none yet (decisions live in slice designs and the README)". This design
follows that convention. The ADRs are files beside this design in [`adr/`](adr/), in the `documentation-and-adrs` default
template, and §11 indexes them. They are not under `docs/decisions/`: that folder does not exist, it is outside the
intent's Mapped files, and spec-drift's ADR coverage (`tools/spec-drift/src/analysis/domain/adr-coverage.ts:14-21`)
would start counting them as enforceable kit decisions. If the Tech Lead wants them there, see D-5 (§13).

---

## 0. P0 spike (first design element)

The spike runs before any P1 task (intent §Appetite), and Task Planning makes it wave 0. It builds a throwaway "hello
view" server (one tool, one `ui://` view, one prompt, one elicitation) under `tools/qa-studio/spike/`, which is
deleted when the spike report is written. Its output is `.harness/specs/qa-studio/spike-report.md`, a table of hosts
(with versions) and outcomes. The design reads every item below from that table: a fallback switches on per host,
never globally. An item that is not run counts as failed, so its fallback applies.

| # | Question | Hosts | Exit criterion (pass) | Fallback when it fails | Spec anchor |
|---|---|---|---|---|---|
| S1 | Do MCP App views render? | Cursor (user-level `~/.cursor/mcp.json`), VS Code Copilot, Claude Desktop, Claude Code Desktop | The `ui://` view renders the tool result. A button in the view calls an app-only tool, and the view shows the reply. Recorded per host and version. | That host uses the text summary (REQ-006 c1, c2, c5) plus `qa-studio serve` (c3 or c7). The host stays mandatory. | REQ-006 c5; Q-1 |
| S2 | Are MCP prompts usable as slash commands? | same four | Each of `qa-review`, `qa-cases`, `qa-automate`, `qa-triage` is listed, takes its argument and runs. | The tool entry points stay the reachable path: every prompt's behavior is a tool sequence (§3.2). The server `instructions` name the tools, and the README gives one sentence per prompt to paste. | REQ-006 c5; OI-5 |
| S3 | Is a `serve` host bridge feasible? | Chrome, Firefox and Safari on loopback | The `serve` host page loads a built view in a sandboxed iframe. `AppBridge` (`@modelcontextprotocol/ext-apps/app-bridge`, exported by the installed package) relays `tools/call` to the in-process server, and the Coverage view renders a live result. Only `127.0.0.1` answers. | REQ-006 c7: `serve` renders the text summaries of the four views as escaped HTML on loopback, with no script. | REQ-006 c3, c7; RSK-001 |
| S4 | Can a host-side generator's or healer's writes be held until the engineer accepts? | Each host where S5 finds Playwright Test Agents, plus Playwright MCP from a brief | **Mode A (target):** the host agent writes generated content only to a staging folder outside the project (`$TMPDIR/qa-studio/<change-key>/`), or returns it inline, and submits it with `qa_submit_change`. `git status --porcelain` in the project stays empty until acceptance. This is checked separately for the generator (REQ-003 c1, c12) and for the healer (REQ-004 c12, c16). | **Mode B (needs the PO, D-2):** QA Studio snapshots the target files before it directs the host. After the host reports done, it shows the diff against the snapshot as the reviewable change, and on reject it restores the snapshot. This breaks the intent of "write no file before acceptance", because the host wrote, so it ships only after a PO decision. Without that decision, the generator or healer path is disabled on that host, and the brief path applies when it passes Mode A. | REQ-003 c4; REQ-004 c12, c16; RSK-005; OI-5 |
| S5 | Which hosts have Playwright Test Agents? | same four | `npx playwright init-agents --loop=<claude\|vscode\|…>` (run by the engineer, not by QA Studio) gives a generator and a healer that the host agent can call. Recorded per host: generator yes/no, healer yes/no. Also recorded: whether Playwright MCP honors `--allowed-origins` (RSK-004). | REQ-003 c12 generation brief and REQ-004 c16 healing brief, with the host agent writing through Playwright MCP. | REQ-003 c1, c12; REQ-004 c16 |
| S6 | Do hosts support elicitation? (added by Design) | same four | A tool that returns `inputRequired` gets the engineer's answer back on the retried call (same helper as `tools/spec-drift/src/common/mcp/elicitation.ts:23-46`). | The tool result asks in text. The accept confirmation (§3.3) then relies on the host's own tool-approval prompt and on the prompt rules. | REQ-002 c8; REQ-003 c4 |
| S7 | Do hosts expand variables and accept URL servers? (added by Design) | Cursor, VS Code, Claude Code | Recorded per host: whether `${workspaceFolder}` expands in a user-level entry, and whether a URL entry (`http://127.0.0.1:3013/mcp`) connects. | `config --client` always prints absolute paths (REQ-010 c1). Where URL entries fail, `serve` views show only what `serve` itself computes (§3.4). | REQ-006 c3; REQ-007 c6 |

**Spike exit.** Task Planning may plan P1 and P2 once S1, S2, S3, S6 and S7 are recorded. P3 tasks for REQ-003 and
REQ-004 wait for S4 and S5. If S4 fails in Mode A for both generator and healer on every host that has Test Agents,
the P3 path is the brief (Mode A through Playwright MCP). Mode B needs D-2.

**Spike outcomes ([`spike-report.md`](spike-report.md); design 1.0.6).**
- S1: Claude Desktop does not render views. It is served by the text summary plus `qa-studio serve`. Cursor and
  Claude Code Desktop render views. VS Code Copilot was not run (deferred from v1).
- S3: the `serve` bridge is confirmed in Chrome, Firefox and Safari, so the `/text` fallback is not the only path.
- S4: Mode A held for the generator and the healer through the Playwright MCP brief path on all three mandatory hosts.
  `HEALER_MODE_B` is `not-required`, D-2 is moot, and TASK-096 (Mode B healer) is abandoned.
- Default path: `playwright-mcp` (generation or healing brief plus Playwright MCP), which S4 verified (Tech Lead
  `sess-qa-studio-390`, spec 1.2.5). `test-agents` stays available as an explicit option the spike did not verify.

---

## 1. Architecture Overview

QA Studio is a standalone NestJS MCP server and CLI in `tools/qa-studio`. It is built like `tools/spec-drift` (NestJS
12, `@nestjs/mcp`, `@modelcontextprotocol/server` v2, zod, esbuild; views built by Vite single-file with
`@modelcontextprotocol/ext-apps`). Unlike spec-drift, it vendors no harness library (ADR-001). Inside the tool, a pure
**domain** layer (`src/domain/`: validation, grouping, coverage, redaction, paging) sits under an **application** layer
of plain service classes (`src/application/`). Those services depend only on **ports** (`src/ports/`), and
**adapters** (`src/adapters/`) implement the ports for the file system, the Allure and Bruno parsers, GitHub Actions and
the optional harness requirements file. Two delivery shells call the same services:
- the MCP shell (`src/mcp/`): tools, prompts, `ui://` views and the result presenter;
- the CLI shell (`src/cli/`): `init`, `coverage`, `check`, `serve` and `config`.

The server never calls a model and never starts a process. The host produces judgements and content; QA Studio
validates them, holds them in process memory as proposals or reviewable changes, and writes only on approval or
acceptance, inside the write allowlist (ADR-002).

```mermaid
flowchart LR
  Host["MCP host (model + agent)"] -->|"tools / prompts (stdio)"| Mcp["MCP shell src/mcp"]
  Browser["Browser on loopback"] -->|"HTTP 127.0.0.1"| Serve["serve shell src/serve"]
  Engineer["Engineer terminal"] --> Cli["CLI shell src/cli"]
  Serve --> Mcp
  Mcp --> App["Application services src/application"]
  Cli --> App
  App --> Domain["Domain src/domain (pure)"]
  App --> Ports["Ports src/ports"]
  Adapters["Adapters src/adapters"] -.implements.-> Ports
  Adapters --> Fs[("Target project: qa/, test locations, results")]
  Adapters --> Gh[("GitHub Actions API")]
  Adapters --> Hs[(".harness/specs/*/requirements.md (read only, optional)")]
```

**Domain placement (DOM-01…DOM-05, kit binding).** `domain-layer.project.md` classes `tools/*` MCP servers as
**Adapters** of the kit. QA Studio is such an adapter-tier tool, with one difference: it depends on nothing of the kit,
neither the Harness layer nor vendored copies. Its own business rules sit in its own `src/domain/`, which has no
framework, file-system or vendor imports. This is DOM-01/02 applied inside the tool, and spec-drift does the same
(`tools/spec-drift/src/analysis/domain/`, `.../ports/`). No exception (DOM-03) is needed. The kit binding's layer table
and Semgrep rule (`cli/src/harness` must not import `.agents`) are unaffected. Enforcement inside the tool is a node:test
boundary test (§12), because `.semgrep/` is outside the Mapped files.

**State ownership (DOM-04).** All QA Studio state lives in the target project or in process memory. None is in
`.harness/`.

| State | Class | Owner / location | Lifetime |
|---|---|---|---|
| Approved test cases, project config | durable, project-owned | `qa/cases/<ref>/TC-NNN.yaml`, `qa/qa-studio.yaml` (StoreFolder aggregate) | git |
| Automated tests | durable, project-owned | test locations (Playwright `testDir`, Bruno collection) | git |
| Proposed cases, review results, pending reviewable changes, triage snapshots, paged results, `runId` jobs | transient | `SessionStore` in the server process | TTL; lost on restart (never written to `qa/`, REQ-002 c3, AMB-003) |
| Test results, GitHub artifacts | external, read only | results locations; GitHub API, held in memory | per call (no cache, AMB-003) |
| Harness requirements | external, read only | `.harness/specs/*/requirements.md` | per call (REQ-009) |

---

## 2. Component Map

Paths are under `tools/qa-studio/` unless they start with `cli/`, `.agents/` or `README.md`. "Layer" is the tool's
internal layer.

| Component | Type | Responsibility |
|---|---|---|
| **Delivery — MCP and CLI shells** | | |
| C01 `bin/qa-studio.mjs` | Entry point | Checks Node ≥ 24.22.1 and the build, routes `init|coverage|check|serve|config` to the CLI, and serves stdio MCP otherwise (pattern of `tools/spec-drift/bin/spec-drift.mjs:24-35`). |
| C02 `src/main.ts`, `src/app.module.ts` | Nest bootstrap | Builds the stdio MCP server, or the loopback HTTP app for `serve`. Logs go to stderr only. Owns the per-call project root: after C11 refreshes the client roots, it resolves the root (A01 rule) for the presenter header and for `openContext()` (§3.6). |
| C03 `src/mcp/*.tools.ts` | MCP tool handlers | Thin handlers for the 14 tools of §6. They validate input with zod, call one application service, and hand the outcome to C06. |
| C04 `src/mcp/qa.prompts.ts` | MCP prompts | `qa-review`, `qa-cases`, `qa-automate`, `qa-triage`: the instructions the host model follows, including the judgement formats of §4.3. |
| C05 `src/mcp/views.resources.ts`, `src/mcp/mcp-app.util.ts` | MCP App resources | Serves the four `ui://qa-studio/<view>.html` resources. `appToolMeta` and `readAppHtml` are re-implemented from the spec-drift pattern (`tools/spec-drift/src/common/mcp/mcp-app.util.ts:22-36`), not imported. |
| C06 `src/mcp/result-presenter.ts` | Presenter | The only place a tool result is built: the project-root header, text summary items, 8 KB paging, `structuredContent` for the page, the redaction pass, and the mapping from refusal to result or from fault to `isError`. |
| C07 `src/cli/*.ts` | CLI commands | `init`, `coverage`, `check`, `config --client`. They wire the application services directly, without Nest DI, for start-up time, and print the same text summaries. |
| C08 `src/serve/*.ts`, `ui/serve-host/` | Loopback web shell | `qa-studio serve`: the Nest HTTP app on 127.0.0.1 with the Host-header and Origin guards (pattern `tools/spec-drift/src/common/http/loopback-host.guard.ts:19-34`). It serves `/mcp` (Streamable HTTP), the bridge host page, and the `/text/<view>` HTML fallback. |
| C09 `ui/testability/`, `ui/cases/`, `ui/coverage/`, `ui/triage/`, `ui/shared/` | MCP App views | The four Vite single-file views. Each renders `structuredContent`, pages with `qa_next_page`, and calls app-only tools such as editing a proposed case or accepting a change. The Triage view has per-group case checkboxes for mark-flaky. All are checked when the group links 5 or fewer cases, none when it links more, and the button is enabled only with 1–5 cases checked. |
| C11 `src/workspace/workspace-root.ts`, `src/workspace/client-roots.interceptor.ts` | Per-process state, Nest interceptor | `WorkspaceRoot` holds the first `file://` root the MCP client reported. `ClientRootsInterceptor` asks the client for `roots/list` before every MCP call, only over stdio in the `legacy` era, with a 2 s timeout; when the client does not answer it stops asking and warns once, naming the root in use and `QA_STUDIO_PROJECT_ROOT` (ADR-010; REQ-007 c8). Re-implemented from `tools/spec-drift/src/workspace/` (`workspace-root.ts`, `client-roots.interceptor.ts`), not imported (ADR-001). |
| **Application — services, plain classes** | | |
| A01 `project-context.ts`, `project-root.ts` | Service | Resolves the project root (ADR-007, ADR-010). `project-root.ts` is pure: the environment, the working directory and, in server mode, the client root adopted by C11 are inputs. Loads and validates `qa/qa-studio.yaml`. Exposes the effective test locations (config value, else detection), the environment allowlist, the write allowlist and the results locations. |
| A02 `testability-review.service.ts` | Service | Extracts criteria (D02) and validates a submitted review (D03; REQ-001 c1, c2, c5, c6). Keeps the result in C10. |
| A03 `case-design.service.ts` | Service | Resolves the requirement reference (REQ-002 c8: argument, front matter, harness adapter, or ask). Validates proposals (c10), holds them as `proposed` (c3), applies edits (c2), and approves a case: allocates the ID (c5), checks credentials (c6), writes the YAML (c4). |
| A04 `automation.service.ts` | Service | Gates a request: the case must be approved (REQ-003 c9) and the allowlist non-empty (c14). Builds the generation brief (default, `generator` `playwright-mcp`), the Test Agents directive (only when `generator: test-agents` is passed explicitly; not spike-verified) or the Bruno directive (c1, c2, c12, c13). |
| A05 `reviewable-change.service.ts` | Service | Validates submitted content (D05, D06, D07; REQ-003 c3, c7, c8, c10), computes the unified diff, and holds the change as pending (c4). On accept, re-checks it and writes atomically, all files or none (c5). Reject discards it (c6). Change purposes: `automate` and `fix_test`, both submitted by the host through `qa_submit_change` (its schema accepts only these two), and `mark_flaky`, created server-side only by `qa_triage_action`. Mark-flaky adds the `flaky` map to the case file without reformatting the rest of the file. Mode B snapshot and restore exist only if D-2 approves them. |
| A06 `triage.service.ts` | Service | Reads results synchronously or as a `runId` job (REQ-004 c1, c2, c5, c6, c7). Groups them (D08), keeps the triage snapshot, and runs the fix-test, report-bug and mark-flaky actions (c12, c13, c14, c16). Mark-flaky marks all linked cases, or the `case_ids` subset, as one reviewable change. |
| A07 `coverage.service.ts` | Service | Builds coverage rows, gaps, orphans and counts (D09) from case files, a scan of the test locations and the newest results. The coverage tool and `check` share it (REQ-005). |
| A08 `init.service.ts` | Service | Detects frameworks, locations, hosts and conventions statically (D12, AD06). Creates `qa/` and the config, or merges absent keys without changing set values (REQ-008). |
| A09 `requirements.service.ts` | Service | Offers harness `REQ-NNN` as `<slice-id>.REQ-NNN` references through port P05, only when `.harness/specs` exists (REQ-009). |
| C10 `session-store.ts`, `job-runner.ts` | In-memory store | Proposals, reviews, pending changes, triage snapshots and paged results, each with a TTL and a cap. `runId` jobs follow `tools/spec-drift/src/analysis/jobs/analysis-jobs.ts:9-11,66-89` (20 jobs, 1 h TTL, process memory only). |
| **Domain — pure TypeScript, no I/O** | | |
| D01 `requirement-ref.ts` | Value object | Format and safe-path-segment rules, plus the slice-qualified form (§4.3; REQ-002 c9, REQ-009 c1). |
| D02 `criteria.ts` | Domain service | Deterministic rule that extracts acceptance criteria from Markdown or plain text (§4.3). |
| D03 `testability.ts` | Value object, policy | Verdict scale and review validation (REQ-001 c1, c2, c6). |
| D04 `test-case.ts` | Entity schema | Case file schema (zod), statuses, priority scale, flaky flag, TC-ID allocation (REQ-002 c4, c5; REQ-004 c14; REQ-005 c9). |
| D05 `case-link.ts` | Policy | Finds the case link in Playwright and Bruno content, and checks that the requirement reference is absent from its tags (REQ-003 c1, c2, c3). Also scans a test location for links (REQ-005). |
| D06 `content-policy.ts` | Policy | Extracts hosts and checks them against the environment allowlist (REQ-003 c8). Detects credential literals (REQ-002 c6, REQ-003 c10). |
| D07 `write-allowlist.ts` | Policy | Path containment and file-type rules for writes (REQ-003 c7; REQ-007 c2). |
| D08 `grouping.ts` | Domain service | Failure signature and grouping rule (ADR-005; REQ-004 c1, c15, OI-2). |
| D09 `coverage.ts` | Domain service | Rows, gaps, orphans and counts (REQ-005 c1, c2, c3, c6, c9). |
| D10 `redaction.ts` | Domain service | PII and secret masking (ADR-006; REQ-006 c6, c8; REQ-004 c11). |
| D11 `text-summary.ts` | Domain service | Item rendering and byte-exact 8 KB paging (REQ-006 c1, c2). |
| D12 `conventions.ts` | Domain service | The convention set and static extractors over file text (ADR-009; REQ-008 c1, c5, c8). |
| D13 `errors.ts` | Typed errors | `QaRefusal` (expected, named items) and `QaFault` (unexpected), with codes (§3.3). |
| **Ports and adapters** | | |
| P01 / AD01 `ProjectFs` / `node-project-fs.ts` | Port / adapter | Reads, lists and stats inside the project root. The walk never enters `.harness/`, `.git/` or `node_modules/` (REQ-007 c2). |
| P02 / AD01 `FileWriter` / `atomic-file-writer.ts` | Port / adapter | Atomic temp-and-rename writes after `realpath` containment (pattern `tools/spec-drift/src/common/fs/atomic-write.ts:9-21`). Fails if the target's parent resolves outside the allowlist through a symlink. |
| P03 / AD02 `ResultsReader` / `allure-reader.ts` | Port / adapter | Reads `*-result.json` from Allure results folders: status, `statusDetails.message`, the first trace frame, `tag` labels, `fullName`, `stop`. It never opens attachments. |
| P03 / AD03 `ResultsReader` / `bruno-report-reader.ts` | Port / adapter | Reads Bruno JSON and JUnit reports: file, request name, status, error and assertion messages. It drops request and response bodies and headers at parse time (REQ-006 c8). |
| P04 / AD04 `ArtifactSource` / `github-actions.ts` | Port / adapter | GitHub REST through `fetch`, with the token from `GITHUB_TOKEN` or `GH_TOKEN` (REQ-004 c11). Unzips in memory with `fflate`, keeps only result and report entries, enforces size caps, writes nothing to disk. |
| P05 / AD05 `RequirementsSource` / `harness-requirements.ts` | Port / adapter | The only code that touches `.harness/`: it lists `.harness/specs/` and reads `*/requirements.md` (REQ-007 c2, REQ-009 c2, c3). |
| P06 / AD06 `TestScanner` / `playwright-scanner.ts`, `bruno-scanner.ts` | Port / adapter | Static scan of test files (case links, titles) and of config files (D12 inputs). It never evaluates `playwright.config.*`. |
| AD07 `yaml-codec.ts` | Adapter | `yaml` Document API, which keeps comments and key order on merge (REQ-008 c6). |
| **Kit integration (outside `tools/qa-studio`)** | | |
| K01 `cli/mcp/mcp.json` → `.agents/mcp/mcp.json` and projections | Config | Adds the `qa-studio` entry (`node tools/qa-studio/bin/qa-studio.mjs`, no root variable, so it works on the project the host has open, which is the kit checkout when the host opens it; REQ-007 c7, c8, ADR-010). `asdd kit self` and `sync-runtime-mcp.cjs` regenerate `.agents/mcp/mcp.json`, `mcp.opencode.json`, `opencode.json`, `mcp.codex.toml` and `.codex/config.toml` when present. |
| K02 `cli/test/install.sh` | Kit test | Adds `qa-studio` to the "project mcp.json still has" list (`cli/test/install.sh:199`) and asserts `test ! -e tools/qa-studio` in the installed app (REQ-007 c4). |
| K03 `tools/qa-studio/README.md`, `cli/mcp/README.md` (server section), `README.md` (tools row) | Docs | Build, host registration per client, Playwright MCP origins, prompts, the `serve` fallback. |
| K04 `tools/qa-studio/test/` | Tool tests | Boundary tests, MCP end-to-end tests through `@modelcontextprotocol/client`, the 8 KB property test, and performance fixtures (§12). |

**Installer note (OI-6).** `KIT_TOOL_SERVERS` is the union of a fixed list and the `tools/` directories of a kit checkout
(`cli/src/install/phases.mjs:335-343`). From a checkout, it therefore includes `qa-studio`. As a result,
`unregisterKitToolServers` (`phases.mjs:395-408`) removes a project `mcp.json` entry whose args contain
`tools/qa-studio/`, and `removeInstalledToolSources` (`phases.mjs:414-425`) removes a project `tools/qa-studio/`
whose `package.json` is named `qa-studio`. Both support REQ-007 c4. An npm-installed kit has no `tools/qa-studio`, so
it does not know the name. That is harmless because it never wrote the entry. No `cli/` change is in scope; adding
`qa-studio` to `KNOWN_TOOL_SERVERS` would be a follow-up (D-6).

---

## 3. Service Boundaries

### 3.1 Contract between host and server (ADR-002)

| Work | Done by | QA Studio's part |
|---|---|---|
| Testability verdicts and rewrites | host model, guided by `qa-review` | Extracts the criteria. Validates the review: exactly one verdict per criterion (REQ-001 c6), a rewrite for each verdict that needs one (c2). Stores and renders it. |
| Proposed test cases | host model, guided by `qa-cases` | Validates kind, type and reference (REQ-002 c10). Holds the cases as `proposed`, applies edits, writes on approval. |
| Web automated test | host agent, through Playwright Test Agents, or Playwright MCP from a brief | Gates the request (c9, c14). Directs the host with the allowlist (c13). Validates the submission (c3, c7, c8, c10). Shows the diff and writes on acceptance (c4, c5). |
| Bruno request, regenerated `.bru` | host model | Same validation and write path as a web test (REQ-003 c2; REQ-004 c12). |
| Running tests | host agent or CI | Never: no `child_process`, no `import()` of project or generated code (REQ-003 c11, REQ-004 c8). A boundary test enforces it (§12). |
| Failure-group label | host model (optional, `qa_triage {labels}`) | A deterministic default label from the signature, so a group is never unlabeled. |

### 3.2 Prompt to tool sequences

A prompt only carries instructions. The tools alone can deliver every behavior (fallback S2).

| Prompt | Tool sequence the prompt prescribes |
|---|---|
| `qa-review {criteria}` | `qa_review_testability {text}` → the model judges each listed criterion → `qa_review_testability {text, verdicts}` → on refusal, fix the named criteria and resubmit → once accepted, `qa_show_review {review_id}` opens the Testability view with the findings |
| `qa-cases {criteria, requirement_ref?}` | `qa_propose_cases {text, requirement_ref?}`; if `needs_requirement_ref`, ask the engineer, never invent one → `qa_propose_cases {text, requirement_ref, cases}` → the engineer edits and approves in the view, or tells the model → `qa_approve_case` |
| `qa-automate {case_id}` | `qa_automate {case_id, generator}` → the host agent generates as directed, or the model writes the Bruno request → `qa_submit_change` → the engineer decides → `qa_resolve_change` |
| `qa-triage {source?}` | `qa_triage {source}`; poll with `run_id` while running → optional `qa_triage {triage_id, labels}` → `qa_triage_action {triage_id, group_id, action}` → for fix-test, the host acts and then calls `qa_submit_change` |

### 3.3 Results and errors

- **Refusal (`QaRefusal`)**: a requirement says "reject", "refuse", "shall not offer" or "report". The tool returns a normal
  result with `outcome: "refused"`, a `code`, and the named items (criterion, field, path, host, case and status). Hosts
  show it as an answer, and the engineer can act on it (REQ-006 c5: a refusal is the specified behavior, not an error).
  Codes: `NO_CRITERIA` (REQ-001 c5, outcome `empty`), `REVIEW_INCOMPLETE` (REQ-001 c6), `REWRITE_MISSING` (c2),
  `REQUIREMENT_REF_REQUIRED` (REQ-002 c8), `REQUIREMENT_REF_UNSAFE` (c9), `PROPOSAL_INVALID` (c10),
  `CREDENTIAL_LITERAL` (REQ-002 c6, REQ-003 c10), `CASE_NOT_APPROVED` (REQ-003 c9), `ENV_ALLOWLIST_EMPTY` (c14),
  `HOST_NOT_ALLOWED` (c8), `PATH_NOT_ALLOWED` (c7), `CASE_LINK_INVALID` (c3), `REQUIREMENT_REF_IN_TEST` (c3),
  `CHANGE_STALE` (the target changed since the diff), `NO_LINKED_RESULT` (REQ-004 c14, per skipped result),
  `TOO_MANY_LINKED_CASES` (mark-flaky on a group linked to more than 5 cases without `case_ids`, or with more than 5
  `case_ids`; names the cases and points to `case_ids`).
- **Fault (`QaFault`)**: something unexpected. The result has `isError: true` and a redacted message. Codes:
  `PROJECT_ROOT_INVALID` (ADR-007, ADR-010), `CONFIG_INVALID` (names the key), `GITHUB_AUTH_MISSING`, `GITHUB_RUN_NOT_FOUND`,
  `JOB_LIMIT`, `RESULT_EXPIRED` (a page, proposal or change past its TTL), `UPSTREAM_UNAVAILABLE` (GitHub rate
  limit, meaning 429 or 403 with no remaining quota, or any 5xx; names the run, and gives retry seconds only when GitHub
  sends them), `INTERNAL`.
- **Partial success**: a results file that cannot be parsed is named in `unparsed[]`, and triage goes on (REQ-004 c7).
  An invalid case file is named in `invalid_cases[]` with its file and field, and is left out of the rows (REQ-005 c9).

### 3.4 `serve` boundary (ADR-008)

`qa-studio serve [--port 3013] [--project <dir>]` runs the QA Studio server in one process, bound only to
`127.0.0.1`. A `--host` other than a loopback name is refused (REQ-006 c4). It serves:
- `/mcp`: Streamable HTTP with the same tools and prompts as stdio. Hosts registered by URL (S7) share this process,
  so their proposals, reviews and pending changes appear in the `serve` views (c3: "the same result its tool returns").
- `/`: the bridge host page. One tab per view. Each tab is a sandboxed iframe of the built view, plus `AppBridge` wired
  to a browser MCP client on `/mcp`. Coverage and Triage are recomputed from disk. Testability and Cases show this
  process's results plus the approved cases on disk.
- `/text/<view>`: the REQ-006 c7 fallback, which is also the content when S3 fails. It is the text summary of that view
  as escaped `<pre>` HTML, with no script. `/text/triage` reuses the latest triage instead of recomputing on every
  request: the last `qa_triage` result in this process, or else one read from disk. `?refresh=1` re-reads, and the page
  shows when the triage was read.
Guards: the Host header must name loopback (DNS-rebinding guard), and the Origin must be the page's own. A CSP limits
scripts to `'self'` plus the inlined single-file view. There is no login and no token (REQ-006 c4: no authentication
surface).

### 3.5 Failure behavior per boundary

| Boundary | Failure | Behavior |
|---|---|---|
| Project root, variable blank or with an unexpanded `${…}` (server) | The host did not expand a placeholder such as `${workspaceFolder}` | Counts as not set: the root is the MCP client's first `file://` root, else the working directory (ADR-010; REQ-007 c9). Not a fault. |
| Project root, variable set otherwise | A bare `$VAR`, a relative path, or not an existing directory; or the root reported by the client is not a directory | Every tool fails closed with `PROJECT_ROOT_INVALID`, naming the value. There is no fallback to another root (ADR-007 decision 2 as kept by ADR-010; REQ-007 c10). The CLI also fails closed on a `${…}` placeholder. |
| MCP client roots | The client does not answer `roots/list` within 2 s, or has no roots capability | The call runs on the working directory. One warning is logged naming the root in use and `QA_STUDIO_PROJECT_ROOT`; the client is not asked again in this process (ADR-010). |
| `qa/qa-studio.yaml` | Unparseable, or an invalid key | Read tools go on with detection and name the key. Generation and healing refuse when the allowlist cannot be read (same as REQ-003 c14). |
| Results locations | Missing path, unreadable file, bad JSON or XML | The path or file is named and the rest is processed (REQ-004 c7). With no location configured, every last result is none, and the result says why (REQ-005 c10). |
| GitHub | No token, 404, rate limit, 5xx, network error, artifact over the cap | No token: `GITHUB_AUTH_MISSING`. 404: `GITHUB_RUN_NOT_FOUND`. Rate limit or 5xx: `UPSTREAM_UNAVAILABLE`, naming the run, with retry seconds only when GitHub sends them. This also applies to a single artifact download: it aborts the whole run, and artifacts already fetched are lost. Network error: `INTERNAL`. Artifact over the size cap: not a fault; it is skipped and listed with its reason. The token is never echoed (REQ-004 c11). |
| Synchronous budget | The read is still running at 8 s (budget 10 s) | Returns a `runId`, and the job goes on (REQ-004 c5). |
| Accept | The target changed since the diff, or a path fails a re-check | `CHANGE_STALE` or `PATH_NOT_ALLOWED`. Nothing is written: a multi-file change writes all files or none, and on a failure in the middle it rolls back the files already renamed. |

### 3.6 Project root per call (ADR-010)

Server mode, for every MCP call:

1. C11 `ClientRootsInterceptor` runs first. Over stdio in the `legacy` era it sends `roots/list` to the client (2 s
   timeout) and gives the answer to the per-process `WorkspaceRoot`, which keeps the first `file://` root as an
   absolute path. Over HTTP (`serve`), in the `modern` era, or after a client failed to answer once, it sends nothing.
2. C02 then resolves the root with the pure A01 rule, from three inputs: the environment, the adopted client root and
   the working directory. Order: `QA_STUDIO_PROJECT_ROOT` when set, not blank and without a `${…}` placeholder
   (`env`); else the adopted client root (`client-roots`); else the working directory (`cwd`).
3. The result, or its `PROJECT_ROOT_INVALID` fault, is what C06 prints in the first line and in
   `structuredContent.project`, what A02 checks before a testability call, and what `openContext()` opens the project
   file system over. One call therefore never mixes two roots.

`serve` has no server-to-client request, so its root is the variable (set by `--project`), else the working
directory. The boot-time resolution stays, for the `/text` views and for the log line of an invalid root.

---

## 4. Data Model

### 4.1 Entities and Persistence Models

Identity follows the natural keys of the domain model (ADR-003, Proposed). Transient handles (`proposal_id`,
`change_id`, `triage_id`, `result_id`, `run_id`) are random UUIDs that live only in process memory. They are handles to
work in progress, not entity identities, and are never written to disk.

| Domain Entity | Persistence Model | Table / Collection | Notes |
|---|---|---|---|
| RequirementReference | none on its own: the case field `requirement_ref` and the folder name | `qa/cases/<requirement-ref>/` | Format in §4.3. The harness form is `<slice-id>.REQ-NNN`. Natural key: the value. |
| TestCase | YAML file, one per case | `qa/cases/<requirement-ref>/TC-NNN.yaml` | Schema in §4.3. Natural key: `id`, unique across `qa/cases/**`. The file name equals `id`, and the folder equals `requirement_ref`. |
| AutomatedTest | project test file (Playwright `*.spec.ts` or `*.test.ts`, Bruno `*.bru`) | effective test location | Natural key: the path relative to the project root, plus the test title for Playwright (a file may hold several tagged tests). Case link: `@TC-NNN` tag, or Bruno `meta { tags: [TC-NNN] }`. |
| TestResult | none: parsed on each call | Allure `*-result.json`; Bruno JSON or JUnit report | Keyed by (file path, title or request name). "Newest" is the Allure `stop`, or the report file's mtime for Bruno. Bodies, headers and attachments are never read into memory as data (REQ-006 c8). |
| FailureGroup | none: kept in the triage snapshot (memory, 1 h) | — | `group_id` = `FG-` plus 8 hex characters of the SHA-256 of its signature (ADR-005). It is deterministic, so the same results give the same IDs. |
| QaStudioProjectConfig | YAML document | `qa/qa-studio.yaml` | Schema in §4.3, `version: 1`. |
| StoreFolder | directory | `qa/` | Holds only `qa-studio.yaml` and `cases/` (Q-4). No cache, no staging (AMB-003). |

### 4.2 Database Migrations Required

| Migration | Type | Description |
|---|---|---|
| none | — | There is no database. The two file schemas carry a version: `qa-studio.yaml` has `version: 1`. Case files have no version field, because their field set is fixed by REQ-002 c4; extra fields are allowed and ignored (REQ-005 c9). A future schema change is a new `version` with a reader for both versions, recorded in a new ADR. |

### 4.3 Value formats decided here (OI-3, OI-4)

**Requirement reference (OI-3; REQ-002 c9 floor).**
- Pattern: `^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$`, case-sensitive. For example `PROJ-142`, `story-login`, `checkout.REQ-004`.
- It is stricter than the c9 floor, because a leading `.`, `/`, `\`, spaces and control characters cannot match. A
  value that fails is refused with `REQUIREMENT_REF_UNSAFE`, the value is named, and no file is written.
- The slice-qualified harness form (REQ-009 c1) is `<slice-id>.REQ-NNN`, where the slice ID matches `^[a-z0-9-]+$`.
  For example `checkout.REQ-004`.
- Where the reference comes from (REQ-002 c8), first match wins:
  1. the `requirement_ref` tool argument;
  2. a front-matter line in the text, `requirement_ref: <value>` (YAML front matter) or `Requirement-Ref: <value>`;
  3. a reference the harness adapter supplied (the host picked one from `qa_requirements`);
  4. otherwise the tool answers `REQUIREMENT_REF_REQUIRED`. It uses an elicitation form where S6 passes, and a text
     question where it does not.

**Acceptance criterion extraction (REQ-001 c1, c5).** The input is normalized: line endings to LF, tabs to two spaces.
1. If there is a heading whose text contains "acceptance criteria" (case-insensitive), the criteria are the top-level
   list items (`-`, `*`, `+`, `1.`, `1)`) after that heading and before the next heading of the same or a higher level.
2. Otherwise, every top-level list item in the text is a criterion.
3. Nested list items and continuation lines belong to their parent item.
4. A criterion whose text starts with an identifier `^(AC|REQ|c)[-_]?\d+[.:)]` keeps it as its key. Any other
   criterion gets the key `AC-<n>`, numbered in order from 1.
5. No list item found means no criterion: outcome `empty` (c5).
The rule is a pure function, so the submit call (c6) re-extracts the same keys from the same text.

**Testability verdict scale (OI-3; AMB-007).**
- Values: `verifiable`, `partially_verifiable`, `not_verifiable`.
- `partially_verifiable` and `not_verifiable` trigger the REQ-001 c2 rewrite. Each needs a `rewrite` (addressed to the
  PO, different from the original text) and a `reason`, otherwise the review is refused with `REWRITE_MISSING`.
- A `verifiable` verdict may carry an optional suggestion, which is shown as a suggestion and not as a rewrite.
- Optional `reason_category`: `ambiguous_term`, `no_observable_outcome`, `unbounded_quantity`, `compound`,
  `external_dependency` or `other`.

**Test case file (REQ-002 c4; OI-3).**

```yaml
id: TC-007                       # ^TC-\d{3,}$ ; = file name ; unique in qa/cases/**
title: Login rejects a wrong password
requirement_ref: PROJ-142        # = folder name (aggregate invariant)
kind: negative                   # positive | negative | boundary
type: web                        # web | API
priority: high                   # high | medium | low
preconditions: A registered account exists; its password is in env QA_LOGIN_PASSWORD
steps:                           # string, or a list of strings (written as a list)
  - Open the login page
  - Enter the account email and a wrong password
  - Submit the form
expected: The page shows "Invalid credentials" and the session stays signed out
status: approved                 # the only stored status
credentials: [QA_LOGIN_PASSWORD] # optional, env var NAMES only (REQ-002 c6)
flaky:                           # optional, written only by an accepted mark-flaky change (REQ-004 c14)
  marked_at: 2026-11-25
  failure_group: FG-3f9a1c2e
  note: "Timeout <n>ms waiting for getByTestId('submit')"
```

- **Statuses.** `proposed` lives only in server memory. `approved` is the only status written to disk. A file with any
  other `status` value is invalid under REQ-005 c9: it is named and left out of the rows. No further lifecycle state is
  added: AP-7 is at its limit, and retiring a case means deleting its file in git. This decides OI-3, case statuses.
- **Priority scale.** `high`, `medium`, `low`. The host proposes one, and the engineer edits it.
- **Field values.**
  - `preconditions`, `steps` and `expected` accept a string or a list of strings on read. QA Studio writes `steps` as a
    list (the domain model's `string` type is read as "text, possibly itemized").
  - Each of the three must be non-empty, except `preconditions`, which may be the empty string.
- **Flaky flag format (OI-3).** The optional `flaky` map:
  - `marked_at`, an ISO date, required in the map;
  - `failure_group`, the group ID, required in the map;
  - `note`, the masked first error line, at most 200 characters, optional.
  The flag never changes `status`. An invalid `flaky` value is reported as a warning and never excludes the file
  (REQ-004 c14, REQ-005 c9, CON-002).
- **ID allocation (c5).**
  - The next ID is `TC-` plus the highest number among all `qa/cases/**/TC-*.yaml` plus one, zero-padded to 3 digits.
  - The file is created with an exclusive-create flag; on `EEXIST`, the ID is recomputed and creation retried.
  - Approvals in one process are serialized by a keyed mutex (pattern `tools/spec-drift/src/common/concurrency/keyed-mutex.ts`).
  - A duplicate `id` found on read (hand edits) is reported in `invalid_cases[]` as `duplicate id` for both files.
- **Credentials (c6).** At approval, D06 scans every text field. If one holds a credential literal, approval is refused
  with `CREDENTIAL_LITERAL`, naming the field.

**Project config `qa/qa-studio.yaml` (format decision; OI-4).**

```yaml
version: 1
frameworks:
  playwright:
    config: playwright.config.ts   # detected
    test_location: tests/e2e       # a set value wins over detection (REQ-008 c4)
  bruno:
    collection: api-tests          # folder holding bruno.json
    test_location: api-tests
environment_allowlist:             # REQ-003 c8, c13, c14; REQ-008 c8
  - origin: https://staging.shop.example
    source: playwright.config.ts use.baseURL
    reviewed: false                # init marks every recorded host for review (RSK-004)
  - origin: http://localhost:3000
    source: bruno environment "local"
    reviewed: true
results_locations:                 # REQ-005 c1, c10; filled by init detection, editable
  playwright_allure: [allure-results]
  bruno: [reports/bruno.json, reports/bruno-junit.xml]
github_actions:
  repository: acme/shop            # optional; default: the origin remote parsed from .git/config
  artifacts: [allure-results, bruno-report]
conventions:                       # REQ-008 c5 (OI-4a), informational, refreshed only when absent
  playwright_test_suffix: .spec.ts
  playwright_test_id_attribute: data-testid
  playwright_tag_style: tag-option # tag-option | title
  playwright_page_objects: tests/pages
  bruno_environments: [local, staging]
  bruno_base_url_variable: baseUrl
```

- **Environment allowlist shape (OI-4).**
  - It is a list of entries `{origin, source, reviewed}`. `origin` is `scheme://host[:port]`, with scheme `http` or
    `https`, the host in lower case, no path and no wildcard. It maps one-to-one to Playwright MCP `--allowed-origins`
    (ADR-007).
  - A URL matches an entry when its scheme, host and effective port are all equal.
  - Every entry is effective. An entry with `reviewed: false` is named as a warning in `qa_project`, in every directive
    and brief, and in `check`. The engineer reviews it by setting `true`.
  - "Absent or empty" (REQ-003 c14) means the key is missing or has no entries.
- **Results locations (REQ-005 open point).** `init` fills them by detection (ADR-009), and the engineer may edit them.
  They are read on every call.
- **Paths.** Every path in the config is relative to the project root and must resolve inside it. If it does not,
  `CONFIG_INVALID` names the key.

---

## 5. Sequence Diagrams

### 5.1 Testability review (REQ-001), happy path and the c6 refusal

```mermaid
sequenceDiagram
  autonumber
  actor Eng as Engineer
  participant H as MCP host model
  participant T as qa_review_testability
  participant R as TestabilityReviewService
  participant S as qa_show_review
  participant V as Testability view
  Eng->>H: /qa-review with story criteria
  H->>T: call with text
  T->>R: extract(text)
  alt no list item found
    R-->>T: outcome empty
    T-->>H: no criterion found, no verdict (c5)
  else criteria found
    R-->>T: AC-1..AC-n and verdict scale
    T-->>H: criteria keys and rules
    H->>T: call with text and verdicts
    T->>R: validate(text, verdicts)
    alt a criterion missing or judged twice
      R-->>T: refused REVIEW_INCOMPLETE naming AC-k
      T-->>H: refusal (c6), model resubmits
    else valid
      R-->>T: review stored with rewrites for the PO
      T-->>H: text summary, review_id, no view (c7)
      H->>S: call with review_id
      S->>R: show(review_id)
      R-->>S: the stored review
      S-->>H: text summary and structuredContent
      H-->>V: render once, with the findings (where the host renders views, c3)
    end
  end
```

### 5.2 Case proposal and approval (REQ-002)

```mermaid
sequenceDiagram
  autonumber
  actor Eng as Engineer
  participant H as MCP host model
  participant P as qa_propose_cases
  participant S as CaseDesignService
  participant V as Cases view
  participant W as FileWriter
  Eng->>H: /qa-cases with criteria
  H->>P: call with text
  P->>S: resolveRef(arg, front matter, adapter)
  alt no reference
    S-->>P: REQUIREMENT_REF_REQUIRED
    P-->>Eng: ask (elicitation form or text), no proposal (c8)
    Eng-->>H: PROJ-142
    H->>P: call with requirement_ref PROJ-142
  end
  P->>S: checkSafeSegment(PROJ-142)
  P-->>H: criteria and existing approved cases for the reference
  H->>P: call with cases
  S->>S: validate kind, type, reference (c10)
  S-->>P: proposal_id with cases in status proposed (c3)
  P-->>V: render proposals
  Eng->>V: edit priority, then approve P-2
  V->>S: qa_edit_proposed_case, then qa_approve_case
  S->>S: credential scan (c6), allocate TC-008 (c5)
  S->>W: create qa/cases/PROJ-142/TC-008.yaml exclusively
  W-->>S: written
  S-->>V: approved TC-008
```

### 5.3 Web automation and acceptance (REQ-003; S4 Mode A)

```mermaid
sequenceDiagram
  autonumber
  actor Eng as Engineer
  participant H as MCP host agent
  participant A as qa_automate
  participant C as ReviewableChangeService
  participant W as FileWriter
  Eng->>H: /qa-automate TC-008
  H->>A: call with case_id TC-008 (generator defaults to playwright-mcp)
  alt case not approved
    A-->>H: refused CASE_NOT_APPROVED with its status (c9)
  else allowlist absent or empty
    A-->>H: refused ENV_ALLOWLIST_EMPTY (c14)
  else ready
    A-->>H: generation brief with steps, locators, tag, allowlist, staging rule (c12, c13)
    Note over H: host agent writes with Playwright MCP, only to the staging folder (S4 Mode A verified)
    H->>C: qa_submit_change with path and content
    C->>C: check path (c7), case link (c3), hosts (c8), credentials (c10)
    alt a check fails
      C-->>H: refused, naming the path, host or field, not offered (c7, c8)
    else valid
      C-->>H: change_id with the unified diff (c4)
      Eng->>C: qa_resolve_change accept (view button or elicitation confirm)
      C->>C: re-check paths and that the base is unchanged
      C->>W: atomic write into the test location (c5)
      W-->>C: written
      C-->>Eng: accepted, paths listed
    end
  end
```

### 5.4 Bruno automation (REQ-003 c2) and the reject path (c6)

```mermaid
sequenceDiagram
  autonumber
  actor Eng as Engineer
  participant H as MCP host model
  participant A as qa_automate
  participant C as ReviewableChangeService
  H->>A: call with case_id TC-009 (type API)
  A-->>H: Bruno directive with collection, env names, meta tags rule, credential rule
  H->>C: qa_submit_change with the .bru file and the environment file
  C->>C: meta tags include TC-009, not PROJ-142 (c3)
  C->>C: hosts in vars are allowlisted (c8), secrets use process.env (c10)
  C-->>Eng: diff of both files
  Eng->>C: qa_resolve_change reject
  C-->>Eng: rejected, no file written (c6)
```

### 5.5 Triage of a GitHub Actions run with a `runId`, then actions (REQ-004)

```mermaid
sequenceDiagram
  autonumber
  actor Eng as Engineer
  participant H as MCP host
  participant T as qa_triage
  participant J as JobRunner
  participant G as GithubActions adapter
  participant D as Grouping (domain)
  Eng->>H: /qa-triage run 123456
  H->>T: call with source github_run
  T->>J: start read job
  J->>G: list artifacts, download zip in memory
  alt read finishes within 8 s
    J-->>T: results
  else still running
    T-->>H: run_id with status running (c5)
    H->>T: poll with run_id
    J-->>T: results when complete
  end
  T->>D: group(failed results)
  D-->>T: groups with signatures, unparsed files named (c7)
  T-->>H: triage_id and groups with evidence and actions (c3)
  Eng->>H: mark-flaky on FG-3f9a1c2e
  H->>T: qa_triage_action mark_flaky
  T-->>H: reviewable change adding flaky to each linked case, unlinked results named (c14)
```

### 5.6 Coverage and `check` (REQ-005)

```mermaid
sequenceDiagram
  autonumber
  actor Eng as Engineer
  participant CLI as qa-studio check
  participant Cov as CoverageService
  participant Fs as ProjectFs
  participant Rr as ResultsReader
  Eng->>CLI: qa-studio check
  CLI->>Cov: compute(project)
  Cov->>Fs: read qa/cases/**, validate each file (c9)
  Cov->>Fs: scan test locations for case links
  Cov->>Rr: newest result per automated test (c1)
  alt no results location configured
    Rr-->>Cov: none for every test, with reason (c10)
  else configured
    Rr-->>Cov: last results
  end
  Cov-->>CLI: rows, gaps, orphans, counts
  CLI-->>Eng: gaps, counts, orphans, invalid files
  Note over CLI: exit 0 whatever is found (c5), exit 2 if the root is invalid
```

### 5.7 `init` on a project (REQ-008)

```mermaid
sequenceDiagram
  autonumber
  actor Eng as Engineer
  participant I as InitService
  participant Sc as Scanners (static)
  participant Y as YAML codec
  participant W as FileWriter
  Eng->>I: qa-studio init
  I->>Sc: detect Playwright and Bruno, locations, hosts, conventions
  Sc-->>I: detections without running project code
  alt neither framework detected
    I-->>Eng: no framework detected (c7)
  end
  alt qa/ absent
    I->>W: create qa/ and qa/qa-studio.yaml with detections (c2, c8)
  else qa/ present
    I->>Y: merge only absent keys, keep set values and comments (c6)
    I->>W: write config only if a key was added
    I-->>Eng: list values that differ from detection, kept
  end
  I-->>Eng: frameworks, locations, hosts (reviewed false), conventions (c1, c5, c8)
```

### 5.8 `serve` with the bridge, and its fallback (REQ-006 c3, c4, c7)

```mermaid
sequenceDiagram
  autonumber
  actor Eng as Engineer
  participant S as qa-studio serve
  participant B as Browser host page
  participant F as View iframe
  Eng->>S: qa-studio serve
  S-->>Eng: http://127.0.0.1:3013/
  B->>S: GET / (Host and Origin checked)
  alt bridge available (S3 pass)
    B->>F: load view in sandboxed iframe
    F->>B: tools/call via AppBridge
    B->>S: POST /mcp qa_coverage
    S-->>B: same result as an MCP host gets
    B-->>F: tool result
  else no bridge (S3 fail)
    B->>S: GET /text/coverage
    S-->>B: escaped text summary as HTML
  end
```

---

## 6. API Interfaces

These are MCP tools (JSON in and out), not HTTP endpoints. Every result has:
- `content[0].text`: the text summary. Its first line names the project root and the source of the root (ADR-007).
- `structuredContent`: the current page, with `project`, `result_id`, `page`, `pages` and the view payload for that page only. It is paged with exactly the same items as the text summary page and is not the full payload; the view and the model get further pages with `qa_next_page` (ADR-006, `sess-qa-studio-207`).
Visibility uses the `ui.visibility` meta of `appToolMeta` (pattern `tools/spec-drift/src/common/mcp/mcp-app.util.ts:15-25`).
Every tool needs auth "no": the server is local stdio, or loopback HTTP under REQ-006 c4.

| Tool | Purpose | Visibility, view | Request (zod) | Response (`structuredContent`) | Refusals and faults |
|---|---|---|---|---|---|
| `qa_review_testability` | Extracts criteria, or validates and stores a review (REQ-001). Carries no view: a host opens none for the criteria, a refusal or the accepted review (REQ-001 c7). The `serve` host page still renders its result in the Testability tab, since that page picks the view itself | model + app, no view | `text` string ≤ 200 KB; `verdicts?` [{`criterion`, `verdict` ∈ scale, `reason?`, `reason_category?`, `rewrite?`, `suggestion?`}] | `criteria`[{key, text}] or `review`[{key, text, verdict, reason, rewrite}], counts by verdict | `NO_CRITERIA` (empty), `REVIEW_INCOMPLETE`, `REWRITE_MISSING` |
| `qa_propose_cases` | Extracts criteria with the reference, or validates and holds proposals (REQ-002 c1, c8, c9, c10) | model + app, Cases | `text`; `requirement_ref?`; `cases?` [{`title`, `kind`, `type`, `priority`, `preconditions`, `steps`, `expected`, `credentials?`}] | `requirement_ref`, `criteria`, `approved_cases` for that reference, `proposal_id`, `proposed`[{key P-n, …, status `proposed`}] | `REQUIREMENT_REF_REQUIRED`, `REQUIREMENT_REF_UNSAFE`, `PROPOSAL_INVALID` (per case, field named) |
| `qa_edit_proposed_case` | Edits a field of a proposed case (REQ-002 c2) | app only, Cases | `proposal_id`, `key`, `fields` (partial case) | updated proposed case | `PROPOSAL_INVALID`, `RESULT_EXPIRED` |
| `qa_approve_case` | Approves and writes one case (REQ-002 c4, c5, c6) | model + app, Cases | `proposal_id`, `key`, `edits?` | `id` TC-NNN, `path` | `PROPOSAL_INVALID`, `CREDENTIAL_LITERAL`, `REQUIREMENT_REF_UNSAFE` |
| `qa_automate` | Directs generation for an approved case (REQ-003 c1, c2, c9, c12, c13, c14) | model, Cases | `case_id` `^TC-\d{3,}$`; `generator?` ∈ `playwright-mcp` (default), `test-agents` (explicit only, not spike-verified) (web only) | `mode` ∈ `test_agents_directive`, `generation_brief`, `bruno_directive`; `case`; `allowlist` with unreviewed entries flagged; `target_location`; `example_paths`; `staging_rule`; `suggested_locators` (brief) | `CASE_NOT_APPROVED`, `ENV_ALLOWLIST_EMPTY`, `CONFIG_INVALID` |
| `qa_submit_change` | Validates host-produced files and holds a reviewable change (REQ-003 c3, c4, c7, c8, c10; REQ-004 c9, c12, c16) | model, Cases or Triage | `purpose` ∈ `automate`, `fix_test` (`mark_flaky` is server-side only and rejected here); `case_id?`; `files` [{`path` relative, `content` ≤ 1 MB}] (≤ 5 files) | `change_id`, `files`[{path, action create or modify, diff}], `warnings` (dynamic URLs, unreviewed hosts) | `PATH_NOT_ALLOWED`, `HOST_NOT_ALLOWED`, `CASE_LINK_INVALID`, `REQUIREMENT_REF_IN_TEST`, `CREDENTIAL_LITERAL` |
| `qa_resolve_change` | Accepts (writes) or rejects a pending change (REQ-003 c5, c6, c7) | model + app, Cases or Triage | `change_id`, `decision` ∈ `accept`, `reject`; `confirm?` boolean (set `true` only after the engineer reviewed the diff and confirmed) | `status` (`pending`, `accepted`, `rejected`), `written` paths | `CHANGE_STALE`, `PATH_NOT_ALLOWED`, `RESULT_EXPIRED`. `accept` writes only once confirmed: `confirm: true` in the call (guarded by the host's tool-approval prompt), or the engineer's answer to an elicitation form when the client supports it. Without either, it returns a text confirmation step (`status: pending`, the files and diffs again) and writes nothing (`sess-qa-studio-236`). |
| `qa_triage` | Reads results, groups failures, polls a job, sets labels (REQ-004 c1, c2, c3, c5, c6, c7, c15) | model + app, Triage | one of: `source?` {`paths?` relative[] or `github_run` URL or `owner/repo#id`}; `run_id`; `triage_id` + `labels`[{group_id, label}] | `status` running or done, `run_id?`, `triage_id`, `groups`[{group_id, label, signature, results[{test, case_link?, evidence}]}], `unparsed`[] | `GITHUB_AUTH_MISSING`, `GITHUB_RUN_NOT_FOUND`, `JOB_LIMIT` |
| `qa_triage_action` | fix-test, report-bug or mark-flaky on a group (REQ-004 c9, c10, c12, c13, c14, c16) | model + app, Triage | `triage_id`, `group_id`, `action` ∈ `fix_test`, `report_bug`, `mark_flaky`; `healer?` ∈ `playwright-mcp` (default: healing brief), `test-agents` (explicit only, not spike-verified); `case_ids?` (mark-flaky only; 1–5 unique `TC-NNN`, each linked by a result in the group; refused for the other actions) | fix-test: per test, a `healer_directive`, a `healing_brief` or a `bru_regeneration` (the `.bru` path and masked evidence, never the file content; the host reads the file from disk). report-bug: `text`. mark-flaky: `change_id` with diffs and `skipped` (unlinked); with `case_ids`, also `not_selected`, the linked cases not marked, as [{`case_id`, `test`, `test_path`}], in the text summary and `structuredContent` and paged like the other lists (empty when `case_ids` is absent) | `ENV_ALLOWLIST_EMPTY` (fix-test), `NO_LINKED_RESULT` (per skipped result, and per `case_ids` entry the group does not link, naming that case), `TOO_MANY_LINKED_CASES` (mark-flaky: more than 5 linked cases and no `case_ids`, or more than 5 `case_ids`; the message points to `case_ids`) |
| `qa_coverage` | Coverage rows and gaps (REQ-005 c1, c2, c3, c7, c9, c10) | model + app, Coverage | `requirement_ref?` filter | `rows`, `gaps`, `orphans`, `counts`, `invalid_cases`, `results_note` | `CONFIG_INVALID` |
| `qa_show_review` | Opens the Testability view with one accepted review, read from the session store (REQ-001 c3). Same role as spec-drift's `pr_review_status`: the only testability tool linked to the view | model + app, Testability | `review_id` string | `review`[{key, text, verdict, reason, rewrite}], counts by verdict, `review_id` | `RESULT_EXPIRED` (unknown or expired review) |
| `qa_project` | Project root, config state, frameworks, allowlist review state (ADR-007, ADR-010; REQ-007 c6, c8, c11). The tool to ask which project is active | model | none | `project` {root, source: `env` \| `client-roots` \| `cwd`}, `config` state, effective locations, allowlist, results locations, `harness_adapter` available | `PROJECT_ROOT_INVALID` |
| `qa_requirements` | Harness requirements as references (REQ-009) | model | `slice?` | `references`[{ref `<slice>.REQ-NNN`, title, criteria}], or `available: false` | — |
| `qa_next_page` | The next page of any paged result (REQ-006 c2) | model + app | `result_id`, `page` ≥ 2 | that page, same shape as the original | `RESULT_EXPIRED` |

**Prompts** (`argsSchema` zod, like `tools/spec-drift/src/audit/audit.prompts.ts:21-28`): `qa-review {criteria}`,
`qa-cases {criteria, requirement_ref?}`, `qa-automate {case_id}`, `qa-triage {source?}`. Each prompt states the tool
sequence of §3.2, the format the model must submit (§4.3 scale, case fields), and the rules:
- never invent a requirement reference;
- never write files in the project; submit content instead;
- open only allowlisted origins;
- for credentials, use environment variable names only.

**CLI** (`bin/qa-studio.mjs`). Root for CLI commands: `--project <dir>`, else `QA_STUDIO_PROJECT_ROOT`, else the
working directory. `config --client` pins the root in the printed entry only when `--project` is given; otherwise it
prints `${workspaceFolder}` (`cursor`), `"$PWD"` (`claude-code`, without `--scope user`) or no variable
(`claude-desktop`), so one entry follows the open project (ADR-010 decision 5; REQ-010 c1).

| Command | Exit 0 | Exit 1 | Exit 2 |
|---|---|---|---|
| `init [--project <dir>]` (REQ-008) | detection reported, config created or merged | a write failed (`qa/`, `qa/cases/` or `qa/qa-studio.yaml`) | usage error, or an invalid `--project` (`PROJECT_ROOT_INVALID`) |
| `coverage [--project <dir>] [--ref <requirement-ref>]` (REQ-005 c1) | text summary printed | — | usage error: an invalid `--project`, or an unsafe `--ref` |
| `check [--project <dir>]` (REQ-005 c5, c6, c8) | always, whatever gaps, orphans or invalid case files it reports | — | usage error, or project root invalid, including an invalid `--project` (fail closed, §3.5, ADR-007) |
| `serve [--port 3013] [--host <loopback>] [--project <dir>]` (REQ-006 c3, c4, c7) | server stopped normally | cannot start (for example the port is in use) | usage error; a `--host` other than `127.0.0.1`, `localhost` or `::1` (`HOST_NOT_ALLOWED`, refused before anything listens); or an invalid `--project` |
| `config --client <cursor\|claude-code\|claude-desktop> [--project <dir>]` (REQ-010, ADR-007) | config on stdout, guidance on stderr (including the Playwright MCP `--allowed-origins` value) | — | unknown client: prints the accepted values (c2) |

REQ-005 c5 "exit 0 whatever gaps it finds" covers reported findings. An invalid project root is not a finding: `check`
cannot read the project, so it fails closed with exit 2 (Tech Lead, design revision 1.0.1).

VS Code Copilot is deferred from v1 (`sess-qa-studio-029`/`-031`, spec 1.2.4), so `config --client` has no `vscode` client.

**Resources:** `ui://qa-studio/testability.html`, `ui://qa-studio/cases.html`, `ui://qa-studio/coverage.html`,
`ui://qa-studio/triage.html`, with MIME type `RESOURCE_MIME_TYPE`.

---

## 7. Security Design

- **Authentication and authorization.** stdio has no network surface. `serve` binds only to `127.0.0.1` and refuses
  other hosts, checks the Host header (DNS rebinding) and the Origin, and has one user and no login (REQ-006 c4). GitHub
  access uses `GITHUB_TOKEN` or `GH_TOKEN` from the environment. The token is sent only to `api.github.com` and to its
  redirect URLs for artifact downloads. It is never logged or returned (REQ-004 c11; SEC-04, SEC-05).
- **Writes (least privilege, SEC-03 spirit).** Exactly three routes write files:
  1. case approval, which creates `qa/cases/<ref>/TC-NNN.yaml` only;
  2. an accepted reviewable change;
  3. `init`, which writes `qa/qa-studio.yaml` and creates `qa/` and `qa/cases/`.
  D07 resolves every target with `realpath` of its existing parent. The target must be inside the project root, and
  inside one of these:
  - `qa/cases/**/*.yaml` (mark-flaky);
  - the effective Playwright test location, with the suffixes `.spec.ts`, `.spec.js`, `.test.ts`, `.test.js` or the
    detected suffix;
  - the effective Bruno collection, with `*.bru` (requests and `environments/*.bru`).
  It must never be under `.harness/`, `.git/` or `node_modules/`, and no path segment may start with `.` (REQ-003 c7,
  REQ-007 c2). A configured test location outside the root is `CONFIG_INVALID`.
- **No code execution (REQ-003 c11, REQ-004 c8).**
  - The server imports no `child_process`, `vm` or `worker_threads`, and never calls `import()` or `require()` on a
    project or submitted path. A boundary test enforces this (§12).
  - Config detection reads `playwright.config.*` as text only (ADR-009).
  - Generated content is checked by static scanning only (D05, D06).
- **Untrusted input (SEC-09).**
  - Every tool input is checked by a zod schema with size caps (text 200 KB, file 1 MB, 5 files per change, 200 cases
    per proposal).
  - YAML is parsed with the `yaml` core schema: no custom tags, a cap on alias expansion (`maxAliasCount`), and a
    document size cap.
  - XML (JUnit) goes through a parser with entity expansion disabled.
  - Allure and Bruno JSON go through a size-capped `JSON.parse`, and only allow-listed keys are copied (REQ-004 c7).
  - Zip artifacts are read in memory with caps (50 MB per artifact, 10 MB per entry, 20,000 entries). Entry names are
    never used as file-system paths.
- **Secrets in content (REQ-002 c6, REQ-003 c10).** D06 flags string literals assigned to keys that match
  `/(pass(word)?|secret|token|api[_-]?key|authorization|bearer|cookie|session)/i`, and known token shapes (`ghp_`,
  `github_pat_`, `xox[abp]-`, `AKIA`, JWT `eyJ…`). Allowed forms:
  - Playwright: `process.env.NAME`;
  - Bruno: `{{process.env.NAME}}`, or a `vars:secret` variable reference;
  - case files: environment variable names.
- **Hosts (REQ-003 c8, c13, c14).**
  - Every absolute URL literal in submitted content must match an allowlisted origin: `page.goto`, `request.*`, `new
    URL`, and the `.bru` `url` and environment `vars`. Relative URLs resolve against `baseURL`, which is itself
    allowlisted by `init`.
  - A URL built at runtime (template, `process.env`) cannot be checked statically. It is named in `warnings` and does
    not block, because the host-side restriction of c13 covers execution.
  - The documented host config restricts Playwright MCP with `--allowed-origins` set to the allowlist origins (S5
    verifies it). The README states that Playwright marks this option as not a security boundary, so the output check
    of c8 stays the enforced control (RSK-004).
- **Sensitive data (REQ-006 c6, c8; data class Internal, may contain PII).** The parsers never read raw request or
  response bodies, headers or attachment content. Only names and types of attachments are kept, with their paths for
  the engineer to open locally. Every string that comes from a result passes through D10 before it reaches a text
  summary, view data, bug-report text or log line (ADR-006). The digit-run mask (9 or more digits → `<number>`)
  exempts file paths and file names: a token counts as a path if it contains `/` or `\`, or ends with a known file
  extension, and `file://` URLs count as paths. In other URLs, digits in the path, query and fragment are masked,
  except a path segment that is itself a file name.
- **Harness boundary (REQ-007 c1, c2; REQ-009 c2, c3).** Only AD05 may reference `.harness`. It lists `.harness/specs/`
  and reads `*/requirements.md`, and only after `stat('.harness/specs')` finds a directory. The boundary test greps every
  other source file for `.harness` and for imports that resolve under the kit's `cli/`.
- **`security-rules.md` compliance:**

  | Rule | How the design meets it |
  |---|---|
  | SEC-04 | Environment variable names only, in tests and in case files. |
  | SEC-05 | D10 on every output and log line. |
  | SEC-07 | TLS for GitHub; loopback for the rest. |
  | SEC-09 | The schemas and caps listed above. |
  | SEC-01, SEC-02, SEC-06, SEC-08 | Not applicable: no sessions, no stored secrets, no data at rest beyond the project's own git files. |

---

## 8. Observability Design

Logs go to stderr only (stdout is the stdio protocol), as one JSON line per event through the Nest logger (pattern
`tools/spec-drift/src/main.ts`, `McpStdioLogger`). Every payload has been through D10. QA Studio writes no harness
telemetry and nothing under `.harness/state` (REQ-007 c2).

| Signal | Name | Emitted by | When | Payload |
|---|---|---|---|---|
| Log | `tool_call` | C06 | after every tool result | `tool`, `outcome` (ok, refused, fault, running), `code?`, `duration_ms`, `items`, `pages`, `project_source` |
| Log | `budget_exceeded` | C06 | `duration_ms` > 10,000 for a synchronous tool | `tool`, `duration_ms`, `cases`, `results` |
| Log | `case_approved` (domain event TestCaseApproved) | A03 | after the case file is written | `id`, `requirement_ref` |
| Log | `change_proposed` | A05 | a pending change is created | `change_id`, `purpose`, `paths` |
| Log | `change_accepted` (domain event ReviewableChangeAccepted) | A05 | after the atomic write | `change_id`, `paths` |
| Log | `change_rejected` | A05 | reject, or a refusal at accept | `change_id`, `code?` |
| Log | `allowlist_refusal` | A04, A05 | `HOST_NOT_ALLOWED`, `ENV_ALLOWLIST_EMPTY`, `PATH_NOT_ALLOWED` | `code`, the named origin or path |
| Log | `triage_read` | A06 | a read finishes | `source` kind, `files`, `unparsed`, `failed`, `groups`, `duration_ms`, `async` |
| Metric (text) | `check` counts | C07 | every `check` | approved, automated with link, gaps, orphans, invalid case files (REQ-005 c6; Q-10 metrics 1 and 2) |
| Health | `qa_project` | C03 | on demand | root and source, config validity, allowlist review state |

---

## 9. Non-Functional Design

- **Performance (Q-9).**
  - The synchronous budget is 10 s p95 at the server, at 500 cases and 5,000 results:
    - case files are read with a concurrency cap of 32;
    - test-location scans use one regex pass per file;
    - Allure files are parsed with up to 128 reads in flight (was 32) and early key extraction;
    - grouping is O(n) with a hash map on the signature;
    - `bin/qa-studio.mjs` sets `UV_THREADPOOL_SIZE` to 64 unless it is already set, so the fs reads in flight are not
      queued behind libuv's default 4 threads.
    Reason for the last two (Tech Lead, `sess-qa-studio-438`): on QA machines, on-access antivirus scanning of freshly
    written result files dominates cold-read latency. The diagnosis measured less than 1 s CPU and about 10 s of fs
    waits, and the new settings make cold reads about 2× faster. The 10 s budget is unchanged.
  - Triage measures elapsed time, and at 8 s turns the read into a `runId` job (REQ-004 c5). A completed read answers
    within budget (c6), because grouping runs on parsed results already in memory.
  - `check` must finish in 15 s. The CLI does not boot Nest: it wires services directly. A performance test runs on a
    generated fixture of 500 cases and 5,000 results (§12).
  - Inline text summaries are at most 8 KB, measured in UTF-8 bytes. Paging never splits an item, and every item is on
    exactly one page (REQ-006 c2; property-tested).
- **Reliability.**
  - Writes are atomic (temp file and rename).
  - A multi-file accept writes all files or none: it keeps the old contents, and on failure renames back.
  - The stale check compares the SHA-256 of the target at diff time with its value at accept time.
  - Pending state has a TTL and a cap: proposals, reviews and changes 24 h, 200 each; triage snapshots 1 h, 20; pages
    1 h; jobs as in spec-drift. When something expires, the answer is `RESULT_EXPIRED`, never a silent empty result.
- **Compatibility (REQ-006 c5).**
  - With views (S1 pass): the view, plus the text.
  - Without views: the text summary, plus `serve`.
  - Without prompts (S2 fail): the tool sequences of §3.2 through ordinary chat.
  - Without elicitation (S6 fail): questions and confirmations in text.
  - Without Test Agents (S5 fail): the briefs.
  The behavior matrix per host is recorded in `spike-report.md`, and the README table is generated from it.
- **Portability and runtime (NFR-003; ADR-001).**
  - `tools/qa-studio/.nvmrc` is `24.22.2`, `engines.node` is `>=24.22.1`, and `packageManager` is `pnpm@12.12.1`, as in
    `tools/spec-drift/package.json:6-9` and the `tech.md` binding.
  - `bin/qa-studio.mjs` refuses Node versions below 24.22.1 with one stderr line, so a host that launches Node 22 gets a
    clear message.
  - The kit checks (REQ-007 c4, c5, c7) run under the kit's Node 22.23.3 and never import `tools/qa-studio` code. They
    inspect JSON, `npm pack --dry-run` output and the installed tree.
  - Supported platforms are macOS and Linux. Windows path handling goes through `node:path`; Windows is not verified
    (spec-drift has the same status).
- **Maintainability.** Biome and `tsc --noEmit`, with the same configs as spec-drift (`biome.json`: tabs, 120 columns,
  single quotes). Tests are node:test through `tsx` (`*.spec.ts` beside each source file; e2e under `test/`). The
  domain has no Nest imports, so domain tests need no DI.
- **Distribution (REQ-007 c5).** Root `package.json` `files` names only `tools/{spec-drift,knowledge}`
  (`package.json:17-19`), so `tools/qa-studio` is excluded with no change. A K02-adjacent assertion,
  `npm pack --dry-run --json` listing no `tools/qa-studio/` path, is added to `cli/test/install.sh`, which is mapped.

---

## 10. Requirements Traceability

| Requirement | Component(s) | Notes |
|---|---|---|
| REQ-001 | C03 `qa_review_testability` and `qa_show_review` (c3, c7: the view opens once, for the accepted review), C04 `qa-review`, A02, D02, D03, C06, C09 Testability | c1 and c6 from the deterministic extraction (D02) plus validation (D03). c2: the scale of §4.3, where `partially_verifiable` and `not_verifiable` need a rewrite. c3: view. c4: §9 budget. c5: outcome `empty`. AMB-007 decided (ADR-004). |
| REQ-002 | C03 `qa_propose_cases`, `qa_edit_proposed_case`, `qa_approve_case`, C04 `qa-cases`, A03, D01, D04, D06, P02, C10, C09 Cases | c3: proposals only in C10. c4 and c5: §4.3 schema and ID allocation. c6: credential scan. c8: reference resolution order and the S6 ask. c9: D01 pattern. c10: per-case refusal. Open points decided: reference format, statuses, flaky format (ADR-004). |
| REQ-003 | C03 `qa_automate`, `qa_submit_change`, `qa_resolve_change`, C04 `qa-automate`, A04, A05, D05, D06, D07, P02 | c1, c12, c13: directive or brief carrying the allowlist. c2: Bruno directive, the host model writes. c3: D05. c4: pending change with diff, and S4 Mode A (Mode B only via D-2). c5: effective location. c6: reject. c7: D07. c8: D06. c9: status gate. c10: D06. c11: no process (§7, boundary test). c14: refusal before any directive. Allowlist shape decided (ADR-004). |
| REQ-004 | C03 `qa_triage`, `qa_triage_action`, C04 `qa-triage`, A06, D08, D10, AD02, AD03, AD04, C10 jobs, C09 Triage | c1 and c15 (plus the proposed c17 and c18, §14): D08. c2 and c11: AD04 and the environment token. c3: evidence after D10. c5 and c6: 8 s turnover to `runId`. c7: `unparsed[]`. c8: no process. c9: through A05. c10: report-bug only returns text, no network call except GitHub reads. c12 and c16: healer directive, healing brief or `.bru` regeneration. c13: text from the case file and evidence. c14: flaky change, unlinked results skipped and named. |
| REQ-005 | C03 `qa_coverage`, C07 `coverage` and `check`, A07, D09, AD02, AD03, AD06 | c1 and c2: newest by `stop` or mtime, none otherwise, no cache. c3 gaps; c6 counts and orphans. c5: `check` exits 0 for any finding; exit 2 only for an invalid project root (§6). c8: §9, 15 s. c9: `invalid_cases[]`, with `flaky` never excluding. c10: `results_note`. The open point (how locations are filled) is decided: `init` detection plus engineer edit (ADR-009). |
| REQ-006 | C06, D10, D11, C08 `serve`, C09, C05, §0 S1, S2, S3 | c1: summary items per view. c2: byte-exact paging with `qa_next_page`. c3: bridge (S3). c4: loopback guards. c5: host matrix (§9). c6 and c8: D10, and the parsers drop bodies. c7: `/text/<view>`. The masking method is decided (ADR-006). |
| REQ-007 | C01, C02, C11, A01, AD05, K01, K02, K04 boundary tests, ADR-001, ADR-007, ADR-010 | c1: no import from `cli/` (boundary test). c2: only AD05 touches `.harness`. c3: e2e tests on a fixture project without `.harness/`. c4 and c5: K02. c6, c8, c9: `QA_STUDIO_PROJECT_ROOT`, else the MCP client's first `file://` root (C11), else the working directory; a blank or `${…}` value counts as unset. c10: fail closed on any other invalid value. c11: C06 header and `structuredContent.project`. c7: K01. Node and pnpm versions decided (ADR-001). |
| REQ-008 | C07 `init`, A08, D12, AD06, AD07, P02 | c1, c5 and c8: static detection, the convention set (ADR-009; fold-in text §14). c2: creates `qa/`. c3: `init` writes only under `qa/`. c4: effective location. c6: merges absent keys only. c7: report, and still create `qa/` (decided, ADR-009). |
| REQ-009 | C03 `qa_requirements`, A09, P05, AD05, D01 | c1: `<slice-id>.REQ-NNN`. c2 and c3: reads only after the `.harness/specs` stat, and only `*/requirements.md`. SHOULD priority. |
| REQ-010 | C07 `config --client`, ADR-007 | c1: three client shapes (cursor, claude-code, claude-desktop) with absolute paths and the root variable; VS Code deferred from v1 (spec 1.2.4). c2: accepted values and exit 2. COULD priority. |

---

## 11. Architecture Decision Records (ADRs)

ADR files are in [`adr/`](adr/), in the `documentation-and-adrs` default template: drivers, alternatives judged against
them, strongest argument against, consequences, steering consulted.

| ADR | Title | Status | Decides |
|---|---|---|---|
| [ADR-001](adr/ADR-001-standalone-nest-server.md) | Standalone NestJS MCP server with an internal domain, no harness libraries, Node 24.22.x and pnpm 12 | Accepted | Toolchain, layering, NFR-003 versions, REQ-007 c1 |
| [ADR-002](adr/ADR-002-host-produces-server-validates.md) | The host produces, QA Studio validates, holds and writes: two-call tools, in-memory proposals and reviewable changes, submit-content (S4 Mode A) | Accepted | REQ-001…004 contract; RSK-005 primary path; accept confirmation |
| [ADR-003](adr/ADR-003-natural-keys.md) | Natural keys (`TC-NNN`, requirement reference, paths) instead of UUID identities | **Proposed** (Tech Lead) | Domain agent's open point |
| [ADR-004](adr/ADR-004-file-formats-and-scales.md) | File formats and value scales: case YAML, statuses, priority, flaky flag, verdict scale, requirement-reference format, `qa/qa-studio.yaml`, environment allowlist shape | Accepted | OI-3, OI-4 (shape, config format), AMB-007 |
| [ADR-005](adr/ADR-005-failure-grouping.md) | Failure grouping by normalized signature, with a connection-failure host merge | Accepted (fold-in pending) | OI-2 |
| [ADR-006](adr/ADR-006-redaction-and-paging.md) | Structural exclusion plus deterministic masking at one choke point; byte-exact 8 KB paging | Accepted | PII masking method (OI-4), REQ-006 c2 |
| [ADR-007](adr/ADR-007-project-root-and-host-config.md) | `QA_STUDIO_PROJECT_ROOT`, root named in every result, fail closed on an invalid value; host config per client; Playwright MCP origins; reviewed flags | Accepted; decisions 2 and 5 superseded by ADR-010 | AMB-010, RSK-004, REQ-010 shapes, OI-4 variable name |
| [ADR-008](adr/ADR-008-serve-single-process-bridge.md) | `serve` as one loopback process: `/mcp`, the AppBridge host page, the `/text` fallback | Accepted (S3 decides bridge or fallback) | REQ-006 c3, c4, c7 |
| [ADR-009](adr/ADR-009-init-static-detection.md) | `init`: static detection, the convention set, absent-key merge, `qa/` created even with no framework | Accepted (fold-in pending) | OI-4a, REQ-008 open points, results-location filling |
| [ADR-010](adr/ADR-010-project-root-from-client-roots.md) | The server follows the project the MCP client has open: variable, else client roots, else working directory; a placeholder counts as unset; `config` per client as spec-drift | Accepted (Tech Lead `sess-qa-studio-464`) | REQ-007 c6, c8…c11; REQ-010 c1; replaces ADR-007 decisions 2 and 5 |

---

## 12. Verification design (input to Task Planning)

| Test | Kind | Proves |
|---|---|---|
| `src/domain/**/*.spec.ts` | unit (node:test) | D01…D12 rules, among them: the reference pattern and the c9 floor; extraction keys being stable; the verdict scale with rewrite triggers; ID allocation; credential and host detection; the grouping floor c15 as a property (equal message and location give an equal group) and c17 and c18; coverage gaps and orphans; redaction; paging (each item on exactly one page, every page ≤ 8 KB) |
| `test/boundary.spec.ts` | static | No import that resolves under the kit `cli/`. No `child_process`, `vm`, `worker_threads`, or dynamic `import()` of a non-literal. `.harness` appears only in AD05. `src/domain` imports nothing from Nest, `node:fs` or adapters. |
| `test/fixtures/` | data | A Playwright project, a Bruno collection, Allure results, Bruno JSON and JUnit, and a GitHub artifact zip. The parsers read only keys present in these fixtures (uncertainty factor 2). |
| `test/e2e/*.e2e-spec.ts` | MCP client on stdio | Every tool, refusal and fault code. The fixture project without `.harness/` (REQ-007 c3). No file written before accept, using a git-status-like snapshot of the fixture (REQ-003 c4, c6). The first line names the root (ADR-007). Root sources `env`, `client-roots` (the test client answers `roots/list`) and `cwd` (ADR-010). |
| `test/perf.e2e-spec.ts` | performance | 500 cases and 5,000 results: tools at most 10 s, `check` at most 15 s, on the CI runner. |
| `test/serve.e2e-spec.ts` | HTTP | Loopback bind only, Host and Origin rejection, `/text/<view>` matches the tool summary. |
| `cli/test/install.sh` (K02) | kit (Node 22) | No `qa-studio` entry in a project `mcp.json`. No `tools/qa-studio` in the installed tree or in `npm pack --dry-run`. |

CI: `.github/workflows/harness-invariants.yml` builds and tests `tools/{spec-drift,jev-gate,knowledge}` (lines 51-68).
Adding `qa-studio` to that matrix is outside the intent's Mapped files (D-4).

---

## 13. Mapped files (narrowed) and decisions needed

**Mapped files (narrowed from intent):**
- `tools/qa-studio/**`: `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `.nvmrc`, `.gitignore`, `biome.json`,
  `tsconfig.json`, `vite.config.ts`, `scripts/build-server.mjs`, `bin/qa-studio.mjs`, `bin/mcp-stdio` (stdio launcher for
  GUI hosts, added 2026-12-08), `src/**`, `ui/**`, `test/**`,
  `README.md`. The throwaway `spike/` is created and then deleted in wave 0.
- `cli/mcp/mcp.json`, plus the generated `.agents/mcp/mcp.json`, `.agents/mcp/mcp.opencode.json`, `opencode.json`,
  `.agents/mcp/mcp.codex.toml` and `.codex/config.toml` (only through `asdd kit self` or `sync-runtime-mcp.cjs`).
- `cli/mcp/README.md`, `README.md` (tools row), `cli/test/install.sh`.
- Slice records: `.harness/specs/qa-studio/**` (including `adr/` and `spike-report.md`), the features file, sessions.

**Decisions needed (Tech Lead / PO):**

| ID | Decision | Owner | Recommendation |
|---|---|---|---|
| D-1 | Fold the OI-2 and OI-4a text of §14 into `requirements.md` (REQ-004 c17, c18; REQ-008 c5) before Task Planning freezes `tasks.md`. This is the spec's own obligation. | Spec agent, then Tech Lead | Apply as written; it is a checkpoint revision like 1.2.2, with no renumbering. |
| D-2 | If S4 Mode A fails on a host, whether to allow Mode B there (the host writes first; QA Studio diffs against a snapshot and restores on reject). This is the most likely outcome for the healer, which must run the edited test in place. | PO (RSK-005, OI-5) | Allow Mode B **for the healer only**, and only when the target file has no uncommitted change, so git shows and restores the exact diff. Keep Mode A required for the generator, with the brief path as its fallback. |
| D-3 | ADR-003: natural keys instead of UUIDs | Tech Lead | Accept. The spec fixes the keys (Q-2), the files are the system of record, and UUIDs would add a second identity with no reader. |
| D-4 | Widen Mapped files with `.github/workflows/harness-invariants.yml`, to add `qa-studio` to the tools matrix | PO / Tech Lead | Widen. Without it, the 15 s, 10 s and boundary tests run only locally. |
| D-5 | The ADR location: keep it in the slice (`adr/`, the current convention) or start `docs/decisions/` and fill the `structure.md` ADR index | Tech Lead | Keep it in the slice for now. Starting `docs/decisions/` changes spec-drift's ADR coverage for the kit and is a separate steering change. |
| D-6 | Add `qa-studio` to `KNOWN_TOOL_SERVERS` (`cli/src/install/phases.mjs:335`) so that npm-installed kits also retire stray entries | Tech Lead | Defer to a follow-up slice. It is not needed for REQ-007 c4, and `cli/` changes are a no-go here. |

---

## 14. Spec fold-in text (OI-2, OI-4a)

For the spec agent to add to `requirements.md`. The Design does not edit that file. The text is EARS, uses the
glossary terms, and keeps c1 and c15.

**REQ-004, two new criteria after c16 (closes OI-2):**

> - c17. When QA Studio places failed test results in failure groups, QA Studio shall give each failed test result a
>   failure signature made of its failure class, the first line of its error message after normalization, and its
>   failing location, and shall place failed test results with equal failure signatures in the same failure group.
>   Normalization masks personal data as REQ-006 c8 requires, and replaces numbers, UUIDs, hexadecimal identifiers of
>   8 or more characters, ISO timestamps and URL query strings with fixed placeholders. The failure class is derived
>   from the error message alone. The failing location is the first stack frame inside a test location for a
>   Playwright result, and the request file with the failing assertion for a Bruno result.
> - c18. If two or more failed test results have a connection failure class (connection refused, DNS failure, TLS
>   failure, navigation timeout, or an HTTP 5xx status) against the same host as named in their error messages, then
>   QA Studio shall place them in one failure group whatever their failing locations, and shall name that host in the
>   group's label.

Also change the REQ-004 Open note to: "The grouping rule is c15, c17 and c18 (Design ADR-005). The format of the flaky
flag is in design §4.3." In the Open items table, set OI-2 to **Closed**.

**REQ-008 c5, replacement text (closes OI-4a):**

> - c5. When the engineer runs `qa-studio init` in a target project, QA Studio shall report, for each item of the
>   convention set, the value it detected or that it detected none, and shall read every value statically without
>   running project code. The convention set is: the Playwright config file, its test directory, its test file suffix,
>   its test ID attribute, its base URL, its tag style (`tag` option or title tag) and its page-object folder; the
>   Bruno collection root, its environment names and its base-URL variable name; the Allure results directory and the
>   Bruno report paths; and the names of the GitHub Actions artifacts that upload them.

In the REQ-008 Open note, mark the convention set as decided (design ADR-009). Mark the other two points as decided too:
"`init` on an existing store folder adds only absent keys and reports values that differ from detection", and "`init`
creates the store folder even when no framework is detected". In the Open items table, set OI-4a to **Closed**.
