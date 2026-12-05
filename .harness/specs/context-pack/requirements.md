# Requirements: context-pack — `asdd context`, a budgeted spec-vs-code Context pack

**Author:** asdd-spec-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent; skills `domain-language-extraction`, `anti-pattern-detection`)

Spec version: 1.5.1
Status: READY
Scope: ad-hoc / `context-pack` (must_have)
Governance Mode: PEER-REVIEW-ONLY
Spec confidence score: 0.87
Uncertainty Factors: (1) REQ-009 AC5 picks `gap` + label `degraded source` for code-side items under a degraded
Codegraph index; the capability has no text for it (validation AMB-002, PO-approved correction pass). (2) REQ-005 AC3
gives `gap` to a Feature whose `scope_paths` cover no file, derived from the BEH-04 `gap` meaning (spec without code);
pending PO confirmation. (3) DOM-001 (domain model `sym:` id form, `context_refs` relationship) is open with the
Domain agent; it does not change any term used here. (4) 1.5.0: "Generated report item" is not in the domain model
yet (Domain agent to rule, via slice `context-pack-query-hygiene`); the report rule applies within one verdict and in
query mode only, pending PO question SQ-1 of that slice.
Last updated: 2026-12-05
Owner: Tech Lead (squad)

Source: `.harness/specs/context-pack/capability.md` CAP-001, BEH-01…BEH-07 and its Non-Functional Requirements.
Out of scope: former BEH-08…BEH-10, `context_refs`, span attribution (slice `context-pack-adoption`).

## Definitions

- **The system:** the `asdd context <slice-id|query> [--budget <n>] [--json]` command.
- **Slice mode / query mode:** when the argument equals the id of a slice in `.harness/state/registry.json`, the
  system runs in slice mode; otherwise it runs in query mode with the argument as the query.
- **Query terms:** in query mode, the argument split on whitespace; in slice mode, the slice id split on `-`
  (PO-accepted 2026-11-27, Q-S2).
- **Lexical score:** the score the Knowledge index search returns for a spec-side item; every other item, and every
  item in slice mode, has lexical score 0 (PO-accepted 2026-11-27, Q-S2).
- **Owned file:** a file covered by the `scope_paths` of any Feature of any slice, with directories and globs
  expanded against the working tree at run time.
- **Vendored file:** a file whose first line starts with `// GENERATED from cli/src/harness/`.
- **Code file:** a file whose extension is the extension of at least one file in which the Codegraph index lists a
  symbol (a node whose kind is not `file` or `import`). A data or markup format the index lists without symbols
  (`.json`, `.yml`, `.yaml` on this repository) is not a code file (1.3.0).
- **Symbol id:** `sym:<repo-relative path>:<line>:<symbol name>` (Pack item id form the domain model leaves to Spec).
- **Estimated tokens:** ceil(UTF-8 byte length / 4) of the complete output in the selected format (text or `--json`),
  the printed size and the dropped summary included. If the digit count of the printed size changes the result, the
  larger value is the size.
- **Pack item identity:** each Pack item id appears at most once in a Context pack. An item reached from more than one
  parent (a file covered by two Features, a Feature that implements two matched Requirements) is one Pack item that
  lists every parent.
- **Dropped summary:** the number of dropped Pack items, that number per item type (`req`, `ac`, `spec`, `feature`,
  `file`, `symbol`, each type with at least one dropped item, in that order), and the ids of the first 20 dropped
  items in cut order (1.3.0). Since 1.5.0 the dropped items need not be a suffix of the cut order; the 20 ids are the
  first 20 dropped items in cut order, kept items skipped.
- **Verdict order / worst verdict:** the order `gap`, `stale`, `unspecified`, `implemented`; the worst verdict of a set
  is the first verdict of that order present in the set.
- **Generated report item (1.5.0; 1.5.1 doc type only):** a `spec:` Pack item whose Knowledge index chunk doc type
  is `measurement`, `spec-coverage-report`, `spec-validation-report`, or `code-review-report` (the doc type is the
  indexed file's name without `.md`). Every other `spec:` Pack item (for example `anti-patterns`, `glossary`, `lessons`, `intent`,
  `capability`, `requirements`, `design`, `tasks`) is not a Generated report item (`context-pack-query-hygiene` PO Q2).
