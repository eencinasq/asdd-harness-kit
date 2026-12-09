# Requirements: mcp-user-install — user-level install of the kit's chat MCP servers

**Author:** asdd-spec-agent (coordinator session, inline)
**Model/Tool:** claude-opus-5-5 (Claude Code)

Spec version: 1.2.0
Status: READY
Scope: ad-hoc / P-7 (must_have)
Governance Mode: PEER-REVIEW-ONLY
Spec confidence score: 0.86
Uncertainty Factors: (1) capability Q1–Q4 are recommended defaults pending user confirmation; (2) Claude Desktop's
roots support is not verified here (without roots both knowledge and qa-studio use their working directory); (3) bundle size bounds are
set from the spike with ~2x headroom; (4) 1.1.0 folds in validation 1.0.0 findings (CON-001/002, AMB-001…005,
CON-003/004, DOM-001, ACT-001, EARS-001); AMB-004 decided: as spec-drift (REQ-008 AC4).
Last updated: 2026-12-08 (1.2.0)
Owner: Tech Lead (squad)

Source: `.harness/specs/mcp-user-install/capability.md` CAP-001, BEH-01…BEH-07.

## Changes in 1.2.0
Validation 1.2.0 MEDIUM items: AMB-007 → REQ-004 AC6; CON-006 → REQ-002 AC4; AMB-011 header; AMB-004 still open.
REQ-009 aligned with `qa-studio` ADR-010 pulled from `main` (1de8e60); ADR-002 withdrawn (superseded by ADR-010).

## Changes in 1.1.0
Validation report on 1.0.0 (`spec-validation-report.md`): CON-001 → REQ-009 Supersedes note + ADR-002; CON-002 →
REQ-004 AC2; AMB-001 → REQ-003 AC6/AC7; AMB-002 → REQ-006 AC1; AMB-003 → REQ-008 AC4; AMB-005 → REQ-006 scope;
CON-003 → REQ-006 AC2; CON-004 → REQ-002 AC3; DOM-001 → "MCP bundle"; ACT-001 → Actor; EARS-001 → REQ-007.

