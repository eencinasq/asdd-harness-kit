# QA Studio host acceptance (TASK-113, human-run)

**Author:** asdd-implementation-agent (runbook and template); results filled by the engineer
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent)

Status: NOT RUN · Slice `qa-studio` · REQ-006 c5 (mandatory v1 hosts), REQ-007, REQ-010 · Spike results:
[spike-report.md](spike-report.md)

An agent cannot drive these desktop hosts: the engineer runs every step and fills the table; an agent may only
transcribe what the engineer reports. A row left as `TODO` fails the task verification. Record the host version from
Help > About. Keep screenshots outside the repo and cite their path in Notes.

## 0. Prepare (once)

```bash
# 1. Build QA Studio (Node 24.22.2 from tools/qa-studio/.nvmrc)
cd /Users/eencinas/workspace/cencommerce/asdd-harness-kit/tools/qa-studio
source ~/.nvm/nvm.sh && nvm use && pnpm install && pnpm build

# 2. A pilot project OUTSIDE the repo (QA Studio writes there on accept): the fixture project plus real results
rm -rf ~/qa-studio-pilot && cp -R test/fixtures/project ~/qa-studio-pilot
mkdir -p ~/qa-studio-pilot/results
cp -R test/fixtures/results/allure-results test/fixtures/results/bruno ~/qa-studio-pilot/results/
printf '\nresults_locations:\n  playwright_allure: [results/allure-results]\n  bruno: [results/bruno/bruno.json]\n' >> ~/qa-studio-pilot/qa/qa-studio.yaml
cd ~/qa-studio-pilot && git init -q && git add -A && git commit -qm pilot   # so `git status` shows any write

# 3. Print the registration for each host (absolute paths, QA_STUDIO_PROJECT_ROOT); paste as shown below
cd /Users/eencinas/workspace/cencommerce/asdd-harness-kit/tools/qa-studio
node bin/qa-studio.mjs config --client cursor --project ~/qa-studio-pilot
```

Optional sanity check: `node bin/qa-studio.mjs check --project ~/qa-studio-pilot` exits 0 and prints the gaps.

## 1. Register per host (user level), then fully quit and reopen the host

Paths below are what `config --client` printed on this machine (2026-11-26); replace `/Users/eencinas/qa-studio-pilot`
if you used another pilot folder. Merge into the existing file; do not delete other servers.

**Cursor**: `~/.cursor/mcp.json`, key `mcpServers`:

```json
"qa-studio": {
  "command": "/Users/eencinas/.nvm/versions/node/v24.22.2/bin/node",
  "args": ["/Users/eencinas/workspace/cencommerce/asdd-harness-kit/tools/qa-studio/bin/qa-studio.mjs"],
  "env": { "QA_STUDIO_PROJECT_ROOT": "/Users/eencinas/qa-studio-pilot" }
}
```

**Claude Desktop**: `~/Library/Application Support/Claude/claude_desktop_config.json`, key `mcpServers`: the same
entry as Cursor.

**Claude Code (Desktop and CLI share the user scope)**:

```bash
claude mcp add --scope user qa-studio \
  -e QA_STUDIO_PROJECT_ROOT=/Users/eencinas/qa-studio-pilot \
  -- /Users/eencinas/.nvm/versions/node/v24.22.2/bin/node /Users/eencinas/workspace/cencommerce/asdd-harness-kit/tools/qa-studio/bin/qa-studio.mjs
claude mcp list   # expect qa-studio ✓ Connected
```

Also register Playwright MCP restricted to the pilot origins (see tools/qa-studio/README.md, `--allowed-origins`) if
you want the host to actually generate a test; QA Studio itself never runs tests.

## 2. Scenario per host (about 15–20 min each)

Use the prompt menu where the host has prompts (all three do, spike S2), else paste the sentence from the README.
Where a view does not render (Claude Desktop, spike S1), use the text summary and `qa-studio serve` (step 7).

1. **Review**: run `qa-review` on this story text:
   `## Acceptance criteria\n- AC-1: a user with a valid password signs in\n- AC-2: a wrong password shows an error`.
   Expect one verdict per criterion; a rewrite for any non-verifiable one.
2. **Cases**: run `qa-cases` with requirement reference `PROJ-142`; edit one proposed case and approve it. Expect a
   new `qa/cases/PROJ-142/TC-NNN.yaml` in the pilot (`git status` shows exactly that file). Approving it again is refused.
3. **Coverage**: call `qa_coverage`. Expect rows for PROJ-142, the TC-004 gap, one orphan, TC-900 invalid, and the
   last results read from `results/`.
4. **Automate, web**: run `qa-automate` for `TC-004`. Expect the **generation brief** (default `playwright-mcp`).
   Let the host write the test into the staging folder only and submit with `qa_submit_change`; `git status` in the
   pilot stays empty until you accept; accept (confirm) and see the test file appear under `tests/e2e/`.
5. **Automate, API**: run `qa-automate` for `TC-003` (Bruno). Expect the Bruno directive; submit and reject once
   (nothing written), then submit and accept.
6. **Triage**: run `qa-triage` (local results). Expect 3 groups (catalog signature, host `127.0.0.1:4599`, Bruno
   `session.bru`) and the malformed file named as unparsed. Try `report_bug` on the Bruno group (text only) and
   `mark_flaky` on it (pending change; reject it).
7. **View or text or serve**: note whether the views rendered in the host. On Claude Desktop (and anywhere a view does
   not render) run `cd /Users/eencinas/workspace/cencommerce/asdd-harness-kit/tools/qa-studio && node bin/qa-studio.mjs serve --project ~/qa-studio-pilot`, open the printed
   `http://127.0.0.1:3013/` in a browser, open Coverage and Triage, and check `/text/coverage`.

After each host: `cd ~/qa-studio-pilot && git status` (only accepted files changed), then `git checkout -- . && git clean -fd`
before the next host.

## 3. Evidence (one row per mandatory host; replace each `TODO ` prefix with the real row)

Result per column: `pass`, `fail` (say why in Notes) or `not-run` (counts as failed). Version from Help > About.

| Host | Version | Review | Cases | Coverage | Automate web | Automate API | Triage | View or text or serve | Result |
|---|---|---|---|---|---|---|---|---|---|
| TODO Cursor | | | | | | | | | |
| TODO Claude Desktop | | | | | | | | | |
| TODO Claude Code Desktop | | | | | | | | | |

## Notes

## Cleanup

Remove the `qa-studio` entries from each host (`claude mcp remove --scope user qa-studio` for Claude Code) unless you
keep using QA Studio, and `rm -rf ~/qa-studio-pilot`.
