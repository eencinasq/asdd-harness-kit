# Design: context-pack — `asdd context`, a budgeted spec-vs-code Context pack

**Author:** asdd-design-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent; `codegraph explore` 1.6.2, codegraph JSON CLI probes, `node cli/src/harness/sync-knowledge.mjs --check` timing)

Design version: 1.1.0
Status: READY
Requirements version: 1.5.1
Domain model version: section "Context pack" (`docs/architecture/domain-model.md:123-161`, Domain phase session 011, DOM-001 closed)
Design confidence score: 0.88
Uncertainty Factors: (1) The full symbol table comes from `codegraph query --json -l <nodeCount> ""`. An empty search
returning every node is observed behavior of codegraph 1.6.2 (9045 = `status.nodeCount`), not a documented contract. A
contract test pins it (ADR-003). (2) The parent rule for ACs and spec sections (§3.4 step 5) and the `evidence unchecked`
label for a Feature that covers a `.env*` file (§7) are Design derivations. The Spec has no text for either. The
PO/TL confirmed both on 2026-11-27 ("Confirmar y seguir"). (3) No
Mermaid parser is installed (`mmdc` is absent). The diagrams were checked by syntax review only. Whether codegraph starts
a daemon (and so writes `.codegraph/daemon.*`) when none is running is not verified (handoff H-4).
Last updated: 2026-12-05
Owner: Tech Lead (squad)

**Inputs read:** `requirements.md` 1.1.0 (READY), `spec-validation-report.md` run 2 (PASSED, TL override session 013),
`capability.md` (current-implementation audit), domain model § "Context pack", steering `domain-layer.project.md`,
`security-rules.md`, `quality-gates.phases.md` (QG-DES), `structure.md:56` (ADR index).
**ADR location:** `structure.md:56` reads "none yet (decisions live in slice designs and the README)". The ADRs of this
slice are therefore inline in §11, in the `documentation-and-adrs` format (the same convention as `telemetry-emitters`).

**TL-pinned items (validation override, session 013):** AMB-005 → §3.4 (roll-up only, two named downward channels).
CON-004 → §3.4 step 6 (`stale evidence` label). AMB-006 → §6.3 (usage errors U1…U8, exit 2).

---

## 1. Architecture Overview

`asdd context` is one new harness script, `cli/src/harness/context-pack.mjs`. The registry declares it, and the `asdd`
dispatcher runs it like every other harness command (`main.mjs:105-131` → `run(argv)`). It is a read-only pipeline of
four stages:
(1) **gather**: Knowledge index check and read, Codegraph JSON calls, and a `scope_paths` expansion over one `git ls-files`
listing;
(2) **evaluate**: a single bottom-up Contrast verdict pass with no cycles;
(3) **fit**: a deterministic budget cut;
(4) **render**: text or `--json`.
The gather stage is the only I/O. The other stages are pure functions over plain data, and tests call them directly.
The command reuses the Knowledge store adapter and the lexical scorer, but not `search`/`trace`/`slice` (ADR-001). It
reuses the staleness logic of `sync --check` in-process (ADR-002) and the `scope_paths` helpers. It spawns codegraph
with an argument array and no shell (ADR-003).

## 2. Component Map

Binding: `.harness/steering/domain-layer.project.md` (CLI delivery → `cli/src/harness/*` → state files; Harness layer
depends on nothing outside `cli/src/harness`).

| Component | Type (binding role) | Responsibility |
|---|---|---|
| `cli/src/harness/context-pack.mjs` (new) | Delivery (CLI entry `run(argv)`) + use case | Parses the command contract (§6.3). Builds, evaluates, fits, and renders the Context pack. Exports the pure stages `evaluateVerdicts`, `fitBudget`, `renderPack`, `estimateTokens`, and `buildContextPack(root, opts, ports)` for tests |
| `cli/src/harness/knowledge-check.mjs` (new) | Use case (pure over files) | `checkKnowledgeIndex(root)` → `{ state: 'ok'\|'missing'\|'stale', files: string[], counts }`: the logic now inline in `sync-knowledge.mjs:178-196`, moved without change of behavior. It calls no `loadEnv` (ADR-002) |
| `cli/src/harness/sync-knowledge.mjs` (modified) | Delivery | `--check` calls `checkKnowledgeIndex` and prints the same lines with the same exit codes as today (`OK …`, `FAIL … missing …`, `FAIL … stale: …`) |
| `cli/registry/contribution-points.json` (modified) | Port (command registry) | New `commands.harness.context` entry (§6.1). Help and shell completion are generated from it (`commands.mjs:106-128`, `:284`) |
| `cli/src/harness/knowledge-store.mjs` (reused, unchanged) | Adapter (Knowledge index) | `openStore(root)` (`:89`): `nodeById`, `edgesIncident`, `nodesBySlice`, `chunksForSearch`, `close` |
| `cli/src/harness/knowledge-query.mjs` (reused, unchanged) | Use case | `tokenize` (`:38`) and `lexicalScore` (`:46`) only. `search`/`trace`/`slice` are not called (ADR-001) |
| `cli/src/harness/scope-lib.mjs` (reused, unchanged) | Use case | `scopeFiles` (`:70`), `evidenceHash` (`:92`), `fileLister` (`:53`), `EVIDENCE_HASH_RE` (`:10`) |
| `cli/src/harness/validators/paths.mjs` (reused, unchanged) | Use case | `normalizeScopePath` (`:4`). It returns null for absolute, drive-letter, `.`/`..` and empty entries. This is the same normalization `sync-state.mjs:568` applies before it stamps `evidence_hash` |
| `cli/src/harness/commands.mjs` (reused, unchanged) | Delivery | `parseCommand` (`:141`), `runMain` (`:182`), `UsageError` (`:43`, code 2) |
| `codegraph` CLI 1.6.2 (external) | Adapter (Codegraph index) | `status --json`, `files --json`, `query --json`, `context -f json`, spawned through `execFile` with `shell: false` (ADR-003) |

State ownership (domain model, binding): Context pack, Pack item, and Contrast verdict are derived and transient (stdout
only). The Knowledge index (`.harness/knowledge/`) and the Codegraph index (`.codegraph/`) are generated and read-only
here. No exception to domain placement is needed.

