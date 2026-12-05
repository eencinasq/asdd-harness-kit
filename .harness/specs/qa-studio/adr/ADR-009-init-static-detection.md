# ADR-009: `init`: static detection, the convention set, absent-key merge, `qa/` created with no framework

**Author:** asdd-design-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent)

## Status
Accepted (the REQ-008 c5 fold-in is pending: design §14, D-1)

## Date
2026-11-26

## Context
`qa-studio init` reports detected frameworks, test locations, hosts and conventions, and creates `qa/` with the
project config. It never changes existing test files, case files or set config values (REQ-008 c1 to c8). Open for
Design:
- the convention set (OI-4a, which the spec folds into c5);
- what `init` reports or offers when `qa/` exists;
- whether `qa/` is created when no framework is detected (c7);
- how results locations are filled (REQ-005 Open).

Decision drivers:
- D1 No project code is executed: `playwright.config.ts` is TypeScript that would run on import (REQ-003 c11 spirit;
  intent no-go).
- D2 Nothing existing changes (REQ-008 c3, c6).
- D3 The convention set feeds generation ("generation imitates the project's existing tests", intent Rabbit holes):
  locators, tags, file naming, base URL.
- D4 Shift-left: cases can be designed before any automation exists (intent §Problem).
- D5 A testable, closed set (AP-4; TRC-005).

## Decision
1. **Static detection only.** Config files are read as text. Literal values are extracted by targeted patterns
   (`testDir: '…'`, `baseURL: '…'`, `testIdAttribute: '…'`, the `allure-playwright` reporter `resultsFolder` or
   `outputFolder`). A non-literal value (a variable, `process.env`) is reported as "not detected (non-literal)", and the
   engineer sets it in `qa/qa-studio.yaml`.
2. **Convention set (closed):**
   - Playwright: config file, test directory, test file suffix, test ID attribute, base URL, tag style (`tag` option or
     title tag) and page-object folder.
   - Bruno: collection root (`bruno.json`), environment names and base-URL variable name.
   - Results: Allure results directory and Bruno report paths (from `package.json` scripts `--reporter-json` and
     `--reporter-junit`).
   - GitHub Actions: names of the artifacts that upload them (`actions/upload-artifact` steps in
     `.github/workflows/*.yml`).
   Each item is reported with its value or "none detected".
3. **Results locations** are filled from that detection, and the engineer may edit them (closes the REQ-005 open
   point). If `allure-playwright` is a dependency and no folder is set, the default is `allure-results`.
4. **Existing `qa/`.** `init` merges only absent keys into `qa/qa-studio.yaml` through the YAML Document API, which
   keeps comments and order. It never changes a set value and never touches `qa/cases/**`. It reports each set value
   that differs from detection as "differs from detection, kept".
5. **No framework detected.** `init` reports it (c7) and still creates `qa/` and the config with `frameworks: {}`, so
   case design works before automation (D4).
6. **Writes** go only to `qa/qa-studio.yaml` and the folders `qa/` and `qa/cases/`. Nothing under a test location or
   `.harness/` is written.

## Alternatives Considered
| Option | D1 | D2 | D3 | D4 | D5 | Verdict |
|---|---|---|---|---|---|---|
| A. Static text detection, closed set, absent-key merge (chosen) | yes | yes | yes | yes | yes | Chosen |
| B. Load `playwright.config.ts` (tsx or `playwright --list`) for exact values | no: executes project code | yes | yes, more precise | yes | yes | Rejected on D1 |
| C. Open-ended detection ("whatever looks like a convention") | yes | yes | yes | yes | no: not testable | Rejected on D5 (AP-4) |
| D. On an existing `qa/`, offer a reviewable change for differing values | yes | yes, if accepted | yes | yes | yes | Deferred: new interaction (AP-7). The report gives the information. |
| E. Do not create `qa/` when no framework is detected | yes | yes | n/a | no | yes | Rejected on D4 |

**Strongest argument against:** static extraction misses computed configs (`testDir: path.join(__dirname, 'e2e')`, a
`baseURL` from env), which are common in mature projects. Loading the config would get them right. This does not change
the decision. Executing project code from a tool whose security posture is "the server runs nothing" is the larger
risk. A missed value is reported as non-literal and fixed once in `qa/qa-studio.yaml`, which then wins over detection
(REQ-008 c4).

## Consequences
- Detection patterns need fixtures for common config styles (design §12).
- The REQ-008 c5 fold-in text in design §14 makes the set testable.
- `init` re-runs are idempotent: once every key is present, nothing is written.

## Steering consulted
`security-rules.md` (SEC-09), `structure.md`; requirements REQ-003 c11, REQ-005 Open, REQ-008; validation AMB-002,
ACT-001, TRC-001, TRC-005; `anti-patterns.md` AP-4, AP-7.
