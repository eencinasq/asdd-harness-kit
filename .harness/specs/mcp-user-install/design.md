# Design: mcp-user-install

**Author:** asdd-design-agent (coordinator session, inline)
**Model/Tool:** claude-opus-5-5 (Claude Code)
Design version: 1.2.0
Status: READY
Requirements: `requirements.md` 1.2.0 · ADRs: [ADR-001](adr/ADR-001-self-contained-bundles-user-level-install.md);
[ADR-002](adr/ADR-002-qa-studio-client-roots-supersedes-adr-007-d2.md) superseded by `qa-studio` ADR-010

1.2.0 changes: env pins kept on kit entries (validation AMB-007, REQ-004 AC6); Node registered by its own `execPath`;
bundle import check through esbuild's metafile (`--meta`), not a text scan.
Design confidence score: 0.87
Uncertainty factors: (1) bundle size bounds from one spike; (2) Claude Desktop roots behaviour unverified;
(3) `claude mcp add-json` output/exit codes taken from `--help`, not from a scripted run against a real config.

## 1. Components

| Component | File | Role | REQ |
|---|---|---|---|
| Bundler | `cli/src/kit/mcp-bundle.mjs` | `node cli/src/kit/mcp-bundle.mjs [--strict] [--out <dir>] [--only <server>]` builds `<out>/<server>/` (default `cli/mcp/dist`) | 001, 002 |
| Install command | `cli/src/mcp/install.mjs` | `run(argv, deps)` for `mcp install` and `mcp uninstall`; pure planning + an injected effects port | 003–006 |
| Client adapters | `cli/src/mcp/clients.mjs` | client file paths per OS, JSON merge/remove, Claude CLI calls | 003–005 |
| Node finder | `cli/src/mcp/node.mjs` | Supported Node resolution | 006 |
| Dispatch | `cli/src/main.mjs`, `cli/src/harness/commands.mjs` | `mcp` control group: help, overview, completion | 007 |
| Registry | `cli/registry/contribution-points.json` | `commands.control.mcp.sub.{install,uninstall}` | 007 |
| Kit versions | `cli/src/kit/versions.mjs` | skip `cli/mcp/dist/` (generated, gitignored) when recording kit files (validation RSK-001) | 002 |
| CI templates | `tools/spec-drift/src/audit/ci-templates.ts` | look in `<tool>/templates/ci` (bundle) before `../../cli/templates/ci` (checkout) | 001 AC2 |
| knowledge roots | `tools/knowledge/src/workspace/*` (new), `knowledge.module.ts`, `knowledge.service.ts`, `main.ts` | per-call root from `roots/list` | 008 |
| qa-studio roots | upstream (`qa-studio` ADR-010, `main` 1de8e60): env → client roots → cwd; verified from the bundle | — | 009 |

The `install`/`uninstall` code sits in the Installer layer (`domain-layer.project.md`): it imports Shared only
(`paths.mjs`, `ui.mjs`) and receives its parsed arguments from `main.mjs`, like `asdd install`.

## 2. Bundler (REQ-001, REQ-002)

Per server, from `tools/<server>/`:

| Server | Entries → output | Assets copied |
|---|---|---|
| spec-drift | `src/main.ts` → `dist/server/main.js` | `src/pr-review/engine/rules` → `dist/server/rules`; `src/security/methodology` → `dist/server/methodology`; `src/security/semgrep` → `dist/server/semgrep`; `dist/*.html` → `dist/`; `cli/templates/ci/*` → `templates/ci/` |
| knowledge | `src/main.ts` → `dist/server/main.js` | — |
| qa-studio | `src/main.ts` → `dist/main.js`, `src/cli/cli.ts` → `dist/cli.js` (one build, `splitting: true`, chunks under `dist/chunks/`) | `dist/ui/*.html` (and `dist/ui/serve-host/` when present) |

All: `bin/<server>.mjs` copied verbatim; `package.json` = `{ name, version (tool's), private: true, type: "module",
engines.node: ">=24.22.1" }`. esbuild options: `bundle, platform: node, format: esm, target: node24, minify,
keepNames, legalComments: 'none', tsconfig: tools/<server>/tsconfig.json, absWorkingDir: tools/<server>`, external
`OPTIONAL_PEERS = ['@nestjs/microservices', '@nestjs/websockets', 'class-transformer', 'class-validator']` (+ `/*`),
banner `import { createRequire as __asddRequire } from 'node:module'; const require = __asddRequire(import.meta.url);`.
esbuild resolves from each tool's own `node_modules` (the tool's `absWorkingDir`); the kit root's esbuild runs it.

Preconditions per server: `tools/<server>/node_modules/@nestjs/core` and the view HTML exist. Missing → `WARN skip
<server>: run cd tools/<server> && pnpm install && pnpm build`; `--strict` → exit 1. The output folder is replaced
atomically per server (build into `<out>/.<server>.tmp`, then rename).