**Not built:** an MCP tool (capability Q8 / Out of Scope). Nothing is vendored. `context-pack.mjs` and
`knowledge-check.mjs` are not entries of `VENDORED` (`cli/src/kit/vendor.mjs:21-25`), and no vendored entry imports
them, so the `closure()` of the `tools/knowledge` server (`knowledge-query.mjs`, `pipeline-metrics.mjs`) does not change
(ADR-006).

## 3. Service Boundaries

### 3.1 Gather (the only I/O; injectable `ports` for tests)

| Port | Calls | Failure → behavior |
|---|---|---|
| Knowledge check | `checkKnowledgeIndex(root)` | `missing` / `stale` → degraded statement with the named files (REQ-009 AC1). The run continues |
| Knowledge read | `openStore(root)` | `null` while the check said `ok` → handled as `missing` with file `.harness/knowledge/meta.json`. A JSONL `fallback_reason` is not a degraded source (the check passed). It is not printed |
| Registry | read `.harness/state/registry.json` → `slices[].slice_id` | Missing or unparseable → no slice ids, so query mode |
| Codegraph | ADR-003 calls | spawn `ENOENT`/`EACCES` → `codegraph missing`. Non-zero exit, timeout (10 s), unparseable JSON, or `initialized !== true` on any call → `not initialized` (REQ-009 AC2/AC3). One failed call degrades the whole Codegraph index for the run |
| Working tree | one `fileLister(root, gitAvailable)` per run (git availability by `spawnSync('git', ['rev-parse','--is-inside-work-tree'])`, argv array). `existsSync`/`statSync` for literal paths. The first ≤ 512 bytes for the vendored check. Full reads only inside `evidenceHash` | A path whose basename starts with `.env` is never opened (§7) |

The Knowledge check is synchronous CPU work. The codegraph children are started before it and awaited after it, so the
two overlap (§9).

### 3.2 Item model (in memory)

`PackItem = { id, type: 'req'|'ac'|'spec'|'feature'|'file'|'symbol', verdict, labels[], score, parents[], excerpt?,
name?, kind?, location? }`. Ids:
- `req:<slice>:<REQ-ID>` and `ac:<slice>:<AC-ID>` are knowledge node ids.
- A spec section's id is its chunk id with the `chunk:` prefix removed: `spec:<slice>:<doc>#<h8>`
  (`knowledge-lib.mjs:180`). The spec node `spec:<slice>:<doc>` is a whole file. Its sections are the "spec-section
  Pack items" of REQ-001. Each one is excerpted with its own chunk, never the full file (REQ-001 AC3).
- `feature:<slice>:<FEAT-ID>`.
- `file:<expanded repo-relative path>`.
- `sym:<filePath>:<startLine>:<name>` (domain model, REQ-003).

Pack item identity: there is one map keyed by id. A second reach adds a parent and never a second item.

**Symbol** = a codegraph node whose `kind` is not `file` or `import`. The same set lists symbols (REQ-003 AC1) and
counts "indexed symbols" (REQ-004 AC4), so an import-only file has 0 symbols. **Code file** = a path whose extension is
the extension of a path with at least one symbol in the `query` dump (requirements 1.3.0; `.json`/`.yml` listed by
`files --json` with 0 symbols do not count). **Covered by the Codegraph index** = the path is listed by `files --json`.

### 3.3 Spec side and trace

- **Slice mode** (the argument equals a registry `slice_id`): every chunk of `chunksForSearch(sliceId)` whose `node`
  starts with `req:`, `ac:`, or `spec:` becomes one item, with the chunk text as excerpt and score 0 (REQ-001 AC1).
- **Query mode**: the scorer is `lexicalScore(tokenize(argument), chunk.text)` over every chunk whose `node` has
  those prefixes. The hits are the chunks with score > 0, sorted by score descending and then id ascending, and the top
  25 are kept (`SPEC_HITS = 25`, a constant). Each hit is an item with its score (REQ-001 AC2). Always lexical, never
  embeddings (ADR-001).
- **Requirement → Features**: the `IMPLEMENTS_REQ` edges of `edgesIncident(reqId)` with `to === reqId`. An edge whose
  `from` node is missing (`nodeById` null) is ignored (REQ-002 AC5).
- **Feature → files**: the Feature node's `OWNS` edges give the raw `scope_paths` (`knowledge-lib.mjs:258-262`), and
  each entry is passed to `normalizeScopePath`.
  - `null` → the notice `invalid scope path` with slice id and feature id. The entry text is not printed, joined, or
    stat-ed (REQ-002 AC3).
  - A literal path that does not exist → a `file:` item that is missing (verdict `gap`).
  - A directory or glob → `scopeFiles(root, [p], lister)`, one item per file (REQ-002 AC2).
  - The recorded hash is the node's `evidence_hash`.
- **Owned files**: the same expansion over every Feature node in the store (all slices), with the shared lister
  (Definitions "Owned file"). While the Knowledge index is `missing` the owned set is unknown (§3.4 step 4).
- **Vendored**: the first line (cut at `\n` within the first 512 bytes) starts with `// GENERATED from cli/src/harness/`
  (the header written by `cli/src/kit/vendor.mjs:56`). The result is cached per path. A vendored traced file or symbol is
  not an item and does not count toward any roll-up. The pack prints the number of distinct vendored files left out
  (REQ-003 AC4).

### 3.4 Contrast verdict evaluation (pins AMB-005 and CON-004)

The evaluation is one pass in a fixed order. Each step reads only the results of earlier steps, so the definition has no
cycle. "worst" is the Verdict order `gap` > `stale` > `unspecified` > `implemented` (Definitions).

1. **Evidence verdict `E(F)`** of a Feature (REQ-004 AC1/AC2), from hashes only:
   - The recorded hash fails `EVIDENCE_HASH_RE` → no `E(F)` and the label `no evidence`.
   - The Feature covers a `.env*` file → no `E(F)` and the label `evidence unchecked` (§7).
   - Otherwise `E(F) = stale` when `evidenceHash(root, normalizedScopes, lister) !== recorded`, for any slice status.
   `E(F)` is computed for every Feature in the pack and for every Feature that owns a file whose verdict step 2 needs.