- **Cut order (1.5.0):** Contrast verdict in verdict order; within one verdict, in query mode only, every Pack item that
  is not a Generated report item before every Generated report item; then lexical score descending; then item id
  ascending by UTF-16 code unit comparison. In slice mode the cut order is the 1.4.0 order (verdict, score, id). The
  slice-mode candidate item set is unchanged; the slice-mode kept set may change under REQ-008 AC1 (1.5.1 note).
- **Degraded source:** the Knowledge index when `asdd knowledge sync --check` exits non-zero; the Codegraph index when
  `codegraph` cannot be started or `codegraph status --json` reports `initialized: false`.

---

## Feature: Spec side and trace

### REQ-001: Return matching spec-side Pack items with excerpts

**Category:** FEATURE
**Source:** BEH-01
**Description:** The system returns the Requirement, AC, and spec-section Pack items that match the argument, each with
its id and an excerpt.
**Actor:** Pipeline agent

**Acceptance Criteria (EARS):**
- When a Pipeline agent runs `asdd context <slice-id>` in slice mode, the system shall list as Pack items the
  `req:`, `ac:`, and `spec:` knowledge nodes of that slice, each with its node id and excerpt.
- When a Pipeline agent runs `asdd context <query>` in query mode, the system shall list as Pack items the `req:`,
  `ac:`, and `spec:` knowledge nodes the Knowledge index search returns for the query, each with its node id, excerpt,
  and lexical score.
- When the system prints an excerpt, the system shall print the text of that node's Knowledge index chunk and shall
  not print the full content of the file the node comes from.

**Domain Entities:** Context pack, Pack item, Requirement, Knowledge index
**Non-Functional Classification:** PERFORMANCE (context size)
**Priority:** MUST
**Traceability:** capability.md → Functional Scope → BEH-01

### REQ-002: Trace each matched Requirement to Features and files

**Category:** FEATURE
**Source:** BEH-02
**Description:** For each matched Requirement the system lists its Features and the files their `scope_paths` cover.
**Actor:** Pipeline agent

**Acceptance Criteria (EARS):**
- When the Context pack holds a Requirement, the system shall list as Pack items the Features that implement it
  (`feature:` node ids) and, under each Feature, the files its `scope_paths` cover (`file:` node ids).
- When a `scope_paths` entry is a directory or a glob, the system shall list each file it covers in the working tree at
  run time, in place of the directory or glob.
- If a `scope_paths` entry is an absolute path, then the system shall list `invalid scope path` with the slice id and
  the Feature id of that entry only, shall not print the entry text, and shall not read it.
- When a file is covered by the `scope_paths` of more than one Feature in the Context pack, the system shall list it
  as one Pack item with each of those Features as a parent.
- If a Requirement's implementing-Feature link points at a Feature that does not exist, then the system shall treat
  that Requirement as having no Feature for that link.

**Domain Entities:** Context pack, Pack item, Requirement, Feature, Knowledge index
**Non-Functional Classification:** SECURITY (absolute paths)
**Priority:** MUST
**Traceability:** capability.md → BEH-02; Non-Functional Requirements → Security (absolute `scope_paths`)

## Feature: Code side

### REQ-003: List code symbols for traced files and query terms

**Category:** FEATURE
**Source:** BEH-03
**Description:** The system lists the Codegraph index symbols of the traced files and of the query terms, leaving out
vendored files.
**Actor:** Pipeline agent

**Acceptance Criteria (EARS):**
- When the Context pack holds a traced file that the Codegraph index covers, the system shall list each symbol of that
  file as a Pack item with its symbol id, name, kind, and `file:line`.
- When the Codegraph index returns symbols for the query terms, the system shall list each such symbol as a Pack item
  with its symbol id, name, kind, and `file:line`.
- If a traced file is not covered by the Codegraph index, then the system shall list that file with the label
  `not indexed`.
- If a symbol or traced file is in a vendored file, then the system shall leave it out of the Context pack and shall
  state the number of vendored files it left out.

**Domain Entities:** Context pack, Pack item, Codegraph index
**Non-Functional Classification:** PERFORMANCE (context size)
**Priority:** MUST
**Traceability:** capability.md → BEH-03 (Q3)

