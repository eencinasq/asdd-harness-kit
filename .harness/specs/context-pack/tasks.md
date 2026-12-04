# Tasks: context-pack — `asdd context`, a budgeted spec-vs-code Context pack

**Author:** asdd-task-planning-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent; path spot-checks, `codegraph --help`/`init --help` probes, installed codegraph 1.6.2 telemetry source read, features scope-collision scan, `asdd knowledge search`)

Tasks version: 1.0.0
Design version: 1.0.0
Requirements version: 1.3.0
Scope: context-pack (intent items 1–5: spec side, trace, code side, contrast, budget). Adoption (profiles, `knowledge.md`, `context_refs` sensor) is the `context-pack-adoption` slice and is not planned here.
Status: READY
Last updated: 2026-11-28
Task planning confidence: 0.87 (QG-TPL-01 PASS)

**TL standing rule (2026-11-29, "Sí, regla fija"; applies to every remaining task of this slice).** These are
approved without a new stop, even outside a task's `scope_paths`:
1. Generated or derived files that a kit command regenerates (`kit self`, `kit vendor`, `kit regen`,
   `npm run build`, `asdd sync`), e.g. `.harness/config/contribution-points.json`, `installed-versions.json`.
2. Test counters and lists that change only because a command was added: the harness command count in
   `cli/test/registry.test.mjs`, and `cli/test/full-pipeline.sh` `SKIP` (until TASK-013 wires the command; TASK-013
   moves it to `RUNS`).
3. Re-stamping features of other slices that those files reopen, only by re-running their own `verification`
   unchanged. A failure for any other reason stops the task and is reported.
Not covered: any behavior or spec change in another slice.

---

## Conventions for every task

- **Test names.** Each test a task adds starts with its task id, for example `test('TASK-005 REQ-001 AC2: query mode keeps the top 25 …')`. The equivalence test of TASK-001 starts with `context-pack TASK-001`, because `sync-knowledge.test.mjs` already holds `REQ-00N` tests of other slices. Every `verification` command selects tests with `--test-name-pattern`.
- **Test file.** The intent maps one test file: `cli/src/harness/context-pack.test.mjs`. TASK-002 creates it and adds it to the `npm test` list in `package.json`. Later tasks append to it.
- **Seams (H-2).** Tests call `buildContextPack(root, opts, { runCodegraph, checkKnowledge })` with fake ports, or call the pure stages `evaluateVerdicts`, `fitBudget`, `renderPack`, `estimateTokens` directly. `runCodegraph(args)` resolves to `{ stdout }` or rejects with an error that carries `code` (`'ENOENT'`, `'EACCES'`, a numeric exit code, or `'ETIMEDOUT'`). `checkKnowledge(root)` returns the TASK-001 shape.
- **Fixture repos.** Knowledge fixtures are built in `mkdtempSync(join(tmpdir(), 'asdd-context-'))`: write a fixture slice (`.harness/specs/<slice>/requirements.md`, `.harness/features/<slice>.features.json`, `.harness/state/registry.json`) and run `node <kit>/cli/src/harness/sync-knowledge.mjs` with `cwd` = the fixture (the pattern of `sync-knowledge.test.mjs:125-139`). TASK-004 adds one helper `makeFixtureRepo(spec)` to the test file. Later tasks reuse it and never copy it.
- **Ports in production.** `runCodegraph` = `execFile('codegraph', args, { cwd: root, shell: false, timeout: 10000, maxBuffer: 256 * 1024 * 1024, windowsHide: true })`, plus the env that TASK-002 records (see TASK-002, outcome rule). `checkKnowledge` = `checkKnowledgeIndex`.
- **Forbidden in `context-pack.mjs`** (asserted by TASK-013): imports of `env-loader.mjs`, `sync-knowledge.mjs`, `node:http`, `node:https`, `node:net`, and `fetch(`; the identifiers `writeFileSync`, `mkdirSync`, `rmSync`, `appendFile`, `localeCompare`, `Date`, `performance.now`, `process.pid`, `hrtime`; and calls to `search`, `trace`, `slice` from `knowledge-query.mjs`. Only `tokenize` and `lexicalScore` are imported from it (ADR-001).
- **Not vendored (ADR-006).** No task edits `cli/src/kit/vendor.mjs` or `tools/`. `node cli/bin/asdd.mjs kit vendor --check` must stay green after every task.

## Execution Waves

ADR-006 places the whole command in one file (`context-pack.mjs`), and the intent maps one test file. Every task that
edits them is therefore serial: Waves 3–12 hold one task each, ordered by the data flow gather → evaluate → fit →
render → wire. Real parallelism exists in Wave 1 (two disjoint tracks: the Knowledge check extraction and the codegraph
contract probe) and in Wave 13 (measurement and docs).

