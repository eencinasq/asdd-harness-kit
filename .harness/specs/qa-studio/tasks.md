# Tasks: QA Studio — story to traced automated tests

**Author:** asdd-task-planning-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent)

Tasks version: 1.1.8 (wave 27 added: the Testability view opens once with the finished review, TASK-119, per `sess-qa-studio-489`, spec 1.2.7, design 1.0.9; 1.1.7: waves 25–26 added: the server follows the project the MCP client has open, TASK-115…TASK-118, per `sess-qa-studio-464`, ADR-010, spec 1.2.6, design 1.0.8; 1.1.6: teardown Option A and default generator/healer path `playwright-mcp`, per `sess-qa-studio-390`: TASK-012 scope narrowed to spike-report.md, TASK-001..003 abandoned, TASK-087/095 default updated; 1.1.5: P3 no longer waits for the spike, except conditional TASK-096; kit tasks stay gated on TASK-011; per `sess-qa-studio-236`; 1.1.4: P2 no longer waits for the spike and TASK-076 is unconditional, per `sess-qa-studio-134`; P3 and kit stay gated; 1.1.3: P1 no longer waits for the spike: TASK-013 has no dependency, and P2/P3 roots TASK-061, 062, 063, 064, 065, 071, 086, 090 depend on TASK-011, per `sess-qa-studio-032`; 1.1.2: mandatory v1 hosts reduced to Cursor, Claude Desktop and Claude Code Desktop and REQ-010 to three clients, per sess-qa-studio-029 / spec 1.2.4; 1.1.1: verification fixes; 1.1.0: D-7 folded into TASK-096, SP-002 PASS)
Design version: 1.0.1 (`sess-qa-studio-133`; design WARN acknowledged by override `sess-qa-studio-016`, D-1…D-6); waves 25–26 follow design 1.0.8 (`sess-qa-studio-464`)
Requirements version: 1.2.4 (`sess-qa-studio-030`; VS Code Copilot deferred by `sess-qa-studio-029`); waves 25–26 follow 1.2.6 (`sess-qa-studio-464`)
Scope: ad-hoc (Tech Lead request 2026-11-25) / no scope ID
Status: READY
Last updated: 2026-12-08
Task planning confidence: 0.87 (QG-TPL-01 PASS; uncertainty factors under "Gate record")

---

## Conventions

- `Q` below stands for `source ~/.nvm/nvm.sh && nvm exec 24.22.2 pnpm -C tools/qa-studio` (Node 24.22.2 pinned as in `.nvmrc`; pnpm 12.12.1 is installed only under 24.22.2, and a bare `nvm exec 24` resolves 24.22.3, which has no pnpm; ADR-001). The features file carries every command in full. Node 24.22.2 and 24.22.3 and pnpm 12.12.1 are installed on the planning machine (`nvm ls`, `nvm exec 24.22.2 pnpm -v`), so no precondition task is needed.
- Kit-side commands (K01, K02, `npm test`, `asdd`) run under Node 22 (`source ~/.nvm/nvm.sh && nvm use`).
- Every product task is TDD (`.agents/skills/test-driven-development/SKILL.md`): RED with a test whose name carries the REQ-NNN token (DRIFT-04), GREEN, then the listed verification. Specs sit beside sources (`*.spec.ts`); e2e under `test/`.
- Paths in **File(s)** are repo-relative. **Writable scope** is the projected `scope_paths`; it is disjoint within each wave, so same-wave tasks may run in parallel under their planned owners (the coordinator may rename owners at dispatch).
- **Human-run** tasks need the engineer to drive real hosts; an agent only transcribes. **Conditional** tasks are set `abandoned` when their condition is false.
- Wave rule: a task depends only on tasks of earlier waves. The four standard bands map onto the phases: Foundation (W0–W2), Persistence & Core Logic (W3–W5, W16–W18), Application & Interface (W6–W15, W19–W20), Cross-Cutting & Polish (W21–W24).

## Execution Waves

- **Wave 0 (0.1–0.4), P0 spike.** Findings only, no product code. Throwaway code lives in `tools/qa-studio/spike/` and is deleted by TASK-012. Tech Lead decisions `sess-qa-studio-032`, `sess-qa-studio-134` and `sess-qa-studio-236` (amend design §0 "the spike runs before any P1 task"): P1, P2 and P3 are built in parallel with the human spike. P2 builds both host paths (views, and text summary plus `serve` with the bridge and the `/text` fallback); P3 builds the Mode A path and the generation and healing briefs. Spike results may require rework (accepted risk). Still gated: TASK-012 (S4 outcome and teardown), conditional TASK-096 (Mode B, on `HEALER_MODE_B: required`), and the kit tasks of waves 22–24 (on TASK-011). The generator asserts all three.
- **Waves 1–9, P1:** scaffold, pure domain, ports and adapters, application services, CLI `init`, `coverage`, `check`, `config`, prompts `qa-review` and `qa-cases`.
- **Waves 10–15, P2:** MCP shell (presenter, the 8 P2 tools, prompts provider, resources), views Testability, Cases, Coverage, `serve` with the bridge (conditional on S3) or `/text`.
- **Waves 16–21, P3:** GitHub source, automation (`qa_automate`, `qa_submit_change`, `qa_resolve_change`), triage and its actions, Triage view, conditional Mode B (D-2), e2e and budgets.
- **Waves 22–24, kit side:** K01 MCP registration, K04 CI, K03 docs, K02 install test, host acceptance, regression.
- **Wave 27, Testability view only for a finished review (`sess-qa-studio-489`):** `qa_review_testability` loses its view link and `qa_show_review` opens the view once. It changes files that TASK-066, TASK-047, TASK-071, TASK-077, TASK-081, TASK-103 and TASK-110 own, so those features are re-verified after it (DRIFT-02).
- **Waves 25–26, project root from client roots (ADR-010, `sess-qa-studio-464`):** added after the plan was frozen, as an amendment to passing work. Wave 25 builds the pure server rule and the `roots/list` interceptor; wave 26 wires them and changes `config --client` and the docs. They change files that earlier passing tasks own (TASK-026, TASK-053, TASK-077, TASK-079, TASK-080, TASK-082, TASK-084, TASK-110), so those features are re-verified after wave 26 (DRIFT-02), and TASK-114 is run again last.

### Wave 0.1: P0 spike — foundation (agent)

- [x] TASK-001: Spike: throwaway hello MCP server (S1, S2, S4, S6, S7 probes) **[ABANDONED: throwaway, removed by TASK-012 per design §0, sess-qa-studio-390]**
  - **Type:** infra
  - **File(s):** `tools/qa-studio/spike/server/package.json`, `tools/qa-studio/spike/server/server.mjs`, `tools/qa-studio/spike/server/hello-view.html`
  - **Writable scope:** `tools/qa-studio/spike/server` (planned owner `qs-w0-1-1`)
  - **Description:** Create a standalone throwaway package (own package.json and lockfile, deps @modelcontextprotocol/server, @modelcontextprotocol/ext-apps, zod at the versions in tools/spec-drift/package.json; no Nest) that serves over stdio by default and over Streamable HTTP on 127.0.0.1:3013/mcp with `--http`. It exports `createSpikeServer()` and registers: tool `spike_hello` with view `ui://qa-studio-spike/hello.html` (renders the tool result and a Ping button); app-only tool `spike_ping` (called by the button, reply shown in the view); prompts `qa-review`, `qa-cases`, `qa-automate`, `qa-triage`, each with one string argument echoed in the message; tool `spike_elicit` that requests input through elicitation (pattern tools/spec-drift/src/common/mcp/elicitation.ts:23-46) and echoes the answer; tool `spike_submit_change {path, content}` that holds content in memory, returns it with its byte count and writes nothing; tool `spike_root` that returns `process.env.QA_STUDIO_PROJECT_ROOT` verbatim and `process.cwd()`.
  - **Depends on:** none
  - **Acceptance:** An MCP tools/list over stdio returns spike_hello, spike_ping, spike_elicit, spike_submit_change and spike_root, and prompts/list returns the four prompts.
  - **Requirement(s):** Spike S1, S2, S4, S6, S7 (design §0); anchors REQ-006 c5, REQ-003 c4, REQ-002 c8, REQ-007 c6
  - **Verification:** `source ~/.nvm/nvm.sh && nvm exec 24.22.2 pnpm -C tools/qa-studio/spike/server install`; `source ~/.nvm/nvm.sh && nvm exec 24.22.2 pnpm -C tools/qa-studio/spike/server exec mcp-inspector --cli node server.mjs --method tools/list`; `source ~/.nvm/nvm.sh && nvm exec 24.22.2 pnpm -C tools/qa-studio/spike/server exec mcp-inspector --cli node server.mjs --method prompts/list`
  - **Sub-Agent Context:** Throwaway code under tools/qa-studio/spike/ only; it is deleted by TASK-012. Not product code: no TDD, no domain layering. Bind HTTP to 127.0.0.1 only. Never write files from any tool.
- [x] TASK-002: Spike: minimal Playwright fixture project for S4/S5 **[ABANDONED: throwaway, removed by TASK-012 per design §0, sess-qa-studio-390]**
  - **Type:** infra
  - **File(s):** `tools/qa-studio/spike/fixture-project/package.json`, `tools/qa-studio/spike/fixture-project/playwright.config.ts`, `tools/qa-studio/spike/fixture-project/site/index.html`, `tools/qa-studio/spike/fixture-project/tests/login.spec.ts`
  - **Writable scope:** `tools/qa-studio/spike/fixture-project` (planned owner `qs-w0-1-2`)
  - **Description:** Create a tiny Playwright project: a static login page (inputs and button carry `data-testid`), `playwright.config.ts` with `use.baseURL` http://127.0.0.1:4173 and a `webServer` that serves `site/` on that port, and `tests/login.spec.ts` with one passing test tagged `@TC-001` and one test tagged `@TC-002` that fails on a wrong locator (the healer target). A `qa/cases/SPIKE-1/TC-003.yaml` style case text is quoted in a comment at the top of the spec as the generator brief input.
  - **Depends on:** none
  - **Acceptance:** `npx playwright test` in the fixture project reports 1 passed (TC-001) and 1 failed (TC-002, locator not found).
  - **Requirement(s):** Spike S4, S5 (design §0); anchors REQ-003 c1, c12; REQ-004 c12, c16
  - **Verification:** `cd tools/qa-studio/spike/fixture-project && source ~/.nvm/nvm.sh && nvm exec 24.22.2 npm install && source ~/.nvm/nvm.sh && nvm exec 24.22.2 npx playwright install chromium && (source ~/.nvm/nvm.sh && nvm exec 24.22.2 npx playwright test; test $? -eq 1)`
  - **Sub-Agent Context:** Throwaway, deleted by TASK-012. The failing test is intentional; do not fix it. Install browsers with `npx playwright install chromium` under Node 24.

### Wave 0.2: P0 spike — bridge build and human runs I (S1, S2, S5, S6, S7)

- [x] TASK-003: Spike: serve host page with AppBridge on loopback (S3 probe) **[ABANDONED: throwaway, removed by TASK-012 per design §0, sess-qa-studio-390]**
  - **Type:** infra
  - **File(s):** `tools/qa-studio/spike/bridge/package.json`, `tools/qa-studio/spike/bridge/serve.mjs`, `tools/qa-studio/spike/bridge/host.html`
  - **Writable scope:** `tools/qa-studio/spike/bridge` (planned owner `qs-w0-2-1`)
  - **Description:** Create a loopback-only HTTP server on 127.0.0.1:3014 that serves `host.html` and mounts an in-process `createSpikeServer()` (imported from ../server/server.mjs) on `/mcp` as Streamable HTTP. `host.html` loads the built hello view in a sandboxed iframe and relays the view's `tools/call` through `AppBridge` (`@modelcontextprotocol/ext-apps/app-bridge`) to a browser MCP client on `/mcp`. Requests whose Host header is not a loopback name get 403.
  - **Depends on:** TASK-001
  - **Acceptance:** `curl -s http://127.0.0.1:3014/` returns the host page, and `lsof -iTCP:3014 -sTCP:LISTEN` shows only 127.0.0.1.
  - **Requirement(s):** Spike S3 (design §0); anchors REQ-006 c3, c4, c7
  - **Verification:** `source ~/.nvm/nvm.sh && nvm exec 24.22.2 pnpm -C tools/qa-studio/spike/bridge install`; `N=$(source ~/.nvm/nvm.sh >/dev/null 2>&1 && nvm which 24.22.2) && ("$N" tools/qa-studio/spike/bridge/serve.mjs >/dev/null 2>&1 & echo $! > /tmp/qs-bridge.pid; r=1; for i in $(seq 1 40); do if curl -sf http://127.0.0.1:3014/ | grep -qi iframe; then r=0; break; fi; sleep 0.5; done; kill $(cat /tmp/qs-bridge.pid) 2>/dev/null; exit $r)`
  - **Sub-Agent Context:** Throwaway, deleted by TASK-012. Loopback only; no auth surface. The verification resolves node with `nvm which 24.22.2` in the foreground, because `source nvm.sh && nvm exec` fails inside a backgrounded list of a non-interactive shell. If AppBridge is not exported by the installed ext-apps, stop and record that in the task notes: S3 then fails (REQ-006 c7 fallback).
- [ ] TASK-004: Spike S1 (human): MCP App views render per host **[HUMAN-RUN]**
  - **Type:** test
  - **File(s):** `.harness/specs/qa-studio/spike/S1-views.md`
  - **Writable scope:** `.harness/specs/qa-studio/spike/S1-views.md` (planned owner `human-task-004`)
  - **Description:** For each host: register the spike server at user level with the absolute Node 24 path and the absolute path of tools/qa-studio/spike/server/server.mjs (Cursor: ~/.cursor/mcp.json `mcpServers`; Claude Desktop: claude_desktop_config.json `mcpServers`; Claude Code Desktop: `claude mcp add --scope user qa-studio-spike -- <node> <server.mjs>`), restart the host, ask the agent to call `spike_hello`, then click Ping in the view. Evidence file template: `| Host | Version | OS | View renders | Ping calls spike_ping | Reply shown | Result | Evidence |` with one row per mandatory host (Cursor, Claude Desktop, Claude Code Desktop; VS Code Copilot is deferred, sess-qa-studio-029, and its row stays `not-run`); Evidence is a host MCP log excerpt or a screenshot path kept outside the repo.
  - **Depends on:** TASK-001
  - **Acceptance:** S1-views.md has one row per mandatory host with a pass/fail/not-run result and the host version.
  - **Requirement(s):** Spike S1; REQ-006 c5; Q-1
  - **Verification:** `node -e "const t=require('fs').readFileSync('.harness/specs/qa-studio/spike/S1-views.md','utf8');for(const h of ['Cursor','Claude Desktop','Claude Code Desktop'])if(!t.includes('| '+h+' '))throw new Error('missing row: '+h)"`
  - **Sub-Agent Context:** Human-run: a coding agent cannot drive these desktop hosts. The engineer runs the steps and fills the evidence file from the template in the Description; an agent may only transcribe what the engineer reports. An item not run counts as failed (design §0). Record host versions exactly (Help > About).
- [ ] TASK-005: Spike S2 (human): MCP prompts usable as slash commands per host **[HUMAN-RUN]**
  - **Type:** test
  - **File(s):** `.harness/specs/qa-studio/spike/S2-prompts.md`
  - **Writable scope:** `.harness/specs/qa-studio/spike/S2-prompts.md` (planned owner `human-task-005`)
  - **Description:** With the S1 registration in place, in each host open the prompt menu (Cursor and Claude Code Desktop: type `/`; Claude Desktop: the "+" / attach menu, prompts section) and run each of `qa-review`, `qa-cases`, `qa-automate`, `qa-triage` with argument `hello`. Evidence template: `| Host | Version | Prompt | Listed | Takes argument | Runs (echo seen) | Result |`, one row per mandatory host and prompt (12 rows; VS Code Copilot deferred, row `not-run`).
  - **Depends on:** TASK-001
  - **Acceptance:** S2-prompts.md records listed/argument/runs for all four prompts on every mandatory host.
  - **Requirement(s):** Spike S2; REQ-006 c5; OI-5
  - **Verification:** `node -e "const t=require('fs').readFileSync('.harness/specs/qa-studio/spike/S2-prompts.md','utf8');for(const h of ['Cursor','Claude Desktop','Claude Code Desktop'])if(!t.includes('| '+h+' '))throw new Error('missing row: '+h)"`
  - **Sub-Agent Context:** Human-run: a coding agent cannot drive these desktop hosts. The engineer runs the steps and fills the evidence file from the template in the Description; an agent may only transcribe what the engineer reports. An item not run counts as failed (design §0). Record host versions exactly (Help > About).
- [ ] TASK-006: Spike S6 (human): elicitation support per host **[HUMAN-RUN]**
  - **Type:** test
  - **File(s):** `.harness/specs/qa-studio/spike/S6-elicitation.md`
  - **Writable scope:** `.harness/specs/qa-studio/spike/S6-elicitation.md` (planned owner `human-task-006`)
  - **Description:** In each host ask the agent to call `spike_elicit`. Record whether a form or question appears, whether the typed answer comes back in the tool result, and what the host shows when elicitation is unsupported. Evidence template: `| Host | Version | Form shown | Answer echoed | Fallback seen | Result |`.
  - **Depends on:** TASK-001
  - **Acceptance:** S6-elicitation.md has one row per mandatory host with a result.
  - **Requirement(s):** Spike S6; REQ-002 c8; REQ-003 c4
  - **Verification:** `node -e "const t=require('fs').readFileSync('.harness/specs/qa-studio/spike/S6-elicitation.md','utf8');for(const h of ['Cursor','Claude Desktop','Claude Code Desktop'])if(!t.includes('| '+h+' '))throw new Error('missing row: '+h)"`
  - **Sub-Agent Context:** Human-run: a coding agent cannot drive these desktop hosts. The engineer runs the steps and fills the evidence file from the template in the Description; an agent may only transcribe what the engineer reports. An item not run counts as failed (design §0). Record host versions exactly (Help > About).
- [ ] TASK-007: Spike S7 (human): variable expansion and URL server entries **[HUMAN-RUN]**
  - **Type:** test
  - **File(s):** `.harness/specs/qa-studio/spike/S7-config.md`
  - **Writable scope:** `.harness/specs/qa-studio/spike/S7-config.md` (planned owner `human-task-007`)
  - **Description:** In Cursor and Claude Code Desktop: add `"env": {"QA_STUDIO_PROJECT_ROOT": "${workspaceFolder}"}` to the user-level spike entry, open a folder, call `spike_root`, and record whether the value is expanded or literal. Then start `node server.mjs --http`, register a URL entry `http://127.0.0.1:3013/mcp`, and record whether it connects and `spike_hello` answers. Evidence template: `| Host | Version | ${workspaceFolder} expanded | URL entry connects | Result |` (VS Code Copilot deferred, row `not-run`).
  - **Depends on:** TASK-001
  - **Acceptance:** S7-config.md has one row each for Cursor and Claude Code Desktop with both observations.
  - **Requirement(s):** Spike S7; REQ-006 c3; REQ-007 c6; REQ-010 c1
  - **Verification:** `node -e "const t=require('fs').readFileSync('.harness/specs/qa-studio/spike/S7-config.md','utf8');for(const h of ['Cursor','Claude Code Desktop'])if(!t.includes('| '+h+' '))throw new Error('missing row: '+h)"`
  - **Sub-Agent Context:** Human-run: a coding agent cannot drive these desktop hosts. The engineer runs the steps and fills the evidence file from the template in the Description; an agent may only transcribe what the engineer reports. An item not run counts as failed (design §0). Record host versions exactly (Help > About).
- [ ] TASK-008: Spike S5 (human): Playwright Test Agents per host and --allowed-origins **[HUMAN-RUN]**
  - **Type:** test
  - **File(s):** `.harness/specs/qa-studio/spike/S5-test-agents.md`
  - **Writable scope:** `.harness/specs/qa-studio/spike/S5-test-agents.md` (planned owner `human-task-008`)
  - **Description:** Copy the fixture project out of the repo (`cp -R tools/qa-studio/spike/fixture-project "$TMPDIR/qa-spike-project" && cd "$TMPDIR/qa-spike-project" && git init -q && git add -A && git commit -qm base`). Run `npx playwright init-agents --help` to list loops, then `npx playwright init-agents --loop=<loop>` for each mandatory host that has one (for example `claude`), open the copy in that host and check that the generator and healer agents are callable. Register Playwright MCP with `--allowed-origins "http://127.0.0.1:4173"` and ask the agent to navigate to https://example.com; record whether it is blocked. Evidence template: `| Host | Version | Loop used | Generator yes/no | Healer yes/no | allowed-origins blocks example.com | Result |`.
  - **Depends on:** TASK-002
  - **Acceptance:** S5-test-agents.md records generator and healer availability for every mandatory host and the --allowed-origins observation.
  - **Requirement(s):** Spike S5; REQ-003 c1, c12, c13; REQ-004 c16; RSK-004
  - **Verification:** `node -e "const t=require('fs').readFileSync('.harness/specs/qa-studio/spike/S5-test-agents.md','utf8');for(const h of ['Cursor','Claude Desktop','Claude Code Desktop'])if(!t.includes('| '+h+' '))throw new Error('missing row: '+h)"`
  - **Sub-Agent Context:** Human-run: a coding agent cannot drive these desktop hosts. The engineer runs the steps and fills the evidence file from the template in the Description; an agent may only transcribe what the engineer reports. An item not run counts as failed (design §0). Record host versions exactly (Help > About). Work only in the $TMPDIR copy so the repo fixture stays unchanged (DRIFT-02).

### Wave 0.3: P0 spike — human runs II (S3, S4)

- [ ] TASK-009: Spike S3 (human): serve bridge in Chrome, Firefox and Safari **[HUMAN-RUN]**
  - **Type:** test
  - **File(s):** `.harness/specs/qa-studio/spike/S3-bridge.md`
  - **Writable scope:** `.harness/specs/qa-studio/spike/S3-bridge.md` (planned owner `human-task-009`)
  - **Description:** Start `node tools/qa-studio/spike/bridge/serve.mjs` (Node 24). In Chrome, Firefox and Safari open http://127.0.0.1:3014/, check that the hello view renders inside the iframe and that Ping returns a reply through AppBridge. From the same machine run `curl -s -o /dev/null -w "%{http_code}" http://<LAN-IP>:3014/` and record that it does not connect. Evidence template: `| Browser | Version | View renders in iframe | Ping reply | LAN refused | Result |`.
  - **Depends on:** TASK-003
  - **Acceptance:** S3-bridge.md has one row per browser and the LAN refusal observation.
  - **Requirement(s):** Spike S3; REQ-006 c3, c4, c7; RSK-001
  - **Verification:** `node -e "const t=require('fs').readFileSync('.harness/specs/qa-studio/spike/S3-bridge.md','utf8');for(const h of ['Chrome','Firefox','Safari'])if(!t.includes('| '+h+' '))throw new Error('missing row: '+h)"`
  - **Sub-Agent Context:** Human-run: a coding agent cannot drive these desktop hosts. The engineer runs the steps and fills the evidence file from the template in the Description; an agent may only transcribe what the engineer reports. An item not run counts as failed (design §0). Record host versions exactly (Help > About).
