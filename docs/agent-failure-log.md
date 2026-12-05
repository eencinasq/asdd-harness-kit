# Agent Failure Log

> Append here when an agent repeatedly fails on a slice and the slice is set to `blocked`.
> One entry per incident; keep it concise.

## Template

```
- **Date:** YYYY-MM-DD
- **Slice:** <slice-id>
- **Signature:** <check-or-area>:<short-kebab-cause>   (reuse the same value for the same failure)
- **Agent:** <agent-id>
- **Phase:** <phase>
- **Failure:** <what happened>
- **Remediation:** <what was tried / what fixed it>
```

## Incidents

- **Date:** 2026-10-28
- **Slice:** kit-hygiene
- **Agent:** asdd-task-planning
- **Phase:** task_planning
- **Signature:** tests:negated-assertion-ignored-by-errexit
- **Failure:** Seeding the kit's domain model in docs/architecture/ during Domain leaked it into installed projects, and `npm test` still passed: `! grep …` lines in scripts/test-install-into.sh (2) and scripts/test-lifecycle.sh (1) never fail under `set -e`.
- **Remediation:** Domain model staged in .harness/specs/kit-hygiene/ until REQ-011 lands; the negated assertions are rewritten in the REQ-002 task, and check-guidance rejects bare `!` assertions in kit test scripts.

- **Date:** 2026-10-28
- **Slice:** kit-hygiene
- **Agent:** claude
- **Phase:** task_planning
- **Signature:** git:committed-without-checking-branch
- **Failure:** Two commits meant for `main` landed on `fix/managed-runtime-files`; the branch had been switched outside the session and the agent did not run `git branch --show-current` before committing.
- **Remediation:** Tech Lead chose a fast-forward of `main` to the branch head. Agents check the current branch before every commit.

- **Date:** 2026-10-28
- **Slice:** kit-hygiene
- **Agent:** asdd-qa
- **Phase:** qa
- **Signature:** drift:req-id-collision-across-slices
- **Failure:** OBS-001 — DRIFT-04 counted REQ-006 and REQ-013 as covered because tests from earlier slices mention the same unnamespaced IDs.
- **Remediation:** QA counted coverage by hand and blocked. Candidate fix (separate slice): namespace REQ mentions per slice or restrict DRIFT-04 to the slice's own test files.

- **Date:** 2026-10-28
- **Slice:** kit-hygiene
- **Agent:** asdd-qa
- **Phase:** qa
- **Signature:** drift:priority-matrix-ignored
- **Failure:** OBS-002 — the requirement parser reports 13 MUST requirements; two are SHOULD in the priority matrix.
- **Remediation:** Recorded; fix belongs with OBS-001 in a drift slice.

- **Date:** 2026-10-28
- **Slice:** kit-hygiene
- **Agent:** asdd-implementation
- **Phase:** implementation
- **Signature:** planning:shared-files-across-serial-tasks
- **Failure:** TASK-003 edited files owned by TASK-001 (scripts/test-install-into.sh); DRIFT-02 reopened the earlier feature(s) and forced re-verification.
- **Remediation:** Re-verified and moved evidence_commit forward.

- **Date:** 2026-10-28
- **Slice:** kit-hygiene
- **Agent:** asdd-implementation
- **Phase:** implementation
- **Signature:** planning:shared-files-across-serial-tasks
- **Failure:** TASK-004 edited files owned by TASK-003 (asdd-implementation-agent.md, asdd-discovery-agent.md); DRIFT-02 reopened the earlier feature(s) and forced re-verification.
- **Remediation:** Re-verified and moved evidence_commit forward.

- **Date:** 2026-10-28
- **Slice:** kit-hygiene
- **Agent:** asdd-implementation
- **Phase:** implementation
- **Signature:** planning:shared-files-across-serial-tasks
- **Failure:** TASK-005 edited files owned by TASK-001, TASK-003, TASK-004 (test-install-into.sh, package.json, install-into.sh, implementation agent); DRIFT-02 reopened the earlier feature(s) and forced re-verification.
- **Remediation:** Re-verified and moved evidence_commit forward.

- **Date:** 2026-10-28
- **Slice:** kit-hygiene
- **Agent:** asdd-implementation
- **Phase:** implementation
- **Signature:** planning:shared-files-across-serial-tasks
- **Failure:** TASK-006 edited files owned by TASK-001, TASK-003, TASK-005 (test-install-into.sh, install-into.sh, package.json); DRIFT-02 reopened the earlier feature(s) and forced re-verification.
- **Remediation:** Re-verified and moved evidence_commit forward.

