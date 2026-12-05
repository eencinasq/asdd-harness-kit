# QA Studio

QA Studio is an MCP server for QA work inside a project. It reviews the testability of acceptance criteria, proposes
test cases, writes briefs so the host agent can automate them, shows coverage, and triages test results. The host's
model and agent do the judging and the generating. QA Studio validates what they submit, shows it, and writes to the
project only after you accept.

## Build

Run these from `tools/qa-studio/`:

```sh
nvm use        # Node 24.22.2, from tools/qa-studio/.nvmrc (the bin refuses Node older than 24.22.1)
pnpm install
pnpm build     # typecheck, build the views into dist/ui, bundle dist/main.js and dist/cli.js
```

The entry point is `bin/qa-studio.mjs`. With no command it serves MCP on stdio. With a command, it runs that command
from the CLI (see [CLI commands](#cli-commands)). If the bundles are missing, it prints the build command and exits 1.

## Register QA Studio with a host

v1 has three mandatory hosts: **Cursor**, **Claude Desktop** and **Claude Code** (Claude Code Desktop). VS Code
Copilot is deferred out of v1 (`sess-qa-studio-029`), so `config` has no `vscode` client.

Print the entry for your client:

```sh
node bin/qa-studio.mjs config --client <cursor|claude-code|claude-desktop> [--project <dir>]
```

- **stdout** has the configuration to paste. It always uses absolute paths: the running Node binary
  (`process.execPath`), the absolute `bin/qa-studio.mjs`, and `QA_STUDIO_PROJECT_ROOT` set to the absolute project
  root. GUI hosts therefore do not depend on `PATH` or on `${workspaceFolder}` expanding.
- **stderr** has guidance: the project root and where it came from, where to paste the entry, a note if
  `qa/qa-studio.yaml` is invalid, and the Playwright MCP `--allowed-origins` value (see
  [Playwright MCP origins](#playwright-mcp---allowed-origins)).
- The project root is `--project`, else `QA_STUDIO_PROJECT_ROOT`, else the working directory.
- An unknown or missing `--client` exits 2 and lists the accepted values.

### Cursor (`--client cursor`)

Paste into `~/.cursor/mcp.json` at user level, so the views render. Then open Cursor Settings → MCP.

```json
{
	"mcpServers": {
		"qa-studio": {
			"command": "/abs/path/to/node",
			"args": ["/abs/path/to/tools/qa-studio/bin/qa-studio.mjs"],
			"env": { "QA_STUDIO_PROJECT_ROOT": "/abs/path/to/project" }
		}
	}
}
```

### Claude Code (`--client claude-code`)

Run the printed command in a terminal, then check it with `claude mcp list`:

```sh
claude mcp add --scope user qa-studio \
  -e QA_STUDIO_PROJECT_ROOT=/abs/path/to/project \
  -- /abs/path/to/node /abs/path/to/tools/qa-studio/bin/qa-studio.mjs
```

### Claude Desktop (`--client claude-desktop`)

The JSON shape is the same as for Cursor. Paste it into
`~/Library/Application Support/Claude/claude_desktop_config.json` (Settings → Developer → Edit Config), then quit and
reopen Claude. To add a second project, add another entry named `qa-studio-<project>`.

## Per-host behaviour

From the P0 spike ([`spike-report.md`](../../.harness/specs/qa-studio/spike-report.md)). Host versions were not
recorded. VS Code Copilot was not run and is deferred out of v1.

| Item                                                       | Cursor                                                                | Claude Desktop                                                        | Claude Code Desktop                 |
| ---------------------------------------------------------- | --------------------------------------------------------------------- | --------------------------------------------------------------------- | ----------------------------------- |
| MCP App views render (S1)                                  | yes                                                                   | **no**: use the text summary plus `qa-studio serve`                   | yes                                 |
| Prompts as slash commands (S2)                             | yes (all four)                                                        | yes (all four)                                                        | yes (all four)                      |
| Elicitation (S6)                                           | yes (answer echoed; form or text fallback not distinguished)          | yes (same)                                                            | yes (same)                          |
| Playwright Test Agents (S5)                                | generator and healer reported; the loop named the Playwright MCP path | generator and healer reported; the loop named the Playwright MCP path | generator and healer, loop `claude` |
| Mode A, held writes through Playwright MCP (S4), generator | pass                                                                  | pass                                                                  | pass                                |
| Mode A, held writes through Playwright MCP (S4), healer    | pass                                                                  | pass                                                                  | pass                                |
| Mode A through Test Agents (S4)                            | not run                                                               | not run                                                               | not run                             |
| Mode B healer                                              | not required                                                          | not required                                                          | not required                        |
| `${workspaceFolder}` expands, URL entry connects (S7)      | yes, yes                                                              | not probed (use the absolute-path entry)                              | yes, yes                            |

Spike result: `GENERATOR_PATH: brief-only`, `HEALER_PATH: brief-only`, `HEALER_MODE_B: not-required`.

Claude Desktop is still a mandatory host. MCP App views did not render there, so you work from each tool's text
summary and, when you want the views, from `qa-studio serve` in a browser. The `serve` bridge passed in Chrome,
Firefox and Safari, and requests from the LAN were refused in all three.

## Default path: Playwright MCP briefs

- `qa_automate {case_id}` for a web case returns a **generation brief** by default (`generator: playwright-mcp`). The
  host agent drives Playwright MCP from the brief.
- `qa_triage_action {action: fix_test}` for a web test returns a **healing brief** by default
  (`healer: playwright-mcp`).
- `generator: test-agents` and `healer: test-agents` are explicit options. They return a Playwright Test Agents
  directive and are meant for hosts that have Test Agents. **The spike did not verify this path** (spec 1.2.5,
  `sess-qa-studio-390`).

Either way the host writes generated files only under `$TMPDIR/qa-studio/<change-key>/` and submits them with
`qa_submit_change`. QA Studio shows the diff and writes the files into the project only on `qa_resolve_change`
with `decision: accept`.

## Playwright MCP `--allowed-origins`

Start Playwright MCP with the origins from the project's `environment_allowlist` in `qa/qa-studio.yaml`.
`qa-studio config` prints the value on stderr:

```text
Playwright MCP: start it with --allowed-origins "https://staging.example.com;https://qa.example.com" (not a security boundary).
```

Entries with `reviewed: false` are listed as unreviewed. Review them before use. If the allowlist is empty, `config`
says so and points to `qa-studio init`. Generation and healing are refused while the allowlist is empty
(`ENV_ALLOWLIST_EMPTY`).

Playwright does not treat `--allowed-origins` as a security boundary. QA Studio does its own check: it inspects the
submitted test content and refuses hosts that are not on the allowlist (`HOST_NOT_ALLOWED`). It also warns about
unreviewed hosts and dynamic URLs.

## Prompts and the sentences to paste

The server exposes four prompts: `qa-review`, `qa-cases`, `qa-automate` and `qa-triage`. Each prompt only describes a
sequence of tool calls, so you can reach every behaviour through the tools alone. All three mandatory hosts list the
prompts. On a host that does not, paste the matching sentence into the chat:

- **qa-review:** `Call qa_review_testability with the criteria below as text, judge every returned criterion on its scale, then call qa_review_testability again with {text, verdicts}, and fix and resubmit any criterion it refuses: <criteria>`
- **qa-cases:** `Call qa_propose_cases with the criteria below as text and requirement_ref <ref>; if it answers needs_requirement_ref, ask me and never invent one; then submit the proposed cases with {text, requirement_ref, cases} and wait for my approval before calling qa_approve_case: <criteria>`
- **qa-automate:** `Call qa_automate for case <TC-NNN>, generate the test as the result directs, write files only under the staging folder it names, submit them with qa_submit_change, and call qa_resolve_change only after I accept or reject the diff.`
- **qa-triage:** `Call qa_triage with source <paths or GitHub Actions run URL, or none for the configured local results>, poll with run_id while it is running, then show me the failure groups so I can pick a qa_triage_action (fix_test, report_bug or mark_flaky).`

## Tools

| Tool                    | What it does                                                                                             |
| ----------------------- | -------------------------------------------------------------------------------------------------------- |
| `qa_review_testability` | Extracts criteria, then validates and stores a testability review                                        |
| `qa_propose_cases`      | Extracts criteria with the requirement reference, then validates and holds proposed cases                |
| `qa_edit_proposed_case` | Edits a field of a proposed case (from the view)                                                         |
| `qa_approve_case`       | Approves a proposed case and writes it as `TC-NNN`                                                       |
| `qa_automate`           | Directs automation of an approved case: a generation brief, a Test Agents directive or a Bruno directive |
| `qa_submit_change`      | Validates files the host produced and holds them as a reviewable change                                  |
| `qa_resolve_change`     | Accepts (writes) or rejects (writes nothing) a pending change                                            |
| `qa_triage`             | Reads local results or a GitHub Actions run and groups failures; polls a running job; sets labels        |
| `qa_triage_action`      | Runs `fix_test`, `report_bug` or `mark_flaky` on a failure group                                         |
| `qa_coverage`           | Coverage rows, gaps and orphans per requirement                                                          |
| `qa_project`            | Project root, config state, frameworks and allowlist review state                                        |
| `qa_requirements`       | Requirement references from the optional harness adapter                                                 |
| `qa_next_page`          | The next page of any paged result                                                                        |

Every tool declares an `outputSchema` (`src/mcp/output-schemas.ts`) for its `structuredContent`. The result envelope
(`project`, `result_id`, `page`, `pages`, `outcome`) is always present; the view payload fields are optional, because a
refused result carries only the refusal and a later page carries only its slice of each paged list. The schemas are
loose objects, so a field added later never fails a client's validation. `qa_next_page` declares the envelope only.

## `serve`

```sh
node bin/qa-studio.mjs serve [--port 3013] [--host 127.0.0.1] [--project <dir>]
```

This runs QA Studio in one process, bound only to loopback (`127.0.0.1`), until Ctrl+C (SIGINT or SIGTERM). It prints
its URL on stdout. A `--host` that is not a loopback name (`127.0.0.1`, `localhost`, `::1`) is refused before anything
listens. The server checks the `Host` header (a DNS-rebinding guard) and the `Origin`. There is no login and no token.

- `/`: the bridge page, with one tab per view (Testability, Cases, Coverage, Triage). Each view runs in a sandboxed
  iframe connected to `/mcp`.
- `/mcp`: Streamable HTTP, with the same tools and prompts as stdio.
- `/text/<view>`: the text summary of `testability`, `cases`, `coverage` or `triage` as escaped HTML, with no script.
  This is the fallback when the bridge cannot be used. `/text/triage` shows the latest triage; add `?refresh=1` to read
  the results again.

## CLI commands

The project root for every command is `--project <dir>`, else `QA_STUDIO_PROJECT_ROOT`, else the working directory.
Run `qa-studio help` (or `--help`, `-h`) for the usage text. A missing or unknown command exits 2.

| Command                                                                   | Exit 0                                                          | Exit 1                                                     | Exit 2                                                          |
| ------------------------------------------------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------- | --------------------------------------------------------------- |
| `init [--project <dir>]`                                                  | detection reported; `qa/qa-studio.yaml` created or merged       | a write failed (`qa/`, `qa/cases/` or `qa/qa-studio.yaml`) | usage error                                                     |
| `coverage [--project <dir>] [--ref <requirement>]`                        | text summary printed                                            | —                                                          | usage error                                                     |
| `check [--project <dir>]`                                                 | always, whatever gaps, orphans or invalid case files it reports | —                                                          | usage error, or the project root is invalid (fails closed)      |
| `config --client <cursor\|claude-code\|claude-desktop> [--project <dir>]` | config on stdout, guidance on stderr                            | —                                                          | unknown or missing client (lists the accepted values)           |
| `serve [--port 3013] [--host 127.0.0.1] [--project <dir>]`                | the server stopped normally                                     | it cannot start (for example, the port is in use)          | usage error, a non-loopback `--host`, or an invalid `--project` |

## Environment variables

| Variable                        | Used for                                                                                                                                                                                                                                                                       |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `QA_STUDIO_PROJECT_ROOT`        | The absolute project root. `config` sets it in every client entry. If it is set but unexpanded (`${…}`, `$VAR`) or is not a directory, every tool fails closed with `PROJECT_ROOT_INVALID`, with no fallback. If the MCP server runs without it, the root is the kit checkout. |
| `GITHUB_TOKEN`, else `GH_TOKEN` | Reading a GitHub Actions run in `qa_triage`. Without either, triage of a run fails with `GITHUB_AUTH_MISSING`. The token is never echoed.                                                                                                                                      |

## What QA Studio never does

- It never runs tests or starts processes. It does not use `child_process` and does not import project or generated
  code. The host agent or CI runs the tests.
- It never writes to the project before you accept. Generated and healed files stay in staging until
  `qa_resolve_change {decision: accept}`, and a change with several files is written all at once or not at all.
  Approved cases are written by `qa_approve_case`, and `init` writes only `qa/`, `qa/cases/` and
  `qa/qa-studio.yaml`.