## Feature: Contrast

### REQ-004: Decide the Contrast verdict

**Category:** FEATURE
**Source:** BEH-04
**Description:** The system assigns the BEH-04 `stale`, `gap`, and `unspecified` verdicts; the `implemented` rule and
the roll-up are REQ-005.
**Actor:** Pipeline agent

**Acceptance Criteria (EARS):**
- When a Feature has a recorded `evidence_hash` and its recomputed `evidence_hash` differs from it, the system shall
  give the verdict `stale` to that Feature and to each of its files, whatever the slice status.
- If a Feature has no recorded `evidence_hash`, then the system shall not give it the verdict `stale` and shall label
  it `no evidence`; its verdict comes from its files (REQ-005).
- When a Requirement has no Feature, the system shall give it the verdict `gap`.
- When a traced file is missing from the working tree, or is a code file with 0 indexed symbols, the system shall give
  that file the verdict `gap`.
- When a symbol matching the query terms is in a non-vendored file that is not an owned file, the system shall give
  that symbol the verdict `unspecified`.

**Domain Entities:** Pack item, Contrast verdict, Requirement, Feature, Codegraph index
**Non-Functional Classification:** —
**Priority:** MUST
**Traceability:** capability.md → BEH-04 (Q5)

### REQ-005: Exactly one Contrast verdict per Pack item

**Category:** FEATURE
**Source:** BEH-04 ("Each Pack item gets exactly one verdict")
**Description:** Every Pack item carries exactly one Contrast verdict: the worst verdict among the rules and parents
that apply to it, with `implemented` only when every traced Feature and file is `implemented`.
**Actor:** Pipeline agent

**Acceptance Criteria (EARS):**
- When more than one REQ-004 rule, or more than one parent, gives a verdict to a Pack item, the system shall give it
  the worst verdict among them (Q-S1 as refined by validation CON-001).
- When a traced file exists and no REQ-004 rule and no REQ-009 AC5 rule gives it a verdict, the system shall give it
  the verdict `implemented`.
- When the Context pack holds a Feature, the system shall give it the worst verdict among its own REQ-004 verdict and
  the verdicts of its files, and the verdict `gap` when its `scope_paths` cover no file.
- When the Context pack holds a Requirement that has one or more Features, the system shall give it the worst verdict
  among those Features, so that it is `implemented` only when every Feature and every file traced from it is
  `implemented` (capability BEH-04 `implemented`).
- When the Context pack holds an AC, a spec section, or a symbol in an owned file, the system shall give it the
  verdict of its Requirement (AC, spec section) or of its file (symbol), with that file's verdict decided by these
  rules whether or not the file is itself a Pack item.

**Domain Entities:** Pack item, Contrast verdict, Requirement, Feature
**Non-Functional Classification:** —
**Priority:** MUST
**Traceability:** capability.md → BEH-04 ("implemented": traced, files exist, symbols present, not stale);
spec-validation-report.md CON-001, AMB-001

## Feature: Budget

### REQ-006: Estimate size in estimated tokens

**Category:** FEATURE
**Source:** BEH-05 (Q7)
**Description:** The system sizes the Context pack as ceil(UTF-8 bytes / 4) and labels it "estimated tokens".
**Actor:** Pipeline agent

**Acceptance Criteria (EARS):**
- When the system prints a Context pack, it shall state the pack size as ceil(UTF-8 byte length of the full output / 4)
  with the label `estimated tokens`.
- The system shall not label the size `tokens` alone and shall not add it to, or read it from, cost-metrics token
  measurements.

**Domain Entities:** Context pack
**Non-Functional Classification:** PERFORMANCE (context size)
**Priority:** MUST
**Traceability:** capability.md → BEH-05

### REQ-007: Default budget 8,000, `--budget` override, and exit status

**Category:** FEATURE
**Source:** BEH-05; Non-Functional Requirements → Performance ("Default output ≤ 8,000 estimated tokens")
**Description:** The budget is 8,000 estimated tokens unless `--budget <n>` sets it; the exit status separates a
printed pack from a usage error.
**Actor:** Pipeline agent