- **Date:** 2026-10-28
- **Slice:** kit-hygiene
- **Agent:** asdd-implementation
- **Phase:** implementation
- **Signature:** planning:shared-files-across-serial-tasks
- **Failure:** TASK-007 edited files owned by TASK-001, TASK-003 (quality-gates.project.md, session-loop.md); DRIFT-02 reopened the earlier feature(s) and forced re-verification.
- **Remediation:** Re-verified and moved evidence_commit forward.

- **Date:** 2026-10-28
- **Slice:** kit-hygiene
- **Agent:** asdd-implementation
- **Phase:** implementation
- **Signature:** planning:shared-files-across-serial-tasks
- **Failure:** TASK-008 edited files owned by TASK-001, TASK-005, TASK-006 (check-guidance.test.mjs, test-install-into.sh); DRIFT-02 reopened the earlier feature(s) and forced re-verification.
- **Remediation:** Re-verified and moved evidence_commit forward.

- **Date:** 2026-10-28
- **Slice:** kit-hygiene
- **Agent:** asdd-knowledge
- **Phase:** knowledge
- **Signature:** learning:escalation-counted-for-full-slices
- **Failure:** learning-lib counts lite escalation signals (E1…E5) for every slice; the full-mode kit-hygiene slice raised escalation:E1-scope-spread to ×4, inflating LP-a9dc05fe (SP-001).
- **Remediation:** Recorded; fix in a follow-up slice (count escalation signals only while the slice is lite).

- **Date:** 2026-10-28
- **Slice:** jev-module
- **Agent:** asdd-implementation
- **Phase:** implementation
- **Signature:** drift:done-slice-features-reopened
- **Failure:** Editing scripts/test-install-into.sh (jev-module TASK-001) reopened passing features of the DONE slice kit-hygiene through DRIFT-02; jev-module could not mark features passing until the old slice was re-verified.
- **Remediation:** Re-verified kit-hygiene features at the new commit.

- **Date:** 2026-10-28
- **Slice:** jev-module
- **Agent:** asdd-implementation
- **Phase:** implementation
- **Signature:** drift:done-slice-features-reopened
- **Failure:** Editing scripts/install-into.sh, package.json (jev-module TASK-003) reopened passing features of the DONE slice kit-hygiene through DRIFT-02; jev-module could not mark features passing until the old slice was re-verified.
- **Remediation:** Re-verified kit-hygiene features at the new commit.

- **Date:** 2026-10-28
- **Slice:** jev-module
- **Agent:** asdd-implementation
- **Phase:** implementation
- **Signature:** drift:done-slice-features-reopened
- **Failure:** Editing scripts/test-install-into.sh (jev-module TASK-001, log-leak assertions) reopened passing features of the DONE slice kit-hygiene through DRIFT-02; jev-module could not mark features passing until the old slice was re-verified.
- **Remediation:** Re-verified kit-hygiene features at the new commit.

- **Date:** 2026-10-28
- **Slice:** jev-module
- **Agent:** asdd-implementation
- **Phase:** implementation
- **Signature:** distribution:kit-log-seeded-into-projects
- **Failure:** The installer seeded the kit's own docs/agent-failure-log.md (with kit slice history) into projects, so a fresh project's learning loop warned about the kit's patterns.
- **Remediation:** Logs seed from scripts/templates/docs/; kit logs excluded from npm (jev-module TASK-003).

- **Date:** 2026-10-28
- **Slice:** jev-module
- **Agent:** asdd-implementation
- **Phase:** implementation
- **Signature:** drift:done-slice-features-reopened
- **Failure:** jev-module TASK-005 (shared docs) and TASK-006 (budget binding) reopened kit-hygiene TASK-001/003/005/007 through DRIFT-02.
- **Remediation:** One re-verification pass at f0fd4e5.

- **Date:** 2026-10-28
- **Slice:** jev-module
- **Agent:** asdd-implementation
- **Phase:** implementation
- **Signature:** drift:done-slice-features-reopened
- **Failure:** jev-module QA coverage tests in scripts/test-install-into.sh reopened kit-hygiene TASK-001/005/006/008 through DRIFT-02.
- **Remediation:** Re-verified at 5eb0933.


- **Date:** 2026-11-28
- **Slice:** context-pack
- **Agent:** asdd-implementation
- **Phase:** implementation
- **Signature:** design:vendor-closure-premise-false
- **Failure:** TASK-001 extracted `checkKnowledgeIndex` into `cli/src/harness/knowledge-check.mjs` as ADR-002 decided, but `sync-knowledge.mjs` is itself vendored into tools/spec-drift, tools/jev-gate and tools/knowledge. `asdd kit vendor --check` exits 1 (knowledge-check.mjs missing, sync-knowledge.mjs stale). ADR-002 D4 rated the option "not in any closure".
- **Remediation:** Escalated to TL: approve `asdd kit vendor` (6 tools/ files) or revise ADR-002. Feature left blocked.

