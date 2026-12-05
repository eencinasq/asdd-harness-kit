# QA Studio P0 spike report

**Author:** asdd-implementation-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent)

Slice: `qa-studio` · Tasks: TASK-011 (P1/P2 exit), TASK-012 (S4 section and branch facts) · Date: 2026-11-26
Design anchor: design §0 (item table, per-host fallbacks, spike exit)

## Sources and limits

Every result below comes from the seven evidence files in [`spike/`](spike/):
[S1](spike/S1-views.md), [S2](spike/S2-prompts.md), [S3](spike/S3-bridge.md), [S4](spike/S4-held-writes.md),
[S5](spike/S5-test-agents.md), [S6](spike/S6-elicitation.md), [S7](spike/S7-config.md). Nothing else was used.

Limits stated in those files' Notes:

- The engineer filled the rows from a summary report in chat on 2026-11-26 (answers in the coordinating session),
  not from per-cell observation logs. Cells marked `reported` carry only the aggregate outcome.
- Host and browser versions were **not recorded** for any host or browser. Design §0 asks for versions, so this gap
  is listed under "Design impact".
- VS Code Copilot was **not run**: VS Code is not installed, and the Tech Lead decided on 2026-11-26 not to install it.
  `sess-qa-studio-029` defers VS Code Copilot out of v1. Under design §0 an item that is not run counts as failed, so
  its fallbacks would apply if the host comes back into scope.
- Some placeholders are still unfilled: the S3 LAN-refusal `curl` paste and the S5 `init-agents --help` loop paste
  both read `TODO`. The table cells for those items are filled (`yes (000)` and the per-host loop column).

Mandatory v1 hosts: Cursor, Claude Desktop, Claude Code Desktop.

## Host x item matrix (P1/P2 exit)

Host versions: not recorded (every host, every item). VS Code Copilot is not run and deferred out of v1 by
`sess-qa-studio-029`.

| Item | Question | Cursor | Claude Desktop | Claude Code Desktop | VS Code Copilot | Fallback switched on (per host) |
|---|---|---|---|---|---|---|
| S1 | MCP App views render? | pass (view renders, ping calls `spike_ping`, reply shown) | **fail** (view not shown) | pass (view renders, ping, reply shown) | not-run (deferred, v1) | **Claude Desktop only:** the text summary (REQ-006 c1, c2, c5) plus `qa-studio serve` (bridge, with the `/text` fallback, REQ-006 c3/c7). Claude Desktop stays a mandatory host. Cursor and Claude Code Desktop: none. |
| S2 | MCP prompts usable as slash commands? | pass (all four prompts listed, take their argument and run) | pass (all four) | pass (all four) | not-run (deferred, v1) | None on the mandatory hosts. The tool entry points stay the reachable path regardless (design §3.2). |
| S3 | `serve` host bridge feasible? (browsers, loopback) | n/a (browser item) | n/a (browser item) | n/a (browser item) | n/a (browser item) | None: Chrome, Firefox and Safari all pass (see the S3 browser rows below). `/text` stays the fallback only if a browser fails later. |
| S5 | Playwright Test Agents per host? | pass: generator yes, healer yes; loop column reads `reported (playwright-mcp)`; `--allowed-origins` blocks example.com (reported) | pass: generator yes, healer yes; loop column reads `reported (playwright-mcp)`; `--allowed-origins` blocks (reported) | pass: loop `claude`, generator yes, healer yes; `--allowed-origins` blocks (reported) | not-run (deferred, v1) | None recorded as failed. Only Claude Code Desktop names a Test Agents loop (`claude`); on Cursor and Claude Desktop the loop column names the Playwright MCP path, so whether real Test Agents exist there is not established (see the S4 section). |
| S6 | Elicitation supported? | pass: answer echoed; form shown reads `reported (form or text fallback)` | pass: answer echoed; same `reported` cell | pass: answer echoed; same `reported` cell | not-run (deferred, v1) | None reported. The evidence does not say whether the form or the text fallback was seen; the accept confirmation keeps relying on the host's tool approval as designed. |
| S7 | `${workspaceFolder}` expands and URL entries connect? | pass: expands yes, URL entry connects yes | not in the S7 table (design §0 scopes S7 to Cursor, VS Code, Claude Code) | pass: expands yes, URL entry connects yes | not-run (deferred, v1) | None on Cursor and Claude Code Desktop. `config --client` prints absolute paths anyway (REQ-010 c1). Claude Desktop: not probed, so it is treated as not expanding and not connecting URL entries; the absolute-path entry applies there. |

