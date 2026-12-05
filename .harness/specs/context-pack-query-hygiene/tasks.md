# Tasks: context-pack-query-hygiene — query packs keep their budget, `kit measure-boot --check` reproduces its reports

**Author:** asdd-task-planning-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent; `node cli/bin/asdd.mjs context context-pack-query-hygiene`
(boot, exit 0, no `degraded:`), `asdd knowledge trace` / `knowledge search`, grep/sed reads of `context-pack.mjs`,
`measure-boot-context.mjs`, both test files and `cli/test/context-pack-boot-scope-guidance.test.mjs`, `git cat-file`
probes of the Recorded commits, baseline serial runs of both test files, open-slice scope scan over
`.harness/features/*.json`, a scratch generator that emits the tracker from one task table and rejects same-wave scope
overlaps, same/later-wave dependencies, and uncovered REQs)

Tasks version: 1.0.0
Design version: 1.0.0 (READY, Design gate PASS session 011)
Requirements version: 1.0.1 (READY) · `context-pack` requirements 1.5.1 (open amendment 2026-12-05T00-34-58-856Z)
Scope: ad-hoc / `context-pack-query-hygiene` (CAP-004 BEH-01..05)
Status: READY
Last updated: 2026-12-05
Task planning confidence score: 0.86

## TL decisions (eencinas, 2026-12-05)

- **OQ-1 (TRC-001):** a documentation-only task (TASK-011) amends `.harness/specs/context-pack/design.md` to 1.1.0
  under the open `context-pack` amendment: §3.5 (:179 "The cut keeps a prefix of this order") and ADR-005 (:608-613)
  point to this slice's ADR-001 (Fit rule).
- **OQ-2 (AMB-008, TRC-003, "Generated report item" → "Report item"):** **left for the next Spec edit**, not a task.
  The fixes change `requirements.md` of this slice and `context-pack` requirements 1.5.1 (normative text, Spec-agent
  write boundary, validation hashes); an Implementation task may not edit them. No code or test depends on the wording
  (code names: `isReportItem`, `REPORT_DOC_TYPES`, canonical domain term Report item).
- **Q-1 (eencinas, 2026-12-05, "si"; recorded by asdd-implementation-agent):** TASK-003 narrows the boot-scope
  "context-pack.mjs unchanged" check to the closed range `63f08c8..4bced8e`; the historical proof is kept, not deleted.
- **Q-2 (eencinas, 2026-12-05, "si"; recorded by asdd-implementation-agent):** TASK-011 also adds one pointer sentence
  on the query-mode Report ranking to `context-pack` design §3.5 citing this slice's ADR-002.

## Planning lessons applied

- **L-1 (reproducible verification):** every tracker command runs on inputs the task owns or pins: synthetic packs,
  temp-dir fixtures, a `git clone --shared` fixture, or git objects of the two Recorded commits (`2d7484b2995d…`,
  `9f03a04399f5…`, both present locally; CI uses `fetch-depth: 0`). No command reads the Knowledge or Codegraph index,
  another slice's untracked files, or a live `asdd context`; those checks are QA (section "QA handoff").
- **L-2:** `node --test` files run one at a time with `--test-timeout=60000` (baseline today: measure-boot 65/65 in
  15.1 s, context-pack 113/113 in 6.9 s).
- **Test names:** this slice's tests start with `query-hygiene T0NN` (e.g. `query-hygiene T004 …`). They never contain
  `TASK-0`, so the `--test-name-pattern="TASK-0NN"` verifications of `context-pack` features do not pick them up.
- **Mechanical consequences in scope:** `cli/test/context-pack-boot-scope-guidance.test.mjs` asserts
  `context-pack.mjs` unchanged since `63f08c8` (line 64-68) and runs in `npm test` → TASK-003. No new test file
  (`package.json` unchanged), no CLI flag (registry, README, completion unchanged), no vendored copy
  (`kit vendor --check` guard in TASK-004). Shared harness state (`registry.json`, sessions, knowledge index) is never
  in `scope_paths`.

---

## Execution Waves

Three lanes with disjoint files: **C** = `cli/src/harness/context-pack.mjs` + `context-pack.test.mjs`; **M** =
`cli/src/harness/measure-boot-context.mjs` + `measure-boot-context.test.mjs`; one-off files (guidance test, `context-pack`
design.md). Tasks of one lane are serialized across waves; each wave holds at most one task per lane, so same-wave
scopes are disjoint. Waves 1-4 run C and M in parallel; Waves 6-8 are the serial M tail (`--check`, drift, CLI).

