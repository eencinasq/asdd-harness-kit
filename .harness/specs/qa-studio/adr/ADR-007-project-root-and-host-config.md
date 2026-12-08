# ADR-007: Project root, host configuration and Playwright MCP origins

**Author:** asdd-design-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent)

## Status
Accepted. Partly superseded by [ADR-010](ADR-010-project-root-from-client-roots.md) (2026-12-08): decisions 2 and 5
and the consequence "one entry per project" no longer hold. Decisions 1, 3, 4 and 6 stand. In decision 4, the
sources are now `env`, `client-roots`, `cwd` and `flag`; `kit-checkout` is removed.

## Date
2026-11-26

## Context
QA Studio is registered at host level, with the absolute path of the kit checkout's entry point and a project-root
environment variable (REQ-007 c6). With no variable, it operates on the kit checkout (REQ-007 c8, CON-003). The open
points are:
- the variable name (OI-4);
- AMB-010: name the root in every result, or refuse writes without a variable;
- RSK-004: restrict Playwright MCP origins in the documented host config if that is supported, and have `init` mark
  recorded hosts for review;
- the `vscode` config shape of REQ-010 (TRC-004). (Moot since spec 1.2.4: VS Code Copilot is deferred from v1, `sess-qa-studio-029`/`-031`.)

Decision drivers:
- D1 Writes never land in an unintended project (REQ-003 c7 spirit; AMB-010).
- D2 REQ-007 c8 stays literally true: no variable means the kit checkout.
- D3 Works in all four mandatory hosts, including GUI apps that start servers from `/` with a minimal PATH (Q-1).
- D4 Host-side browsing is limited to the environment allowlist where the tool supports it (REQ-003 c13; RSK-004).
- D5 Every path in printed config is absolute (REQ-010 c1).

## Decision
1. **Variable name:** `QA_STUDIO_PROJECT_ROOT`.
2. **Server root resolution:**
   - variable set and non-empty → it must be an existing directory and contain no unexpanded `${…}` or `$NAME`;
     otherwise every tool answers `PROJECT_ROOT_INVALID`, naming the value, with **no fallback** (fail closed);
   - variable unset or empty → the kit checkout, derived from the `bin` location (REQ-007 c8).
   MCP client roots are not used, because they would contradict c8.
3. **CLI root resolution:** `--project`, else the variable, else the working directory (`init` runs inside the target
   project, REQ-008).
4. **AMB-010:** the first line of every text summary, and `structuredContent.project`, name the root and its source
   (`env`, `kit-checkout`, `flag`, `cwd`). Writes are not refused on the kit checkout, so c8 stays usable there. The
   protection is the fail-closed rule for an invalid variable, plus the visible root.
5. **`config --client`** prints, with `--project` defaulting to the absolute working directory:
   - `cursor` and `claude-desktop`: `{"mcpServers": {"qa-studio": {"command": <abs node ≥24>, "args": [<abs bin>],
     "env": {"QA_STUDIO_PROJECT_ROOT": <abs>}}}}`. Pasted into `~/.cursor/mcp.json` (user level, so views render) or
     into Claude Desktop's config file.
   - `claude-code`: `claude mcp add --scope user qa-studio -e QA_STUDIO_PROJECT_ROOT=<abs> -- <abs node> <abs bin>`.
   - All three: stderr guidance names the file, plus the Playwright MCP line `--allowed-origins "<o1>;<o2>"` built from
     the allowlist, with entries where `reviewed: false` marked.
   - The command is the absolute Node binary (`process.execPath`) so that GUI hosts do not depend on PATH (D3).
   - VS Code is deferred from v1 (spec 1.2.4); there is no `vscode` client.
   - Exit codes: 0 when printed; 2 for an unknown client (REQ-010 c2). `check` exits 2 when the project root is invalid
     (fail closed, decision 2), not 0 (design §6, revision 1.0.1).
6. **RSK-004:**
   - `init` writes every detected host with `reviewed: false` and its `source`.
   - `qa_project`, every directive and brief, and `check` list unreviewed entries.
   - The README documents the `--allowed-origins` restriction for Playwright MCP (S5 verifies it) and states that
     Playwright does not treat it as a security boundary.
   - The enforced control remains the output check REQ-003 c8.

## Alternatives Considered
| Option | D1 | D2 | D3 | D4 | D5 | Verdict |
|---|---|---|---|---|---|---|
| Root: the variable, else the kit checkout; root named in results; fail closed on an invalid value (chosen) | yes | yes | yes | n/a | yes | Chosen |
| Root: refuse all writes without the variable | yes | no: c8 says operate on the kit checkout, and writes are part of operating | yes | n/a | yes | Rejected on D2 |
| Root: MCP client roots first (as spec-drift does) | partly: hosts report roots inconsistently | no | partly | n/a | yes | Rejected on D2 |
| Root: an unexpanded placeholder counts as unset (spec-drift's choice) | no: silently falls back to the kit checkout | yes | yes | n/a | yes | Rejected on D1 |
| Origins: allowlist enforced only on output | partly | n/a | yes | no | n/a | Rejected: RSK-004 asks for the host-side restriction where supported |
| Origins: unreviewed hosts inactive until reviewed | yes | n/a | yes | yes | n/a | Rejected: right after `init`, generation would be blocked though REQ-008 c8 records the hosts as the allowlist. Kept as an alternative if the PO wants it stricter. |

**Strongest argument against:** naming the root does not stop a careless write. An engineer who forgets the variable
and approves a case writes into the kit checkout, and refusing writes there would have prevented it. This does not
change the decision. c8 makes the kit checkout a supported target, and refusing writes would make the kit's own entry
half-functional. The kit checkout is a git repo, so a stray `qa/` is visible in `git status` and easy to remove.

## Consequences
- Claude Desktop needs one entry per project (named `qa-studio-<project>`). The README shows this.
- If S7 shows that Cursor expands `${workspaceFolder}` at user level, a follow-up may add a `--follow-workspace` flag.
  Until then, printed config is absolute only (D5).
- The kit checkout's own `cli/mcp/mcp.json` entry has no variable and works on the kit checkout (K01).

## Steering consulted
`security-rules.md`, `tech.md` (ports and transports), `structure.md`; requirements REQ-003 c8, c13, REQ-007 c6, c8,
REQ-008 c8, REQ-010; validation AMB-010, RSK-004, TRC-004; `tools/spec-drift/src/cli/client-config.ts`,
`tools/spec-drift/src/config/env.schema.ts` (placeholder handling, contrasted).
