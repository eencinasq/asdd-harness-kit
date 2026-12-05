# Tasks: context-pack-boot-scope — narrower boot reads, measured and gated

**Author:** asdd-task-planning-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent; `node cli/bin/asdd.mjs context context-pack-boot-scope`,
shell grep/sed/cmp on the working tree, `kit self|vendor|versions|agents-lint|regen --check`,
`RENDERERS` probe of `cli/src/install/agent-frontmatter.mjs`, open-slice scope scan over `.harness/features/*.json`,
a scratch generator that emits these waves and the tracker from one task table and rejects same-wave scope overlaps,
same/later-wave dependencies, and uncovered REQs)

Tasks version: 1.1.0
Design version: 1.0.0 (READY, Design gate PASS session 009)
Requirements version: 1.0.1 (READY)
Scope: context-pack-boot-scope (CAP-003 BEH-01..05)
Status: READY
Last updated: 2026-12-04
Task planning confidence score: 0.85

## TL decisions (design defaults confirmed)

**Confirmed by TL eencinas, 2026-12-04 ("confirmado"; recorded by asdd-implementation-agent, claude-opus-5-5):**
OQ-1 NFR-001 = QA probe only (QA-001; no kit test task); OQ-2 Execution Flow prose unchanged; OQ-3 TRC-001 back
pointer in `docs/knowledge-base/slices/context-pack-adoption.md` (TASK-016 as planned).

- **OQ-1 (NFR-001), default planned: QA probe only.** No kit test task; the QA phase runs QA-001 below (ADR-006). If the
  TL promotes NFR-001, add one task extending the AC8 test of `cli/test/context-pack-adoption-guidance.test.mjs:136-163`
  to time slice + query pack per sample.
- **OQ-2 (Execution Flow prose), default planned: unchanged.** TASK-003..006 change only the Inputs steering row (and the
  Knowledge Boot step/Inputs); "Analyze `steering/`…" prose stays.
- **OQ-3 (TRC-001 back pointer), default planned:** TASK-016 writes it in
  `docs/knowledge-base/slices/context-pack-adoption.md`; the closed spec `.harness/specs/context-pack-adoption/` is not
  touched.

## TL decision: adoption `--check` parity (amendment 1.1.0, 2026-12-04)