| Wave | Category | Tasks | Parallel |
|---|---|---|---|
| 1 | Foundation | TASK-001, TASK-002 | yes (disjoint scopes) |
| 2 | Foundation (command entry) | TASK-003 | — |
| 3–6 | Persistence & Core Logic (gather) | TASK-004 → TASK-005 → TASK-006 → TASK-007 | serial (shared file) |
| 7–9 | Persistence & Core Logic (code side, evaluate) | TASK-008 → TASK-009 → TASK-010 | serial (shared file) |
| 10–12 | Application & Interface (render, fit, wire) | TASK-011 → TASK-012 → TASK-013 | serial (shared file) |
| 13 | Cross-Cutting & Polish | TASK-014, TASK-015 | yes (disjoint scopes) |

### Wave 1: Foundation

- [x] TASK-001: Extract `checkKnowledgeIndex` from `sync-knowledge.mjs --check` (H-1) <!-- asdd-implementation-agent 2026-11-29: passing, confidence 0.9. Unblocked by TL (kit vendor approved, 6 tools/ copies). Uncertainty: (1) missing-index counts 0/0/0 is a TL ruling, not design text. -->
  - **Type:** service
  - **File(s):** `cli/src/harness/knowledge-check.mjs` (new), `cli/src/harness/sync-knowledge.mjs`, `cli/src/harness/sync-knowledge.test.mjs`
  - **Writable scope:** the three files above
  - **Description:** Move the body of the `values.check` branch (`sync-knowledge.mjs:178-196`) unchanged into `export function checkKnowledgeIndex(root)` in the new module. It returns `{ state: 'ok'|'missing'|'stale', files, counts: { nodes, edges, chunks } }`, where `files` lists the missing file names (`missing`) or the stale file names (`stale`) in the order the current code checks them, and is `[]` for `ok`. The module imports only `scanKnowledge`/`KNOWLEDGE_DIR` from `knowledge-lib.mjs` and `node:fs`/`node:path`, has its own `readJsonl`, and imports no `env-loader.mjs` (ADR-002). `sync-knowledge.mjs --check` then calls it and prints the same three lines (`OK …`, `FAIL … missing …`, `FAIL … stale: …`) to the same streams with the same exit codes.
  - **Depends on:** none
  - **Acceptance:** On the ok, missing, and stale fixtures, `sync-knowledge.mjs --check` prints byte-for-byte the pre-refactor strings (literal expected strings in the test) with exit 0/1/1, and `checkKnowledgeIndex(root).state === 'ok'` holds exactly when the exit is 0.
  - **Requirement(s):** REQ-009 (AC1), REQ-012 (AC6: no `loadEnv` on this path)
  - **Sub-Agent Context:** Write the equivalence test first and run it against the unrefactored code to capture the strings. Missing fixture: delete `.harness/knowledge/edges.jsonl` after a sync. Stale fixture: edit the fixture `requirements.md` after a sync. Also assert by source read that `knowledge-check.mjs` contains no `env-loader` import. `knowledge-lib.mjs` must not change (vendored closure, ADR-002 D4).

- [x] TASK-002: Codegraph contract and read-only probe on a temp fixture repo, daemon stopped (H-4, ADR-003) <!-- asdd-implementation-agent 2026-11-29: passing, confidence 0.88. Test reworked to REQ-012 AC1 1.2.0 (end-state + no -wal/-shm after each call); adapter env: none. Uncertainty: (1) after-call check is point-in-time; (2) codegraph 1.6.2-specific WAL behavior. -->
  - **Type:** test
  - **File(s):** `cli/src/harness/context-pack.test.mjs` (new), `package.json`
  - **Writable scope:** the two files above (`package.json`: only the `scripts.test` string, appending `cli/src/harness/context-pack.test.mjs` to the `node --test` list)
  - **Description:** Add two tests that skip with the reason `codegraph CLI not installed` when `spawnSync('codegraph', ['--version'])` fails. Setup: a `mkdtemp` repo with `git init`, `a.mjs` (one exported function) and `b.mjs` (imports only), indexed by `codegraph init -y <dir>`, with setup env `{ ...process.env, DO_NOT_TRACK: '1', CODEGRAPH_NO_UPDATE_CHECK: '1' }` so `init` sends no telemetry. Test 1 (REQ-012 AC1): assert no `.codegraph/daemon.*` exists, snapshot every path under the fixture (relative path, size, sha256, `mtimeMs`), run exactly the four ADR-003 calls through `execFile` with the ADR-003 options and the production env, re-snapshot, and assert both snapshots are equal and no `daemon.pid|log|sock` appeared. Test 2 (ADR-003 contract): the `query --json -l <nodeCount> ""` array length equals `status --json` `nodeCount`.
  - **Depends on:** none
  - **Acceptance:** Both tests run (not skipped) and pass on a machine with codegraph 1.6.2, with `.codegraph/` of the fixture byte- and mtime-identical across the four calls.
  - **Requirement(s):** REQ-012 (AC1), REQ-003 (ADR-003 contract)
  - **Sub-Agent Context:** Outcome rule. If Test 1 fails only because daemon files appear or `.codegraph/` changes, rerun with `CODEGRAPH_NO_DAEMON=1` added to the production env (the switch is in codegraph 1.6.2). If that passes, keep it in the test as the production env and write "adapter env: CODEGRAPH_NO_DAEMON=1" in the feature `evidence`; TASK-007 then passes it, as H-4 authorizes. If no switch makes Test 1 pass, set the feature `blocked` and record `phase_blocked` under REQ-012 AC1; do not change the design. Known fact (installed `dist/bin/codegraph.js:244-262`): `status`, `files`, `query`, `context` only append a usage count to `~/.codegraph/telemetry-queue.jsonl` (outside the repository, so outside the REQ-012 AC1 scope); the network flush runs only for `init`, `uninit`, `index`, `sync`, `upgrade`. Never point the test at the kit repository's own `.codegraph/` or the user's running daemon. Remove the temp dir with `rmSync` (no `codegraph uninit`, which flushes).

