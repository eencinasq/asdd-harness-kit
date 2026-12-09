# Capability: mcp-user-install — the kit's chat MCP servers, installed at user level from the package

**Author:** asdd-discovery-agent (coordinator session, inline)
**Model/Tool:** claude-opus-5-5 (Claude Code; esbuild spike, `claude mcp --help`)
**Date:** 2026-12-08
**Status:** CONVERGED — scope fixed by the user's P-7 decision (2026-12-08); the open points below are taken as the
recommended defaults and marked `ASSUMPTION — CONFIRMATION REQUIRED`.
**Capability ID:** CAP-001 (behaviors BEH-01…BEH-07)

## Category
FEATURE

## Scope
- Pitch ID: ad-hoc (runtime proposal P-7, decided 2026-12-08)
- Scope class: must_have
- In: bundles for `spec-drift`, `knowledge`, `qa-studio`; `asdd mcp install|uninstall` for Claude Desktop, Claude
  Code (CLI and the desktop app's Code tab share `~/.claude.json`) and Cursor; roots-based project resolution for
  `knowledge` and `qa-studio`; docs.
- Out: `jev-gate`; any project-level MCP entry (`asdd install` keeps the empty seed); other runtimes (Codex,
  OpenCode, Kiro, Junie, Kimi, Devin); the servers' own `config --client` printers (kept for kit checkouts).

## Problem Statement
The package ships server sources without builds or dependencies (`package.json` `files`:
`tools/{spec-drift,knowledge}/{bin,…,src,ui}`), and nothing of `qa-studio`. A person with the kit installed from npm
cannot run any of the three servers; only a kit checkout with `pnpm install && pnpm build` per tool can.

## Evidence (spike, 2026-12-08)
- esbuild with every dependency inlined builds the three servers once the optional Nest peers that are only loaded
  lazily (`@nestjs/microservices`, `@nestjs/websockets`, `class-transformer`, `class-validator`) stay external, with a
  `createRequire` banner so CommonJS code can `require` Node built-ins from ESM. Minified with `keepNames`:
  spec-drift 2.5 MB, knowledge 2.1 MB, qa-studio 2.8 MB (server) + 2.8 MB (CLI); 3.9 MB gzipped together.
- From an empty folder (no `node_modules`, working directory `/`), each bundle answers `initialize` and
  `tools/list` (48, 6 and 13 tools) on Node 24.22.3, lists its `ui://` views, and spec-drift follows `roots/list`.
- Gap found: spec-drift's `generate_ci_gate` reads `../../cli/templates/ci` above the tool folder, absent in a bundle.
- `claude mcp add-json [--scope user] <name> <json>` and `claude mcp remove --scope user <name>` exist.

## Behaviors
- **BEH-01 Bundles.** Each server is built into one folder holding its launcher, its code with every dependency
  inlined, and its assets (views; spec-drift's rule docs, security methodology, Semgrep pack and CI templates). It
  runs with only Node >= 24.22.1, from any working directory.
- **BEH-02 Package.** The npm package ships the three bundles (built before packing) and no longer the server
  sources; a test bounds their size and checks their contents.
- **BEH-03 Install.** `asdd mcp install [--client …]` copies the bundles of the running kit version to
  `~/.asdd/mcp/<version>/` and registers `spec-drift`, `knowledge` and `qa-studio` in the user config of each chosen
  client, launched by an absolute Node >= 24.22.1. Without `--client`, all three clients.
- **BEH-04 Merge.** Registration keeps every other server and setting of the client file, is idempotent (a second run
  changes nothing), and never replaces a same-name entry the kit did not write unless asked (`--force`).
- **BEH-05 Uninstall.** `asdd mcp uninstall [--client …]` removes only kit entries, and removes `~/.asdd/mcp/` once no
  client references it.
- **BEH-06 Node.** The command finds an absolute Node >= 24.22.1 (the running one, `--node`, `PATH`, nvm) or fails
  naming the requirement and `--node`, writing nothing.
- **BEH-07 Project from the client.** `knowledge` and `qa-studio` take the project from the client's MCP roots (first
  `file://` root, refreshed per call), with `HARNESS_ROOT` / `QA_STUDIO_PROJECT_ROOT` still winning.

## Open points (recommended defaults taken)
- Q1 `ASSUMPTION — CONFIRMATION REQUIRED`: a same-name entry not written by the kit makes install fail for that
  client unless `--force` (never clobbered silently).
- Q2 `ASSUMPTION — CONFIRMATION REQUIRED`: with no roots and no env pin, `knowledge` keeps the working directory (it
  only reads) and `qa-studio` keeps the kit checkout only when it runs from one; otherwise every call answers
  `PROJECT_ROOT_INVALID` (it writes files; Claude Desktop sends no roots).
- Q3 `ASSUMPTION — CONFIRMATION REQUIRED`: Claude Code is registered through `claude mcp add-json --scope user` when
  the `claude` CLI is on `PATH` (it owns `~/.claude.json`, which a running Claude Code rewrites), else by merging
  `~/.claude.json` directly.
- Q4 `ASSUMPTION — CONFIRMATION REQUIRED`: install removes older `~/.asdd/mcp/<version>/` folders no client entry
  references.

## Non-Functional
- Tests use a fake `HOME`/`APPDATA` and a fake `claude`; they never read or write the real client configs.
- No secret or token is read, written, or logged; client files are rewritten atomically (temp file + rename).
