# Tasks: context-pack-adoption — boot step, `context_refs` sensor, Run attribution, boot-context measurement

**Author:** asdd-task-planning-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent; `codegraph explore` unavailable as MCP, shell grep/sed on the
working tree, `node cli/bin/asdd.mjs knowledge search|trace`, `kit self --check`, a scratch generator that emits these
waves and the tracker from one task table and rejects same-wave scope overlaps and same/later-wave dependencies)

Tasks version: 1.0.0
Design version: 1.0.0 (READY, Design Gate PASS session 016)
Requirements version: 1.3.1 (READY)
Scope: context-pack-adoption (CAP-002 BEH-01..06)
Status: READY
Last updated: 2026-12-03
Task planning confidence score: 0.86

## TL decisions recorded (eencinas, 2026-12-03, "ok" to the main session's summary)

- **Q-D1 accepted:** TEL-6 rule 2 (the single `in_progress` slice) is dropped for Usage spans and Verify-on-Stop hook
  spans; before a Run's first append only rule 1 (`HARNESS_SLICE_ID`) applies, else null (ADR-003). Planned in TASK-011.
- **Q-D2 accepted:** a later `override` session of the same slice and phase carrying valid `context_refs` clears a
  `fail`-severity CTX-REFS finding (ADR-004). Planned in TASK-017.
- **Q-D3 open (Spec agent):** folding the AMB-011 and CON-004 readings into requirements 1.3.2. Tasks follow the readings
  pinned in `design.md` (query-mode fallback states the cause in the output, TASK-029; null after the first append only
  for F1-F6, AC8 fixture expects 100% for determinable runs, TASK-002/TASK-019).

## TL answers to the task-planning questions (eencinas, 2026-12-03, "si"; recorded by asdd-implementation-agent)

- **TQ-1 yes:** TASK-031 depends on the REQ-001 tasks (TASK-030 chain), as planned.
- **TQ-2 yes:** REQ-004 AC8 "with and without the validator" is measured as the validator's in-process added time
  (TASK-020); no env switch in `check-invariants.mjs`.
- **TQ-3 yes:** if `cli/agents/asdd-discovery-agent.md` would exceed the 20,000-byte agents-lint cap (A-019), stop and
  escalate to Design for a shared boot-step text location; do not trim other profile content to make room.
- **TQ-4 yes:** `drift.context_refs` stays unset in this repo (default warn); TASK-025 sets only
  `drift.context_refs_cutover`.
- **TL/PO decisions 2026-12-03 (eencinas, "si"):** TASK-025 option (a), the `context_refs` session attribute is documented in `cli/steering/knowledge.md` (manifest.md is always-loaded and at the kit-hygiene REQ-013 cap); scope widenings accepted (TASK-016 + `cli/test/registry.test.mjs`, TASK-002 + `cli/src/harness/telemetry-observe.test.mjs`); TASK-015 stays stopped for the user; TASK-031 waits for a commit.
- **Coordinator constraint (main session, 2026-12-03):** TASK-015 edits this repo's `.claude/settings.json` and runs
  only after the user's explicit approval; no other task may edit `.claude/settings.json` (the `asdd install` re-render in
  TASK-007/TASK-025/TASK-030 is checked byte-identical for that file). No task touches `cli/src/harness/context-pack.mjs`
  or its test (concurrent `context-pack` amendment).

## Planning constraints applied

- **H-1:** REQ-001 tasks (TASK-026..TASK-031 chain) start only after slice `context-pack-stale-owner` is DONE. Status 2026-12-03: that slice is DONE (manifest `status: DONE`, phase knowledge; channel-1 `stale` owners printed as `stale from …` / `stale_from`), so the gate command already exits 0. The tracker
  cannot express a cross-slice `depends_on` (`validators/features.mjs:113-114` fails on unknown ids), so each of those
  features carries a `notes` line and a first verification command that exits 1 until that slice's manifest says
  `DONE`. REQ-002..REQ-006 tasks have no path to that dependency. No task here writes `cli/src/harness/context-pack.mjs`
  or `cli/src/harness/context-pack.test.mjs` (the prerequisite slice's scope).
- **H-2:** each `cost-lib.mjs` change runs `asdd kit vendor` in the same task (TASK-005, TASK-010), copy
  `tools/knowledge/src/harness/cost-lib.mjs` in scope, `kit vendor --check` in verification. `telemetry-lib.mjs`
  (vendored to three tools) stays unchanged (`git diff --exit-code` in TASK-005/TASK-014); `verify-on-stop.mjs`,
  `check-invariants.mjs`, `validators/*` and the new `run-attribution.mjs` are not vendored (`cli/src/kit/vendor.mjs:21-25`).
- **H-3:** fixtures in TASK-002; SubagentStop payload contract test in TASK-018; AC8 fixture measurement in TASK-019.
- **H-4:** installer SubagentStop recipe, `cli/test/install.sh` assertion and this repo's `.claude/settings.json` in
  TASK-015, after the usage-only SubagentStop path exists (TASK-018).
- **H-5:** `drift.context_refs_cutover` set in this repo's `.harness/config/project.json` in TASK-025 (the REQ-003 ship
  task), after the validator is complete (TASK-017).
- **H-6:** `measurement.md` is in TASK-031's `scope_paths` (Implementation writes it); QA runs only
  `asdd kit measure-boot --check`.
- **H-7:** validator timing in TASK-020 (1 warm-up + 10 runs, nearest-rank p95).
- **New tests in `package.json` `scripts.test`** (TASK-001): `cli/src/harness/run-attribution.test.mjs`,
  `cli/src/harness/validators/context-refs.test.mjs`, `cli/src/harness/measure-boot-context.test.mjs`,
  `cli/test/context-pack-adoption-guidance.test.mjs`. Existing files extended: `cli/src/harness/cost-lib.test.mjs`,
  `cli/src/harness/verify-on-stop.test.mjs`, `cli/test/install.sh` (already in `npm test`).
- **Copies:** profile and steering sources are edited under `cli/`; the copies (`.agents/agents/`, `.harness/steering/`,
  `.claude/agents/`) are written only by `asdd kit self` + `asdd install . --runtime claude` in the sync tasks
  (TASK-007, TASK-025, TASK-030), each the only copy-writing task of its wave.

---

## Execution Waves

Nine waves, mapped to the four standard categories (Foundation W1; Persistence and core logic W2-W3; Application and
interface W4-W5; Cross-cutting and polish W6-W9). Same-file work (cost-lib, run-attribution, the validator,
verify-on-stop, measure-boot, the profiles) is split into atomic tasks chained across waves; tasks inside one wave have
disjoint `scope_paths` and run in parallel. Waves 7-9 hold REQ-001 and wait for `context-pack-stale-owner`; TASK-015 and
TASK-020 in wave 7 do not.

### Wave 1: Foundation (tests registered, fixtures, config schema)

- [x] TASK-001: Register the four new test files in package.json scripts.test <!-- confidence 0.88; uncertainty: None beyond the verification evidence in the tracker -->
  - **Type:** test
  - **File(s):** `package.json`, `cli/src/harness/run-attribution.test.mjs`, `cli/src/harness/validators/context-refs.test.mjs`, `cli/src/harness/measure-boot-context.test.mjs`, `cli/test/context-pack-adoption-guidance.test.mjs`
  - **Writable scope:** exactly the tracker `scope_paths` of TASK-001 (5 paths)
  - **Description:** Create the four new test files, each holding only `test.todo` placeholders named `context-pack-adoption TASK-0NN` for the tasks that later fill them (TASK-004/009/013/017/020 in cli/src/harness/validators/context-refs.test.mjs; TASK-006/011/019 in cli/src/harness/run-attribution.test.mjs; TASK-008/012/016 in cli/src/harness/measure-boot-context.test.mjs; TASK-007/025/030 in cli/test/context-pack-adoption-guidance.test.mjs). Append `cli/src/harness/run-attribution.test.mjs cli/src/harness/validators/context-refs.test.mjs cli/src/harness/measure-boot-context.test.mjs cli/test/context-pack-adoption-guidance.test.mjs` to the end of the `node --test` list in `package.json` `scripts.test` (after `cli/src/harness/context-pack.test.mjs`). No other key of `package.json` changes. Exceeds the 3-file limit on purpose: the files are placeholders only and one owner of `package.json` avoids four serialized edits.
  - **Depends on:** none
  - **Acceptance:** `scripts.test` names all four files and `node --test` over the four files exits 0 (todo only).
  - **Requirement(s):** REQ-001, REQ-002, REQ-003, REQ-004, REQ-005, REQ-006
  - **Verification:** `node -e "const s=require('./package.json').scripts.test;const f=['cli/src/harness/run-attribution.test.mjs','cli/src/harness/validators/context-refs.test.mjs','cli/src/harness/measure-boot-context.test.mjs','cli/test/context-pack-adoption-guidance.test.mjs'];process.exit(f.every(x=>s.includes(x))?0:1)"` ; `node --test cli/src/harness/run-attribution.test.mjs cli/src/harness/validators/context-refs.test.mjs cli/src/harness/measure-boot-context.test.mjs cli/test/context-pack-adoption-guidance.test.mjs`
  - **Sub-Agent Context:** package.json is also in the scope of the stale in_progress feature kit-playbook TASK-002 (slice DONE): edit only scripts.test. Do not touch existing test files.

