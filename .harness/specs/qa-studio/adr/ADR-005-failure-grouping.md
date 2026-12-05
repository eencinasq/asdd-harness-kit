# ADR-005: Failure grouping by normalized signature, with a connection-failure host merge

**Author:** asdd-design-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent)

## Status
Accepted (the spec fold-in of REQ-004 c17 and c18 is pending: design §14, D-1)

## Date
2026-11-26

## Context
REQ-004 requires that each failed test result is in exactly one failure group (c1). Results with the same error
message and the same failing location must share a group (c15, the AMB-001 floor). The full "probable cause" rule is
deferred to Design, and the spec folds it in before Task Planning (OI-2). AP-4 flagged "probable cause" as unclear.

Decision drivers:
- D1 c1 and c15 hold by construction (a property test).
- D2 Deterministic and explainable. The same input gives the same groups and IDs across calls (stable `group_id` for
  `qa_triage_action`).
- D3 Groups what a QA engineer would call one cause: the same assertion failing with different dynamic values, or an
  environment being down.
- D4 Within the synchronous budget at 5,000 results (Q-9).
- D5 No model call (§Conventions). Labels from the host model are optional extras.

## Decision
1. **Normalization of the first line of the error message:**
   - strip ANSI codes;
   - mask PII with the D10 rules (ADR-006);
   - replace numbers with `<n>`, UUIDs with `<uuid>`, hexadecimal identifiers of 8 or more characters with `<hex>`,
     ISO timestamps with `<ts>`, and URL query strings with `?<q>`.
2. **Failure class**, a function of the message alone: `timeout`, `assertion`, `locator`, `connection_refused`,
   `dns`, `tls`, `navigation_timeout`, `http_5xx`, `http_4xx` or `other`. It is derived by ordered regex rules over
   the message text.
3. **Failing location:**
   - Playwright: the first stack frame whose file is inside a test location, as `path:line`.
   - Bruno: the request file plus the failing assertion or test name, or `request` for transport errors.
4. **Signature:** (class, normalized message, location). Results with equal signatures form one group (c17).
5. **Host merge, which takes precedence:** results whose class is connection-level (`connection_refused`, `dns`,
   `tls`, `navigation_timeout`, `http_5xx`) and whose message names the same host form one group, whatever their
   location. The label names the host (c18).
6. `group_id` = `FG-` plus the first 8 hex characters of the SHA-256 of the group key.
7. Groups are ordered by size (descending), then by `group_id`.
8. The default label is `<class> at <location>`, or `<class> on <host>` for a merged group. The host model may submit
   labels.

**c15 holds.** The class, the normalized message and the merge host are functions of the message alone, and the
location is the given location. So two results with the same message and location get the same signature, or both
merge on the same host.

## Alternatives Considered
| Option | D1 | D2 | D3 | D4 | D5 | Verdict |
|---|---|---|---|---|---|---|
| A. Exact (message, location): the floor only | yes | yes | no: dynamic values split one cause into many groups | yes | yes | Rejected on D3 |
| B. Normalized signature plus host merge (chosen) | yes, proved by property | yes | yes | yes, O(n) | yes | Chosen |
| C. Similarity clustering (edit distance or TF-IDF over messages) | not by construction: a threshold can split equal inputs from groups | weak: depends on order and threshold | better recall | O(n²) at 5,000 | yes | Rejected on D1, D2, D4 |
| D. Host model groups the results | not checkable | no | possibly best | yes | no: QA Studio would have to call a model, or trust unvalidated grouping | Rejected on D5 and D1 |

**Strongest argument against:** normalization can merge failures that differ only in a number that matters, for
example "expected 3 items, received 2" and "expected 3 items, received 0", which may have different causes. Option A
would keep them apart. This does not change the decision. Both results are the same assertion at the same location, so
the engineer looks at the same code. The group lists each result with its own unmasked-number evidence, as far as
ADR-006 allows, and the triage actions apply per linked test anyway.

## Consequences
- The class regex rules need fixtures from real Playwright and Bruno outputs (design §12).
- Messages without a host (for example a bare `ECONNREFUSED`) fall back to the per-location signature. That is safe for
  c15.
- The rule is text the spec agent folds into REQ-004 as c17 and c18 (design §14).

## Steering consulted
`security-rules.md` (SEC-05), `quality-gates.phases.md`; requirements REQ-004 c1, c3, c15, OI-2; validation AMB-001;
`anti-patterns.md` AP-4.
