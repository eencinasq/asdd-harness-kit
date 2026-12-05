# qa-studio-output-schema — Design (lite)

## Approach

One new module, `src/mcp/output-schemas.ts`, holds every output schema (zod, `z.looseObject`, the pattern of
`tools/spec-drift/src/analysis/analysis.output.ts`).

- `ResultEnvelope`: the keys C06 `ResultPresenter` always writes — `project`, `result_id`, `page`, `pages`, `outcome`
  (`ok | running | refused | empty`; `fault` is `isError` and never validated) — plus the optional keys it writes on
  some results (`page_lists`, refusal `code`, named items).
- `withPayload(shape)`: the envelope extended with the tool's payload fields, each `.optional()`. A refused result
  carries the envelope only; a later page carries a slice of each paged list.
- One exported schema per tool, e.g. `QaCoverageOutput`, `QaTriageOutput`, typed after design §6 of `qa-studio` and the
  `data` each handler hands to the presenter. `qa_next_page` uses the envelope alone (it returns a page of any tool).

Each `@Tool({...})` adds `outputSchema: <Schema>`. Nothing else in the handlers, presenter, or views changes.

## Verification

- `output-schemas.spec.ts`: every schema accepts a presenter-built ok result, a refused result and a page-2 result, and
  rejects a result without the envelope.
- Each `*.tools.spec.ts` asserts its tools list an object `outputSchema` (REQ-001).
- The e2e suites run unchanged: the SDK validates every non-error result against the declared schema.