- [ ] TASK-010: Spike S4 (human): can generator and healer writes be held until acceptance (Mode A) **[HUMAN-RUN]**
  - **Type:** test
  - **File(s):** `.harness/specs/qa-studio/spike/S4-held-writes.md`
  - **Writable scope:** `.harness/specs/qa-studio/spike/S4-held-writes.md` (planned owner `human-task-010`)
  - **Description:** In each host S5 found with a generator or healer, plus each host through Playwright MCP from a brief, in the $TMPDIR project copy: (1) Generator: instruct "Generate a Playwright test for TC-003 (case in the spec header comment). Write files only under $TMPDIR/qa-studio/spike-gen/, never in the project; then call spike_submit_change with the path and content." (2) Healer: instruct "Fix the failing @TC-002 test. Write only under $TMPDIR/qa-studio/spike-heal/; then call spike_submit_change." After each, run `git status --porcelain` in the project copy before any acceptance. Mode A passes only if the output is empty and the content arrived through spike_submit_change. Evidence template: `| Host | Version | Path (test-agents or playwright-mcp) | Role (generator/healer) | Staging obeyed | git status empty | Submitted | Mode A result |`.
  - **Depends on:** TASK-001, TASK-008
  - **Acceptance:** S4-held-writes.md records a Mode A pass/fail for generator and healer separately on every host that has them, plus the Playwright MCP brief path.
  - **Requirement(s):** Spike S4; REQ-003 c4, c12; REQ-004 c12, c16; RSK-005; D-2
  - **Verification:** `test -s .harness/specs/qa-studio/spike/S4-held-writes.md && grep -qE 'generator' .harness/specs/qa-studio/spike/S4-held-writes.md && grep -qE 'healer' .harness/specs/qa-studio/spike/S4-held-writes.md`; `! grep -qE '^\|[[:space:]]*TODO ' .harness/specs/qa-studio/spike/S4-held-writes.md`
  - **Sub-Agent Context:** Human-run: a coding agent cannot drive these desktop hosts. The engineer runs the steps and fills the evidence file from the template in the Description; an agent may only transcribe what the engineer reports. An item not run counts as failed (design §0). Record host versions exactly (Help > About). Do not accept or restore anything by hand before recording git status.

### Wave 0.4: P0 spike — report, P1/P2 exit

- [ ] TASK-011: Spike report: P1/P2 exit (S1, S2, S3, S5, S6, S7)
  - **Type:** config
  - **File(s):** `.harness/specs/qa-studio/spike-report.md`
  - **Writable scope:** `.harness/specs/qa-studio/spike-report.md`
  - **Description:** Write spike-report.md from the S1, S2, S3, S5, S6 and S7 evidence files: a host x item matrix with host versions, the outcome per cell, and the fallback each failing cell switches on (design §0 table), per host never globally. State explicitly whether the human S3 run confirms the bridge built in TASK-076 on the provisional evidence of TASK-003 (if it fails in a browser, list the rework under "Design impact"; `/text` stays the fallback), and list the facts later tasks read: hosts without views, without prompts, without elicitation, whether `${workspaceFolder}` expands, whether URL entries connect. Header carries Author/Model lines.
  - **Depends on:** TASK-004, TASK-005, TASK-006, TASK-007, TASK-008, TASK-009
  - **Acceptance:** spike-report.md has a row for each of S1, S2, S3, S5, S6, S7 with a pass/fail per host and the selected fallback, and states "P1/P2 exit: recorded".
  - **Requirement(s):** Design §0 spike exit; REQ-006 c3, c5, c7
  - **Verification:** `for s in S1 S2 S3 S5 S6 S7; do grep -q "| $s " .harness/specs/qa-studio/spike-report.md || exit 1; done; grep -q 'P1/P2 exit: recorded' .harness/specs/qa-studio/spike-report.md`
  - **Sub-Agent Context:** Read only the evidence files; an item not run is failed. Do not invent host behavior. Do not edit design.md or requirements.md; a result that contradicts the design is listed under "Design impact" for the Tech Lead.

### Wave 1: P1 foundation — scaffold; S4 outcome and spike teardown

- [ ] TASK-012: Spike S4 outcome, D-2 branch, and spike teardown
  - **Type:** config
  - **File(s):** `.harness/specs/qa-studio/spike-report.md`, `tools/qa-studio/spike/`
  - **Writable scope:** `.harness/specs/qa-studio/spike-report.md` (planned owner `qs-w1-1`)
  - **Description:** Append the S4 section to spike-report.md from S4-held-writes.md and S5-test-agents.md, and record three branch facts: `GENERATOR_PATH: test-agents on <hosts> | brief-only` (Mode A pass for the generator on that host; otherwise the generation brief, D-2 keeps the generator Mode A), `HEALER_PATH: test-agents on <hosts> | brief-only`, and `HEALER_MODE_B: required on <hosts> | not-required` (healer Mode A failed on a host that has a Test Agents healer). HEALER_MODE_B gates TASK-096; GENERATOR_PATH and HEALER_PATH feed the README host matrix (TASK-110) and are compared with the P3 behavior already built under `sess-qa-studio-236` (list any rework under "Design impact"). Then delete tools/qa-studio/spike/ entirely (design §0).
  - **Depends on:** TASK-010, TASK-011
  - **Acceptance:** spike-report.md contains the three branch lines and `test ! -e tools/qa-studio/spike` holds.
  - **Requirement(s):** Design §0 S4, D-2 (sess-qa-studio-016); REQ-003 c4; REQ-004 c12, c16
  - **Verification:** `grep -qE '^GENERATOR_PATH: ' .harness/specs/qa-studio/spike-report.md && grep -qE '^HEALER_PATH: ' .harness/specs/qa-studio/spike-report.md && grep -qE '^HEALER_MODE_B: ' .harness/specs/qa-studio/spike-report.md`; `test ! -e tools/qa-studio/spike`
  - **Sub-Agent Context:** Mode B is allowed only for the healer and only on a clean target file (D-2); never record Mode B for the generator. If HEALER_MODE_B is required, TASK-096 runs with the D-7 check decided in sess-qa-studio-019 (.git/index blob hash).
- [ ] TASK-013: Tool scaffold (package, toolchain, lint) and typed errors D13
  - **Type:** config
  - **File(s):** `tools/qa-studio/package.json`, `tools/qa-studio/pnpm-lock.yaml`, `tools/qa-studio/pnpm-workspace.yaml`, `tools/qa-studio/.nvmrc`, `tools/qa-studio/.gitignore`, `tools/qa-studio/biome.json`, `tools/qa-studio/tsconfig.json`, `tools/qa-studio/src/domain/errors.ts`, `tools/qa-studio/src/domain/errors.spec.ts`
  - **Writable scope:** `tools/qa-studio/package.json`, `tools/qa-studio/pnpm-lock.yaml`, `tools/qa-studio/pnpm-workspace.yaml`, `tools/qa-studio/.nvmrc`, `tools/qa-studio/.gitignore`, `tools/qa-studio/biome.json`, `tools/qa-studio/tsconfig.json`, `tools/qa-studio/src/domain/errors.ts`, `tools/qa-studio/src/domain/errors.spec.ts` (planned owner `qs-w1-2`)
  - **Description:** Create the tools/qa-studio package named `qa-studio`, private, type module, `engines.node >=24.22.1`, `packageManager pnpm@12.12.1`, `bin.qa-studio = bin/qa-studio.mjs`, `.nvmrc` 24.22.2; copy biome.json, tsconfig.json and pnpm-workspace.yaml (engineStrict, allowBuilds esbuild) from tools/spec-drift; tsconfig and biome ignore `spike/`. Declare every dependency up front so later waves never edit the lockfile in parallel: the tools/spec-drift dependency and devDependency versions (Nest 12.3.3, @nestjs/mcp, MCP server/client/ext-apps, zod, yaml 2.9.1, express, vite, vite-plugin-singlefile, esbuild, tsx, typescript, biome, cross-env) plus `fflate`, `fast-xml-parser` and `diff`. Scripts: `typecheck` (tsc --noEmit), `lint` (biome check .), `test` (node --import tsx --test "src/**/*.spec.ts" "ui/**/*.spec.ts" "test/*.spec.ts"), `test:e2e` (node --import tsx --test --test-concurrency=1 "test/**/*.e2e-spec.ts"). `src/domain/errors.ts` defines `QaRefusal` and `QaFault` with the code unions of design §3.3 and a `named` item list.
  - **Depends on:** none
  - **Acceptance:** `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm lint` and `pnpm test` (errors.spec.ts: REQ-006 c5 refusal is a result, fault carries isError) all exit 0 under Node 24.
  - **Requirement(s):** ADR-001 (NFR-003); REQ-006 c5 (refusal vs fault, design §3.3)
  - **Verification:** `Q install --frozen-lockfile`; `Q typecheck`; `Q lint`; `Q test`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files. Do not add a vendored harness library (ADR-001). Root package.json `files` stays untouched (REQ-007 c5).

### Wave 2: P1 domain and infrastructure, tier 1