`package.json`: `files` drops the three `tools/…` lines (cli/mcp/** already covers `cli/mcp/dist/**`);
`prepack: npm run build && node cli/src/kit/mcp-bundle.mjs`; `prepublishOnly: npm test && node
cli/src/kit/mcp-bundle.mjs --strict`; `test` gains `cli/test/mcp-bundles.test.mjs cli/test/mcp-install.test.mjs`.

## 3. Install (REQ-003 … REQ-006)

```mermaid
flowchart TD
  A[parse --client --node --force] --> B{clients valid?}
  B -- no --> X2[exit 2]
  B -- yes --> C{bundles in package?}
  C -- no --> X1[exit 1, write nothing]
  C -- yes --> D[resolve Supported Node]
  D -- none --> X1
  D --> E[read each client file → plan]
  E -- invalid JSON / foreign entry w/o --force --> X1
  E --> F[copy bundles → ~/.asdd/mcp/v]
  F --> G[apply plan per client: claude CLI or atomic file write]
  G --> H[prune unreferenced version folders]
```

Planning is pure: `planInstall({ clientFiles, entries, force })` returns, per client, `unchanged | write(json) |
conflict(name)`; all conflicts and parse errors are collected before any write (REQ-004 AC3/AC4 "write nothing").
Effects port (`deps`): `home, platform, env (APPDATA, CLAUDE_CONFIG_DIR, NVM_DIR, PATH), readFile, writeFileAtomic,
copyDir, rm, which(name), run(cmd, args)`, defaulting to real implementations; tests inject temp dirs and a fake
`claude` script on a temp `PATH`.

Claude Code with the CLI: entry equal → unchanged; kit entry differing → `claude mcp remove --scope user <name>` then
`claude mcp add-json --scope user <name> <json>`; absent → `add-json`. Foreign same-name entry in `~/.claude.json`
top-level `mcpServers` → conflict (or `--force`: remove + add). Equality compares `command`, `args`, `env` (absent =
`{}`), `type` absent or `stdio`.

Uninstall: per client, remove entries that are kit entries (REQ-005 AC1), report foreign ones (AC2); then if no client
file references the install root, `rm -r ~/.asdd/mcp` (AC3). Exit 0 when nothing to remove.

Output: one line per client and server (`ADD`, `UPDATE`, `OK`, `REMOVE`, `SKIP`, `CONFLICT`), then the Node used and the
install folder; no file content is printed (NFR-002).

Node finder (REQ-006, install only): candidates in order; each run as `<node> -p 'process.versions.node+" "+process.execPath'`
(execFile, 5 s timeout), so a version-manager shim resolves to the real binary that gets registered; compare to
`[24, 22, 1]`. `--node` failing is final (no fallback).

Failure handling (REQ-003 AC6/AC7): all checks (clients, bundles, Node, every client file read and planned) run
before the first write; any failure exits 1 with nothing written. After that, each client is applied in turn; a
failing client is reported and the others still run; exit 1 if any failed.

## 4. Project resolution (REQ-008, REQ-009)

```mermaid
sequenceDiagram
  participant C as Client
  participant S as Server (stdio)
  C->>S: tools/call
  S->>C: roots/list (2 s timeout, once unsupported → skip)
  C-->>S: roots [file:///project]
  S->>S: root = env pin ?? first file root ?? fallback
  S-->>C: result for root
```

- knowledge: new `WorkspaceRoot` (explicit `HARNESS_ROOT`, client root, cwd) + `ClientRootsInterceptor` registered as
  an `APP_INTERCEPTOR`, same contract as spec-drift's (`stdio` + legacy era only; a failed `roots/list` marks the client
  unsupported). `KnowledgeService` reads `root()` per call instead of a boot-time option. `main.ts` keeps its
  `chdir(HARNESS_ROOT)`. REQ-008 AC4 (validation AMB-003): the vendored `loadEnv` writes `process.env` and never
  overwrites; the service serialises tool calls and, around each, removes the keys a previous call's `loadEnv` added
  (a snapshot of `process.env` keys taken at boot is the launch environment, which always wins).
- qa-studio: no change here. `main` 1de8e60 (slice `qa-studio`, ADR-010) already resolves env → client roots → working
  directory in server mode; this slice verifies it from the MCP bundle (`cli/test/mcp-bundles.test.mjs`).

## 5. Tests (NFR-001)

- `cli/test/mcp-install.test.mjs`: temp `HOME`, `APPDATA`, `CLAUDE_CONFIG_DIR`, `PATH` (fake `claude` recording its
  argv into a file; fake Node scripts printing a version), fake bundles dir. Covers REQ-003…006 and the CLI help /
  unknown client path through `node cli/bin/asdd.mjs` with that env.
- `cli/test/mcp-bundles.test.mjs`: builds into a temp `--out` when the tools' deps exist (else skipped with a reason),
  checks contents, the size bounds, no bare npm specifier at run time (scan of `import`/`require` strings outside the
  optional peers), and, with a Supported Node found, an `initialize` + `tools/list` handshake per server from an empty
  temp working directory.
- `cli/test/install.sh`: the pack check expects `cli/mcp/dist/<server>/bin/<server>.mjs` when the bundles were built,
  and no `tools/` path.
- Tools: knowledge and qa-studio unit specs for the roots order and fallback (their `pnpm test`).

## 6. Traceability

REQ-001 → §2, TASK-001/002 · REQ-002 → §2, TASK-002/003 · REQ-003/004/005 → §3, TASK-004/005 · REQ-006 → §3,
TASK-004 · REQ-007 → §1, TASK-005/008 · REQ-008 → §4, TASK-006 · REQ-009 → §4, TASK-007 · NFR-001/002 → §3, §5.
