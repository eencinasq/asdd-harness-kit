# ADR-001: Self-contained MCP bundles in the kit package, installed at user level by `asdd mcp install`

**Author:** asdd-design-agent (coordinator session, inline)
**Model/Tool:** claude-opus-5-5 (Claude Code; esbuild 0.25 spike on Node 24.22.3)

## Status
Accepted

## Date
2026-12-08

## Context
P-7 (decided by the user on 2026-12-08) keeps projects CLI-first with an empty MCP projection, and makes the kit's
chat servers (`spec-drift`, `knowledge`, `qa-studio`) available to people in Claude Desktop, Claude Code and Cursor at
user level. Today each server needs a kit checkout, `pnpm install` and `pnpm build`: its esbuild step keeps
`node_modules` external, and the package ships sources without dependencies.

Decision drivers:
- D1 The registered command must not depend on a project's `node_modules` or a kit checkout.
- D2 One install serves every project the client opens (user level), so the project comes from the client.
- D3 Never damage a user's client config (other servers, settings, tokens).
- D4 Node >= 24.22.1 for the servers, while the CLI itself runs on Node >= 22.
- D5 Package size stays reasonable.

## Decision
1. **Bundles.** `cli/src/kit/mcp-bundle.mjs` builds each server with esbuild from `tools/<server>/src`, every npm
   dependency inlined (`bundle: true`, no `packages: 'external'`), ESM for Node 24, minified with `keepNames` (Nest
   reports providers by class name), and a `createRequire` banner so inlined CommonJS can `require` built-ins. Nest's
   optional peers that are only loaded lazily inside `try`/`import()` (`@nestjs/microservices`, `@nestjs/websockets`,
   `class-transformer`, `class-validator`) stay external: they are never loaded by these servers, and loading one fails
   exactly as it does today without the package. Decorator metadata: none is emitted, as today — every provider is
   injected through an explicit `@Inject` token; inlined library code keeps its own compiled metadata calls.
2. **Layout.** `cli/mcp/dist/<server>/` mirrors the tool folder so module-relative paths keep working:
   `package.json` (`type: module`; qa-studio walks up to it), `bin/<server>.mjs` (the tool's own launcher, with its
   Node guard), and `dist/` (spec-drift: `dist/server/main.js` + `rules/`, `methodology/`, `semgrep/`, the four view
   HTML files and `templates/ci/`; knowledge: `dist/server/main.js`; qa-studio: `dist/main.js`, `dist/cli.js` sharing
   chunks through esbuild code splitting, `dist/ui/*.html`). The views are the tools' own Vite builds, copied.
3. **Package.** `files` drops `tools/**` and keeps `cli/mcp/**` (which now includes `cli/mcp/dist/`, gitignored by
   `dist/`). `prepack` builds the bundles when the tools' dependencies are present (warns and skips otherwise, so
   `npm pack` in tests and CI without the tools still works); `prepublishOnly` builds them with `--strict`.
4. **Install.** `asdd mcp install` copies the package's bundles to `~/.asdd/mcp/<kit version>/<server>/` (never a
   project's `node_modules`) and registers `{ command: <absolute Node>, args: [<bin>] }` per server. Claude Code goes
   through `claude mcp add-json --scope user` when the `claude` CLI is on `PATH` (it owns `~/.claude.json`, which a
   running Claude Code rewrites); otherwise, and for Claude Desktop and Cursor, the client file is merged in memory and
   written atomically. A kit entry is recognised by its `args[0]` inside `~/.asdd/mcp/`; a same-name foreign entry is
   never replaced without `--force`. Older version folders no entry references are removed.
5. **Project resolution.** Each server takes the project from the client's MCP `roots/list` per call (spec-drift's
   existing `ClientRootsSync` pattern, re-implemented per tool because tools never share code), an explicit env pin
   winning (`HARNESS_ROOT`, `QA_STUDIO_PROJECT_ROOT`). Without roots, knowledge keeps its working directory, and
   qa-studio keeps the kit checkout only when it runs from one, otherwise it fails closed (`PROJECT_ROOT_INVALID`).
6. **Node.** The command resolves an absolute Node >= 24.22.1 (`--node`, the running Node, `PATH`, nvm) and fails,
   writing nothing, when none is found.

## Alternatives considered
- `asdd install --mcp` into a project's `mcp.json` pointing at `node_modules/asdd-harness-kit` (P-7's first
  proposal): rejected by the user — per-project, and tied to one project's install.
- Ship `node_modules` per tool (pnpm deploy): ~10x larger, platform-specific optional binaries, no gain over inlining.
- Point the client at the package path of a global install: breaks on `npm update`/nvm switches; the copy in
  `~/.asdd/mcp/<version>/` is stable until the next `asdd mcp install`.
- Edit `~/.claude.json` always directly: races a running Claude Code that rewrites the file.

## Consequences
- The package grows by ~4 MB gzipped and loses the unused server sources.
- A server change reaches users with the next kit release and `asdd mcp install`.
- The bundles inline third-party code: their licenses ship through `THIRD_PARTY_NOTICES.md` of spec-drift and the
  kit `LICENSE`; esbuild drops inline license comments (`legalComments: 'none'`) — accepted, the dependency set is the
  MIT/Apache set of the tools' own `package.json`.
- A client that sends no roots (Claude Desktop chat has no project; not verified here): there qa-studio needs `QA_STUDIO_PROJECT_ROOT` (documented) and knowledge
  answers for its working directory.