- [x] TASK-002: Fixture set for SubagentStop payload, Run attribution transcripts and the AC8 measurement (H-3) <!-- confidence 0.88; uncertainty: F1/F2/F4/F6 exist only as README text (generated by tests); scope widened by telemetry-observe.test.mjs -->
  - **Type:** test
  - **File(s):** `cli/test/fixtures/telemetry/claude/subagentstop-2.1.283.json`, `cli/test/fixtures/run-attribution`
  - **Writable scope:** exactly the tracker `scope_paths` of TASK-002 (2 paths)
  - **Description:** Record the Claude Code 2.1.283 `SubagentStop` payload shape (design "Verified current behavior": `session_id`, `transcript_path`, `cwd`, `hook_event_name:"SubagentStop"`, `stop_hook_active`, `agent_id`, `agent_transcript_path`, `agent_type`, `last_assistant_message`) with placeholder paths. Under `cli/test/fixtures/run-attribution/` create a mini root (`root/.harness/state/slices/<a|b|closed>/manifest.json` and `sessions/*.json`) and `.jsonl` transcripts, one per case: Write append, Bash heredoc append, `cat` read of an existing session (not counted), two-slice append (F5), foreign absolute prefix (ignored), off-enum phase (F3), sub-agent sidechain transcript (`isSidechain:true`, parent `sessionId`), no append (not-bound). The >64 MiB case (F1) is generated by the test at run time, never committed. `README.md` lists each case, its expected `{slice_id, phase, outcome}`, and the AC8 hand-computed share: 100% of determinable post-append spans plus one null span per failure outcome F1-F6.
  - **Depends on:** none
  - **Acceptance:** Every `.json`/`.jsonl` file under the fixture paths parses, and README.md names an expected outcome for each of the 8 transcript cases plus the AC8 share.
  - **Requirement(s):** REQ-005
  - **Verification:** `node -e "const fs=require('fs'),p=require('path');const w=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?w(p.join(d,e.name)):[p.join(d,e.name)]);for(const f of [...w('cli/test/fixtures/run-attribution'),'cli/test/fixtures/telemetry/claude/subagentstop-2.1.283.json']){if(f.endsWith('.json'))JSON.parse(fs.readFileSync(f,'utf8'));if(f.endsWith('.jsonl'))fs.readFileSync(f,'utf8').split('\n').filter(Boolean).forEach(l=>JSON.parse(l))}"` ; `node -e "const s=require('fs').readFileSync('cli/test/fixtures/run-attribution/README.md','utf8');process.exit(['bound','not-bound','F1','F3','F5','AC8'].every(k=>s.includes(k))?0:1)"`
  - **Sub-Agent Context:** Data only, no code. Timestamps in session files must appear verbatim in the Write/heredoc tool input of the matching transcript (design 3.3 step 2). No real transcript content, prompt text or absolute user paths (TEL-1, CPA-1).

- [x] TASK-003: Add drift.context_refs and drift.context_refs_cutover to both project.schema.json copies <!-- confidence 0.88; uncertainty: None beyond the verification evidence in the tracker -->
  - **Type:** config
  - **File(s):** `cli/scaffold/config/project.schema.json`, `.harness/config/project.schema.json`
  - **Writable scope:** exactly the tracker `scope_paths` of TASK-003 (2 paths)
  - **Description:** Under `drift.properties` add `context_refs` (`enum: ["info","warn","fail"]`, description: severity of CTX-REFS, default warn) and `context_refs_cutover` (`type: string`, `format: date-time`, description: sessions at or after it are checked; absent = no per-session finding). Edit the scaffold source, then copy it byte-for-byte to `.harness/config/project.schema.json` with `cp` (do not run `asdd kit self` here).
  - **Depends on:** none
  - **Acceptance:** Both schema copies are byte-identical and declare both keys with the stated enum and format.
  - **Requirement(s):** REQ-004
  - **Verification:** `cmp cli/scaffold/config/project.schema.json .harness/config/project.schema.json` ; `node -e "const d=require('./cli/scaffold/config/project.schema.json').properties.drift.properties;process.exit(JSON.stringify(d.context_refs.enum)==='[\"info\",\"warn\",\"fail\"]'&&d.context_refs_cutover.format==='date-time'?0:1)"` ; `node cli/bin/asdd.mjs check-config`
  - **Sub-Agent Context:** No validator code here (TASK-009). Existing keys drift.contract and drift.intent_evidence stay unchanged.

### Wave 2: Core logic, first pass (check info channel, cost-lib Run key, Run attribution evidence, knowledge steering, before-set resolver)

- [x] TASK-004: Add an info channel to check-invariants <!-- confidence 0.88; uncertainty: None beyond the verification evidence in the tracker -->
  - **Type:** service
  - **File(s):** `cli/src/harness/check-invariants.mjs`, `cli/src/harness/validators/context-refs.test.mjs`
  - **Writable scope:** exactly the tracker `scope_paths` of TASK-004 (2 paths)
  - **Description:** Add an `info(msg)` function next to `fail`/`warn` in `check-invariants.mjs` and pass it in the validator context (`{ root, fail, warn, info }`). INFO lines print as `INFO  <msg>` after the WARN lines, never change the exit code, and are never counted as a learning signal (they are not added to the warnings or failures arrays). The `--slice` sweep filters INFO lines like WARN lines.
  - **Depends on:** TASK-001
  - **Acceptance:** A test validator that only calls `info` makes `asdd check` print one `INFO  ` line and exit 0.
  - **Requirement(s):** REQ-004
  - **Verification:** `node --test --test-name-pattern="context-pack-adoption TASK-004" cli/src/harness/validators/context-refs.test.mjs` ; `node cli/bin/asdd.mjs check`
  - **Sub-Agent Context:** Test by spawning check-invariants on a temp root with an injected validator or by exporting the reporter; do not register the context-refs validator yet (TASK-009).

- [x] TASK-005: cost-lib: agent_id in the usage attribute and per-Run delta key, re-vendored <!-- confidence 0.88; uncertainty: None beyond the verification evidence in the tracker -->
  - **Type:** service
  - **File(s):** `cli/src/harness/cost-lib.mjs`, `cli/src/harness/cost-lib.test.mjs`, `tools/knowledge/src/harness/cost-lib.mjs`
  - **Writable scope:** exactly the tracker `scope_paths` of TASK-005 (3 paths)
  - **Description:** `usageAttribute(usage, sessionId, agentId)` adds `agent_id` (opaque id string, never a path) only when `agentId` is a non-empty string. `costFromSpans` keys cumulative deltas by `session_id + '#' + (agent_id ?? '')` instead of `session_id`, so a sub-agent snapshot that shares the parent `session_id` does not trigger the decrease-means-reset rule (design 3.4, ADR-006). Then run `node cli/bin/asdd.mjs kit vendor` to refresh `tools/knowledge/src/harness/cost-lib.mjs` (H-2).
  - **Depends on:** none
  - **Acceptance:** A span stream interleaving a parent and a sub-agent snapshot with the same session_id yields per-Run deltas that sum to parent + sub-agent usage with no double count.
  - **Requirement(s):** REQ-005
  - **Verification:** `node --test --test-name-pattern="context-pack-adoption TASK-005" cli/src/harness/cost-lib.test.mjs` ; `node --test cli/src/harness/cost-lib.test.mjs` ; `node cli/bin/asdd.mjs kit vendor --check` ; `git diff --exit-code -- cli/src/harness/telemetry-lib.mjs`
  - **Sub-Agent Context:** Tests named "context-pack-adoption TASK-005" in cli/src/harness/cost-lib.test.mjs. telemetry-lib.mjs stays unchanged (no churn in three tools). readUsageSpans window is TASK-010, not here.