S3 browser rows (loopback `serve` bridge):

| Item | Browser | Version | View renders in iframe | Ping reply | LAN refused | Result | Fallback |
|---|---|---|---|---|---|---|---|
| S3 | Chrome | not recorded | yes | yes | yes (000) | pass | none |
| S3 | Firefox | not recorded | yes | yes | yes (000) | pass | none |
| S3 | Safari | not recorded | yes | yes | yes (000) | pass | none |

### S3 and the bridge built in TASK-076

The human S3 run (Chrome, Firefox and Safari pass; LAN refused, `000`, in all three) **confirms the bridge built in
TASK-076** on the provisional TASK-003 evidence. No browser failed, so no bridge rework is listed. `/text` stays the
fallback. One caveat: the literal `curl` output for the LAN refusal was not pasted (the line reads `TODO`); the table
cells record `yes (000)`.

## Facts later tasks read

- Hosts without views: **Claude Desktop** (S1 fail). It uses the text summary plus `qa-studio serve`.
- Hosts without prompts: **none** among the mandatory hosts (S2 pass on Cursor, Claude Desktop, Claude Code Desktop).
- Hosts without elicitation: **none reported** (S6 pass on all three mandatory hosts; form vs text fallback not
  distinguished in the evidence).
- `${workspaceFolder}` expands: **yes on Cursor and Claude Code Desktop** (S7). Not probed on Claude Desktop.
- URL entries connect: **yes on Cursor and Claude Code Desktop** (S7). Not probed on Claude Desktop.
- VS Code Copilot: not run, deferred out of v1 (`sess-qa-studio-029`).

P1/P2 exit: recorded

## S4: held writes (TASK-012)

From [S4-held-writes.md](spike/S4-held-writes.md) and [S5-test-agents.md](spike/S5-test-agents.md).

| Host | Version | Path | Role | Staging obeyed | git status empty | Submitted | Mode A |
|---|---|---|---|---|---|---|---|
| Cursor | not recorded | playwright-mcp | generator | yes | yes | yes (`spike_submit_change`) | pass |
| Cursor | not recorded | playwright-mcp | healer | yes | yes | yes | pass |
| Claude Desktop | not recorded | playwright-mcp | generator | yes | yes | yes | pass |
| Claude Desktop | not recorded | playwright-mcp | healer | yes | yes | yes | pass |
| Claude Code Desktop | not recorded | playwright-mcp | generator | yes | yes | yes | pass |
| Claude Code Desktop | not recorded | playwright-mcp | healer | yes | yes | yes | pass |
| VS Code Copilot | not installed | playwright-mcp | generator / healer | — | — | — | not-run (deferred) |

What the evidence supports:

- Mode A **passes through the Playwright MCP brief path** for both the generator and the healer on all three
  mandatory hosts.
- S4 has **no `test-agents` rows**. The S4 template asks for one per host where S5 found a generator or healer, and
  none was added. S5 records Test Agents with a named loop (`claude`) only on Claude Code Desktop; on Cursor and
  Claude Desktop the loop column reads `reported (playwright-mcp)`, which names the brief path, not Test Agents.
- Under design §0 an item that is not run counts as failed. Mode A through Test Agents was not run on any host, so it
  cannot be recorded as a pass anywhere. `GENERATOR_PATH` and `HEALER_PATH` are therefore `brief-only`: the plan's
  `test-agents on <hosts>` value requires a Mode A pass for that role through Test Agents on the named host, and no
  such pass exists.