**Acceptance Criteria (EARS):**
- When `asdd context` runs without `--budget`, the system shall produce output of at most 8,000 estimated tokens,
  except in the over-budget case REQ-008 AC4 defines.
- When `asdd context` runs with `--budget <n>`, the system shall produce output of at most `n` estimated tokens,
  except in the over-budget case REQ-008 AC4 defines.
- If `--budget` is given a value that is not a positive integer, or the arguments are otherwise invalid, then the
  system shall print no Context pack and shall exit with status 2 (PO-accepted 2026-11-27, Q-S4).
- When the system prints a Context pack, degraded or not, it shall exit with status 0 (PO-accepted 2026-11-27, Q-S4).

**Domain Entities:** Context pack
**Non-Functional Classification:** PERFORMANCE (context size)
**Priority:** MUST
**Traceability:** capability.md → BEH-05; PO decision Q-S4; spec-validation-report.md CON-002, ACT-001

### REQ-008: Cut order and dropped ids

**Category:** FEATURE
**Source:** BEH-05 (F-1, PO-accepted assumption)
**Description:** When the items do not fit the budget, the system keeps them in a fixed order and prints a bounded
summary of what it dropped.
**Actor:** Pipeline agent

**Acceptance Criteria (EARS):**
- When the Pack items do not fit the budget, the system shall visit the items once in cut order (Definitions) and
  keep an item when the complete output of the items kept so far plus that item, with every other item dropped (the
  size and the dropped summary of that set included), is within the budget; otherwise it shall drop that item and go on
  with the next one, so a later item that still fits is kept after an earlier item that did not (1.5.0, replaces "the
  longest prefix"; `context-pack-query-hygiene` PO Q1 option d3).
- When the system drops one or more Pack items, it shall print the dropped summary in the Context pack: the number
  of dropped items, the number per item type, and the ids of the first 20 dropped items in cut order (1.3.0; 1.5.0:
  dropped items may lie between kept items in cut order).
- When no Pack item is dropped, the system shall state that 0 items were dropped.
- If no Pack item can be kept under AC1 and the header, the degraded-source statements, and the dropped summary of all
  items alone exceed the budget, then the system shall still print all of them, keep 0 items, and state `over budget`
  with the size in estimated tokens (PO-accepted 2026-11-27, Q-S3).
- When the system decides which Pack items to keep, it shall use only the cut order, the output of each candidate set,
  and the budget, so the same items, verdicts, scores, ids, budget, and format give the same kept set (REQ-010).
- When the system prints a Context pack, it shall print the kept Pack items in cut order of the run's mode, and shall
  print the parent ids of each Pack item with the parents that are Pack items first, in that same cut order (in query
  mode: Generated report items after the other items of the same verdict), then the parent ids that are not Pack
  items, by id ascending in UTF-16 code units (1.5.1).

**Domain Entities:** Context pack, Pack item, Contrast verdict
**Non-Functional Classification:** PERFORMANCE (context size)
**Priority:** MUST
**Traceability:** capability.md → BEH-05; anti-patterns.md (discovery) F-1; 1.5.0: amendment
`.harness/specs/context-pack/amendments/2026-12-05T00-34-58-856Z.md`, `context-pack-query-hygiene` capability BEH-01,
BEH-02 and requirements REQ-001, REQ-002

### REQ-013: Name the stale owners behind a `stale` verdict

**Category:** FEATURE
**Source:** amendment 2026-12-03 (slice `context-pack-stale-owner`, prerequisite of `context-pack-adoption` REQ-001;
QA OBS-001 of this slice)
**Description:** A `stale` Pack item names the Features with a stale evidence hash that its verdict comes from,
bounded per item; no verdict changes.
**Actor:** Pipeline agent

**Acceptance Criteria (EARS):**
- When a Pack item has the verdict `stale`, the system shall name its stale owners as
  `feature:<slice-id>:<feature-id>` ids, as ` stale from <id>, …` in text after the labels and symbol fields and before
  ` parents`, and as the keys `stale_from` and `stale_from_count` after `parents` in `--json`.
- The system shall order the stale owner ids by UTF-16 code units (REQ-010).
- When a Pack item has more than 5 stale owners, the system shall name the first 5 and state the rest as
  ` (+<m> more)` in text and through `stale_from_count` in JSON (PO 2026-12-03).
- The system shall not change any verdict or label, and shall name no stale owners on an item whose verdict is not
  `stale`.
- The system shall count the stale owner text in the budget fit (REQ-006…REQ-008).

**Domain Entities:** Pack item, Contrast verdict, Feature
**Non-Functional Classification:** —
**Priority:** MUST
**Traceability:** `.harness/specs/context-pack-stale-owner/spec.md` REQ-001…REQ-005 (definitions of stale owners per
item type); amendment `.harness/specs/context-pack/amendments/2026-12-03T23-26-31-384Z.md`

## Feature: Fail closed

### REQ-009: Name each degraded source; never report "no prior art"

**Category:** FEATURE
**Source:** BEH-06 (Q9, KNO-07)
**Description:** The system states each degraded source and its state, and never presents an empty result from a
degraded source as "no prior art".
**Actor:** Pipeline agent

**Acceptance Criteria (EARS):**
- If `asdd knowledge sync --check` exits non-zero, then the system shall state in the Context pack that the Knowledge
  index is degraded, with the state `missing` or `stale` and the files that check named.
- If `codegraph` cannot be started, then the system shall state in the Context pack that the Codegraph index is
  degraded with the state `codegraph missing`.
- If `codegraph status --json` reports `initialized: false`, then the system shall state in the Context pack that the
  Codegraph index is degraded with the state `not initialized`.
- While a source is degraded, the system shall not print "no prior art" or state that a result is empty without
  naming that degraded source next to it.
- While the Codegraph index is degraded, the system shall give each traced file the verdict `gap` with the label
  `degraded source`, and shall give the verdict `implemented` to no file, symbol, Feature, or Requirement.

**Domain Entities:** Context pack, Pack item, Contrast verdict, Knowledge index, Codegraph index
**Non-Functional Classification:** RELIABILITY
**Priority:** MUST
**Traceability:** capability.md → BEH-06; spec-validation-report.md AMB-002

## Feature: Determinism

### REQ-010: Byte-identical output

**Category:** FEATURE
**Source:** BEH-07
**Description:** Two runs on the same working tree and indexes print the same bytes.
**Actor:** Pipeline agent

**Acceptance Criteria (EARS):**
- When `asdd context` runs twice with the same arguments on the same working tree, Knowledge index, and Codegraph
  index, the system shall print byte-identical output, in text and with `--json`.
- The system shall not print wall-clock times, durations, or process ids in the Context pack; paths follow REQ-012
  AC4.

**Domain Entities:** Context pack, Knowledge index, Codegraph index
**Non-Functional Classification:** RELIABILITY
**Priority:** MUST
**Traceability:** capability.md → BEH-07; Success Metrics ("run twice produces byte-identical output")

## Feature: Non-functional

### REQ-011: p95 wall time ≤ 3 s

**Category:** IMPROVEMENT
**Source:** Non-Functional Requirements → Performance (PO-accepted assumption; one `codegraph context -f json` call
takes 0.23 s here)
**Description:** `asdd context <slice-id>` finishes within 3 s at p95 on this repository.
**Actor:** Pipeline agent

**Acceptance Criteria (EARS):**
- While the Knowledge index and the Codegraph index are warm (one unmeasured run first), when `asdd context
  context-pack` runs 10 times on this repository, the system shall complete with a nearest-rank p95 wall time (the
  slowest of the 10 runs) of at most 3.0 s, including the `asdd knowledge sync --check` rescan.

**Domain Entities:** Context pack, Knowledge index, Codegraph index
**Non-Functional Classification:** PERFORMANCE
**Priority:** MUST
**Traceability:** capability.md → Non-Functional Requirements → Performance

### REQ-012: Read-only, no shell, no network, repo-relative

**Category:** IMPROVEMENT
**Source:** Non-Functional Requirements → Security
**Description:** The command reads and never writes, spawns `codegraph` without a shell, and calls no network.
**Actor:** Pipeline agent

**Acceptance Criteria (EARS):**
- When `asdd context` exits, the repository, `.harness/knowledge/`, and `.codegraph/` shall hold the same set of
  files with the same contents and modification times as before it ran. The only exception: while a `codegraph`
  call runs, SQLite may create its transient `-wal` and `-shm` files next to `.codegraph/codegraph.db`, provided
  they are gone when that call returns (PO amendment 2026-11-29).
- The system itself shall open no file for writing.
- When the system starts `codegraph`, it shall pass the arguments as an array with no shell.
- When `asdd context` runs, the system shall open no network connection.
- When the system prints a path, the system shall print it repository-relative with forward slashes and shall print
  no absolute path.
- If a covered or matched path is named `.env` or starts with `.env`, then the system shall not open it.

**Domain Entities:** Context pack, Knowledge index, Codegraph index
**Non-Functional Classification:** SECURITY
**Priority:** MUST
**Traceability:** capability.md → Non-Functional Requirements → Security

---

## Coverage

| Capability item | REQs |
|---|---|
| BEH-01 | REQ-001 |
| BEH-02 | REQ-002 |
| BEH-03 | REQ-003 |
| BEH-04 | REQ-004, REQ-005, REQ-009 (AC5) |
| BEH-05 | REQ-006, REQ-007, REQ-008 |
| BEH-06 | REQ-009 |
| PO Q-S4 (exit codes) | REQ-007 |
| BEH-07 | REQ-010 |
| NFR Performance | REQ-011, REQ-007 |
| NFR Security | REQ-012, REQ-002, REQ-010 |
| Amendment 1.5.0/1.5.1 (`context-pack-query-hygiene` BEH-01, BEH-02) | REQ-008 AC1, AC2, AC4, AC5, AC6; Definitions "Generated report item", "Cut order", "Dropped summary" |

## PO decisions (resolved 2026-11-27)

The PO accepted all four recommendations as written ("Sí, las tres", 2026-11-27).

- **Q-S1** (REQ-005): verdict of items no BEH-04 rule decides. Accepted: inherit from the traced-from item, worst
  verdict wins, `implemented` as the last fallback. **Refined by validation CON-001** (correction pass approved by the
  PO 2026-11-27, "Sí, corregir"): a Requirement or Feature takes the worst verdict among its Features or files
  (`gap` > `stale` > `unspecified` > `implemented`) and is `implemented` only when every traced Feature and file is
  `implemented`; ACs and spec sections inherit from their Requirement. The `implemented` fallback applies only to a
  traced file that exists and that no rule decides.
- **Q-S2** (Definitions, REQ-001/REQ-008): slice-mode query terms and lexical score. Accepted: slice id split on
  `-`, score 0 outside query-mode search hits.
- **Q-S3** (REQ-008): mandatory parts larger than the budget. Accepted: print them, keep 0 items, state
  `over budget`.
- **Q-S4** (for Design): exit codes and an invalid `--budget` value. Accepted: exit 0 whenever a pack prints
  (degraded or not), exit 2 on a usage error, including a `--budget` that is not a positive integer. Since 1.1.0
  (validation ACT-001) it is REQ-007 AC3/AC4; Design records the rest of the command contract.

## Changelog

- **1.5.1 (2026-12-05)** — Errata from `context-pack-query-hygiene` validation (`spec-validation-report.md`; PO/TL
  eencinas "si", option a). AMB-003: new REQ-008 AC6 makes the print order normative: kept Pack items print in the
  cut order of the run's mode, and parent ids that are Pack items print in that same cut order (query mode: the 1.5.0
  order with Generated report items last within a verdict), then non-item parent ids by id; this matches the current
  `renderUnsized` and `sortedParents` (`context-pack.mjs:849`, `:784-788`), which use the cut comparator. AMB-004:
  "Generated report item" is decided by chunk doc type only ("directly under" removed). CON-001: Definitions note that
  the slice-mode candidate set is unchanged and the slice-mode kept set may change. No other wording changed.