### Wave 2: Foundation (command entry)

- [x] TASK-003: Registry entry `commands.harness.context` and the command contract U1…U8 (H-5) <!-- asdd-implementation-agent 2026-11-29: passing, confidence 0.88. Registry count and full-pipeline SKIP updated under the TL standing rule. Uncertainty: (1) run() pipeline order provisional until TASK-013; (2) U5->U7->U6 check order is an implementation choice. -->
  - **Type:** controller
  - **File(s):** `cli/src/harness/context-pack.mjs` (new), `cli/registry/contribution-points.json`, `cli/src/harness/context-pack.test.mjs`; generated copy `.harness/config/contribution-points.json` (refreshed by `node cli/bin/asdd.mjs kit self`, never edited by hand)
  - **Writable scope:** the four paths above
  - **Description:** Add `commands.harness.context` exactly as §6.1 (script, help, variadic required `target`, `flags.budget` string `n` default `"8000"`, `flags.json` boolean). Create `context-pack.mjs` with `export async function run(argv)`, `await runMain(import.meta.url, run)`, and `export function parseContextArgs(argv, root)` that calls `parseCommand('context', argv)` (U1–U4, U8), then raises `UsageError` for U5 (empty or whitespace argument after joining by one space), U6 (`--budget` not `^[1-9][0-9]*$` or > `Number.MAX_SAFE_INTEGER`), U7 (`--budget`/`--budget=…` counted more than once before `--`), and returns `{ argument, mode, terms, budget, json }`. Mode is `slice` when the argument equals a `slices[].slice_id` of `.harness/state/registry.json`, else `query` (missing or unparseable registry → `query`); terms per §6.1. Export `buildContextPack`, `evaluateVerdicts`, `fitBudget`, `renderPack`, `estimateTokens` as stubs that throw `Error('not implemented')`; `run` calls them after parsing.
  - **Depends on:** TASK-002 (shared test file)
  - **Acceptance:** Every U1…U8 example of §6.3 exits 2 with empty stdout and a stderr message plus a `usage:` line, and `asdd context -- -x` parses as query mode with argument `-x`.
  - **Requirement(s):** REQ-007 (AC1, AC2, AC3)
  - **Sub-Agent Context:** U1–U8 cases spawn `node cli/bin/asdd.mjs context …` from a fixture cwd; mode and default budget are asserted through `parseContextArgs`. After editing the registry, run `node cli/bin/asdd.mjs kit self` so `kit self --check` stays green. Also check by command: `node cli/bin/asdd.mjs context --help` lists `<target…>`, `--budget <n>`, `--json`; `node cli/bin/asdd.mjs --help` lists `context`; `node cli/bin/asdd.mjs completion zsh` and `bash` contain `context`. `cli/test/registry.test.mjs:368-371` requires the script to exist, which is why the registry entry and the script land together. Do not bump `package.json` or `cli/versions.json`.

### Wave 3: Persistence & Core Logic (Knowledge port)

- [x] TASK-004: Knowledge port: check, store open, and the degraded Knowledge statement <!-- asdd-implementation-agent 2026-11-29: passing, confidence 0.9. Uncertainty: (1) owner of knowledge.state undecided by design; (2) stale+openStore-null records only stale. -->
  - **Type:** service
  - **File(s):** `cli/src/harness/context-pack.mjs`, `cli/src/harness/context-pack.test.mjs`
  - **Writable scope:** the two files above
  - **Description:** In the gather stage, call `ports.checkKnowledge(root)` (default `checkKnowledgeIndex`). `missing`/`stale` produce a degraded entry `{ source: 'Knowledge index', state, files }` with files rendered as `.harness/knowledge/<name>` (repo-relative, `/`), and the run continues (§3.1). With `ok`, call `openStore(root)` once; `null` is handled as `missing` with file `.harness/knowledge/meta.json`. A `stale` index is still read through `openStore` when it opens; a `missing` one is not read. The store is closed once per run. Add the `makeFixtureRepo(spec)` helper.
  - **Depends on:** TASK-001, TASK-003
  - **Acceptance:** On the Knowledge-missing and Knowledge-stale fixtures (H-2), `buildContextPack` returns a `degraded` entry naming `missing`/`stale` and the exact repo-relative files, and it does not throw.
  - **Requirement(s):** REQ-009 (AC1)
  - **Sub-Agent Context:** Never import `sync-knowledge.mjs` (it runs `loadEnv()` at import, `:37`). A JSONL `fallback_reason` from `openStore` is not a degraded source and is not printed. Use the fake `checkKnowledge` port for the `openStore → null` case.