2. **File verdict `V(f)`**: the worst of
   - `gap` when f is missing or is a code file with 0 symbols (REQ-004 AC4);
   - `gap` when the Codegraph index is degraded, with the label `degraded source` (REQ-009 AC5);
   - `stale` for each Feature F that covers f with `E(F) = stale`. This is **downward channel 1**, REQ-004 AC1. It
     carries only the evidence verdict `E(F)`, never the rolled-up `V(F)`.
   With none of these, f is `implemented` (REQ-005 AC2). `V(f)` depends on f and its owners, never on how f was reached,
   so it is the same whether or not f is a Pack item (REQ-005 AC5).
3. **Feature verdict `V(F)`** (roll-up, REQ-005 AC3) = worst of `E(F)` and the `V(f)` of its non-vendored covered
   files. It is `gap` when it covers no non-vendored file.
   **Requirement verdict `V(R)`** (roll-up, REQ-005 AC4) = `gap` with no Feature (REQ-004 AC3), else the worst `V(F)` of
   its Features.
4. **Symbols**:
   - A symbol in an owned file takes `V(file)`. This is **downward channel 2**, REQ-005 AC5.
   - A query-term symbol in a non-vendored, non-owned file is `unspecified` (REQ-004 AC5).
   - While the Knowledge index is `missing`, ownership cannot be decided. Every query-term symbol is then `unspecified`
     with the label `degraded source`, never `implemented`.
5. **ACs and spec sections** take the worst `V(R)` of their parent Requirements. This is **downward channel 2**,
   REQ-005 AC5. The parent Requirements are those of the same slice whose `REQ-NNN` id occurs in the AC or section text.
   When none occurs, they are all Requirements of that slice. When the slice has none, the verdict is `gap`, which keeps
   the BEH-04 meaning "spec without code". The `V(R)` of a parent is computed (steps 1–3) even when R is not a Pack item.
6. **`stale evidence` label (CON-004)**: a Feature with `E(F) = stale` and `V(F) = gap` gets the label `stale evidence`.
   So does each of its files with a `stale` input from channel 1 and `V(f) = gap`. Labels are output text, not verdicts.
   Each item still has exactly one verdict.

**No push-down (AMB-005):** `V(F)` and `V(R)` are never given to a file, a Feature, or another Requirement. The only
downward flows are channel 1 (`E(F)` = `stale` → files) and channel 2 (Requirement → AC and spec section; file →
symbol). The validation example now has one answer: F covers `a` (missing) and `b` (exists, with symbols). Then
`V(a) = gap`, `V(b) = implemented`, `V(F) = gap`, and `b` stays `implemented`.

**Codegraph degraded:** every file is `gap` in step 2. So every Feature (≥ 1 file, or no file) and every Requirement
with Features is `gap`, and ACs and sections inherit `gap`. No symbols are listed. Nothing is `implemented` (REQ-009 AC5).

### 3.5 Budget fit (REQ-006…008)

Sort key: verdict rank (`gap` 0, `stale` 1, `unspecified` 2, `implemented` 3), then score descending, then id ascending
by UTF-16 code units (`a < b ? -1 : a > b ? 1 : 0`, never `localeCompare`). Parents are sorted with the same comparator.
In query mode a Report item (a `spec:` item of doc type `measurement`, `spec-coverage-report`, `spec-validation-report`
or `code-review-report`) sorts after every specification item of the same verdict, with the verdict still the first key;
slice mode keeps this order (`context-pack-query-hygiene` design ADR-002).

Fit rule (REQ-008 AC1, `context-pack-query-hygiene` design §3.1 and ADR-001): the cut visits every Pack item once, in
cut order, and keeps it when the complete output of the items kept so far plus that item, every other item dropped
(size digits and dropped summary included), fits the budget; otherwise the item is dropped. Each item's rendered byte
length is precomputed once, in the selected format, and so are the per-type counts of every suffix. The pass is
incremental: it carries the kept count and bytes and a bounded dropped-summary state (dropped count, per-type counts,
first 20 dropped ids), so each visit costs at most 20 id lengths (O(n·20)) and nothing is rendered inside the loop. The
dropped summary lists dropped ids in cut order, possibly between kept ones. The output is rendered once at the end,
followed by the post-render assertion below.

Estimated tokens: `s = ceil((B + digits(s)) / 4)`, where B is the byte length without the size digits. Iterate from
`digits = 1` until the digit count is stable, and take the larger value (Definitions "Estimated tokens").

If no item can be kept, the pack keeps 0 items, prints the header, the degraded statements, and the dropped summary, adds
`over budget`, and still exits 0 (REQ-008 AC4, REQ-007 AC4). The final bytes are rendered once and asserted to be
≤ budget unless `over budget`.

## 4. Data Model

### 4.1 Entities and Persistence Models

| Domain Entity | Persistence Model | Table / Collection | Notes |
|---|---|---|---|
| Context pack | none (stdout) | — | Built per run, never persisted (domain invariant) |
| Pack item | `PackItem` (in memory, §3.2) | — | One per id. Parents are listed |
| Contrast verdict | string enum on `PackItem.verdict` | — | Four values. Labels `no evidence`, `stale evidence`, `degraded source`, `not indexed`, `evidence unchecked` are separate |
| Requirement / AC / spec section | knowledge `requirement` / `acceptance_criterion` nodes and spec chunks | `.harness/knowledge/` (sqlite or JSONL) | Read through `openStore`. Format unchanged |
| Feature | knowledge `feature` node + `OWNS` / `IMPLEMENTS_REQ` edges | `.harness/knowledge/` | `evidence_hash` from the node (`knowledge-lib.mjs:241`) |
| Code symbol | codegraph node JSON (`kind`, `name`, `filePath`, `startLine`) | `.codegraph/` via CLI | Only these four fields are read and printed |

### 4.2 Database Migrations Required

| Migration | Type | Description |
|---|---|---|
| None | — | No index format, schema, or state file changes. `contribution-points.json` gains one command entry (not a migration) |

## 5. Sequence Diagrams

Happy path, slice mode.

```mermaid
sequenceDiagram
    participant A as Pipeline agent
    participant D as asdd dispatcher
    participant P as context-pack.mjs
    participant C as codegraph CLI
    participant K as knowledge-check and store
    participant W as working tree
    A->>D: asdd context context-pack
    D->>P: run(argv)
    P->>P: parse contract U1 to U8
    P->>C: execFile status --json
    P->>K: checkKnowledgeIndex(root)
    K-->>P: state ok
    C-->>P: initialized true, nodeCount
    par code side
        P->>C: execFile files --json
        P->>C: execFile query --json -l nodeCount
        P->>C: execFile context -f json --no-code -n 60 terms
    and spec side
        P->>K: openStore, chunksForSearch, edgesIncident
    end
    C-->>P: files, symbols, term symbols
    K-->>P: req, ac, spec chunks, features
    P->>W: git ls-files once, first line reads, evidenceHash
    P->>P: evaluateVerdicts, fitBudget, renderPack
    P-->>A: Context pack on stdout, exit 0
```

