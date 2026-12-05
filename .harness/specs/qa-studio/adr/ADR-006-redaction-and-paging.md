# ADR-006: Structural exclusion plus deterministic masking at one choke point; byte-exact 8 KB paging

**Author:** asdd-design-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent)

## Status
Accepted

## Date
2026-11-26

## Context
Test data is Internal and may contain PII (PO, NFR-001, `sess-qa-studio-008`). REQ-006 c8 forbids raw request bodies,
raw response bodies and attachment content in summaries, view results and bug text. REQ-006 c6 and REQ-004 c11 forbid
credential values. The masking method is a Design deferral (OI-4). REQ-006 c1 and c2 require a text summary that names
every item, at most 8 KB inline, with every item on exactly one page.

Decision drivers:
- D1 The c8 floor holds by construction, not by pattern matching.
- D2 One choke point, so no output path can skip masking (SEC-05).
- D3 Deterministic and testable. The same input gives the same masked text, which grouping also relies on (ADR-005).
- D4 No external service and no model (NFR-002).
- D5 The 8 KB rule is exact (bytes, not characters), and no item is split or lost.

## Decision
1. **Structural exclusion at parse time.** The Allure and Bruno adapters copy only allow-listed keys: status, message,
   the first trace frames, step names, labels, file, request name, URL and status code. Bodies, headers and attachment
   content are never copied. Attachment names, types and paths are kept.
2. **Masking (D10), applied in this order to every string that came from a result or the environment:**
   1. exact values of environment variables whose names match
      `/(TOKEN|SECRET|PASSWORD|PASSWD|API_?KEY|PRIVATE|CREDENTIAL|COOKIE|SESSION)/i`, and of the variables named in case
      `credentials` → `<secret:NAME>`;
   2. bearer and basic credentials, JWTs and known token prefixes (`ghp_`, `gho_`, `github_pat_`, `xox[abp]-`, `AKIA`,
      `sk-`) → `<token>`;
   3. sensitive key/value pairs in JSON, query, header or form syntax → `key=<redacted>`;
   4. email addresses → `<email>`;
   5. URL user information and query strings → `?<redacted>`;
   6. runs of 9 or more digits, separators allowed (card, phone and ID numbers) → `<number>`. File paths and file
      names are exempt: a token counts as a path if it contains `/` or `\`, or ends with a known file extension, and
      `file://` URLs count as paths. In other URLs, digits in the path, query and fragment are masked, except a path
      segment that is itself a file name (Tech Lead, `sess-qa-studio-329`; design 1.0.3);
   7. truncation to 1,000 characters per evidence string.
3. **Choke point.** The result presenter (C06) and the logger run D10 on every output string. Adapters return raw
   allow-listed fields, and nothing else formats output.
4. **Paging (D11).** Each item is rendered to one line or block. Pages fill up to `8192 − header − footer` UTF-8 bytes.
   An item that alone exceeds the page is truncated with a "full item: `qa_next_page`… or the view" note, and is never
   split across pages. The footer states the exact next call (`qa_next_page {result_id, page}`). `structuredContent`
   is paged with the same page: it carries exactly the items of that text-summary page, never the full payload. The
   view loads further pages with `qa_next_page` (Tech Lead, `sess-qa-studio-207`; design 1.0.2).

## Alternatives Considered
| Option | D1 | D2 | D3 | D4 | D5 | Verdict |
|---|---|---|---|---|---|---|
| A. Exclusion plus deterministic masking at a choke point (chosen) | yes | yes | yes | yes | yes | Chosen |
| B. Masking only, bodies included but scrubbed | no: unknown PII shapes in bodies leak | yes | yes | yes | yes | Rejected on D1 |
| C. NER or ML PII detection | n/a | yes | no: model-dependent | no: a dependency or service | yes | Rejected on D3, D4 |
| D. Host model asked to redact | no | no | no | no: QA Studio would send raw data to the model first | yes | Rejected |
| E. Paging by item count | yes | yes | yes | yes | no: 8 KB is not guaranteed | Rejected on D5 |

**Strongest argument against:** pattern masking misses PII that has no recognizable shape, such as names and addresses
inside an assertion message ("expected 'Ana Pérez' to be visible"). A stricter rule would drop all quoted strings. This
does not change the decision. Dropping quoted strings removes the evidence the engineer needs to triage, and REQ-006 c8
sets the floor at bodies and attachments, which exclusion meets fully. The residual risk is documented in the README:
use synthetic test data.

## Consequences
- Masked evidence is sometimes less specific. The engineer opens the local report for the full text, and QA Studio
  never copies it.
- A new token format needs a new pattern, which is a unit-tested domain change.
- Paging state (`result_id`) expires after 1 h, after which the answer is `RESULT_EXPIRED`.

## Steering consulted
`security-rules.md` (data classification, SEC-04, SEC-05, SEC-09); requirements REQ-004 c3, c11, c13, REQ-006 c1, c2,
c6, c8; `sess-qa-studio-008` (NFR-001).
