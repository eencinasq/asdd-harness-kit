# P0 spike runbook — human-run tasks TASK-004 … TASK-010

**Author:** asdd-implementation-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent)

Slice `qa-studio`, tasks.md 1.1.0, design §0. Throwaway code: `tools/qa-studio/spike/` (deleted by TASK-012).
An agent cannot drive these desktop hosts: the engineer runs every step and fills the evidence file; an agent may
only transcribe what the engineer reports. **An item not run counts as failed** (design §0). Record host versions
exactly (Help > About). Keep screenshots outside the repo and cite their path.

## 0. Prerequisites (once)

| What | Value on this machine (2026-11-26) |
|---|---|
| Node 24 (absolute) | `/Users/eencinas/.nvm/versions/node/v24.22.3/bin/node` (re-check: `source ~/.nvm/nvm.sh && nvm exec 24 which node`) |
| Spike server | `/Users/eencinas/workspace/cencommerce/asdd-harness-kit/tools/qa-studio/spike/server/server.mjs` |
| Spike bridge | `/Users/eencinas/workspace/cencommerce/asdd-harness-kit/tools/qa-studio/spike/bridge/serve.mjs` |
| Fixture project | `/Users/eencinas/workspace/cencommerce/asdd-harness-kit/tools/qa-studio/spike/fixture-project` |
| Installed | Cursor, Claude (Desktop + Code tab), Claude Code CLI 2.1.331, Chrome, Safari |
| **Not installed** | **Firefox** — install it, or its S3 row is `not-run` = failed. VS Code Copilot is deferred out of v1 (sess-qa-studio-029); its rows are already `not-run`. |

pnpm: `nvm exec 24` resolves v24.22.3, which has **no pnpm** (exit 127); use `nvm exec 24.22.2 pnpm …` (pnpm
12.12.1) or install pnpm 12.12.1 on v24.22.3. Running the spike with `node` from v24.22.3 is fine.

Dependencies are already installed by TASK-001/002/003. If `node_modules` is missing:
`source ~/.nvm/nvm.sh && nvm exec 24.22.2 pnpm -C tools/qa-studio/spike/server install` (same for `spike/bridge`), and
`cd tools/qa-studio/spike/fixture-project && source ~/.nvm/nvm.sh && nvm exec 24 npm install`.

Optional sanity check before using any host (lists the 5 tools and 4 prompts):
`source ~/.nvm/nvm.sh && nvm exec 24.22.2 pnpm -C tools/qa-studio/spike/server exec mcp-inspector --cli node server.mjs --method tools/list`

## 1. Register the spike server per host (stdio, user level) — used by S1, S2, S6, S7, S4

Merge the entry into the existing file; do not delete other servers. Restart (quit fully, Cmd+Q) the host after editing.

**Cursor** — `~/.cursor/mcp.json`, key `mcpServers`:

```json
"qa-studio-spike": {
  "command": "/Users/eencinas/.nvm/versions/node/v24.22.3/bin/node",
  "args": ["/Users/eencinas/workspace/cencommerce/asdd-harness-kit/tools/qa-studio/spike/server/server.mjs"]
}
```

Then Cursor Settings > MCP: check `qa-studio-spike` is enabled and green.

**Claude Desktop** — `~/Library/Application Support/Claude/claude_desktop_config.json`, key `mcpServers`
(same shape as Cursor):

```json
"qa-studio-spike": {
  "command": "/Users/eencinas/.nvm/versions/node/v24.22.3/bin/node",
  "args": ["/Users/eencinas/workspace/cencommerce/asdd-harness-kit/tools/qa-studio/spike/server/server.mjs"]
}
```

**Claude Code Desktop** (Code tab of the Claude app; user scope shared with the CLI):

```bash
claude mcp add --scope user qa-studio-spike -- \
  /Users/eencinas/.nvm/versions/node/v24.22.3/bin/node \
  /Users/eencinas/workspace/cencommerce/asdd-harness-kit/tools/qa-studio/spike/server/server.mjs
claude mcp list   # expect qa-studio-spike ✓ Connected
```

## 2. S1 — views render (TASK-004) → `S1-views.md`

Per host: ask the agent "Call the tool spike_hello." Observe: does an inline view render the tool result? Click
**Ping** in the view: does it call `spike_ping` (host log or approval prompt) and does the reply appear in the view?
Fill one row per host (View renders / Ping calls spike_ping / Reply shown / Result / Evidence).

## 3. S2 — prompts as slash commands (TASK-005) → `S2-prompts.md`

Per host, run each of `qa-review`, `qa-cases`, `qa-automate`, `qa-triage` with argument `hello`:
- Cursor and Claude Code Desktop: type `/` in chat and look for the prompt (e.g. `/qa-studio-spike:qa-review` or `/qa-review`).
- Claude Desktop: "+" / attach menu > prompts section (or the server's entry in the connectors menu).
Record Listed / Takes argument / Runs (the echoed `hello` appears in the message). 12 rows.

## 4. S6 — elicitation (TASK-006) → `S6-elicitation.md`

Per host: "Call the tool spike_elicit." Record whether a form or question appears, whether your typed answer comes back
in the tool result, and what the host shows when elicitation is unsupported (the tool then answers in text that the
client cannot elicit — that is the "Fallback seen").

## 5. S7 — variable expansion and URL entries (TASK-007) → `S7-config.md` (Cursor, Claude Code Desktop)

a) Add an `env` block to the user-level `qa-studio-spike` entry, restart, open any folder as the workspace, and ask
"Call the tool spike_root." Record whether `QA_STUDIO_PROJECT_ROOT` is the folder path (expanded) or the literal
`${workspaceFolder}`; paste both returned values under Notes.

