# ADR-008: `serve` as one loopback process: `/mcp`, the AppBridge host page, and the `/text` fallback

**Author:** asdd-design-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent)

## Status
Accepted (spike S3 decides whether the bridge ships or only the fallback)

## Date
2026-11-26

## Context
`qa-studio serve` shows the four views on a loopback address. Where `serve` has a built-in host bridge, each view must
show the same result its tool returns to an MCP host (REQ-006 c3). Otherwise, `serve` renders the text summaries as
HTML (c7). It accepts loopback connections only, for one user, with no authentication surface (c4). Prior evidence
(`ui-drift-dead-link`): an MCP App page outside a host stays on "waiting for the tool result" unless something plays the
host role. The installed `@modelcontextprotocol/ext-apps` exports `./app-bridge`, the host side of that protocol.

Decision drivers:
- D1 The same result as the MCP tool (c3), including host-model results (testability reviews, proposals).
- D2 Loopback only, with no authentication surface (c4; no-go "no shared HTTP server").
- D3 A working fallback with no script dependency (c7).
- D4 No second implementation of the views.

## Decision
- `serve` starts the QA Studio Nest app over HTTP on `127.0.0.1:<port>` (default 3013, next to the kit's 3010–3012).
  A non-loopback `--host` is refused. Guards: the Host header must name loopback, and the Origin must be the page's
  own.
- It serves:
  - `/mcp` (Streamable HTTP, the same tools and prompts). A host registered by URL (S7) shares this process's state,
    so its reviews and proposals show in the browser (D1).
  - `/`: a host page with one tab per view. Each tab is a sandboxed iframe of the built view and an `AppBridge` wired
    to a browser MCP client on `/mcp`. Coverage and Triage compute from disk; Testability and Cases show this process's
    state plus approved cases on disk.
  - `/text/<view>`: escaped `<pre>` HTML of that view's text summary, with no script. It is the c7 fallback and is
    always available.
- If S3 fails, `/` lists the four `/text` links only.

## Alternatives Considered
| Option | D1 | D2 | D3 | D4 | Verdict |
|---|---|---|---|---|---|
| A. One process: `/mcp`, the bridge page, `/text` (chosen) | yes for URL-registered hosts; disk-backed views always | yes | yes | yes | Chosen |
| B. A separate `serve` process that reads snapshots the stdio server writes to a user cache | yes | yes | yes | yes | Rejected: Internal, possibly PII data at rest outside the project (AMB-003 spirit, SEC-05) |
| C. A separate SPA calling a REST API | partly | yes | no | no: a second UI | Rejected on D4 |
| D. Fallback only (no bridge) | no for interactive views | yes | yes | yes | Kept as the S3-fail outcome only (PO RSK-001) |

**Strongest argument against:** exposing `/mcp`, with its write tools, on loopback without a token lets any local
process call `qa_resolve_change`. A per-launch token would close that. This does not change the decision. REQ-006 c4
forbids an authentication surface. The Host and Origin guards block browser-based attacks (DNS rebinding,
cross-origin). A local process that can already write the project's files gains nothing. Accept still requires a
pending change created by the same server and re-checked against the write allowlist.

## Consequences
- A host on stdio and the `serve` browser do not share proposals. The README explains that hosts are registered by URL
  for the shared mode (where S7 passes).
- The `serve` host page adds one more Vite entry (`ui/serve-host/`).

## Steering consulted
`security-rules.md` (SEC-07, SEC-09), `tech.md` (ports table); requirements REQ-006 c3, c4, c7; `sess-qa-studio-008`
(RSK-001); `.harness/specs/ui-drift-dead-link/spec.md`; `tools/spec-drift/src/common/http/loopback-host.guard.ts`,
`src/main.ts`.
