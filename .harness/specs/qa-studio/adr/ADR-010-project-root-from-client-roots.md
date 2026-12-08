# ADR-010: The server follows the project the MCP client has open

**Author:** claude (Claude Code session, Tech Lead request)
**Model/Tool:** claude-fable-5-2 (Claude Code)

## Status
Accepted. Supersedes ADR-007 decisions 2 and 5 and its consequence "one entry per project". ADR-007 decisions 1, 3, 4
and 6 stand.

## Date
2026-12-08

## Context
ADR-007 decision 2 made the MCP server resolve its root as `QA_STUDIO_PROJECT_ROOT`, else the kit checkout. MCP client
roots were ignored, and an unexpanded placeholder failed closed. In use this gives two bad outcomes:
- A user-level entry with `"QA_STUDIO_PROJECT_ROOT": "${workspaceFolder}"` in a host that does not expand the
  variable (Claude Desktop, `claude_desktop_config.json`) makes **every** tool answer `PROJECT_ROOT_INVALID`.
- Without the variable, the server works on the kit checkout, never on the repository the engineer has open. One
  entry per project is the only way to use it (ADR-007 consequence), and every new project needs a new entry.

spec-drift, in the same kit, already solves this. One MCP entry follows the project the client has open
(`tools/spec-drift/src/workspace/workspace-root.ts`, `client-roots.interceptor.ts`, and `optionalRoot` in
`src/config/env.schema.ts`). An engineer who has both servers registered sees two different rules for the same
question. The Tech Lead asked for QA Studio to behave exactly as spec-drift does (`sess-qa-studio-464`).

ADR-007 rejected two alternatives that this ADR now adopts:
- "MCP client roots first (as spec-drift does)", rejected on D2 (REQ-007 c8 said the kit checkout).
- "An unexpanded placeholder counts as unset (spec-drift's choice)", rejected on D1 (a silent fallback to the kit
  checkout).

Decision drivers:
- D1 Writes never land in an unintended project (unchanged from ADR-007).
- D6 One user-level entry per host serves every project.
- D7 The same rule as spec-drift inside the kit, so one mental model covers both servers.
- D8 A host that does not expand `${workspaceFolder}` still gets a working server.
- D5 Every path in printed config is absolute (unchanged; a host variable is not a path).

## Decision
1. **Server root resolution** (replaces ADR-007 decision 2). In this order:
   1. `QA_STUDIO_PROJECT_ROOT`, when it is set, not blank, and holds no unexpanded `${…}` placeholder. Source `env`. It
      must be an absolute path of an existing directory, and a bare `$NAME` is still refused. Otherwise every tool
      answers `PROJECT_ROOT_INVALID` naming the value, with no fallback (fail closed, as before).
   2. The first `file://` root the MCP client reports for `roots/list`. Source `client-roots`. It is validated like
      the variable: a reported root that is not an existing directory fails closed.
   3. The working directory of the server process. Source `cwd`.

   A blank value, or one that still holds a `${…}` placeholder, **counts as unset** and resolution continues with
   step 2. This is `optionalRoot` of spec-drift. The kit checkout is no longer a fallback, and the `kit-checkout`
   source is removed.
2. **Client roots are refreshed before every MCP call.** An interceptor asks the client for `roots/list` before each
   tool, prompt and resource call, with a 2 s timeout. It asks only over stdio and only in the `legacy` protocol era,
   the one transport and era with a server-to-client request. When the client does not answer, the interceptor stops
   asking for the rest of the process, and logs one warning that names the root in use and says that
   `QA_STUDIO_PROJECT_ROOT` pins a repository. One `WorkspaceRoot` per process holds the adopted root.
3. **Layering.** `project-root.ts` stays pure: the adopted client root and the working directory are inputs of the
   server mode. Access to `roots/list` lives in the interceptor (delivery), never in the application layer.
4. **CLI root resolution is unchanged** (ADR-007 decision 3): `--project`, else the variable, else the working
   directory. The CLI still fails closed on a placeholder in the variable. `serve` runs the server, so its fallback
   moves from the kit checkout to the working directory, which is what the README already said for every command.