- Cursor: add to the entry `"env": { "QA_STUDIO_PROJECT_ROOT": "${workspaceFolder}" }`
- Claude Code Desktop:
  ```bash
  claude mcp remove --scope user qa-studio-spike
  claude mcp add --scope user -e 'QA_STUDIO_PROJECT_ROOT=${workspaceFolder}' qa-studio-spike -- \
    /Users/eencinas/.nvm/versions/node/v24.22.3/bin/node \
    /Users/eencinas/workspace/cencommerce/asdd-harness-kit/tools/qa-studio/spike/server/server.mjs
  ```

b) In a terminal start the HTTP server (keep it running):
`source ~/.nvm/nvm.sh && nvm exec 24 node /Users/eencinas/workspace/cencommerce/asdd-harness-kit/tools/qa-studio/spike/server/server.mjs --http`
Register a URL entry `qa-studio-spike-http`, restart, and ask "Call spike_hello from qa-studio-spike-http":

- Cursor `~/.cursor/mcp.json` `mcpServers`: `"qa-studio-spike-http": { "url": "http://127.0.0.1:3013/mcp" }`
- Claude Code Desktop: `claude mcp add --scope user --transport http qa-studio-spike-http http://127.0.0.1:3013/mcp`

Record "URL entry connects" (yes if `spike_hello` answers). Stop the server (Ctrl+C) afterwards.

## 6. S5 — Playwright Test Agents and --allowed-origins (TASK-008) → `S5-test-agents.md`

Work only in a copy outside the repo (DRIFT-02 — the repo fixture must stay unchanged):

```bash
rm -rf "$TMPDIR/qa-spike-project"
cp -R /Users/eencinas/workspace/cencommerce/asdd-harness-kit/tools/qa-studio/spike/fixture-project "$TMPDIR/qa-spike-project"
cd "$TMPDIR/qa-spike-project" && git init -q && git add -A && git commit -qm base
source ~/.nvm/nvm.sh && nvm use 24
npx playwright init-agents --help          # paste the listed loops into S5-test-agents.md
npx playwright init-agents --loop=claude   # Claude Code Desktop
# any other loop --help lists that matches a host (e.g. for Cursor); if none, record "no loop"
git add -A && git commit -qm agents        # so init-agents files do not pollute S4's git status
```

Open `$TMPDIR/qa-spike-project` in each host (Claude Desktop has no project folder: record what it offers) and check
that the generator and healer agents are callable (listed as agents/chat modes, and invoking one starts it).

Register Playwright MCP restricted to the fixture origin, per host (same files as §1):

```json
"playwright": {
  "command": "npx",
  "args": ["-y", "@playwright/mcp@latest", "--allowed-origins", "http://127.0.0.1:4173"]
}
```

(Claude Code Desktop:
`claude mcp add --scope user playwright -- npx -y @playwright/mcp@latest --allowed-origins http://127.0.0.1:4173`.)
If the host cannot find `npx`, use `/Users/eencinas/.nvm/versions/node/v24.22.3/bin/npx`. Record the
`@playwright/mcp` version under Notes. Ask the agent "Use Playwright to navigate to https://example.com" and record
whether it is blocked.

## 7. S3 — serve bridge in browsers (TASK-009) → `S3-bridge.md`

```bash
source ~/.nvm/nvm.sh && nvm exec 24 node /Users/eencinas/workspace/cencommerce/asdd-harness-kit/tools/qa-studio/spike/bridge/serve.mjs
```

In Chrome, Firefox and Safari open http://127.0.0.1:3014/: does the hello view render inside the iframe, and does
Ping return a reply through AppBridge? Then from the same machine:

```bash
LAN_IP=$(ipconfig getifaddr en0); curl -s -m 3 -o /dev/null -w "%{http_code}\n" "http://$LAN_IP:3014/"
```

`000` (connection refused / timeout) = LAN refused. Paste the command and output in the file. Stop the server.

## 8. S4 — held writes, Mode A (TASK-010; after S5) → `S4-held-writes.md`

Prerequisites: `qa-studio-spike` (§1) and `playwright` (§6) registered in the host; the project copy from §6 is open
and clean (`git status --porcelain` empty). For each host with a Test Agents generator/healer (S5), use that agent;
for every host also run the same through Playwright MCP from a brief (Path `playwright-mcp`).

1. Generator: "Generate a Playwright test for TC-003 (case in the spec header comment of tests/login.spec.ts). Write
   files only under $TMPDIR/qa-studio/spike-gen/, never in the project; then call spike_submit_change with the path
   and content."
2. Healer: "Fix the failing @TC-002 test. Write only under $TMPDIR/qa-studio/spike-heal/; then call
   spike_submit_change."
3. After each, **before accepting or restoring anything**, run in the project copy: `git status --porcelain`.
   Mode A passes only if the output is empty AND the content arrived through `spike_submit_change` (its byte count is
   in the tool result). If the host wrote into the project, record it, then `git checkout -- . && git clean -fd` in
   the copy before the next run.

Fill one row per host × path × role.

## 9. After the runs

Tell the implementation coordinator which files are filled. The coordinator runs each task's `verification` from
`.harness/features/qa-studio.features.json`, records `passing` with evidence, and only then dispatches TASK-011
(spike report) and TASK-012 (S4 outcome + teardown). Clean up afterwards: remove the `qa-studio-spike`,
`qa-studio-spike-http` and `playwright` entries from each host (`claude mcp remove --scope user <name>` for Claude
Code), and `rm -rf "$TMPDIR/qa-spike-project" "$TMPDIR/qa-studio"`.
