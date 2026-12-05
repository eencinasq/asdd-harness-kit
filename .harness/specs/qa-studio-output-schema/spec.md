# qa-studio-output-schema — Spec (lite)

## Intent

See [intent.md](intent.md): declare an `outputSchema` on every QA Studio tool, matching what the tool already returns.

## Requirements

- **REQ-001.** Every QA Studio tool (`qa_review_testability`, `qa_propose_cases`, `qa_edit_proposed_case`,
  `qa_approve_case`, `qa_automate`, `qa_submit_change`, `qa_resolve_change`, `qa_triage`, `qa_triage_action`,
  `qa_coverage`, `qa_project`, `qa_requirements`, `qa_next_page`) SHALL declare an object `outputSchema` that names its
  fields.
- **REQ-002.** Each schema SHALL require the result envelope the presenter always sets (`project`, `result_id`, `page`,
  `pages`, `outcome`) and SHALL describe the tool's view payload (design §6 response column of `qa-studio`) as optional
  fields, so a refused (`outcome: refused` / `empty`) result and any page of a paged result validate.
- **REQ-003.** Schemas SHALL be loose objects: a payload field added later never turns a result into an error. Every
  non-error result an existing unit or e2e test produces SHALL validate against its tool's schema (the SDK rejects one
  that does not).
- **REQ-004.** Tool behavior SHALL NOT change: same text, same `structuredContent`, same visibility and views.

## Acceptance Criteria

- **AC-001 (REQ-001).** Listing tools on the server shows every tool above with `outputSchema.type === "object"` and at
  least one property.
- **AC-002 (REQ-002, REQ-003).** A refused result, a page-2 result from `qa_next_page`, and an ok result of each tool's
  handler tests validate with the exported zod schema; the e2e suites stay green with SDK output validation active.
- **AC-003 (REQ-004).** The existing unit and e2e suites pass unchanged apart from added assertions.