**Wave-end coordinator actions (not owned scope):** DRIFT-02 reopens (a) this slice's earlier passing features of the
same lane after a later task edits the shared file, and (b) `context-pack` (in_progress, open amendment) features whose
`scope_paths` cover `context-pack.mjs`/`context-pack.test.mjs` (TASK-002…013, TASK-016) after each C-lane task. The
coordinator re-runs each reopened feature's own `verification` unchanged and re-stamps it (`asdd sync`). `context-pack`
TASK-013 runs `npm test` (green only after TASK-003); `context-pack` TASK-014 needs a fresh index (`asdd knowledge
sync`, then its own `sync --check` + p95 command) — record both in evidence.

### Wave 1: Foundation (A-3 proof test first; render mask; guidance invariant)

- [x] TASK-001: A-3 proof test — `--check` reproduces both unchanged reports with no `asdd context` run
  - **Type:** test
  - **File(s):** `cli/src/harness/measure-boot-context.test.mjs`
  - **Writable scope:** `cli/src/harness/measure-boot-context.test.mjs`
  - **Description:** Add two tests named `query-hygiene T001 adoption report reproduces` and `query-hygiene T001
    boot-scope report reproduces` (design §9.4 item 1). Each calls `checkMeasurement({ root: ROOT, method:
    MEASURE_METHODS[<id>], requireReport: true, contextRunner, driftRunner })` on the tracked report at
    `method.reportPath`, with `contextRunner = () => { throw new Error('asdd context must not run for --check totals') }`
    and `driftRunner = () => ({ status: 0, stdout: '', stderr: '' })`. Assert adoption `before_sum` 4648148,
    `after_sum` 4356055, `reduction_pct` 6.28; boot-scope 4821412 / 3315790, `ratio >= 0.25`, `reduction_pct` 31.23;
    for both `check.gate` `PASS`, `check.match` `yes`, `check.exitCode` 0, then `git diff --exit-code --
    <report>` (execFileSync argument array) exits 0. Mark both tests `{ todo: 'red until TASK-012' }`; record the RED
    reason (today: the throwing contextRunner is called) in evidence.
  - **Depends on:** none
  - **Acceptance:** the name-filtered run exits 0 and reports `# tests 2`; both tests are reported `# TODO` and fail on
    today's code because `contextRunner` is called.
  - **Requirement(s):** REQ-003 (AC2, AC3, AC5, AC7)
  - <!-- impl: [x] 2026-12-05 confidence 0.92; uncertainty: (1) red reason is the throwing contextRunner, the totals themselves are unproven until TASK-012; (2) driftRunner is inert until TASK-013 -->
  - **Sub-Agent Context:** do not touch the reports; if a later task cannot make these pass, escalate to the TL and never
    rewrite `measurement.md` (REQ-003 process note). `driftRunner` is the option name TASK-013 implements. Inputs:
    tracked reports + git objects of the two Recorded commits only.

- [x] TASK-002: Render with a kept mask (dropped ids may lie between kept items)
  - **Type:** service
  - **File(s):** `cli/src/harness/context-pack.mjs`, `cli/src/harness/context-pack.test.mjs`
  - **Writable scope:** `cli/src/harness/context-pack.mjs`, `cli/src/harness/context-pack.test.mjs`
  - **Description:** `renderPack(pack, keep, format, opts)`, `renderUnsized` and `droppedSummary` accept `keep` as
    either a number `k` (prefix of the cut order, today's meaning) or a boolean array over the cut order (`keep[i]`
    keeps `sorted[i]`). Kept items print in cut order; `items: <kept> kept, <dropped> dropped`, per-type counts and the
    first `DROPPED_ID_LIMIT` dropped ids come from the non-kept items in cut order (`context-pack` REQ-008 AC2).
    `fitBudget` is not changed in this task.
  - **Depends on:** none
  - **Acceptance:** `query-hygiene T002` tests pass: for the 6-item `renderFixture()` in text and JSON, a mask keeping
    cut positions 0 and 2 prints those two items, `2 kept, 4 dropped` and dropped ids 1,3,4,5 in cut order; for every
    k = 0…6 the mask of the first k items renders byte-identical to `renderPack(pack, k, format)`.
  - **Requirement(s):** REQ-001 (AC1)
  - <!-- impl: [x] 2026-12-05 confidence 0.93; uncertainty: (1) a mask passed with caller counts trusts the caller (TASK-004 must pass matching counts) -->
  - **Sub-Agent Context:** pure function change; keep every existing `TASK-011`/`TASK-012` test green (numeric `k`
    callers unchanged). No comparator change here (TASK-008).