- **1.5.0 (2026-12-05)** — Amendment (PO eencinas 2026-12-04, Q1 of slice `context-pack-query-hygiene`; `asdd slice
  amend` 2026-12-05T00:34:58.856Z). (1) REQ-008 AC1: the budget cut visits items in cut order and keeps every item that
  still fits after an earlier one did not (option d3), instead of the longest prefix; one oversized Pack item (a
  `measurement.md` section of 49,601 estimated tokens) no longer ends the pack (query packs of 7 of 8 baseline slices
  held 734–1,659 of 8,000). Applies in both modes, so slice packs can change too; the two official boot figures are
  protected by `context-pack-query-hygiene` REQ-003 (recorded pack tokens), not by this contract. (2) Definitions
  "Generated report item" and "Cut order": in query mode, Generated report items come after every other item of the
  same Contrast verdict (option b). Interaction with verdict ranks: the verdict stays the first key, so a Generated
  report item of verdict `gap` still precedes a specification item of verdict `implemented`; Design may pin a
  different position only through a further amendment (slice question SQ-1). (3) AC2/Definitions "Dropped summary":
  dropped ids may lie between kept items; the first 20 dropped ids in cut order are printed. (4) AC4: `over budget`
  when no item can be kept. (5) AC5: the kept set depends only on the cut order, candidate outputs, and budget
  (REQ-010 unchanged; REQ-007 output ≤ budget unchanged; REQ-013 stale owner text still counts in each candidate
  output). Validated with slice `context-pack-query-hygiene` (its Validation phase).

