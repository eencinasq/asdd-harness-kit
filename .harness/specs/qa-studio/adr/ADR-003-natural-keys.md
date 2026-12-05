# ADR-003: Natural keys instead of UUID identities

**Author:** asdd-design-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent)

## Status
Accepted — Tech Lead, 2026-11-26 (design decision D-3, sess-qa-studio-016)

## Date
2026-11-26

## Context
The Domain agent modeled the QA Studio entities with the natural keys the spec fixes, and left the choice to the Tech
Lead (`sess-qa-studio-014`, uncertainty factor 2):
- `TC-NNN` for a test case (REQ-002 c4, c5);
- the requirement reference value (REQ-002 c9);
- the file path for an automated test, the store folder and the config.
The usual alternative is a UUID identity on every entity, with the natural key as an attribute.

Decision drivers:
- D1 The keys are already fixed and visible to people: `TC-NNN` is the case link in tests (`@TC-NNN`, Bruno `tags`;
  Q-2), and the requirement reference is the folder name (REQ-002 c4).
- D2 Files in the target project's git are the system of record. There is no database to hold a surrogate key.
- D3 Hand edits and merges must keep working: an engineer may rename, move or copy case files.
- D4 Stable handles for transient work (proposals, changes, triage, pages, runs).

## Decision
- Persistent entities use natural keys only:
  - TestCase: `id` `TC-NNN`, unique across `qa/cases/**`, and equal to the file name;
  - RequirementReference: its value, equal to the folder name;
  - AutomatedTest: the path relative to the project root, plus the test title for Playwright;
  - TestResult: the file path plus the title or request name, read only;
  - FailureGroup: `FG-` plus a hash of its signature (ADR-005);
  - StoreFolder: `qa/`;
  - project config: `qa/qa-studio.yaml`.
- No UUID is written to any file.
- Transient handles (`proposal_id`, `change_id`, `triage_id`, `result_id`, `run_id`) are random UUIDs in process memory
  only (D4).
- Integrity checks replace referential integrity:
  - duplicate `id` → reported in `invalid_cases`;
  - folder not equal to `requirement_ref` → invalid;
  - a case link naming no approved case → orphan.

## Alternatives Considered
| Option | D1 | D2 | D3 | D4 | Verdict |
|---|---|---|---|---|---|
| A. Natural keys plus transient UUID handles (chosen) | yes | yes | yes: what you see is the identity | yes | Chosen |
| B. A UUID field in every case file, with `TC-NNN` as a label | no: two identities; the test links to `TC-NNN` anyway | partly: the UUID lives in the file | no: copying a file duplicates the UUID silently | yes | Rejected: a second identity with no reader |
| C. A path-based case identity (`<ref>/TC-NNN`) | partly: tests would have to carry the path | yes | no: moving a case changes its identity | yes | Rejected on D1 |

**Strongest argument against:** natural keys can change. If an engineer renumbers a case or renames a requirement
folder, the links in tests break, and a UUID would have survived. This does not change the decision. The test links
carry `TC-NNN` by spec (Q-2), so a UUID would not protect them. Renaming a reference folder is detected (folder not
equal to `requirement_ref`), and a renumbered ID shows up as an orphan and a gap in `check`, which is the right signal.

## Consequences
- `check` and coverage carry the integrity burden (duplicates, mismatches, orphans), and they already list them.
- A requirement-reference rename is a manual move of the folder plus a field edit. No tool support in v1.
- If the Tech Lead rules for UUIDs, `domain-model.md` and design §4 change (a new ADR supersedes this one), and the
  case file gains a field outside the REQ-002 c4 list.

## Steering consulted
`domain-layer.md` (DOM-04), `docs/architecture/domain-model.md` § QA Studio (Identity note); requirements REQ-002 c4,
c5, c9, Q-2.