- [x] TASK-003: Bound the boot-scope "context-pack.mjs unchanged" invariant to that slice's span
  - **Type:** test
  - **File(s):** `cli/test/context-pack-boot-scope-guidance.test.mjs`
  - **Writable scope:** `cli/test/context-pack-boot-scope-guidance.test.mjs`
  - **Description:** The test `context-pack-boot-scope TASK-001 REQ-003 AC1 context-pack.mjs is unchanged since the
    baseline` (line 64-68) compares `63f08c8` with the working tree and HEAD, so it fails as soon as this slice edits
    `context-pack.mjs` and breaks `npm test`. Replace both assertions by one that the file is unchanged in the closed
    span of the DONE slice: `git diff 63f08c8..4bced8e -- cli/src/harness/context-pack.mjs` is empty (argument array);
    add a comment naming `context-pack-query-hygiene` as the later, intended change. Keep the test name.
  - **Depends on:** none
  - **Acceptance:** `node --test --test-timeout=60000 cli/test/context-pack-boot-scope-guidance.test.mjs` exits 0 with
    the file's current test count.
  - **Requirement(s):** REQ-001 (enabler: keeps `npm test` green under the Fit rule change)
  - <!-- impl: [x] 2026-12-05 confidence 0.95; uncertainty: (1) test name still says 'since the baseline' though it checks the closed span -->
  - **Sub-Agent Context:** edits a DONE slice's test (TL-visible, see Questions Q-1); the historical invariant stays
    proven from git objects. RED proof for evidence: with the span end set to a commit after a `context-pack.mjs` change
    the assertion fails (check once, then restore). Do not touch other tests in the file.

### Wave 2: Core logic (Fit rule; commit file view)

- [x] TASK-004: `fitBudget` keeps every item in cut order that still fits (Fit rule, ADR-001)
  - **Type:** service
  - **File(s):** `cli/src/harness/context-pack.mjs`, `cli/src/harness/context-pack.test.mjs`
  - **Writable scope:** `cli/src/harness/context-pack.mjs`, `cli/src/harness/context-pack.test.mjs`
  - **Description:** Rewrite `fitBudget` per design §3.1: one pass `i = 0…n-1` over the cut order with kept count/bytes
    and the bounded dropped-before state (first 20 ids, count, per-type counts) plus precomputed `suffix[i]`; keep `i`
    when `estimateTokens(bytes(i)) <= budget` (exact size incl. digits, JSON comma, dropped summary). Return `{ k:
    keptCount, kept: mask, overBudget, output }`; render once with the mask and keep the post-render throw. None kept:
    the all-dropped output, `overBudget` only when it exceeds the budget. Update the `context-pack` `TASK-012` tests
    (`context-pack.test.mjs` ~1977-2110, names unchanged) from the longest-prefix oracle to the Fit rule oracle.
  - **Depends on:** TASK-002
  - **Acceptance:** `query-hygiene T004` tests pass: on synthetic packs, text and JSON, many budgets, `fitBudget` output
    equals a test-only oracle that renders `renderPack(pack, mask ∪ {i})` for each visit (design §9.4 item 2: oversized
    item followed by small ones keeps the later ones; all-dropped over budget; `(+m more)` boundary with > 20 dropped;
    two runs byte-identical).
  - **Requirement(s):** REQ-001 (AC1, AC3, AC4, AC5)
  - <!-- impl: [x] 2026-12-05 confidence 0.90; uncertainty: (1) REQ-001 AC2 >= 7,000 is a live QA check; (2) DONE slice stale-owner test moved to the Fit-rule oracle, its name says 'largest fitting k' -->
  - **Sub-Agent Context:** O(n·20) loop, no render inside it (REQ-011 p95 is QA). No locale compare, no time. The
    slice-mode kept set may differ from 1.4.0 (ADR-001 accepted). `kit vendor --check` must stay OK.