Degraded path: Knowledge index stale, codegraph missing.

```mermaid
sequenceDiagram
    participant A as Pipeline agent
    participant P as context-pack.mjs
    participant C as codegraph CLI
    participant K as knowledge-check and store
    A->>P: asdd context evidence hash
    P->>C: execFile status --json
    C-->>P: spawn error ENOENT
    P->>K: checkKnowledgeIndex(root)
    K-->>P: state stale, files nodes.jsonl
    P->>K: openStore and lexical scoring
    K-->>P: spec side hits
    P->>P: every file gap with label degraded source
    P->>P: no item implemented, no symbols
    P-->>A: pack names both degraded sources, exit 0
```

Usage error.

```mermaid
sequenceDiagram
    participant A as Pipeline agent
    participant D as asdd dispatcher
    participant P as context-pack.mjs
    A->>D: asdd context foo --budget 0
    D->>P: run(argv)
    P->>P: budget fails the positive integer check
    P-->>D: throw UsageError code 2
    D-->>A: usage on stderr, no pack on stdout, exit 2
```

## 6. API Interfaces

This is a CLI, not HTTP.

### 6.1 Command

`asdd context <slice-id|query…> [--budget <n>] [--json]`
Purpose: print a budgeted spec-vs-code Context pack for a slice or a query.
Auth: none (local, read-only).

Registry entry `commands.harness.context` (pattern of `knowledge search`):

| Key | Value |
|---|---|
| `script` | `context-pack.mjs` |
| `help` | `budgeted spec-vs-code context pack for a slice or a query` |
| `args` | `[{ "name": "target", "required": true, "variadic": true, "help": "a slice id, or search words" }]`. The words are joined by one space into "the argument" |
| `flags.budget` | `{ "type": "string", "value": "n", "default": "8000", "help": "estimated-token budget" }` |
| `flags.json` | `{ "type": "boolean", "help": "print JSON instead of text" }` |

Mode: slice mode when the argument equals a registry `slice_id`, else query mode. Query terms: query mode, the argument
split on whitespace. Slice mode, the slice id split on `-` (Definitions).

### 6.2 Output

**Text** (UTF-8, `\n`, ends with `\n`). The header is always printed:

```
asdd context: <slice|query> <argument> | budget <n> | size <s> estimated tokens[ | over budget]
degraded: Knowledge index <missing|stale> (<repo-relative file>, …)        ← one line per degraded source
degraded: Codegraph index <codegraph missing|not initialized>
vendored files left out: <n>
invalid scope path: slice <slice-id> feature <feature-id>                 ← one line per entry
spec side: <n> items[ (Knowledge index degraded: <state>)]
code side: <n> symbols[ (Codegraph index degraded: <state>)]
items: <kept> kept, <dropped> dropped
```

Items follow, one line each, in cut order: `[<verdict>] <id>` plus the fields that apply: ` score <0.000>`,
` (<label>, …)`, ` <kind> <name> <path>:<line>`, ` stale from <id>, …[ (+<m> more)]` (a `stale` item only, at most
5 ids; requirements 1.4.0 REQ-013), ` parents <id>, …`. An excerpt follows on its own lines, each indented
by four spaces. Then comes `dropped: <n> items (<type> <count>, …): <id> … <id>[ (+<m> more)]` with at most 20 ids
(or `dropped: 0 items`). The string "no prior art" is never printed.
An empty count line always names any degraded source next to it (REQ-009 AC4).

**JSON** (`--json`, one compact line + `\n`; keys in this order):
`{ "mode", "argument", "budget", "size": { "estimated_tokens", "over_budget" }, "degraded": [{ "source", "state",
"files" }], "vendored_left_out", "invalid_scope_paths": [{ "slice_id", "feature_id" }], "spec_side_count",
"code_side_count", "kept", "dropped_count", "dropped_by_type": { "<type>": <count> }, "items": [{ "id", "type", "verdict", "labels", "score", "parents",
"stale_from"?, "stale_from_count"?, "excerpt"?, "kind"?, "name"?, "location"? }], "dropped": [first ≤ 20 ids] }`
(`stale_from` holds at most 5 ids, REQ-013).

The size counts the exact bytes printed in the selected format (REQ-006 AC1). It is labeled only `estimated tokens` in
text and `estimated_tokens` in JSON, and is never read from or written to cost metrics (REQ-006 AC2).

### 6.3 Exit status and usage errors (pins AMB-006)

| Code | When |
|---|---|
| 0 | A Context pack was printed, degraded or not, over budget or not (REQ-007 AC4) |
| 2 | Usage error U1…U8. No Context pack on stdout. The message and the usage line go to stderr (REQ-007 AC3) |
| 1 | An unexpected internal error (an uncaught exception). Nothing goes to stdout. It is never used for a degraded source |
| 0 (help) | `-h`/`--help` prints the generated help (`runMain`/dispatcher). This is not a usage error |

| Id | Usage error (exit 2) | Raised by |
|---|---|---|
| U1 | Unknown option (`--foo`, `-x`) | `parseCommand` (`commands.mjs:158`) |
| U2 | `--budget` without a value (`asdd context x --budget`) | `parseCommand` (`:159-160`, "needs a value") |
| U3 | A value given to `--json` (`--json=yes`) | `parseCommand` (`:160`, "takes no value") |
| U4 | Missing argument (`asdd context`, or only flags) | `parseCommand` (`:170`, "missing <target>") |
| U5 | The argument is empty or only whitespace after joining (`asdd context ""`) | `context-pack.mjs` |
| U6 | `--budget` is not a positive integer: it must match `^[1-9][0-9]*$` and be ≤ `Number.MAX_SAFE_INTEGER`. So `0`, `-5`, `08`, `+5`, `1e3`, `5.0`, `abc`, and `''` are rejected | `context-pack.mjs` |
| U7 | `--budget` given more than once (counted in argv before any `--`, as `--budget` or `--budget=…`) | `context-pack.mjs` |
| U8 | A positional that starts with `-` without a `--` terminator. Subsumed by U1 in `parseArgs` strict mode. Listed so the Test agent has a case: `asdd context -- -x` is valid query mode | `parseCommand` |

