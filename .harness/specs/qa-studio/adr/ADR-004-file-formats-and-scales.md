# ADR-004: File formats and value scales

**Author:** asdd-design-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent)

## Status
Accepted

## Date
2026-11-26

## Context
The Tech Lead/PO accepted these as Design deferrals in `sess-qa-studio-008` (OI-3, OI-4, AMB-007):
- the testability verdict scale and which values trigger the REQ-001 c2 rewrite;
- test case statuses besides `proposed` and `approved`;
- the priority scale and the flaky flag format;
- the requirement reference format, including the slice-qualified form;
- the project config format;
- the environment allowlist shape.
Each has a spec floor: REQ-001 c1, c2, c6; REQ-002 c4, c9; REQ-003 c8, c13, c14; REQ-004 c14; REQ-005 c9.

Decision drivers:
- D1 Meets each floor exactly, with no new behavior (AP-7: the slice is at all limits).
- D2 Deterministic validation by the server, with named fields (REQ-002 c10, REQ-005 c9).
- D3 Readable and editable by a QA engineer in git (Q-2, Q-4: YAML files).
- D4 Maps to the host-side tools without translation (Playwright MCP `--allowed-origins`; Bruno variables).
- D5 Safe as a path segment and as a Playwright tag (REQ-002 c9; the `@TC-NNN` tag convention).

## Decision
The full schemas are in design §4.3.
- **Verdict scale:** `verifiable`, `partially_verifiable`, `not_verifiable`. The last two require `rewrite` (for the
  PO) and `reason`. `reason_category` is optional.
- **Case statuses:** `proposed` exists only in server memory. `approved` is the only stored value. Any other stored
  value is invalid (REQ-005 c9). No retired or deprecated status: deleting a case is a git operation.
- **Priority:** `high`, `medium`, `low`.
- **Flaky flag:** the optional map `flaky: {marked_at: <ISO date>, failure_group: FG-…, note?: ≤200 chars}`. It never
  changes `status`, and it never excludes the file.
- **Requirement reference:** `^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$`. The harness form is `<slice-id>.REQ-NNN`.
- **Project config:** `qa/qa-studio.yaml`, YAML, `version: 1`. Keys: `frameworks`, `environment_allowlist`,
  `results_locations`, `github_actions`, `conventions`.
- **Environment allowlist:** a list of `{origin: scheme://host[:port], source, reviewed}`. Origins are exact, with no
  path and no wildcard. Matching is on scheme, host and effective port. Entries with `reviewed: false` are effective
  and warned about (RSK-004; ADR-007).

## Alternatives Considered
| Option | D1 | D2 | D3 | D4 | D5 | Verdict |
|---|---|---|---|---|---|---|
| Verdict: binary `verifiable` or `not_verifiable` | yes | yes | yes | n/a | n/a | Rejected: it hides partly testable criteria, which are the common case PO rewrites target |
| Verdict: a 1–5 score | yes | weak: the rewrite threshold is arbitrary | weak | n/a | n/a | Rejected on D2 |
| Statuses: add `retired` and `draft` | no: new lifecycle behavior (AP-7) | yes | yes | n/a | n/a | Rejected on D1 |
| Priority: `P1`…`P4` or `critical`…`low` | yes | yes | equal | n/a | n/a | `high`, `medium`, `low` chosen as the smallest common scale; others are a follow-up |
| Flaky as a boolean | yes | yes | yes | n/a | n/a | Rejected: it loses which group and when, which the engineer needs to unflag |
| Reference: free text within the c9 floor | yes | yes | yes | n/a | no: spaces and Unicode break tags and shells | Rejected on D5 |
| Config: JSON (`qa-studio.json`) | yes | yes | weaker: no comments | yes | n/a | Rejected on D3: YAML matches the case files and keeps comments on merge (REQ-008 c6) |
| Allowlist: bare hostnames, or wildcards | yes | yes | yes | no: Playwright MCP takes origins | n/a | Rejected on D4 |

**Strongest argument against:** a stricter reference pattern rejects real identifiers that teams use, such as titles
with spaces or non-ASCII story keys. The c9 floor alone would accept them. This does not change the decision. The
reference becomes a folder name and appears in Playwright tag contexts and shell commands, where spaces and Unicode
cause the failures c9 exists to prevent. The refusal names the value, so the engineer can choose a safe variant.

## Consequences
- The domain model's `string` types for `steps`, `preconditions` and `expected` are read as text or a list of
  strings. QA Studio writes `steps` as a list. The Domain owner may align the YAML on the next domain revision.
- Teams that want more statuses or priorities need a follow-up slice.
- Wildcard origins (`*.preview.example`) are not supported in v1. Each preview host must be listed.

## Steering consulted
`security-rules.md` (SEC-09), `domain-layer.md`; requirements REQ-001, REQ-002, REQ-003, REQ-004 c14, REQ-005 c9,
REQ-008; `sess-qa-studio-008`; `anti-patterns.md` (AP-7).