### Wave 4: Persistence & Core Logic (spec side)

- [x] TASK-005: Spec-side Pack items in slice mode and query mode <!-- asdd-implementation-agent 2026-11-29: passing, confidence 0.85. Uncertainty: (1) store chunk field is node, not node_id as in §3.3; (2) duplicate chunk ids: first wins. -->
  - **Type:** service
  - **File(s):** `cli/src/harness/context-pack.mjs`, `cli/src/harness/context-pack.test.mjs`
  - **Writable scope:** the two files above
  - **Description:** Implement §3.3 spec side. Slice mode: every chunk of `chunksForSearch(sliceId)` whose `node` starts with `req:`, `ac:`, or `spec:` becomes one item (score 0, excerpt = chunk text). Query mode: score with `lexicalScore(tokenize(argument), chunk.text)` over chunks with those prefixes, keep score > 0, sort by score descending then id ascending (UTF-16 code units), keep the top `SPEC_HITS = 25`. Item ids and types per §3.2 (`req:…`, `ac:…`, and `spec:<slice>:<doc>#<h8>` = chunk id without `chunk:`).
  - **Depends on:** TASK-004
  - **Acceptance:** On a fixture with 30 matching chunks, query mode yields exactly 25 items in score-then-id order with the `lexicalScore` value; slice mode yields one item per req/ac/spec chunk of the slice with score 0; no excerpt is a whole file.
  - **Requirement(s):** REQ-001 (AC1, AC2, AC3)
  - **Sub-Agent Context:** Import only `tokenize` and `lexicalScore` from `knowledge-query.mjs` (ADR-001). Build ties into the fixture so the id tie-break is tested. Never use `localeCompare`.

### Wave 5: Persistence & Core Logic (trace)

- [x] TASK-006: Trace Requirement → Feature → file, with scope-path normalization <!-- asdd-implementation-agent 2026-11-29: passing, confidence 0.85. Uncertainty: (1) owned set enumerated via chunksForSearch feature: nodes (no list-all API); (2) notices only for Features in the pack. -->
  - **Type:** service
  - **File(s):** `cli/src/harness/context-pack.mjs`, `cli/src/harness/context-pack.test.mjs`
  - **Writable scope:** the two files above
  - **Description:** Implement §3.3 trace. Features of a Requirement are the `from` nodes of `IMPLEMENTS_REQ` edges of `edgesIncident(reqId)` with `to === reqId`; a dangling `from` (`nodeById` null) is ignored. Each Feature `OWNS` entry goes through `normalizeScopePath`: `null` → notice `{ slice_id, feature_id }` (the entry text is never printed, joined, or stat-ed); a missing literal path → a missing `file:` item; a directory or glob → `scopeFiles(root, [p], lister)`, one item per file. One `fileLister(root, gitAvailable)` per run (git check via `spawnSync('git', ['rev-parse', '--is-inside-work-tree'])`). The owned-file set is the same expansion over every Feature node of the store; it is `unknown` while Knowledge is `missing`. A second reach adds a parent, never a second item.
  - **Depends on:** TASK-005
  - **Acceptance:** On the H-2 fixtures, an absolute and a `..` scope entry each produce one `invalid scope path` notice with slice and feature id and no item, and a file covered by two Features is one item with both Features as parents.
  - **Requirement(s):** REQ-002 (AC1–AC5), REQ-012 (AC5)
  - **Sub-Agent Context:** Reuse `scopeFiles`/`fileLister` (`scope-lib.mjs:53,70`) and `normalizeScopePath` (`validators/paths.mjs:4`) unchanged. A `.env*` scope entry is expanded to a `file:` item via `existsSync` only; never `readFileSync`/`open` it. Add a dangling `IMPLEMENTS_REQ` edge to the fixture (REQ-002 AC5).

### Wave 6: Persistence & Core Logic (codegraph port)