All are thrown as `UsageError` (code 2), and the dispatcher maps that to exit 2 (`main.mjs:218-220`). There are no
extra positionals: the argument is variadic.

## 7. Security Design

- **Authentication/authorization:** none. This is a local read-only CLI over internal project metadata (data class
  Internal, `security-rules.md`).
- **No writes (REQ-012 AC1):**
  - The module imports no write API (`writeFileSync`, `mkdirSync`, `rmSync`, `appendFile`). A source test asserts this.
  - `openStore` runs SELECTs only (rollback journal, `knowledge-store-sqlite.mjs:32-34,146-175`), so no `-journal`
    file is created.
  - The four codegraph JSON calls left `.codegraph/` byte- and mtime-identical in a probe on this repository, with the
    daemon running. Without a daemon this is unverified (H-4).
- **No shell (REQ-012 AC2):** `execFile('codegraph', args, { cwd: root, shell: false, timeout: 10000, maxBuffer: 256 MiB,
  windowsHide: true })`. Every argv element is a literal or a query term. The argument never becomes a shell string
  (SEC-09).
- **No network (REQ-012 AC3):**
  - No `node:http(s)`/`net`/`fetch` import.
  - `embedQuery` (`knowledge-query.mjs:81`) is never reached (ADR-001).
  - codegraph runs local subcommands only. Its daemon socket is a local Unix socket, not a network connection.
- **Repo-relative paths (REQ-012 AC4):**
  - Printed paths come from `file:` ids, codegraph `filePath`, and `.harness/knowledge/<file>`. All are repo-relative
    with `/`.
  - `status --json` carries `projectPath`/`indexPath` (absolute) and `lastIndexed`. Only `initialized` and `nodeCount`
    are read from it, and nothing from it is printed.
  - Invalid (absolute or `..`) scope entries are never printed (REQ-002 AC3).
- **`.env*` (REQ-012 AC5, NFR ".env* is never opened"):**
  - A path whose basename starts with `.env` is never passed to `readFileSync`/`open`. This covers the vendored check,
    the excerpt, and `evidenceHash`. Existence is checked with `existsSync`, which does not open the file.
  - A Feature that covers such a file gets no stale decision (label `evidence unchecked`), because `evidenceHash` would
    read it.
  - `loadEnv` is never called (ADR-001, ADR-002).
- **Untrusted input (SEC-09):** the argument is used only as a lexical query, a registry key comparison, and codegraph
  argv elements. `--budget` is validated (U6).

## 8. Observability Design

The command is an agent-facing report. Its output is the observable, and REQ-010 forbids timestamps, durations, and pids
in it. It emits no telemetry event in this slice. Measuring adoption is the `context-pack-adoption` slice.

| Signal | Name | Emitted by | When | Payload |
|---|---|---|---|---|
| stdout header | `degraded:` lines / `degraded[]` | `renderPack` | A source is degraded | source, state, repo-relative files |
| stdout header | `size … estimated tokens`, `over budget` | `renderPack` | Every run | estimated tokens, the over-budget flag |
| stdout tail | `dropped:` / `dropped_by_type`, `dropped[]` | `renderPack` | Every run | the dropped summary (count, per type, first 20 ids in cut order), or `0 items` |
| stderr | `✗ <message>\nusage: …` | `runMain`/dispatcher | Usage error U1…U8 | message only (no pack) |
| exit status | 0 / 1 / 2 | `run` | Every run | §6.3 |

## 9. Non-Functional Design

**Performance (REQ-011, p95 ≤ 3.0 s for `asdd context context-pack`, warm).** Measured on this repository, 2026-11-27:

| Step | Cost (measured or derived) | Plan |
|---|---|---|
| Node start + `asdd` dispatch + imports | ~0.05 s (`asdd --version` 0.05 s) | — |
| `checkKnowledgeIndex` (`scanKnowledge` rescan + 3 JSONL compares) | 0.17–0.18 s warm (`sync-knowledge.mjs --check` includes Node start) | Runs in-process while the codegraph `status` child runs (ADR-002) |
| `codegraph status --json` | ~0.2 s | Started first, before the scan |
| `files --json`, `query --json -l 9045 ""` (5.8 MB), `context -f json --no-code -n 60` | 0.26 s / 0.22 s each | The three run concurrently after `status` |
| `openStore` + reads, one `git ls-files`, `evidenceHash` over the affected Features | tens of ms (in-memory filters over one listing) | One lister per run. Hashes only for Features in the pack and owners of needed files |
| Evaluate + fit + render | O(n log n) over precomputed lengths | One final render |

Expected wall time is ~0.7–1.0 s, about 3× under the 3.0 s target, with the `sync --check` rescan included as REQ-011
requires. The 10 s per-call codegraph timeout bounds the worst case and degrades instead of hanging.

**Context size (REQ-006/007):** the default budget is 8,000 estimated tokens. Excerpts are the chunk text, never whole
files (REQ-001 AC3). The JSON is compact, with no indentation.

**Determinism (REQ-010):**
- Every collection is sorted with the §3.5 comparator. Backend order (sqlite vs JSONL) and codegraph result order are
  never trusted.
- Lexical ties break by id before the top-25 cut.
- Scores are printed with `toFixed(3)`.
- JSON key order is fixed by construction.
- No `Date`, `performance.now`, `process.pid`, `hrtime`, absolute path, or `generated_at`/`lastIndexed` value is
  printed.
- `codegraph context -f json` gave byte-identical output on two runs (probe). REQ-010 compares runs on the same indexes.

**Reliability:** fail closed (§3.1, §3.4). A degraded source never produces `implemented` (codegraph) and never produces
"no prior art" (both).

## 10. Requirements Traceability