## Definitions
- **Actor:** a person who uses the kit's MCP servers from a client (developer, Tech Lead, QA), running `asdd mcp`.
- **Kit server:** one of `spec-drift`, `knowledge`, `qa-studio`.
- **MCP bundle:** the folder `cli/mcp/dist/<kit server>/` built by `cli/src/kit/mcp-bundle.mjs`.
- **Client:** `claude-desktop`, `claude-code`, or `cursor`.
- **Client file:** Claude Desktop `claude_desktop_config.json` (macOS `~/Library/Application Support/Claude/`,
  Windows `%APPDATA%\Claude\`, Linux `~/.config/Claude/`); Claude Code `~/.claude.json` (`$CLAUDE_CONFIG_DIR/.claude.json`
  when set), top-level `mcpServers`; Cursor `~/.cursor/mcp.json`.
- **Install root:** `~/.asdd/mcp/`; **install folder:** `~/.asdd/mcp/<kit version>/`.
- **Kit entry:** a `mcpServers.<kit server>` entry whose `args[0]` lies inside the install root.
- **Supported Node:** an absolute path to a Node binary whose version is >= 24.22.1.

## REQ-001 Self-contained bundles (MUST) — BEH-01
- AC1 WHEN `node cli/src/kit/mcp-bundle.mjs` runs in a kit checkout whose `tools/<kit server>/node_modules` and built
  views exist, THE SYSTEM SHALL write, for each kit server, `package.json`, `bin/<server>.mjs` and its code under
  `dist/` with every npm dependency inlined except the optional Nest peers loaded only lazily
  (`@nestjs/microservices`, `@nestjs/websockets`, `class-transformer`, `class-validator`).
- AC2 THE SYSTEM SHALL copy each server's assets into its bundle: the `ui://` view HTML files; for spec-drift also the
  PR-review rule docs, the security methodology, the built-in Semgrep pack, and the CI merge-gate templates.
- AC3 WHEN a bundle's launcher is run by a Supported Node from a folder with no `node_modules`, THE SYSTEM SHALL answer
  MCP `initialize` and `tools/list` on stdio.
- AC4 WHEN a tool's dependencies or built views are missing, THE SYSTEM SHALL skip that build with a warning naming
  the `pnpm install && pnpm build` command, and with `--strict` exit 1 instead.

## REQ-002 Shipped in the package (MUST) — BEH-02
- AC1 THE SYSTEM SHALL list `cli/mcp/dist/**` in the package `files` and SHALL NOT list `tools/**` sources.
- AC2 WHEN the package is packed (`prepack`), THE SYSTEM SHALL build the bundles; WHEN it is published
  (`prepublishOnly`), THE SYSTEM SHALL build them with `--strict`.
- AC4 Shipping qa-studio in the package follows the user's P-7 decision (2026-12-08), which supersedes `qa-studio`'s
  "no npm publication" no-go and REQ-007 c4/c5 for the MCP bundle only; projects still get no qa-studio entry
  (validation CON-006; the qa-studio Tech Lead is notified through this slice's handoff).
- AC3 A test SHALL fail when a built bundle misses a required file, imports at run time an npm package other than the optional Nest peers of REQ-001 AC1, or exceeds
  6 MB (spec-drift, knowledge) or 12 MB (qa-studio) unpacked.

## REQ-003 `asdd mcp install` (MUST) — BEH-03
- AC1 WHEN `asdd mcp install` runs, THE SYSTEM SHALL copy every bundle into the install folder and register each kit
  server in the client file of every chosen client (`--client` comma list; default all three).
- AC2 Each registered entry SHALL be `{ "command": <Supported Node>, "args": [<install folder>/<server>/bin/<server>.mjs] }`
  with no project path and no secret.
- AC3 WHEN the client is `claude-code` and a `claude` executable is on `PATH`, THE SYSTEM SHALL register through
  `claude mcp add-json --scope user`; otherwise THE SYSTEM SHALL merge the Claude Code client file.
- AC4 WHEN `--client` names an unknown client, THE SYSTEM SHALL exit 2 naming the valid clients and write nothing.
- AC5 WHEN the package lacks any MCP bundle, THE SYSTEM SHALL exit 1 naming the missing bundles and write nothing.
- AC6 THE SYSTEM SHALL check the clients, the MCP bundles, the Supported Node and every chosen client file (REQ-004
  AC3/AC4) before its first write, and SHALL write nothing when any check fails.
- AC7 WHEN, after those checks, applying one client fails (for example `claude mcp add-json` exits non-zero), THE
  SYSTEM SHALL report that client, still apply the others, and exit 1.

## REQ-004 Merge safety and idempotence (MUST) — BEH-04
- AC1 THE SYSTEM SHALL keep every other key and every other server of a client file unchanged.
- AC2 WHEN install runs twice with the same inputs, THE SYSTEM SHALL neither rewrite any client file nor call the
  `claude` CLI on the second run, and SHALL report each entry unchanged.
- AC3 WHEN a client file already has a non-kit entry named like a kit server, THE SYSTEM SHALL leave that client
  unchanged and exit 1 naming the entry, unless `--force` is given.
- AC4 WHEN a client file exists but is not valid JSON, THE SYSTEM SHALL leave it unchanged and exit 1 naming it.
- AC5 THE SYSTEM SHALL write a client file atomically (temporary file, then rename) and create missing parent folders.
- AC6 WHEN a kit entry carries an `env`, THE SYSTEM SHALL keep it when it updates that entry (validation AMB-007).

## REQ-005 `asdd mcp uninstall` (MUST) — BEH-05
- AC1 WHEN `asdd mcp uninstall` runs, THE SYSTEM SHALL remove only kit entries from the chosen clients
  (default all three), through `claude mcp remove --scope user` when the client is `claude-code` and `claude` is on
  `PATH`.
- AC2 THE SYSTEM SHALL leave a same-name non-kit entry in place and report it.
- AC3 WHEN no client file references the install root afterwards, THE SYSTEM SHALL delete the install root.
- AC4 WHEN install finishes, THE SYSTEM SHALL delete each `~/.asdd/mcp/<version>/` other than the current one that no
  client file references.

## REQ-006 Supported Node (MUST) — BEH-06
Scope: `asdd mcp install` only; `asdd mcp uninstall` needs no Supported Node.
- AC1 THE SYSTEM SHALL use, in order, `--node <path>`, the running Node, `node` on `PATH`, then the highest
  `$NVM_DIR/versions/node/*/bin/node` (default `~/.nvm`), taking the first whose reported version is >= 24.22.1, and SHALL register the
  `process.execPath` that candidate reports (not a version-manager shim).
- AC2 WHEN `--node` is given, THE SYSTEM SHALL use no other candidate; WHEN its Node is older or does not run, THE SYSTEM SHALL exit 1 naming the path, its
  version and the minimum, and write nothing.
- AC3 WHEN no Supported Node is found, THE SYSTEM SHALL exit 1 naming the minimum version and `--node`, and write
  nothing.

## REQ-007 Registry, help and docs (MUST) — BEH-03, BEH-05
- AC1 THE SYSTEM SHALL declare `mcp install` and `mcp uninstall` in the registry (`commands.control.mcp.sub`) and
  SHALL generate their `--help`, overview lines and shell completion from it.
- AC2 THE SYSTEM SHALL document, in `cli/mcp/README.md` and `README.md`, the command, its clients, the Node
  requirement and project resolution, and each tool README SHALL point to it.

## REQ-008 knowledge follows the client project (MUST) — BEH-07
- AC1 WHILE `HARNESS_ROOT` is unset, WHEN a `knowledge` tool is called over stdio and the client answers
  `roots/list`, THE SYSTEM SHALL answer for the first `file://` root.
- AC2 WHEN `HARNESS_ROOT` is set, THE SYSTEM SHALL use it and SHALL NOT use client roots.
- AC3 WHEN the client gives no `file://` root or does not answer within 2 s, THE SYSTEM SHALL use the working
  directory, as today.
- AC4 (AMB-004, as spec-drift) WHEN `HARNESS_ROOT` is blank or still holds an unexpanded `${…}` placeholder, THE
  SYSTEM SHALL treat it as unset.
- AC4 THE SYSTEM SHALL read `.env` / `.env.local` (embeddings settings) from the resolved root of each call, and
  SHALL NOT let a value read for one root apply to a call for another root; the environment the client set at launch
  still wins.

## REQ-009 qa-studio follows the client project (MUST) — BEH-07
1.2.0: satisfied upstream. `origin/main` 1de8e60 ("Feat/qa studio client roots (#17)", slice `qa-studio` ADR-010,
REQ-007 c8–c10) already makes the qa-studio server take its root from `QA_STUDIO_PROJECT_ROOT`, else the first
`file://` client root, else the working directory. This slice adopts that order unchanged and only verifies it from
the MCP bundle; 1.1.0's own AC3 (kit-checkout-only fallback, else fail closed) and ADR-002 are withdrawn.
- AC1 WHILE `QA_STUDIO_PROJECT_ROOT` is unset, WHEN a qa-studio tool is called over stdio from the MCP bundle and the
  client answers `roots/list`, THE SYSTEM SHALL use the first `file://` root (source `client-roots`).
- AC2 WHEN `QA_STUDIO_PROJECT_ROOT` is set, THE SYSTEM SHALL use it.

## Open questions
- AMB-004 (decided 2026-12-08: as spec-drift): all three servers resolve the root the same way: the env pin, else
  the first `file://` client root, else the working directory, warning once when the client does not answer
  `roots/list`. A blank pin or an unexpanded `${…}` placeholder counts as unset (REQ-008 AC4; qa-studio REQ-007 c9).
  A client without roots gets the working directory; the remedy is an `env` pin in that client's entry, which
  `asdd mcp install` keeps across upgrades.

## Non-functional
- NFR-001 Tests SHALL run install and uninstall only against a temporary `HOME`, `APPDATA`, `CLAUDE_CONFIG_DIR` and
  `PATH`; no test reads or writes the real client files or the real `~/.asdd`.
- NFR-002 THE SYSTEM SHALL NOT read, print or log tokens or secrets from client files.