- [x] TASK-006: run-attribution: own-append evidence confirmed on disk decides bound, not-bound or F5 <!-- confidence 0.88; uncertainty: None beyond the verification evidence in the tracker -->
  - **Type:** service
  - **File(s):** `cli/src/harness/run-attribution.mjs`, `cli/src/harness/run-attribution.test.mjs`
  - **Writable scope:** exactly the tracker `scope_paths` of TASK-006 (2 paths)
  - **Description:** New module exporting `attributeRun({ root, transcriptText, env })` → `{ slice_id, phase, outcome }`. Implement design 3.3 steps 1-3 exactly: prefilter lines containing `.harness/state/slices/`; for `type: assistant` `tool_use` blocks of Write/Edit/MultiEdit/Bash take the tool input text and match the design regex; an absolute prefix must equal `root`; confirm the file exists, parses, `slice_id` matches and its `timestamp` appears verbatim in the same input; one confirmed slice → `bound` with `phase` from the confirmed session with the latest `timestamp`; zero → `not-bound` (slice/phase null for now); more than one → `F5` null.
  - **Depends on:** TASK-001, TASK-002
  - **Acceptance:** On the TASK-002 transcripts Write, heredoc, cat-read, two-slice, foreign-prefix, sub-agent and no-append, attributeRun returns exactly the README expectation.
  - **Requirement(s):** REQ-005
  - **Verification:** `node --test --test-name-pattern="context-pack-adoption TASK-006" cli/src/harness/run-attribution.test.mjs`
  - **Sub-Agent Context:** Pure policy module (domain-layer.project.md): no span emission, no imports of telemetry-lib. Never returns the path or tool input (TEL-1). Rule 1 fallback and F1-F4/F6 come in TASK-011.

- [x] TASK-007: Knowledge steering: one boot rule, KNO-07 by sync --check, slice bundle wording <!-- confidence 0.88; uncertainty: None beyond the verification evidence in the tracker -->
  - **Type:** config
  - **File(s):** `cli/steering/knowledge.md`, `cli/agents/asdd-spec-agent.md`, `cli/agents/asdd-implementation-agent.md`, `cli/test/context-pack-adoption-guidance.test.mjs`, and 5 synced copies (see tracker scope_paths)
  - **Writable scope:** exactly the tracker `scope_paths` of TASK-007 (9 paths)
  - **Description:** In `cli/steering/knowledge.md` add exactly one rule covering the Knowledge index and codegraph that names `asdd context` as the first call; reword KNO-07 to "stale when `asdd knowledge sync --check` fails" with no `generated_at`; replace "context pack" for the `asdd knowledge slice` output with "slice bundle" in the Queries row (line 27) and KNO-03 (line 41). Same wording fix in `asdd-spec-agent.md:85` and `asdd-implementation-agent.md:72,92`. Then run `node cli/bin/asdd.mjs kit self` and `node cli/bin/asdd.mjs install . --runtime claude --no-interactive` so the copies match.
  - **Depends on:** TASK-001
  - **Acceptance:** The guidance test asserts REQ-002 AC1-AC4: one rule naming asdd context, KNO-07 without generated_at, no "context pack" for the slice output in the three sources, copies identical.
  - **Requirement(s):** REQ-002
  - **Verification:** `node --test --test-name-pattern="context-pack-adoption TASK-007" cli/test/context-pack-adoption-guidance.test.mjs` ; `node cli/bin/asdd.mjs kit self --check` ; `node cli/bin/asdd.mjs kit agents-lint --only asdd-spec-agent,asdd-implementation-agent`
  - **Sub-Agent Context:** Only the three named source files change by hand; the copies are written by kit self and the install render. No other wave-2 task runs kit self. Keep profile sizes under the agents-lint 20000-byte cap (A-019).

- [x] TASK-008: measure-boot-context: before-set resolver per Appendix A from the pinned profiles <!-- confidence 0.82; uncertainty: Appendix A table used as source (readings A1-A7); before set reads steering/slices from the working tree; RED was a missing-module failure -->
  - **Type:** service
  - **File(s):** `cli/src/harness/measure-boot-context.mjs`, `cli/src/harness/measure-boot-context.test.mjs`
  - **Writable scope:** exactly the tracker `scope_paths` of TASK-008 (2 paths)
  - **Description:** New kit-only script exporting `resolveBeforeSet(root, sliceId, profile)` → sorted unique repo-relative file list, applying Appendix A rules 1-9 to the profile text read with `git show 6783123:cli/agents/<profile>.md` (rule 1 pinned; never the working-tree profile). Rule 3: directory = its direct `.md` files; rule 5: steering with `inclusion: always` or the phase in `tags`; rule 6: bindings through `project.json` `bindings`; rule 7 exclusions; conditional rows only when the file exists.
  - **Depends on:** TASK-001
  - **Acceptance:** For one baseline slice and the qa and lite profiles the resolved list equals a hand-written expected list in the test.
  - **Requirement(s):** REQ-006
  - **Verification:** `node --test --test-name-pattern="context-pack-adoption TASK-008" cli/src/harness/measure-boot-context.test.mjs`
  - **Sub-Agent Context:** Baseline slice ids come from requirements.md (8 baseline slices recorded in 1.1.0); take them from there into a constant. git missing → throw an error carrying exit code 2 (design 3.5). No file writes in this task.

### Wave 3: Core logic, second pass (validator core, 64 MiB window, attribution fallbacks, after set, REQ-003 profile text)

- [x] TASK-009: context-refs validator: config, cutover, scope and missing context_refs findings, registered in asdd check <!-- confidence 0.88; uncertainty: None beyond the verification evidence in the tracker -->
  - **Type:** service
  - **File(s):** `cli/src/harness/validators/context-refs.mjs`, `cli/src/harness/check-invariants.mjs`, `cli/src/harness/validators/context-refs.test.mjs`
  - **Writable scope:** exactly the tracker `scope_paths` of TASK-009 (3 paths)
  - **Description:** New validator `validate({ root, fail, warn, info })` per design 3.2 steps 1-4 (first bullet) and 6: severity from `drift.context_refs` (absent → warn; invalid → warn plus one WARN `CTX-REFS config: invalid drift.context_refs "<v>"`); cutover absent → no per-session finding, unparsable → one WARN naming it; only `in_progress` slices; each `phase_completed` session with `Date.parse(timestamp) >= cutover` and `context_refs` absent, non-array or empty → one finding `CTX-REFS slice "<id>" <session file>: no context_refs` on the configured channel. Register it in `check-invariants.mjs` next to intent-evidence.
  - **Depends on:** TASK-003, TASK-004
  - **Acceptance:** Temp-root tests show one finding per in-scope session at the configured channel and none for closed slices, pre-cutover sessions, or a missing cutover.
  - **Requirement(s):** REQ-004
  - **Verification:** `node --test --test-name-pattern="context-pack-adoption TASK-009" cli/src/harness/validators/context-refs.test.mjs` ; `node cli/bin/asdd.mjs check`
  - **Sub-Agent Context:** Synchronous, like the other validators. Never echo session content (CPA-1). Id prefix and index resolution is TASK-013; the override waiver is TASK-017.