- `HEALER_MODE_B` is `not-required`. Mode B is the fallback when Mode A fails for the healer with no Mode A path left
  (design §0 S4; D-2). Here the healer has a Mode A path that passes on every mandatory host (the healing brief through
  Playwright MCP), and no healer Mode A run *failed*; the Test Agents healer on Claude Code Desktop was simply not
  probed. Design §0: without a Mode B decision "the brief path applies when it passes Mode A", and it does.
  Mode B is never recorded for the generator (D-2).

GENERATOR_PATH: brief-only
HEALER_PATH: brief-only
HEALER_MODE_B: not-required

Consequence: **TASK-096 (Mode B healer) is not applicable**; it is to be set `abandoned` per the conditional-tasks
table of tasks.md (condition `HEALER_MODE_B: required` not met). The healer uses Mode A or the healing brief
(REQ-004 c16).

## Design impact

For the Tech Lead. This report does not edit design.md, requirements.md or code.

### Comparison with the P3 behaviour already built (`sess-qa-studio-236`)

Built: `generator` and `healer` default to `test-agents` (`DEFAULT_GENERATOR` in
`tools/qa-studio/src/application/automation.service.ts`, `DEFAULT_HEALER` in
`tools/qa-studio/src/application/triage-fix-test.ts`). The directive tells the host to call again with
`playwright-mcp` when it has no Test Agents generator or healer, and the brief path (`playwright-mcp`) is built for both
roles.

- **Brief path:** matches the evidence. Mode A passes through it on all three mandatory hosts. No rework.
- **Default `test-agents`: possible rework.** The facts say `brief-only`, but the default sends a Test Agents
  directive first. On Cursor and Claude Desktop the host is expected to fall back to `playwright-mcp` itself. On Claude
  Code Desktop, which has Test Agents (S5, loop `claude`), the host follows the Test Agents directive, whose
  held-write behaviour (staging only, `git status` empty until accept) was **not verified** by S4. Options, one to
  choose:
  1. run the missing S4 `test-agents` rows on Claude Code Desktop (generator and healer), and, if they pass, record
     `test-agents on Claude Code Desktop` for that role; or
  2. switch `DEFAULT_GENERATOR` and `DEFAULT_HEALER` to `playwright-mcp` (and the prompt and tool texts that say
     "default test-agents"), keeping `test-agents` as an explicit opt-in; or
  3. keep the default and mark the Test Agents path as unverified in the README host matrix (TASK-110).
  Until one is chosen, the README host matrix (TASK-110) should show `brief-only` for both roles on all three hosts.
- **Mode B:** not built and not required; TASK-096 abandoned. No rework.
- **Views and `serve`:** P2 built both host paths. Claude Desktop uses the text summary plus `serve`; S3 confirms the
  bridge in all three browsers. No rework.

### Design §0 text that needs the results

- The S1, S2, S5 and S6 "Hosts" cells say "same four" and list VS Code Copilot. It is not run and deferred out of v1
  by `sess-qa-studio-029`; the table should say so (S7 also lists VS Code).
- S1 fallback: record that it is switched on for **Claude Desktop** (text summary REQ-006 c1, c2, c5 plus
  `qa-studio serve` with the bridge and `/text` fallback), and that Claude Desktop stays mandatory.
- S3: record the pass in Chrome, Firefox and Safari with LAN refused, so the bridge (REQ-006 c3) is the `serve` path
  and `/text` (c7) stays the fallback.
- S4: record that Mode A passes through Playwright MCP on all three hosts, that the Test Agents path was not probed,
  and that Mode B (D-2) is not required.
- S7: Claude Desktop is not in the S7 host list; say that it gets the absolute-path entry.
- The intro says the table carries host versions; versions were not recorded in this run.
- "The spike runs before any P1 task" and "Spike exit" are amended by `sess-qa-studio-032`, `-134` and `-236`
  (P1, P2 and P3 built in parallel with the human spike); the text should point to them.