**Decided by TL eencinas, 2026-12-04 ("ok" to option (c) now, (b) later); recorded by asdd-task-planning-agent,
claude-opus-5-5.** Trigger: TASK-007 blocked (session 011, failure-log signature
`design:adoption-check-live-inputs-not-reproducible`): the live `kit measure-boot --check` of the adoption report gives
`match: no` because the adoption Knowledge before set reads `.harness/specs/*/design.md` from the working tree (this
slice's untracked `design.md` is counted, +70,904) and live `asdd context` output grew (+473 per pair); the `63f08c8`
module gives the same totals, so TASK-007 did not cause it.

- **(c) now:** TASK-007 and TASK-014 verify REQ-005 AC6 deterministically: the new module's adoption-method result
  deep-equals the `63f08c8` module's result on the same inputs, and the adoption report renders byte-identical. The
  `63f08c8` module is loaded from `git show 63f08c8:cli/src/harness/measure-boot-context.mjs` written to a temp file
  under `os.tmpdir()` with its relative imports rewritten to absolute `file://` URLs of `cli/src/harness/` (no file is
  written into the source tree; the temp dir is removed in `finally`). Both modules get the same root, the same stub
  `contextRunner`, and the same fixture slices. The live adoption `--check` `match: yes` moves to QA as probe QA-004.
- **(b) later (follow-up, not a task):** Design amendment — resolve before/after set globs against the recorded
  commit's tracked files and record per-slice pack tokens in the report, so a live `--check` is reproducible. Handoff to
  the Design agent after this slice ships, or a new intent.
- TASK-015: superseded by a later TL decision (eencinas, 2026-12-04, "ok"; applied by asdd-implementation-agent): the
  live adoption `kit measure-boot --check` is removed from TASK-015's verification and acceptance and covered by QA-004.

## Execution Waves

Profiles (TASK-003..006) run in parallel in Wave 2; each owns its source profile and its three generated copies
(`.agents/agents/` byte copy, `.claude/agents/` and `.cursor/agents/` rendered by `RENDERERS` as `asdd install` does;
`kit self --check` covers only `.agents/`, so the render check is in each verification). The tool work is one serial
chain because ADR-001 keeps everything in `cli/src/harness/measure-boot-context.mjs` and its test (TASK-002 → 007 → 008
→ 010 → 012 → 013 → 014): same-file tasks cannot share a wave. Tool tests are named
`context-pack-boot-scope TASK-NNN …` in `cli/src/harness/measure-boot-context.test.mjs` (already in `scripts.test`);
profile tests are written red-first in TASK-001 and registered in `npm test` only in TASK-009, once Wave 2 is green.

Mechanical consequences planned in scope (lessons from `context-pack-adoption`):

- Rendered copies `.agents/agents`, `.claude/agents`, `.cursor/agents` for the 7 changed profiles (TASK-003..006).
- `--slice` in `cli/registry/contribution-points.json` and its self copy `.harness/config/contribution-points.json`,
  `cli/test/registry.test.mjs` only if a count changes (27 contribution points today; a flag adds none) (TASK-011).
- Vendored closures: `measure-boot-context.mjs` is not vendored (`kit vendor --check` OK today; only `cli/dist/`, a
  gitignored build output); `npm test` runs `kit vendor --check` (TASK-009, re-stamps).
- Always-loaded cap: no task edits `AGENTS.md` or an `inclusion: always` file; asserted by TASK-001 and
  `cli/test/guidance.test.mjs` in every profile task. agents-lint 20,000-byte cap checked per profile task.
- New test file registered in `package.json` `scripts.test` (TASK-009).
- No task touches `cli/src/harness/context-pack.mjs` (REQ-003; asserted by TASK-001 and checked at QA).
- Open-slice re-stamps (DRIFT-02 fails `asdd check` for in_progress slices): see Collision scan.
- `cli/versions.json` (`kit versions --check` OK, version per artifact, no hash) needs no edit.

### Wave 1: Foundation (red-first tests, pure tool functions)

- [x] TASK-001: Red-first guidance test file for the profile changes <!-- confidence 0.9; uncertainty: front matter parsed by a local regex in the test, not steeringFrontMatter; discovery/lite have no steering table row, so AC4 compares possibly empty row lists -->
  - **Type:** test
  - **File(s):** `cli/test/context-pack-boot-scope-guidance.test.mjs`
  - **Writable scope:** same as File(s) (exclusive in Wave 1)
  - **Description:** Create `cli/test/context-pack-boot-scope-guidance.test.mjs` (node:test, no new dependency) with one describe/test group per task, each named `context-pack-boot-scope TASK-NNN …`: TASK-001 (green now): `git diff 63f08c8 -- cli/src/harness/context-pack.mjs` and `git diff 63f08c8..HEAD -- …` print nothing (REQ-003 AC1); `AGENTS.md` and every `.harness/steering/*.md` with `inclusion: always` have bytes ≤ `git show 63f08c8:<path>` (REQ-004 AC4); in `cli/agents/asdd-{discovery,lite,spec,qa}-agent.md` the steering Inputs row and the Boot step paragraph equal those of `git show 63f08c8:<path>` (REQ-001 AC4). TASK-003/004/005 (red until Wave 2): per profile the exact §3.1 row with its phase tag, no match of `/^\| `\.harness\/steering\/` *\|/m` (REQ-001 AC2), the `docs/architecture/domain-model.md` row kept (validation, design: Mandatory gate input; domain: write target), `.agents/agents` copy byte-identical, `.claude`/`.cursor` copies equal to `RENDERERS` output. TASK-006 (red until Wave 2): Knowledge profile states both pack commands, the on-demand rule (`spec:<other-slice-id>:design`), the fallback (`registry.json`, `.harness/specs/*/design.md`, "boot fallback"), the accepted-risk sentence, Inputs rows of §3.2, no "still read `registry.json`", same copy checks (REQ-002 AC1, AC3–AC5).
  - **Depends on:** none
  - **Acceptance:** `node --test --test-name-pattern="context-pack-boot-scope TASK-001" cli/test/context-pack-boot-scope-guidance.test.mjs` exits 0; the TASK-003..006 groups exist and fail on today's profiles (red-first).
  - **Verification:**
    - `node --test --test-name-pattern="context-pack-boot-scope TASK-001" cli/test/context-pack-boot-scope-guidance.test.mjs`
    - `node -e "const s=require('fs').readFileSync('cli/test/context-pack-boot-scope-guidance.test.mjs','utf8');process.exit(['TASK-001','TASK-003','TASK-004','TASK-005','TASK-006'].every(t=>s.includes('context-pack-boot-scope '+t))?0:1)"`
  - **Requirement(s):** REQ-001, REQ-002, REQ-003, REQ-004
  - **Sub-Agent Context:** Do not register the file in package.json here (TASK-009 does, once Wave 2 is green, so npm test stays green). Read groups by name only; do not edit profiles.

- [x] TASK-002: tagScopedSet and the Appendix A transcription with drift check <!-- confidence 0.9; uncertainty: (c) anchor check is a plain substring match; signature tagScopedSet(root, phase, named) per tasks.md, design §3.4 also lists profile -->
  - **Type:** service
  - **File(s):** `cli/src/harness/measure-boot-context.mjs`, `cli/src/harness/measure-boot-context.test.mjs`
  - **Writable scope:** same as File(s) (exclusive in Wave 1)
  - **Description:** Add to `cli/src/harness/measure-boot-context.mjs` the exported constant `BOOT_SCOPE_STEERING` (Appendix A: 7 rows, phase tag, (b) files, (c) files with profile name) and the pure function `tagScopedSet(root, phase, named)` per design §3.4: `.harness/steering/*.md` (direct children, working tree) with `steeringFrontMatter().inclusion === 'always'`, plus `auto` files whose `tags` contain `phase`, plus `named`, minus `structure.md` and `product.md`; no special case for files without front matter. Add `checkAppendixA(root)` that compares each derived row with the transcription and checks each (c) file name occurs in the working-tree profile text, throwing `codeError('Appendix A drift: <profile> extra [...] missing [...]; amend the spec', 2)`. Not wired into `measure()` yet.
  - **Depends on:** none
  - **Acceptance:** `node --test --test-name-pattern="context-pack-boot-scope TASK-002" cli/src/harness/measure-boot-context.test.mjs` passes: the 7 derived rows equal Appendix A on the working tree, and a fixture steering dir with one changed `tags` line makes `checkAppendixA` throw exit code 2 naming the profile.
  - **Verification:**
    - `node --test --test-name-pattern="context-pack-boot-scope TASK-002" cli/src/harness/measure-boot-context.test.mjs`
    - `node --test cli/src/harness/measure-boot-context.test.mjs`
  - **Requirement(s):** REQ-005
  - **Sub-Agent Context:** ADR-004. Do not modify steeringFrontMatter, the adoption classes (isReferenceRead, isKnowledgePhaseInput), or cli/src/harness/context-pack.mjs (REQ-003).

### Wave 2: Core logic (profiles in parallel; method table)

- [x] TASK-003: Validation and Domain profiles: tag-scoped steering row <!-- confidence 0.95; uncertainty: None -->
  - **Type:** config
  - **File(s):** `cli/agents/asdd-validation-agent.md`, `.agents/agents/asdd-validation-agent.md`, `.claude/agents/asdd-validation-agent.md`, `.cursor/agents/asdd-validation-agent.md`, `cli/agents/asdd-domain-agent.md`, `.agents/agents/asdd-domain-agent.md`, `.claude/agents/asdd-domain-agent.md`, `.cursor/agents/asdd-domain-agent.md`
  - **Writable scope:** same as File(s) (exclusive in Wave 2)
  - **Description:** In each of `cli/agents/asdd-validation-agent.md` and `cli/agents/asdd-domain-agent.md` replace exactly the Inputs line ``| Steering rules | `.harness/steering/` | Mandatory |`` with the §3.1 row, `<phase>` = `validation` / `domain`; change no other line (Boot step, Execution Flow prose — OQ-2 default — and the `domain-model.md` rows stay). Then `cp` each file to `.agents/agents/` and write the `.claude/agents/` and `.cursor/agents/` copies with `RENDERERS.claude`/`RENDERERS.cursor` of `cli/src/install/agent-frontmatter.mjs` over the `.agents/agents/` copy (source label `.agents/agents/<name>.md`), as `asdd install` does.
  - **Depends on:** TASK-001
  - **Acceptance:** `node --test --test-name-pattern="context-pack-boot-scope TASK-003" cli/test/context-pack-boot-scope-guidance.test.mjs` exits 0.
  - **Verification:**
    - `node --test --test-name-pattern="context-pack-boot-scope TASK-003" cli/test/context-pack-boot-scope-guidance.test.mjs`
    - `cmp cli/agents/asdd-validation-agent.md .agents/agents/asdd-validation-agent.md`
    - `cmp cli/agents/asdd-domain-agent.md .agents/agents/asdd-domain-agent.md`
    - `node --input-type=module -e "import fs from 'node:fs';import {parseAgent,RENDERERS} from './cli/src/install/agent-frontmatter.mjs';let b=0;for(const n of ['asdd-validation-agent','asdd-domain-agent'])for(const r of ['claude','cursor']){const s='.agents/agents/'+n+'.md';if(RENDERERS[r](parseAgent(fs.readFileSync(s,'utf8')),s)!==fs.readFileSync('.'+r+'/agents/'+n+'.md','utf8'))b++}process.exit(b?1:0)"`
    - `node cli/bin/asdd.mjs kit self --check`
    - `node cli/bin/asdd.mjs kit agents-lint --only asdd-validation-agent,asdd-domain-agent`
    - `node --test cli/test/guidance.test.mjs cli/test/context-pack-adoption-guidance.test.mjs`
  - **Requirement(s):** REQ-001, REQ-004
  - **Sub-Agent Context:** Rows at cli/agents/asdd-validation-agent.md:102 and asdd-domain-agent.md:99 (at 63f08c8). Copies are generated output, not hand edits. Do not edit AGENTS.md or any inclusion: always steering file (REQ-004 AC4). Profile cap 20,000 bytes (agents-lint).

- [x] TASK-004: Design and Task Planning profiles: tag-scoped steering row <!-- confidence 0.95; uncertainty: Execution Flow prose still says Analyze steering/ (OQ-2, TL kept it) -->
  - **Type:** config
  - **File(s):** `cli/agents/asdd-design-agent.md`, `.agents/agents/asdd-design-agent.md`, `.claude/agents/asdd-design-agent.md`, `.cursor/agents/asdd-design-agent.md`, `cli/agents/asdd-task-planning-agent.md`, `.agents/agents/asdd-task-planning-agent.md`, `.claude/agents/asdd-task-planning-agent.md`, `.cursor/agents/asdd-task-planning-agent.md`
  - **Writable scope:** same as File(s) (exclusive in Wave 2)
  - **Description:** In each of `cli/agents/asdd-design-agent.md` and `cli/agents/asdd-task-planning-agent.md` replace exactly the Inputs line ``| Steering rules | `.harness/steering/` | Mandatory |`` with the §3.1 row, `<phase>` = `design` / `task_planning`; change no other line (Boot step, Execution Flow prose — OQ-2 default — and the `domain-model.md` rows stay). Then `cp` each file to `.agents/agents/` and write the `.claude/agents/` and `.cursor/agents/` copies with `RENDERERS.claude`/`RENDERERS.cursor` of `cli/src/install/agent-frontmatter.mjs` over the `.agents/agents/` copy (source label `.agents/agents/<name>.md`), as `asdd install` does.
  - **Depends on:** TASK-001
  - **Acceptance:** `node --test --test-name-pattern="context-pack-boot-scope TASK-004" cli/test/context-pack-boot-scope-guidance.test.mjs` exits 0.
  - **Verification:**
    - `node --test --test-name-pattern="context-pack-boot-scope TASK-004" cli/test/context-pack-boot-scope-guidance.test.mjs`
    - `cmp cli/agents/asdd-design-agent.md .agents/agents/asdd-design-agent.md`
    - `cmp cli/agents/asdd-task-planning-agent.md .agents/agents/asdd-task-planning-agent.md`
    - `node --input-type=module -e "import fs from 'node:fs';import {parseAgent,RENDERERS} from './cli/src/install/agent-frontmatter.mjs';let b=0;for(const n of ['asdd-design-agent','asdd-task-planning-agent'])for(const r of ['claude','cursor']){const s='.agents/agents/'+n+'.md';if(RENDERERS[r](parseAgent(fs.readFileSync(s,'utf8')),s)!==fs.readFileSync('.'+r+'/agents/'+n+'.md','utf8'))b++}process.exit(b?1:0)"`
    - `node cli/bin/asdd.mjs kit self --check`
    - `node cli/bin/asdd.mjs kit agents-lint --only asdd-design-agent,asdd-task-planning-agent`
    - `node --test cli/test/guidance.test.mjs cli/test/context-pack-adoption-guidance.test.mjs`
  - **Requirement(s):** REQ-001, REQ-004
  - **Sub-Agent Context:** Rows at cli/agents/asdd-design-agent.md:105 and asdd-task-planning-agent.md:104 (at 63f08c8); the phase tag of task planning is task_planning (underscore). Copies are generated output. No always-loaded bytes.

- [x] TASK-005: Implementation and Refactor profiles: tag-scoped steering row <!-- confidence 0.95; uncertainty: implementation profile now 17,509 bytes of the 20,000 cap -->
  - **Type:** config
  - **File(s):** `cli/agents/asdd-implementation-agent.md`, `.agents/agents/asdd-implementation-agent.md`, `.claude/agents/asdd-implementation-agent.md`, `.cursor/agents/asdd-implementation-agent.md`, `cli/agents/asdd-refactor-agent.md`, `.agents/agents/asdd-refactor-agent.md`, `.claude/agents/asdd-refactor-agent.md`, `.cursor/agents/asdd-refactor-agent.md`
  - **Writable scope:** same as File(s) (exclusive in Wave 2)
  - **Description:** In each of `cli/agents/asdd-implementation-agent.md` and `cli/agents/asdd-refactor-agent.md` replace exactly the Inputs line ``| Steering rules | `.harness/steering/` | Mandatory |`` with the §3.1 row, `<phase>` = `implementation` / `refactor`; change no other line (Boot step, Execution Flow prose — OQ-2 default — and the `domain-model.md` rows stay). Then `cp` each file to `.agents/agents/` and write the `.claude/agents/` and `.cursor/agents/` copies with `RENDERERS.claude`/`RENDERERS.cursor` of `cli/src/install/agent-frontmatter.mjs` over the `.agents/agents/` copy (source label `.agents/agents/<name>.md`), as `asdd install` does.
  - **Depends on:** TASK-001
  - **Acceptance:** `node --test --test-name-pattern="context-pack-boot-scope TASK-005" cli/test/context-pack-boot-scope-guidance.test.mjs` exits 0.
  - **Verification:**
    - `node --test --test-name-pattern="context-pack-boot-scope TASK-005" cli/test/context-pack-boot-scope-guidance.test.mjs`
    - `cmp cli/agents/asdd-implementation-agent.md .agents/agents/asdd-implementation-agent.md`
    - `cmp cli/agents/asdd-refactor-agent.md .agents/agents/asdd-refactor-agent.md`
    - `node --input-type=module -e "import fs from 'node:fs';import {parseAgent,RENDERERS} from './cli/src/install/agent-frontmatter.mjs';let b=0;for(const n of ['asdd-implementation-agent','asdd-refactor-agent'])for(const r of ['claude','cursor']){const s='.agents/agents/'+n+'.md';if(RENDERERS[r](parseAgent(fs.readFileSync(s,'utf8')),s)!==fs.readFileSync('.'+r+'/agents/'+n+'.md','utf8'))b++}process.exit(b?1:0)"`
    - `node cli/bin/asdd.mjs kit self --check`
    - `node cli/bin/asdd.mjs kit agents-lint --only asdd-implementation-agent,asdd-refactor-agent`
    - `node --test cli/test/guidance.test.mjs cli/test/context-pack-adoption-guidance.test.mjs`
  - **Requirement(s):** REQ-001, REQ-004
  - **Sub-Agent Context:** Rows at cli/agents/asdd-implementation-agent.md:115 and asdd-refactor-agent.md:107 (at 63f08c8). Implementation profile is the largest (17,325 bytes; cap 20,000). Copies are generated output.

- [x] TASK-006: Knowledge profile: two-pack Boot step, on-demand designs, fallback, Inputs rows <!-- confidence 0.9; uncertainty: agent compliance with the on-demand rule is not testable statically; two-pack p95 left to QA-001 (OQ-1) -->
  - **Type:** config
  - **File(s):** `cli/agents/asdd-knowledge-agent.md`, `.agents/agents/asdd-knowledge-agent.md`, `.claude/agents/asdd-knowledge-agent.md`, `.cursor/agents/asdd-knowledge-agent.md`
  - **Writable scope:** same as File(s) (exclusive in Wave 2)
  - **Description:** Rewrite the Boot step paragraph of `cli/agents/asdd-knowledge-agent.md` (`:61`) to the five statements of design §3.2 in that order (two packs: `asdd context <slice-id>` then `asdd context "design decision ADR <slice-id>"`; kept reads incl. own `design.md` and slice `manifest.json`; on-demand other `design.md` only for Pack item ids `spec:<other-slice-id>:design` or `spec:<other-slice-id>:design#…`; fallback reading `registry.json` and `.harness/specs/*/design.md` with "boot fallback: <cause>" in `evidence`; accepted risk and mitigation). Replace the Inputs rows `:102` (registry → "Global index (boot fallback only) … Reference") and `:104` (split into "Slice design … Mandatory" and "Other slices' designs … On demand (Pack item `spec:<id>:design`) or boot fallback"), and the steering row `:110` per §3.1 with tag `knowledge`. Write the three copies as in TASK-003.
  - **Depends on:** TASK-001
  - **Acceptance:** `node --test --test-name-pattern="context-pack-boot-scope TASK-006" cli/test/context-pack-boot-scope-guidance.test.mjs` exits 0.
  - **Verification:**
    - `node --test --test-name-pattern="context-pack-boot-scope TASK-006" cli/test/context-pack-boot-scope-guidance.test.mjs`
    - `cmp cli/agents/asdd-knowledge-agent.md .agents/agents/asdd-knowledge-agent.md`
    - `node --input-type=module -e "import fs from 'node:fs';import {parseAgent,RENDERERS} from './cli/src/install/agent-frontmatter.mjs';let b=0;for(const n of ['asdd-knowledge-agent'])for(const r of ['claude','cursor']){const s='.agents/agents/'+n+'.md';if(RENDERERS[r](parseAgent(fs.readFileSync(s,'utf8')),s)!==fs.readFileSync('.'+r+'/agents/'+n+'.md','utf8'))b++}process.exit(b?1:0)"`
    - `node cli/bin/asdd.mjs kit self --check`
    - `node cli/bin/asdd.mjs kit agents-lint --only asdd-knowledge-agent`
    - `node --test cli/test/guidance.test.mjs cli/test/context-pack-adoption-guidance.test.mjs`
  - **Requirement(s):** REQ-001, REQ-002, REQ-004
  - **Sub-Agent Context:** ADR-005. No number in the query string or budget flag in the profile (checkCutoffs; default budget, CPB-1). "still read `registry.json`" must disappear. Copies are generated output.

- [x] TASK-007: MEASURE_METHODS table with the adoption method as default entry <!-- confidence 0.85; uncertainty: parity proven on stub inputs only (live adoption --check is QA-004); result gains a method field compared separately -->
  - **Type:** service
  - **File(s):** `cli/src/harness/measure-boot-context.mjs`, `cli/src/harness/measure-boot-context.test.mjs`
  - **Writable scope:** same as File(s) (exclusive in Wave 2)
  - **Description:** Introduce `MEASURE_METHODS` keyed by slice id with the `context-pack-adoption` entry (`reportPath = DEFAULT_OUT`, `extraPacks: []`, `failOnDegraded: false`, `isAfterRead = !isReferenceRead`, gate `after <= before`) and thread a `method` argument (default that entry) through `measure()`, `writeMeasurement()`, `checkMeasurement()`, `renderReport()`. New reports of non-default methods carry ``- Method: `<id>` ``; `parseReport` reads it (absent = adoption) and `reportMatches` returns no on a method mismatch (ADR-003). Adoption output bytes stay identical.
  - **Depends on:** TASK-002
  - **Acceptance:** `node --test --test-name-pattern="context-pack-boot-scope TASK-007" cli/src/harness/measure-boot-context.test.mjs` passes including the AC6 parity test `context-pack-boot-scope TASK-007 adoption parity`: on the same root, stub `contextRunner` and fixture slices, the adoption-method result of the new module deep-equals (`assert.deepStrictEqual`) that of the `63f08c8` module, and both `renderReport` outputs are byte-identical (REQ-005 AC6, TL decision (c)).
  - **Verification:**
    - `node --test --test-name-pattern="context-pack-boot-scope TASK-007" cli/src/harness/measure-boot-context.test.mjs`
    - `node --test cli/src/harness/measure-boot-context.test.mjs`
  - **Requirement(s):** REQ-005
  - **Sub-Agent Context:** TL decision (c) above: no live `kit measure-boot --check` here (QA-004). ADR-001. Existing context-pack-adoption tests in the same file must pass unchanged. No --slice parsing yet (TASK-014).

### Wave 3: Core logic (boot-scope after set; npm test registration)

- [x] TASK-008: Boot-scope entry: after-set predicate <!-- confidence 0.9; uncertainty: gate is a placeholder until TASK-013; Knowledge own design.md kept only when it is in the before set -->
  - **Type:** service
  - **File(s):** `cli/src/harness/measure-boot-context.mjs`, `cli/src/harness/measure-boot-context.test.mjs`
  - **Writable scope:** same as File(s) (exclusive in Wave 3)
  - **Description:** Add the `context-pack-boot-scope` entry to `MEASURE_METHODS` (`reportPath` `.harness/specs/context-pack-boot-scope/measurement.md`) with `isAfterRead(rel, slice, profile)`: the adoption predicate, then for the 7 whole-dir profiles drop `.harness/steering/<f>.md` not in that profile's `BOOT_SCOPE_STEERING` row, and for `asdd-knowledge-agent` also drop `.harness/state/registry.json` and `.harness/specs/<id>/design.md` with `<id>` ≠ the baseline slice. `measure()` calls `checkAppendixA` first when the method is boot-scope. Before set, pairs, pinning (`PINNED_COMMIT` 6783123, B4) are shared.
  - **Depends on:** TASK-007
  - **Acceptance:** `node --test --test-name-pattern="context-pack-boot-scope TASK-008" cli/src/harness/measure-boot-context.test.mjs` passes: on a fixture, a whole-dir profile's after set holds only its Appendix A steering files and Knowledge's after set has no registry.json and no other slice's design.md, while the adoption method's after set is unchanged.
  - **Verification:**
    - `node --test --test-name-pattern="context-pack-boot-scope TASK-008" cli/src/harness/measure-boot-context.test.mjs`
    - `node --test cli/src/harness/measure-boot-context.test.mjs`
  - **Requirement(s):** REQ-005
  - **Sub-Agent Context:** ADR-001 (rule 10 reversal lives only in the boot-scope predicate; header comment lists boot-scope readings under their own heading). Kept reads count on both sides (REQ-005 AC1).

- [x] TASK-009: Register the guidance test in npm test and re-stamp telemetry-phase2 TASK-005 <!-- confidence 0.9; uncertainty: re-stamp done before TASK-008 (package.json final; TASK-008 blocked behind TASK-007) -->
  - **Type:** config
  - **File(s):** `package.json`, `.harness/features/telemetry-phase2.features.json`
  - **Writable scope:** same as File(s) (exclusive in Wave 3)
  - **Description:** Append `cli/test/context-pack-boot-scope-guidance.test.mjs` to the `node --test` list of `scripts.test` in `package.json`. At Wave 3 end (after TASK-008 verification passes), re-stamp the open slice `telemetry-phase2` feature `TASK-005` (scope `package.json`): set it `in_progress`, run its own verification (`npm test`, `node cli/bin/asdd.mjs check`, `grep -m1 converged docs/knowledge-base/profiling-proposals/v2.md`), set `passing` with new `evidence`, then `node cli/bin/asdd.mjs sync` (writes `evidence_hash`).
  - **Depends on:** TASK-001, TASK-003, TASK-004, TASK-005, TASK-006
  - **Acceptance:** `scripts.test` includes `cli/test/context-pack-boot-scope-guidance.test.mjs` and `npm test` exits 0.
  - **Verification:**
    - `node -e "process.exit(require('./package.json').scripts.test.includes('cli/test/context-pack-boot-scope-guidance.test.mjs')?0:1)"`
    - `node --test cli/test/context-pack-boot-scope-guidance.test.mjs`
    - `npm test`
  - **Requirement(s):** REQ-004
  - **Sub-Agent Context:** DRIFT-02 fails asdd check for in_progress slices whose passing feature scope changed; never edit evidence_hash by hand.

### Wave 4: Core logic (query pack; registry flag)

- [x] TASK-010: Boot-scope entry: Knowledge query pack in the after set <!-- confidence 0.9; uncertainty: live query-pack size varies with the index (inherited, QA) -->
  - **Type:** service
  - **File(s):** `cli/src/harness/measure-boot-context.mjs`, `cli/src/harness/measure-boot-context.test.mjs`
  - **Writable scope:** same as File(s) (exclusive in Wave 4)
  - **Description:** Add `extraPacks(slice) = [{ arg: 'design decision ADR <slice>', profiles: ['asdd-knowledge-agent'] }]` to the boot-scope entry. `measure()` runs `contextRunner(root, arg, 8000)` once per baseline slice for each extra pack, before any report write, and counts its stdout as a pack file of the Knowledge after set with path label `asdd context "design decision ADR <slice>" --budget 8000 (stdout)`. A non-zero exit throws `codeError(..., 2)` (unchanged runner contract).
  - **Depends on:** TASK-008
  - **Acceptance:** `node --test --test-name-pattern="context-pack-boot-scope TASK-010" cli/src/harness/measure-boot-context.test.mjs` passes: with a stub runner the Knowledge after set of each baseline slice includes the query-pack stdout with its tokens, and the other 10 profiles' after sets do not.
  - **Verification:**
    - `node --test --test-name-pattern="context-pack-boot-scope TASK-010" cli/src/harness/measure-boot-context.test.mjs`
    - `node --test cli/src/harness/measure-boot-context.test.mjs`
  - **Requirement(s):** REQ-005
  - **Sub-Agent Context:** spawnSync argument arrays only (no shell; security §7). Do not change asdd context (REQ-003).

- [x] TASK-011: Registry --slice flag, [out] help, README line; re-stamp open-slice registry features <!-- confidence 0.85; uncertainty: kit self also rewrites installed-versions.json and project.json installed_at (reverted, outside scope); re-stamps depend on kit regen --check -->
  - **Type:** config
  - **File(s):** `cli/registry/contribution-points.json`, `.harness/config/contribution-points.json`, `cli/README.md`, `cli/test/registry.test.mjs` (planning correction 2026-12-04, coordinator: the other slices' trackers and `.harness/state/learning/patterns.json` were removed from scope, since `asdd check` forbids owning shared harness state, `validators/features.mjs:153`; the re-stamps and `asdd learn` stay coordinator actions recorded in evidence)
  - **Writable scope:** same as File(s) (exclusive in Wave 4)
  - **Description:** In `kit.measure-boot` of `cli/registry/contribution-points.json` (`:1791`) add flag `slice` (`type: string`, help "measure with the method registered for this slice (default context-pack-adoption)") and set the `out` help per design §6; copy to `.harness/config/contribution-points.json` with `node cli/bin/asdd.mjs kit self`. Update the `cli/README.md:115` row to `asdd kit measure-boot [out] [--slice <id>] [--check] [--json]`. Edit `cli/test/registry.test.mjs` only if a count assertion changes. At Wave 4 end re-stamp `microkernel-polish` TASK-001..004 and `telemetry-phase2` TASK-001 (same steps as TASK-009, their own verification).
  - **Depends on:** TASK-007, TASK-009
  - **Acceptance:** `node cli/bin/asdd.mjs kit measure-boot --help` lists `--slice` and `node --test cli/test/registry.test.mjs` exits 0.
  - **Verification:**
    - `node --test cli/test/registry.test.mjs`
    - `cmp cli/registry/contribution-points.json .harness/config/contribution-points.json`
    - `node cli/bin/asdd.mjs kit measure-boot --help | grep -- --slice`
    - `node cli/bin/asdd.mjs kit self --check`
  - **Requirement(s):** REQ-005
  - **Sub-Agent Context:** microkernel-polish TASK-001/004 verification runs `kit regen --check`, which fails today only on `learn` (patterns.json stale, pre-existing): run `node cli/bin/asdd.mjs learn` (generated state) before the re-stamp. If regen --check fails for another reason, stop and record phase_blocked.

### Wave 5: Application (boot-scope report)

- [x] TASK-012: Boot-scope report content: ratio, steering rows, labelled increases <!-- confidence 0.9; uncertainty: Totals heading still says gated after <= before until TASK-013 -->
  - **Type:** service
  - **File(s):** `cli/src/harness/measure-boot-context.mjs`, `cli/src/harness/measure-boot-context.test.mjs`
  - **Writable scope:** same as File(s) (exclusive in Wave 5)
  - **Description:** For the boot-scope method, `renderReport` adds the `Method:` line, the total actual reduction (rounded % and unrounded ratio), a section listing the 7 `BOOT_SCOPE_STEERING` rows used, and the list of every pair whose after exceeds its before with both values, labelling `asdd-qa-agent` pairs "known increase (PO Q5)" (`knownIncrease`). `parseReport` reads back totals and per-pair tokens for `--check` match. Per-pair files, tokens, and recorded commit keep the adoption format.
  - **Depends on:** TASK-010
  - **Acceptance:** `node --test --test-name-pattern="context-pack-boot-scope TASK-012" cli/src/harness/measure-boot-context.test.mjs` passes: a rendered boot-scope report round-trips through `parseReport` (totals, per-pair tokens, method) and labels QA increases, while the adoption report bytes are unchanged.
  - **Verification:**
    - `node --test --test-name-pattern="context-pack-boot-scope TASK-012" cli/src/harness/measure-boot-context.test.mjs`
    - `node --test cli/src/harness/measure-boot-context.test.mjs`
  - **Requirement(s):** REQ-005
  - **Sub-Agent Context:** REQ-005 AC1, AC4. A per-pair increase never changes the exit code (CPA-5).

### Wave 6: Application (boot-scope gate)

- [x] TASK-013: Boot-scope gate: unrounded reduction ≥ 0.25 <!-- confidence 0.85; uncertainty: two checkMeasurement tests measure the real repo with stub packs, so their side of 0.25 depends on repo content (asserted explicitly) -->
  - **Type:** service
  - **File(s):** `cli/src/harness/measure-boot-context.mjs`, `cli/src/harness/measure-boot-context.test.mjs`
  - **Writable scope:** same as File(s) (exclusive in Wave 6)
  - **Description:** Export `BOOT_SCOPE_MIN_REDUCTION = 0.25` (comment cites PO Q-V3 and CPA-5) and set the boot-scope gate to `before_sum > 0 && (before_sum - after_sum) / before_sum >= BOOT_SCOPE_MIN_REDUCTION` on integers, no rounding. `--check` prints `gate: PASS|FAIL (reduction >= 25%, ratio 0.xxxxxx unrounded)` for boot-scope; the adoption gate line stays byte-identical.
  - **Depends on:** TASK-012
  - **Acceptance:** `node --test --test-name-pattern="context-pack-boot-scope TASK-013" cli/src/harness/measure-boot-context.test.mjs` passes: ratio exactly 0.25 → PASS; a ratio that prints 25.00% but is below 0.25 → FAIL (exit 1); before_sum 0 → FAIL.
  - **Verification:**
    - `node --test --test-name-pattern="context-pack-boot-scope TASK-013" cli/src/harness/measure-boot-context.test.mjs`
    - `node --test cli/src/harness/measure-boot-context.test.mjs`
  - **Requirement(s):** REQ-005
  - **Sub-Agent Context:** ADR-002. The constant lives only in code, never in steering or quality-gates.project.md.

### Wave 7: Interface (CLI --slice)

- [x] TASK-014: run(): --slice method selection and exit 2 guards <!-- confidence 0.85; uncertainty: live boot-scope run unproven until TASK-015 (needs user commit); parity on stub inputs only (live adoption --check is QA-004) -->
  - **Type:** controller
  - **File(s):** `cli/src/harness/measure-boot-context.mjs`, `cli/src/harness/measure-boot-context.test.mjs`
  - **Writable scope:** same as File(s) (exclusive in Wave 7)
  - **Description:** In `run()` select `MEASURE_METHODS[values.slice ?? 'context-pack-adoption']`; an unknown id exits 2 with `measure-boot: no registered method for slice <id>; registered: …` before any git or pack run. `[out]` overrides the method's `reportPath` in both modes (ADR-003). With `failOnDegraded` (boot-scope only) a slice or query pack stdout matching `/^degraded:/m` exits 2 and writes no report. `--json` adds `method` and `ratio`.
  - **Depends on:** TASK-011, TASK-013
  - **Acceptance:** `node --test --test-name-pattern="context-pack-boot-scope TASK-014" cli/src/harness/measure-boot-context.test.mjs` passes: unknown --slice → exit 2, no file; degraded slice or query pack → exit 2, no file; [out] honored with and without --slice; `context-pack-boot-scope TASK-014 adoption parity`: `run()` without `--slice` (write mode and `--check` against a temp report) prints and writes byte-identical output to the `63f08c8` module's `run()` on the same stub inputs (TL decision (c)).
  - **Verification:**
    - `node --test --test-name-pattern="context-pack-boot-scope TASK-014" cli/src/harness/measure-boot-context.test.mjs`
    - `node --test cli/src/harness/measure-boot-context.test.mjs`
    - `node cli/bin/asdd.mjs kit measure-boot --slice no-such-slice --check; test $? -eq 2`
    - `node --test --test-name-pattern="context-pack-boot-scope TASK-007" cli/src/harness/measure-boot-context.test.mjs`
  - **Requirement(s):** REQ-005
  - **Sub-Agent Context:** REQ-005 AC7, design §3.5 and §6. --slice is matched against fixed keys and never used as a path component (security §7).

### Wave 8: Cross-cutting & polish (measurement run; back pointer)

- [x] TASK-015: Run the boot-scope measurement and gate it <!-- TL decision eencinas 2026-12-04 ("si", option c): gate PASS, official reduction 31.23% (write mode at 9f03a04); verification note: --check gate PASS, match: no accepted by TL (measurement.md crowds the Knowledge query pack once indexed; follow-up slice context-pack-query-hygiene). Confidence 0.8; uncertainty: live pack outputs move with the index; QA probe QA-004 adoption check still expected match: no -->
  - **Type:** test
  - **File(s):** `.harness/specs/context-pack-boot-scope/measurement.md`
  - **Writable scope:** same as File(s) (exclusive in Wave 8)
  - **Description:** Precondition: the profile changes (TASK-003..006) and the tool (TASK-007..014) are committed — the after set reads tracked files at the recorded commit. The commit is the user's decision: if it is not there, stop and ask the user to request it; never commit on your own. Then run `node cli/bin/asdd.mjs kit measure-boot --slice context-pack-boot-scope` (writes the report), `… --slice context-pack-boot-scope --check` (must exit 0). (TL decision eencinas 2026-12-04, "ok": the live adoption `kit measure-boot --check` is removed from this task and covered by QA probe QA-004; Task Planning session 012.) If the ratio is < 0.25, record phase_blocked to the TL with the report; do not tune profiles or the method.
  - **Depends on:** TASK-003, TASK-004, TASK-005, TASK-006, TASK-014
  - **Acceptance:** `node cli/bin/asdd.mjs kit measure-boot --slice context-pack-boot-scope --check` exits 0 (gate PASS, match yes).
  - **Verification:**
    - `node cli/bin/asdd.mjs kit measure-boot --slice context-pack-boot-scope --check`
    - `test -s .harness/specs/context-pack-boot-scope/measurement.md`
  - **Requirement(s):** REQ-005, REQ-001, REQ-002
  - **Sub-Agent Context:** Run asdd knowledge sync --check first (live pack stdout; Uncertainty factor 2). A degraded pack is exit 2: re-sync the index, do not bypass.

- [x] TASK-016: Back pointer from adoption rule 10 to this slice (OQ-3 confirmed by TL 2026-12-04) <!-- confidence 0.95; uncertainty: the grep verification also matched pre-existing lines, so RED was proven by content (REQ-002/rule 10), not by exit code -->
  - **Type:** config
  - **File(s):** `docs/knowledge-base/slices/context-pack-adoption.md`
  - **Writable scope:** same as File(s) (exclusive in Wave 8)
  - **Description:** Add one line to the Knowledge agent entry of `docs/knowledge-base/slices/context-pack-adoption.md` stating that `context-pack-boot-scope` REQ-002 reverses Appendix A rule 10 of `.harness/specs/context-pack-adoption/requirements.md` for the Knowledge agent (registry.json and other slices' design.md leave its boot). Do not edit the closed spec `.harness/specs/context-pack-adoption/`.
  - **Depends on:** TASK-006
  - **Acceptance:** `grep -n "context-pack-boot-scope" docs/knowledge-base/slices/context-pack-adoption.md` prints the back-pointer line.
  - **Verification:**
    - `grep -n "context-pack-boot-scope" docs/knowledge-base/slices/context-pack-adoption.md`
  - **Requirement(s):** REQ-002
  - **Sub-Agent Context:** TRC-001 / OQ-3 design default, pending TL confirmation; if the TL picks the closed spec instead, this task is replanned.

---

## Collision scan (open slices, 2026-12-04)

Planned paths checked against `scope_paths` of every feature of non-DONE slices. Hits:

| Open slice (status) | Feature (status) | Shared path | Planned action |
|---|---|---|---|
| `telemetry-phase2` (in_progress) | TASK-005 (passing) | `package.json` | re-stamp at Wave 3 end (TASK-009) |
| `telemetry-phase2` (in_progress) | TASK-001 (passing) | `cli/registry/contribution-points.json` | re-stamp at Wave 4 end (TASK-011) |
| `microkernel-polish` (in_progress) | TASK-001, TASK-004 (passing) | `cli/registry/contribution-points.json` | re-stamp at Wave 4 end (TASK-011) |
| `microkernel-polish` (in_progress) | TASK-002, TASK-003 (passing) | `cli/test/registry.test.mjs` (TASK-002 also the registry) | re-stamp at Wave 4 end (TASK-011) |
| `cli-harness` (ABANDONED) | TASK-008/009/011 | `cli/README.md`, `package.json`, implementation profile | none (DRIFT-02 skips non-in_progress slices, `drift-lib.mjs:442`) |

DONE slice `context-pack-adoption` owns the profiles and `measure-boot-context.mjs` in passing features: historical
evidence, not re-stamped (`drift-lib.mjs:441-442`). Pre-existing: `kit regen --check` fails today only on `learn`
(`patterns.json` stale); TASK-011 regenerates it before the microkernel-polish re-stamp.

## QA handoff (QA phase, not tracker features)

- **QA-001 (NFR-001, OQ-1 default):** on a fresh index (`asdd knowledge sync --check` exit 0), 1 warm-up + 10 samples of
  `asdd context context-pack-boot-scope` followed by `asdd context "design decision ADR context-pack-boot-scope"`;
  p95 = sorted[ceil(0.95·n) − 1]; series and p95 in QA `evidence`; p95 > 3,000 ms is a finding routed to the TL.
- **QA-002 (REQ-003 AC1):** `git diff 63f08c8..HEAD -- cli/src/harness/context-pack.mjs` prints nothing.
- **QA-003 (REQ-005 AC5/AC6):** re-run both `--check` commands of TASK-015.
- **QA-004 (REQ-005 AC6 live, probe; TL decision (c)):** `node cli/bin/asdd.mjs kit measure-boot --check` on the
  adoption report; record before/after/match in QA `evidence`. `match: no` caused only by working-tree design globs or
  live pack growth (compare with the `63f08c8` module on the same tree) is a known limitation pending follow-up (b), not
  a FAIL of this slice; any other difference is a finding.

## Dependency Graph (Waves)

```mermaid
flowchart LR
  subgraph W1[Wave 1]
    TASK001
    TASK002
  end
  subgraph W2[Wave 2]
    TASK003
    TASK004
    TASK005
    TASK006
    TASK007
  end
  subgraph W3[Wave 3]
    TASK008
    TASK009
  end
  subgraph W4[Wave 4]
    TASK010
    TASK011
  end
  subgraph W5[Wave 5]
    TASK012
  end
  subgraph W6[Wave 6]
    TASK013
  end
  subgraph W7[Wave 7]
    TASK014
  end
  subgraph W8[Wave 8]
    TASK015
    TASK016
  end
  TASK001 --> TASK003
  TASK001 --> TASK004
  TASK001 --> TASK005
  TASK001 --> TASK006
  TASK002 --> TASK007
  TASK007 --> TASK008
  TASK001 --> TASK009
  TASK003 --> TASK009
  TASK004 --> TASK009
  TASK005 --> TASK009
  TASK006 --> TASK009
  TASK008 --> TASK010
  TASK007 --> TASK011
  TASK009 --> TASK011
  TASK010 --> TASK012
  TASK012 --> TASK013
  TASK011 --> TASK014
  TASK013 --> TASK014
  TASK003 --> TASK015
  TASK004 --> TASK015
  TASK005 --> TASK015
  TASK006 --> TASK015
  TASK014 --> TASK015
  TASK006 --> TASK016
```

## Requirements Coverage

| Requirement | Task(s) |
|---|---|
| REQ-001 | TASK-001, TASK-003, TASK-004, TASK-005, TASK-006, TASK-015 |
| REQ-002 | TASK-001, TASK-006, TASK-015, TASK-016 |
| REQ-003 | TASK-001 |
| REQ-004 | TASK-001, TASK-003, TASK-004, TASK-005, TASK-006, TASK-009 |
| REQ-005 | TASK-002, TASK-007, TASK-008, TASK-010, TASK-011, TASK-012, TASK-013, TASK-014, TASK-015 |

## Confidence

Task planning confidence 0.85 (QG-TPL-01..04 PASS). Uncertainty factors: (1) the ≥ 0.25 gate is unproven by a tool
run until TASK-015 (what-if 28.98%–30.33%); a FAIL routes to the TL, not to tuning. (2) TASK-015 needs a commit of the
profile and tool changes, which only the user can request. (3) The microkernel-polish re-stamp depends on
`kit regen --check`, today red on `learn` only. (4) OQ-1..3 planned on design defaults, pending TL confirmation.

> **QA follow-up (2026-12-04, TL option a):** UNCOV-001 fixed — `kit measure-boot --slice <id> --check` exits 1 when the
> report is missing (adoption mode unchanged; deviates from design.md:264, requirements take precedence). UNCOV-002 —
> TASK-001 test runs the REQ-001 AC2 grep over every `cli/agents/*.md`. UNCOV-003 (REQ-003 AC2, process rule) waived
> by the TL.