- [x] TASK-007: Codegraph adapter: four JSON calls and fail-closed error mapping <!-- asdd-implementation-agent 2026-11-29: passing, confidence 0.88. Uncertainty: (1) initialized index with 0 nodes treated as not initialized (fail-closed reading); (2) first failing call in argv order sets the state. -->
  - **Type:** service
  - **File(s):** `cli/src/harness/context-pack.mjs`, `cli/src/harness/context-pack.test.mjs`
  - **Writable scope:** the two files above
  - **Description:** Implement the default `runCodegraph` port (Conventions, ADR-003 options, plus the env TASK-002 recorded). Start `['status','--json']` before `checkKnowledge` runs and await it after (§3.1, §9). When `initialized === true`, run concurrently `['files','--json']`, `['query','--json','-l',String(nodeCount),'']`, and `['context','-f','json','--no-code','-n','60',...terms]`. Map spawn `ENOENT`/`EACCES` → `codegraph missing`; a non-zero exit, timeout, unparseable JSON, `initialized !== true`, or a dump shorter than `nodeCount` → `not initialized`. One failed call degrades the Codegraph index for the whole run and yields a degraded entry `{ source: 'Codegraph index', state }`. Read only `initialized` and `nodeCount` from `status`.
  - **Depends on:** TASK-006, TASK-002
  - **Acceptance:** With the fake `runCodegraph` port, the H-2 fixtures `ENOENT`, `initialized:false`, and a short dump each yield exactly one degraded Codegraph entry (`codegraph missing`, `not initialized`, `not initialized`) and no symbols.
  - **Requirement(s):** REQ-009 (AC2, AC3), REQ-012 (AC3, AC4)
  - **Sub-Agent Context:** Assert the exact argv arrays the fake port receives and that the production port uses `shell: false`. No field of `status` other than `initialized`/`nodeCount` may reach the pack (absolute `projectPath`/`indexPath`, `lastIndexed`). If TASK-002 evidence says "adapter env: CODEGRAPH_NO_DAEMON=1", pass `env: { ...process.env, CODEGRAPH_NO_DAEMON: '1' }`; otherwise pass no `env`.

### Wave 7: Persistence & Core Logic (code side)

- [x] TASK-008: Code-side symbols, `not indexed`, and the vendored filter <!-- asdd-implementation-agent 2026-11-29: passing, confidence 0.85. Uncertainty: (1) not indexed also on missing traced files while Codegraph ok; (2) extra path/vendored fields for later stages. -->
  - **Type:** service
  - **File(s):** `cli/src/harness/context-pack.mjs`, `cli/src/harness/context-pack.test.mjs`
  - **Writable scope:** the two files above
  - **Description:** Implement §3.2/§3.3 code side. A symbol is a codegraph node whose `kind` is not `file` or `import`; item id `sym:<filePath>:<startLine>:<name>` with `kind`, `name`, `location` (`<filePath>:<startLine>`). For each traced file, list its symbols from the dump filtered by `filePath`; a traced file absent from `files --json` gets the label `not indexed`. Query-term symbols come from the `context` call. A file is vendored when its first line (cut at `\n` within the first 512 bytes) starts with `// GENERATED from cli/src/harness/`; the check is cached per path, skipped (never opened) for a basename starting with `.env`, and a vendored file or symbol is not an item. Count distinct vendored files left out.
  - **Depends on:** TASK-007
  - **Acceptance:** On the vendored-file fixture (H-2), the vendored file and its symbols are absent from the items and `vendored_left_out` is 1, while a non-vendored traced file lists every one of its non-`file`/`import` symbols.
  - **Requirement(s):** REQ-003 (AC1–AC4)
  - **Sub-Agent Context:** "Code file" = extension of some path in `files --json`; "covered" = listed by `files --json` (§3.2). An import-only file has 0 symbols. Only `kind`, `name`, `filePath`, `startLine` are read from codegraph nodes (§4.1).

### Wave 8: Persistence & Core Logic (evaluate, own verdicts)

- [x] TASK-009: `evaluateVerdicts` steps 1, 2, 4: evidence, file, and symbol verdicts <!-- asdd-implementation-agent 2026-11-29: passing, confidence 0.85. Uncertainty: (1) E(F) not stale encoded as implemented for the roll-up; (2) Maps on the pack may need reshaping for JSON render. -->
  - **Type:** service
  - **File(s):** `cli/src/harness/context-pack.mjs`, `cli/src/harness/context-pack.test.mjs`
  - **Writable scope:** the two files above
  - **Description:** Implement §3.4 steps 1, 2, and 4 as a pure function over plain data (hashes passed in). Step 1 `E(F)`: recorded hash fails `EVIDENCE_HASH_RE` → no `E(F)`, label `no evidence`; Feature covers a `.env*` file → no `E(F)`, label `evidence unchecked`; else `stale` when `evidenceHash(root, normalizedScopes, lister) !== recorded` (any slice status). Step 2 `V(f)` = worst of `gap` (missing, or a code file with 0 symbols), `gap` + `degraded source` (Codegraph degraded), and `stale` from each owner with `E(F) = stale` (channel 1); else `implemented`. Step 4: a symbol in an owned file takes `V(file)`; a query-term symbol in a non-owned non-vendored file is `unspecified`; with Knowledge `missing`, every query-term symbol is `unspecified` + `degraded source`.
  - **Depends on:** TASK-008
  - **Acceptance:** Each step-1/2/4 rule has one test that yields the stated verdict and label, including the `.env` scope-entry fixture (H-2) giving `evidence unchecked` with no stale decision and no read of the `.env` file.
  - **Requirement(s):** REQ-004 (AC1, AC2, AC4, AC5), REQ-009 (AC5), REQ-012 (AC6)
  - **Sub-Agent Context:** `evidenceHash` is computed in gather (it reads files) only for Features in the pack and owners of needed files, never for a `.env`-covering Feature. Verdict order `gap` > `stale` > `unspecified` > `implemented`. `V(f)` must not depend on how f was reached (REQ-005 AC5). The `evidence unchecked` label is a PO/TL-confirmed design derivation (2026-11-27).