| Requirement | Component(s) | Notes |
|---|---|---|
| REQ-001 | `context-pack.mjs` (spec side, §3.3), `knowledge-store.mjs` `openStore`, `knowledge-query.mjs` `tokenize`/`lexicalScore` | Slice mode: all req/ac/spec chunks, score 0. Query mode: top 25 lexical. The excerpt is the chunk text |
| REQ-002 | `context-pack.mjs` (trace, §3.3), `scope-lib.mjs` `scopeFiles`/`fileLister`, `validators/paths.mjs` `normalizeScopePath` | `IMPLEMENTS_REQ`/`OWNS` edges. `invalid scope path` notice. One item with many parents. Dangling links ignored |
| REQ-003 | `context-pack.mjs` (code side), codegraph `files`/`query`/`context` JSON (ADR-003) | Symbol = kind not `file`/`import`. `not indexed`. Vendored first-line check and count |
| REQ-004 | `context-pack.mjs` `evaluateVerdicts` steps 1, 2, 4 (§3.4), `scope-lib.mjs` `evidenceHash` | `stale` for any slice status. `no evidence`. `gap` rules. `unspecified` |
| REQ-005 | `context-pack.mjs` `evaluateVerdicts` steps 2–6 (§3.4, ADR-004) | Roll-up only, two downward channels (AMB-005). `stale evidence` label (CON-004) |
| REQ-006 | `context-pack.mjs` `estimateTokens`, `renderPack` (§3.5, §6.2) | ceil(bytes/4) with the digit fixed point. The label `estimated tokens` only |
| REQ-007 | `context-pack.mjs` `run`, registry `context` entry, `commands.mjs` `parseCommand`/`UsageError` (§6.3) | Default 8000. U1…U8 → exit 2. A printed pack → exit 0 |
| REQ-008 | `context-pack.mjs` `fitBudget` (§3.5, ADR-005) | Sort key, largest prefix by linear scan, dropped summary, `0 items`, `over budget` |
| REQ-009 | `knowledge-check.mjs` `checkKnowledgeIndex` (ADR-002), `context-pack.mjs` codegraph adapter (§3.1), `evaluateVerdicts` step 2 | `missing`/`stale` + files. `codegraph missing` / `not initialized`. No "no prior art". `gap` + `degraded source` |
| REQ-010 | `context-pack.mjs` comparator + `renderPack` (§9 Determinism) | Byte-identical text and JSON. No times, durations, pids |
| REQ-011 | `context-pack.mjs` gather concurrency (§9), `knowledge-check.mjs` | Measured budget ~0.7–1.0 s vs 3.0 s, `sync --check` cost included |
| REQ-012 | `context-pack.mjs` (§7), `execFile` with `shell: false`, ADR-001/002 | No writes, no shell, no network, repo-relative paths, `.env*` never opened |

## 11. Architecture Decision Records (ADRs)

These are inline per the kit convention (`structure.md:56`: "decisions live in slice designs"), in the
`documentation-and-adrs` format.

### ADR-001: Read the Knowledge index through `openStore` and the lexical scorer, not `search`/`trace`/`slice`

**Status:** Accepted · **Date:** 2026-11-27

**Context:** REQ-001/002 need spec-side nodes, chunk excerpts, and two edge kinds. The query API wraps every call in
`withIndex` (`knowledge-query.mjs:104-115`), which calls `loadEnv(root)` and so reads `.env` and `.env.local`
(`env-loader.mjs:28-39`). `search` may embed the query over HTTP when chunks carry vectors (`:144`, `embedQuery` `:81`).
Decision drivers:
- D1 REQ-012 AC3/AC5 and the NFR ("`.env*` is never opened", no network).
- D2 REQ-010 (deterministic order; `search` breaks score ties by pool order, `:155-159`).
- D3 REQ-011 (one store open per run, not one per call).
- D4 Reuse, not a fork, of the scoring logic (REQ-001 AC2 "the score the Knowledge index search returns").

**Decision:** open the store once with `openStore(root)`. Read `chunksForSearch`, `nodesBySlice`, `nodeById`, and
`edgesIncident` directly. Score with the exported `tokenize` + `lexicalScore` (always lexical), and break ties by id.

**Alternatives Considered:**

| Option | D1 | D2 | D3 | D4 | Verdict |
|---|---|---|---|---|---|
| Call `search`/`trace`/`slice` | fails (`loadEnv`, possible embedding POST) | fails (tie order) | fails (one store open per call, BFS over all relations) | passes | Rejected |
| Spawn `asdd knowledge search --json` | fails (same code in a child) | fails | fails (+ Node start per call) | passes | Rejected |
| Add a `{ noEnv }` option to `withIndex` | passes | fails | partial | passes | Rejected: changes a vendored file (`tools/knowledge` closure) and keeps BFS |
| **`openStore` + `tokenize`/`lexicalScore`** | passes | passes | passes | passes (same function) | **Chosen** |

**Strongest argument against:** with embeddings configured, `asdd knowledge search` is semantic and `asdd context` is not,
so the two rank differently. This does not change the decision. This repository has 0 embedded chunks (capability
audit), and semantic search would need the network that REQ-012 forbids.

**Consequences:** the context pack duplicates about 20 lines of edge walking, which is simpler than BFS.
`knowledge-query.mjs` is unchanged, so no vendored copy changes. Lexical-only ranking is documented in the help text.

**Steering consulted:** `security-rules.md` (SEC-09), `domain-layer.project.md`, `knowledge.md`.

### ADR-002: Knowledge staleness through a shared in-process `checkKnowledgeIndex`

**Status:** Accepted · **Date:** 2026-11-27

**Context:** REQ-009 AC1 defines the degraded Knowledge index by `asdd knowledge sync --check`. That logic lives inside
`main()` of `sync-knowledge.mjs:178-196` and is not exported. The module calls `loadEnv()` at import (`:37`), and its
check costs ~0.17 s.
Decision drivers:
- D1 Same verdict as `sync --check` (REQ-009 AC1).
- D2 `.env*` is never opened (REQ-012 AC5 / NFR).
- D3 p95 ≤ 3 s including the rescan (REQ-011).
- D4 No vendored-copy churn.

**Decision:** move the check body, unchanged, into a new `cli/src/harness/knowledge-check.mjs`:
`checkKnowledgeIndex(root) → { state, files, counts }`. It imports `scanKnowledge`/`KNOWLEDGE_DIR` from
`knowledge-lib.mjs` and has its own `readJsonl`. `sync-knowledge.mjs --check` calls it and keeps its exact output and
exit codes. `asdd context` calls it in-process and never imports `sync-knowledge.mjs`.

**Alternatives Considered:**