- [x] TASK-005: Commit file view `commitFs` and working-tree view `workTreeFs`
  - **Type:** infra
  - **File(s):** `cli/src/harness/measure-boot-context.mjs`, `cli/src/harness/measure-boot-context.test.mjs`
  - **Writable scope:** `cli/src/harness/measure-boot-context.mjs`, `cli/src/harness/measure-boot-context.test.mjs`
  - **Description:** Export `workTreeFs(root)` and `commitFs(root, commit, pinned, treeReader = defaultTreeReader)`,
    both `{ isFile(rel), readText(rel), list(dirRel) }` with `list` returning direct child names sorted by UTF-16 code
    units ([] when absent). `commitFs` first checks `commit` against `^[0-9a-f]{7,40}$` (else `codeError`, exit 2, no
    git run), takes the tracked set from `treeReader(root, commit)` (exposed as `.tree` for reuse), rejects a tracked
    path containing `\n` (exit 2), memoizes `readText`, and treats Pinned paths as files for `isFile`/`list` only;
    `readText` of a Pinned-only path throws exit 2 `cannot reproduce: <path> is pinned by bytes only`. Untracked,
    unpinned paths do not exist.
  - **Depends on:** TASK-001
  - **Acceptance:** `query-hygiene T005` tests pass on `ROOT` at `2d7484b2995d66c66816419732369ac4ded34ff6` with
    Pinned `.harness/state/registry.json`: tracked spec file is a file and its text equals `git show`;
    `.harness/specs/context-pack-boot-scope/design.md` is not a file; the pinned path is a file, its `readText` throws
    exit 2; `list('.harness/specs')` lacks `context-pack-boot-scope`; commit `--output=x` throws exit 2 with a
    `treeReader` spy never called; the module source has no `execSync(` and no `shell: true` (REQ-003 AC9).
  - **Requirement(s):** REQ-003 (AC1, AC7, AC9)
  - <!-- impl: [x] 2026-12-05 confidence 0.90; uncertainty: (1) acceptance item 'list(.harness/specs) lacks context-pack-boot-scope' was false at 2d7484b (intent/tasks tracked), test adapted; (2) one cat-file call per read -->
  - **Sub-Agent Context:** argument arrays only (`execFileSync('git', [...])`), no temp tree, no write. Not yet wired
    into the resolvers (TASK-007) or `measure` (TASK-010).

### Wave 3: Core logic (Report item classification; resolvers through the file view)

- [x] TASK-006: Report item classification on `spec:` items (never printed)
  - **Type:** model
  - **File(s):** `cli/src/harness/context-pack.mjs`, `cli/src/harness/context-pack.test.mjs`
  - **Writable scope:** `cli/src/harness/context-pack.mjs`, `cli/src/harness/context-pack.test.mjs`
  - **Description:** Export `REPORT_DOC_TYPES` (frozen: `measurement`, `spec-coverage-report`, `spec-validation-report`,
    `code-review-report`) and `isReportItem(item)` (`type === 'spec'` and `doc_type` in the list). `specItem` sets
    `doc_type` from `chunk.node` (`spec:<slice>:<docType>` → third segment; other nodes → `null`). `itemText`/`itemJson`
    keep their field whitelists, so `doc_type` never reaches stdout.
  - **Depends on:** TASK-004
  - **Acceptance:** `query-hygiene T006` tests pass: `isReportItem` is true for a `spec:` item of each of the 4 doc
    types and false for `design`, `requirements`, `tasks`, and for `req:`/`ac:` items; `renderPack` text and JSON of a
    pack are byte-identical with and without `doc_type` on its items.
  - **Requirement(s):** REQ-002 (AC1, AC3)
  - <!-- impl: [x] 2026-12-05 confidence 0.92; uncertainty: (1) req:/ac: chunks inside report files are not Report items (spec: items only, as specified) -->
  - **Sub-Agent Context:** no indexing change (`knowledge-lib.mjs` untouched, REQ-002 AC3). No ordering change here.

- [x] TASK-007: Set resolvers read through a file view
  - **Type:** service
  - **File(s):** `cli/src/harness/measure-boot-context.mjs`, `cli/src/harness/measure-boot-context.test.mjs`
  - **Writable scope:** `cli/src/harness/measure-boot-context.mjs`, `cli/src/harness/measure-boot-context.test.mjs`
  - **Description:** `directMarkdown`, `expandGlob`, `bindingPath`, `linkedPitch`, `acceptedProposals`, `resolveRef`
    (incl. `steering-tagged`) read only through an `fs` view; exported `resolveBeforeSetDetailed(root, sliceId, profile,
    fs = workTreeFs(root))`, `resolveBeforeSet(…, fs)`, `tagScopedSet(root, phase, named = [], fs = workTreeFs(root))`,
    `checkAppendixA(root, fs = workTreeFs(root))` take it as the last argument. `readPinnedProfile` (git at
    `PINNED_COMMIT`) is unchanged.
  - **Depends on:** TASK-005
  - **Acceptance:** `query-hygiene T007` tests pass: for every profile in `SLICE_MODE_PROFILES`, the `context-pack`
    before set through `commitFs(ROOT, <adoption commit>, <report Pinned table>)` lists only paths tracked at that
    commit or pinned, none under `.harness/specs/context-pack-boot-scope/` or `context-pack-query-hygiene/`; and
    `checkAppendixA(ROOT, commitFs(ROOT, <boot-scope commit>, <its Pinned table>))` returns 7 rows.
  - **Requirement(s):** REQ-003 (AC1)
  - <!-- impl: [x] 2026-12-05 confidence 0.90; uncertainty: (1) other baseline slices resolved at the commit only from TASK-010/012 on -->
  - **Sub-Agent Context:** default arguments keep every existing caller and test byte-identical (working tree, write
    mode). Pinned tables come from `parseReport` of the tracked reports.