### Wave 9: Persistence & Core Logic (evaluate, roll-up)

- [x] TASK-010: `evaluateVerdicts` steps 3, 5, 6: roll-up, channel 2, `stale evidence` <!-- asdd-implementation-agent 2026-11-29: passing, confidence 0.85. Uncertainty: (1) REQ id occurrence uses whole-id boundary rule; (2) evidence hashes for every Feature of matched slices may cost time (see TASK-014). -->
  - **Type:** service
  - **File(s):** `cli/src/harness/context-pack.mjs`, `cli/src/harness/context-pack.test.mjs`
  - **Writable scope:** the two files above
  - **Description:** Implement §3.4 steps 3, 5, 6. `V(F)` = worst of `E(F)` and `V(f)` of its non-vendored covered files, `gap` with none. `V(R)` = `gap` with no Feature, else the worst `V(F)`. ACs and spec sections take the worst `V(R)` of their parents: same-slice Requirements whose `REQ-NNN` id occurs in the item text; none occurs → all Requirements of the slice; the slice has none → `gap`. `V(R)` of a parent is computed even when R is not a Pack item. A Feature with `E(F) = stale` and `V(F) = gap`, and each of its files with a channel-1 `stale` input and `V(f) = gap`, get the label `stale evidence`. No rolled-up verdict is ever pushed down.
  - **Depends on:** TASK-009
  - **Acceptance:** The AMB-005 example (F covers missing `a` and existing `b` with symbols) yields `V(a) = gap`, `V(b) = implemented`, `V(F) = gap`, and the CON-004 fixture yields `V(F) = gap` with the label `stale evidence` on F and on its `gap` file; every item has exactly one verdict.
  - **Requirement(s):** REQ-005 (AC1–AC5), REQ-004 (AC3)
  - **Sub-Agent Context:** Both examples are required tests (ADR-004 Consequences). The AC/spec-section parent rule is a PO/TL-confirmed design derivation (2026-11-27): cover all three branches (id in text, no id, slice with no Requirement). Degraded Codegraph: assert nothing is `implemented` (REQ-009 AC5).

### Wave 10: Application & Interface (render)

- [x] TASK-011: `renderPack` text and JSON, `estimateTokens`, the comparator <!-- asdd-implementation-agent 2026-11-29: passing, confidence 0.85. Uncertainty: (1) degraded suffix shown on count lines whenever the source is degraded; (2) AC/spec items print no parents line (field left empty by TASK-010). -->
  - **Type:** controller
  - **File(s):** `cli/src/harness/context-pack.mjs`, `cli/src/harness/context-pack.test.mjs`
  - **Writable scope:** the two files above
  - **Description:** Implement `compareItems` (verdict rank `gap` 0 … `implemented` 3, then score descending, then id ascending by UTF-16 code units) and use it for items and parents. `renderPack(pack, k, format)` prints §6.2 exactly: the text header lines, one line per kept item (`[<verdict>] <id>` + ` score <toFixed(3)>`, ` (<labels>)`, ` <kind> <name> <path>:<line>`, ` parents …`), excerpt lines indented by four spaces, then `dropped: …` or `dropped: 0 items`; JSON is one compact line with the §6.2 key order. `estimateTokens(B)` solves `s = ceil((B + digits(s)) / 4)` by iterating from 1 digit until stable, taking the larger value. Count lines name the degraded source next to an empty count.
  - **Depends on:** TASK-010
  - **Acceptance:** For a fixed pack, the text and JSON outputs equal golden strings in the test, contain no absolute path, and the printed size equals `estimateTokens` of the exact printed byte length.
  - **Requirement(s):** REQ-006 (AC1, AC2), REQ-009 (AC4), REQ-010 (AC1, AC2), REQ-012 (AC5)
  - **Sub-Agent Context:** The string "no prior art" is never printed (assert absence). The size is labeled only `estimated tokens` / `estimated_tokens` and nothing touches cost metrics. Include a digit-boundary case for the fixed point (B where adding a digit crosses a multiple of 4).

### Wave 11: Application & Interface (fit)

- [x] TASK-012: `fitBudget`: largest fitting prefix by binary search, `over budget` <!-- asdd-implementation-agent 2026-11-29: passing, confidence 0.88. Uncertainty: (1) monotonicity relies on item line > dropped entry by >=1 byte; (2) one unexplained transient exit 7 of the filtered run, not reproduced in 8 reruns. -->
  - **Type:** service
  - **File(s):** `cli/src/harness/context-pack.mjs`, `cli/src/harness/context-pack.test.mjs`
  - **Writable scope:** the two files above
  - **Description:** Implement §3.5/ADR-005: sort with `compareItems`, precompute each item's rendered line length and dropped-entry length in the selected format, and binary-search the largest k whose complete output (header with solved size digits + kept lines + dropped list) ≤ budget. If k = 0 is still over budget, print header, degraded statements, and the full dropped list with `over budget`. Render once and assert the final bytes ≤ budget unless `over budget`.
  - **Depends on:** TASK-011
  - **Acceptance:** For budgets swept from 1 to the full size on a fixture pack, the kept items are always the longest prefix whose rendered output fits (checked against a brute-force reference in the test), and below the mandatory size the output has 0 items and `over budget`.
  - **Requirement(s):** REQ-008 (AC1–AC4), REQ-007 (AC4)
  - **Sub-Agent Context:** Add the ADR-005 monotonicity test: for every item type (`req`, `ac`, `spec`, `feature`, `file`, `symbol`) the item line is longer than its dropped-list entry. Dropped ids are listed in cut order.