- **Date:** 2026-11-28
- **Slice:** context-pack
- **Agent:** asdd-implementation
- **Phase:** implementation
- **Signature:** codegraph:cli-transient-wal-writes-under-read-only-req
- **Failure:** TASK-002 H-4 probe: codegraph 1.6.2 `status|files|query|context` open `.codegraph/codegraph.db` writable in WAL mode and create+delete `-wal`/`-shm` on each call (dir mtime changes), so REQ-012 AC1 ("create, modify, or delete no file in .codegraph/") fails with the daemon stopped. CODEGRAPH_NO_DAEMON=1 and other env switches do not help.
- **Remediation:** Escalated under REQ-012 AC1 per H-4; requirement not weakened. Options for PO/TL: read the SQLite index read-only in-process (ADR-003 change), or amend REQ-012 AC1 to exclude transient SQLite sidecars. Feature left blocked.

- **Date:** 2026-11-29
- **Slice:** context-pack
- **Agent:** asdd-implementation
- **Phase:** implementation
- **Signature:** planning:scope-missing-mechanical-consequence
- **Failure:** TASK-003 added `commands.harness.context`; `cli/test/registry.test.mjs:366` hard-codes 30 harness commands (now 31), and `asdd kit self` rewrites `.harness/config/installed-versions.json`. Neither path is in TASK-003 `scope_paths` (the plan listed only `.harness/config/contribution-points.json` as the generated copy).
- **Remediation:** Escalated to TL for scope approval of both paths; TASK-003 left blocked with its implementation in the working tree.

- **Date:** 2026-12-04
- **Slice:** context-pack-adoption
- **Agent:** asdd-implementation
- **Phase:** implementation
- **Signature:** planning:scope-missing-mechanical-consequence
- **Failure:** TASK-016 registered `kit.measure-boot`; `cli/test/registry.test.mjs:367` hard-codes 9 kit commands (now 10). TASK-002 added `cli/test/fixtures/telemetry/claude/subagentstop-2.1.283.json`, which `cli/src/harness/telemetry-observe.test.mjs` enumerates and needs an `EXPECTED` entry for. Neither test file was in the task `scope_paths`.
- **Remediation:** Coordinator widened TASK-016 and TASK-002 `scope_paths` by the one test file each (notes on the features) and fixed the expectation mechanically; TL acknowledgement requested.

- **Date:** 2026-12-04
- **Slice:** context-pack-adoption
- **Agent:** asdd-implementation
- **Phase:** implementation
- **Signature:** design:always-loaded-steering-budget-exceeded
- **Failure:** TASK-025 documented `context_refs` in `cli/steering/manifest.md` (`inclusion: always`, +~376 bytes) as design 2 / tasks.md required. `cli/test/guidance.test.mjs:114` (kit-hygiene REQ-013) caps always-loaded steering plus AGENTS.md below 36,627 bytes; it is now 36,988 (headroom before this slice was ~15 bytes), so `npm test` fails. No always-loaded wording of the attribute fits.
- **Remediation:** Escalated to Design/TL; not worked around (no trimming of other steering, no budget change). Options: (a) move the attribute's documentation to an `auto` steering file (e.g. `knowledge.md`, next to KNO-08) and keep manifest.md unchanged; (b) TL raises the REQ-013 budget via a kit-hygiene amendment; (c) shorten other always-loaded text under a separate slice. TASK-025 set to blocked.

- **Date:** 2026-12-04
- **Slice:** context-pack-adoption
- **Agent:** asdd-implementation
- **Phase:** implementation
- **Signature:** design:measurement-generated-state-exclusion-flips-gate
- **Failure:** QA F-02 fix (TASK-016 reopened): `asdd kit measure-boot` now reads every set file that is tracked at the measured commit through `git cat-file`, and drops untracked, generated files from both sides (listed in a new measurement.md section). The excluded files are `.harness/state/registry.json` and the 8 baseline slices' `manifest.json`, all gitignored. `registry.json` is the largest reference read that 10 profiles drop, so excluding it removes most of the measured saving: before 3,927,820, after 4,100,913, reduction -4.41%, REQ-006 gate FAIL. Earlier runs, which read the working tree: 19.33% (old rules), about 6.28% with rule 10 (QA estimate).
- **Remediation:** Escalated to TL/PO; TASK-016 blocked, TASK-031 not re-run, and measurement.md left as it was. Options: (a) keep the exclusion and accept a gate FAIL; (b) pin generated files: write mode records each untracked file's byte count in measurement.md, and `--check` reuses the recorded count, so registry.json still counts on both sides and the totals reproduce after `asdd sync`; (c) revert to working-tree reads and leave F-02 open.