### Wave 4: Core logic (mode-dependent comparator; Pack lines)

- [x] TASK-008: Mode-dependent cut comparator for every sort of a run (ADR-002)
  - **Type:** service
  - **File(s):** `cli/src/harness/context-pack.mjs`, `cli/src/harness/context-pack.test.mjs`
  - **Writable scope:** `cli/src/harness/context-pack.mjs`, `cli/src/harness/context-pack.test.mjs`
  - **Description:** Export `compareQueryItems` (verdict rank, then `isReportItem ? 1 : 0`, then score desc, then
    `byId`) and `cutComparator(mode)` (`'query'` → `compareQueryItems`, otherwise `compareItems`, unchanged export and
    meaning). `renderUnsized`, `packLengths`, `fitBudget`, and `sortedParents` (new comparator parameter) use
    `cutComparator(pack.opts.mode)`, chosen once per call.
  - **Depends on:** TASK-006
  - **Acceptance:** `query-hygiene T008` tests pass (design §9.4 item 3): in query mode a Report item follows a
    specification item of the same verdict and precedes a specification item of a later verdict, in kept items, dropped
    ids, and parent ids; a slice-mode pack renders and fits byte-identical to `compareItems` order on the same items.
  - **Requirement(s):** REQ-002 (AC1, AC2, AC4)
  - <!-- impl: [x] 2026-12-05 confidence 0.90; uncertainty: (1) REQ-002 AC2 over 8 packs is a live QA check (the context-pack query pack held no Report item); (2) T006 byte-identity fixture scores swapped -->
  - **Sub-Agent Context:** the existing `TASK-011 §3.5: compareItems …` test stays unchanged and green.

- [x] TASK-009: `parseReport` returns the Pack lines
  - **Type:** service
  - **File(s):** `cli/src/harness/measure-boot-context.mjs`, `cli/src/harness/measure-boot-context.test.mjs`
  - **Writable scope:** `cli/src/harness/measure-boot-context.mjs`, `cli/src/harness/measure-boot-context.test.mjs`
  - **Description:** `parseReport` also returns `packs: Map<arg, tokens>` and `packConflicts: string[]` (sorted args
    with two different token values), read only from `## Per-pair file lists` lines matching
    `` - `asdd context (?:"([^"]+)"|(\S+)) --budget 8000 (stdout)` (\d+) ``; the map key is the unquoted argument.
    Other fields unchanged.
  - **Depends on:** TASK-007
  - **Acceptance:** `query-hygiene T009` tests pass: the tracked adoption report yields 8 packs (keys =
    `BASELINE_SLICES`), the boot-scope report 16 (8 slices + 8 `design decision ADR <slice>`), both with no conflict; a
    synthetic report with two lines of one arg and different tokens lists it in `packConflicts`; a Pack-like line outside
    the section is ignored; `renderReport` → `parseReport` round-trips the result's pack tokens.
  - **Requirement(s):** REQ-003 (AC2, AC4)
  - <!-- impl: [x] 2026-12-05 confidence 0.93; uncertainty: (1) regex fixes --budget 8000 literally -->
  - **Sub-Agent Context:** report text is data (SEC-09): args are Map keys only, never run or opened.

### Wave 5: Application (pack sources in `measure`; `context-pack` design 1.1.0)

- [x] TASK-010: `measure` takes a file view and a pack-size source (live or recorded)
  - **Type:** service
  - **File(s):** `cli/src/harness/measure-boot-context.mjs`, `cli/src/harness/measure-boot-context.test.mjs`
  - **Writable scope:** `cli/src/harness/measure-boot-context.mjs`, `cli/src/harness/measure-boot-context.test.mjs`
  - **Description:** Export `livePacks(root, runner, method)` → `(arg) => tokens` (today's runner call, degraded check,
    and exact error messages) and `recordedPacks(parsed)` → `{ tokens(arg), missing: Set, conflicting: Set }`
    (missing → 0 and recorded; conflicting → first value and recorded; never runs anything). `measure({ …, fs =
    workTreeFs(root), packTokens = livePacks(root, contextRunner, method) })` uses `fs` for set resolution, the spec-dir
    check (`fs.list('.harness/specs')`) and `checkAppendixA`, `fs.tree` when present instead of a second
    `treeReader` call, and `packTokens` for every pack. Write mode (`writeMeasurement`, no `--check`) keeps live packs
    and the working tree.
  - **Depends on:** TASK-009
  - **Acceptance:** `query-hygiene T010` tests pass: `measure` with `recordedPacks(parsed).tokens` and a throwing
    `contextRunner` never calls it and each pair's pack file tokens equal the Pack line values; write mode
    `run([<tmp out>, '--slice', 'context-pack-boot-scope'], { root: ROOT, slices: ['context-pack'], stubs })` calls
    the stub `contextRunner` once per distinct pack (2) and writes only `<tmp out>` (REQ-004 AC1 path).
  - **Requirement(s):** REQ-003 (AC2), REQ-004 (AC1, AC3)
  - <!-- impl: [x] 2026-12-05 confidence 0.90; uncertainty: (1) untracked unpinned files still sized from the working tree in write mode only -->
  - **Sub-Agent Context:** all existing tests stay green unchanged (default arguments). `checkMeasurement` is not
    changed here (TASK-012).

