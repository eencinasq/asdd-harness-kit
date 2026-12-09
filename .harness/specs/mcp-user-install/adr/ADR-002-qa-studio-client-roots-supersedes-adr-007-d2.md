# ADR-002: qa-studio takes the project from MCP client roots (supersedes qa-studio ADR-007 D2 for the server)

**Author:** asdd-design-agent (coordinator session, inline)
**Model/Tool:** claude-opus-5-5 (Claude Code)

## Status
Superseded (2026-12-08) by `.harness/specs/qa-studio/adr/ADR-010-project-root-from-client-roots.md`, pulled from
`main` 1de8e60, which already makes qa-studio follow client roots (order: env, client roots, working directory).
Kept for the record. Original status: Accepted — supersedes, in part, `.harness/specs/qa-studio/adr/ADR-007-project-root-and-host-config.md` (decision D2,
"MCP client roots are not used") and the matching `qa-studio` REQ-007 c8, for the stdio server only.

## Date
2026-12-08

## Context
ADR-007 chose a per-host registration with `QA_STUDIO_PROJECT_ROOT`, and the kit checkout as the fallback, because
qa-studio was installed only from a kit checkout (`qa-studio` REQ-007 c4/c5). The user's P-7 decision (2026-12-08)
changes the premise: qa-studio ships as an MCP bundle in the kit package and is registered once per user, so one
server process serves every project its client opens. A fixed env root cannot follow the project; the kit checkout is
not there. spec-drift already resolves the project from `roots/list` (`tools/spec-drift/src/workspace/`).
Validation of this slice (CON-001, HIGH) asked for this supersession to be recorded.

## Decision
- Server mode order: `QA_STUDIO_PROJECT_ROOT` (pin, unchanged validation) → first `file://` client root, asked per
  call over stdio with a 2 s timeout (source `client-roots`, validated like any other source) → the kit checkout, only
  when the launcher is `<kit>/tools/qa-studio/bin/qa-studio.mjs` → `PROJECT_ROOT_INVALID` naming the pin and roots.
- CLI (`--project`, env, cwd) and `serve` keep the ADR-007 order.
- The qa-studio code stays self-contained: the roots helper is re-implemented in qa-studio (no import from
  spec-drift), as ADR-007 already did for other helpers.

## Consequences
- The `qa-studio` slice (in implementation) owns `project-root.ts` and `app.module.ts`; this slice edits them in
  disjoint, additive form. Its REQ-007 c8 / ADR-007 D2 text should be amended by that slice's Tech Lead
  (follow-up; this slice does not edit another slice's specs).
- A client that sends no roots needs the env pin in its entry (documented).