### Wave 12: Application & Interface (wire)

- [x] TASK-013: Wire `run` end to end: exit 0 with a pack, no writes, byte-identical reruns <!-- asdd-implementation-agent 2026-11-29: passing, confidence 0.9. Uncertainty: (1) indexed e2e skips where codegraph is absent; (2) run() takes a ports test seam. -->
  - **Type:** controller
  - **File(s):** `cli/src/harness/context-pack.mjs`, `cli/src/harness/context-pack.test.mjs`
  - **Writable scope:** the two files above
  - **Description:** Replace the TASK-003 stubs: `run` = parse → `buildContextPack(root, opts, defaultPorts)` → `evaluateVerdicts` → `fitBudget` → `renderPack` → stdout, exit 0 for any printed pack (degraded or over budget); an uncaught exception exits 1 with nothing on stdout. Add the source test for the Conventions forbidden list. Add an end-to-end test on a fixture repo (Knowledge synced, codegraph indexed when installed, otherwise degraded) that snapshots the tree before and after one text and one `--json` run.
  - **Depends on:** TASK-012
  - **Acceptance:** `node cli/src/harness/context-pack.mjs <fixture-slice>` exits 0 with a Context pack, two runs print byte-identical text and byte-identical JSON, and the fixture tree (including `.harness/knowledge/` and `.codegraph/`) is unchanged.
  - **Requirement(s):** REQ-007 (AC4), REQ-010 (AC1, AC2), REQ-012 (AC1–AC6)
  - **Sub-Agent Context:** The end-to-end codegraph part skips with a reason when codegraph is absent; the degraded variant always runs. Run `npm test` once here: the new test file is in the list (TASK-002) and `kit vendor --check`, `kit self --check` must pass.

### Wave 13: Cross-Cutting & Polish

- [x] TASK-014: REQ-011 measurement: p95 wall time of `asdd context context-pack` (H-3) <!-- asdd-implementation-agent 2026-11-29: passing, confidence 0.9. Uncertainty: (1) measured on one machine, warm caches; (2) gather overlap not profiled (not needed). -->
  - **Type:** test
  - **File(s):** `cli/src/harness/context-pack.mjs` (owned only for a performance fix; the measurement writes no file)
  - **Writable scope:** `cli/src/harness/context-pack.mjs`
  - **Description:** On this repository with a fresh Knowledge index (`node cli/bin/asdd.mjs knowledge sync --check` exits 0; otherwise run `node cli/bin/asdd.mjs knowledge sync` first) and an initialized codegraph index, run 1 warm-up plus 10 timed runs of `node cli/bin/asdd.mjs context context-pack` and take the nearest-rank p95 (`sorted[ceil(0.95 × 10) − 1]`, the slowest of 10). Record the 10 durations and the p95 in the feature `evidence`.
  - **Depends on:** TASK-013
  - **Acceptance:** The measured p95 is ≤ 3000 ms with the `sync --check` rescan included, and every timed run exits 0 without a `degraded:` line.
  - **Requirement(s):** REQ-011
  - **Sub-Agent Context:** Command (prints the durations and exits 1 above 3000 ms): `node -e "const {spawnSync}=require('child_process');const r=()=>{const t=process.hrtime.bigint();const p=spawnSync('node',['cli/bin/asdd.mjs','context','context-pack'],{encoding:'utf8'});if(p.status!==0||/^degraded:/m.test(p.stdout))process.exit(2);return Number(process.hrtime.bigint()-t)/1e6};r();const d=Array.from({length:10},r).sort((a,b)=>a-b);const p95=d[Math.ceil(0.95*10)-1];console.log(d.map(x=>x.toFixed(0)).join(' '),'p95',p95.toFixed(0));process.exit(p95<=3000?0:1)"`. Over 3000 ms: profile the gather overlap (§9) before any change and keep the change inside `context-pack.mjs`.

- [x] TASK-015: `cli/README.md` command row for `asdd context` <!-- asdd-implementation-agent 2026-11-29: passing, confidence 0.9. Uncertainty: (1) usage string follows generated help, not the tasks.md suggestion. -->
  - **Type:** config
  - **File(s):** `cli/README.md`
  - **Writable scope:** `cli/README.md` (the `## Commands` table only)
  - **Description:** Add one row to the `## Commands` table: `asdd context <slice-id|query…> [--budget <n>] [--json]`, stating it prints a budgeted spec-vs-code Context pack (default 8000 estimated tokens), the four verdicts, lexical-only ranking, degraded sources named instead of "no prior art", exit 0 for any printed pack and 2 for usage errors, read-only.
  - **Depends on:** TASK-013
  - **Acceptance:** The `## Commands` table of `cli/README.md` has exactly one `asdd context` row whose usage string equals the generated `node cli/bin/asdd.mjs context --help` usage line.
  - **Requirement(s):** REQ-007
  - **Sub-Agent Context:** Docs only; no other README section. Agent profiles, `knowledge.md`, and the codegraph skill belong to the `context-pack-adoption` slice and are not touched.