- [x] TASK-011: `context-pack` design 1.1.0 points to the Fit rule (TRC-001, TL OQ-1)
  - **Type:** config
  - **File(s):** `.harness/specs/context-pack/design.md`
  - **Writable scope:** `.harness/specs/context-pack/design.md`
  - **Description:** Documentation only, under the open `context-pack` amendment. Set `Design version: 1.1.0`,
    `Requirements version: 1.5.1`, `Last updated: 2026-12-05`; replace §3.5 "The cut keeps a prefix of this order" (:179)
    and the longest-prefix wording of ADR-005 Context (:608-613) with the Fit rule (visit every item once in cut order,
    keep it when the complete output with it fits) citing `context-pack-query-hygiene` design ADR-001; set ADR-005
    status to "Accepted · Amended by context-pack-query-hygiene ADR-001 (2026-12-05)"; add a 1.1.0 changelog line with
    `**Author:**`/`**Model/Tool:**`.
  - **Depends on:** TASK-004, TASK-008
  - **Acceptance:** `grep -q '^Design version: 1.1.0$'` and `grep -q 'Amended by context-pack-query-hygiene ADR-001'`
    succeed and `grep -q 'The cut keeps a prefix of this order'` fails on the file.
  - **Requirement(s):** REQ-001 (AC1, traceability TRC-001)
  - <!-- impl: [x] 2026-12-05 confidence 0.88; uncertainty: (1) ADR-005 title and Alternatives still describe the prefix model (superseded by its status line; a later Design checkpoint may retitle) -->
  - **Sub-Agent Context:** per TL Q-2 (2026-12-05) also add one pointer sentence to §3.5 after the sort-key text: in
    query mode a Report item sorts after every specification item of the same verdict (`context-pack-query-hygiene`
    design ADR-002); the full ranking stays documented in that ADR. No other section changes. Do not edit
    `requirements.md` or the amendment file.

### Wave 6: Application (`--check` reproduces from the Recorded commit)

