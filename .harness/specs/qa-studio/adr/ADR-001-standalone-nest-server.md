# ADR-001: Standalone NestJS MCP server with an internal domain, no harness libraries, Node 24.22.x and pnpm 12

**Author:** asdd-design-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent)

## Status
Accepted

## Date
2026-11-26

## Context
Slice `qa-studio` adds a new kit tool, `tools/qa-studio`: an MCP server, a CLI and four MCP App views. Its runtime must
not depend on the harness (REQ-007 c1, c2, c3). It is installed only from the kit checkout (REQ-007 c5; Q-7). The spec
left the Node and pnpm versions as an assumption for Design (REQ-007 Open; validation NFR-003).

Decision drivers:
- D1 Harness independence: no import from `cli/`, no `.harness/` read except the adapter (REQ-007 c1, c2).
- D2 Same layout and toolchain as `tools/spec-drift` (intent Mapped files, "same layout and toolchain"; `tech.md`
  binding: Node ≥ 24.22.1 and pnpm 12 for `tools/*`).
- D3 MCP App views and prompts on the supported SDKs (REQ-006; `@modelcontextprotocol/ext-apps`).
- D4 Domain placement: business rules in a domain layer, free of framework and I/O (DOM-01, DOM-02).
- D5 `check` within 15 s, and tools within the 10 s budget (REQ-005 c8; Q-9).

## Decision
- Build `tools/qa-studio` with NestJS 12 and `@nestjs/mcp`, `@modelcontextprotocol/server` v2, zod, esbuild for the
  server, and Vite with `vite-plugin-singlefile` and `@modelcontextprotocol/ext-apps` for the views. These are the
  versions pinned in `tools/spec-drift/package.json`.
- Add `yaml`, `fflate` (in-memory unzip) and `diff` (unified diffs).
- Re-implement the few spec-drift helpers it needs (`appToolMeta`, `readAppHtml`, the atomic write, the loopback
  guard, the elicitation helper) as its own files. It imports nothing from spec-drift.
- Add no `VENDORED` entry in `cli/src/kit/vendor.mjs`, so the tool has no `src/harness/`.
- Internal layers:
  - `src/domain` (pure);
  - `src/application` (plain service classes that depend on ports);
  - `src/ports` and `src/adapters`;
  - two delivery shells, `src/mcp` (Nest) and `src/cli` (which wires services without Nest, for start-up time, D5).
- Runtime: `.nvmrc` `24.22.2`, `engines.node` `>=24.22.1`, `packageManager` `pnpm@12.12.1`. The `bin` checks the Node
  version and the build.
- The kit's Node 22.23.3 runs only the kit-side checks (`install.sh`, `npm pack`, MCP projections), and those never
  import the tool.

## Alternatives Considered
| Option | D1 | D2 | D3 | D4 | D5 | Verdict |
|---|---|---|---|---|---|---|
| A. NestJS tool with an internal domain (chosen) | yes: no vendoring, boundary test | yes | yes: same SDKs as spec-drift | yes: `src/domain` pure | yes: CLI bypasses Nest | Chosen |
| B. Add QA Studio tools to `tools/spec-drift` as a toolset | no: spec-drift vendors harness libs and reads `HARNESS_ROOT` | partly | yes | yes | yes | Rejected: breaks D1, and the intent no-go "no changes to tools/spec-drift" |
| C. Plain `.mjs` with no framework, on Node 22 like the CLI | yes | no: a different toolchain from `tools/*` | weaker: decorators and patterns would have to be rebuilt | yes | yes | Rejected on D2: the `tech.md` binding says TypeScript and NestJS for MCP servers |
| D. Vendor `cli/src/harness` helpers (paths, yaml) as spec-drift does | no: copies of the harness code in a harness-independent tool | yes | yes | yes | yes | Rejected on D1: even copies make `asdd kit vendor` a dependency |

**Strongest argument against:** NestJS start-up costs hundreds of milliseconds and adds a DI layer for 13 tools, so a
framework-free server (C) would be lighter and could share the kit's Node 22. That does not change the decision. D2 is
an explicit Tech Lead constraint (intent Mapped files, `tech.md`). The CLI bypasses Nest, so `check` does not pay the
start-up cost (D5), and spec-drift already shows the stack meets these budgets.

## Consequences
- Two Node versions on a kit developer's machine (22 for the kit, 24 for `tools/*`), as already for spec-drift. The
  `bin` message makes a wrong Node visible.
- The tool needs its own `pnpm install && pnpm build`. A host that launches an unbuilt server gets the "not built"
  line, as with spec-drift.
- Duplicated helpers (about 100 lines) instead of a shared package. This is the cost of D1 and of the no-go on changing
  spec-drift.
- CI coverage needs `qa-studio` in the tools matrix of `harness-invariants.yml`, which is outside the Mapped files
  (design D-4).

## Steering consulted
`tech.md`, `structure.md`, `domain-layer.md`, `domain-layer.project.md`, `security-rules.md`; `intent.md` (No-gos,
Mapped files); `tools/spec-drift/package.json`, `bin/spec-drift.mjs`, `src/common/**`; `cli/src/kit/vendor.mjs`.