- **Date:** 2026-12-04
- **Slice:** context-pack-boot-scope
- **Agent:** asdd-implementation
- **Phase:** implementation
- **Signature:** design:adoption-check-live-inputs-not-reproducible
- **Failure:** TASK-007 (method table, adoption entry as default) passes its tests (5/5, module 34/34), but its verification `asdd kit measure-boot --check` exits 1 with `gate: PASS` and `match: no` (before 4,719,052 / after 4,427,432 vs the report's 4,648,148 / 4,356,055). The 63f08c8 module gives the same output on the same tree, so the code change is not the cause. Two live inputs move the adoption totals after the report was written. First, the Knowledge before set expands `.harness/specs/*/design.md` from the working tree, and an untracked file is read live because it is not in the Pinned table. The new `context-pack-boot-scope/design.md` adds 8 pairs x 8,863 tokens. Second, the `asdd context` stdout grew by 473 tokens. REQ-005 AC6 ("exit 0 on that report at its recorded commit") cannot be reproduced once a later slice adds a design.md or the index changes. A user commit does not fix it, because the recorded commit stays 2d7484b.
- **Remediation:** Escalated to the TL. TASK-007 is blocked, and TASK-008 and TASK-010..014 are not started. The adoption report was not rewritten and no workaround was applied. Options: (a) after the user commits, rewrite the adoption report in write mode, which edits the DONE slice's evidence and holds only until the next design.md or index change; (b) a Design amendment that resolves set globs against the recorded commit's tracked tree and pins per-slice pack tokens in the report, so `--check` reproduces; (c) a Task Planning amendment that replaces the live adoption `--check` in TASK-007/014 with a deterministic check (adoption result of the new module deep-equals the 63f08c8 module's; byte-identical adoption render), leaving the AC6 live match to QA after (a) or (b).

- **Date:** 2026-11-26
- **Slice:** qa-studio
- **Agent:** asdd-task-planning
- **Phase:** task_planning
- **Signature:** test-suite:latency-p99-under-parallel-load
- **Failure:** SP-002 full suite (`npm test`, Node 22.23.3, 2 runs, 500/503) fails the same 3 latency assertions (p99 ≤ 50 ms): `cli/src/harness/command-gate.test.mjs:413` (111.7 ms), `telemetry-lib.test.mjs:307` (76.1 ms), `telemetry-observe.test.mjs:503` (93.2 ms). All three pass in isolation; they are timing-sensitive under parallel load, from other slices, not qa-studio defects.
- **Remediation:** Re-run 2026-11-26 on an idle machine still failed (499/503, now 4 latency tests incl. `telemetry-lib.test.mjs` emit-never-perturbs). An override does not lift a BLOCK (QG-GATE-05), so the latency tests must be fixed (hotfix slice) before qa-studio task planning is re-evaluated. Fixed by slice `latency-tests-hotfix`: the three files run in a serial `node --test --test-concurrency=1` step of `npm test`; full suite 503/503.

- **Date:** 2026-11-26
- **Slice:** qa-studio
- **Agent:** asdd-implementation
- **Phase:** implementation
- **Signature:** perf:qa-coverage-sync-budget-under-load
- **Failure:** TASK-083 `test/perf-tools.e2e-spec.ts` (500 cases, 5,000 Allure results, over stdio): `qa_coverage` took 10,900 ms and 10,616 ms in two coordinator runs (budget 10,000 ms; one further run 7,851 ms; worker runs 5,497–8,164 ms). The second failing test is a consequence (server logged `budget_exceeded`). Machine load average 7–10 from other processes. Worker profile: about 5.3 s of 6.7 s server wall time is idle waiting on async fs; each result read makes about 6 fs calls through `NodeProjectFs` (stat, realpath, open, fstat, read, close) queued on libuv's 4-thread pool. Coverage CPU work is under 1 s.
- **Remediation:** TASK-083 set `blocked` after two failures (session loop). Needs a Tech Lead decision: a perf fix in AD01/AD02 (fewer fs calls per result file, e.g. realpath once per results folder and a single open+read, or a larger UV threadpool), or a budget measured on an idle machine. qa-studio code otherwise correct (TASK-058 `check` 15 s budget passes).

## 2026-11-26 qa-studio TASK-114: qa_coverage perf regression

**Signature:** qa-studio-perf-qa_coverage-over-10s-budget
**Author:** asdd-implementation-agent
**Model/Tool:** claude-opus-5-5
- In the full regression, `pnpm test:e2e` fails REQ-005 c7. qa_coverage takes 11.1–14.5 s on 500 cases and 5,000 results; at TASK-083 it took 4.2–5.1 s at the same load. REQ-001 c4 fails as a cascade, through the shared stderr `budget_exceeded`.
- Source changes on the coverage path after TASK-083 are the suspects: redaction.ts with the letter-only handles, the adapters, and result-presenter. A read-only diagnosis has been dispatched. The budget and the tests are not loosened.