- [x] TASK-012: `checkMeasurement` measures at the Recorded commit with recorded packs
  - **Type:** service
  - **File(s):** `cli/src/harness/measure-boot-context.mjs`, `cli/src/harness/measure-boot-context.test.mjs`
  - **Writable scope:** `cli/src/harness/measure-boot-context.mjs`, `cli/src/harness/measure-boot-context.test.mjs`
  - **Description:** When the parsed report has a commit: build `commitFs(root, parsed.commit, parsed.pinned,
    treeReader)` first (validation before any git run), take `recordedPacks(parsed)`, call `measure` with that `fs`,
    `packTokens`, and `commit`; match is `no` when `missing`/`conflicting` is non-empty, else `reportMatches`; exit code
    as today. `check` gains `packs_missing`/`packs_conflicting` (sorted pack labels `asdd context <arg> --budget
    8000`, arg quoted when it holds a space). Without report or commit: today's path. Remove the `todo` option from the
    TASK-001 tests; update only legacy tests whose assertions contradict REQ-003 (e.g. the F-02 "missing from the Pinned
    table is read live with a note" test now expects not counted, `match: no`, no note), listing each in evidence.
  - **Depends on:** TASK-010
  - **Acceptance:** `query-hygiene T001` (no longer todo) and `query-hygiene T012` tests pass: missing Pack line →
    `match: no`, exit 1 (either method); conflicting Pack lines → `match: no`; an untracked unpinned set file in the
    clone fixture is not counted; a Pinned-only text read → exit 2; an invalid commit → exit 2 with no git call; two
    runs print identical totals.
  - **Requirement(s):** REQ-003 (AC1–AC8)
  - <!-- impl: [x] 2026-12-05 confidence 0.92; uncertainty: (1) A-3 proved by T001 (exact sums both reports); (2) RED recorded by restoring the old checkMeasurement after a first implementation; (3) two legacy tests adapted (F-02 b, DONE-slice adoption parity) -->
  - **Sub-Agent Context:** the clone fixture (`cloneFixture`) records its own HEAD, so commit-mode reproduction works
    there. If T001 cannot pass, STOP and escalate to the TL; never edit `measurement.md`.

### Wave 7: Cross-cutting (Pack drift)

- [x] TASK-013: `packDrift` after the exit code is decided (ADR-004)
  - **Type:** service
  - **File(s):** `cli/src/harness/measure-boot-context.mjs`, `cli/src/harness/measure-boot-context.test.mjs`
  - **Writable scope:** `cli/src/harness/measure-boot-context.mjs`, `cli/src/harness/measure-boot-context.test.mjs`
  - **Description:** Export `packDrift(root, method, packs, runner, slices)`: for each distinct pack argument the method
    derives (each of `slices` plus `method.extraPacks`, never report text, SEC-09) run `runner(root, arg, 8000)` once,
    sum live estimated tokens minus `packs.get(arg)`, count `degraded:` outputs; on the first non-zero status or thrown
    error return `{ unavailable: <label>, status: <int|null> }` and run no further pack. `checkMeasurement` (commit
    path, `packs.size > 0` only) calls it after `exitCode` with option `driftRunner = defaultContextRunner` and sets
    `check.pack_drift`. Add `driftRunner` stubs to the shared test option objects (`stubs`/`quick`/`f02` and any other
    `--check` call) so no test spawns `asdd context`.
  - **Depends on:** TASK-012
  - **Acceptance:** `query-hygiene T013` tests pass: drift `+N` and `-N` leave gate, match, and `exitCode` equal to a run
    with a zero-drift runner; a runner failing on the 2nd pack yields `unavailable` naming it, with exactly 2 runner
    calls; a `degraded:` output is counted; no Pack lines → no `pack_drift`.
  - **Requirement(s):** REQ-005 (AC1, AC2, AC3)
  - <!-- impl: [x] 2026-12-05 confidence 0.90; uncertainty: (1) measure-boot test file now ~43 s (was ~15 s); (2) live drift timing <= 60 s per method is QA-004 -->
  - **Sub-Agent Context:** drift never throws out of `checkMeasurement` (catch-all). Timing (≤ 60 s per method) is QA.

### Wave 8: Interface (CLI output)

- [x] TASK-014: `kit measure-boot --check` prints Pack notes and the Pack drift line
  - **Type:** controller
  - **File(s):** `cli/src/harness/measure-boot-context.mjs`, `cli/src/harness/measure-boot-context.test.mjs`
  - **Writable scope:** `cli/src/harness/measure-boot-context.mjs`, `cli/src/harness/measure-boot-context.test.mjs`
  - **Description:** In `run`, text mode: per `packs_missing` / `packs_conflicting` label print to stderr `note: <report>
    has no Pack line for <label>; match: no` / `note: <report> has Pack lines with different tokens for <label>; match:
    no`; after `match:` print `pack drift: <+N|-N> estimated tokens (live minus recorded, <p> packs; not gated)` (`, <d>
    degraded; not gated)` when d > 0) or `pack drift: unavailable (<label> exited <status>; not gated)`; nothing when
    `pack_drift` is absent. JSON mode prints `check.pack_drift` through the existing `json(r)`. Exit code unchanged.
  - **Depends on:** TASK-013
  - **Acceptance:** `query-hygiene T014` tests pass on the clone fixture with stub runners: the drift line is the line
    after `match:` with the exact §6 wording for +N, -N, degraded, and unavailable; the two notes go to stderr; exit
    codes equal the runs without drift.
  - **Requirement(s):** REQ-005 (AC1, AC3), REQ-003 (AC4)
  - <!-- impl: [x] 2026-12-05 confidence 0.90; uncertainty: (1) notes name the absolute report path (check.report); (2) notes print in text mode only -->
  - **Sub-Agent Context:** no new flag; registry, README, and completion stay unchanged. The unpinned note loop stays
    for the no-commit path.

---

## Collision scan (open slices, 2026-12-05)

Planned paths checked against `scope_paths` of every feature in `.harness/features/*.json`; DRIFT-02 acts only on
`in_progress` slices (`spec-drift.md` SPD-03).

| Slice (status) | Feature (status) | Shared path | Planned action |
|---|---|---|---|
| `context-pack` (in_progress, amendment open) | TASK-002…013, TASK-016 (passing) | `cli/src/harness/context-pack.mjs`, `context-pack.test.mjs` | coordinator re-stamp after each of TASK-002/004/006/008 (own verification unchanged; TASK-013 `npm test` after TASK-003; TASK-014 after `asdd knowledge sync`) |
| `context-pack-adoption`, `context-pack-boot-scope`, `context-pack-stale-owner` (DONE) | several (passing) | both modules/tests, guidance test | none: historical evidence, not reopened |
| `kit-playbook` (in_progress) | TASK-002 (in_progress) | `package.json` | none: this slice does not touch `package.json` |

`codegraph`: no `.codegraph/` impact run needed beyond the two modules (only importers are their tests and the
gitignored `cli/dist/`). No collision inside this slice: lanes C, M, guidance, design doc are disjoint per wave.

## QA handoff (QA phase, not tracker features; live inputs)

- **QA-001 (REQ-001 AC2, REQ-002 AC2):** after `asdd knowledge sync` at the shipping commit, the 8 Knowledge query packs
  `asdd context "design decision ADR <slice>" --budget 8000`: each pack with dropped > 0 prints size ≥ 7,000; 0 Report
  items before a `design`/`requirements`/`tasks` spec item of the same verdict (kept and dropped).
- **QA-002 (REQ-002 AC3):** chunk count per Report doc type equal with and without this slice's change.
- **QA-003 (REQ-001 AC5):** 1 warm-up + 10 runs of `asdd context context-pack`, nearest-rank p95 ≤ 3,000 ms.
- **QA-004 (REQ-003 AC3, REQ-005 AC1/AC4):** `asdd kit measure-boot --check` and `--slice context-pack-boot-scope
  --check`, again after one extra `asdd knowledge sync`: `match: yes`, exit 0, drift line printed, ≤ 60 s each.
- **QA-005 (REQ-004):** `asdd kit measure-boot <scratch outside .harness/specs> --slice context-pack-boot-scope`: gate
  PASS, exit 0; official figures 6.28% / 31.23%; `git status --porcelain -- .harness/specs/` shows no `measurement.md`.

## Dependency Graph (Waves)

```mermaid
flowchart LR
  subgraph W1[Wave 1]
    T001[TASK-001 A-3 test]
    T002[TASK-002 render mask]
    T003[TASK-003 guidance invariant]
  end
  subgraph W2[Wave 2]
    T004[TASK-004 Fit rule]
    T005[TASK-005 commitFs]
  end
  subgraph W3[Wave 3]
    T006[TASK-006 Report item]
    T007[TASK-007 resolvers via fs]
  end
  subgraph W4[Wave 4]
    T008[TASK-008 cutComparator]
    T009[TASK-009 Pack lines]
  end
  subgraph W5[Wave 5]
    T010[TASK-010 pack sources]
    T011[TASK-011 context-pack design 1.1.0]
  end
  subgraph W6[Wave 6]
    T012[TASK-012 check at Recorded commit]
  end
  subgraph W7[Wave 7]
    T013[TASK-013 packDrift]
  end
  subgraph W8[Wave 8]
    T014[TASK-014 CLI drift line]
  end
  T002 --> T004 --> T006 --> T008
  T004 --> T011
  T008 --> T011
  T001 --> T005 --> T007 --> T009 --> T010 --> T012 --> T013 --> T014
```

## Requirements Coverage

| Requirement | Task(s) |
|---|---|
| REQ-001 | TASK-002, TASK-003, TASK-004, TASK-011 (AC2, AC5 live: QA-001, QA-003) |
| REQ-002 | TASK-006, TASK-008 (AC2, AC3 live: QA-001, QA-002) |
| REQ-003 | TASK-001, TASK-005, TASK-007, TASK-009, TASK-010, TASK-012, TASK-014 (AC3 live: QA-004) |
| REQ-004 | TASK-010 (write-mode path); live gate QA-005 |
| REQ-005 | TASK-013, TASK-014 (AC4 timing: QA-004) |

## Questions

- **Q-1 (TL):** TASK-003 edits a DONE slice's test (`context-pack-boot-scope` TASK-001 invariant) to bound it to
  `63f08c8..4bced8e`. Alternative: delete that assertion. Recommendation: bound it (keeps the historical proof). **Resolved 2026-12-05 (eencinas "si"): bound it.**
- **Q-2 (TL, optional):** `context-pack` design §3.5 sort-key text (:176-177) does not mention the query-mode Report
  ranking (this slice's ADR-002). TL scoped OQ-1 to the Fit rule; extend TASK-011 by one pointer sentence only if the TL
  wants it. **Resolved 2026-12-05 (eencinas "si"): extend TASK-011 by the pointer sentence.**

## Confidence

Task planning confidence score: 0.86 (QG-TPL PASS ≥ 0.85). Uncertainty factors: (1) TASK-012 may need to update more
legacy `--check` tests than the one named (their count is known only when the code changes; each is listed in
evidence). (2) Full-file regression runs of `measure-boot-context.test.mjs` include pre-existing tests that read the
`ROOT` working tree (tracked steering/spec files); they pass today (65/65) but are not fully pinned. (3) TASK-001/012
need the git objects of both Recorded commits (present locally; CI `fetch-depth: 0`).