- **1.4.0 (2026-12-03)** — Amendment (PO/TL eencinas, `asdd slice amend`): REQ-013 documents the stale owner
  attribution built by slice `context-pack-stale-owner` (`stale from` / `stale_from`, `stale_from_count`) and lowers
  the per-item limit from 20 to 5 so boot packs keep more items (on this repository: 41 kept instead of 33 at budget
  8,000). Not re-validated by the Validation agent.

- **1.3.0 (2026-11-29)** — PO amendment before QA ("si, corregí") after the manual end-to-end run on this
  repository. (1) Definitions "Code file": an extension counts only if the Codegraph index lists a symbol in some
  file with it. Before, `.json` and `.yml` counted because codegraph lists such files with 0 symbols, so
  `package.json` and `contribution-points.json` got a false `gap` (REQ-004 AC4) that rolled up through REQ-005 AC3/AC4
  to Features and Requirements that are implemented. (2) REQ-008 AC1/AC2/AC4 and Definitions "Estimated tokens",
  "Dropped summary": the dropped part is a bounded summary (count, count per type, first 20 ids) instead of every id.
  The full list made the pack larger as the budget got smaller (query mode: 0 kept, 684 dropped, 11.3K estimated
  tokens against a budget of 8,000). Capability BEH-05 success metric updated to match. Not re-validated by the
  Validation agent.

