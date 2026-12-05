# qa-studio-output-schema — Tasks

| Task | Requirements | Scope | Depends on |
|------|--------------|-------|------------|
| TASK-001 Output schemas on every QA Studio tool | REQ-001…004 | `tools/qa-studio/src/mcp/output-schemas.ts`, `tools/qa-studio/src/mcp/output-schemas.spec.ts`, `tools/qa-studio/src/mcp/*.tools.ts`, `tools/qa-studio/src/mcp/*.tools.spec.ts` | — |
| TASK-002 README: output schemas | REQ-001 | `tools/qa-studio/README.md` | TASK-001 |

Verification (both): `cd tools/qa-studio && nvm exec 24.22.2 pnpm typecheck && nvm exec 24.22.2 pnpm lint && nvm exec 24.22.2 pnpm test && nvm exec 24.22.2 pnpm test:e2e`