5. **`config --client`** (replaces ADR-007 decision 5), as `tools/spec-drift/src/cli/client-config.ts`:

   | Client | Without `--project` | With `--project <dir>` |
   |---|---|---|
   | `cursor` | `"env": {"QA_STUDIO_PROJECT_ROOT": "${workspaceFolder}"}` | the absolute path |
   | `claude-code` | `claude mcp add qa-studio -e QA_STUDIO_PROJECT_ROOT="$PWD" -- <abs node> <abs bin>` | `claude mcp add --scope user qa-studio -e QA_STUDIO_PROJECT_ROOT=<abs> -- …` |
   | `claude-desktop` | no `env` at all | the absolute path |

   - The command is still the absolute Node binary and the absolute `bin/qa-studio.mjs` (ADR-007 D3, D5).
   - The `"$PWD"` form drops `--scope user`. The shell expands `$PWD` when the command runs, so a user-scope entry
     would pin every project to the directory it was added from. Without the flag, Claude Code registers the entry
     for the project the engineer is in, as the spec-drift command does.
   - Stderr guidance is unchanged in content: where to paste, and the Playwright MCP `--allowed-origins` line built
     from the project the CLI resolves (`--project`, else the variable, else the working directory). It now also says
     whether the entry pins a root or follows the open project.
   - Exit codes are unchanged.
6. **The root stays visible** (ADR-007 decision 4, kept). The first line of every text summary and
   `structuredContent.project` name the root and its source, now one of `env`, `client-roots`, `cwd` (server) or
   `flag`, `env`, `cwd` (CLI). `qa_project` is the tool to ask which project is active.

## Alternatives Considered
| Option | D1 | D6 | D7 | D8 | Verdict |
|---|---|---|---|---|---|
| Variable, else client roots, else working directory; placeholder counts as unset; root named in every result (chosen) | yes, by visibility and by fail closed on a set value | yes | yes | yes | Chosen |
| Keep ADR-007: variable, else kit checkout; placeholder fails closed | yes | no: one entry per project | no | no: every tool fails in Claude Desktop | Rejected on D6, D8 |
| Client roots first, the variable only as a fallback | partly: the engineer cannot pin a project | yes | no: spec-drift lets an explicit root win | yes | Rejected on D7 |
| Placeholder counts as unset, but fall back to the kit checkout instead of the working directory | no: writes land in the kit, the exact case ADR-007 rejected | yes | no | yes | Rejected on D1, D7 |
| Refuse to write when the source is `cwd` | yes | yes | no | yes | Rejected: a host without roots that starts the server in the project (Cursor project-level entry, a terminal) would lose every write path |

**Strongest argument against:** a GUI host that reports no roots and starts servers from `/` now makes QA Studio
operate on `/` with source `cwd`, where ADR-007 would have named the kit checkout or failed closed. Nothing is
refused. This does not change the decision. The first line of every result says `Project root: / (from cwd).`, a
write under `/qa` fails on permissions on a normal machine, and the warning logged when the client does not answer
`roots/list` names the root and the variable that pins one. It is also the behavior the engineer already has with
spec-drift in the same host. ADR-007's own protection for D1 was the visible root (decision 4), and that is kept.

## Consequences
- One user-level entry per host serves every project. The README no longer tells Claude Desktop users to add an entry
  named `qa-studio-<project>`.
- An entry that already sets `QA_STUDIO_PROJECT_ROOT` to `${workspaceFolder}` starts working without an edit: Cursor
  expands it, and where a host does not, the client roots or the working directory decide.
- An entry that pins an absolute path behaves as before, including the fail-closed rule.
- The kit checkout's own entry (`node tools/qa-studio/bin/qa-studio.mjs`, no variable; K01) still works on the kit
  checkout when the host has it open: the host reports it as a root, or starts the server in it.
- REQ-007 c6 and c8 and REQ-010 c1 change (spec 1.2.6). `AppModuleOptions.kitCheckout`, `kitCheckoutOf` and the
  `binPath` plumbing that only fed them are removed.
- Every MCP call over stdio costs one local `roots/list` round trip, as in spec-drift.
- **Open risk, not decided here.** Proposals, pending reviewable changes and triage snapshots live in process memory
  with root-relative paths, and each call opens the project of that call. If the client changes its root while one
  server process holds such an item, a change prepared against project A can be accepted into project B. The stale
  check catches it only when B has a different file at the same path. Under ADR-007 the root could not change within
  a process, so this did not arise. Binding held items to the root they were created for (or dropping them when the
  root changes) is a follow-up for the Tech Lead; until then the first line of the accept result names the root.
- No code is imported from spec-drift (ADR-001). The pattern is re-implemented under `src/workspace/`, and each file
  cites its origin.

## Steering consulted
`security-rules.md`, `tech.md`, `structure.md`, `session-loop.md` (Mapped files); ADR-001, ADR-007; requirements
REQ-007 c6, c8, REQ-010 c1; `tools/spec-drift/src/workspace/workspace-root.ts`,
`tools/spec-drift/src/workspace/client-roots.interceptor.ts`, `tools/spec-drift/src/workspace/workspace.module.ts`,
`tools/spec-drift/src/config/env.schema.ts` (`optionalRoot`), `tools/spec-drift/src/cli/client-config.ts`.