---

## Dependency Graph (Waves)

```mermaid
flowchart LR
    subgraph W1[Wave 1 Foundation]
        T1[TASK-001 knowledge-check]
        T2[TASK-002 codegraph probe]
    end
    subgraph W2[Wave 2 Command entry]
        T3[TASK-003 registry and contract]
    end
    subgraph W3to9[Waves 3 to 9 Core logic, serial]
        T4[TASK-004 Knowledge port] --> T5[TASK-005 spec side] --> T6[TASK-006 trace] --> T7[TASK-007 codegraph port] --> T8[TASK-008 code side] --> T9[TASK-009 own verdicts] --> T10[TASK-010 roll-up]
    end
    subgraph W10to12[Waves 10 to 12 Interface, serial]
        T11[TASK-011 render] --> T12[TASK-012 fit] --> T13[TASK-013 wire]
    end
    subgraph W13[Wave 13 Polish]
        T14[TASK-014 REQ-011 p95]
        T15[TASK-015 README row]
    end
    T2 --> T3
    T1 --> T4
    T3 --> T4
    T2 --> T7
    T10 --> T11
    T13 --> T14
    T13 --> T15
```

## Requirements Coverage

| Requirement | Task(s) |
|---|---|
| REQ-001 | TASK-005 |
| REQ-002 | TASK-006 |
| REQ-003 | TASK-002, TASK-008 |
| REQ-004 | TASK-009, TASK-010 |
| REQ-005 | TASK-010 |
| REQ-006 | TASK-011 |
| REQ-007 | TASK-003, TASK-012, TASK-013, TASK-015 |
| REQ-008 | TASK-012 |
| REQ-009 | TASK-001, TASK-004, TASK-007, TASK-009, TASK-011 |
| REQ-010 | TASK-011, TASK-013 |
| REQ-011 | TASK-014 |
| REQ-012 | TASK-001, TASK-002, TASK-006, TASK-007, TASK-009, TASK-011, TASK-013 |

## Design handoffs

| Handoff | Task(s) |
|---|---|
| H-1 `knowledge-check.mjs` first, `sync --check` output equivalence | TASK-001 (Wave 1, before every Knowledge consumer) |
| H-2 seams and fixtures | Conventions; ENOENT / `initialized:false` / short dump → TASK-007; Knowledge missing / stale → TASK-004; absolute and `..` scope paths → TASK-006; vendored file → TASK-008; `.env` entry → TASK-006, TASK-009; AMB-005 F/`a`/`b` and CON-004 → TASK-010 |
| H-3 REQ-011 1 warm-up + 10 runs, nearest-rank p95 | TASK-014 |
| H-4 read-only with the daemon stopped, temp fixture repo; disable switch or escalate | TASK-002 (switch candidate `CODEGRAPH_NO_DAEMON=1`), consumed by TASK-007 |
| H-5 registry, generated help and completion, `npm test` | TASK-003 (help, completion, `kit self`), TASK-013 (`npm test`) |

## Task planning confidence

0.87 → QG-TPL-01 PASS (design READY, confidence ≥ 0.85). Uncertainty factors:
1. `package.json` (`scripts.test`) and the generated copy `.harness/config/contribution-points.json` are not in the intent's mapped-file list. Both are mechanical consequences of mapped files: the new test file must be in the `npm test` list to run, and `kit self --check` (part of `npm test`) fails until the installed registry copy is refreshed.
2. TASK-002 may find that codegraph writes daemon files without a switch. `CODEGRAPH_NO_DAEMON=1` exists in 1.6.2 and H-4 authorizes using it; if it does not help, TASK-002 escalates.
3. The codegraph-dependent tests (TASK-002, part of TASK-013) skip on machines without the CLI, so their feature evidence must come from a run where they did not skip.
4. Waves 3–12 are serial (one file per ADR-006), so the plan gains no parallel throughput there.

> **Post-implementation amendment (2026-11-29, requirements 1.3.0, PO "si, corregí", before QA):** TASK-009's "Code
> file" now means an extension with at least one symbol in the dump (`.json`/`.yml` no longer give a false `gap`), and
> TASK-011/TASK-012's dropped list is a bounded dropped summary (count, per-type counts, first 20 ids) fitted by a
> linear scan of every k (design ADR-005 amendment). Tests: `1.3.0 REQ-004 AC4 …` and `1.3.0 REQ-008 AC1 AC2 …` in
> `cli/src/harness/context-pack.test.mjs` (108/108); `npm test` 644 pass; TASK-002…014 re-stamped by their own
> verification; REQ-011 p95 889 ms.