| Option | D1 | D2 | D3 | D4 | Verdict |
|---|---|---|---|---|---|
| Spawn `asdd knowledge sync --check` | passes (literal) | fails (the child runs `loadEnv` at import) | partial (+ ~0.05 s Node start) | passes | Rejected |
| Import `sync-knowledge.mjs` | passes | fails (`loadEnv()` at import) | passes | passes | Rejected |
| Put the function in `knowledge-lib.mjs` | passes | passes | passes | fails (`knowledge-lib` is in the `tools/knowledge` closure, so every vendored copy changes) | Rejected |
| **New `knowledge-check.mjs`** | passes (same code, an equivalence test) | passes | passes | passes (not in any closure) | **Chosen** |

**Strongest argument against:** the Spec names the command, and an in-process function could drift from it. This does
not change the decision: the command itself calls the function, so they cannot drift, and a test asserts
`state === 'ok'` ⇔ `sync --check` exit 0 on the ok, missing, and stale fixtures.

**Consequences:** one small refactor of `sync-knowledge.mjs` with an output-equivalence test. The `--check` messages are
unchanged.

**Steering consulted:** `knowledge.md`, `domain-layer.project.md` (dependency layers), `security-rules.md`.

### ADR-003: Codegraph through four JSON subcommands, spawned with `execFile`, no shell

**Status:** Accepted · **Date:** 2026-11-27

**Context:** REQ-003 needs, per traced file, coverage, every symbol, and a symbol count, plus the symbols for the query
terms. Probes of codegraph 1.6.2 on this repository:
- `status --json` gives `initialized`, `nodeCount` (9045), absolute paths, and `lastIndexed`.
- `files --json` gives `path` and `nodeCount` for 529 files.
- `query --json -l 9045 ""` returns all 9045 nodes with `filePath`/`startLine`/`kind`/`name` (5.8 MB, 0.26 s).
- `context -f json --no-code -n 60 <terms…>` returns relevance-ranked `nodes` (0.22 s, byte-identical twice).
- `explore`/`node` are markdown only.

Decision drivers:
- D1 REQ-012 AC2 (argv array, no shell) and AC1 (read-only).
- D2 REQ-011 (bounded process count).
- D3 Machine-readable output only (capability: "read through codegraph JSON outputs").
- D4 Do not depend on codegraph's internal schema.

**Decision:**
1. `execFile('codegraph', ['status','--json'], { shell:false, cwd: root, timeout:10000, maxBuffer:256 MiB })`.
2. If initialized, run three calls concurrently:
   - `['files','--json']`;
   - `['query','--json','-l',String(nodeCount),'']`, the full symbol table, filtered in memory by `filePath`;
   - `['context','-f','json','--no-code','-n','60',...terms]`, the query-term symbols.
3. Error mapping as in §3.1. A contract test pins the empty-query full-dump behavior (dump length === `nodeCount`) on a
   fixture index.

**Alternatives Considered:**

| Option | D1 | D2 | D3 | D4 | Verdict |
|---|---|---|---|---|---|
| `node -f <file> --symbols-only` per traced file | passes | fails (one process per file, ~0.2 s each) | fails (markdown) | passes | Rejected |
| `query --json <term>` per term | passes | partial (one process per term) | passes | passes | Rejected: `context` takes all terms in one process |
| Read `.codegraph/codegraph.db` with `node:sqlite` | partial (WAL `-shm` access) | passes | passes | fails (internal schema) | Rejected |
| **status → files + query dump + context** | passes | passes (4 processes, 2 sequential rounds) | passes | passes (CLI JSON) | **Chosen** |

**Strongest argument against:** an empty `query` returning every node is not documented, and a codegraph upgrade could
change it. This does not change the decision. The contract test fails loudly, and the dump length is checked against
`status.nodeCount`: a short dump is handled as `not initialized` (fail closed), never as "0 symbols, so `gap`".

**Consequences:** the 5.8 MB parse costs ~50 ms. Vendored copies (339/529 files) arrive in the results and are filtered
by the first-line header. `-n 60` over-fetches so the filtering still leaves non-vendored symbols.

**Steering consulted:** `security-rules.md` (SEC-09), capability audit (codegraph rows), `skills.md` → `codegraph`.

### ADR-004: Contrast verdicts are one bottom-up pass with two named downward channels

**Status:** Accepted · **Date:** 2026-11-27

**Context:** validation AMB-005 (REQ-005 AC1 "more than one parent" read in both directions makes the definition
circular) and CON-004 (`gap` hides `stale`). The TL override (session 013) requires Design to pin both.
Decision drivers:
- D1 One verdict per item with one possible reading (REQ-005, testable).
- D2 BEH-04 `implemented` ("files exist, symbols present, not stale").
- D3 The stale signal stays visible (CON-004, BEH-04 "shown on the Feature and on each of its files").
- D4 Fail safe (a degraded source never yields `implemented`).

**Decision:** the §3.4 pass.
- `E(F)` comes from hashes only.
- `V(f)` takes the file's own rules plus channel 1 (`E(F)` = `stale` → files).
- `V(F)` and `V(R)` roll up.
- Channel 2 runs down from Requirement → AC/section and from file → symbol.
- A rolled-up verdict is never pushed down.
- The `stale evidence` label goes on a Feature and on its files when `stale` was overridden by `gap`.

**Alternatives Considered:**

| Option | D1 | D2 | D3 | D4 | Verdict |
|---|---|---|---|---|---|
| Fixed point over a parent graph in both directions | fails (circular, false `gap` on healthy files, RSK-002) | fails | passes | passes | Rejected |
| `stale` overrides `gap` on a Feature | passes | passes | passes | fails (changes the PO-approved order Q-S1/CON-001) | Rejected |
| `gap` hides `stale` with no label (validation option 2) | passes | passes | fails | passes | Rejected (TL chose the label) |
| **Bottom-up pass + 2 channels + `stale evidence` label** | passes | passes | passes | passes | **Chosen** |

**Strongest argument against:** channel 1 uses `E(F)` of every owner of a file, including Features outside the pack, so
a query-mode symbol can show `stale` from a Feature the pack does not list. This does not change the decision: REQ-005
AC5 requires the file's verdict "whether or not the file is itself a Pack item". The owner is named in the file item's
parents when the file is listed.

**Consequences:** the Test agent derives REQ-005 cases from §3.4, steps 1–6. The validation example (F, `a`, `b`) is a
required test.

**Steering consulted:** `quality-gates.phases.md`, `domain-model.md` § Context pack, `spec-validation-report.md` run 2.