- [x] TASK-010: cost-lib: 64 MiB chunked usage scan with a "usage":{ prefilter, re-vendored <!-- confidence 0.86; uncertainty: non-usage lines yield {runtime} via regex (unknown-runtime reporting kept); one older fixture line gained runtime -->
  - **Type:** service
  - **File(s):** `cli/src/harness/cost-lib.mjs`, `cli/src/harness/cost-lib.test.mjs`, `tools/knowledge/src/harness/cost-lib.mjs`
  - **Writable scope:** exactly the tracker `scope_paths` of TASK-010 (3 paths)
  - **Description:** Replace `MAX_SPAN_BYTES` (1 MiB) in `readUsageSpans` by `MAX_USAGE_SCAN_BYTES = 64 * 1024 * 1024`, read the tail of `spans.jsonl` in 1 MiB chunks, skip lines without the substring `"usage":{` before `JSON.parse`, drop the first partial line of the window. Then run `node cli/bin/asdd.mjs kit vendor` (H-2).
  - **Depends on:** TASK-005
  - **Acceptance:** A synthetic spans file whose usage spans sit 5 MiB before the end is counted in full, and a span beyond 64 MiB from the end is not.
  - **Requirement(s):** REQ-005, REQ-006
  - **Verification:** `node --test --test-name-pattern="context-pack-adoption TASK-010" cli/src/harness/cost-lib.test.mjs` ; `node --test cli/src/harness/cost-lib.test.mjs` ; `node cli/bin/asdd.mjs kit vendor --check` ; `node cli/bin/asdd.mjs status --metrics --json`
  - **Sub-Agent Context:** Tests named "context-pack-adoption TASK-010" in cli/src/harness/cost-lib.test.mjs; build the synthetic file in os.tmpdir() at test time. Keep the existing per-line cap and transcript limits unchanged.

- [x] TASK-011: run-attribution: rule-1-only fallback before the first append and failure outcomes F1-F6 <!-- confidence 0.88; uncertainty: None beyond the verification evidence in the tracker -->
  - **Type:** service
  - **File(s):** `cli/src/harness/run-attribution.mjs`, `cli/src/harness/run-attribution.test.mjs`
  - **Writable scope:** exactly the tracker `scope_paths` of TASK-011 (2 paths)
  - **Description:** Design 3.3 steps 4-5: `not-bound` → `HARNESS_SLICE_ID` names an existing slice → that slice and its manifest phase, else null; TEL-6 rule 2 (single in_progress slice) is never used (ADR-003, TL Q-D1). Failure outcomes return null slice/phase with the code: F1 transcript missing, not `.jsonl` or over 64 MiB; F2 unreadable; F3 confirmed file with an off-enum `phase`; F4 any exception (attributeRun never throws); F5 as TASK-006; F6 no transcript (non-usage-exposing host) → rule 1 or null with outcome `env` when rule 1 applied.
  - **Depends on:** TASK-006
  - **Acceptance:** With exactly one in_progress slice and no HARNESS_SLICE_ID, a no-append transcript returns null; each F-case returns its code and null.
  - **Requirement(s):** REQ-005
  - **Verification:** `node --test --test-name-pattern="context-pack-adoption TASK-011" cli/src/harness/run-attribution.test.mjs` ; `node --test cli/src/harness/run-attribution.test.mjs`
  - **Sub-Agent Context:** Accept a transcript path or text input as design 3.3 states; the 64 MiB check reuses the cost-lib transcript limit constant semantics without importing new vendored code into tools/.

- [x] TASK-012: measure-boot-context: after set, token estimate and write mode <!-- confidence 0.84; uncertainty: Domain keeps domain-model.md as write target (B1); missing mandatory files listed, not fatal (B2); scratch run 19.4% reduction, 22 of 88 pairs after>before -->
  - **Type:** service
  - **File(s):** `cli/src/harness/measure-boot-context.mjs`, `cli/src/harness/measure-boot-context.test.mjs`
  - **Writable scope:** exactly the tracker `scope_paths` of TASK-012 (2 paths)
  - **Description:** After set per (baseline slice x 11 slice-mode profile) = stdout bytes of `node cli/bin/asdd.mjs context <slice> --budget 8000` + the kept reads (phase input, write target, gate input and every before-set file that is not a reference read; Spec, Validation, Design keep `domain-model.md`). Tokens = ceil(UTF-8 bytes / 4) per file, summed per pair. Default mode writes `measurement.md` to a path argument (default `.harness/specs/context-pack-adoption/measurement.md`) with per-pair lists and tokens, before/after sums, actual reduction, profiles whose after exceeds before, `git rev-parse HEAD`, the pre-adoption snapshot from the discovery gate, current `cost.by_phase` labelled "reported, not gated", and the 64 MiB window limit. `asdd context` exit != 0 or missing slice → exit 2, no partial file.
  - **Depends on:** TASK-008
  - **Acceptance:** On a temp output path the tool writes a report with 88 pairs, both sums and the "reported, not gated" label; a forced context failure exits 2 and writes nothing.
  - **Requirement(s):** REQ-006
  - **Verification:** `node --test --test-name-pattern="context-pack-adoption TASK-012" cli/src/harness/measure-boot-context.test.mjs`
  - **Sub-Agent Context:** Tests write only to os.tmpdir(); never write the real measurement.md here (TASK-031).

- [x] TASK-022: Profiles discovery, spec, validation, domain: write context_refs on phase_completed (REQ-003 text) <!-- confidence 0.88; uncertainty: None beyond the verification evidence in the tracker -->
  - **Type:** config
  - **File(s):** `cli/agents/asdd-discovery-agent.md`, `cli/agents/asdd-spec-agent.md`, `cli/agents/asdd-validation-agent.md`, `cli/agents/asdd-domain-agent.md`
  - **Writable scope:** exactly the tracker `scope_paths` of TASK-022 (4 paths)
  - **Description:** In each listed profile's session-writing instruction add the design 3.1 step 5 rule: the `phase_completed` session carries `context_refs`, a non-empty array of the `req:`/`ac:`/`spec:`/`feature:`/`file:` ids relied on (pack item ids or `asdd knowledge` ids), never `chunk:`, `sym:`, `slice:`, `session:`, `log:` ids, excerpts or file content. Edit only the `cli/agents/` sources; copies are synced in TASK-025.
  - **Depends on:** TASK-007
  - **Acceptance:** Each listed source profile contains the context_refs rule with the five allowed prefixes and the forbidden ones, and stays under 20000 bytes.
  - **Requirement(s):** REQ-003
  - **Verification:** `node -e "for(const f of ['cli/agents/asdd-discovery-agent.md','cli/agents/asdd-spec-agent.md','cli/agents/asdd-validation-agent.md','cli/agents/asdd-domain-agent.md']){const s=require('fs').readFileSync(f,'utf8');if(!/context_refs/.test(s)||!['req:','ac:','spec:','feature:','file:','chunk:','sym:'].every(k=>s.includes(k)))process.exit(1)}"` ; `node cli/bin/asdd.mjs kit agents-lint --only asdd-discovery-agent,asdd-spec-agent,asdd-validation-agent,asdd-domain-agent`
  - **Sub-Agent Context:** Shaping and spike-researcher get no context_refs text. asdd-discovery-agent.md is at 19397 bytes: keep the addition to one compact line and keep both REQ-003 and the later REQ-001 boot step within the 20000-byte cap (A-019).

- [x] TASK-023: Profiles design, task-planning, implementation, lite: write context_refs on phase_completed (REQ-003 text) <!-- confidence 0.88; uncertainty: None beyond the verification evidence in the tracker -->
  - **Type:** config
  - **File(s):** `cli/agents/asdd-design-agent.md`, `cli/agents/asdd-task-planning-agent.md`, `cli/agents/asdd-implementation-agent.md`, `cli/agents/asdd-lite-agent.md`
  - **Writable scope:** exactly the tracker `scope_paths` of TASK-023 (4 paths)
  - **Description:** In each listed profile's session-writing instruction add the design 3.1 step 5 rule: the `phase_completed` session carries `context_refs`, a non-empty array of the `req:`/`ac:`/`spec:`/`feature:`/`file:` ids relied on (pack item ids or `asdd knowledge` ids), never `chunk:`, `sym:`, `slice:`, `session:`, `log:` ids, excerpts or file content. Edit only the `cli/agents/` sources; copies are synced in TASK-025.
  - **Depends on:** TASK-007
  - **Acceptance:** Each listed source profile contains the context_refs rule with the five allowed prefixes and the forbidden ones, and stays under 20000 bytes.
  - **Requirement(s):** REQ-003
  - **Verification:** `node -e "for(const f of ['cli/agents/asdd-design-agent.md','cli/agents/asdd-task-planning-agent.md','cli/agents/asdd-implementation-agent.md','cli/agents/asdd-lite-agent.md']){const s=require('fs').readFileSync(f,'utf8');if(!/context_refs/.test(s)||!['req:','ac:','spec:','feature:','file:','chunk:','sym:'].every(k=>s.includes(k)))process.exit(1)}"` ; `node cli/bin/asdd.mjs kit agents-lint --only asdd-design-agent,asdd-task-planning-agent,asdd-implementation-agent,asdd-lite-agent`
  - **Sub-Agent Context:** Shaping and spike-researcher get no context_refs text. asdd-discovery-agent.md is at 19397 bytes: keep the addition to one compact line and keep both REQ-003 and the later REQ-001 boot step within the 20000-byte cap (A-019).

- [x] TASK-024: Profiles qa, refactor, knowledge: write context_refs on phase_completed (REQ-003 text) <!-- confidence 0.88; uncertainty: None beyond the verification evidence in the tracker -->
  - **Type:** config
  - **File(s):** `cli/agents/asdd-qa-agent.md`, `cli/agents/asdd-refactor-agent.md`, `cli/agents/asdd-knowledge-agent.md`
  - **Writable scope:** exactly the tracker `scope_paths` of TASK-024 (3 paths)
  - **Description:** In each listed profile's session-writing instruction add the design 3.1 step 5 rule: the `phase_completed` session carries `context_refs`, a non-empty array of the `req:`/`ac:`/`spec:`/`feature:`/`file:` ids relied on (pack item ids or `asdd knowledge` ids), never `chunk:`, `sym:`, `slice:`, `session:`, `log:` ids, excerpts or file content. Edit only the `cli/agents/` sources; copies are synced in TASK-025.
  - **Depends on:** TASK-007
  - **Acceptance:** Each listed source profile contains the context_refs rule with the five allowed prefixes and the forbidden ones, and stays under 20000 bytes.
  - **Requirement(s):** REQ-003
  - **Verification:** `node -e "for(const f of ['cli/agents/asdd-qa-agent.md','cli/agents/asdd-refactor-agent.md','cli/agents/asdd-knowledge-agent.md']){const s=require('fs').readFileSync(f,'utf8');if(!/context_refs/.test(s)||!['req:','ac:','spec:','feature:','file:','chunk:','sym:'].every(k=>s.includes(k)))process.exit(1)}"` ; `node cli/bin/asdd.mjs kit agents-lint --only asdd-qa-agent,asdd-refactor-agent,asdd-knowledge-agent`
  - **Sub-Agent Context:** Shaping and spike-researcher get no context_refs text. asdd-discovery-agent.md is at 19397 bytes: keep the addition to one compact line and keep both REQ-003 and the later REQ-001 boot step within the 20000-byte cap (A-019).

### Wave 4: Application and interface (id resolution, Stop attribution, measure-boot CLI)

- [x] TASK-013: context-refs validator: id prefix check, index resolution and one INFO for a missing index <!-- confidence 0.88; uncertainty: None beyond the verification evidence in the tracker -->
  - **Type:** service
  - **File(s):** `cli/src/harness/validators/context-refs.mjs`, `cli/src/harness/validators/context-refs.test.mjs`
  - **Writable scope:** exactly the tracker `scope_paths` of TASK-013 (2 paths)
  - **Description:** Design 3.2 step 4 bullets 2-3 and step 5: each entry that is not a string with prefix `req:|ac:|spec:|feature:|file:` → one finding naming the id; each prefixed entry not in the id set of `.harness/knowledge/nodes.jsonl` (`JSON.parse(line).id`, read once, lazily) → one finding naming the id. Index absent or unreadable → one INFO `CTX-REFS knowledge index missing (.harness/knowledge/nodes.jsonl): run asdd knowledge sync` replacing the per-id resolution findings (prefix findings still apply).
  - **Depends on:** TASK-009
  - **Acceptance:** Temp-root tests show one finding per bad prefix, one per unresolved id while the index exists, and exactly one INFO when it is missing.
  - **Requirement(s):** REQ-004
  - **Verification:** `node --test --test-name-pattern="context-pack-adoption TASK-013" cli/src/harness/validators/context-refs.test.mjs`
  - **Sub-Agent Context:** No openStore/sqlite (ADR-004: sync read only).

- [x] TASK-014: Verify-on-Stop: Stop spans attributed by attributeRun with an attribution label <!-- confidence 0.88; uncertainty: None beyond the verification evidence in the tracker -->
  - **Type:** service
  - **File(s):** `cli/src/harness/verify-on-stop.mjs`, `cli/src/harness/verify-on-stop.test.mjs`
  - **Writable scope:** exactly the tracker `scope_paths` of TASK-014 (2 paths)
  - **Description:** On `Stop`, replace `tel.attribute(where)` (verify-on-stop.mjs:76) with `attributeRun` over the transcript text already read for usage (read once, passed to both); Cursor/Devin (no transcript) use the F6 path (rule 1 or null). Add `attributes.attribution` (`bound|not-bound|env|F1..F6`) to every hook span. Import `run-attribution.mjs` lazily inside the existing try/catch after the payload is written (TEL-4 fail-open).
  - **Depends on:** TASK-005, TASK-011
  - **Acceptance:** A Stop over the Write-append fixture emits one hook span with that slice/phase and attribution bound; an injected attributeRun throw still writes the payload unchanged, exits 0 and emits null slice/phase.
  - **Requirement(s):** REQ-005
  - **Verification:** `node --test --test-name-pattern="context-pack-adoption TASK-014" cli/src/harness/verify-on-stop.test.mjs` ; `node --test cli/src/harness/verify-on-stop.test.mjs` ; `git diff --exit-code -- cli/src/harness/telemetry-lib.mjs`
  - **Sub-Agent Context:** Existing TASK-006 fail-open tests in cli/src/harness/verify-on-stop.test.mjs must stay green. telemetry-lib.mjs unchanged. The span never carries the transcript path or tool input (REQ-005 AC7).

- [x] TASK-016: measure-boot-context: --check print-only mode and asdd kit measure-boot registration <!-- confidence 0.86; uncertainty: match parses the human-readable report; no-report case exits on the gate alone; scope widened by cli/test/registry.test.mjs -->
  - **Type:** controller
  - **File(s):** `cli/src/harness/measure-boot-context.mjs`, `cli/src/harness/measure-boot-context.test.mjs`, `cli/registry/contribution-points.json`, `.harness/config/contribution-points.json`, `cli/README.md`
  - **Writable scope:** exactly the tracker `scope_paths` of TASK-016 (5 paths)
  - **Description:** `--check` computes the same sets, writes no file, prints totals and `gate: PASS|FAIL (after <= before)`, and with `measurement.md` present prints `match: yes|no` comparing gated totals and per-pair tokens only (not by_phase); exit 0 on PASS and match, 1 otherwise, 2 on usage/environment errors. Export `run(argv)`; register `kit.measure-boot` in `cli/registry/contribution-points.json` with `module: "./harness/measure-boot-context.mjs"`, flags `check` and `json` (boolean); copy the registry to `.harness/config/contribution-points.json` with `cp`; add one `asdd kit measure-boot [--check] [--json]` row to the kit table of `cli/README.md`.
  - **Depends on:** TASK-012
  - **Acceptance:** `--check` on a temp report leaves the file system unchanged and prints match: yes for an identical report and match: no after one per-pair token is edited.
  - **Requirement(s):** REQ-006
  - **Verification:** `node --test --test-name-pattern="context-pack-adoption TASK-016" cli/src/harness/measure-boot-context.test.mjs` ; `node --test cli/test/registry.test.mjs` ; `node cli/bin/asdd.mjs kit measure-boot --help` ; `cmp cli/registry/contribution-points.json .harness/config/contribution-points.json`
  - **Sub-Agent Context:** Do not run asdd kit self in this wave (profile sources are mid-edit); cmp the registry copy instead. cli/README.md also appears in the abandoned cli-harness TASK-011 scope (non-blocking).

### Wave 5: Application and interface (override waiver, SubagentStop path)

- [x] TASK-017: context-refs validator: override session with valid context_refs waives the finding <!-- confidence 0.88; uncertainty: None beyond the verification evidence in the tracker -->
  - **Type:** service
  - **File(s):** `cli/src/harness/validators/context-refs.mjs`, `cli/src/harness/validators/context-refs.test.mjs`
  - **Writable scope:** exactly the tracker `scope_paths` of TASK-017 (2 paths)
  - **Description:** ADR-004 / TL Q-D2: a finding for session S is waived when a later `override` session of the same slice and same `phase` exists whose `context_refs` passes the step-4 checks. Every finding message names the remedy ("record an override session with context_refs, move drift.context_refs_cutover, or lower drift.context_refs"). Sessions are never edited (MAN-09).
  - **Depends on:** TASK-013
  - **Acceptance:** With severity fail, asdd check on a temp root exits 1 for a session without refs and exits 0 after a later same-phase override session with valid refs is added.
  - **Requirement(s):** REQ-004
  - **Verification:** `node --test --test-name-pattern="context-pack-adoption TASK-017" cli/src/harness/validators/context-refs.test.mjs` ; `node --test cli/src/harness/validators/context-refs.test.mjs`
  - **Sub-Agent Context:** Override with invalid refs does not waive. An override of another phase does not waive.

- [x] TASK-018: Verify-on-Stop: SubagentStop usage-only path, pinned by the payload contract test <!-- confidence 0.88; uncertainty: None beyond the verification evidence in the tracker -->
  - **Type:** service
  - **File(s):** `cli/src/harness/verify-on-stop.mjs`, `cli/src/harness/verify-on-stop.test.mjs`
  - **Writable scope:** exactly the tracker `scope_paths` of TASK-018 (2 paths)
  - **Description:** `hookRuntime`: `SubagentStop` → `claude`. On `SubagentStop`: write `{}`, skip `check --live` and block logic, emit one `hook` span `outcome: "subagent-usage"` with usage from `agent_transcript_path` and `usage.agent_id` = payload `agent_id` (`usageAttribute(usage, session_id, agent_id)`), attribution from that transcript. `stop_hook_active` guard unchanged. Contract test loads `cli/test/fixtures/telemetry/claude/subagentstop-2.1.283.json` and fails if `agent_id`, `agent_transcript_path` or `hook_event_name` are missing.
  - **Depends on:** TASK-014, TASK-002
  - **Acceptance:** The 2.1.283 SubagentStop fixture yields stdout {}, exit 0, no check --live spawn, and one subagent-usage span carrying agent_id and the sub-agent transcript's slice.
  - **Requirement(s):** REQ-005
  - **Verification:** `node --test --test-name-pattern="context-pack-adoption TASK-018" cli/src/harness/verify-on-stop.test.mjs` ; `node --test cli/src/harness/verify-on-stop.test.mjs`
  - **Sub-Agent Context:** Main-session usage must exclude sub-agent usage (REQ-005 AC4): the main transcript has no sidechain lines, so no filtering is added; assert it in the test.

### Wave 6: Cross-cutting (AC8 measurement, REQ-003 ship and cutover)

- [x] TASK-019: REQ-005 AC8 attribution measurement over the fixture set <!-- confidence 0.88; uncertainty: None beyond the verification evidence in the tracker -->
  - **Type:** test
  - **File(s):** `cli/src/harness/run-attribution.test.mjs`
  - **Writable scope:** exactly the tracker `scope_paths` of TASK-019 (1 paths)
  - **Description:** Test "context-pack-adoption TASK-019 AC8": copy the fixture root to a temp dir, drive `verify-on-stop.mjs` with Stop and SubagentStop payloads over each fixture transcript (`ASDD_TELEMETRY` on, temp `spans.jsonl`), then count usage spans emitted at or after their run's first session-file append and the share carrying that run's slice and phase. Assert count and share equal the README hand-computed values (100% for determinable runs) and one null span per failure outcome F1-F6 (CON-004 reading).
  - **Depends on:** TASK-018, TASK-002
  - **Acceptance:** The computed count and share equal the fixture README values exactly.
  - **Requirement(s):** REQ-005
  - **Verification:** `node --test --test-name-pattern="context-pack-adoption TASK-019" cli/src/harness/run-attribution.test.mjs`
  - **Sub-Agent Context:** QA re-runs this same test name for REQ-005 AC8. No production code change; if the share differs, stop and report the failing case (do not edit fixtures to fit).

- [x] TASK-025: REQ-003 ship: manifest.md documents context_refs, copies synced, cutover set in this repo (H-5) <!-- confidence 0.86; uncertainty: TL option (a) 2026-12-03: context_refs doc lives in cli/steering/knowledge.md, not manifest.md; always-loaded headroom is 3 bytes (36,624 of 36,627); verification + guidance.test.mjs -->
  - **Type:** config
  - **File(s):** `cli/steering/manifest.md`, `.harness/config/project.json`, `cli/test/context-pack-adoption-guidance.test.mjs`, `.harness/steering/manifest.md`, and 22 synced copies (see tracker scope_paths)
  - **Writable scope:** exactly the tracker `scope_paths` of TASK-025 (26 paths)
  - **Description:** Document the optional `context_refs: string[]` session attribute in `cli/steering/manifest.md` (phase_completed; also read on override, ids only). Run `node cli/bin/asdd.mjs kit self` and `node cli/bin/asdd.mjs install . --runtime claude --no-interactive`. Set `drift.context_refs_cutover` in `.harness/config/project.json` to the ISO-8601 UTC time this task lands; leave `drift.context_refs` unset (default warn). Fill the REQ-003 tests in the guidance test: 11 slice-mode profiles carry the rule, shaping and spike-researcher do not, copies identical.
  - **Depends on:** TASK-017, TASK-022, TASK-023, TASK-024
  - **Acceptance:** The guidance test proves 11 of 11 slice-mode profiles and 0 of 2 query-mode profiles carry the context_refs rule, and asdd check exits 0 with the cutover set.
  - **Requirement(s):** REQ-003, REQ-004
  - **Verification:** `node --test --test-name-pattern="context-pack-adoption TASK-025" cli/test/context-pack-adoption-guidance.test.mjs` ; `node cli/bin/asdd.mjs kit self --check` ; `node -e "process.exit(isNaN(Date.parse(require('./.harness/config/project.json').drift.context_refs_cutover))?1:0)"` ; `node cli/bin/asdd.mjs check`
  - **Sub-Agent Context:** Only task in wave 6 that runs kit self. Cutover goes live only after the validator is complete (TASK-017) so the first findings use the final rules.

### Wave 7: Polish and REQ-001 boot text (installer SubagentStop recipe, validator timing; profile groups after context-pack-stale-owner DONE)

- [x] TASK-015: Installer and this repo register SubagentStop to asdd verify (H-4) <!-- done by the main session with the user explicit permission (2026-12-03); not run by this agent -->
  - **Type:** infra
  - **File(s):** `cli/src/install/runtimes.mjs`, `cli/runtimes/claude/README.md`, `cli/test/install.sh`, `.claude/settings.json`
  - **Writable scope:** exactly the tracker `scope_paths` of TASK-015 (4 paths)
  - **Description:** In `installClaudeHooks` merge `hooks.SubagentStop = [{ hooks: [{ type: 'command', command: verify }] }]` when no entry holds an asdd verify command, with the same root-anchored upgrade loop as `Stop`, and log `MERGE <dest> (SubagentStop → verify-on-stop)`; update the dry-run log line. Document it in `cli/runtimes/claude/README.md`. Extend the claude assertion at `cli/test/install.sh:564` to require a root-anchored verify command under `SubagentStop` and the re-run to be idempotent (one entry). Add the same `SubagentStop` entry to this repo's `.claude/settings.json` (command identical to its Stop entry).
  - **Depends on:** TASK-018
  - **Acceptance:** `bash cli/test/install.sh` passes with a single root-anchored SubagentStop verify hook after install and re-install, and .claude/settings.json has it.
  - **Requirement(s):** REQ-005
  - **Verification:** `bash cli/test/install.sh` ; `node -e "const h=require('./.claude/settings.json').hooks.SubagentStop;process.exit(h&&h.length===1&&/asdd.mjs verify$/.test(h[0].hooks[0].command)?0:1)"`
  - **Sub-Agent Context:** Wave 7, not 6: TASK-025 runs asdd install (merges .claude/settings.json) in wave 6. Runs only after TASK-018: registering SubagentStop before the usage-only path exists would run check --live on every sub-agent stop. uninstall.mjs already strips any kit hook under any key (uninstall.mjs:106); no change. cli/src/install/runtimes.mjs and cli/test/install.sh also appear in the abandoned cli-harness TASK-011 scope (non-blocking).

- [x] TASK-020: Validator cost p95 <= 1 s: 1 warm-up + 10 runs (H-7) <!-- confidence 0.88; uncertainty: None beyond the verification evidence in the tracker -->
  - **Type:** test
  - **File(s):** `cli/src/harness/validators/context-refs.mjs`, `cli/src/harness/validators/context-refs.test.mjs`
  - **Writable scope:** exactly the tracker `scope_paths` of TASK-020 (2 paths)
  - **Description:** Test "context-pack-adoption TASK-020": on this repository root (cutover set by TASK-025), time 1 warm-up + 10 runs of `node cli/bin/asdd.mjs check` and, in the same process loop, 1 warm-up + 10 runs of the validator's import + `validate()`; the validator's added time per run is its own wall time (it is the only difference between check with and without it). Assert nearest-rank p95 of the added time <= 1000 ms and print both series. If it fails, optimize `context-refs.mjs` only (lazy index read, one readdirSync per slice).
  - **Depends on:** TASK-025
  - **Acceptance:** Nearest-rank p95 of the validator's added time over 10 measured runs is at most 1000 ms.
  - **Requirement(s):** REQ-004
  - **Verification:** `node --test --test-name-pattern="context-pack-adoption TASK-020" cli/src/harness/validators/context-refs.test.mjs`
  - **Sub-Agent Context:** Measurement method for "with and without" is the in-process validator time (see TL question TQ-2); no env switch is added to check-invariants.

- [x] TASK-026: Boot step in slice-mode profiles discovery, spec, validation, domain (REQ-001) <!-- confidence 0.85; uncertainty: discovery at 19,959 bytes (41 under A-019); compact wording differs from the other blocks -->
  - **Type:** config
  - **File(s):** `cli/agents/asdd-discovery-agent.md`, `cli/agents/asdd-spec-agent.md`, `cli/agents/asdd-validation-agent.md`, `cli/agents/asdd-domain-agent.md`
  - **Writable scope:** exactly the tracker `scope_paths` of TASK-026 (4 paths)
  - **Description:** Add the design 3.1 boot block to each listed profile's Pre-Flight section: exempt reads first (profile, runtime-loaded files, QG-DEC-09 manifest check); run `node <asdd> context <slice-id>`; on exit 0 with no `degraded:` line do not read `structure.md`, `product.md`, `registry.json`, `domain-model.md` as reference, or other slices' specs, and still read the phase input and write target in full (spec, validation: read `domain-model.md` in full as gate input); otherwise make exactly those reference reads and state "boot fallback: <cause>" in the next session's `evidence`. Name the profile's own replaced reads and kept reads from its Inputs table.
  - **Depends on:** TASK-025, context-pack-stale-owner DONE (cross-slice, H-1)
  - **Acceptance:** Each listed source profile states the boot command, its replaced reads, its kept reads and the boot fallback, and stays under 20000 bytes.
  - **Requirement(s):** REQ-001
  - **Verification:** `node -e "process.exit(require('./.harness/state/slices/context-pack-stale-owner/manifest.json').status==='DONE'?0:1)"` ; `node -e "for(const f of ['cli/agents/asdd-discovery-agent.md','cli/agents/asdd-spec-agent.md','cli/agents/asdd-validation-agent.md','cli/agents/asdd-domain-agent.md']){const s=require('fs').readFileSync(f,'utf8');if(!/asdd\S* context <slice-id>/.test(s)||!/boot fallback/.test(s)||!/degraded:/.test(s))process.exit(1)}"` ; `node cli/bin/asdd.mjs kit agents-lint --only asdd-discovery-agent,asdd-spec-agent,asdd-validation-agent,asdd-domain-agent`
  - **Sub-Agent Context:** Blocked until context-pack-stale-owner is DONE (H-1; cross-slice, not expressible in depends_on: the first verification command enforces it). Edit cli/agents sources only; copies synced in TASK-030.

- [x] TASK-027: Boot step in slice-mode profiles design, task-planning, implementation, lite (REQ-001) <!-- confidence 0.88; uncertainty: None beyond the verification evidence in the tracker -->
  - **Type:** config
  - **File(s):** `cli/agents/asdd-design-agent.md`, `cli/agents/asdd-task-planning-agent.md`, `cli/agents/asdd-implementation-agent.md`, `cli/agents/asdd-lite-agent.md`
  - **Writable scope:** exactly the tracker `scope_paths` of TASK-027 (4 paths)
  - **Description:** Add the design 3.1 boot block to each listed profile's Pre-Flight section: exempt reads first (profile, runtime-loaded files, QG-DEC-09 manifest check); run `node <asdd> context <slice-id>`; on exit 0 with no `degraded:` line do not read `structure.md`, `product.md`, `registry.json`, `domain-model.md` as reference, or other slices' specs, and still read the phase input and write target in full (design: read `domain-model.md` in full as gate input); otherwise make exactly those reference reads and state "boot fallback: <cause>" in the next session's `evidence`. Name the profile's own replaced reads and kept reads from its Inputs table.
  - **Depends on:** TASK-025, context-pack-stale-owner DONE (cross-slice, H-1)
  - **Acceptance:** Each listed source profile states the boot command, its replaced reads, its kept reads and the boot fallback, and stays under 20000 bytes.
  - **Requirement(s):** REQ-001
  - **Verification:** `node -e "process.exit(require('./.harness/state/slices/context-pack-stale-owner/manifest.json').status==='DONE'?0:1)"` ; `node -e "for(const f of ['cli/agents/asdd-design-agent.md','cli/agents/asdd-task-planning-agent.md','cli/agents/asdd-implementation-agent.md','cli/agents/asdd-lite-agent.md']){const s=require('fs').readFileSync(f,'utf8');if(!/asdd\S* context <slice-id>/.test(s)||!/boot fallback/.test(s)||!/degraded:/.test(s))process.exit(1)}"` ; `node cli/bin/asdd.mjs kit agents-lint --only asdd-design-agent,asdd-task-planning-agent,asdd-implementation-agent,asdd-lite-agent`
  - **Sub-Agent Context:** Blocked until context-pack-stale-owner is DONE (H-1; cross-slice, not expressible in depends_on: the first verification command enforces it). Edit cli/agents sources only; copies synced in TASK-030.

- [x] TASK-028: Boot step in slice-mode profiles qa, refactor, knowledge (REQ-001) <!-- confidence 0.80; uncertainty: knowledge profile keeps registry.json and other slices design.md (its mandatory inputs), deviating from the design 3.1 skip list -->
  - **Type:** config
  - **File(s):** `cli/agents/asdd-qa-agent.md`, `cli/agents/asdd-refactor-agent.md`, `cli/agents/asdd-knowledge-agent.md`
  - **Writable scope:** exactly the tracker `scope_paths` of TASK-028 (3 paths)
  - **Description:** Add the design 3.1 boot block to each listed profile's Pre-Flight section: exempt reads first (profile, runtime-loaded files, QG-DEC-09 manifest check); run `node <asdd> context <slice-id>`; on exit 0 with no `degraded:` line do not read `structure.md`, `product.md`, `registry.json`, `domain-model.md` as reference, or other slices' specs, and still read the phase input and write target in full; otherwise make exactly those reference reads and state "boot fallback: <cause>" in the next session's `evidence`. Name the profile's own replaced reads and kept reads from its Inputs table.
  - **Depends on:** TASK-025, context-pack-stale-owner DONE (cross-slice, H-1)
  - **Acceptance:** Each listed source profile states the boot command, its replaced reads, its kept reads and the boot fallback, and stays under 20000 bytes.
  - **Requirement(s):** REQ-001
  - **Verification:** `node -e "process.exit(require('./.harness/state/slices/context-pack-stale-owner/manifest.json').status==='DONE'?0:1)"` ; `node -e "for(const f of ['cli/agents/asdd-qa-agent.md','cli/agents/asdd-refactor-agent.md','cli/agents/asdd-knowledge-agent.md']){const s=require('fs').readFileSync(f,'utf8');if(!/asdd\S* context <slice-id>/.test(s)||!/boot fallback/.test(s)||!/degraded:/.test(s))process.exit(1)}"` ; `node cli/bin/asdd.mjs kit agents-lint --only asdd-qa-agent,asdd-refactor-agent,asdd-knowledge-agent`
  - **Sub-Agent Context:** Blocked until context-pack-stale-owner is DONE (H-1; cross-slice, not expressible in depends_on: the first verification command enforces it). Edit cli/agents sources only; copies synced in TASK-030.

- [x] TASK-029: Boot step in query-mode profiles shaping and spike-researcher (REQ-001) <!-- confidence 0.88; uncertainty: None beyond the verification evidence in the tracker -->
  - **Type:** config
  - **File(s):** `cli/agents/asdd-shaping-agent.md`, `cli/agents/asdd-spike-researcher.md`
  - **Writable scope:** exactly the tracker `scope_paths` of TASK-029 (2 paths)
  - **Description:** Add the query-mode boot block: run `asdd context "<query>"` before any non-exempt read; on exit 0 without `degraded:` skip the reference reads the profile lists; otherwise make exactly those reads and state "boot fallback: <cause>" in the output (Shaping: tracker output; Spike researcher: report), per the pinned AMB-011 reading. No context_refs and no session file.
  - **Depends on:** TASK-025, context-pack-stale-owner DONE (cross-slice, H-1)
  - **Acceptance:** Both query-mode source profiles state the query boot command, the replaced reads and the fallback in their output, and carry no context_refs rule.
  - **Requirement(s):** REQ-001
  - **Verification:** `node -e "process.exit(require('./.harness/state/slices/context-pack-stale-owner/manifest.json').status==='DONE'?0:1)"` ; `node -e "for(const f of ['cli/agents/asdd-shaping-agent.md','cli/agents/asdd-spike-researcher.md']){const s=require('fs').readFileSync(f,'utf8');if(!/asdd\S* context \"<query>\"/.test(s)||!/boot fallback/.test(s)||/context_refs/.test(s))process.exit(1)}"` ; `node cli/bin/asdd.mjs kit agents-lint --only asdd-shaping-agent,asdd-spike-researcher`
  - **Sub-Agent Context:** Blocked until context-pack-stale-owner is DONE (H-1). Copies synced in TASK-030.

### Wave 8: REQ-001 ship (copies, 13 of 13, boot timing)

- [x] TASK-030: REQ-001 ship: copies synced, 13 of 13 guidance test, boot p95 and pack size <!-- confidence 0.84; uncertainty: AC8 test skips when the Knowledge index is stale (npm test makes it stale); pack 7,775 of 8,000 tokens -->
  - **Type:** config
  - **File(s):** `cli/test/context-pack-adoption-guidance.test.mjs`, `.agents/agents/asdd-discovery-agent.md`, `.agents/agents/asdd-spec-agent.md`, `.agents/agents/asdd-validation-agent.md`, and 23 synced copies (see tracker scope_paths)
  - **Writable scope:** exactly the tracker `scope_paths` of TASK-030 (27 paths)
  - **Description:** Run `node cli/bin/asdd.mjs kit self` and `node cli/bin/asdd.mjs install . --runtime claude --no-interactive`. Fill the REQ-001 tests: 13 of 13 sources and `.agents/agents/` copies state the boot step, replaced reads, kept reads and fallback (11 slice mode, 2 query mode); Spec, Validation and Design keep domain-model.md as gate input. AC8: 1 warm-up + 10 runs of `asdd context context-pack-adoption` have nearest-rank p95 <= 3000 ms, and ceil(stdout bytes / 4) <= 8000.
  - **Depends on:** TASK-026, TASK-027, TASK-028, TASK-029, context-pack-stale-owner DONE (cross-slice, H-1)
  - **Acceptance:** The guidance test counts 13 of 13 profiles with the boot step and the AC8 timing check passes.
  - **Requirement(s):** REQ-001
  - **Verification:** `node -e "process.exit(require('./.harness/state/slices/context-pack-stale-owner/manifest.json').status==='DONE'?0:1)"` ; `node --test --test-name-pattern="context-pack-adoption TASK-030" cli/test/context-pack-adoption-guidance.test.mjs` ; `node cli/bin/asdd.mjs kit self --check` ; `node cli/bin/asdd.mjs kit agents-lint` ; `node -e "const {spawnSync}=require('child_process');let b=0;const r=()=>{const t=process.hrtime.bigint();const p=spawnSync('node',['cli/bin/asdd.mjs','context','context-pack-adoption'],{encoding:'utf8'});if(p.status!==0||/^degraded:/m.test(p.stdout))process.exit(2);b=Buffer.byteLength(p.stdout);return Number(process.hrtime.bigint()-t)/1e6};r();const d=Array.from({length:10},r).sort((a,b)=>a-b);const p95=d[Math.ceil(0.95*10)-1];console.log('p95',p95.toFixed(0),'tokens',Math.ceil(b/4));process.exit(p95<=3000&&Math.ceil(b/4)<=8000?0:1)"`
  - **Sub-Agent Context:** Blocked until context-pack-stale-owner is DONE (H-1).

### Wave 9: Measurement report (measurement.md)

- [x] TASK-031: Write measurement.md on the shipped profiles (H-6) <!-- confidence 0.82; uncertainty: --check match requires a fresh Knowledge index (writing measurement.md makes it stale); 19.33% reduction vs 70% capability metric; 22 of 88 pairs after > before -->
  - **Type:** service
  - **File(s):** `.harness/specs/context-pack-adoption/measurement.md`
  - **Writable scope:** exactly the tracker `scope_paths` of TASK-031 (1 paths)
  - **Description:** On a clean commit of the shipped profiles run `node cli/bin/asdd.mjs kit measure-boot` (write mode) to produce `measurement.md`; then run `--check` on the same commit. If the gate is FAIL (after sum > before sum), do not edit the report: record the FAIL in the feature evidence and stop.
  - **Depends on:** TASK-030, TASK-016, TASK-010, context-pack-stale-owner DONE (cross-slice, H-1)
  - **Acceptance:** `asdd kit measure-boot --check` prints gate: PASS and match: yes on the commit recorded in measurement.md.
  - **Requirement(s):** REQ-006
  - **Verification:** `node -e "process.exit(require('./.harness/state/slices/context-pack-stale-owner/manifest.json').status==='DONE'?0:1)"` ; `node cli/bin/asdd.mjs kit measure-boot --check`
  - **Sub-Agent Context:** QA re-runs only `--check` (REQ-006 AC5, Q-V9). Depends on REQ-001 by AC1 ("on the shipped profiles"), so it inherits the context-pack-stale-owner wait (see TL question TQ-1).

---

## Dependency Graph (Waves)

```mermaid
flowchart LR
  subgraph W1["Wave 1"]
    TASK001["TASK-001"]
    TASK002["TASK-002"]
    TASK003["TASK-003"]
  end
  subgraph W2["Wave 2"]
    TASK004["TASK-004"]
    TASK005["TASK-005"]
    TASK006["TASK-006"]
    TASK007["TASK-007"]
    TASK008["TASK-008"]
  end
  subgraph W3["Wave 3"]
    TASK009["TASK-009"]
    TASK010["TASK-010"]
    TASK011["TASK-011"]
    TASK012["TASK-012"]
    TASK022["TASK-022"]
    TASK023["TASK-023"]
    TASK024["TASK-024"]
  end
  subgraph W4["Wave 4"]
    TASK013["TASK-013"]
    TASK014["TASK-014"]
    TASK016["TASK-016"]
  end
  subgraph W5["Wave 5"]
    TASK017["TASK-017"]
    TASK018["TASK-018"]
  end
  subgraph W6["Wave 6"]
    TASK019["TASK-019"]
    TASK025["TASK-025"]
  end
  subgraph W7["Wave 7"]
    TASK015["TASK-015"]
    TASK020["TASK-020"]
    TASK026["TASK-026"]
    TASK027["TASK-027"]
    TASK028["TASK-028"]
    TASK029["TASK-029"]
  end
  subgraph W8["Wave 8"]
    TASK030["TASK-030"]
  end
  subgraph W9["Wave 9"]
    TASK031["TASK-031"]
  end
  SO(["context-pack-stale-owner DONE"])
  TASK001 --> TASK004
  TASK001 --> TASK006
  TASK002 --> TASK006
  TASK001 --> TASK007
  TASK001 --> TASK008
  TASK003 --> TASK009
  TASK004 --> TASK009
  TASK005 --> TASK010
  TASK006 --> TASK011
  TASK008 --> TASK012
  TASK007 --> TASK022
  TASK007 --> TASK023
  TASK007 --> TASK024
  TASK009 --> TASK013
  TASK005 --> TASK014
  TASK011 --> TASK014
  TASK012 --> TASK016
  TASK013 --> TASK017
  TASK014 --> TASK018
  TASK002 --> TASK018
  TASK018 --> TASK019
  TASK002 --> TASK019
  TASK017 --> TASK025
  TASK022 --> TASK025
  TASK023 --> TASK025
  TASK024 --> TASK025
  TASK018 --> TASK015
  TASK025 --> TASK020
  TASK025 --> TASK026
  TASK025 --> TASK027
  TASK025 --> TASK028
  TASK025 --> TASK029
  TASK026 --> TASK030
  TASK027 --> TASK030
  TASK028 --> TASK030
  TASK029 --> TASK030
  TASK030 --> TASK031
  TASK016 --> TASK031
  TASK010 --> TASK031
  SO -.-> TASK026
  SO -.-> TASK027
  SO -.-> TASK028
  SO -.-> TASK029
```

## Requirements Coverage

| Requirement | Task(s) |
|---|---|
| REQ-001 | TASK-001, TASK-026, TASK-027, TASK-028, TASK-029, TASK-030 |
| REQ-002 | TASK-001, TASK-007 |
| REQ-003 | TASK-001, TASK-022, TASK-023, TASK-024, TASK-025 |
| REQ-004 | TASK-001, TASK-003, TASK-004, TASK-009, TASK-013, TASK-017, TASK-025, TASK-020 |
| REQ-005 | TASK-001, TASK-002, TASK-005, TASK-006, TASK-010, TASK-011, TASK-014, TASK-018, TASK-019, TASK-015 |
| REQ-006 | TASK-001, TASK-008, TASK-010, TASK-012, TASK-016, TASK-031 |

## Scope-collision scan (2026-12-03)

Open features of other slices (`.harness/features/*.features.json`, status not `passing`/`abandoned`):
- `kit-playbook` TASK-002 (`in_progress`, slice DONE): `package.json` — overlaps TASK-001 (only `scripts.test` edited). Stale tracker entry of a closed slice; non-blocking.
- `cli-harness` TASK-011 (`blocked`, slice ABANDONED): `cli/src/install/runtimes.mjs`, `cli/runtimes/**`, `cli/test/install.sh`, `cli/README.md` — overlaps TASK-015 and TASK-016. Abandoned slice; non-blocking.
- `pr-review-dashboard-ux`, `spec-drift-depth`: `tools/spec-drift/**`, `cli/templates/bindings/domain-layer.project.md` — no overlap.
- `context-pack-stale-owner` (lite, no tracker yet): `cli/src/harness/context-pack.mjs` + test — no task here writes them.
- `context-pack-boot-scope` (discovery): will widen the replaced reads in the same 13 profiles; it must plan after this slice's TASK-030.

## Confidence

Task planning confidence: **0.86** (QG-TPL-01 PASS: design READY, score >= 0.85). Uncertainty factors:
1. Profile size cap: `asdd-discovery-agent.md` is 19,397 bytes and agents-lint A-019 caps at 20,000; REQ-003 and REQ-001
   text must fit in about 600 bytes (TASK-022/TASK-026 acceptance). If not, a shared boot-step text location is a design decision.
2. REQ-004 AC8 "with and without the validator" is measured as the validator's in-process added time (TASK-020), not by
   a switch in `check-invariants.mjs`.
3. TASK-031 (REQ-006 AC1 "on the shipped profiles") depends on REQ-001 (TASK-030); the stale-owner wait is already satisfied (DONE 2026-12-03).
4. The `asdd install . --runtime claude --no-interactive` re-render of `.claude/agents/` in the kit repo is taken from
   `asdd install --help`; not yet run in this session.
