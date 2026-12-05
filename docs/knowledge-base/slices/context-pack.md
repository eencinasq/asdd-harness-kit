# Slice notes: context-pack — `asdd context`, a budgeted spec-vs-code Context pack

**Author:** asdd-knowledge-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent; `asdd learn`, `asdd knowledge status|sync`, `node cli/src/harness/context-pack.mjs`, `scope-lib.mjs` `evidenceHash` recompute, grep/sed reads)
**Date:** 2026-11-29
**Phase:** knowledge (after QA PASSED_WITH_WARNINGS, TL override session 021)

Inputs: requirements.md 1.3.0, design.md 1.0.0 (ADR-005 amended inline), tasks.md 1.0.0,
spec-coverage-report.md (QA), sessions 001–021, `docs/agent-failure-log.md` (3 context-pack entries),
`docs/dissent-log.md` (no context-pack entry), `asdd learn` (58 patterns).

## Lessons

### L-1 — A manual end-to-end run on the real repository found two defects 106 unit tests missed

- **What happened.** After TASK-001..015 were passing (106 tests at the time), the PO ran `asdd context` on this
  repository. Two defects showed up that no fixture had exercised:
  1. **"Code file" by extension counted `.json`/`.yml`.** `codegraph files --json` lists those files with 0
     symbols, so `package.json` and `cli/registry/contribution-points.json` got a false `gap` (REQ-004 AC4) that
     rolled up (REQ-005 AC3/AC4) to Features and Requirements that are implemented.
  2. **The dropped-id list was unbounded.** Every dropped id was printed, so the pack grew as the budget shrank
     (query mode: 0 kept, 684 dropped, 11.3K estimated tokens against a budget of 8,000) — the opposite of the
     budget's purpose.
- **Fix.** Requirements 1.3.0 (PO "si, corregí", before QA): Definitions "Code file" counts an extension only if
  the Codegraph index lists a symbol in some file with it; REQ-008 AC1/AC2/AC4 and Definitions "Estimated tokens" /
  "Dropped summary" use a bounded summary (count, count per type, first 20 ids). Design ADR-005 amendment
  (design.md §11, "Amendment (2026-11-29, requirements 1.3.0)"): bounded dropped summary and a linear scan over k
  instead of the binary search (the `(+m more)` tail vanishes at 20 or fewer dropped items, so size is not monotone in k). Tests `1.3.0 REQ-004 AC4 …` and
  `1.3.0 REQ-008 AC1 AC2 …` in `cli/src/harness/context-pack.test.mjs`; 108/108 at QA.
- **Root cause.** Fixtures were built from the spec's mental model (code files = files with symbols; small packs),
  not from the real index. The definition of "code file" was a Design proxy (extension) that the real index
  contradicted, and the budget property ("smaller budget → output no larger") was never stated as a test.
- **Lesson (changes future decisions).** For a command whose input is the repository's own indexes, plan one
  end-to-end task that runs the command on this repository (or a byte copy) and asserts output properties, before
  QA, and state monotone/size properties of a budget as tests (output size non-increasing as the budget falls).
  Not a pattern yet (one occurrence, no `LP-*`); no steering proposal per QG-LEARN-02.

### L-2 — JSON `over_budget: true` vs `false` byte-length asymmetry (OBS-004, pending PO reading)

- Over budget is judged on the unflagged k = 0 output. `true` is 1 byte shorter than `false`, so at a 4-byte
  boundary a pack can print `"over_budget":true` while its printed size equals the budget
  (`cli/src/harness/context-pack.mjs:827` builds the suffix; the sweep test asserts `sizes[0] > budget`).
- Consistent with REQ-008 AC4 read as "the mandatory parts alone exceed the budget". **Pending:** the PO confirms
  that reading (no change if confirmed). If the PO reads AC4 as "the printed pack exceeds the budget", the fix is
  to judge on the flagged output.
- **Lesson.** A self-describing output field whose own length depends on its value must be measured after it is
  set, or the spec must say which rendering is measured.

### L-3 — Design premises not verified at the code path cost two implementation blocks

From the failure log (2026-11-28/29, sessions 017–018): ADR-002 assumed `sync-knowledge.mjs` was in no vendored
closure (it is vendored into three `tools/` closures; resolved by `asdd kit vendor`, 6 files); REQ-012 AC1 assumed
codegraph 1.6.2 reads are file-system neutral (it creates/deletes SQLite `-wal`/`-shm` per call; resolved by
requirements 1.2.0); TASK-003 scope missed the mechanical consequences of adding a command
(`cli/test/registry.test.mjs` count, `cli/test/full-pipeline.sh`, `.harness/config/installed-versions.json`).
Each was escalated, not worked around. Lesson: run `asdd kit vendor --check` and a probe of external tools during
Design, not first in Implementation. No open `LP-*` carries these signatures today.

## Cross-slice conflict / follow-up — `stale` through shared files (OBS-001)

- **Observed (reproduced 2026-11-29 after `asdd knowledge sync`, `node cli/src/harness/context-pack.mjs
  context-pack --budget 40000`).** The pack marks context-pack TASK-001/002/003/015, their files
  (`package.json`, `cli/README.md`, `cli/src/harness/sync-knowledge.mjs` + test,
  `cli/registry/contribution-points.json`, `.harness/config/contribution-points.json`) and REQ-003/007/009/012
  `stale`, although each of those four context-pack Features recomputes to its recorded `evidence_hash`.