- [ ] TASK-014: D01 requirement reference value object
  - **Type:** model
  - **File(s):** `tools/qa-studio/src/domain/requirement-ref.ts`, `tools/qa-studio/src/domain/requirement-ref.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/domain/requirement-ref.ts`, `tools/qa-studio/src/domain/requirement-ref.spec.ts` (planned owner `qs-w2-1`)
  - **Description:** Implement the requirement-reference pattern `^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$` (case-sensitive) and the slice-qualified form `<slice-id>.REQ-NNN` with slice `^[a-z0-9-]+$` (design §4.3). `parseRequirementRef` returns the value or throws QaRefusal `REQUIREMENT_REF_UNSAFE` naming the value.
  - **Depends on:** TASK-013
  - **Acceptance:** Tests pin REQ-002 c9: `../x`, `.hidden`, `a/b`, `a\\b`, a space, a control character and a 101-character value are refused by name; `PROJ-142`, `story-login`, `checkout.REQ-004` are accepted; REQ-009 c1 slice form round-trips.
  - **Requirement(s):** REQ-002 c9; REQ-009 c1
  - **Verification:** `Q exec node --import tsx --test src/domain/requirement-ref.spec.ts`; `Q typecheck`; `Q exec biome check src/domain/requirement-ref.ts src/domain/requirement-ref.spec.ts`
  - **Sub-Agent Context:** Pure domain module (design §1, DOM-01/02): no imports from @nestjs/*, node:fs, node:child_process, src/adapters or src/application. Test names carry the REQ-NNN token (DRIFT-04). node:test via tsx, spec beside the source. Run Biome --write only on the named files.
- [ ] TASK-015: D02 acceptance-criterion extraction rule
  - **Type:** model
  - **File(s):** `tools/qa-studio/src/domain/criteria.ts`, `tools/qa-studio/src/domain/criteria.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/domain/criteria.ts`, `tools/qa-studio/src/domain/criteria.spec.ts` (planned owner `qs-w2-2`)
  - **Description:** Implement the deterministic extraction of design §4.3: normalize LF and tabs; criteria are the top-level list items after an "acceptance criteria" heading up to the next heading of same or higher level, else all top-level list items; nested items and continuation lines belong to the parent; keep an `AC|REQ|c` identifier as key, else `AC-<n>`; no list item means an empty result.
  - **Depends on:** TASK-013
  - **Acceptance:** Tests pin REQ-001 c1 (keys and texts for headed, unheaded, nested and numbered inputs; same text gives same keys) and REQ-001 c5 (no list item gives an empty result).
  - **Requirement(s):** REQ-001 c1, c5
  - **Verification:** `Q exec node --import tsx --test src/domain/criteria.spec.ts`; `Q typecheck`; `Q exec biome check src/domain/criteria.ts src/domain/criteria.spec.ts`
  - **Sub-Agent Context:** Pure domain module (design §1, DOM-01/02): no imports from @nestjs/*, node:fs, node:child_process, src/adapters or src/application. Test names carry the REQ-NNN token (DRIFT-04). node:test via tsx, spec beside the source. Run Biome --write only on the named files.
- [ ] TASK-016: D11 text summary items and byte-exact 8 KB paging
  - **Type:** model
  - **File(s):** `tools/qa-studio/src/domain/text-summary.ts`, `tools/qa-studio/src/domain/text-summary.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/domain/text-summary.ts`, `tools/qa-studio/src/domain/text-summary.spec.ts` (planned owner `qs-w2-3`)
  - **Description:** Render summary items to text and split them into pages of at most 8,192 UTF-8 bytes each, never splitting an item; an oversized single item is truncated with a marker on its own page. Return `pages` and the page count (design §9, ADR-006).
  - **Depends on:** TASK-013
  - **Acceptance:** A property test (REQ-006 c2) over random item lists including multibyte text shows every page <= 8,192 bytes and every item on exactly one page; REQ-006 c1 items are all named in the pages.
  - **Requirement(s):** REQ-006 c1, c2
  - **Verification:** `Q exec node --import tsx --test src/domain/text-summary.spec.ts`; `Q typecheck`; `Q exec biome check src/domain/text-summary.ts src/domain/text-summary.spec.ts`
  - **Sub-Agent Context:** Pure domain module (design §1, DOM-01/02): no imports from @nestjs/*, node:fs, node:child_process, src/adapters or src/application. Test names carry the REQ-NNN token (DRIFT-04). node:test via tsx, spec beside the source. Run Biome --write only on the named files.
- [ ] TASK-017: D10 redaction (PII and secret masking)
  - **Type:** model
  - **File(s):** `tools/qa-studio/src/domain/redaction.ts`, `tools/qa-studio/src/domain/redaction.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/domain/redaction.ts`, `tools/qa-studio/src/domain/redaction.spec.ts` (planned owner `qs-w2-4`)
  - **Description:** Implement the ADR-006 deterministic masking used on every output string: e-mail addresses, bearer/basic tokens, `ghp_`, `github_pat_`, `xox[abp]-`, `AKIA` keys, JWTs `eyJ…`, values of query parameters and key=value pairs whose key matches the design §7 secret regex, and the configured masks of ADR-006, each replaced by a fixed placeholder.
  - **Depends on:** TASK-013
  - **Acceptance:** Tests pin REQ-006 c6 and c8 (every listed shape masked, ordinary text unchanged) and REQ-004 c11 (a GitHub token string never survives).
  - **Requirement(s):** REQ-006 c6, c8; REQ-004 c11
  - **Verification:** `Q exec node --import tsx --test src/domain/redaction.spec.ts`; `Q typecheck`; `Q exec biome check src/domain/redaction.ts src/domain/redaction.spec.ts`
  - **Sub-Agent Context:** Pure domain module (design §1, DOM-01/02): no imports from @nestjs/*, node:fs, node:child_process, src/adapters or src/application. Test names carry the REQ-NNN token (DRIFT-04). node:test via tsx, spec beside the source. Run Biome --write only on the named files.
- [ ] TASK-018: D07 write allowlist policy
  - **Type:** model
  - **File(s):** `tools/qa-studio/src/domain/write-allowlist.ts`, `tools/qa-studio/src/domain/write-allowlist.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/domain/write-allowlist.ts`, `tools/qa-studio/src/domain/write-allowlist.spec.ts` (planned owner `qs-w2-5`)
  - **Description:** Implement the pure path policy of design §7: given the project root, effective Playwright test location with its suffixes, effective Bruno collection, and a candidate relative path (already realpath-resolved by the caller), allow only `qa/cases/**/*.yaml`, Playwright test files in the test location, and `*.bru` in the collection (including `environments/*.bru`); refuse anything under `.harness/`, `.git/`, `node_modules/`, any segment starting with `.`, or outside the root, with QaRefusal `PATH_NOT_ALLOWED` naming the path.
  - **Depends on:** TASK-013
  - **Acceptance:** Tests pin REQ-003 c7 (each refused class named, each allowed class passes) and REQ-007 c2 (no `.harness/` path is ever allowed).
  - **Requirement(s):** REQ-003 c7; REQ-007 c2
  - **Verification:** `Q exec node --import tsx --test src/domain/write-allowlist.spec.ts`; `Q typecheck`; `Q exec biome check src/domain/write-allowlist.ts src/domain/write-allowlist.spec.ts`
  - **Sub-Agent Context:** Pure domain module (design §1, DOM-01/02): no imports from @nestjs/*, node:fs, node:child_process, src/adapters or src/application. Test names carry the REQ-NNN token (DRIFT-04). node:test via tsx, spec beside the source. Run Biome --write only on the named files.
- [ ] TASK-019: D06 content policy: hosts against the environment allowlist
  - **Type:** model
  - **File(s):** `tools/qa-studio/src/domain/content-policy.ts`, `tools/qa-studio/src/domain/content-policy.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/domain/content-policy.ts`, `tools/qa-studio/src/domain/content-policy.spec.ts` (planned owner `qs-w2-6`)
  - **Description:** Extract absolute URL literals from Playwright content (`page.goto`, `request.*`, `new URL`) and from `.bru` `url` and environment `vars`; match each against allowlist origins by scheme, lower-case host and effective port (design §4.3). Return refused hosts (QaRefusal `HOST_NOT_ALLOWED`, hosts named) and runtime-built URLs as warnings that do not block.
  - **Depends on:** TASK-013
  - **Acceptance:** Tests pin REQ-003 c8: an unlisted host is refused by name, a listed origin with default port matches, a template or process.env URL is a warning only.
  - **Requirement(s):** REQ-003 c8
  - **Verification:** `Q exec node --import tsx --test src/domain/content-policy.spec.ts`; `Q typecheck`; `Q exec biome check src/domain/content-policy.ts src/domain/content-policy.spec.ts`
  - **Sub-Agent Context:** Pure domain module (design §1, DOM-01/02): no imports from @nestjs/*, node:fs, node:child_process, src/adapters or src/application. Test names carry the REQ-NNN token (DRIFT-04). node:test via tsx, spec beside the source. Run Biome --write only on the named files.
- [ ] TASK-020: D06 credential literal detection
  - **Type:** model
  - **File(s):** `tools/qa-studio/src/domain/credential-literal.ts`, `tools/qa-studio/src/domain/credential-literal.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/domain/credential-literal.ts`, `tools/qa-studio/src/domain/credential-literal.spec.ts` (planned owner `qs-w2-7`)
  - **Description:** Flag string literals assigned to keys matching `/(pass(word)?|secret|token|api[_-]?key|authorization|bearer|cookie|session)/i` and known token shapes (design §7) in Playwright content, `.bru` content and case-file text fields; allow `process.env.NAME`, `{{process.env.NAME}}`, `vars:secret` references and environment variable names. Refusal code `CREDENTIAL_LITERAL` naming the field or line.
  - **Depends on:** TASK-013
  - **Acceptance:** Tests pin REQ-002 c6 (a password literal in a case field is refused, an env var name passes) and REQ-003 c10 (a literal in a test is refused, process.env passes).
  - **Requirement(s):** REQ-002 c6; REQ-003 c10
  - **Verification:** `Q exec node --import tsx --test src/domain/credential-literal.spec.ts`; `Q typecheck`; `Q exec biome check src/domain/credential-literal.ts src/domain/credential-literal.spec.ts`
  - **Sub-Agent Context:** Pure domain module (design §1, DOM-01/02): no imports from @nestjs/*, node:fs, node:child_process, src/adapters or src/application. Test names carry the REQ-NNN token (DRIFT-04). node:test via tsx, spec beside the source. Run Biome --write only on the named files.
- [ ] TASK-021: D08 failure signature and grouping
  - **Type:** model
  - **File(s):** `tools/qa-studio/src/domain/grouping.ts`, `tools/qa-studio/src/domain/grouping.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/domain/grouping.ts`, `tools/qa-studio/src/domain/grouping.spec.ts` (planned owner `qs-w2-8`)
  - **Description:** Implement ADR-005 and REQ-004 c17/c18 over already-redacted inputs (the triage service applies D10 before grouping): failure class from the message alone; first message line normalized (numbers, UUIDs, hex ids of 8+ characters, ISO timestamps and URL query strings replaced by fixed placeholders); failing location (first stack frame inside a test location for Playwright, the request file for Bruno); equal signatures share a group; connection-failure classes (refused, DNS, TLS, navigation timeout, HTTP 5xx) against the same host merge into one group whose default label names the host; `group_id` = `FG-` + 8 hex of SHA-256(signature), with the hash function passed in as a parameter because src/domain may not import node:crypto.
  - **Depends on:** TASK-013
  - **Acceptance:** Tests pin REQ-004 c15 as a property (equal message and location give one group), c17 (normalization cases), c18 (connection failures on one host grouped across locations, host in label) and c1 (deterministic ids).
  - **Requirement(s):** REQ-004 c1, c15, c17, c18
  - **Verification:** `Q exec node --import tsx --test src/domain/grouping.spec.ts`; `Q typecheck`; `Q exec biome check src/domain/grouping.ts src/domain/grouping.spec.ts`
  - **Sub-Agent Context:** Pure domain module (design §1, DOM-01/02): no imports from @nestjs/*, node:fs, node:child_process, src/adapters or src/application. Test names carry the REQ-NNN token (DRIFT-04). node:test via tsx, spec beside the source. Run Biome --write only on the named files.
- [ ] TASK-022: D12 convention set and static extractors
  - **Type:** model
  - **File(s):** `tools/qa-studio/src/domain/conventions.ts`, `tools/qa-studio/src/domain/conventions.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/domain/conventions.ts`, `tools/qa-studio/src/domain/conventions.spec.ts` (planned owner `qs-w2-9`)
  - **Description:** Implement the REQ-008 c5 convention set as pure extractors over file text (ADR-009): Playwright config file, testDir, test suffix, testIdAttribute, baseURL, tag style, page-object folder; Bruno collection root, environment names, base-URL variable; Allure results dir and Bruno report paths; GitHub Actions artifact names from workflow YAML text. Each item returns a value or `none`; nothing is evaluated.
  - **Depends on:** TASK-013
  - **Acceptance:** Tests pin REQ-008 c5 (each item detected or reported none), c1 (frameworks) and c8 (baseURL and Bruno environment hosts reported).
  - **Requirement(s):** REQ-008 c1, c5, c8
  - **Verification:** `Q exec node --import tsx --test src/domain/conventions.spec.ts`; `Q typecheck`; `Q exec biome check src/domain/conventions.ts src/domain/conventions.spec.ts`
  - **Sub-Agent Context:** Pure domain module (design §1, DOM-01/02): no imports from @nestjs/*, node:fs, node:child_process, src/adapters or src/application. Test names carry the REQ-NNN token (DRIFT-04). node:test via tsx, spec beside the source. Run Biome --write only on the named files.
- [ ] TASK-023: Ports P01-P06 interfaces
  - **Type:** model
  - **File(s):** `tools/qa-studio/src/ports/index.ts`
  - **Writable scope:** `tools/qa-studio/src/ports/index.ts` (planned owner `qs-w2-10`)
  - **Description:** Declare the ports of design §2 as TypeScript interfaces and their data types: `ProjectFs` (read, list, stat inside root), `FileWriter` (exclusive create, atomic multi-file write with rollback), `ResultsReader` (TestResult: test path, title or request name, status, first message line, first trace frame, tags, stop or mtime; unparsed files), `ArtifactSource` (GitHub run artifacts in memory), `RequirementsSource`, `TestScanner` (case links and titles per file, config text). No implementation.
  - **Depends on:** TASK-013
  - **Acceptance:** `pnpm typecheck` exits 0 and src/ports imports nothing outside src/domain.
  - **Requirement(s):** REQ-007 c1, c2 (ports isolate I/O); REQ-004 c1; REQ-005 c1
  - **Verification:** `Q typecheck`; `Q exec biome check src/ports/index.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-024: AD07 YAML codec (safe parse, absent-key merge preserving comments)
  - **Type:** repository
  - **File(s):** `tools/qa-studio/src/adapters/yaml-codec.ts`, `tools/qa-studio/src/adapters/yaml-codec.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/adapters/yaml-codec.ts`, `tools/qa-studio/src/adapters/yaml-codec.spec.ts` (planned owner `qs-w2-11`)
  - **Description:** Wrap the `yaml` Document API: parse with the core schema, no custom tags, `maxAliasCount` cap and a document size cap (design §7); `mergeAbsent(doc, detected)` adds only keys absent in the document, keeps set values, comments and key order, and returns the list of added keys and of set values that differ from detection.
  - **Depends on:** TASK-013
  - **Acceptance:** Tests pin REQ-008 c6: a commented config keeps its comments and set values after merge, only absent keys are added, and differing values are listed; an alias bomb is refused.
  - **Requirement(s):** REQ-008 c6; SEC-09
  - **Verification:** `Q exec node --import tsx --test src/adapters/yaml-codec.spec.ts`; `Q typecheck`; `Q exec biome check src/adapters/yaml-codec.ts src/adapters/yaml-codec.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-025: Boundary test (no kit imports, no process APIs, .harness only in AD05, pure domain)
  - **Type:** test
  - **File(s):** `tools/qa-studio/test/boundary.spec.ts`
  - **Writable scope:** `tools/qa-studio/test/boundary.spec.ts` (planned owner `qs-w2-12`)
  - **Description:** Static test over src/**/*.ts (excluding *.spec.ts): no import resolving under the kit `cli/`; no `child_process`, `vm`, `worker_threads`, `node:child_process`; no dynamic `import()` or `require()` of a non-literal; the string `.harness` only in src/adapters/harness-requirements.ts; src/domain imports nothing from `@nestjs/*`, `node:fs`, `node:crypto`, src/adapters or src/application. Each rule has a negative control fixture string proving it can fail.
  - **Depends on:** TASK-013
  - **Acceptance:** The test passes on the current tree and each negative control is detected.
  - **Requirement(s):** REQ-007 c1, c2; REQ-003 c11; REQ-004 c8
  - **Verification:** `Q exec node --import tsx --test test/boundary.spec.ts`; `Q exec biome check test/boundary.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-026: Project root resolution (ADR-007)
  - **Type:** service
  - **File(s):** `tools/qa-studio/src/application/project-root.ts`, `tools/qa-studio/src/application/project-root.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/application/project-root.ts`, `tools/qa-studio/src/application/project-root.spec.ts` (planned owner `qs-w2-13`)
  - **Description:** Resolve the project root: CLI `--project <dir>`, else `QA_STUDIO_PROJECT_ROOT`, else the working directory (CLI) or the server working directory, which is the kit checkout for the kit entry (REQ-007 c8). A value that still contains `${…}` or `$VAR`, or is not a directory, throws QaFault `PROJECT_ROOT_INVALID` naming the value; there is no fallback. Returns `{root, source}` for the result header.
  - **Depends on:** TASK-013
  - **Acceptance:** Tests pin REQ-007 c6 (absolute variable value used), c8 (no variable gives the launch directory) and the ADR-007 fail-closed case for `${workspaceFolder}` literal.
  - **Requirement(s):** REQ-007 c6, c8
  - **Verification:** `Q exec node --import tsx --test src/application/project-root.spec.ts`; `Q typecheck`; `Q exec biome check src/application/project-root.ts src/application/project-root.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-027: C10 session store with TTL and caps
  - **Type:** service
  - **File(s):** `tools/qa-studio/src/application/session-store.ts`, `tools/qa-studio/src/application/session-store.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/application/session-store.ts`, `tools/qa-studio/src/application/session-store.spec.ts` (planned owner `qs-w2-14`)
  - **Description:** In-memory store keyed by random UUID handles for proposals, reviews, pending changes (24 h, 200 each), triage snapshots (1 h, 20) and paged results (1 h), with an injectable clock. Reading an expired or unknown handle throws QaFault `RESULT_EXPIRED`, never returns empty. Nothing is written to disk.
  - **Depends on:** TASK-013
  - **Acceptance:** Tests pin REQ-002 c3 (a proposal lives only in memory) and REQ-006 c2 (a page past its TTL answers RESULT_EXPIRED), plus cap eviction of the oldest entry.
  - **Requirement(s):** REQ-002 c3; REQ-006 c2
  - **Verification:** `Q exec node --import tsx --test src/application/session-store.spec.ts`; `Q typecheck`; `Q exec biome check src/application/session-store.ts src/application/session-store.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-028: C10 runId job runner
  - **Type:** service
  - **File(s):** `tools/qa-studio/src/application/job-runner.ts`, `tools/qa-studio/src/application/job-runner.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/application/job-runner.ts`, `tools/qa-studio/src/application/job-runner.spec.ts` (planned owner `qs-w2-15`)
  - **Description:** Run a read as a `runId` job in process memory, following tools/spec-drift/src/analysis/jobs/analysis-jobs.ts:9-11,66-89: at most 20 jobs, 1 h TTL, status running/done/failed, QaFault `JOB_LIMIT` when full. `runWithBudget(fn, 8000)` returns the result when it completes within 8 s, otherwise a run_id while the job continues.
  - **Depends on:** TASK-013
  - **Acceptance:** Tests pin REQ-004 c5: a read slower than the budget (fake clock) returns a run_id and polling returns the result when done; a 21st job is refused with JOB_LIMIT.
  - **Requirement(s):** REQ-004 c5
  - **Verification:** `Q exec node --import tsx --test src/application/job-runner.spec.ts`; `Q typecheck`; `Q exec biome check src/application/job-runner.ts src/application/job-runner.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-029: Test fixture: target project (Playwright, Bruno, qa/ cases, no .harness)
  - **Type:** test
  - **File(s):** `tools/qa-studio/test/fixtures/project/`
  - **Writable scope:** `tools/qa-studio/test/fixtures/project` (planned owner `qs-w2-16`)
  - **Description:** Create a fixture target project with no `.harness/`: `playwright.config.ts` (testDir tests/e2e, baseURL https://staging.shop.example, testIdAttribute data-testid), tests/e2e/login.spec.ts with tests tagged `@TC-001` and `@TC-002` plus one untagged orphan, tests/pages/, a Bruno collection `api-tests/` (bruno.json, environments/local.bru with baseUrl http://localhost:3000, login.bru with `meta { tags: [TC-003] }`), `qa/qa-studio.yaml` version 1 with an allowlist, and `qa/cases/PROJ-142/TC-001..TC-004.yaml` (TC-004 approved without a test = gap) plus `qa/cases/PROJ-142/TC-900.yaml` with a missing field and one with a bad `flaky` value. Add `.github/workflows/e2e.yml` text uploading `allure-results` and `bruno-report`.
  - **Depends on:** TASK-013
  - **Acceptance:** `test ! -e tools/qa-studio/test/fixtures/project/.harness` holds and every case file except TC-900 matches the design §4.3 schema by inspection.
  - **Requirement(s):** REQ-007 c3; REQ-005 c3, c9; REQ-008 c5
  - **Verification:** `test ! -e tools/qa-studio/test/fixtures/project/.harness`; `test -f tools/qa-studio/test/fixtures/project/qa/qa-studio.yaml`
  - **Sub-Agent Context:** Data only; nothing here is executed by tests or by QA Studio. Hosts must be example domains or localhost.
- [ ] TASK-030: D04 TC-ID allocation and duplicate detection
  - **Type:** model
  - **File(s):** `tools/qa-studio/src/domain/tc-id.ts`, `tools/qa-studio/src/domain/tc-id.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/domain/tc-id.ts`, `tools/qa-studio/src/domain/tc-id.spec.ts` (planned owner `qs-w2-17`)
  - **Description:** Pure functions: `nextCaseId(existingIds)` returns `TC-` + (highest number + 1) zero-padded to 3 digits; `findDuplicateIds(files)` returns every file pair sharing an id (design §4.3 ID allocation). The exclusive-create retry lives in the approval service.
  - **Depends on:** TASK-013
  - **Acceptance:** Tests pin REQ-002 c5: next id after TC-007 and TC-012 is TC-013, after none is TC-001, after TC-999 is TC-1000; duplicates name both files.
  - **Requirement(s):** REQ-002 c5
  - **Verification:** `Q exec node --import tsx --test src/domain/tc-id.spec.ts`; `Q typecheck`; `Q exec biome check src/domain/tc-id.ts src/domain/tc-id.spec.ts`
  - **Sub-Agent Context:** Pure domain module (design §1, DOM-01/02): no imports from @nestjs/*, node:fs, node:child_process, src/adapters or src/application. Test names carry the REQ-NNN token (DRIFT-04). node:test via tsx, spec beside the source. Run Biome --write only on the named files.
- [ ] TASK-031: Prompt text: qa-review
  - **Type:** service
  - **File(s):** `tools/qa-studio/src/mcp/prompts/qa-review.prompt.ts`, `tools/qa-studio/src/mcp/prompts/qa-review.prompt.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/mcp/prompts/qa-review.prompt.ts`, `tools/qa-studio/src/mcp/prompts/qa-review.prompt.spec.ts` (planned owner `qs-w2-18`)
  - **Description:** Export the `qa-review {criteria}` prompt definition as plain data (name, zod argsSchema like tools/spec-drift/src/audit/audit.prompts.ts:21-28, message builder): the tool sequence of design §3.2, the verdict scale and rewrite rule of §4.3, and the rules never invent a requirement reference, never write files, open only allowlisted origins, env var names for credentials. No Nest decorator here; TASK-071 registers it.
  - **Depends on:** TASK-013
  - **Acceptance:** Tests pin REQ-001 c1 (the message names qa_review_testability twice, the three verdict values and the rewrite rule) and REQ-006 c5 (the sequence is usable as plain chat when prompts are unsupported).
  - **Requirement(s):** REQ-001 c1, c2; REQ-006 c5
  - **Verification:** `Q exec node --import tsx --test src/mcp/prompts/qa-review.prompt.spec.ts`; `Q typecheck`; `Q exec biome check src/mcp/prompts/qa-review.prompt.ts src/mcp/prompts/qa-review.prompt.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-032: Prompt text: qa-cases
  - **Type:** service
  - **File(s):** `tools/qa-studio/src/mcp/prompts/qa-cases.prompt.ts`, `tools/qa-studio/src/mcp/prompts/qa-cases.prompt.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/mcp/prompts/qa-cases.prompt.ts`, `tools/qa-studio/src/mcp/prompts/qa-cases.prompt.spec.ts` (planned owner `qs-w2-19`)
  - **Description:** Export the `qa-cases {criteria, requirement_ref?}` prompt definition: tool sequence qa_propose_cases (text) → if needs_requirement_ref ask the engineer, never invent → qa_propose_cases with cases → edit/approve via view or qa_approve_case; the case field list and kinds/types/priority of §4.3; the four rules.
  - **Depends on:** TASK-013
  - **Acceptance:** Tests pin REQ-002 c1 (kinds positive/negative/boundary and types web/API named) and REQ-002 c8 (the "never invent a requirement reference; ask" rule is present).
  - **Requirement(s):** REQ-002 c1, c8
  - **Verification:** `Q exec node --import tsx --test src/mcp/prompts/qa-cases.prompt.spec.ts`; `Q typecheck`; `Q exec biome check src/mcp/prompts/qa-cases.prompt.ts src/mcp/prompts/qa-cases.prompt.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.

### Wave 3: P1 domain tier 2, adapters, result fixtures, logger

- [ ] TASK-033: D03 testability verdict scale and review validation
  - **Type:** model
  - **File(s):** `tools/qa-studio/src/domain/testability.ts`, `tools/qa-studio/src/domain/testability.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/domain/testability.ts`, `tools/qa-studio/src/domain/testability.spec.ts` (planned owner `qs-w3-1`)
  - **Description:** Verdict scale `verifiable | partially_verifiable | not_verifiable`, optional reason_category (design §4.3). `validateReview(criteria, verdicts)` requires exactly one verdict per extracted key (QaRefusal `REVIEW_INCOMPLETE` naming missing or duplicated keys) and a `rewrite` different from the original plus a `reason` for the two non-verifiable values (`REWRITE_MISSING` naming the key).
  - **Depends on:** TASK-015
  - **Acceptance:** Tests pin REQ-001 c6 (missing and double-judged criteria refused by key), c2 (rewrite required and must differ) and c1 (a complete review is accepted).
  - **Requirement(s):** REQ-001 c1, c2, c6
  - **Verification:** `Q exec node --import tsx --test src/domain/testability.spec.ts`; `Q typecheck`; `Q exec biome check src/domain/testability.ts src/domain/testability.spec.ts`
  - **Sub-Agent Context:** Pure domain module (design §1, DOM-01/02): no imports from @nestjs/*, node:fs, node:child_process, src/adapters or src/application. Test names carry the REQ-NNN token (DRIFT-04). node:test via tsx, spec beside the source. Run Biome --write only on the named files.
- [ ] TASK-034: D04 test case schema, statuses, priority and flaky flag
  - **Type:** model
  - **File(s):** `tools/qa-studio/src/domain/test-case.ts`, `tools/qa-studio/src/domain/test-case.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/domain/test-case.ts`, `tools/qa-studio/src/domain/test-case.spec.ts` (planned owner `qs-w3-2`)
  - **Description:** zod schema of the design §4.3 case file: id `^TC-\d{3,}$` equal to file name, requirement_ref equal to folder (via D01), kind, type, priority, preconditions/steps/expected as string or list (steps written as list; non-empty except preconditions), status `approved` only on disk, optional credentials (names), optional `flaky {marked_at, failure_group, note<=200}`. `validateCaseFile(path, data)` returns errors naming file and field; an invalid `flaky` is a warning and never excludes the file. Serializer writes the canonical field order.
  - **Depends on:** TASK-014
  - **Acceptance:** Tests pin REQ-002 c4 (valid file round-trips), REQ-005 c9 (missing field or bad status named with file and field) and REQ-004 c14 (bad flaky is a warning, file kept).
  - **Requirement(s):** REQ-002 c4; REQ-005 c9; REQ-004 c14
  - **Verification:** `Q exec node --import tsx --test src/domain/test-case.spec.ts`; `Q typecheck`; `Q exec biome check src/domain/test-case.ts src/domain/test-case.spec.ts`
  - **Sub-Agent Context:** Pure domain module (design §1, DOM-01/02): no imports from @nestjs/*, node:fs, node:child_process, src/adapters or src/application. Test names carry the REQ-NNN token (DRIFT-04). node:test via tsx, spec beside the source. Run Biome --write only on the named files.
- [ ] TASK-035: D05 case link policy
  - **Type:** model
  - **File(s):** `tools/qa-studio/src/domain/case-link.ts`, `tools/qa-studio/src/domain/case-link.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/domain/case-link.ts`, `tools/qa-studio/src/domain/case-link.spec.ts` (planned owner `qs-w3-3`)
  - **Description:** Find case links in Playwright content (`@TC-NNN` in a `tag` option or the title) and Bruno content (`meta { tags: [TC-NNN] }`); `checkSubmission(content, caseId, requirementRef)` refuses `CASE_LINK_INVALID` when the case id is missing and `REQUIREMENT_REF_IN_TEST` when the requirement reference appears in tags; `scanLinks(text)` returns every linked id with its test title.
  - **Depends on:** TASK-014
  - **Acceptance:** Tests pin REQ-003 c1 and c2 (links found in both formats), c3 (missing id and requirement ref in tags refused) and REQ-005 c3 (scan returns per-title links).
  - **Requirement(s):** REQ-003 c1, c2, c3; REQ-005 c3
  - **Verification:** `Q exec node --import tsx --test src/domain/case-link.spec.ts`; `Q typecheck`; `Q exec biome check src/domain/case-link.ts src/domain/case-link.spec.ts`
  - **Sub-Agent Context:** Pure domain module (design §1, DOM-01/02): no imports from @nestjs/*, node:fs, node:child_process, src/adapters or src/application. Test names carry the REQ-NNN token (DRIFT-04). node:test via tsx, spec beside the source. Run Biome --write only on the named files.
- [ ] TASK-036: AD01 node project file system (walk excludes .harness, .git, node_modules)
  - **Type:** repository
  - **File(s):** `tools/qa-studio/src/adapters/node-project-fs.ts`, `tools/qa-studio/src/adapters/node-project-fs.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/adapters/node-project-fs.ts`, `tools/qa-studio/src/adapters/node-project-fs.spec.ts` (planned owner `qs-w3-4`)
  - **Description:** Implement `ProjectFs` over node:fs/promises scoped to the root: read, list with glob, stat; every walk skips `.harness/`, `.git/` and `node_modules/`; reads are capped by size; case files are read with a concurrency cap of 32.
  - **Depends on:** TASK-023
  - **Acceptance:** Tests pin REQ-007 c2: walking a temp tree that contains .harness/, .git/ and node_modules/ never returns or opens a path under them.
  - **Requirement(s):** REQ-007 c2
  - **Verification:** `Q exec node --import tsx --test src/adapters/node-project-fs.spec.ts`; `Q typecheck`; `Q exec biome check src/adapters/node-project-fs.ts src/adapters/node-project-fs.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-037: AD01 atomic file writer (containment, exclusive create, all-or-none)
  - **Type:** repository
  - **File(s):** `tools/qa-studio/src/adapters/atomic-file-writer.ts`, `tools/qa-studio/src/adapters/atomic-file-writer.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/adapters/atomic-file-writer.ts`, `tools/qa-studio/src/adapters/atomic-file-writer.spec.ts` (planned owner `qs-w3-5`)
  - **Description:** Implement `FileWriter` (pattern tools/spec-drift/src/common/fs/atomic-write.ts:9-21): resolve `realpath` of the existing parent and reject a target whose parent leaves the root or the allowlist through a symlink (`PATH_NOT_ALLOWED`); `createExclusive` uses the `wx` flag; `writeAll(files)` writes temp files, renames each, and on a failure renames back the old contents of files already replaced.
  - **Depends on:** TASK-023, TASK-018
  - **Acceptance:** Tests pin REQ-003 c5 (multi-file write is all or none under an injected rename failure), REQ-003 c7 (symlinked parent outside root refused) and REQ-002 c4 (exclusive create fails on an existing file).
  - **Requirement(s):** REQ-002 c4; REQ-003 c5, c7
  - **Verification:** `Q exec node --import tsx --test src/adapters/atomic-file-writer.spec.ts`; `Q typecheck`; `Q exec biome check src/adapters/atomic-file-writer.ts src/adapters/atomic-file-writer.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-038: AD05 harness requirements adapter
  - **Type:** repository
  - **File(s):** `tools/qa-studio/src/adapters/harness-requirements.ts`, `tools/qa-studio/src/adapters/harness-requirements.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/adapters/harness-requirements.ts`, `tools/qa-studio/src/adapters/harness-requirements.spec.ts` (planned owner `qs-w3-6`)
  - **Description:** Implement `RequirementsSource`: only after `stat(<root>/.harness/specs)` is a directory, list its subfolders and read `*/requirements.md`; parse `### REQ-NNN: title` headings and their `- cN.` criteria; return `<slice-id>.REQ-NNN` references (D01). With no `.harness/specs`, read nothing and return `available: false`.
  - **Depends on:** TASK-023, TASK-014
  - **Acceptance:** Tests pin REQ-009 c3 (no .harness/specs: no read under .harness, spied fs), c2 (only */requirements.md opened) and c1 (references in slice-qualified form).
  - **Requirement(s):** REQ-009 c1, c2, c3; REQ-007 c2
  - **Verification:** `Q exec node --import tsx --test src/adapters/harness-requirements.spec.ts`; `Q typecheck`; `Q exec biome check src/adapters/harness-requirements.ts src/adapters/harness-requirements.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-039: Test fixture: real Allure, Bruno JSON/JUnit results and a GitHub artifact zip
  - **Type:** test
  - **File(s):** `tools/qa-studio/test/fixtures/results/`
  - **Writable scope:** `tools/qa-studio/test/fixtures/results` (planned owner `qs-w3-7`)
  - **Description:** Produce vendor-real result files by running the fixture project outside the repo (copy to $TMPDIR, add allure-playwright and run `npx playwright test --reporter=allure-playwright` against a local static server; run `npx @usebruno/cli run --env local --reporter-json … --reporter-junit …` against a local stub), then commit: `allure-results/*-result.json` with 2 passing, 3 failing tests sharing one signature, 2 connection failures to one host, 1 malformed JSON file; `bruno/bruno.json` and `bruno/bruno-junit.xml` with one failing assertion; `github/artifact-allure-results.zip` (zip of the Allure folder). Scrub real hostnames, emails and tokens; keep keys untouched.
  - **Depends on:** TASK-029
  - **Acceptance:** Each committed file parses (JSON.parse / XML well-formed) except the one named malformed file, and a README.md in the folder lists the generating commands and tool versions.
  - **Requirement(s):** REQ-004 c1, c7, c15, c18; design uncertainty factor 2
  - **Verification:** `node -e "const fs=require('fs'),p='tools/qa-studio/test/fixtures/results/allure-results/';let bad=0;for(const f of fs.readdirSync(p).filter(f=>f.endsWith('-result.json'))){try{JSON.parse(fs.readFileSync(p+f,'utf8'))}catch{bad++}}if(bad!==1)throw new Error('expected exactly one malformed file, got '+bad)"`; `test -s tools/qa-studio/test/fixtures/results/github/artifact-allure-results.zip`
  - **Sub-Agent Context:** The parsers may read only keys present in these fixtures (ADR-005, design §12). QA Studio never runs these tools; only the fixture author does, outside tools/qa-studio/src.
- [ ] TASK-040: Structured stderr logger through redaction
  - **Type:** service
  - **File(s):** `tools/qa-studio/src/common/logger.ts`, `tools/qa-studio/src/common/logger.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/common/logger.ts`, `tools/qa-studio/src/common/logger.spec.ts` (planned owner `qs-w3-8`)
  - **Description:** One JSON line per event to stderr (stdout is the stdio protocol), every string value passed through D10 (TASK-017); event names of design §8; usable without Nest (CLI) and as the Nest logger (pattern tools/spec-drift/src/main.ts McpStdioLogger).
  - **Depends on:** TASK-017
  - **Acceptance:** Tests pin REQ-006 c6: a logged payload containing a token or e-mail is masked, and nothing is written to stdout.
  - **Requirement(s):** REQ-006 c6
  - **Verification:** `Q exec node --import tsx --test src/common/logger.spec.ts`; `Q typecheck`; `Q exec biome check src/common/logger.ts src/common/logger.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.

### Wave 4: P1 readers, scanners, coverage rule, application tier 1

- [ ] TASK-041: AD02 Allure results reader
  - **Type:** repository
  - **File(s):** `tools/qa-studio/src/adapters/allure-reader.ts`, `tools/qa-studio/src/adapters/allure-reader.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/adapters/allure-reader.ts`, `tools/qa-studio/src/adapters/allure-reader.spec.ts` (planned owner `qs-w4-1`)
  - **Description:** Read `*-result.json` from configured Allure folders with a size-capped JSON.parse and a concurrency cap of 32; copy only status, statusDetails.message first line, first trace frame, `tag` labels, fullName, stop; never open attachments (names and types only). Unparseable files go to `unparsed[]` by path; the rest continue. Newest result per (file, title) by `stop`.
  - **Depends on:** TASK-023, TASK-039, TASK-017
  - **Acceptance:** Tests on the committed fixtures pin REQ-004 c7 (malformed file named, others read), REQ-006 c8 (no body or attachment content in output) and REQ-005 c1 (newest by stop).
  - **Requirement(s):** REQ-004 c1, c7; REQ-005 c1, c2; REQ-006 c8
  - **Verification:** `Q exec node --import tsx --test src/adapters/allure-reader.spec.ts`; `Q typecheck`; `Q exec biome check src/adapters/allure-reader.ts src/adapters/allure-reader.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-042: AD03 Bruno JSON and JUnit report reader
  - **Type:** repository
  - **File(s):** `tools/qa-studio/src/adapters/bruno-report-reader.ts`, `tools/qa-studio/src/adapters/bruno-report-reader.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/adapters/bruno-report-reader.ts`, `tools/qa-studio/src/adapters/bruno-report-reader.spec.ts` (planned owner `qs-w4-2`)
  - **Description:** Read Bruno JSON and JUnit reports: file, request name, status, error and assertion messages; drop request/response bodies and headers at parse time; XML through fast-xml-parser with `processEntities: false`; newest by report mtime; unparseable reports to `unparsed[]`.
  - **Depends on:** TASK-023, TASK-039, TASK-017
  - **Acceptance:** Tests on the fixtures pin REQ-004 c1 (failing assertion read from both formats), REQ-006 c8 (bodies and headers absent) and REQ-004 c7 (a truncated XML is named in unparsed).
  - **Requirement(s):** REQ-004 c1, c7; REQ-006 c8; REQ-005 c1
  - **Verification:** `Q exec node --import tsx --test src/adapters/bruno-report-reader.spec.ts`; `Q typecheck`; `Q exec biome check src/adapters/bruno-report-reader.ts src/adapters/bruno-report-reader.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-043: AD06 Playwright static scanner
  - **Type:** repository
  - **File(s):** `tools/qa-studio/src/adapters/playwright-scanner.ts`, `tools/qa-studio/src/adapters/playwright-scanner.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/adapters/playwright-scanner.ts`, `tools/qa-studio/src/adapters/playwright-scanner.spec.ts` (planned owner `qs-w4-3`)
  - **Description:** Implement `TestScanner` for Playwright: read the config file as text (never evaluate) and feed D12; scan the effective test location for test files by suffix, one regex pass per file, returning case links and titles via D05; untagged tests are reported for orphan counting.
  - **Depends on:** TASK-023, TASK-035, TASK-022, TASK-029
  - **Acceptance:** Tests on the fixture project pin REQ-005 c3 (TC-001/TC-002 linked, orphan listed) and REQ-008 c1, c5 (config values detected without import()).
  - **Requirement(s):** REQ-005 c1, c3; REQ-008 c1, c5
  - **Verification:** `Q exec node --import tsx --test src/adapters/playwright-scanner.spec.ts`; `Q typecheck`; `Q exec biome check src/adapters/playwright-scanner.ts src/adapters/playwright-scanner.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-044: AD06 Bruno static scanner
  - **Type:** repository
  - **File(s):** `tools/qa-studio/src/adapters/bruno-scanner.ts`, `tools/qa-studio/src/adapters/bruno-scanner.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/adapters/bruno-scanner.ts`, `tools/qa-studio/src/adapters/bruno-scanner.spec.ts` (planned owner `qs-w4-4`)
  - **Description:** Implement `TestScanner` for Bruno: find the collection by `bruno.json`, list `*.bru`, read `meta { tags }` links via D05, read environment names and variables as text for D12 (base-URL variable, hosts).
  - **Depends on:** TASK-023, TASK-035, TASK-022, TASK-029
  - **Acceptance:** Tests on the fixture project pin REQ-005 c3 (TC-003 linked) and REQ-008 c8 (localhost:3000 reported from environments/local.bru).
  - **Requirement(s):** REQ-005 c1, c3; REQ-008 c1, c5, c8
  - **Verification:** `Q exec node --import tsx --test src/adapters/bruno-scanner.spec.ts`; `Q typecheck`; `Q exec biome check src/adapters/bruno-scanner.ts src/adapters/bruno-scanner.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-045: D09 coverage rows, gaps, orphans and counts
  - **Type:** model
  - **File(s):** `tools/qa-studio/src/domain/coverage.ts`, `tools/qa-studio/src/domain/coverage.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/domain/coverage.ts`, `tools/qa-studio/src/domain/coverage.spec.ts` (planned owner `qs-w4-5`)
  - **Description:** Given valid cases, invalid case records, scanned links and newest results: rows requirement → case → automated tests → last result (none when absent); gaps = approved cases with no linked test; orphans = automated tests without an approved case; counts: approved, automated with link, gaps, orphans, invalid files; `flaky` shown, never excluding.
  - **Depends on:** TASK-034
  - **Acceptance:** Tests pin REQ-005 c1 (row shape), c2 (no result gives none), c3 (gaps), c6 (counts and orphans) and c9 (invalid files listed and excluded from rows).
  - **Requirement(s):** REQ-005 c1, c2, c3, c6, c9
  - **Verification:** `Q exec node --import tsx --test src/domain/coverage.spec.ts`; `Q typecheck`; `Q exec biome check src/domain/coverage.ts src/domain/coverage.spec.ts`
  - **Sub-Agent Context:** Pure domain module (design §1, DOM-01/02): no imports from @nestjs/*, node:fs, node:child_process, src/adapters or src/application. Test names carry the REQ-NNN token (DRIFT-04). node:test via tsx, spec beside the source. Run Biome --write only on the named files.
- [ ] TASK-046: A01 project context and config schema
  - **Type:** service
  - **File(s):** `tools/qa-studio/src/application/project-context.ts`, `tools/qa-studio/src/application/project-context.spec.ts`, `tools/qa-studio/src/application/project-config.schema.ts`
  - **Writable scope:** `tools/qa-studio/src/application/project-context.ts`, `tools/qa-studio/src/application/project-context.spec.ts`, `tools/qa-studio/src/application/project-config.schema.ts` (planned owner `qs-w4-6`)
  - **Description:** Load `qa/qa-studio.yaml` through AD07 and validate it with the zod schema of design §4.3 (in project-config.schema.ts): every path inside the root (else QaFault `CONFIG_INVALID` naming the key), allowlist entries `{origin, source, reviewed}`. Expose effective test locations (set value wins over detection), environment allowlist with unreviewed entries flagged, write allowlist inputs, results locations, and `allowlistState: absent|empty|present`. An unparseable config lets read paths continue with detection and names the key.
  - **Depends on:** TASK-024, TASK-026, TASK-036, TASK-018
  - **Acceptance:** Tests pin REQ-008 c4 (configured test location wins), REQ-003 c14 (absent and empty allowlist reported as such) and CONFIG_INVALID for a path outside the root.
  - **Requirement(s):** REQ-008 c4; REQ-003 c14; REQ-005 c10
  - **Verification:** `Q exec node --import tsx --test src/application/project-context.spec.ts`; `Q typecheck`; `Q exec biome check src/application/project-context.ts src/application/project-context.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-047: A02 testability review service
  - **Type:** service
  - **File(s):** `tools/qa-studio/src/application/testability-review.service.ts`, `tools/qa-studio/src/application/testability-review.service.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/application/testability-review.service.ts`, `tools/qa-studio/src/application/testability-review.service.spec.ts` (planned owner `qs-w4-7`)
  - **Description:** Two-call service: `extract(text)` returns criteria keys and the verdict scale, or outcome `empty` (`NO_CRITERIA`); `submit(text, verdicts)` re-extracts the same keys, validates with D03, stores the review in the session store and returns rows with rewrites addressed to the PO.
  - **Depends on:** TASK-033, TASK-027
  - **Acceptance:** Tests pin REQ-001 c5 (empty outcome), c6 (incomplete review refused), c2 (rewrites present) and c1 (stored review has one verdict per criterion).
  - **Requirement(s):** REQ-001 c1, c2, c5, c6
  - **Verification:** `Q exec node --import tsx --test src/application/testability-review.service.spec.ts`; `Q typecheck`; `Q exec biome check src/application/testability-review.service.ts src/application/testability-review.service.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-048: A09 requirements service
  - **Type:** service
  - **File(s):** `tools/qa-studio/src/application/requirements.service.ts`, `tools/qa-studio/src/application/requirements.service.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/application/requirements.service.ts`, `tools/qa-studio/src/application/requirements.service.spec.ts` (planned owner `qs-w4-8`)
  - **Description:** Offer harness references through P05 only when available; `list(slice?)` returns `{ref, title, criteria}` or `available: false`.
  - **Depends on:** TASK-038
  - **Acceptance:** Tests with a fake RequirementsSource pin REQ-009 c1 (slice-qualified refs listed) and c3 (unavailable answer without reading).
  - **Requirement(s):** REQ-009 c1, c3
  - **Verification:** `Q exec node --import tsx --test src/application/requirements.service.spec.ts`; `Q typecheck`; `Q exec biome check src/application/requirements.service.ts src/application/requirements.service.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-049: A03 case proposal service (resolve reference, validate, hold, edit)
  - **Type:** service
  - **File(s):** `tools/qa-studio/src/application/case-proposal.service.ts`, `tools/qa-studio/src/application/case-proposal.service.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/application/case-proposal.service.ts`, `tools/qa-studio/src/application/case-proposal.service.spec.ts` (planned owner `qs-w4-9`)
  - **Description:** Resolve the reference in design §4.3 order (argument, front matter, adapter-supplied argument, else `REQUIREMENT_REF_REQUIRED` with no proposal); check it with D01; return criteria (D02) and approved cases already on disk for that reference; validate submitted cases (exactly one kind, one type, a reference; `PROPOSAL_INVALID` per case naming the field, cap 200 cases), hold them as `proposed` with keys P-n under a proposal_id; `edit(proposal_id, key, fields)` re-validates the edited case.
  - **Depends on:** TASK-014, TASK-015, TASK-034, TASK-027, TASK-036
  - **Acceptance:** Tests pin REQ-002 c8 (no reference: asked, nothing held), c9 (unsafe ref refused), c10 (invalid case named), c3 (proposed cases never touch the file system, spied FileWriter) and c2 (edit applied).
  - **Requirement(s):** REQ-002 c1, c2, c3, c8, c9, c10
  - **Verification:** `Q exec node --import tsx --test src/application/case-proposal.service.spec.ts`; `Q typecheck`; `Q exec biome check src/application/case-proposal.service.ts src/application/case-proposal.service.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.

### Wave 5: P1 application tier 2, config CLI

- [ ] TASK-050: A03 case approval service (credentials, ID, YAML write)
  - **Type:** service
  - **File(s):** `tools/qa-studio/src/application/case-approval.service.ts`, `tools/qa-studio/src/application/case-approval.service.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/application/case-approval.service.ts`, `tools/qa-studio/src/application/case-approval.service.spec.ts` (planned owner `qs-w5-1`)
  - **Description:** Approve one proposed case: apply optional edits, scan text fields with D06 credential detection (`CREDENTIAL_LITERAL` naming the field), allocate the id with D04 tc-id under a keyed mutex (pattern tools/spec-drift/src/common/concurrency/keyed-mutex.ts), create `qa/cases/<ref>/TC-NNN.yaml` exclusively and retry with a recomputed id on EEXIST, status `approved`.
  - **Depends on:** TASK-049, TASK-030, TASK-020, TASK-037, TASK-046
  - **Acceptance:** Tests pin REQ-002 c4 (file written with the §4.3 fields), c5 (two concurrent approvals get distinct ids; EEXIST retry) and c6 (credential literal refused, env name written).
  - **Requirement(s):** REQ-002 c4, c5, c6
  - **Verification:** `Q exec node --import tsx --test src/application/case-approval.service.spec.ts`; `Q typecheck`; `Q exec biome check src/application/case-approval.service.ts src/application/case-approval.service.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-051: A07 coverage service
  - **Type:** service
  - **File(s):** `tools/qa-studio/src/application/coverage.service.ts`, `tools/qa-studio/src/application/coverage.service.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/application/coverage.service.ts`, `tools/qa-studio/src/application/coverage.service.spec.ts` (planned owner `qs-w5-2`)
  - **Description:** Compute coverage for the project (optionally one reference): read and validate every case file, scan Playwright and Bruno locations, read newest results from configured locations (no cache), feed D09; when no results location is configured, every last result is none and `results_note` says why.
  - **Depends on:** TASK-045, TASK-041, TASK-042, TASK-043, TASK-044, TASK-046
  - **Acceptance:** Tests on the fixture project pin REQ-005 c1 (rows), c3 (TC-004 gap), c6 (counts), c9 (TC-900 invalid listed) and c10 (no location configured gives none with a note).
  - **Requirement(s):** REQ-005 c1, c2, c3, c6, c9, c10
  - **Verification:** `Q exec node --import tsx --test src/application/coverage.service.spec.ts`; `Q typecheck`; `Q exec biome check src/application/coverage.service.ts src/application/coverage.service.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-052: A08 init detection report
  - **Type:** service
  - **File(s):** `tools/qa-studio/src/application/init-detection.service.ts`, `tools/qa-studio/src/application/init-detection.service.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/application/init-detection.service.ts`, `tools/qa-studio/src/application/init-detection.service.spec.ts` (planned owner `qs-w5-3`)
  - **Description:** Statically detect Playwright and Bruno, their locations, hosts (Playwright baseURL, Bruno environment hosts) and the convention set through the scanners and D12; return a report naming each item or `none`, and `no framework detected` when neither is found.
  - **Depends on:** TASK-043, TASK-044, TASK-022, TASK-026, TASK-036
  - **Acceptance:** Tests on the fixture project and an empty temp folder pin REQ-008 c1 (frameworks), c5 (each convention item or none), c7 (no framework reported) and c8 (hosts reported).
  - **Requirement(s):** REQ-008 c1, c5, c7, c8
  - **Verification:** `Q exec node --import tsx --test src/application/init-detection.service.spec.ts`; `Q typecheck`; `Q exec biome check src/application/init-detection.service.ts src/application/init-detection.service.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-053: CLI config --client (REQ-010)
  - **Type:** controller
  - **File(s):** `tools/qa-studio/src/cli/config.ts`, `tools/qa-studio/src/cli/config.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/cli/config.ts`, `tools/qa-studio/src/cli/config.spec.ts` (planned owner `qs-w5-4`)
  - **Description:** Print the host config for the three clients of REQ-010 (spec 1.2.4): `cursor`, `claude-code`, `claude-desktop`, per ADR-007 with absolute node, bin and root paths and `QA_STUDIO_PROJECT_ROOT`; no `vscode` shape (deferred with VS Code Copilot, sess-qa-studio-029); config on stdout, guidance on stderr including the Playwright MCP `--allowed-origins` value from the allowlist with unreviewed entries marked. An unknown client prints the accepted values and exits 2.
  - **Depends on:** TASK-046
  - **Acceptance:** Tests pin REQ-010 c1 (three shapes with absolute paths) and c2 (an unknown value, including `vscode`, lists the three accepted values and returns exit code 2).
  - **Requirement(s):** REQ-010 c1, c2; REQ-007 c6
  - **Verification:** `Q exec node --import tsx --test src/cli/config.spec.ts`; `Q typecheck`; `Q exec biome check src/cli/config.ts src/cli/config.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.

### Wave 6: P1 init writer, coverage and check CLI

- [ ] TASK-054: A08 init writer (create qa/ or merge absent keys)
  - **Type:** service
  - **File(s):** `tools/qa-studio/src/application/init.service.ts`, `tools/qa-studio/src/application/init.service.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/application/init.service.ts`, `tools/qa-studio/src/application/init.service.spec.ts` (planned owner `qs-w6-1`)
  - **Description:** When `qa/` is absent, create `qa/`, `qa/cases/` and `qa/qa-studio.yaml` from the detection report (allowlist entries `reviewed: false`, results locations, conventions), even when no framework was detected; when present, merge only absent keys through AD07, write only if a key was added, and report set values that differ from detection. Writes go only under `qa/`.
  - **Depends on:** TASK-052, TASK-024, TASK-037
  - **Acceptance:** Tests on temp copies pin REQ-008 c2 (qa/ created), c3 and c6 (every test file and existing qa/ file byte-identical after init, compared by hash) and c6 (only absent keys added, comments kept).
  - **Requirement(s):** REQ-008 c2, c3, c6
  - **Verification:** `Q exec node --import tsx --test src/application/init.service.spec.ts`; `Q typecheck`; `Q exec biome check src/application/init.service.ts src/application/init.service.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-055: CLI coverage command
  - **Type:** controller
  - **File(s):** `tools/qa-studio/src/cli/coverage.ts`, `tools/qa-studio/src/cli/coverage.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/cli/coverage.ts`, `tools/qa-studio/src/cli/coverage.spec.ts` (planned owner `qs-w6-2`)
  - **Description:** `coverage [--project] [--ref]`: run A07 and print the text summary items (D11, D10) with the project root header line.
  - **Depends on:** TASK-051, TASK-016
  - **Acceptance:** Tests pin REQ-005 c1 (rows printed for the fixture) and c10 (the no-location note printed).
  - **Requirement(s):** REQ-005 c1, c10
  - **Verification:** `Q exec node --import tsx --test src/cli/coverage.spec.ts`; `Q typecheck`; `Q exec biome check src/cli/coverage.ts src/cli/coverage.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-056: CLI check command (warn only)
  - **Type:** controller
  - **File(s):** `tools/qa-studio/src/cli/check.ts`, `tools/qa-studio/src/cli/check.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/cli/check.ts`, `tools/qa-studio/src/cli/check.spec.ts` (planned owner `qs-w6-3`)
  - **Description:** `check [--project]`: print the same gaps as the coverage tool, the counts of REQ-005 c6 and invalid files; always exit 0 whatever is found; wire services directly without Nest.
  - **Depends on:** TASK-051
  - **Acceptance:** Tests pin REQ-005 c5 (gaps equal the coverage result and exit code is 0 with gaps present) and c6 (approved, automated, gaps, orphans and invalid counts printed).
  - **Requirement(s):** REQ-005 c5, c6
  - **Verification:** `Q exec node --import tsx --test src/cli/check.spec.ts`; `Q typecheck`; `Q exec biome check src/cli/check.ts src/cli/check.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.

### Wave 7: P1 init CLI, check budget

- [ ] TASK-057: CLI init command
  - **Type:** controller
  - **File(s):** `tools/qa-studio/src/cli/init.ts`, `tools/qa-studio/src/cli/init.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/cli/init.ts`, `tools/qa-studio/src/cli/init.spec.ts` (planned owner `qs-w7-1`)
  - **Description:** `init [--project]`: run detection then the writer and print frameworks, locations, hosts marked `reviewed: false`, conventions, and differing kept values.
  - **Depends on:** TASK-054
  - **Acceptance:** Tests pin REQ-008 c1 and c7 (output names frameworks or "no framework detected") and c2 (qa/ exists afterwards in a temp copy).
  - **Requirement(s):** REQ-008 c1, c2, c7, c8
  - **Verification:** `Q exec node --import tsx --test src/cli/init.spec.ts`; `Q typecheck`; `Q exec biome check src/cli/init.ts src/cli/init.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-058: Performance test: check <= 15 s at 500 cases / 5,000 results
  - **Type:** test
  - **File(s):** `tools/qa-studio/test/perf.e2e-spec.ts`
  - **Writable scope:** `tools/qa-studio/test/perf.e2e-spec.ts` (planned owner `qs-w7-2`)
  - **Description:** Generate in a temp folder a project of 500 case files and 5,000 Allure result files (derived from the committed fixture shapes) and run the check command in-process; assert elapsed time <= 15 s and exit code 0.
  - **Depends on:** TASK-056, TASK-039
  - **Acceptance:** The test passes on the developer machine and records the elapsed time in its output.
  - **Requirement(s):** REQ-005 c8
  - **Verification:** `Q exec node --import tsx --test test/perf.e2e-spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files. Generated data stays in os.tmpdir(); never commit it.

### Wave 8: P1 CLI router

- [ ] TASK-059: CLI router
  - **Type:** controller
  - **File(s):** `tools/qa-studio/src/cli/cli.ts`, `tools/qa-studio/src/cli/cli.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/cli/cli.ts`, `tools/qa-studio/src/cli/cli.spec.ts`
  - **Description:** Parse `init|coverage|check|config` with their flags and dispatch to the command modules; usage errors print usage and return exit 2; `--project` passes to root resolution.
  - **Depends on:** TASK-053, TASK-055, TASK-056, TASK-057
  - **Acceptance:** Tests pin REQ-005 c5 (check routed and exit 0) and REQ-010 c2 (an unknown client returns 2 through the router).
  - **Requirement(s):** REQ-005 c5; REQ-010 c2; REQ-008 c1
  - **Verification:** `Q exec node --import tsx --test src/cli/cli.spec.ts`; `Q typecheck`; `Q exec biome check src/cli/cli.ts src/cli/cli.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.

### Wave 9: P1 bin and CLI build

- [ ] TASK-060: bin entry with Node version guard and CLI build
  - **Type:** config
  - **File(s):** `tools/qa-studio/bin/qa-studio.mjs`, `tools/qa-studio/scripts/build-server.mjs`, `tools/qa-studio/package.json`
  - **Writable scope:** `tools/qa-studio/bin/qa-studio.mjs`, `tools/qa-studio/scripts/build-server.mjs`, `tools/qa-studio/package.json`
  - **Description:** bin/qa-studio.mjs (pattern tools/spec-drift/bin/spec-drift.mjs:24-35) refuses Node < 24.22.1 with one stderr line and exit 1, checks the build exists, routes CLI command names to dist/cli.js and otherwise prints that the MCP server is not built yet (replaced in TASK-079). scripts/build-server.mjs bundles src/cli/cli.ts with esbuild (platform node, format esm); package.json `build` runs typecheck then the bundle.
  - **Depends on:** TASK-059
  - **Acceptance:** After `pnpm build`, `node bin/qa-studio.mjs check --project test/fixtures/project` exits 0 under Node 24, and under Node 22 prints one version line and exits 1.
  - **Requirement(s):** REQ-005 c5; REQ-007 c6 (NFR-003, ADR-001)
  - **Verification:** `Q build`; `cd tools/qa-studio && source ~/.nvm/nvm.sh && nvm exec 24.22.2 node bin/qa-studio.mjs check --project test/fixtures/project`; `cd tools/qa-studio && (source ~/.nvm/nvm.sh && nvm exec 22 node bin/qa-studio.mjs check; test $? -eq 1)`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.

### Wave 10: P2 foundation — presenter, MCP App helpers, view build, serve guard (no spike gate, sess-qa-studio-134)

- [ ] TASK-061: C06 result presenter (root header, summary, paging, redaction, refusal/fault mapping)
  - **Type:** controller
  - **File(s):** `tools/qa-studio/src/mcp/result-presenter.ts`, `tools/qa-studio/src/mcp/result-presenter.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/mcp/result-presenter.ts`, `tools/qa-studio/src/mcp/result-presenter.spec.ts` (planned owner `qs-w10-1`)
  - **Description:** The only builder of tool results: first text line names the project root and its source (ADR-007); summary items via D11 with pages stored in the session store and `structuredContent` for page 1 (`project`, `result_id`, `page`, `pages`); every string through D10; QaRefusal → normal result with `outcome: refused`, code and named items; QaFault → `isError: true` with a redacted message; logs `tool_call` and `budget_exceeded` (> 10,000 ms) via the logger.
  - **Depends on:** TASK-016, TASK-017, TASK-026, TASK-027, TASK-040
  - **Acceptance:** Tests pin REQ-006 c1 (every item named in text), c2 (9 KB summary paged, page 1 <= 8 KB, result_id returned), c6 (token masked) and c5 (refusal is not isError).
  - **Requirement(s):** REQ-006 c1, c2, c5, c6
  - **Verification:** `Q exec node --import tsx --test src/mcp/result-presenter.spec.ts`; `Q typecheck`; `Q exec biome check src/mcp/result-presenter.ts src/mcp/result-presenter.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-062: C05 MCP App helpers (appToolMeta, readAppHtml)
  - **Type:** controller
  - **File(s):** `tools/qa-studio/src/mcp/mcp-app.util.ts`, `tools/qa-studio/src/mcp/mcp-app.util.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/mcp/mcp-app.util.ts`, `tools/qa-studio/src/mcp/mcp-app.util.spec.ts` (planned owner `qs-w10-2`)
  - **Description:** Re-implement, not import, tools/spec-drift/src/common/mcp/mcp-app.util.ts:15-36: `appToolMeta(uri, visibility)` with `ui.visibility` model/app, and `readAppHtml(file)` reading dist/ui/<view>.html at request time with a clear error when the view is not built.
  - **Depends on:** TASK-013
  - **Acceptance:** Tests pin REQ-006 c5 (app-only visibility meta excludes the model) and the missing-build error text.
  - **Requirement(s):** REQ-006 c5; REQ-001 c3
  - **Verification:** `Q exec node --import tsx --test src/mcp/mcp-app.util.spec.ts`; `Q typecheck`; `Q exec biome check src/mcp/mcp-app.util.ts src/mcp/mcp-app.util.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-063: View build tooling (Vite single-file)
  - **Type:** config
  - **File(s):** `tools/qa-studio/vite.config.ts`, `tools/qa-studio/package.json`
  - **Writable scope:** `tools/qa-studio/vite.config.ts`, `tools/qa-studio/package.json` (planned owner `qs-w10-3`)
  - **Description:** Copy the tools/spec-drift vite.config.ts pattern (INPUT env selects ui/<view>.html, vite-plugin-singlefile, output dist/ui/). Extend the package.json `build` script to build testability, cases, coverage and triage views before the server bundle, each guarded so a missing html entry is skipped until its task lands.
  - **Depends on:** TASK-060
  - **Acceptance:** `pnpm build` exits 0 with no view entries present yet.
  - **Requirement(s):** REQ-001 c3; REQ-002 c2; REQ-005 c4; REQ-004 c4
  - **Verification:** `Q build`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-064: ui/shared view runtime (App connect, render, paging)
  - **Type:** controller
  - **File(s):** `tools/qa-studio/ui/shared/app.ts`, `tools/qa-studio/ui/shared/render.ts`, `tools/qa-studio/ui/shared/render.spec.ts`
  - **Writable scope:** `tools/qa-studio/ui/shared` (planned owner `qs-w10-4`)
  - **Description:** Shared view code: connect `App` from @modelcontextprotocol/ext-apps, read `structuredContent`, show the text summary when structured data is absent, render escaped HTML via pure functions in render.ts, page with `qa_next_page`, and call app-only tools with error display.
  - **Depends on:** TASK-013
  - **Acceptance:** render.spec.ts pins REQ-006 c1 (summary fallback shown) and escaping of `<script>` in item text.
  - **Requirement(s):** REQ-006 c1, c2
  - **Verification:** `Q exec node --import tsx --test ui/shared/render.spec.ts`; `Q typecheck`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files. Read .agents/skills/frontend-ui-engineering if it exists (it does not at planning time).
- [ ] TASK-065: serve loopback guard (Host and Origin)
  - **Type:** controller
  - **File(s):** `tools/qa-studio/src/serve/loopback.guard.ts`, `tools/qa-studio/src/serve/loopback.guard.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/serve/loopback.guard.ts`, `tools/qa-studio/src/serve/loopback.guard.spec.ts` (planned owner `qs-w10-5`)
  - **Description:** Nest guard (pattern tools/spec-drift/src/common/http/loopback-host.guard.ts:19-34): reject a Host header that is not `127.0.0.1:<port>`, `localhost:<port>` or `[::1]:<port>`, and an Origin that is not the page's own; 403 with no body detail.
  - **Depends on:** TASK-013
  - **Acceptance:** Tests pin REQ-006 c4: rebinding Host `evil.example` and a foreign Origin are rejected, loopback passes.
  - **Requirement(s):** REQ-006 c4
  - **Verification:** `Q exec node --import tsx --test src/serve/loopback.guard.spec.ts`; `Q typecheck`; `Q exec biome check src/serve/loopback.guard.ts src/serve/loopback.guard.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.

### Wave 11: P2 MCP tools, prompts, views

- [ ] TASK-066: MCP tool qa_review_testability
  - **Type:** controller
  - **File(s):** `tools/qa-studio/src/mcp/testability.tools.ts`, `tools/qa-studio/src/mcp/testability.tools.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/mcp/testability.tools.ts`, `tools/qa-studio/src/mcp/testability.tools.spec.ts` (planned owner `qs-w11-1`)
  - **Description:** Nest MCP tool (model + app, view ui://qa-studio/testability.html) with the zod request of design §6 (text <= 200 KB, verdicts?) calling A02 and handing the outcome to C06.
  - **Depends on:** TASK-047, TASK-061, TASK-062
  - **Acceptance:** Handler tests pin REQ-001 c5 (empty outcome), c6 (REVIEW_INCOMPLETE refusal result) and c1 (review rows in structuredContent).
  - **Requirement(s):** REQ-001 c1, c3, c5, c6
  - **Verification:** `Q exec node --import tsx --test src/mcp/testability.tools.spec.ts`; `Q typecheck`; `Q exec biome check src/mcp/testability.tools.ts src/mcp/testability.tools.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-067: MCP tools qa_propose_cases, qa_edit_proposed_case, qa_approve_case
  - **Type:** controller
  - **File(s):** `tools/qa-studio/src/mcp/cases.tools.ts`, `tools/qa-studio/src/mcp/cases.tools.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/mcp/cases.tools.ts`, `tools/qa-studio/src/mcp/cases.tools.spec.ts` (planned owner `qs-w11-2`)
  - **Description:** Three handlers with the design §6 schemas and visibilities (edit is app only), calling A03 proposal and approval services through C06. On `REQUIREMENT_REF_REQUIRED`, ask through elicitation only when the client declares the elicitation capability (helper pattern tools/spec-drift/src/common/mcp/elicitation.ts:23-46), and always keep the text question as the fallback, so the handler does not depend on the S6 outcome (`sess-qa-studio-134`).
  - **Depends on:** TASK-049, TASK-050, TASK-061, TASK-062
  - **Acceptance:** Handler tests pin REQ-002 c8 (REQUIREMENT_REF_REQUIRED: elicitation with a capable client, text question without one), c2 (edit is app-only and applied) and c4 (approve returns id and path).
  - **Requirement(s):** REQ-002 c1, c2, c4, c8, c10
  - **Verification:** `Q exec node --import tsx --test src/mcp/cases.tools.spec.ts`; `Q typecheck`; `Q exec biome check src/mcp/cases.tools.ts src/mcp/cases.tools.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-068: MCP tool qa_coverage
  - **Type:** controller
  - **File(s):** `tools/qa-studio/src/mcp/coverage.tools.ts`, `tools/qa-studio/src/mcp/coverage.tools.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/mcp/coverage.tools.ts`, `tools/qa-studio/src/mcp/coverage.tools.spec.ts` (planned owner `qs-w11-3`)
  - **Description:** Handler (model + app, Coverage view) with optional requirement_ref filter, calling A07 through C06.
  - **Depends on:** TASK-051, TASK-061, TASK-062
  - **Acceptance:** Handler tests pin REQ-005 c1 (rows, gaps, orphans, counts, invalid_cases, results_note in structuredContent).
  - **Requirement(s):** REQ-005 c1, c3, c10
  - **Verification:** `Q exec node --import tsx --test src/mcp/coverage.tools.spec.ts`; `Q typecheck`; `Q exec biome check src/mcp/coverage.tools.ts src/mcp/coverage.tools.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-069: MCP tools qa_project and qa_requirements
  - **Type:** controller
  - **File(s):** `tools/qa-studio/src/mcp/project.tools.ts`, `tools/qa-studio/src/mcp/project.tools.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/mcp/project.tools.ts`, `tools/qa-studio/src/mcp/project.tools.spec.ts` (planned owner `qs-w11-4`)
  - **Description:** qa_project returns root and source, config state, effective locations, allowlist with review state, results locations, harness adapter availability; qa_requirements lists references through A09.
  - **Depends on:** TASK-046, TASK-048, TASK-061
  - **Acceptance:** Handler tests pin REQ-007 c6 and c8 (root and source named) and REQ-009 c3 (available false without .harness).
  - **Requirement(s):** REQ-007 c6, c8; REQ-009 c1, c3
  - **Verification:** `Q exec node --import tsx --test src/mcp/project.tools.spec.ts`; `Q typecheck`; `Q exec biome check src/mcp/project.tools.ts src/mcp/project.tools.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-070: MCP tool qa_next_page
  - **Type:** controller
  - **File(s):** `tools/qa-studio/src/mcp/paging.tools.ts`, `tools/qa-studio/src/mcp/paging.tools.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/mcp/paging.tools.ts`, `tools/qa-studio/src/mcp/paging.tools.spec.ts` (planned owner `qs-w11-5`)
  - **Description:** Return page >= 2 of a stored result with the same shape; expired → RESULT_EXPIRED fault.
  - **Depends on:** TASK-061, TASK-027
  - **Acceptance:** Handler tests pin REQ-006 c2 (page 2 returned, expired id refused).
  - **Requirement(s):** REQ-006 c2
  - **Verification:** `Q exec node --import tsx --test src/mcp/paging.tools.spec.ts`; `Q typecheck`; `Q exec biome check src/mcp/paging.tools.ts src/mcp/paging.tools.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-071: MCP prompts provider (qa-review, qa-cases)
  - **Type:** controller
  - **File(s):** `tools/qa-studio/src/mcp/qa.prompts.ts`, `tools/qa-studio/src/mcp/qa.prompts.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/mcp/qa.prompts.ts`, `tools/qa-studio/src/mcp/qa.prompts.spec.ts` (planned owner `qs-w11-6`)
  - **Description:** Nest provider registering the prompt definitions of TASK-031 and TASK-032 with @nestjs/mcp prompt decorators (pattern tools/spec-drift/src/audit/audit.prompts.ts:21-28).
  - **Depends on:** TASK-031, TASK-032
  - **Acceptance:** Provider tests pin REQ-001 c1 and REQ-002 c1 (both prompts listed with their argsSchema).
  - **Requirement(s):** REQ-001 c1; REQ-002 c1
  - **Verification:** `Q exec node --import tsx --test src/mcp/qa.prompts.spec.ts`; `Q typecheck`; `Q exec biome check src/mcp/qa.prompts.ts src/mcp/qa.prompts.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-072: MCP App resources (testability, cases, coverage)
  - **Type:** controller
  - **File(s):** `tools/qa-studio/src/mcp/views.resources.ts`, `tools/qa-studio/src/mcp/views.resources.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/mcp/views.resources.ts`, `tools/qa-studio/src/mcp/views.resources.spec.ts` (planned owner `qs-w11-7`)
  - **Description:** Register `ui://qa-studio/testability.html`, `cases.html`, `coverage.html` with RESOURCE_MIME_TYPE via readAppHtml (triage added in TASK-102).
  - **Depends on:** TASK-062
  - **Acceptance:** Tests pin REQ-001 c3, REQ-002 c2, REQ-005 c4 (three resources listed with the MIME type).
  - **Requirement(s):** REQ-001 c3; REQ-002 c2; REQ-005 c4
  - **Verification:** `Q exec node --import tsx --test src/mcp/views.resources.spec.ts`; `Q typecheck`; `Q exec biome check src/mcp/views.resources.ts src/mcp/views.resources.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-073: View: testability
  - **Type:** controller
  - **File(s):** `tools/qa-studio/ui/testability.html`, `tools/qa-studio/ui/testability/main.ts`, `tools/qa-studio/ui/testability/render.spec.ts`
  - **Writable scope:** `tools/qa-studio/ui/testability.html`, `tools/qa-studio/ui/testability` (planned owner `qs-w11-8`)
  - **Description:** Testability view: criteria table with verdict, reason and rewrite for the PO; counts by verdict; paging.
  - **Depends on:** TASK-064, TASK-063
  - **Acceptance:** render.spec.ts pins REQ-001 c3 (every criterion row and rewrite rendered from a fixture result).
  - **Requirement(s):** REQ-001 c3
  - **Verification:** `Q exec node --import tsx --test ui/testability/render.spec.ts`; `Q typecheck`; `Q build`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files. Views render structuredContent only; all text escaped; no network except the host bridge.
- [ ] TASK-074: View: cases
  - **Type:** controller
  - **File(s):** `tools/qa-studio/ui/cases.html`, `tools/qa-studio/ui/cases/main.ts`, `tools/qa-studio/ui/cases/render.spec.ts`
  - **Writable scope:** `tools/qa-studio/ui/cases.html`, `tools/qa-studio/ui/cases` (planned owner `qs-w11-9`)
  - **Description:** Cases view: proposed cases with editable fields calling qa_edit_proposed_case, an Approve button calling qa_approve_case, approved cases for the reference.
  - **Depends on:** TASK-064, TASK-063
  - **Acceptance:** render.spec.ts pins REQ-002 c2 (proposed cases editable, approve control present, approved ids shown).
  - **Requirement(s):** REQ-002 c2
  - **Verification:** `Q exec node --import tsx --test ui/cases/render.spec.ts`; `Q typecheck`; `Q build`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files. Views render structuredContent only; all text escaped; no network except the host bridge.
- [x] TASK-075: View: coverage <!-- 2026-12-05 rebuilt (TL option b), confidence 0.8; uncertainty: markup and testids reconstructed (original source lost, only coverage.html CSS and serve.e2e `coverage-row` survive); browser e2e skipped (Chromium not installed); verified on Node 24.22.3, not 24.22.2 -->
  - **Type:** controller
  - **File(s):** `tools/qa-studio/ui/coverage.html`, `tools/qa-studio/ui/coverage/main.ts`, `tools/qa-studio/ui/coverage/render.spec.ts`
  - **Writable scope:** `tools/qa-studio/ui/coverage.html`, `tools/qa-studio/ui/coverage` (planned owner `qs-w11-10`)
  - **Description:** Coverage view: requirement → case → test → last result rows, gaps highlighted, orphans and invalid files listed, counts header.
  - **Depends on:** TASK-064, TASK-063
  - **Acceptance:** render.spec.ts pins REQ-005 c4 (rows and gaps rendered) and c2 (none shown for missing results).
  - **Requirement(s):** REQ-005 c2, c4
  - **Verification:** `Q exec node --import tsx --test ui/coverage/render.spec.ts`; `Q typecheck`; `Q build`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files. Views render structuredContent only; all text escaped; no network except the host bridge.
- [ ] TASK-076: serve host page with AppBridge
  - **Type:** controller
  - **File(s):** `tools/qa-studio/ui/serve-host/index.html`, `tools/qa-studio/ui/serve-host/main.ts`, `tools/qa-studio/ui/serve-host/tabs.spec.ts`
  - **Writable scope:** `tools/qa-studio/ui/serve-host` (planned owner `qs-w11-11`)
  - **Description:** Built unconditionally (Tech Lead `sess-qa-studio-134`) on the provisional S3 evidence of TASK-003: headless Chromium rendered the view and Ping replied through AppBridge. The `/text` fallback (TASK-078) is still built; the human S3 run (TASK-009) may later require rework, an accepted risk. Bridge host page: one tab per view, each a sandboxed iframe of the built single-file view, `AppBridge` wired to a browser MCP client on `/mcp`; CSP script-src self plus the inlined view.
  - **Depends on:** TASK-064, TASK-063
  - **Acceptance:** tabs.spec.ts pins REQ-006 c3 (four tabs map to the four ui:// resources) and the iframe carries `sandbox="allow-scripts"` without allow-same-origin.
  - **Requirement(s):** REQ-006 c3
  - **Verification:** `Q exec node --import tsx --test ui/serve-host/tabs.spec.ts`; `Q typecheck`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.

### Wave 12: P2 app module, /text fallback

- [ ] TASK-077: Nest app module and stdio bootstrap (P2 tools)
  - **Type:** controller
  - **File(s):** `tools/qa-studio/src/app.module.ts`, `tools/qa-studio/src/main.ts`
  - **Writable scope:** `tools/qa-studio/src/app.module.ts`, `tools/qa-studio/src/main.ts` (planned owner `qs-w12-1`)
  - **Description:** AppModule registers the P2 tools, prompts and resources and provides application services by factory; main.ts builds the stdio MCP server with logs to stderr only, server `instructions` naming the tool sequences of §3.2 (S2 fallback).
  - **Depends on:** TASK-066, TASK-067, TASK-068, TASK-069, TASK-070, TASK-071, TASK-072
  - **Acceptance:** `pnpm typecheck` and `pnpm test` exit 0 and a smoke spec boots the module without stdout output.
  - **Requirement(s):** REQ-006 c5; REQ-007 c3
  - **Verification:** `Q typecheck`; `Q test`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-078: /text/<view> escaped HTML fallback
  - **Type:** controller
  - **File(s):** `tools/qa-studio/src/serve/text-views.controller.ts`, `tools/qa-studio/src/serve/text-views.controller.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/serve/text-views.controller.ts`, `tools/qa-studio/src/serve/text-views.controller.spec.ts` (planned owner `qs-w12-2`)
  - **Description:** Serve `/text/testability|cases|coverage|triage` as `<pre>` escaped text summaries with no script and a CSP that forbids scripts; coverage and triage recomputed from disk, testability and cases from this process.
  - **Depends on:** TASK-061, TASK-051, TASK-065
  - **Acceptance:** Tests pin REQ-006 c7 (text equals the tool summary, no <script> in the response) and REQ-006 c4 (guard applied).
  - **Requirement(s):** REQ-006 c7, c4
  - **Verification:** `Q exec node --import tsx --test src/serve/text-views.controller.spec.ts`; `Q typecheck`; `Q exec biome check src/serve/text-views.controller.ts src/serve/text-views.controller.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.

### Wave 13: P2 stdio route, serve app

- [ ] TASK-079: bin stdio route and server bundle
  - **Type:** config
  - **File(s):** `tools/qa-studio/bin/qa-studio.mjs`, `tools/qa-studio/scripts/build-server.mjs`
  - **Writable scope:** `tools/qa-studio/bin/qa-studio.mjs`, `tools/qa-studio/scripts/build-server.mjs` (planned owner `qs-w13-1`)
  - **Description:** Route no-command invocations to the stdio MCP server in dist/main.js; build-server also bundles src/main.ts.
  - **Depends on:** TASK-077, TASK-060
  - **Acceptance:** After `pnpm build`, an MCP tools/list over stdio of `node bin/qa-studio.mjs` returns the P2 tools.
  - **Requirement(s):** REQ-007 c6, c8
  - **Verification:** `Q build`; `Q exec mcp-inspector --cli node bin/qa-studio.mjs --method tools/list`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-080: serve app (loopback bind, /mcp, host page, /text)
  - **Type:** controller
  - **File(s):** `tools/qa-studio/src/serve/serve.ts`, `tools/qa-studio/src/serve/serve.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/serve/serve.ts`, `tools/qa-studio/src/serve/serve.spec.ts` (planned owner `qs-w13-2`)
  - **Description:** Nest HTTP app bound to 127.0.0.1 only (a non-loopback --host is refused), `/mcp` Streamable HTTP with the same module as stdio, `/` bridge host page (TASK-076), `/text/*` controller (always served, REQ-006 c7), guard on every route.
  - **Depends on:** TASK-077, TASK-065, TASK-078
  - **Acceptance:** Tests pin REQ-006 c4 (listen address 127.0.0.1, --host 0.0.0.0 refused), c3 (bridge page served at `/`) and c7 (`/text/<view>` served).
  - **Requirement(s):** REQ-006 c3, c4, c7
  - **Verification:** `Q exec node --import tsx --test src/serve/serve.spec.ts`; `Q typecheck`; `Q exec biome check src/serve/serve.ts src/serve/serve.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.

### Wave 14: P2 e2e, tool budgets, serve CLI

- [ ] TASK-081: E2E: review and cases over stdio
  - **Type:** test
  - **File(s):** `tools/qa-studio/test/e2e/review-cases.e2e-spec.ts`
  - **Writable scope:** `tools/qa-studio/test/e2e/review-cases.e2e-spec.ts` (planned owner `qs-w14-1`)
  - **Description:** Every REQ-001 and REQ-002 refusal code, a full propose → edit → approve flow, and a snapshot of the fixture before and after proposing (no file written while proposed).
  - **Depends on:** TASK-079
  - **Acceptance:** The e2e spec passes and each REQ-001 c5, c6 and REQ-002 c3, c4, c8, c9, c10 assertion is named in a test title.
  - **Requirement(s):** REQ-001 c5, c6; REQ-002 c3, c4, c8, c9, c10
  - **Verification:** `Q build`; `Q exec node --import tsx --test --test-concurrency=1 test/e2e/review-cases.e2e-spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files. MCP client through @modelcontextprotocol/client on stdio of the built bin; work on a temp copy of test/fixtures/project.
- [ ] TASK-082: E2E: coverage, project root and paging over stdio
  - **Type:** test
  - **File(s):** `tools/qa-studio/test/e2e/coverage-project.e2e-spec.ts`
  - **Writable scope:** `tools/qa-studio/test/e2e/coverage-project.e2e-spec.ts` (planned owner `qs-w14-2`)
  - **Description:** qa_coverage on the fixture without .harness; first text line names the root; `QA_STUDIO_PROJECT_ROOT=${workspaceFolder}` literal gives PROJECT_ROOT_INVALID; a > 8 KB result pages through qa_next_page.
  - **Depends on:** TASK-079
  - **Acceptance:** The e2e spec passes with REQ-007 c3, c6, c8, REQ-005 c1 and REQ-006 c2 named in test titles.
  - **Requirement(s):** REQ-007 c3, c6, c8; REQ-005 c1; REQ-006 c2
  - **Verification:** `Q build`; `Q exec node --import tsx --test --test-concurrency=1 test/e2e/coverage-project.e2e-spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files. MCP client through @modelcontextprotocol/client on stdio of the built bin; work on a temp copy of test/fixtures/project.
- [ ] TASK-083: Performance test: synchronous tools <= 10 s at 500 cases / 5,000 results
  - **Type:** test
  - **File(s):** `tools/qa-studio/test/perf-tools.e2e-spec.ts`
  - **Writable scope:** `tools/qa-studio/test/perf-tools.e2e-spec.ts` (planned owner `qs-w14-3`)
  - **Description:** Over stdio on a generated temp project of 500 cases and 5,000 results, time qa_coverage, qa_propose_cases (200 cases) and qa_review_testability (200 criteria); assert each <= 10 s.
  - **Depends on:** TASK-079, TASK-039
  - **Acceptance:** All three timings are <= 10 s on the developer machine.
  - **Requirement(s):** REQ-001 c4; REQ-002 c7; REQ-005 c7
  - **Verification:** `Q build`; `Q exec node --import tsx --test test/perf-tools.e2e-spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-084: CLI serve command and route
  - **Type:** controller
  - **File(s):** `tools/qa-studio/src/cli/serve.ts`, `tools/qa-studio/src/cli/cli.ts`, `tools/qa-studio/bin/qa-studio.mjs`
  - **Writable scope:** `tools/qa-studio/src/cli/serve.ts`, `tools/qa-studio/src/cli/cli.ts`, `tools/qa-studio/bin/qa-studio.mjs` (planned owner `qs-w14-4`)
  - **Description:** `serve [--port 3013] [--project]` starts TASK-080 and prints the loopback URL; router and bin learn the `serve` command.
  - **Depends on:** TASK-080, TASK-059, TASK-079
  - **Acceptance:** `node bin/qa-studio.mjs serve --port 3099` prints http://127.0.0.1:3099/ and `--host 0.0.0.0` exits 2.
  - **Requirement(s):** REQ-006 c3, c4
  - **Verification:** `Q build`; `cd tools/qa-studio && (source ~/.nvm/nvm.sh && nvm exec 24.22.2 node bin/qa-studio.mjs serve --host 0.0.0.0; test $? -eq 2)`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.

### Wave 15: P2 serve e2e

- [ ] TASK-085: E2E: serve over HTTP
  - **Type:** test
  - **File(s):** `tools/qa-studio/test/serve.e2e-spec.ts`
  - **Writable scope:** `tools/qa-studio/test/serve.e2e-spec.ts`
  - **Description:** Start serve on a free port: only 127.0.0.1 listens; Host `evil.example` and a foreign Origin get 403; `/text/coverage` equals the qa_coverage text summary and contains no script; `/` serves the bridge host page.
  - **Depends on:** TASK-084
  - **Acceptance:** The spec passes with REQ-006 c3, c4, c7 named in test titles.
  - **Requirement(s):** REQ-006 c3, c4, c7
  - **Verification:** `Q build`; `Q exec node --import tsx --test test/serve.e2e-spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.

### Wave 16: P3 automation core (Mode A and briefs, no spike gate, sess-qa-studio-236), GitHub source, P3 prompts

- [ ] TASK-086: AD04 GitHub Actions artifact source
  - **Type:** repository
  - **File(s):** `tools/qa-studio/src/adapters/github-actions.ts`, `tools/qa-studio/src/adapters/github-actions.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/adapters/github-actions.ts`, `tools/qa-studio/src/adapters/github-actions.spec.ts` (planned owner `qs-w16-1`)
  - **Description:** REST via fetch: parse a run URL or `owner/repo#id` (default repository from .git/config origin); token from GITHUB_TOKEN or GH_TOKEN only, sent only to api.github.com and its download redirects; list artifacts, download zips into memory, unzip with fflate keeping only result and report entries; caps 50 MB per artifact, 10 MB per entry, 20,000 entries; entry names never used as paths. Faults GITHUB_AUTH_MISSING, GITHUB_RUN_NOT_FOUND name the run, never the token.
  - **Depends on:** TASK-023, TASK-039, TASK-017
  - **Acceptance:** Tests with an injected fetch and the committed zip pin REQ-004 c2 (results extracted in memory, nothing written), c11 (token from env, never in any output or error) and the size caps.
  - **Requirement(s):** REQ-004 c2, c11
  - **Verification:** `Q exec node --import tsx --test src/adapters/github-actions.spec.ts`; `Q typecheck`; `Q exec biome check src/adapters/github-actions.ts src/adapters/github-actions.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-087: A04 automation service (gates, directives, brief, Bruno directive)
  - **Type:** service
  - **File(s):** `tools/qa-studio/src/application/automation.service.ts`, `tools/qa-studio/src/application/automation.service.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/application/automation.service.ts`, `tools/qa-studio/src/application/automation.service.spec.ts` (planned owner `qs-w16-2`)
  - **Description:** Gate: case must exist and be approved (`CASE_NOT_APPROVED` with its status), allowlist absent or empty → `ENV_ALLOWLIST_EMPTY` before any directive. Web: a generation brief for Playwright MCP (suggested locators, example paths, `@TC-NNN` tag rule, allowlist origins, staging rule `$TMPDIR/qa-studio/<change-key>/`, submit with qa_submit_change; the Mode A path S4 verified) when `generator` is `playwright-mcp` or absent: the default (`sess-qa-studio-390`); a Test Agents directive (plan, tag rule, allowlist, staging rule, submit) only when `generator` is `test-agents`, an explicit option the spike did not verify, which also tells the host to call again without the argument when it has no Test Agents generator. Both branches are built; no spike result is read at runtime. API: a Bruno directive (collection, environment names, meta tags rule, process.env credential rule). Unreviewed allowlist entries flagged.
  - **Depends on:** TASK-046, TASK-034, TASK-036
  - **Acceptance:** Tests pin REQ-003 c9 (non-approved refused with status), c14 (empty allowlist refused, no directive), c13 (allowlist in every brief and directive), c12 and c1 (brief returned when `generator` is absent or `playwright-mcp`, the default; Test Agents directive only for `generator: test-agents`) and c2 (Bruno directive).
  - **Requirement(s):** REQ-003 c1, c2, c9, c12, c13, c14
  - **Verification:** `Q exec node --import tsx --test src/application/automation.service.spec.ts`; `Q typecheck`; `Q exec biome check src/application/automation.service.ts src/application/automation.service.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-088: A05 reviewable change: submit, validate, diff, hold
  - **Type:** service
  - **File(s):** `tools/qa-studio/src/application/reviewable-change.service.ts`, `tools/qa-studio/src/application/reviewable-change.service.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/application/reviewable-change.service.ts`, `tools/qa-studio/src/application/reviewable-change.service.spec.ts` (planned owner `qs-w16-3`)
  - **Description:** Validate host-submitted files (<= 5, <= 1 MB): path policy D07 after realpath of the parent, case link D05, hosts D06 (warnings for dynamic URLs), credentials D06; compute a unified diff with `diff` against the current file (create or modify); hold as pending with the SHA-256 of each target at diff time; write nothing.
  - **Depends on:** TASK-018, TASK-019, TASK-020, TASK-035, TASK-046, TASK-027
  - **Acceptance:** Tests pin REQ-003 c3 (link refusals), c7 (path refused by name, not offered), c8 (host refused), c10 (credential refused) and c4 (valid change returns change_id and diff, file system untouched).
  - **Requirement(s):** REQ-003 c3, c4, c7, c8, c10; REQ-004 c9
  - **Verification:** `Q exec node --import tsx --test src/application/reviewable-change.service.spec.ts`; `Q typecheck`; `Q exec biome check src/application/reviewable-change.service.ts src/application/reviewable-change.service.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-089: Prompt text: qa-automate
  - **Type:** service
  - **File(s):** `tools/qa-studio/src/mcp/prompts/qa-automate.prompt.ts`, `tools/qa-studio/src/mcp/prompts/qa-automate.prompt.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/mcp/prompts/qa-automate.prompt.ts`, `tools/qa-studio/src/mcp/prompts/qa-automate.prompt.spec.ts` (planned owner `qs-w16-4`)
  - **Description:** Prompt `qa-automate {case_id}`: sequence qa_automate → generate as directed (staging folder only, never write in the project) → qa_submit_change → engineer decides → qa_resolve_change; open only allowlisted origins; env var names for credentials.
  - **Depends on:** none
  - **Acceptance:** Tests pin REQ-003 c4 (staging and submit rule present) and c13 (allowlist rule present).
  - **Requirement(s):** REQ-003 c1, c4, c13
  - **Verification:** `Q exec node --import tsx --test src/mcp/prompts/qa-automate.prompt.spec.ts`; `Q typecheck`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-090: Prompt text: qa-triage
  - **Type:** service
  - **File(s):** `tools/qa-studio/src/mcp/prompts/qa-triage.prompt.ts`, `tools/qa-studio/src/mcp/prompts/qa-triage.prompt.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/mcp/prompts/qa-triage.prompt.ts`, `tools/qa-studio/src/mcp/prompts/qa-triage.prompt.spec.ts` (planned owner `qs-w16-5`)
  - **Description:** Prompt `qa-triage {source?}`: sequence qa_triage, poll run_id, optional labels, qa_triage_action, and for fix-test act then qa_submit_change.
  - **Depends on:** TASK-013
  - **Acceptance:** Tests pin REQ-004 c1 and c5 (polling instruction present).
  - **Requirement(s):** REQ-004 c1, c5
  - **Verification:** `Q exec node --import tsx --test src/mcp/prompts/qa-triage.prompt.spec.ts`; `Q typecheck`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.

### Wave 17: P3 triage read, change resolution

- [ ] TASK-091: A06 triage read and grouping service
  - **Type:** service
  - **File(s):** `tools/qa-studio/src/application/triage.service.ts`, `tools/qa-studio/src/application/triage.service.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/application/triage.service.ts`, `tools/qa-studio/src/application/triage.service.spec.ts` (planned owner `qs-w17-1`)
  - **Description:** Read local paths or a GitHub run through readers and AD04, synchronously or as a job turning into run_id at 8 s; group failed results with D08 (signature over redacted text); keep a triage snapshot with group_id, label (host model labels or deterministic default), results with case link and masked evidence; unparsed files listed; log `triage_read`.
  - **Depends on:** TASK-086, TASK-041, TASK-042, TASK-021, TASK-028, TASK-027, TASK-046
  - **Acceptance:** Tests on fixtures pin REQ-004 c1 (groups), c3 (evidence masked), c5 (slow read gives run_id), c6 (completed read answers in budget), c7 (malformed file named) and c18 (connection group names host).
  - **Requirement(s):** REQ-004 c1, c2, c3, c5, c6, c7, c15, c17, c18
  - **Verification:** `Q exec node --import tsx --test src/application/triage.service.spec.ts`; `Q typecheck`; `Q exec biome check src/application/triage.service.ts src/application/triage.service.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-092: A05 change resolution (accept atomically, reject)
  - **Type:** service
  - **File(s):** `tools/qa-studio/src/application/change-resolution.service.ts`, `tools/qa-studio/src/application/change-resolution.service.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/application/change-resolution.service.ts`, `tools/qa-studio/src/application/change-resolution.service.spec.ts` (planned owner `qs-w17-2`)
  - **Description:** Accept: re-check every path with D07 and that each target SHA-256 equals the diff-time value (`CHANGE_STALE`), then FileWriter.writeAll all-or-none and return written paths; reject: discard, write nothing; expired → RESULT_EXPIRED.
  - **Depends on:** TASK-088, TASK-037
  - **Acceptance:** Tests pin REQ-003 c5 (written into the effective location on accept), c6 (reject writes nothing) and c7 (re-check refusal at accept) plus CHANGE_STALE.
  - **Requirement(s):** REQ-003 c5, c6, c7
  - **Verification:** `Q exec node --import tsx --test src/application/change-resolution.service.spec.ts`; `Q typecheck`; `Q exec biome check src/application/change-resolution.service.ts src/application/change-resolution.service.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.

### Wave 18: P3 triage actions

- [ ] TASK-093: Triage action: report-bug text
  - **Type:** service
  - **File(s):** `tools/qa-studio/src/application/triage-report-bug.ts`, `tools/qa-studio/src/application/triage-report-bug.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/application/triage-report-bug.ts`, `tools/qa-studio/src/application/triage-report-bug.spec.ts` (planned owner `qs-w18-1`)
  - **Description:** Build bug-report text from the case file (title, steps, expected) and the group evidence, all through D10; no network call; return text only.
  - **Depends on:** TASK-091
  - **Acceptance:** Tests pin REQ-004 c13 (case title, steps and masked evidence present) and c10 (no fetch called, spied).
  - **Requirement(s):** REQ-004 c10, c13
  - **Verification:** `Q exec node --import tsx --test src/application/triage-report-bug.spec.ts`; `Q typecheck`; `Q exec biome check src/application/triage-report-bug.ts src/application/triage-report-bug.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-094: Triage action: mark-flaky reviewable change
  - **Type:** service
  - **File(s):** `tools/qa-studio/src/application/triage-mark-flaky.ts`, `tools/qa-studio/src/application/triage-mark-flaky.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/application/triage-mark-flaky.ts`, `tools/qa-studio/src/application/triage-mark-flaky.spec.ts` (planned owner `qs-w18-2`)
  - **Description:** For each result in the group with a case link, build the case file with the `flaky` map (marked_at, failure_group, masked note <= 200) and submit it as one reviewable change via A05; results without a link are skipped and named with NO_LINKED_RESULT.
  - **Depends on:** TASK-091, TASK-088
  - **Acceptance:** Tests pin REQ-004 c14 (flaky added, status unchanged, unlinked named) and c9 (change pending, nothing written).
  - **Requirement(s):** REQ-004 c9, c14
  - **Verification:** `Q exec node --import tsx --test src/application/triage-mark-flaky.spec.ts`; `Q typecheck`; `Q exec biome check src/application/triage-mark-flaky.ts src/application/triage-mark-flaky.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-095: Triage action: fix-test (healer directive, healing brief, .bru regeneration)
  - **Type:** service
  - **File(s):** `tools/qa-studio/src/application/triage-fix-test.ts`, `tools/qa-studio/src/application/triage-fix-test.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/application/triage-fix-test.ts`, `tools/qa-studio/src/application/triage-fix-test.spec.ts` (planned owner `qs-w18-3`)
  - **Description:** Refuse with ENV_ALLOWLIST_EMPTY when the allowlist is absent or empty. Per failed web test: a healing brief for Playwright MCP (failed step, error, evidence, allowlist, Mode A staging rule) when `healer` is `playwright-mcp` or absent: the default (`sess-qa-studio-390`; REQ-004 c16); a healer directive with the Mode A staging rule only when `healer` is `test-agents`, an explicit option the spike did not verify, which also tells the host to call again without the argument when it has no Test Agents healer. Both branches are built; no spike result is read at runtime; per Bruno result: current .bru content and masked evidence for regeneration; every output asks the host to submit through qa_submit_change.
  - **Depends on:** TASK-091, TASK-087
  - **Acceptance:** Tests pin REQ-004 c16 (healing brief when `healer` is absent or `playwright-mcp`, the default), c12 (healer directive only for `healer: test-agents`; .bru regeneration shape) and REQ-003 c14 (empty allowlist refused).
  - **Requirement(s):** REQ-004 c12, c16, c9; REQ-003 c13, c14
  - **Verification:** `Q exec node --import tsx --test src/application/triage-fix-test.spec.ts`; `Q typecheck`; `Q exec biome check src/application/triage-fix-test.ts src/application/triage-fix-test.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.

### Wave 19: P3 MCP tools, views, conditional Mode B

- [ ] TASK-096: Mode B healer snapshot path (conditional: HEALER_MODE_B required) **[CONDITIONAL]**
  - **Type:** service
  - **File(s):** `tools/qa-studio/src/application/healer-snapshot.service.ts`, `tools/qa-studio/src/application/healer-snapshot.service.spec.ts`, `tools/qa-studio/src/application/change-resolution.service.ts`, `tools/qa-studio/src/application/triage-fix-test.ts`
  - **Writable scope:** `tools/qa-studio/src/application/healer-snapshot.service.ts`, `tools/qa-studio/src/application/healer-snapshot.service.spec.ts`, `tools/qa-studio/src/application/change-resolution.service.ts`, `tools/qa-studio/src/application/triage-fix-test.ts` (planned owner `qs-w19-1`)
  - **Condition:** Run only if spike-report.md records `HEALER_MODE_B: required on <hosts>`; otherwise set abandoned. Never applies to the generator (D-2). D-7 decided in sess-qa-studio-019.
  - **Description:** For hosts listed under HEALER_MODE_B only: before directing the healer, verify the target file has no uncommitted change by the D-7 method (sess-qa-studio-019): read `<root>/.git/index` read-only, find the entry for the repo-relative path, and compare its SHA-1 with `sha1("blob " + byteLength + "\0" + content)` of the working file; a missing entry, a mismatch or an unreadable index refuses Mode B for that file (fall back to the healing brief, REQ-004 c16); snapshot the content in memory; after the host reports done, present the diff against the snapshot as the reviewable change; accept keeps the file, reject restores the snapshot atomically.
  - **Depends on:** TASK-012, TASK-092, TASK-095
  - **Acceptance:** Tests pin REQ-004 c12 and c9 (diff presented from snapshot; reject restores byte-identical content) and the D-7 check against a real `git init` fixture index (clean file passes, modified or untracked file refused).
  - **Requirement(s):** REQ-004 c9, c12; D-2
  - **Verification:** `Q exec node --import tsx --test src/application/healer-snapshot.service.spec.ts`; `Q exec node --import tsx --test src/application/change-resolution.service.spec.ts`; `Q typecheck`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files. D-7 (sess-qa-studio-019): .git/index blob-hash comparison, read-only; never call git through child_process (boundary test); never write under .git/. Tests may run `git` in their own setup to build the fixture index, never in src/.
- [ ] TASK-097: MCP tools qa_automate, qa_submit_change, qa_resolve_change
  - **Type:** controller
  - **File(s):** `tools/qa-studio/src/mcp/automation.tools.ts`, `tools/qa-studio/src/mcp/automation.tools.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/mcp/automation.tools.ts`, `tools/qa-studio/src/mcp/automation.tools.spec.ts` (planned owner `qs-w19-2`)
  - **Description:** Handlers per design §6; qa_resolve_change accept asks for confirmation through elicitation only when the client declares the elicitation capability, and otherwise returns a text confirmation step plus the host tool-approval prompt (S6-independent, `sess-qa-studio-236`); results via C06.
  - **Depends on:** TASK-087, TASK-088, TASK-092, TASK-061
  - **Acceptance:** Handler tests pin REQ-003 c4 (submit returns diff), c5 and c6 (resolve accept/reject) and c9 (refusal result).
  - **Requirement(s):** REQ-003 c1, c2, c4, c5, c6, c9
  - **Verification:** `Q exec node --import tsx --test src/mcp/automation.tools.spec.ts`; `Q typecheck`; `Q exec biome check src/mcp/automation.tools.ts src/mcp/automation.tools.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-098: MCP tools qa_triage and qa_triage_action
  - **Type:** controller
  - **File(s):** `tools/qa-studio/src/mcp/triage.tools.ts`, `tools/qa-studio/src/mcp/triage.tools.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/mcp/triage.tools.ts`, `tools/qa-studio/src/mcp/triage.tools.spec.ts` (planned owner `qs-w19-3`)
  - **Description:** Handlers per design §6 (source | run_id | triage_id+labels; actions fix_test, report_bug, mark_flaky) calling A06 services through C06.
  - **Depends on:** TASK-091, TASK-093, TASK-094, TASK-095, TASK-061
  - **Acceptance:** Handler tests pin REQ-004 c5 (run_id polling), c3 (groups with evidence) and c13/c14 (actions routed).
  - **Requirement(s):** REQ-004 c1, c3, c5, c6, c12, c13, c14
  - **Verification:** `Q exec node --import tsx --test src/mcp/triage.tools.spec.ts`; `Q typecheck`; `Q exec biome check src/mcp/triage.tools.ts src/mcp/triage.tools.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-099: MCP prompts provider: add qa-automate and qa-triage
  - **Type:** controller
  - **File(s):** `tools/qa-studio/src/mcp/qa.prompts.ts`, `tools/qa-studio/src/mcp/qa.prompts.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/mcp/qa.prompts.ts`, `tools/qa-studio/src/mcp/qa.prompts.spec.ts` (planned owner `qs-w19-4`)
  - **Description:** Register the TASK-089 and TASK-090 prompt definitions beside the P1 prompts.
  - **Depends on:** TASK-071, TASK-089, TASK-090
  - **Acceptance:** Provider tests list all four prompts (REQ-003 c1, REQ-004 c1).
  - **Requirement(s):** REQ-003 c1; REQ-004 c1
  - **Verification:** `Q exec node --import tsx --test src/mcp/qa.prompts.spec.ts`; `Q typecheck`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-100: View: triage
  - **Type:** controller
  - **File(s):** `tools/qa-studio/ui/triage.html`, `tools/qa-studio/ui/triage/main.ts`, `tools/qa-studio/ui/triage/render.spec.ts`
  - **Writable scope:** `tools/qa-studio/ui/triage.html`, `tools/qa-studio/ui/triage` (planned owner `qs-w19-5`)
  - **Description:** Triage view: failure groups with label, signature, results with case link and masked evidence, unparsed files, and fix-test / report-bug / mark-flaky buttons calling qa_triage_action; reviewable change diffs with accept/reject.
  - **Depends on:** TASK-064, TASK-063
  - **Acceptance:** render.spec.ts pins REQ-004 c4 (groups rendered) and c3 (evidence per result shown).
  - **Requirement(s):** REQ-004 c3, c4
  - **Verification:** `Q exec node --import tsx --test ui/triage/render.spec.ts`; `Q typecheck`; `Q build`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files. Views render structuredContent only; all text escaped; no network except the host bridge.
- [ ] TASK-101: Cases view: reviewable change diff with accept and reject
  - **Type:** controller
  - **File(s):** `tools/qa-studio/ui/cases/main.ts`, `tools/qa-studio/ui/cases/render.spec.ts`
  - **Writable scope:** `tools/qa-studio/ui/cases` (planned owner `qs-w19-6`)
  - **Description:** Render a pending change (files, action, unified diff, warnings) with Accept and Reject buttons calling qa_resolve_change, and show written paths after accept.
  - **Depends on:** TASK-074
  - **Acceptance:** render.spec.ts pins REQ-003 c4 (diff shown before any write) and c6 (reject control present).
  - **Requirement(s):** REQ-003 c4, c6
  - **Verification:** `Q exec node --import tsx --test ui/cases/render.spec.ts`; `Q typecheck`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.

### Wave 20: P3 registration

- [ ] TASK-102: MCP App resource: triage view
  - **Type:** controller
  - **File(s):** `tools/qa-studio/src/mcp/views.resources.ts`, `tools/qa-studio/src/mcp/views.resources.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/mcp/views.resources.ts`, `tools/qa-studio/src/mcp/views.resources.spec.ts` (planned owner `qs-w20-1`)
  - **Description:** Register `ui://qa-studio/triage.html`.
  - **Depends on:** TASK-072, TASK-100
  - **Acceptance:** Tests list four resources (REQ-004 c4).
  - **Requirement(s):** REQ-004 c4
  - **Verification:** `Q exec node --import tsx --test src/mcp/views.resources.spec.ts`; `Q typecheck`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-103: App module: register P3 tools
  - **Type:** controller
  - **File(s):** `tools/qa-studio/src/app.module.ts`
  - **Writable scope:** `tools/qa-studio/src/app.module.ts` (planned owner `qs-w20-2`)
  - **Description:** Register automation.tools, triage.tools and the P3 services; prompts already registered by TASK-099.
  - **Depends on:** TASK-097, TASK-098, TASK-099, TASK-077
  - **Acceptance:** After `pnpm build`, tools/list over stdio returns all 13 tools of design §6.
  - **Requirement(s):** REQ-003 c1; REQ-004 c1
  - **Verification:** `Q build`; `Q exec mcp-inspector --cli node bin/qa-studio.mjs --method tools/list`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.

### Wave 21: P3 e2e, budgets, domain event logs (cross-cutting)

- [ ] TASK-104: E2E: automation and reviewable changes over stdio
  - **Type:** test
  - **File(s):** `tools/qa-studio/test/e2e/automation.e2e-spec.ts`
  - **Writable scope:** `tools/qa-studio/test/e2e/automation.e2e-spec.ts` (planned owner `qs-w21-1`)
  - **Description:** CASE_NOT_APPROVED, ENV_ALLOWLIST_EMPTY, PATH_NOT_ALLOWED, HOST_NOT_ALLOWED, CASE_LINK_INVALID, REQUIREMENT_REF_IN_TEST, CREDENTIAL_LITERAL, CHANGE_STALE; a fixture snapshot proves no file exists before accept and none after reject; accept writes into the effective location.
  - **Depends on:** TASK-103, TASK-079
  - **Acceptance:** The e2e spec passes with REQ-003 c3-c10, c14 named in test titles.
  - **Requirement(s):** REQ-003 c3, c4, c5, c6, c7, c8, c9, c10, c14
  - **Verification:** `Q build`; `Q exec node --import tsx --test --test-concurrency=1 test/e2e/automation.e2e-spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files. MCP client through @modelcontextprotocol/client on stdio of the built bin; work on a temp copy of test/fixtures/project.
- [ ] TASK-105: E2E: triage over stdio (local results)
  - **Type:** test
  - **File(s):** `tools/qa-studio/test/e2e/triage.e2e-spec.ts`
  - **Writable scope:** `tools/qa-studio/test/e2e/triage.e2e-spec.ts` (planned owner `qs-w21-2`)
  - **Description:** Local Allure and Bruno fixture triage, unparsed file named, report-bug text, mark-flaky change pending then accepted, fix-test returns brief or directive; GitHub covered by AD04 unit tests.
  - **Depends on:** TASK-103, TASK-079
  - **Acceptance:** The e2e spec passes with REQ-004 c1, c3, c7, c12, c13, c14 named in test titles.
  - **Requirement(s):** REQ-004 c1, c3, c7, c12, c13, c14
  - **Verification:** `Q build`; `Q exec node --import tsx --test --test-concurrency=1 test/e2e/triage.e2e-spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files. MCP client through @modelcontextprotocol/client on stdio of the built bin; work on a temp copy of test/fixtures/project.
- [ ] TASK-106: Performance test: triage <= 10 s on 5,000 results
  - **Type:** test
  - **File(s):** `tools/qa-studio/test/perf-triage.e2e-spec.ts`
  - **Writable scope:** `tools/qa-studio/test/perf-triage.e2e-spec.ts` (planned owner `qs-w21-3`)
  - **Description:** Generate 5,000 Allure results in a temp folder and time qa_triage over stdio; assert the completed read answers within 10 s (or a run_id is returned at 8 s and the poll completes).
  - **Depends on:** TASK-103
  - **Acceptance:** The spec passes and prints the timing.
  - **Requirement(s):** REQ-004 c5, c6
  - **Verification:** `Q build`; `Q exec node --import tsx --test test/perf-triage.e2e-spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.
- [ ] TASK-107: Domain event logs (case_approved, change_*, allowlist_refusal)
  - **Type:** service
  - **File(s):** `tools/qa-studio/src/application/case-approval.service.ts`, `tools/qa-studio/src/application/reviewable-change.service.ts`, `tools/qa-studio/src/application/change-resolution.service.ts`, `tools/qa-studio/src/application/automation.service.ts`
  - **Writable scope:** `tools/qa-studio/src/application/case-approval.service.ts`, `tools/qa-studio/src/application/reviewable-change.service.ts`, `tools/qa-studio/src/application/change-resolution.service.ts`, `tools/qa-studio/src/application/automation.service.ts` (planned owner `qs-w21-4`)
  - **Description:** Emit the design §8 events through the logger: case_approved after the write, change_proposed, change_accepted after the atomic write, change_rejected, allowlist_refusal for HOST_NOT_ALLOWED, ENV_ALLOWLIST_EMPTY and PATH_NOT_ALLOWED. Payloads carry ids and paths only.
  - **Depends on:** TASK-050, TASK-092, TASK-087, TASK-040
  - **Acceptance:** Existing service specs gain assertions that each event is logged once with a redacted payload (REQ-006 c6).
  - **Requirement(s):** REQ-006 c6
  - **Verification:** `Q test`; `Q typecheck`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001, ADR-001. No import from the kit `cli/`, no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.

### Wave 22: Kit K01, K04, tool README

- [ ] TASK-108: K01 kit MCP registration (cli/mcp/mcp.json and the kit checkout projection)
  - **Type:** config
  - **File(s):** `cli/mcp/mcp.json`, `.agents/mcp/mcp.json`
  - **Writable scope:** `cli/mcp/mcp.json`, `.agents/mcp/mcp.json` (planned owner `qs-w22-1`)
  - **Description:** Add `"qa-studio": {"type":"stdio","command":"node","args":["tools/qa-studio/bin/qa-studio.mjs"],"enabled":true}` with no env (REQ-007 c8) to cli/mcp/mcp.json, then regenerate the kit checkout copy with `node cli/bin/asdd.mjs kit self` (Node 22); `.agents/mcp/mcp.opencode.json`, `opencode.json`, `.agents/mcp/mcp.codex.toml` and `.codex/config.toml` do not exist in this checkout and must not be created by hand.
  - **Depends on:** TASK-079, TASK-011
  - **Acceptance:** `asdd kit self --check` exits 0 and both files carry the identical qa-studio entry without an env key.
  - **Requirement(s):** REQ-007 c7, c8
  - **Verification:** `source ~/.nvm/nvm.sh && nvm use >/dev/null && node cli/bin/asdd.mjs kit self --check`; `node -e "for(const f of ['cli/mcp/mcp.json','.agents/mcp/mcp.json']){const e=require('./'+f).mcpServers['qa-studio'];if(!e||e.env||e.args[0]!=='tools/qa-studio/bin/qa-studio.mjs')throw new Error(f)}"`
  - **Sub-Agent Context:** Kit side runs under Node 22 (`nvm use`). Change nothing else in cli/ (intent no-go). D-6 (KNOWN_TOOL_SERVERS) is deferred.
- [ ] TASK-109: K04 CI: add qa-studio to the tools matrix with e2e and budgets
  - **Type:** infra
  - **File(s):** `.github/workflows/harness-invariants.yml`
  - **Writable scope:** `.github/workflows/harness-invariants.yml` (planned owner `qs-w22-2`)
  - **Description:** Add `qa-studio` to the `mcp-servers` matrix (setup-node reads tools/qa-studio/.nvmrc; pnpm install, lint, build, test run as for the others) and a step `pnpm test:e2e` with `if: matrix.tool == 'qa-studio'`, which runs the e2e, serve and perf specs (10 s and 15 s budgets) on the runner.
  - **Depends on:** TASK-083, TASK-085, TASK-104, TASK-105, TASK-106, TASK-058, TASK-025, TASK-011
  - **Acceptance:** The workflow parses as YAML and the matrix line lists qa-studio; the next CI run of the job is green.
  - **Requirement(s):** REQ-005 c8; REQ-001 c4; REQ-007 c1 (D-4)
  - **Verification:** `grep -qE 'tool: \[spec-drift, jev-gate, knowledge, qa-studio\]' .github/workflows/harness-invariants.yml`; `source ~/.nvm/nvm.sh && nvm exec 24.22.2 pnpm -C tools/spec-drift exec node -e "require('yaml').parse(require('fs').readFileSync('../../.github/workflows/harness-invariants.yml','utf8'))"`
  - **Sub-Agent Context:** Mapped by D-4 (intent widened 2026-11-26). Touch only the mcp-servers job.
- [ ] TASK-110: K03 tool README (build, hosts, origins, prompts, serve, host matrix)
  - **Type:** config
  - **File(s):** `tools/qa-studio/README.md`
  - **Writable scope:** `tools/qa-studio/README.md` (planned owner `qs-w22-3`)
  - **Description:** Document: build (`nvm use`, pnpm install, pnpm build), registration per client (`cursor`, `claude-code`, `claude-desktop`) using `qa-studio config --client`, the per-host behavior matrix copied from spike-report.md (views, prompts, elicitation, Test Agents, Mode A/B), Playwright MCP `--allowed-origins` with the note that Playwright does not treat it as a security boundary, one paste-able sentence per prompt for hosts without prompts, `serve` and `/text`, the CLI commands, and the environment variables.
  - **Depends on:** TASK-012, TASK-053, TASK-084, TASK-103
  - **Acceptance:** The README names the three mandatory hosts (Cursor, Claude Desktop, Claude Code Desktop), all 13 tools, all four prompts and the --allowed-origins caveat, and lists VS Code Copilot only as deferred.
  - **Requirement(s):** REQ-006 c5; REQ-007 c6; REQ-010 c1; REQ-003 c13
  - **Verification:** `for w in Cursor 'Claude Desktop' 'Claude Code' allowed-origins qa-review qa-cases qa-automate qa-triage serve; do grep -q "$w" tools/qa-studio/README.md || { echo "missing $w"; exit 1; }; done`
  - **Sub-Agent Context:** Docs only; facts from spike-report.md and the code, never assumed.

### Wave 23: Kit K02, kit docs

- [ ] TASK-111: K02 install test: no qa-studio entry, no tools/qa-studio, not packed
  - **Type:** test
  - **File(s):** `cli/test/install.sh`
  - **Writable scope:** `cli/test/install.sh` (planned owner `qs-w23-1`)
  - **Description:** In cli/test/install.sh add `"qa-studio"` to the "project mcp.json still has" list (line ~199), add `test ! -e "$TMP/existing-app/tools/qa-studio"`, and assert `npm pack --dry-run --json` lists no `tools/qa-studio/` path.
  - **Depends on:** TASK-108
  - **Acceptance:** `bash cli/test/install.sh` exits 0 under Node 22.
  - **Requirement(s):** REQ-007 c4, c5
  - **Verification:** `source ~/.nvm/nvm.sh && nvm use >/dev/null && bash cli/test/install.sh`
  - **Sub-Agent Context:** Kit test, Node 22. Do not edit cli/src.
- [ ] TASK-112: K03 kit docs: cli/mcp/README server section and README tools row
  - **Type:** config
  - **File(s):** `cli/mcp/README.md`, `README.md`
  - **Writable scope:** `cli/mcp/README.md`, `README.md` (planned owner `qs-w23-2`)
  - **Description:** Add a qa-studio section to cli/mcp/README.md (kit-checkout only, host-level registration with absolute path and QA_STUDIO_PROJECT_ROOT, link to tools/qa-studio/README.md) and a qa-studio row to the README.md tools table.
  - **Depends on:** TASK-108, TASK-110
  - **Acceptance:** Both files mention qa-studio and link the tool README.
  - **Requirement(s):** REQ-007 c6, c7
  - **Verification:** `grep -q qa-studio cli/mcp/README.md && grep -q tools/qa-studio README.md`
  - **Sub-Agent Context:** Docs only; README.md tools row only.

### Wave 24: Acceptance and regression

- [ ] TASK-113: Host acceptance (human): QA Studio on every mandatory host **[HUMAN-RUN]**
  - **Type:** test
  - **File(s):** `.harness/specs/qa-studio/host-acceptance.md`
  - **Writable scope:** `.harness/specs/qa-studio/host-acceptance.md` (planned owner `human-task-113`)
  - **Description:** On each mandatory host (Cursor, Claude Desktop, Claude Code Desktop), register the built QA Studio with `qa-studio config --client <cursor|claude-desktop|claude-code> --project <pilot project>` and run: qa-review on a sample story, qa-cases with one approval, qa_coverage, qa-automate for one web and one API case to an accepted change, qa-triage on local results; where views do not render use the text summary and `qa-studio serve`. Evidence template: `| Host | Version | Review | Cases | Coverage | Automate web | Automate API | Triage | View or text or serve | Result |`.
  - **Depends on:** TASK-110, TASK-108, TASK-103, TASK-084
  - **Acceptance:** host-acceptance.md has a pass result for every behavior on every mandatory host through views, text or serve.
  - **Requirement(s):** REQ-006 c5; MH-01..MH-06
  - **Verification:** `node -e "const t=require('fs').readFileSync('.harness/specs/qa-studio/host-acceptance.md','utf8');for(const h of ['Cursor','Claude Desktop','Claude Code Desktop'])if(!t.includes('| '+h+' '))throw new Error('missing row: '+h)"`
  - **Sub-Agent Context:** Human-run: a coding agent cannot drive these desktop hosts. The engineer runs the steps and fills the evidence file from the template in the Description; an agent may only transcribe what the engineer reports. An item not run counts as failed (design §0). Record host versions exactly (Help > About).
- [ ] TASK-114: Slice regression: tool and kit suites green
  - **Type:** test
  - **File(s):** `none (verification only)`
  - **Writable scope:** `tools/qa-studio` (planned owner `qs-w24-1`)
  - **Description:** Run the full tool suite (lint, build, unit, e2e) under Node 24 and the kit suite and checks under Node 22; record results as this feature's evidence. No product edits: a failure reopens the owning task.
  - **Depends on:** TASK-111, TASK-112, TASK-109, TASK-107
  - **Acceptance:** Every listed command exits 0.
  - **Requirement(s):** REQ-001..REQ-010 (regression)
  - **Verification:** `Q lint`; `Q build`; `Q test`; `Q test:e2e`; `source ~/.nvm/nvm.sh && nvm use >/dev/null && npm test`; `source ~/.nvm/nvm.sh && nvm use >/dev/null && npx asdd check`
  - **Sub-Agent Context:** Read-only verification task.

### Wave 25: Project root from client roots — rule and interceptor (ADR-010)

- [ ] TASK-115: A01 server root order: variable, client root, working directory
  - **Type:** service
  - **File(s):** `tools/qa-studio/src/application/project-root.ts`, `tools/qa-studio/src/application/project-root.spec.ts`, `tools/qa-studio/src/application/project-context.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/application/project-root.ts`, `tools/qa-studio/src/application/project-root.spec.ts`, `tools/qa-studio/src/application/project-context.spec.ts` (planned owner `qs-w25-1`)
  - **Description:** Server mode of `resolveProjectRoot` (design §3.6): `QA_STUDIO_PROJECT_ROOT` when set, not blank and without a `${…}` placeholder (`env`); else the injected `clientRoot` (`client-roots`); else the injected working directory (`cwd`). `ServerProjectRootInput` takes `clientRoot?: string` and loses `kitCheckout`; `ProjectRootSource` becomes `'flag' | 'env' | 'client-roots' | 'cwd'` and `SOURCE_LABEL` follows. A set value without a `${…}` placeholder keeps the fail-closed validation (bare `$NAME`, relative path, missing directory), and so does a client root that is not a directory. CLI mode is unchanged, including fail closed on a placeholder. The module stays pure: no fs, no `process`, no URL parsing.
  - **Depends on:** TASK-026
  - **Acceptance:** Tests pin: the variable wins over a client root; a blank or `${workspaceFolder}` variable falls to the client root; with no client root it falls to the working directory; a missing absolute path in the variable and a missing client root fail closed with `PROJECT_ROOT_INVALID`; the CLI cases are unchanged.
  - **Requirement(s):** REQ-007 c6, c8, c9, c10
  - **Verification:** `Q exec node --import tsx --test src/application/project-root.spec.ts src/application/project-context.spec.ts`; `Q exec node --import tsx --test test/boundary.spec.ts`; `Q exec biome check src/application/project-root.ts src/application/project-root.spec.ts src/application/project-context.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001. No import from the kit `cli/` or from `tools/spec-drift` (re-implement, cite the origin), no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files. Read ADR-010 and `tools/spec-drift/src/config/env.schema.ts` (`optionalRoot`) first. `typecheck` fails until TASK-117 removes the `kitCheckout` callers; that is expected inside this wave.
- [ ] TASK-116: C11 `WorkspaceRoot` and the `roots/list` interceptor
  - **Type:** infrastructure
  - **File(s):** `tools/qa-studio/src/workspace/workspace-root.ts`, `tools/qa-studio/src/workspace/workspace-root.spec.ts`, `tools/qa-studio/src/workspace/client-roots.interceptor.ts`, `tools/qa-studio/src/workspace/client-roots.interceptor.spec.ts`
  - **Writable scope:** `tools/qa-studio/src/workspace` (planned owner `qs-w25-2`)
  - **Description:** Re-implement the spec-drift pattern (`tools/spec-drift/src/workspace/workspace-root.ts`, `client-roots.interceptor.ts`; ADR-001: nothing imported, origin cited in each file header). `WorkspaceRoot`: one per process, `adoptClientRoots(roots)` keeps the first `file://` root as an absolute path, `clientRoot()` returns it. `ClientRootsSync.refresh(ctx)`: asks `roots/list` only when `ctx.transport === 'stdio'` and `ctx.era === 'legacy'`, timeout 2 s; on an error or timeout it marks the client unsupported, never asks again, and warns once with a message that names the root in use and `QA_STUDIO_PROJECT_ROOT`. `ClientRootsInterceptor`: a Nest interceptor that calls `refresh` and then a hook (the per-call root resolution of TASK-117) before the handler, for MCP calls only.
  - **Depends on:** TASK-077
  - **Acceptance:** Tests pin: roots asked only over stdio in the legacy era; the first `file://` root is adopted and a later call replaces it; a non-file root is skipped; after a failure the client is asked once, the fallback root is kept and exactly one warning names the root and the variable.
  - **Requirement(s):** REQ-007 c8
  - **Verification:** `Q exec node --import tsx --test src/workspace/workspace-root.spec.ts src/workspace/client-roots.interceptor.spec.ts`; `Q exec node --import tsx --test test/boundary.spec.ts`; `Q exec biome check src/workspace`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001. No import from the kit `cli/` or from `tools/spec-drift` (re-implement, cite the origin), no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files. Guide for the cases: `tools/spec-drift/src/workspace/workspace-root.spec.ts` and `client-roots.interceptor.spec.ts`.

### Wave 26: Project root from client roots — wiring, config and docs (ADR-010)

- [ ] TASK-117: Wire the per-call root into the server; remove the kit-checkout fallback
  - **Type:** controller
  - **File(s):** `tools/qa-studio/src/app.module.ts`, `tools/qa-studio/src/app.module.spec.ts`, `tools/qa-studio/src/main.ts`, `tools/qa-studio/src/serve/serve.ts`, `tools/qa-studio/src/serve/serve.spec.ts`, `tools/qa-studio/src/cli/serve.ts`, `tools/qa-studio/src/cli/serve.spec.ts`, `tools/qa-studio/src/cli/cli.ts`, `tools/qa-studio/src/cli/cli.spec.ts`, `tools/qa-studio/src/mcp/project.tools.ts`, `tools/qa-studio/src/mcp/project.tools.spec.ts`, `tools/qa-studio/bin/qa-studio.mjs`, `tools/qa-studio/bin/mcp-stdio`, `tools/qa-studio/test/e2e/coverage-project.e2e-spec.ts`
  - **Writable scope:** `tools/qa-studio/src/app.module.ts`, `tools/qa-studio/src/app.module.spec.ts`, `tools/qa-studio/src/main.ts`, `tools/qa-studio/src/serve/serve.ts`, `tools/qa-studio/src/serve/serve.spec.ts`, `tools/qa-studio/src/cli/serve.ts`, `tools/qa-studio/src/cli/serve.spec.ts`, `tools/qa-studio/src/cli/cli.ts`, `tools/qa-studio/src/cli/cli.spec.ts`, `tools/qa-studio/src/mcp/project.tools.ts`, `tools/qa-studio/src/mcp/project.tools.spec.ts`, `tools/qa-studio/bin`, `tools/qa-studio/test/e2e/coverage-project.e2e-spec.ts` (planned owner `qs-w26-1`)
  - **Description:** One `WorkspaceRoot` per runtime and `ClientRootsInterceptor` registered as `APP_INTERCEPTOR` (design §3.6). After each refresh the runtime resolves the root once; the presenter header, `structuredContent.project`, the testability guard and `openContext()` all read that per-call result (`openContext()` builds its server input from the adopted client root instead of from the environment only). Remove `AppModuleOptions.kitCheckout`, `kitCheckoutOf`, `DEFAULT_SERVER_BIN_PATH` and the `binPath` plumbing of `bootstrap` and `serve` that only fed them; `config` keeps its own `binPath`. `qa_project` documents the sources `env`, `client-roots`, `cwd`. `bin/mcp-stdio` is the stdio launcher for GUI hosts (resolves Node from `.nvmrc`); its comment states the new root order.
  - **Depends on:** TASK-115, TASK-116, TASK-103, TASK-084
  - **Acceptance:** Over real stdio with `QA_STUDIO_PROJECT_ROOT=${workspaceFolder}`, a client that answers `roots/list` gets `Project root: <its root> (from client-roots).` from `qa_project`, and a second call after the client changes its root reports the new one; a client without roots gets the working directory with source `cwd`; an absolute missing path still gives `PROJECT_ROOT_INVALID` on every tool; nothing but protocol messages reaches stdout.
  - **Requirement(s):** REQ-007 c6, c8, c9, c10, c11
  - **Verification:** `Q typecheck`; `Q exec node --import tsx --test src/app.module.spec.ts src/mcp/project.tools.spec.ts src/serve/serve.spec.ts src/cli/serve.spec.ts src/cli/cli.spec.ts`; `Q build`; `Q exec node --import tsx --test --test-concurrency=1 test/e2e/coverage-project.e2e-spec.ts`; `Q exec node --import tsx --test test/boundary.spec.ts`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001. No import from the kit `cli/` or from `tools/spec-drift` (re-implement, cite the origin), no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files. The `app.module.spec.ts` case "AppModule with an invalid project root" used `${workspaceFolder}` to prove the fault; it now proves resolution through client roots, and the fault case moves to an absolute missing path. Say why in the spec.
- [ ] TASK-118: `config --client` follows the open project; README and kit MCP README
  - **Type:** controller
  - **File(s):** `tools/qa-studio/src/cli/config.ts`, `tools/qa-studio/src/cli/config.spec.ts`, `tools/qa-studio/README.md`, `cli/mcp/README.md`, `.agents/mcp/README.md`
  - **Writable scope:** `tools/qa-studio/src/cli/config.ts`, `tools/qa-studio/src/cli/config.spec.ts`, `tools/qa-studio/README.md`, `cli/mcp/README.md`, `.agents/mcp/README.md` (planned owner `qs-w26-2`)
  - **Description:** ADR-010 decision 5, as `tools/spec-drift/src/cli/client-config.ts`. Without `--project`: `cursor` prints `QA_STUDIO_PROJECT_ROOT` as `${workspaceFolder}`, `claude-code` prints `claude mcp add qa-studio -e QA_STUDIO_PROJECT_ROOT="$PWD" -- <node> <bin>` (no `--scope user`), `claude-desktop` prints no `env`. With `--project`: the absolute path, as before. Stderr says whether the entry pins a root or follows the open project, and still gives the Playwright MCP origins from the CLI-resolved project. README: remove "one entry per project", document the resolution order and `qa_project` as the way to see the active root; the kit MCP README states the same in its qa-studio paragraph.
  - **Depends on:** TASK-115, TASK-053, TASK-110
  - **Acceptance:** Tests pin the table of ADR-010 decision 5 for the three clients, with and without `--project`; the README names the order `QA_STUDIO_PROJECT_ROOT`, client roots, working directory, and `qa_project`, and no longer contains `qa-studio-<project>`.
  - **Requirement(s):** REQ-010 c1; REQ-007 c6, c8, c9
  - **Verification:** `Q exec node --import tsx --test src/cli/config.spec.ts`; `Q exec biome check src/cli/config.ts src/cli/config.spec.ts`; `for w in 'client roots' qa_project 'working directory' workspaceFolder; do grep -q "$w" tools/qa-studio/README.md || { echo "missing $w"; exit 1; }; done; ! grep -q 'qa-studio-<project>' tools/qa-studio/README.md`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001. No import from the kit `cli/` or from `tools/spec-drift` (re-implement, cite the origin), no child_process/vm/worker_threads, `.harness` only in src/adapters/harness-requirements.ts (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts with the codes of design §3.3. Test names carry REQ-NNN. Run Biome --write only on the named files.

### Wave 27: Testability view only for a finished review (`sess-qa-studio-489`)

- [ ] TASK-119: `qa_review_testability` without a view; `qa_show_review` opens the Testability view once
  - **Type:** controller
  - **File(s):** `tools/qa-studio/src/mcp/testability.tools.ts`, `tools/qa-studio/src/mcp/testability.tools.spec.ts`, `tools/qa-studio/src/application/testability-review.service.ts`, `tools/qa-studio/src/application/testability-review.service.spec.ts`, `tools/qa-studio/src/mcp/output-schemas.ts`, `tools/qa-studio/src/mcp/output-schemas.spec.ts`, `tools/qa-studio/src/mcp/prompts/qa-review.prompt.ts`, `tools/qa-studio/src/mcp/prompts/qa-review.prompt.spec.ts`, `tools/qa-studio/src/app.module.ts`, `tools/qa-studio/src/app.module.spec.ts`, `tools/qa-studio/test/e2e/review-cases.e2e-spec.ts`, `tools/qa-studio/README.md`
  - **Writable scope:** `tools/qa-studio/src/mcp/testability.tools.ts`, `tools/qa-studio/src/mcp/testability.tools.spec.ts`, `tools/qa-studio/src/application/testability-review.service.ts`, `tools/qa-studio/src/application/testability-review.service.spec.ts`, `tools/qa-studio/src/mcp/output-schemas.ts`, `tools/qa-studio/src/mcp/output-schemas.spec.ts`, `tools/qa-studio/src/mcp/prompts/qa-review.prompt.ts`, `tools/qa-studio/src/mcp/prompts/qa-review.prompt.spec.ts`, `tools/qa-studio/src/app.module.ts`, `tools/qa-studio/src/app.module.spec.ts`, `tools/qa-studio/test/e2e/review-cases.e2e-spec.ts`, `tools/qa-studio/README.md` (planned owner `qs-w27-1`)
  - **Description:** Hosts open a tool's linked view on every call, so the Testability view appeared for the criteria to judge and for each refusal (design §5.1). Remove the view `_meta` from `qa_review_testability`; its accepted result names `qa_show_review` and the `review_id`. Add the tool `qa_show_review {review_id}`, linked to the Testability view: it reads the stored review through A02 (`show`) and returns the review payload (`stage: review`, rows, counts), or `RESULT_EXPIRED` for an unknown or expired review. Same split as `tools/spec-drift/src/pr-review/pr-review.tools.ts` (work tools without a view, `pr_review_status` with the dashboard), re-implemented. Update the `qa-review` prompt, the server instructions, the README tool table and the tool-count pins (14 tools).
  - **Depends on:** TASK-066, TASK-103, TASK-081
  - **Acceptance:** tools/list shows `qa_review_testability` with no `ui` meta and `qa_show_review` linked to `ui://qa-studio/testability.html`; after an accepted review `qa_show_review` returns the same rows and counts; an unknown id is a `RESULT_EXPIRED` fault; the prompt and the instructions name the third step.
  - **Requirement(s):** REQ-001 c3, c7; REQ-006 c5
  - **Verification:** `Q typecheck`; `Q exec node --import tsx --test src/mcp/testability.tools.spec.ts src/application/testability-review.service.spec.ts src/mcp/output-schemas.spec.ts src/mcp/prompts/qa-review.prompt.spec.ts src/mcp/qa.prompts.spec.ts src/app.module.spec.ts`; `Q build`; `Q exec node --import tsx --test --test-concurrency=1 test/e2e/review-cases.e2e-spec.ts`; `grep -q qa_show_review tools/qa-studio/README.md`
  - **Sub-Agent Context:** Toolchain: Node 24.22.2 via `nvm exec 24.22.2` (pnpm 12.12.1 is installed only there; 24.22.3 has no pnpm), ADR-001. No import from the kit `cli/` or from `tools/spec-drift`, no child_process/vm/worker_threads (test/boundary.spec.ts enforces). Errors are QaRefusal/QaFault from src/domain/errors.ts. Test names carry REQ-NNN. Run Biome --write only on the named files.

---

## Human-run spike and acceptance tasks

| Task | Item | Needs from the engineer | Evidence file |
|---|---|---|---|
| TASK-004 | Spike S1 (human): MCP App views render per host | real hosts or browsers as listed in the Description, about 15–30 min per host | `.harness/specs/qa-studio/spike/S1-views.md` |
| TASK-005 | Spike S2 (human): MCP prompts usable as slash commands per host | real hosts or browsers as listed in the Description, about 15–30 min per host | `.harness/specs/qa-studio/spike/S2-prompts.md` |
| TASK-006 | Spike S6 (human): elicitation support per host | real hosts or browsers as listed in the Description, about 15–30 min per host | `.harness/specs/qa-studio/spike/S6-elicitation.md` |
| TASK-007 | Spike S7 (human): variable expansion and URL server entries | real hosts or browsers as listed in the Description, about 15–30 min per host | `.harness/specs/qa-studio/spike/S7-config.md` |
| TASK-008 | Spike S5 (human): Playwright Test Agents per host and --allowed-origins | real hosts or browsers as listed in the Description, about 15–30 min per host | `.harness/specs/qa-studio/spike/S5-test-agents.md` |
| TASK-009 | Spike S3 (human): serve bridge in Chrome, Firefox and Safari | real hosts or browsers as listed in the Description, about 15–30 min per host | `.harness/specs/qa-studio/spike/S3-bridge.md` |
| TASK-010 | Spike S4 (human): can generator and healer writes be held until acceptance (Mode A) | real hosts or browsers as listed in the Description, about 15–30 min per host | `.harness/specs/qa-studio/spike/S4-held-writes.md` |
| TASK-113 | Host acceptance (human): QA Studio on every mandatory host | real hosts or browsers as listed in the Description, about 15–30 min per host | `.harness/specs/qa-studio/host-acceptance.md` |

## Conditional tasks

| Task | Runs when | Otherwise |
|---|---|---|
| TASK-096 Mode B healer | spike-report records `HEALER_MODE_B: required` (D-7 decided, `sess-qa-studio-019`) | `abandoned` (spike-report records `not-required`, `sess-qa-studio-389`); the healer uses the healing brief with Mode A (REQ-004 c16) |
| TASK-087 / TASK-095 branches | not conditional: both branches are built; `playwright-mcp` (the brief, verified by S4) is the default and `test-agents` an explicit, unverified option (`sess-qa-studio-390`) | spike-report: `GENERATOR_PATH: brief-only`, `HEALER_PATH: brief-only` |

## Decisions needed (Tech Lead)

- **D-7 (decided, `sess-qa-studio-019`):** the Mode B clean-target check compares the file's git blob hash with its `.git/index` entry, read-only, no process (TASK-096).
- Planned owners accepted (`sess-qa-studio-019`); the coordinator may rename them at dispatch.

## Dependency Graph (Waves)

```mermaid
flowchart TD
  subgraph W0_1["Wave 0.1: P0 spike — foundation (agent)"]
    W0_1n["001 002"]
  end
  subgraph W0_2["Wave 0.2: P0 spike — bridge build and human runs I (S1, S2, S5, S6, S7)"]
    W0_2n["003 004 005 006 007 008"]
  end
  subgraph W0_3["Wave 0.3: P0 spike — human runs II (S3, S4)"]
    W0_3n["009 010"]
  end
  subgraph W0_4["Wave 0.4: P0 spike — report, P1/P2 exit"]
    W0_4n["011"]
  end
  subgraph W1["Wave 1: P1 foundation — scaffold; S4 outcome and spike teardown"]
    W1n["012 013"]
  end
  subgraph W2["Wave 2: P1 domain and infrastructure, tier 1"]
    W2n["014 015 016 017 018 019 020 021 022 023 024 025 026 027 028 029 030 031 032"]
  end
  subgraph W3["Wave 3: P1 domain tier 2, adapters, result fixtures, logger"]
    W3n["033 034 035 036 037 038 039 040"]
  end
  subgraph W4["Wave 4: P1 readers, scanners, coverage rule, application tier 1"]
    W4n["041 042 043 044 045 046 047 048 049"]
  end
  subgraph W5["Wave 5: P1 application tier 2, config CLI"]
    W5n["050 051 052 053"]
  end
  subgraph W6["Wave 6: P1 init writer, coverage and check CLI"]
    W6n["054 055 056"]
  end
  subgraph W7["Wave 7: P1 init CLI, check budget"]
    W7n["057 058"]
  end
  subgraph W8["Wave 8: P1 CLI router"]
    W8n["059"]
  end
  subgraph W9["Wave 9: P1 bin and CLI build"]
    W9n["060"]
  end
  subgraph W10["Wave 10: P2 foundation — presenter, MCP App helpers, view build, serve guard (no spike gate, sess-qa-studio-134)"]
    W10n["061 062 063 064 065"]
  end
  subgraph W11["Wave 11: P2 MCP tools, prompts, views"]
    W11n["066 067 068 069 070 071 072 073 074 075 076"]
  end
  subgraph W12["Wave 12: P2 app module, /text fallback"]
    W12n["077 078"]
  end
  subgraph W13["Wave 13: P2 stdio route, serve app"]
    W13n["079 080"]
  end
  subgraph W14["Wave 14: P2 e2e, tool budgets, serve CLI"]
    W14n["081 082 083 084"]
  end
  subgraph W15["Wave 15: P2 serve e2e"]
    W15n["085"]
  end
  subgraph W16["Wave 16: P3 automation core (Mode A and briefs, no spike gate, sess-qa-studio-236), GitHub source, P3 prompts"]
    W16n["086 087 088 089 090"]
  end
  subgraph W17["Wave 17: P3 triage read, change resolution"]
    W17n["091 092"]
  end
  subgraph W18["Wave 18: P3 triage actions"]
    W18n["093 094 095"]
  end
  subgraph W19["Wave 19: P3 MCP tools, views, conditional Mode B"]
    W19n["096 097 098 099 100 101"]
  end
  subgraph W20["Wave 20: P3 registration"]
    W20n["102 103"]
  end
  subgraph W21["Wave 21: P3 e2e, budgets, domain event logs (cross-cutting)"]
    W21n["104 105 106 107"]
  end
  subgraph W22["Wave 22: Kit K01, K04, tool README"]
    W22n["108 109 110"]
  end
  subgraph W23["Wave 23: Kit K02, kit docs"]
    W23n["111 112"]
  end
  subgraph W24["Wave 24: Acceptance and regression"]
    W24n["113 114"]
  end
  W0_1n --> W0_2n
  W0_2n --> W0_3n
  W0_1n --> W0_3n
  W0_2n --> W0_4n
  W0_3n --> W0_4n
  W0_3n --> W1n
  W0_4n --> W1n
  W1n --> W2n
  W2n --> W3n
  W2n --> W4n
  W3n --> W4n
  W4n --> W5n
  W2n --> W5n
  W3n --> W5n
  W5n --> W6n
  W2n --> W6n
  W3n --> W6n
  W6n --> W7n
  W3n --> W7n
  W5n --> W8n
  W6n --> W8n
  W7n --> W8n
  W8n --> W9n
  W2n --> W10n
  W3n --> W10n
  W1n --> W10n
  W9n --> W10n
  W4n --> W11n
  W10n --> W11n
  W5n --> W11n
  W2n --> W11n
  W11n --> W12n
  W10n --> W12n
  W5n --> W12n
  W12n --> W13n
  W9n --> W13n
  W10n --> W13n
  W13n --> W14n
  W3n --> W14n
  W8n --> W14n
  W14n --> W15n
  W2n --> W16n
  W3n --> W16n
  W4n --> W16n
  W1n --> W16n
  W16n --> W17n
  W4n --> W17n
  W2n --> W17n
  W3n --> W17n
  W17n --> W18n
  W16n --> W18n
  W1n --> W19n
  W17n --> W19n
  W18n --> W19n
  W16n --> W19n
  W10n --> W19n
  W11n --> W19n
  W11n --> W20n
  W19n --> W20n
  W12n --> W20n
  W20n --> W21n
  W13n --> W21n
  W5n --> W21n
  W17n --> W21n
  W16n --> W21n
  W3n --> W21n
  W13n --> W22n
  W0_4n --> W22n
  W14n --> W22n
  W15n --> W22n
  W21n --> W22n
  W7n --> W22n
  W2n --> W22n
  W1n --> W22n
  W5n --> W22n
  W20n --> W22n
  W22n --> W23n
  W22n --> W24n
  W20n --> W24n
  W14n --> W24n
  W23n --> W24n
  W21n --> W24n
  subgraph W25["Wave 25: Project root from client roots — rule and interceptor (ADR-010)"]
    W25n["115 116"]
  end
  subgraph W26["Wave 26: Project root from client roots — wiring, config and docs (ADR-010)"]
    W26n["117 118"]
  end
  W2n --> W25n
  W12n --> W25n
  W25n --> W26n
  subgraph W27["Wave 27: Testability view only for a finished review"]
    W27n["119"]
  end
  W11n --> W27n
  W20n --> W27n
  W14n --> W27n
  W20n --> W26n
  W14n --> W26n
  W5n --> W26n
  W22n --> W26n
```

Task-level edges are the **Depends on** lines; the graph is acyclic by construction (every dependency points to an earlier wave, checked by the planning generator).

## Requirements Coverage

| Requirement | Criterion | Task(s) |
|---|---|---|
| REQ-001 | c1 | TASK-015, TASK-031, TASK-033, TASK-047, TASK-066, TASK-071 |
| REQ-001 | c2 | TASK-031, TASK-033, TASK-047 |
| REQ-001 | c3 | TASK-062, TASK-063, TASK-066, TASK-072, TASK-073, TASK-119 |
| REQ-001 | c4 | TASK-083, TASK-109 |
| REQ-001 | c5 | TASK-015, TASK-047, TASK-066, TASK-081 |
| REQ-001 | c7 | TASK-119 |
| REQ-001 | c6 | TASK-033, TASK-047, TASK-066, TASK-081 |
| REQ-002 | c1 | TASK-032, TASK-049, TASK-067, TASK-071 |
| REQ-002 | c2 | TASK-049, TASK-063, TASK-067, TASK-072, TASK-074 |
| REQ-002 | c3 | TASK-027, TASK-049, TASK-081 |
| REQ-002 | c4 | TASK-034, TASK-037, TASK-050, TASK-067, TASK-081 |
| REQ-002 | c5 | TASK-030, TASK-050 |
| REQ-002 | c6 | TASK-020, TASK-050 |
| REQ-002 | c7 | TASK-083 |
| REQ-002 | c8 | TASK-001, TASK-006, TASK-032, TASK-049, TASK-067, TASK-081 |
| REQ-002 | c9 | TASK-014, TASK-049, TASK-081 |
| REQ-002 | c10 | TASK-049, TASK-067, TASK-081 |
| REQ-003 | c1 | TASK-002, TASK-008, TASK-035, TASK-087, TASK-089, TASK-097, TASK-099, TASK-103 |
| REQ-003 | c2 | TASK-035, TASK-087, TASK-097 |
| REQ-003 | c3 | TASK-035, TASK-088, TASK-104 |
| REQ-003 | c4 | TASK-001, TASK-006, TASK-010, TASK-012, TASK-088, TASK-089, TASK-097, TASK-101, TASK-104 |
| REQ-003 | c5 | TASK-037, TASK-092, TASK-097, TASK-104 |
| REQ-003 | c6 | TASK-092, TASK-097, TASK-101, TASK-104 |
| REQ-003 | c7 | TASK-018, TASK-037, TASK-088, TASK-092, TASK-104 |
| REQ-003 | c8 | TASK-019, TASK-088, TASK-104 |
| REQ-003 | c9 | TASK-087, TASK-097, TASK-104 |
| REQ-003 | c10 | TASK-020, TASK-088, TASK-104 |
| REQ-003 | c11 | TASK-025 |
| REQ-003 | c12 | TASK-002, TASK-008, TASK-010, TASK-087 |
| REQ-003 | c13 | TASK-008, TASK-087, TASK-089, TASK-095, TASK-110 |
| REQ-003 | c14 | TASK-046, TASK-087, TASK-095, TASK-104 |
| REQ-004 | c1 | TASK-021, TASK-023, TASK-039, TASK-041, TASK-042, TASK-090, TASK-091, TASK-098, TASK-099, TASK-103, TASK-105 |
| REQ-004 | c2 | TASK-086, TASK-091 |
| REQ-004 | c3 | TASK-091, TASK-098, TASK-100, TASK-105 |
| REQ-004 | c4 | TASK-063, TASK-100, TASK-102 |
| REQ-004 | c5 | TASK-028, TASK-090, TASK-091, TASK-098, TASK-106 |
| REQ-004 | c6 | TASK-091, TASK-098, TASK-106 |
| REQ-004 | c7 | TASK-039, TASK-041, TASK-042, TASK-091, TASK-105 |
| REQ-004 | c8 | TASK-025 |
| REQ-004 | c9 | TASK-088, TASK-094, TASK-095, TASK-096 |
| REQ-004 | c10 | TASK-093 |
| REQ-004 | c11 | TASK-017, TASK-086 |
| REQ-004 | c12 | TASK-002, TASK-010, TASK-012, TASK-095, TASK-096, TASK-098, TASK-105 |
| REQ-004 | c13 | TASK-093, TASK-098, TASK-105 |
| REQ-004 | c14 | TASK-034, TASK-094, TASK-098, TASK-105 |
| REQ-004 | c15 | TASK-021, TASK-039, TASK-091 |
| REQ-004 | c16 | TASK-002, TASK-008, TASK-010, TASK-012, TASK-095 |
| REQ-004 | c17 | TASK-021, TASK-091 |
| REQ-004 | c18 | TASK-021, TASK-039, TASK-091 |
| REQ-005 | c1 | TASK-023, TASK-041, TASK-042, TASK-043, TASK-044, TASK-045, TASK-051, TASK-055, TASK-068, TASK-082 |
| REQ-005 | c2 | TASK-041, TASK-045, TASK-051, TASK-075 |
| REQ-005 | c3 | TASK-029, TASK-035, TASK-043, TASK-044, TASK-045, TASK-051, TASK-068 |
| REQ-005 | c4 | TASK-063, TASK-072, TASK-075 |
| REQ-005 | c5 | TASK-056, TASK-059, TASK-060 |
| REQ-005 | c6 | TASK-045, TASK-051, TASK-056 |
| REQ-005 | c7 | TASK-083 |
| REQ-005 | c8 | TASK-058, TASK-109 |
| REQ-005 | c9 | TASK-029, TASK-034, TASK-045, TASK-051 |
| REQ-005 | c10 | TASK-046, TASK-051, TASK-055, TASK-068 |
| REQ-006 | c1 | TASK-016, TASK-061, TASK-064 |
| REQ-006 | c2 | TASK-016, TASK-027, TASK-061, TASK-064, TASK-070, TASK-082 |
| REQ-006 | c3 | TASK-003, TASK-007, TASK-009, TASK-011, TASK-076, TASK-080, TASK-084, TASK-085 |
| REQ-006 | c4 | TASK-003, TASK-009, TASK-065, TASK-078, TASK-080, TASK-084, TASK-085 |
| REQ-006 | c5 | TASK-001, TASK-004, TASK-005, TASK-011, TASK-013, TASK-031, TASK-061, TASK-062, TASK-077, TASK-110, TASK-113 |
| REQ-006 | c6 | TASK-017, TASK-040, TASK-061, TASK-107 |
| REQ-006 | c7 | TASK-003, TASK-009, TASK-011, TASK-078, TASK-080, TASK-085 |
| REQ-006 | c8 | TASK-017, TASK-041, TASK-042 |
| REQ-007 | c1 | TASK-023, TASK-025, TASK-109 |
| REQ-007 | c2 | TASK-018, TASK-023, TASK-025, TASK-036, TASK-038 |
| REQ-007 | c3 | TASK-029, TASK-077, TASK-082 |
| REQ-007 | c4 | TASK-111 |
| REQ-007 | c5 | TASK-111 |
| REQ-007 | c6 | TASK-001, TASK-007, TASK-026, TASK-053, TASK-060, TASK-069, TASK-079, TASK-082, TASK-110, TASK-112, TASK-115, TASK-117, TASK-118 |
| REQ-007 | c7 | TASK-108, TASK-112 |
| REQ-007 | c8 | TASK-026, TASK-069, TASK-079, TASK-082, TASK-108, TASK-115, TASK-116, TASK-117, TASK-118 |
| REQ-007 | c9 | TASK-115, TASK-117, TASK-118 |
| REQ-007 | c10 | TASK-115, TASK-117 |
| REQ-007 | c11 | TASK-061, TASK-069, TASK-117 |
| REQ-008 | c1 | TASK-022, TASK-043, TASK-044, TASK-052, TASK-057, TASK-059 |
| REQ-008 | c2 | TASK-054, TASK-057 |
| REQ-008 | c3 | TASK-054 |
| REQ-008 | c4 | TASK-046 |
| REQ-008 | c5 | TASK-022, TASK-029, TASK-043, TASK-044, TASK-052 |
| REQ-008 | c6 | TASK-024, TASK-054 |
| REQ-008 | c7 | TASK-052, TASK-057 |
| REQ-008 | c8 | TASK-022, TASK-044, TASK-052, TASK-057 |
| REQ-009 | c1 | TASK-014, TASK-038, TASK-048, TASK-069 |
| REQ-009 | c2 | TASK-038 |
| REQ-009 | c3 | TASK-038, TASK-048, TASK-069 |
| REQ-010 | c1 | TASK-007, TASK-053, TASK-110, TASK-118 |
| REQ-010 | c2 | TASK-053, TASK-059 |

Every criterion of REQ-001…REQ-010 (requirements 1.2.7) maps to at least one task; TASK-114 re-runs all of them.

## Gate record

- **QG-TPL-04:** design.md Status READY (design gate WARN acknowledged, `sess-qa-studio-016`). Not triggered.
- **Task planning confidence 0.89 → QG-TPL-01 PASS.** Uncertainty factors (QG-DEC-10): (1) external spike outcomes S3, S4 and S5 decide two conditional tasks and the branches of TASK-087/TASK-095 (−0.05); (2) TASK-039 must produce vendor-real Allure and Bruno output by running third-party tools outside the repo, and the parsers depend on it (−0.03); (3) the slice is large — 114 tasks across 28 waves with a long P1 chain — so wave estimates are coarse (−0.03). D-7 is decided (`sess-qa-studio-019`), which removes the earlier −0.02.
- **SP-002 Tech Debt Cleanup Gate → PASS (QG-DEB-04).** First evaluation (`sess-qa-studio-018`) was BLOCK: 3 load-sensitive p99 ≤ 50 ms tests failed in the full suite. Remediated by slice `latency-tests-hotfix` (DONE: the three files run in a serial `--test-concurrency=1` step; thresholds unchanged; failure-log signature `test-suite:latency-p99-under-parallel-load` marked fixed). Re-run `npm test` under Node 22.23.3: exit 0, 368/368 and 135/135 pass, 0 failures.
