# qa-studio-output-schema — Intent

## Problem

QA Studio's 12 MCP tools return `structuredContent` (design §6 of `qa-studio`) but declare no `outputSchema`. A client
cannot know a result's shape before calling, cannot validate it, and a code-mode host cannot generate typed bindings for
it. spec-drift already declares output schemas (`spec-drift-apps` REQ-001); QA Studio should do the same.

## Outcome

Every QA Studio tool declares an object `outputSchema` that matches the `structuredContent` the result presenter (C06)
builds, including refused and paged results, and the SDK's own output validation passes on every existing e2e call.

## Mapped files

- `tools/qa-studio/src/mcp/output-schemas.ts` (new)
- `tools/qa-studio/src/mcp/output-schemas.spec.ts` (new)
- `tools/qa-studio/src/mcp/{automation,cases,coverage,paging,project,testability,triage}.tools.ts`
- `tools/qa-studio/src/mcp/{automation,cases,coverage,paging,project,testability,triage}.tools.spec.ts`
- `tools/qa-studio/README.md`

## Out of scope

Changing what any tool returns, the presenter, paging, redaction or the views; a code-mode runtime.