- **Mechanism.** REQ-004 AC1 channel 1 (design §3.4 step 2): a file is `stale` when any Feature covering it has a
  stale evidence hash. A recompute with `scope-lib.mjs` `evidenceHash` over all `.harness/features/*.features.json`
  finds **34 stale Features in 23 other slices** (22 DONE, 1 ABANDONED: cli-harness) that cover at least one of
  these files — e.g. platform-contract TASK-001..006 (`cli/registry/contribution-points.json`), cli-args
  TASK-001/002, agents-spec TASK-005, asdd-p0..p4, intent-intake TASK-004, skills-spec TASK-006,
  telemetry-emitters TASK-014. These files are hubs: every slice that adds a command or a test edits them, and
  each edit stales every finished owner. context-pack's own edits to them are part of why those hashes no longer
  match.
- **Classification.** Not a defect: spec-conformant (TL override session 021). Not an incompatible change to a
  domain entity by two in-progress slices, so no `dissent` session was written (it would add an `E4-dissent`
  escalation signal and a WARN to DONE slices that have no open work). Recorded here as a follow-up.
- **Follow-up (1) — owner attribution in the pack.** When `stale` reaches a file through channel 1, the pack names
  the owner Feature(s) whose evidence is stale (`slice_id:feature_id`), so a reader can tell "my slice is stale"
  from "a neighbour's tracker is stale". Optionally: a bound on owners printed, like the dropped summary.
  This changes the `asdd context` output (REQ-004/REQ-010), which `context-pack-adoption` lists as out of scope
  ("the `asdd context` command itself"). **Recommendation:** a new small intent, or a context-pack spec amendment
  through the Spec agent, landing **before** `context-pack-adoption` makes agents boot from the pack — otherwise
  every agent's boot pack shows false `stale` on hub files.
- **Follow-up (2) — tracker hygiene for stale Features in finished slices.** Re-stamp the 34 Features by re-running
  their own unchanged `verification` (the remediation used in the failure log, "Re-verified at …"), or decide a
  policy that Features of DONE/ABANDONED slices do not feed channel 1. The policy option changes REQ-004 AC1 and
  belongs with follow-up (1); the re-stamp is squad hygiene. **Recommendation:** a separate hygiene intent (as
  kit-hygiene was), not `context-pack-adoption`. Related pattern: LP-f374bf6d (`sensor:DRIFT-02`, escape ×13,
  SP-005 ineffective, SP-011 proposed) is the same hub-file staleness seen from DRIFT-02.

## Doc corrections (OBS-005, OBS-003) — applied

Applied 2026-11-29 by the main session with TL approval (the Knowledge agent's profile does not edit `design.md` or
`tasks.md`): design.md and tasks.md header `Requirements version: 1.3.0`; chunk field `node_id` → `node` in design.md
§3.3 and tasks.md TASK-005; tasks.md REQ-012 AC references mapped to 1.2.0+ numbering (AC2→AC3 … AC5→AC6,
`AC1–AC5` → `AC1–AC6`) and the "predate 1.2.0" note removed. tasks.md:70–73 (TASK-002 Test 1) keeps its 1.1.0
description text; the test itself uses 1.2.0 (tasks.md:66 note).

Still open: Validation agent re-run on the 1.2.0/1.3.0 delta (OBS-005; TL accepted it as not re-validated).

## Confidence watchdog (INFO, QG-DEC-10)

Discovery 0.87 → Spec 0.87 → Validation 0.85 → Domain 0.90 → Design 0.88 → Task planning 0.87 → Implementation 0.87
(TASK notes 0.85–0.88). Flat trend, no phase under 0.85. Uncertainty debt root cause: external-tool behavior
(codegraph 1.6.2 empty-query dump, WAL sidecars) and the real repository's index shape were assumptions until
Implementation and the manual run (L-1, L-3).

## Learning loop

- `asdd learn`: 58 patterns, 4 open — LP-eb7bb53b (`command:rm -rf`), LP-b05001e2 (`warn:CONVERGE-02`, examples
  cite REQ-014/016/026, not context-pack's REQ-001..012), LP-c5d0eb9a (`git push --force`), LP-e19c5fd7 (`sudo`);
  each has `slices: []`. None was contributed by context-pack (QG-LEARN-04 satisfied).
- context-pack contributed to LP-262b4267 (`override:qa`, noise) → SP-015 `proposed`, and LP-b1ebd24a
  (`override:validation`, noise) → SP-014 `proposed`; both await the Tech Lead. Ten more context-pack patterns are
  `watching` (below threshold).

## Environment note

The globally installed `asdd` is 3.14.0 and has no `context` command (`unknown command: context`); the repository
is 3.15.0 and runs it through `node cli/src/main.mjs context …` or `node cli/src/harness/context-pack.mjs …`.

## Amendment 2026-12-05 (requirements 1.5.0/1.5.1, design 1.1.0) closed

**Author:** asdd-knowledge-agent
**Model/Tool:** claude-opus-5-5
**Date:** 2026-12-05

Amendment `.harness/specs/context-pack/amendments/2026-12-05T00-34-58-856Z.md` (REQ-008 AC1 fit rule, AC2/AC4/AC5/AC6,
Definitions "Generated report item" and "Cut order"; design section 3.5 and ADR-005 pointing to
`context-pack-query-hygiene` ADR-001). It was built, tested, and verified by slice `context-pack-query-hygiene`. Its
QA session 021 is the verification evidence: `context-pack.test.mjs` 129/129, 8/8 Knowledge query packs at 7,983–8,000
estimated tokens, 0 Report-before-spec violations, and p95 656 ms. Lessons and findings are in
`docs/knowledge-base/slices/context-pack-query-hygiene.md`. The knowledge `phase_completed` session of this slice returns
it to DONE.
