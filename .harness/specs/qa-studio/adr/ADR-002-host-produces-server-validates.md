# ADR-002: The host produces; QA Studio validates, holds and writes

**Author:** asdd-design-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent)

## Status
Accepted

## Date
2026-11-26

## Context
The QA Studio server calls no model and runs nothing (Q-5; validation NFR-002, CON-001; REQ-003 c11, REQ-004 c8). The
host model and agent produce the verdicts, proposed cases, web tests and Bruno requests (§Conventions; AMB-009).
QA Studio must:
- validate what the host submits (REQ-001 c6, REQ-002 c10, REQ-003 c3, c8, c10);
- keep proposed cases off disk (REQ-002 c3);
- write automated tests only after the engineer accepts a diff (REQ-003 c4 to c7).
Open spike item OI-5 / RSK-005 asks whether the host-side generator's own writes can be held until acceptance.

Decision drivers:
- D1 No file in the project changes before approval or acceptance (REQ-002 c3, REQ-003 c4, c6).
- D2 Every submission is validated deterministically by the server (REQ-001 c6, REQ-002 c10, REQ-003 c3, c7, c8, c10).
- D3 Works in hosts without file-edit tools (Claude Desktop; intent Rabbit holes "server-side apply_changes").
- D4 The server keeps no result cache in `qa/` (AMB-003) and writes nothing to `.harness/` (REQ-007 c2).
- D5 The engineer, not the host model, decides approval and acceptance.

## Decision
1. **Two-call tools.** A tool called with the input only returns the deterministic frame: extracted criteria with keys,
   the scale, the reference resolution, existing cases. Called again with the host's judgement, it validates the
   submission against a re-extraction of the same input and stores the valid result. A refusal names each offending
   item.
2. **Process-memory session store.** Proposals (status `proposed`), reviews, pending reviewable changes, triage
   snapshots and paged results live in a TTL-bounded in-memory store. Their handles (`proposal_id`, `change_id`, …)
   are UUIDs and are never persisted.
3. **Submit-content (S4 Mode A).** Directives and briefs tell the host agent:
   - write generated files only under `$TMPDIR/qa-studio/<change-key>/` or return them inline;
   - never write in the project;
   - call `qa_submit_change {files:[{path, content}]}`.
   QA Studio validates the submission, computes the unified diff against the current file, and holds the change.
   `qa_resolve_change accept` re-checks paths and the base hash, then writes atomically, all files or none.
   The default generator and healer path is `playwright-mcp`: a generation or healing brief, with the host agent using
   Playwright MCP. Spike S4 verified Mode A on that path on all three mandatory hosts. `test-agents` stays available
   only when passed explicitly and was not spike-verified (Tech Lead `sess-qa-studio-390`, spec 1.2.5; design 1.0.6).
4. **Acceptance confirmation.**
   - In a view, the Accept button is the engineer's action.
   - When the model calls `qa_resolve_change accept` and the client supports elicitation (S6), the tool asks the
     engineer to confirm with a form showing the paths.
   - Otherwise, the host's own tool-approval prompt and the prompt rule ("call only on the engineer's explicit
     instruction") apply.
5. **Mode B is not part of this decision, and is not required** (spike S4: `HEALER_MODE_B` not-required; TASK-096 abandoned). In Mode B, the host writes first, QA Studio diffs against a snapshot and
   restores on reject. It is designed and contingent on a PO decision (design D-2).

## Alternatives Considered
| Option | D1 | D2 | D3 | D4 | D5 | Verdict |
|---|---|---|---|---|---|---|
| A. Two-call tools, memory store, submit-content (chosen) | yes | yes | yes: the server writes | yes | yes: view button, elicitation | Chosen |
| B. The host writes in place; QA Studio reviews with git diff and reverts on reject (Mode B) | no: the file exists before acceptance | yes, after the fact | no: Claude Desktop cannot write | yes | partly | Rejected as the default; kept as the D-2 contingency for the healer |
| C. Persist proposals and changes under `qa/.pending/` | partly: the store folder changes before approval | yes | yes | no: state in `qa/` beyond cases and config (Q-4) | yes | Rejected on D4 and Q-4 |
| D. The server generates the test from the case by template, with no host | yes | yes | yes | yes | yes | Rejected: it reimplements the generator (intent no-go) and cannot see the app (no locators) |

**Strongest argument against:** the in-memory store loses proposals and pending changes when the host restarts the
server, which some hosts do often. Persisting them would survive that. This does not change the decision. Losing a
proposal costs one host call to regenerate it, and the store answers `RESULT_EXPIRED` instead of failing silently.
Persisting in `qa/` breaks Q-4 and AMB-003, and persisting elsewhere (a user cache) puts Internal, possibly PII, data
outside the project with no owner.

## Consequences
- Every judgement costs two tool calls. The prompts script them (§3.2 of the design).
- The P3 web path depends on S4 Mode A per host. Where it fails, the brief path (Playwright MCP, the host writes to
  staging) remains, and the healer may need D-2.
- `serve` shares in-memory state only with hosts that connect to its `/mcp` endpoint (ADR-008).

## Steering consulted
`security-rules.md` (SEC-04, SEC-05, SEC-09), `domain-layer.md` (DOM-04 state ownership), `quality-gates.phases.md`;
requirements §Conventions, REQ-001…REQ-004; `tools/spec-drift/src/common/mcp/elicitation.ts`.