- **1.2.0 (2026-11-29)** — PO amendment ("Sí, ambas", option B) after implementation blocked TASK-002: the
  codegraph 1.6.2 CLI opens its database writable, so every call creates and deletes SQLite `-wal`/`-shm` files in
  `.codegraph/` (contents and mtimes unchanged; no env switch avoids it). REQ-012 AC1 now checks the end state after
  exit and allows those transient files during a call. New AC2 keeps the command itself from writing. Intent
  unchanged: no user or index data is modified. Not re-validated by the Validation agent; TL-approved scope change
  to one AC.

- **1.1.0 (2026-11-27)** — Validation correction pass (`spec-validation-report.md` 1.0.0; PO "Sí, corregir").
  CON-001: REQ-005 rewritten (worst verdict for Requirement and Feature; `implemented` fallback only for an existing
  traced file); REQ-004 AC5 moved into REQ-005 AC4. AMB-001: Definitions "Pack item identity" and "Verdict order";
  REQ-002 AC5; REQ-005 AC1. AMB-002: REQ-009 AC5. AMB-003: REQ-004 AC1 (recorded hash required) and AC2 (`no
  evidence`). AMB-004: Definitions "Estimated tokens"; REQ-008 AC1 "fits". CON-002: REQ-007 AC1/AC2 exception.
  CON-003: REQ-002 AC3. DUP-001: REQ-010 AC2 cites REQ-012 AC4. ACT-001: REQ-007 AC3/AC4. EARS-001: REQ-001 AC3,
  REQ-012 AC4. DOM-001 left to the Domain agent.
- **1.0.0 (2026-11-27)** — Initial Spec, REQ-001…REQ-012.