### ADR-005: Budget fit by binary search over precomputed lengths, deterministic rendering

**Status:** Accepted · Amended by context-pack-query-hygiene ADR-001 (2026-12-05) · **Date:** 2026-11-27

**Context:** REQ-008 AC1 (requirements 1.5.1) asks to keep each item, visited in cut order, whose candidate output (the
items kept so far plus that item, every other item dropped, size and dropped summary included) fits. The size label
is self-referential (Definitions "Estimated tokens"). REQ-010 asks for byte identity.
Decision drivers:
- D1 Exact fit per the Definitions.
- D2 REQ-011 time.
- D3 REQ-010 determinism.

**Decision:** sort with the §3.5 comparator, precompute each item's line length and dropped-entry length, apply the
Fit rule of §3.5 as one incremental pass with a bounded dropped-summary state (`context-pack-query-hygiene` design
ADR-001), solve the size digits by fixed point, render once, and assert. Compact JSON. Text with `\n` only.

**Alternatives Considered:**

| Option | D1 | D2 | D3 | Verdict |
|---|---|---|---|---|
| Greedy append with a re-render per item | passes | fails (O(n²) bytes) | passes | Rejected |
| Fit on items only, ignoring the size and dropped list | fails (REQ-008 AC1 "complete output") | passes | passes | Rejected |
| `localeCompare` for ids | passes | passes | fails (locale-dependent; the Spec says UTF-16 code units) | Rejected |
| **Binary search + fixed point** | passes (monotone size in k) | passes | passes | **Chosen** |

**Strongest argument against:** a single large `gap` item early in the order blocks every later item, because the rule
is a prefix and not a knapsack. This does not change the decision: the PO accepted the prefix rule (F-1), and the dropped
ids stay requestable.

**Consequences:** monotonicity rests on "an item line is longer than its id in the dropped list". A unit test asserts it
for every item type.

**Amendment (2026-11-29, requirements 1.3.0):** the dropped part became a bounded summary (count, per-type counts,
first 20 ids). Its `(+m more)` tail disappears once 20 or fewer items are dropped, which can shrink the output by more
than one item line adds, so the binary search is replaced by a linear scan of every k over the same precomputed lengths
(still O(n), D2 unaffected). Over budget now means no k fits.

**Steering consulted:** `quality-gates.phases.md`, requirements Definitions.

### ADR-006: One harness script `cli/src/harness/context-pack.mjs`, not vendored, no MCP tool

**Status:** Accepted · **Date:** 2026-11-27

**Context:** where the command lives, and whether `tools/knowledge` needs a copy.
Decision drivers:
- D1 Harness layer depends only on itself (`domain-layer.project.md`, dependency layers).
- D2 No MCP tool (capability Q8, Out of Scope).
- D3 Same wiring as the other harness commands (registry `script` + `run(argv)`, `main.mjs:121-131`).
- D4 No vendored churn.

**Decision:** a new `cli/src/harness/context-pack.mjs` with `export async function run(argv)` and
`await runMain(import.meta.url, run)`, registered as `commands.harness.context`. It is not added to `VENDORED`.
`tools/knowledge` keeps its closure and gets no copy, because no MCP tool calls it.

**Alternatives Considered:**

| Option | D1 | D2 | D3 | D4 | Verdict |
|---|---|---|---|---|---|
| `asdd knowledge context` subcommand in `knowledge-query.mjs` | passes | passes | passes | fails (grows a vendored file) | Rejected |
| Put the code in `cli/src/kit/` | fails (kit tooling is not the harness command layer) | passes | fails | passes | Rejected |
| Vendor it into `tools/knowledge` for a later MCP tool | passes | fails (Q8) | passes | fails | Rejected |
| **`cli/src/harness/context-pack.mjs`, not vendored** | passes | passes | passes | passes | **Chosen** |

**Strongest argument against:** a future MCP tool would need a vendored copy. This does not change the decision: Q8
puts the MCP tool out of scope. Adding `context-pack.mjs` to `VENDORED` later is a one-line change, because the module
only imports `cli/src/harness` siblings.

**Consequences:** `asdd --help`, `asdd context --help`, and completion come from the registry. The overview line is
generated.

**Steering consulted:** `domain-layer.project.md`, `structure.md`, `controls.md`.

---

## Handoffs to Task Planning (not concerns)

- **H-1** `knowledge-check.mjs` extraction first, with the `sync --check` output-equivalence test (ADR-002). Then the
  rest of `context-pack.mjs`.
- **H-2** Test seams: `buildContextPack(root, opts, { runCodegraph, checkKnowledge })` ports. Fixtures:
  - codegraph missing (`ENOENT`), `initialized:false`, and a short dump;
  - Knowledge missing and stale;
  - an absolute and a `..` scope path;
  - a vendored file;
  - a `.env` scope entry;
  - the AMB-005 F/`a`/`b` example;
  - the CON-004 stale + gap case.
- **H-3** REQ-011 measurement: 1 warm-up run plus 10 timed runs of `asdd context context-pack`, nearest-rank p95.
- **H-4** Verify read-only with the codegraph daemon stopped, on a temp fixture repo, not the user's daemon. If the
  codegraph CLI auto-starts a daemon (`.codegraph/daemon.pid|log|sock`), find a flag or environment variable that
  disables it, or escalate under REQ-012 AC1.
- **H-5** Registry: add `commands.harness.context` and check the generated help, completion, and any registry-derived
  docs or tests (`npm test`).

## Changelog

### 1.1.0 (2026-12-05)

**Author:** asdd-implementation-agent (sub-agent impl-w5-task-011)
**Model/Tool:** claude-opus-5-5

Documentation only, under the open `context-pack` amendment `amendments/2026-12-05T00-34-58-856Z.md` (requirements
1.5.1). TRC-001 (TL OQ-1): §3.5 replaces the longest-prefix cut (a linear scan for the largest prefix length that fits)
with the Fit rule of `context-pack-query-hygiene` design ADR-001; ADR-005 Context and Decision point to it
and its status reads "Amended by context-pack-query-hygiene ADR-001 (2026-12-05)". TL Q-2 (eencinas, 2026-12-05): one
§3.5 sentence on the query-mode Report item ranking (`context-pack-query-hygiene` design ADR-002). Header: Requirements
version 1.5.1, Last updated 2026-12-05.
