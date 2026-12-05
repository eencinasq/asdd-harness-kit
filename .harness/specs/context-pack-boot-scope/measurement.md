# Boot-context measurement (context-pack-adoption REQ-006)

- Commit: `9f03a04399f5358c49578127e6b0bc0271bbba81` (`git rev-parse HEAD`)
- Method: `context-pack-boot-scope`
- Generated: 2026-12-04T15:58:03.329Z
- Pairs: 88 (baseline slices x slice-mode profiles)
- After set: `asdd context <slice> --budget 8000` stdout + kept reads (Appendix A rule 8)
- Estimated tokens: ceil(UTF-8 bytes / 4) per file (reading B4/F-02 option b: tracked files at the commit, untracked files by pinned bytes), summed per pair

## Totals (gated: reduction >= 25%, unrounded)

- Before sum: 4821412
- After sum: 3315790
- Actual reduction: 31.23%
- Ratio (unrounded): 0.31227822886739404
- Gate: PASS (reduction >= 25%, ratio 0.312278 unrounded)

## Tag-scoped steering sets

| profile | phase | files |
|---|---|---|
| asdd-validation-agent | validation | README.md, controls.md, knowledge.md, manifest.md, quality-gates.md, quality-gates.phases.md, quality-gates.project.md, security-rules.md, session-loop.md, skills.md |
| asdd-domain-agent | domain | README.md, controls.md, domain-layer.md, domain-layer.project.md, manifest.md, quality-gates.md, quality-gates.phases.md, security-rules.md, session-loop.md, skills.md |
| asdd-design-agent | design | README.md, controls.md, design-system.md, domain-layer.md, domain-layer.project.md, manifest.md, quality-gates.md, quality-gates.phases.md, security-rules.md, session-loop.md, skills.md, tech.md |
| asdd-task-planning-agent | task_planning | README.md, controls.md, domain-layer.md, domain-layer.project.md, knowledge.md, manifest.md, quality-gates.exec.md, quality-gates.md, quality-gates.phases.md, quality-gates.project.md, security-rules.md, session-loop.md, skills.md, tech.md |
| asdd-implementation-agent | implementation | README.md, controls.md, domain-layer.md, domain-layer.project.md, knowledge.md, manifest.md, quality-gates.exec.md, quality-gates.md, quality-gates.project.md, security-rules.md, session-loop.md, skills.md, spec-drift.md, tech.md |
| asdd-refactor-agent | refactor | README.md, controls.md, domain-layer.md, domain-layer.project.md, knowledge.md, manifest.md, quality-gates.exec.md, quality-gates.md, quality-gates.project.md, security-rules.md, session-loop.md, skills.md, spec-drift.md |
| asdd-knowledge-agent | knowledge | README.md, controls.md, knowledge.md, manifest.md, quality-gates.learn.md, quality-gates.md, security-rules.md, session-loop.md, skills.md |

## Profiles whose after exceeds before

| slice | profile | before | after | label |
|---|---|---|---|---|
| context-pack | asdd-qa-agent | 35718 | 43484 | known increase (PO Q5) |
| mutation-testing | asdd-qa-agent | 9398 | 17378 | known increase (PO Q5) |
| cli-args | asdd-qa-agent | 6139 | 14124 | known increase (PO Q5) |
| telemetry-emitters | asdd-qa-agent | 56851 | 64415 | known increase (PO Q5) |
| platform-contract | asdd-qa-agent | 5842 | 6421 | known increase (PO Q5) |
| kit-hygiene | asdd-qa-agent | 11737 | 19703 | known increase (PO Q5) |
| cost-metrics | asdd-qa-agent | 6659 | 14596 | known increase (PO Q5) |
| tracker-binding | asdd-qa-agent | 6455 | 10104 | known increase (PO Q5) |

## Per-pair tokens

| slice | profile | before | after |
|---|---|---|---|
| context-pack | asdd-discovery-agent | 59382 | 46459 |
| context-pack | asdd-lite-agent | 56755 | 43832 |
| context-pack | asdd-spec-agent | 54012 | 52064 |
| context-pack | asdd-validation-agent | 67949 | 52466 |
| context-pack | asdd-domain-agent | 52445 | 46108 |
| context-pack | asdd-design-agent | 75746 | 60346 |
| context-pack | asdd-task-planning-agent | 71147 | 60707 |
| context-pack | asdd-implementation-agent | 90635 | 70650 |
| context-pack | asdd-qa-agent | 35718 | 43484 |
| context-pack | asdd-refactor-agent | 45648 | 43750 |
| context-pack | asdd-knowledge-agent | 150132 | 73615 |
| mutation-testing | asdd-discovery-agent | 40903 | 28194 |
| mutation-testing | asdd-lite-agent | 33393 | 20684 |
| mutation-testing | asdd-spec-agent | 36682 | 34948 |
| mutation-testing | asdd-validation-agent | 52196 | 36927 |
| mutation-testing | asdd-domain-agent | 40082 | 33959 |
| mutation-testing | asdd-design-agent | 53016 | 37830 |
| mutation-testing | asdd-task-planning-agent | 40788 | 30562 |
| mutation-testing | asdd-implementation-agent | 56695 | 36924 |
| mutation-testing | asdd-qa-agent | 9398 | 17378 |
| mutation-testing | asdd-refactor-agent | 30523 | 28839 |
| mutation-testing | asdd-knowledge-agent | 144128 | 57722 |
| cli-args | asdd-discovery-agent | 37978 | 25274 |
| cli-args | asdd-lite-agent | 30929 | 18225 |
| cli-args | asdd-spec-agent | 32364 | 30635 |
| cli-args | asdd-validation-agent | 48034 | 32770 |
| cli-args | asdd-domain-agent | 37328 | 31210 |
| cli-args | asdd-design-agent | 47849 | 32668 |
| cli-args | asdd-task-planning-agent | 39237 | 29016 |
| cli-args | asdd-implementation-agent | 53593 | 33827 |
| cli-args | asdd-qa-agent | 6139 | 14124 |
| cli-args | asdd-refactor-agent | 28320 | 26641 |
| cli-args | asdd-knowledge-agent | 142577 | 54694 |
| telemetry-emitters | asdd-discovery-agent | 72955 | 59830 |
| telemetry-emitters | asdd-lite-agent | 67177 | 54052 |
| telemetry-emitters | asdd-spec-agent | 75806 | 73656 |
| telemetry-emitters | asdd-validation-agent | 88891 | 73206 |
| telemetry-emitters | asdd-domain-agent | 71388 | 64849 |
| telemetry-emitters | asdd-design-agent | 97102 | 81500 |
| telemetry-emitters | asdd-task-planning-agent | 87589 | 76947 |
| telemetry-emitters | asdd-implementation-agent | 109070 | 88883 |
| telemetry-emitters | asdd-qa-agent | 56851 | 64415 |
| telemetry-emitters | asdd-refactor-agent | 59546 | 57446 |
| telemetry-emitters | asdd-knowledge-agent | 149702 | 78725 |
| platform-contract | asdd-discovery-agent | 37845 | 17735 |
| platform-contract | asdd-lite-agent | 31066 | 10956 |
| platform-contract | asdd-spec-agent | 32234 | 23099 |
| platform-contract | asdd-validation-agent | 47939 | 25269 |
| platform-contract | asdd-domain-agent | 36770 | 23246 |
| platform-contract | asdd-design-agent | 47846 | 25259 |
| platform-contract | asdd-task-planning-agent | 38471 | 20844 |
| platform-contract | asdd-implementation-agent | 53290 | 26118 |
| platform-contract | asdd-qa-agent | 5842 | 6421 |
| platform-contract | asdd-refactor-agent | 27854 | 18769 |
| platform-contract | asdd-knowledge-agent | 143040 | 47765 |
| kit-hygiene | asdd-discovery-agent | 44590 | 31867 |
| kit-hygiene | asdd-lite-agent | 37307 | 24584 |
| kit-hygiene | asdd-spec-agent | 39398 | 37650 |
| kit-hygiene | asdd-validation-agent | 54621 | 39338 |
| kit-hygiene | asdd-domain-agent | 40927 | 34790 |
| kit-hygiene | asdd-design-agent | 54661 | 39461 |
| kit-hygiene | asdd-task-planning-agent | 44870 | 34630 |
| kit-hygiene | asdd-implementation-agent | 62214 | 42429 |
| kit-hygiene | asdd-qa-agent | 11737 | 19703 |
| kit-hygiene | asdd-refactor-agent | 31499 | 29801 |
| kit-hygiene | asdd-knowledge-agent | 145565 | 59210 |
| cost-metrics | asdd-discovery-agent | 37574 | 24822 |
| cost-metrics | asdd-lite-agent | 31938 | 19186 |
| cost-metrics | asdd-spec-agent | 32349 | 30572 |
| cost-metrics | asdd-validation-agent | 48478 | 33166 |
| cost-metrics | asdd-domain-agent | 37121 | 30955 |
| cost-metrics | asdd-design-agent | 48975 | 33746 |
| cost-metrics | asdd-task-planning-agent | 39030 | 28761 |
| cost-metrics | asdd-implementation-agent | 54037 | 34223 |
| cost-metrics | asdd-qa-agent | 6659 | 14596 |
| cost-metrics | asdd-refactor-agent | 28795 | 27068 |
| cost-metrics | asdd-knowledge-agent | 143228 | 56168 |
| tracker-binding | asdd-discovery-agent | 37225 | 20185 |
| tracker-binding | asdd-lite-agent | 31701 | 14661 |
| tracker-binding | asdd-spec-agent | 32293 | 26228 |
| tracker-binding | asdd-validation-agent | 48422 | 28822 |
| tracker-binding | asdd-domain-agent | 37170 | 26716 |
| tracker-binding | asdd-design-agent | 48718 | 29201 |
| tracker-binding | asdd-task-planning-agent | 38596 | 24039 |
| tracker-binding | asdd-implementation-agent | 53498 | 29396 |
| tracker-binding | asdd-qa-agent | 6455 | 10104 |
| tracker-binding | asdd-refactor-agent | 28643 | 22628 |
| tracker-binding | asdd-knowledge-agent | 143123 | 51562 |

## Cost by phase (reported, not gated)

Pre-adoption snapshot (2026-11-29T23:52Z, discovery gate evidence), reported, not gated:

| phase | input | output | cache_read | cache_write | usd |
|---|---|---|---|---|---|
| null | 3510 | 1249418 | 665341521 | 7897278 | null |
| knowledge | 154 | 44456 | 17468417 | 369418 | null |
| totals | 3664 | 1293874 | 682809938 | 8266696 | null |

Current `asdd status --metrics --json` `cost.by_phase` at 2026-12-04T15:58:03.329Z, reported, not gated:

| phase | input | output | cache_read | cache_write | usd |
|---|---|---|---|---|---|
| null | 5102 | 1776364 | 766438698 | 13577576 | null |
| discovery | 384 | 105789 | 54998463 | 707168 | null |
| knowledge | 196 | 57577 | 18306465 | 431624 | null |
| validation | 198 | 85061 | 8204048 | 547339 | null |
| qa | 106 | 37998 | 3091036 | 461900 | null |
| design | 58 | 34125 | 1669137 | 90993 | null |
| spec | 38 | 23445 | 1070237 | 86358 | null |

Usage window limit: `cost.by_phase` counts only usage in the last 64 MiB of `.harness/state/telemetry/spans.jsonl` (design ADR-006, about 160 active days at the 2026-11 rate of at most 0.4 MB/day); older usage is not counted.

## Pinned (not tracked at the measured commit)

Rule (reading B4/F-02 option b): a set file not tracked at the measured commit is counted from these recorded bytes; --check reuses these counts instead of reading the working tree.

| path | bytes |
|---|---|
| `.harness/state/registry.json` | 38855 |
| `.harness/state/slices/cli-args/manifest.json` | 3594 |
| `.harness/state/slices/context-pack/manifest.json` | 24122 |
| `.harness/state/slices/cost-metrics/manifest.json` | 6198 |
| `.harness/state/slices/kit-hygiene/manifest.json` | 15547 |
| `.harness/state/slices/mutation-testing/manifest.json` | 9797 |
| `.harness/state/slices/platform-contract/manifest.json` | 5447 |
| `.harness/state/slices/telemetry-emitters/manifest.json` | 32096 |
| `.harness/state/slices/tracker-binding/manifest.json` | 5777 |

## Per-pair file lists

### context-pack x asdd-discovery-agent

Before (59382 tokens):

- `.harness/features/context-pack.features.json` 7319
- `.harness/specs/context-pack/anti-patterns.md` 949
- `.harness/specs/context-pack/capability.md` 2764
- `.harness/specs/context-pack/glossary.md` 1283
- `.harness/specs/context-pack/intent.md` 909
- `.harness/specs/context-pack/spec-validation-report.md` 5437
- `.harness/state/registry.json` 9714
- `.harness/state/slices/context-pack/manifest.json` 6031
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (46459 tokens):

- `asdd context context-pack --budget 8000 (stdout)` 7766
- `.harness/features/context-pack.features.json` 7319
- `.harness/specs/context-pack/anti-patterns.md` 949
- `.harness/specs/context-pack/capability.md` 2764
- `.harness/specs/context-pack/glossary.md` 1283
- `.harness/specs/context-pack/intent.md` 909
- `.harness/specs/context-pack/spec-validation-report.md` 5437
- `.harness/state/slices/context-pack/manifest.json` 6031
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

### context-pack x asdd-lite-agent

Before (56755 tokens):

- `.harness/specs/context-pack/design.md` 11603
- `.harness/specs/context-pack/intent.md` 909
- `.harness/specs/context-pack/tasks.md` 9264
- `.harness/state/registry.json` 9714
- `.harness/state/slices/context-pack/manifest.json` 6031
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/structure.md` 1269
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (43832 tokens):

- `asdd context context-pack --budget 8000 (stdout)` 7766
- `.harness/specs/context-pack/design.md` 11603
- `.harness/specs/context-pack/intent.md` 909
- `.harness/specs/context-pack/tasks.md` 9264
- `.harness/state/slices/context-pack/manifest.json` 6031
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/session-loop.md` 2181
- `AGENTS.md` 1369

### context-pack x asdd-spec-agent

Before (54012 tokens):

- `.harness/specs/context-pack/anti-patterns.md` 949
- `.harness/specs/context-pack/capability.md` 2764
- `.harness/specs/context-pack/glossary.md` 1283
- `.harness/specs/context-pack/intent.md` 909
- `.harness/specs/context-pack/requirements.md` 6191
- `.harness/specs/context-pack/spec-validation-report.md` 5437
- `.harness/state/registry.json` 9714
- `.harness/state/slices/context-pack/manifest.json` 6031
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (52064 tokens):

- `asdd context context-pack --budget 8000 (stdout)` 7766
- `.harness/specs/context-pack/anti-patterns.md` 949
- `.harness/specs/context-pack/capability.md` 2764
- `.harness/specs/context-pack/glossary.md` 1283
- `.harness/specs/context-pack/intent.md` 909
- `.harness/specs/context-pack/requirements.md` 6191
- `.harness/specs/context-pack/spec-validation-report.md` 5437
- `.harness/state/slices/context-pack/manifest.json` 6031
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

### context-pack x asdd-validation-agent

Before (67949 tokens):

- `.harness/specs/context-pack/anti-patterns.md` 949
- `.harness/specs/context-pack/capability.md` 2764
- `.harness/specs/context-pack/requirements.md` 6191
- `.harness/specs/context-pack/spec-validation-report.md` 5437
- `.harness/state/registry.json` 9714
- `.harness/state/slices/context-pack/manifest.json` 6031
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916
- `docs/dissent-log.md` 93

After (52466 tokens):

- `asdd context context-pack --budget 8000 (stdout)` 7766
- `.harness/specs/context-pack/anti-patterns.md` 949
- `.harness/specs/context-pack/capability.md` 2764
- `.harness/specs/context-pack/requirements.md` 6191
- `.harness/specs/context-pack/spec-validation-report.md` 5437
- `.harness/state/slices/context-pack/manifest.json` 6031
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916
- `docs/dissent-log.md` 93

### context-pack x asdd-domain-agent

Before (52445 tokens):

- `.harness/specs/context-pack/capability.md` 2764
- `.harness/specs/context-pack/glossary.md` 1283
- `.harness/specs/context-pack/requirements.md` 6191
- `.harness/specs/context-pack/spec-validation-report.md` 5437
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (46108 tokens):

- `asdd context context-pack --budget 8000 (stdout)` 7766
- `.harness/specs/context-pack/capability.md` 2764
- `.harness/specs/context-pack/glossary.md` 1283
- `.harness/specs/context-pack/requirements.md` 6191
- `.harness/specs/context-pack/spec-validation-report.md` 5437
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

### context-pack x asdd-design-agent

Before (75746 tokens):

- `.harness/specs/context-pack/design.md` 11603
- `.harness/specs/context-pack/requirements.md` 6191
- `.harness/specs/context-pack/spec-validation-report.md` 5437
- `.harness/state/registry.json` 9714
- `.harness/state/slices/context-pack/manifest.json` 6031
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (60346 tokens):

- `asdd context context-pack --budget 8000 (stdout)` 7766
- `.harness/specs/context-pack/design.md` 11603
- `.harness/specs/context-pack/requirements.md` 6191
- `.harness/specs/context-pack/spec-validation-report.md` 5437
- `.harness/state/slices/context-pack/manifest.json` 6031
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

### context-pack x asdd-task-planning-agent

Before (71147 tokens):

- `.harness/features/context-pack.features.json` 7319
- `.harness/specs/context-pack/design.md` 11603
- `.harness/specs/context-pack/requirements.md` 6191
- `.harness/specs/context-pack/tasks.md` 9264
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (60707 tokens):

- `asdd context context-pack --budget 8000 (stdout)` 7766
- `.harness/features/context-pack.features.json` 7319
- `.harness/specs/context-pack/design.md` 11603
- `.harness/specs/context-pack/requirements.md` 6191
- `.harness/specs/context-pack/tasks.md` 9264
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

### context-pack x asdd-implementation-agent

Before (90635 tokens):

- `.harness/features/context-pack.features.json` 7319
- `.harness/specs/context-pack/design.md` 11603
- `.harness/specs/context-pack/requirements.md` 6191
- `.harness/specs/context-pack/tasks.md` 9264
- `.harness/state/registry.json` 9714
- `.harness/state/slices/context-pack/manifest.json` 6031
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 3743
- `docs/architecture/domain-model.md` 8916

After (70650 tokens):

- `asdd context context-pack --budget 8000 (stdout)` 7766
- `.harness/features/context-pack.features.json` 7319
- `.harness/specs/context-pack/design.md` 11603
- `.harness/specs/context-pack/requirements.md` 6191
- `.harness/specs/context-pack/tasks.md` 9264
- `.harness/state/slices/context-pack/manifest.json` 6031
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 3743

### context-pack x asdd-qa-agent

Before (35718 tokens):

- `.harness/specs/context-pack/design.md` 11603
- `.harness/specs/context-pack/requirements.md` 6191
- `.harness/specs/context-pack/spec-coverage-report.md` 3150
- `.harness/specs/context-pack/tasks.md` 9264
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.project.md` 1098
- `AGENTS.md` 1369

After (43484 tokens):

- `asdd context context-pack --budget 8000 (stdout)` 7766
- `.harness/specs/context-pack/design.md` 11603
- `.harness/specs/context-pack/requirements.md` 6191
- `.harness/specs/context-pack/spec-coverage-report.md` 3150
- `.harness/specs/context-pack/tasks.md` 9264
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.project.md` 1098
- `AGENTS.md` 1369

### context-pack x asdd-refactor-agent

Before (45648 tokens):

- `.harness/specs/context-pack/design.md` 11603
- `.harness/specs/context-pack/requirements.md` 6191
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

After (43750 tokens):

- `asdd context context-pack --budget 8000 (stdout)` 7766
- `.harness/specs/context-pack/design.md` 11603
- `.harness/specs/context-pack/requirements.md` 6191
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `AGENTS.md` 1369

### context-pack x asdd-knowledge-agent

Before (150132 tokens):

- `.harness/specs/agents-spec/design.md` 1663
- `.harness/specs/agents-use-scripts/design.md` 399
- `.harness/specs/asdd-p0/design.md` 252
- `.harness/specs/asdd-p1/design.md` 369
- `.harness/specs/asdd-p2/design.md` 338
- `.harness/specs/asdd-p3/design.md` 353
- `.harness/specs/asdd-p4/design.md` 418
- `.harness/specs/asdd-roadmap/design.md` 68
- `.harness/specs/asdd-ui/design.md` 843
- `.harness/specs/context-pack-adoption/design.md` 9470
- `.harness/specs/context-pack-boot-scope/design.md` 8863
- `.harness/specs/context-pack-stale-owner/design.md` 648
- `.harness/specs/context-pack/design.md` 11603
- `.harness/specs/cost-metrics/design.md` 813
- `.harness/specs/docs-p5-wave1/design.md` 205
- `.harness/specs/egm-shaping/design.md` 827
- `.harness/specs/grounded-shaping/design.md` 851
- `.harness/specs/intent-intake/design.md` 741
- `.harness/specs/jev-gate-nest/design.md` 256
- `.harness/specs/jev-module/design.md` 1670
- `.harness/specs/kit-hygiene/design.md` 1853
- `.harness/specs/kit-playbook/design.md` 106
- `.harness/specs/knowledge-nest/design.md` 302
- `.harness/specs/learn-eval-gate/design.md` 964
- `.harness/specs/mcp-standalone/design.md` 423
- `.harness/specs/microkernel-polish/design.md` 669
- `.harness/specs/mutation-testing/design.md` 1411
- `.harness/specs/po-readonly-gate/design.md` 176
- `.harness/specs/review-quality/design.md` 827
- `.harness/specs/rule-coverage/design.md` 830
- `.harness/specs/security-review/design.md` 1393
- `.harness/specs/sensor-fixes/design.md` 469
- `.harness/specs/shaping-agent/design.md` 397
- `.harness/specs/shaping-cloud-setup/design.md` 560
- `.harness/specs/skill-eval-portable/design.md` 505
- `.harness/specs/skill-eval/design.md` 1144
- `.harness/specs/skills-spec/design.md` 1144
- `.harness/specs/spec-drift-adoption/design.md` 808
- `.harness/specs/spec-drift-apps/design.md` 912
- `.harness/specs/spec-drift-demand/design.md` 786
- `.harness/specs/spec-drift-depth/design.md` 1128
- `.harness/specs/spec-drift-empty/design.md` 740
- `.harness/specs/spec-drift-merge/design.md` 619
- `.harness/specs/steering-conformance/design.md` 397
- `.harness/specs/telemetry-emitters/design.md` 17343
- `.harness/specs/telemetry-phase2/design.md` 489
- `.harness/specs/tracker-binding/design.md` 598
- `.harness/specs/ui-gate-decisions/design.md` 1047
- `.harness/specs/ui-insights/design.md` 555
- `.harness/state/registry.json` 9714
- `.harness/state/slices/context-pack/manifest.json` 6031
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 3743
- `docs/dissent-log.md` 93
- `docs/knowledge-base/README.md` 185
- `docs/knowledge-base/slices/context-pack.md` 2423
- `docs/knowledge-base/steering-proposals/SP-001.md` 749
- `docs/knowledge-base/steering-proposals/SP-002.md` 852
- `docs/knowledge-base/steering-proposals/SP-003.md` 987
- `docs/knowledge-base/steering-proposals/SP-004.md` 891
- `docs/knowledge-base/steering-proposals/SP-005.md` 880
- `docs/knowledge-base/steering-proposals/SP-006.md` 959
- `docs/knowledge-base/steering-proposals/SP-007.md` 2241
- `docs/knowledge-base/steering-proposals/SP-008.md` 1712
- `docs/knowledge-base/steering-proposals/SP-009.md` 1147
- `docs/knowledge-base/steering-proposals/SP-010.md` 826
- `docs/knowledge-base/steering-proposals/SP-011.md` 362
- `docs/knowledge-base/steering-proposals/SP-012.md` 876
- `docs/knowledge-base/steering-proposals/SP-013.md` 944
- `docs/knowledge-base/steering-proposals/SP-014.md` 1261
- `docs/knowledge-base/steering-proposals/SP-015.md` 1161
- `docs/knowledge-base/steering-proposals/SP-016.md` 1368
- `docs/knowledge-base/steering-proposals/SP-017.md` 830
- `docs/knowledge-base/steering-proposals/SP-018.md` 1936
- `docs/knowledge-base/steering-proposals/SP-019.md` 862

After (73615 tokens):

- `asdd context context-pack --budget 8000 (stdout)` 7766
- `asdd context "design decision ADR context-pack" --budget 8000 (stdout)` 7892
- `.harness/specs/context-pack/design.md` 11603
- `.harness/state/slices/context-pack/manifest.json` 6031
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 3743
- `docs/dissent-log.md` 93
- `docs/knowledge-base/README.md` 185
- `docs/knowledge-base/slices/context-pack.md` 2423
- `docs/knowledge-base/steering-proposals/SP-001.md` 749
- `docs/knowledge-base/steering-proposals/SP-002.md` 852
- `docs/knowledge-base/steering-proposals/SP-003.md` 987
- `docs/knowledge-base/steering-proposals/SP-004.md` 891
- `docs/knowledge-base/steering-proposals/SP-005.md` 880
- `docs/knowledge-base/steering-proposals/SP-006.md` 959
- `docs/knowledge-base/steering-proposals/SP-007.md` 2241
- `docs/knowledge-base/steering-proposals/SP-008.md` 1712
- `docs/knowledge-base/steering-proposals/SP-009.md` 1147
- `docs/knowledge-base/steering-proposals/SP-010.md` 826
- `docs/knowledge-base/steering-proposals/SP-011.md` 362
- `docs/knowledge-base/steering-proposals/SP-012.md` 876
- `docs/knowledge-base/steering-proposals/SP-013.md` 944
- `docs/knowledge-base/steering-proposals/SP-014.md` 1261
- `docs/knowledge-base/steering-proposals/SP-015.md` 1161
- `docs/knowledge-base/steering-proposals/SP-016.md` 1368
- `docs/knowledge-base/steering-proposals/SP-017.md` 830
- `docs/knowledge-base/steering-proposals/SP-018.md` 1936
- `docs/knowledge-base/steering-proposals/SP-019.md` 862

### mutation-testing x asdd-discovery-agent

Before (40903 tokens):

- `.harness/features/mutation-testing.features.json` 1237
- `.harness/specs/mutation-testing/capability.md` 498
- `.harness/specs/mutation-testing/glossary.md` 143
- `.harness/specs/mutation-testing/intent.md` 472
- `.harness/specs/mutation-testing/spec-validation-report.md` 1413
- `.harness/state/registry.json` 9714
- `.harness/state/slices/mutation-testing/manifest.json` 2450
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (28194 tokens):

- `asdd context mutation-testing --budget 8000 (stdout)` 7980
- `.harness/features/mutation-testing.features.json` 1237
- `.harness/specs/mutation-testing/capability.md` 498
- `.harness/specs/mutation-testing/glossary.md` 143
- `.harness/specs/mutation-testing/intent.md` 472
- `.harness/specs/mutation-testing/spec-validation-report.md` 1413
- `.harness/state/slices/mutation-testing/manifest.json` 2450
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

### mutation-testing x asdd-lite-agent

Before (33393 tokens):

- `.harness/specs/mutation-testing/design.md` 1411
- `.harness/specs/mutation-testing/intent.md` 472
- `.harness/specs/mutation-testing/tasks.md` 112
- `.harness/state/registry.json` 9714
- `.harness/state/slices/mutation-testing/manifest.json` 2450
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/structure.md` 1269
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (20684 tokens):

- `asdd context mutation-testing --budget 8000 (stdout)` 7980
- `.harness/specs/mutation-testing/design.md` 1411
- `.harness/specs/mutation-testing/intent.md` 472
- `.harness/specs/mutation-testing/tasks.md` 112
- `.harness/state/slices/mutation-testing/manifest.json` 2450
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/session-loop.md` 2181
- `AGENTS.md` 1369

### mutation-testing x asdd-spec-agent

Before (36682 tokens):

- `.harness/specs/mutation-testing/capability.md` 498
- `.harness/specs/mutation-testing/glossary.md` 143
- `.harness/specs/mutation-testing/intent.md` 472
- `.harness/specs/mutation-testing/requirements.md` 1258
- `.harness/specs/mutation-testing/spec-validation-report.md` 1413
- `.harness/state/registry.json` 9714
- `.harness/state/slices/mutation-testing/manifest.json` 2450
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (34948 tokens):

- `asdd context mutation-testing --budget 8000 (stdout)` 7980
- `.harness/specs/mutation-testing/capability.md` 498
- `.harness/specs/mutation-testing/glossary.md` 143
- `.harness/specs/mutation-testing/intent.md` 472
- `.harness/specs/mutation-testing/requirements.md` 1258
- `.harness/specs/mutation-testing/spec-validation-report.md` 1413
- `.harness/state/slices/mutation-testing/manifest.json` 2450
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

### mutation-testing x asdd-validation-agent

Before (52196 tokens):

- `.harness/specs/mutation-testing/capability.md` 498
- `.harness/specs/mutation-testing/requirements.md` 1258
- `.harness/specs/mutation-testing/spec-validation-report.md` 1413
- `.harness/state/registry.json` 9714
- `.harness/state/slices/mutation-testing/manifest.json` 2450
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916
- `docs/dissent-log.md` 93

After (36927 tokens):

- `asdd context mutation-testing --budget 8000 (stdout)` 7980
- `.harness/specs/mutation-testing/capability.md` 498
- `.harness/specs/mutation-testing/requirements.md` 1258
- `.harness/specs/mutation-testing/spec-validation-report.md` 1413
- `.harness/state/slices/mutation-testing/manifest.json` 2450
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916
- `docs/dissent-log.md` 93

### mutation-testing x asdd-domain-agent

Before (40082 tokens):

- `.harness/specs/mutation-testing/capability.md` 498
- `.harness/specs/mutation-testing/glossary.md` 143
- `.harness/specs/mutation-testing/requirements.md` 1258
- `.harness/specs/mutation-testing/spec-validation-report.md` 1413
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (33959 tokens):

- `asdd context mutation-testing --budget 8000 (stdout)` 7980
- `.harness/specs/mutation-testing/capability.md` 498
- `.harness/specs/mutation-testing/glossary.md` 143
- `.harness/specs/mutation-testing/requirements.md` 1258
- `.harness/specs/mutation-testing/spec-validation-report.md` 1413
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

### mutation-testing x asdd-design-agent

Before (53016 tokens):

- `.harness/specs/mutation-testing/design.md` 1411
- `.harness/specs/mutation-testing/requirements.md` 1258
- `.harness/specs/mutation-testing/spec-validation-report.md` 1413
- `.harness/state/registry.json` 9714
- `.harness/state/slices/mutation-testing/manifest.json` 2450
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (37830 tokens):

- `asdd context mutation-testing --budget 8000 (stdout)` 7980
- `.harness/specs/mutation-testing/design.md` 1411
- `.harness/specs/mutation-testing/requirements.md` 1258
- `.harness/specs/mutation-testing/spec-validation-report.md` 1413
- `.harness/state/slices/mutation-testing/manifest.json` 2450
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

### mutation-testing x asdd-task-planning-agent

Before (40788 tokens):

- `.harness/features/mutation-testing.features.json` 1237
- `.harness/specs/mutation-testing/design.md` 1411
- `.harness/specs/mutation-testing/requirements.md` 1258
- `.harness/specs/mutation-testing/tasks.md` 112
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (30562 tokens):

- `asdd context mutation-testing --budget 8000 (stdout)` 7980
- `.harness/features/mutation-testing.features.json` 1237
- `.harness/specs/mutation-testing/design.md` 1411
- `.harness/specs/mutation-testing/requirements.md` 1258
- `.harness/specs/mutation-testing/tasks.md` 112
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

### mutation-testing x asdd-implementation-agent

Before (56695 tokens):

- `.harness/features/mutation-testing.features.json` 1237
- `.harness/specs/mutation-testing/design.md` 1411
- `.harness/specs/mutation-testing/requirements.md` 1258
- `.harness/specs/mutation-testing/tasks.md` 112
- `.harness/state/registry.json` 9714
- `.harness/state/slices/mutation-testing/manifest.json` 2450
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 3743
- `docs/architecture/domain-model.md` 8916

After (36924 tokens):

- `asdd context mutation-testing --budget 8000 (stdout)` 7980
- `.harness/features/mutation-testing.features.json` 1237
- `.harness/specs/mutation-testing/design.md` 1411
- `.harness/specs/mutation-testing/requirements.md` 1258
- `.harness/specs/mutation-testing/tasks.md` 112
- `.harness/state/slices/mutation-testing/manifest.json` 2450
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 3743

### mutation-testing x asdd-qa-agent

Before (9398 tokens):

- `.harness/specs/mutation-testing/design.md` 1411
- `.harness/specs/mutation-testing/requirements.md` 1258
- `.harness/specs/mutation-testing/spec-coverage-report.md` 1107
- `.harness/specs/mutation-testing/tasks.md` 112
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.project.md` 1098
- `AGENTS.md` 1369

After (17378 tokens):

- `asdd context mutation-testing --budget 8000 (stdout)` 7980
- `.harness/specs/mutation-testing/design.md` 1411
- `.harness/specs/mutation-testing/requirements.md` 1258
- `.harness/specs/mutation-testing/spec-coverage-report.md` 1107
- `.harness/specs/mutation-testing/tasks.md` 112
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.project.md` 1098
- `AGENTS.md` 1369

### mutation-testing x asdd-refactor-agent

Before (30523 tokens):

- `.harness/specs/mutation-testing/design.md` 1411
- `.harness/specs/mutation-testing/requirements.md` 1258
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

After (28839 tokens):

- `asdd context mutation-testing --budget 8000 (stdout)` 7980
- `.harness/specs/mutation-testing/design.md` 1411
- `.harness/specs/mutation-testing/requirements.md` 1258
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `AGENTS.md` 1369

### mutation-testing x asdd-knowledge-agent

Before (144128 tokens):

- `.harness/specs/agents-spec/design.md` 1663
- `.harness/specs/agents-use-scripts/design.md` 399
- `.harness/specs/asdd-p0/design.md` 252
- `.harness/specs/asdd-p1/design.md` 369
- `.harness/specs/asdd-p2/design.md` 338
- `.harness/specs/asdd-p3/design.md` 353
- `.harness/specs/asdd-p4/design.md` 418
- `.harness/specs/asdd-roadmap/design.md` 68
- `.harness/specs/asdd-ui/design.md` 843
- `.harness/specs/context-pack-adoption/design.md` 9470
- `.harness/specs/context-pack-boot-scope/design.md` 8863
- `.harness/specs/context-pack-stale-owner/design.md` 648
- `.harness/specs/context-pack/design.md` 11603
- `.harness/specs/cost-metrics/design.md` 813
- `.harness/specs/docs-p5-wave1/design.md` 205
- `.harness/specs/egm-shaping/design.md` 827
- `.harness/specs/grounded-shaping/design.md` 851
- `.harness/specs/intent-intake/design.md` 741
- `.harness/specs/jev-gate-nest/design.md` 256
- `.harness/specs/jev-module/design.md` 1670
- `.harness/specs/kit-hygiene/design.md` 1853
- `.harness/specs/kit-playbook/design.md` 106
- `.harness/specs/knowledge-nest/design.md` 302
- `.harness/specs/learn-eval-gate/design.md` 964
- `.harness/specs/mcp-standalone/design.md` 423
- `.harness/specs/microkernel-polish/design.md` 669
- `.harness/specs/mutation-testing/design.md` 1411
- `.harness/specs/po-readonly-gate/design.md` 176
- `.harness/specs/review-quality/design.md` 827
- `.harness/specs/rule-coverage/design.md` 830
- `.harness/specs/security-review/design.md` 1393
- `.harness/specs/sensor-fixes/design.md` 469
- `.harness/specs/shaping-agent/design.md` 397
- `.harness/specs/shaping-cloud-setup/design.md` 560
- `.harness/specs/skill-eval-portable/design.md` 505
- `.harness/specs/skill-eval/design.md` 1144
- `.harness/specs/skills-spec/design.md` 1144
- `.harness/specs/spec-drift-adoption/design.md` 808
- `.harness/specs/spec-drift-apps/design.md` 912
- `.harness/specs/spec-drift-demand/design.md` 786
- `.harness/specs/spec-drift-depth/design.md` 1128
- `.harness/specs/spec-drift-empty/design.md` 740
- `.harness/specs/spec-drift-merge/design.md` 619
- `.harness/specs/steering-conformance/design.md` 397
- `.harness/specs/telemetry-emitters/design.md` 17343
- `.harness/specs/telemetry-phase2/design.md` 489
- `.harness/specs/tracker-binding/design.md` 598
- `.harness/specs/ui-gate-decisions/design.md` 1047
- `.harness/specs/ui-insights/design.md` 555
- `.harness/state/registry.json` 9714
- `.harness/state/slices/mutation-testing/manifest.json` 2450
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 3743
- `docs/dissent-log.md` 93
- `docs/knowledge-base/README.md` 185
- `docs/knowledge-base/steering-proposals/SP-001.md` 749
- `docs/knowledge-base/steering-proposals/SP-002.md` 852
- `docs/knowledge-base/steering-proposals/SP-003.md` 987
- `docs/knowledge-base/steering-proposals/SP-004.md` 891
- `docs/knowledge-base/steering-proposals/SP-005.md` 880
- `docs/knowledge-base/steering-proposals/SP-006.md` 959
- `docs/knowledge-base/steering-proposals/SP-007.md` 2241
- `docs/knowledge-base/steering-proposals/SP-008.md` 1712
- `docs/knowledge-base/steering-proposals/SP-009.md` 1147
- `docs/knowledge-base/steering-proposals/SP-010.md` 826
- `docs/knowledge-base/steering-proposals/SP-011.md` 362
- `docs/knowledge-base/steering-proposals/SP-012.md` 876
- `docs/knowledge-base/steering-proposals/SP-013.md` 944
- `docs/knowledge-base/steering-proposals/SP-014.md` 1261
- `docs/knowledge-base/steering-proposals/SP-015.md` 1161
- `docs/knowledge-base/steering-proposals/SP-016.md` 1368
- `docs/knowledge-base/steering-proposals/SP-017.md` 830
- `docs/knowledge-base/steering-proposals/SP-018.md` 1936
- `docs/knowledge-base/steering-proposals/SP-019.md` 862

After (57722 tokens):

- `asdd context mutation-testing --budget 8000 (stdout)` 7980
- `asdd context "design decision ADR mutation-testing" --budget 8000 (stdout)` 7981
- `.harness/specs/mutation-testing/design.md` 1411
- `.harness/state/slices/mutation-testing/manifest.json` 2450
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 3743
- `docs/dissent-log.md` 93
- `docs/knowledge-base/README.md` 185
- `docs/knowledge-base/steering-proposals/SP-001.md` 749
- `docs/knowledge-base/steering-proposals/SP-002.md` 852
- `docs/knowledge-base/steering-proposals/SP-003.md` 987
- `docs/knowledge-base/steering-proposals/SP-004.md` 891
- `docs/knowledge-base/steering-proposals/SP-005.md` 880
- `docs/knowledge-base/steering-proposals/SP-006.md` 959
- `docs/knowledge-base/steering-proposals/SP-007.md` 2241
- `docs/knowledge-base/steering-proposals/SP-008.md` 1712
- `docs/knowledge-base/steering-proposals/SP-009.md` 1147
- `docs/knowledge-base/steering-proposals/SP-010.md` 826
- `docs/knowledge-base/steering-proposals/SP-011.md` 362
- `docs/knowledge-base/steering-proposals/SP-012.md` 876
- `docs/knowledge-base/steering-proposals/SP-013.md` 944
- `docs/knowledge-base/steering-proposals/SP-014.md` 1261
- `docs/knowledge-base/steering-proposals/SP-015.md` 1161
- `docs/knowledge-base/steering-proposals/SP-016.md` 1368
- `docs/knowledge-base/steering-proposals/SP-017.md` 830
- `docs/knowledge-base/steering-proposals/SP-018.md` 1936
- `docs/knowledge-base/steering-proposals/SP-019.md` 862

### cli-args x asdd-discovery-agent

Before (37978 tokens):

- `.harness/features/cli-args.features.json` 1838
- `.harness/specs/cli-args/capability.md` 92
- `.harness/specs/cli-args/intent.md` 459
- `.harness/state/registry.json` 9714
- `.harness/state/slices/cli-args/manifest.json` 899
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (25274 tokens):

- `asdd context cli-args --budget 8000 (stdout)` 7985
- `.harness/features/cli-args.features.json` 1838
- `.harness/specs/cli-args/capability.md` 92
- `.harness/specs/cli-args/intent.md` 459
- `.harness/state/slices/cli-args/manifest.json` 899
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

### cli-args x asdd-lite-agent

Before (30929 tokens):

- `.harness/specs/cli-args/intent.md` 459
- `.harness/specs/cli-args/spec.md` 460
- `.harness/specs/cli-args/tasks.md` 163
- `.harness/state/registry.json` 9714
- `.harness/state/slices/cli-args/manifest.json` 899
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/structure.md` 1269
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (18225 tokens):

- `asdd context cli-args --budget 8000 (stdout)` 7985
- `.harness/specs/cli-args/intent.md` 459
- `.harness/specs/cli-args/spec.md` 460
- `.harness/specs/cli-args/tasks.md` 163
- `.harness/state/slices/cli-args/manifest.json` 899
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/session-loop.md` 2181
- `AGENTS.md` 1369

### cli-args x asdd-spec-agent

Before (32364 tokens):

- `.harness/specs/cli-args/capability.md` 92
- `.harness/specs/cli-args/intent.md` 459
- `.harness/specs/cli-args/requirements.md` 466
- `.harness/state/registry.json` 9714
- `.harness/state/slices/cli-args/manifest.json` 899
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (30635 tokens):

- `asdd context cli-args --budget 8000 (stdout)` 7985
- `.harness/specs/cli-args/capability.md` 92
- `.harness/specs/cli-args/intent.md` 459
- `.harness/specs/cli-args/requirements.md` 466
- `.harness/state/slices/cli-args/manifest.json` 899
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

### cli-args x asdd-validation-agent

Before (48034 tokens):

- `.harness/specs/cli-args/capability.md` 92
- `.harness/specs/cli-args/requirements.md` 466
- `.harness/state/registry.json` 9714
- `.harness/state/slices/cli-args/manifest.json` 899
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916
- `docs/dissent-log.md` 93

After (32770 tokens):

- `asdd context cli-args --budget 8000 (stdout)` 7985
- `.harness/specs/cli-args/capability.md` 92
- `.harness/specs/cli-args/requirements.md` 466
- `.harness/state/slices/cli-args/manifest.json` 899
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916
- `docs/dissent-log.md` 93

### cli-args x asdd-domain-agent

Before (37328 tokens):

- `.harness/specs/cli-args/capability.md` 92
- `.harness/specs/cli-args/requirements.md` 466
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (31210 tokens):

- `asdd context cli-args --budget 8000 (stdout)` 7985
- `.harness/specs/cli-args/capability.md` 92
- `.harness/specs/cli-args/requirements.md` 466
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

Missing mandatory files (not counted on either side):

- `.harness/specs/cli-args/spec-validation-report.md`

### cli-args x asdd-design-agent

Before (47849 tokens):

- `.harness/specs/cli-args/requirements.md` 466
- `.harness/state/registry.json` 9714
- `.harness/state/slices/cli-args/manifest.json` 899
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (32668 tokens):

- `asdd context cli-args --budget 8000 (stdout)` 7985
- `.harness/specs/cli-args/requirements.md` 466
- `.harness/state/slices/cli-args/manifest.json` 899
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

Missing mandatory files (not counted on either side):

- `.harness/specs/cli-args/spec-validation-report.md`

### cli-args x asdd-task-planning-agent

Before (39237 tokens):

- `.harness/features/cli-args.features.json` 1838
- `.harness/specs/cli-args/requirements.md` 466
- `.harness/specs/cli-args/tasks.md` 163
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (29016 tokens):

- `asdd context cli-args --budget 8000 (stdout)` 7985
- `.harness/features/cli-args.features.json` 1838
- `.harness/specs/cli-args/requirements.md` 466
- `.harness/specs/cli-args/tasks.md` 163
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

Missing mandatory files (not counted on either side):

- `.harness/specs/cli-args/design.md`

### cli-args x asdd-implementation-agent

Before (53593 tokens):

- `.harness/features/cli-args.features.json` 1838
- `.harness/specs/cli-args/requirements.md` 466
- `.harness/specs/cli-args/tasks.md` 163
- `.harness/state/registry.json` 9714
- `.harness/state/slices/cli-args/manifest.json` 899
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 3743
- `docs/architecture/domain-model.md` 8916

After (33827 tokens):

- `asdd context cli-args --budget 8000 (stdout)` 7985
- `.harness/features/cli-args.features.json` 1838
- `.harness/specs/cli-args/requirements.md` 466
- `.harness/specs/cli-args/tasks.md` 163
- `.harness/state/slices/cli-args/manifest.json` 899
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 3743

Missing mandatory files (not counted on either side):

- `.harness/specs/cli-args/design.md`

### cli-args x asdd-qa-agent

Before (6139 tokens):

- `.harness/specs/cli-args/requirements.md` 466
- `.harness/specs/cli-args/tasks.md` 163
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.project.md` 1098
- `AGENTS.md` 1369

After (14124 tokens):

- `asdd context cli-args --budget 8000 (stdout)` 7985
- `.harness/specs/cli-args/requirements.md` 466
- `.harness/specs/cli-args/tasks.md` 163
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.project.md` 1098
- `AGENTS.md` 1369

Missing mandatory files (not counted on either side):

- `.harness/specs/cli-args/design.md`

### cli-args x asdd-refactor-agent

Before (28320 tokens):

- `.harness/specs/cli-args/requirements.md` 466
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

After (26641 tokens):

- `asdd context cli-args --budget 8000 (stdout)` 7985
- `.harness/specs/cli-args/requirements.md` 466
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `AGENTS.md` 1369

Missing mandatory files (not counted on either side):

- `.harness/specs/cli-args/design.md`

### cli-args x asdd-knowledge-agent

Before (142577 tokens):

- `.harness/specs/agents-spec/design.md` 1663
- `.harness/specs/agents-use-scripts/design.md` 399
- `.harness/specs/asdd-p0/design.md` 252
- `.harness/specs/asdd-p1/design.md` 369
- `.harness/specs/asdd-p2/design.md` 338
- `.harness/specs/asdd-p3/design.md` 353
- `.harness/specs/asdd-p4/design.md` 418
- `.harness/specs/asdd-roadmap/design.md` 68
- `.harness/specs/asdd-ui/design.md` 843
- `.harness/specs/context-pack-adoption/design.md` 9470
- `.harness/specs/context-pack-boot-scope/design.md` 8863
- `.harness/specs/context-pack-stale-owner/design.md` 648
- `.harness/specs/context-pack/design.md` 11603
- `.harness/specs/cost-metrics/design.md` 813
- `.harness/specs/docs-p5-wave1/design.md` 205
- `.harness/specs/egm-shaping/design.md` 827
- `.harness/specs/grounded-shaping/design.md` 851
- `.harness/specs/intent-intake/design.md` 741
- `.harness/specs/jev-gate-nest/design.md` 256
- `.harness/specs/jev-module/design.md` 1670
- `.harness/specs/kit-hygiene/design.md` 1853
- `.harness/specs/kit-playbook/design.md` 106
- `.harness/specs/knowledge-nest/design.md` 302
- `.harness/specs/learn-eval-gate/design.md` 964
- `.harness/specs/mcp-standalone/design.md` 423
- `.harness/specs/microkernel-polish/design.md` 669
- `.harness/specs/mutation-testing/design.md` 1411
- `.harness/specs/po-readonly-gate/design.md` 176
- `.harness/specs/review-quality/design.md` 827
- `.harness/specs/rule-coverage/design.md` 830
- `.harness/specs/security-review/design.md` 1393
- `.harness/specs/sensor-fixes/design.md` 469
- `.harness/specs/shaping-agent/design.md` 397
- `.harness/specs/shaping-cloud-setup/design.md` 560
- `.harness/specs/skill-eval-portable/design.md` 505
- `.harness/specs/skill-eval/design.md` 1144
- `.harness/specs/skills-spec/design.md` 1144
- `.harness/specs/spec-drift-adoption/design.md` 808
- `.harness/specs/spec-drift-apps/design.md` 912
- `.harness/specs/spec-drift-demand/design.md` 786
- `.harness/specs/spec-drift-depth/design.md` 1128
- `.harness/specs/spec-drift-empty/design.md` 740
- `.harness/specs/spec-drift-merge/design.md` 619
- `.harness/specs/steering-conformance/design.md` 397
- `.harness/specs/telemetry-emitters/design.md` 17343
- `.harness/specs/telemetry-phase2/design.md` 489
- `.harness/specs/tracker-binding/design.md` 598
- `.harness/specs/ui-gate-decisions/design.md` 1047
- `.harness/specs/ui-insights/design.md` 555
- `.harness/state/registry.json` 9714
- `.harness/state/slices/cli-args/manifest.json` 899
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 3743
- `docs/dissent-log.md` 93
- `docs/knowledge-base/README.md` 185
- `docs/knowledge-base/steering-proposals/SP-001.md` 749
- `docs/knowledge-base/steering-proposals/SP-002.md` 852
- `docs/knowledge-base/steering-proposals/SP-003.md` 987
- `docs/knowledge-base/steering-proposals/SP-004.md` 891
- `docs/knowledge-base/steering-proposals/SP-005.md` 880
- `docs/knowledge-base/steering-proposals/SP-006.md` 959
- `docs/knowledge-base/steering-proposals/SP-007.md` 2241
- `docs/knowledge-base/steering-proposals/SP-008.md` 1712
- `docs/knowledge-base/steering-proposals/SP-009.md` 1147
- `docs/knowledge-base/steering-proposals/SP-010.md` 826
- `docs/knowledge-base/steering-proposals/SP-011.md` 362
- `docs/knowledge-base/steering-proposals/SP-012.md` 876
- `docs/knowledge-base/steering-proposals/SP-013.md` 944
- `docs/knowledge-base/steering-proposals/SP-014.md` 1261
- `docs/knowledge-base/steering-proposals/SP-015.md` 1161
- `docs/knowledge-base/steering-proposals/SP-016.md` 1368
- `docs/knowledge-base/steering-proposals/SP-017.md` 830
- `docs/knowledge-base/steering-proposals/SP-018.md` 1936
- `docs/knowledge-base/steering-proposals/SP-019.md` 862

After (54694 tokens):

- `asdd context cli-args --budget 8000 (stdout)` 7985
- `asdd context "design decision ADR cli-args" --budget 8000 (stdout)` 7910
- `.harness/state/slices/cli-args/manifest.json` 899
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 3743
- `docs/dissent-log.md` 93
- `docs/knowledge-base/README.md` 185
- `docs/knowledge-base/steering-proposals/SP-001.md` 749
- `docs/knowledge-base/steering-proposals/SP-002.md` 852
- `docs/knowledge-base/steering-proposals/SP-003.md` 987
- `docs/knowledge-base/steering-proposals/SP-004.md` 891
- `docs/knowledge-base/steering-proposals/SP-005.md` 880
- `docs/knowledge-base/steering-proposals/SP-006.md` 959
- `docs/knowledge-base/steering-proposals/SP-007.md` 2241
- `docs/knowledge-base/steering-proposals/SP-008.md` 1712
- `docs/knowledge-base/steering-proposals/SP-009.md` 1147
- `docs/knowledge-base/steering-proposals/SP-010.md` 826
- `docs/knowledge-base/steering-proposals/SP-011.md` 362
- `docs/knowledge-base/steering-proposals/SP-012.md` 876
- `docs/knowledge-base/steering-proposals/SP-013.md` 944
- `docs/knowledge-base/steering-proposals/SP-014.md` 1261
- `docs/knowledge-base/steering-proposals/SP-015.md` 1161
- `docs/knowledge-base/steering-proposals/SP-016.md` 1368
- `docs/knowledge-base/steering-proposals/SP-017.md` 830
- `docs/knowledge-base/steering-proposals/SP-018.md` 1936
- `docs/knowledge-base/steering-proposals/SP-019.md` 862

### telemetry-emitters x asdd-discovery-agent

Before (72955 tokens):

- `.harness/features/telemetry-emitters.features.json` 7256
- `.harness/specs/telemetry-emitters/anti-patterns.md` 1725
- `.harness/specs/telemetry-emitters/capability.md` 7314
- `.harness/specs/telemetry-emitters/glossary.md` 2053
- `.harness/specs/telemetry-emitters/intent.md` 991
- `.harness/specs/telemetry-emitters/spec-validation-report.md` 10902
- `.harness/state/registry.json` 9714
- `.harness/state/slices/telemetry-emitters/manifest.json` 8024
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (59830 tokens):

- `asdd context telemetry-emitters --budget 8000 (stdout)` 7564
- `.harness/features/telemetry-emitters.features.json` 7256
- `.harness/specs/telemetry-emitters/anti-patterns.md` 1725
- `.harness/specs/telemetry-emitters/capability.md` 7314
- `.harness/specs/telemetry-emitters/glossary.md` 2053
- `.harness/specs/telemetry-emitters/intent.md` 991
- `.harness/specs/telemetry-emitters/spec-validation-report.md` 10902
- `.harness/state/slices/telemetry-emitters/manifest.json` 8024
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

### telemetry-emitters x asdd-lite-agent

Before (67177 tokens):

- `.harness/specs/telemetry-emitters/design.md` 17343
- `.harness/specs/telemetry-emitters/intent.md` 991
- `.harness/specs/telemetry-emitters/tasks.md` 11871
- `.harness/state/registry.json` 9714
- `.harness/state/slices/telemetry-emitters/manifest.json` 8024
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/structure.md` 1269
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (54052 tokens):

- `asdd context telemetry-emitters --budget 8000 (stdout)` 7564
- `.harness/specs/telemetry-emitters/design.md` 17343
- `.harness/specs/telemetry-emitters/intent.md` 991
- `.harness/specs/telemetry-emitters/tasks.md` 11871
- `.harness/state/slices/telemetry-emitters/manifest.json` 8024
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/session-loop.md` 2181
- `AGENTS.md` 1369

### telemetry-emitters x asdd-spec-agent

Before (75806 tokens):

- `.harness/specs/telemetry-emitters/anti-patterns.md` 1725
- `.harness/specs/telemetry-emitters/capability.md` 7314
- `.harness/specs/telemetry-emitters/glossary.md` 2053
- `.harness/specs/telemetry-emitters/intent.md` 991
- `.harness/specs/telemetry-emitters/requirements.md` 14349
- `.harness/specs/telemetry-emitters/spec-validation-report.md` 10902
- `.harness/state/registry.json` 9714
- `.harness/state/slices/telemetry-emitters/manifest.json` 8024
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (73656 tokens):

- `asdd context telemetry-emitters --budget 8000 (stdout)` 7564
- `.harness/specs/telemetry-emitters/anti-patterns.md` 1725
- `.harness/specs/telemetry-emitters/capability.md` 7314
- `.harness/specs/telemetry-emitters/glossary.md` 2053
- `.harness/specs/telemetry-emitters/intent.md` 991
- `.harness/specs/telemetry-emitters/requirements.md` 14349
- `.harness/specs/telemetry-emitters/spec-validation-report.md` 10902
- `.harness/state/slices/telemetry-emitters/manifest.json` 8024
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

### telemetry-emitters x asdd-validation-agent

Before (88891 tokens):

- `.harness/specs/telemetry-emitters/anti-patterns.md` 1725
- `.harness/specs/telemetry-emitters/capability.md` 7314
- `.harness/specs/telemetry-emitters/requirements.md` 14349
- `.harness/specs/telemetry-emitters/spec-validation-report.md` 10902
- `.harness/state/registry.json` 9714
- `.harness/state/slices/telemetry-emitters/manifest.json` 8024
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916
- `docs/dissent-log.md` 93

After (73206 tokens):

- `asdd context telemetry-emitters --budget 8000 (stdout)` 7564
- `.harness/specs/telemetry-emitters/anti-patterns.md` 1725
- `.harness/specs/telemetry-emitters/capability.md` 7314
- `.harness/specs/telemetry-emitters/requirements.md` 14349
- `.harness/specs/telemetry-emitters/spec-validation-report.md` 10902
- `.harness/state/slices/telemetry-emitters/manifest.json` 8024
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916
- `docs/dissent-log.md` 93

### telemetry-emitters x asdd-domain-agent

Before (71388 tokens):

- `.harness/specs/telemetry-emitters/capability.md` 7314
- `.harness/specs/telemetry-emitters/glossary.md` 2053
- `.harness/specs/telemetry-emitters/requirements.md` 14349
- `.harness/specs/telemetry-emitters/spec-validation-report.md` 10902
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (64849 tokens):

- `asdd context telemetry-emitters --budget 8000 (stdout)` 7564
- `.harness/specs/telemetry-emitters/capability.md` 7314
- `.harness/specs/telemetry-emitters/glossary.md` 2053
- `.harness/specs/telemetry-emitters/requirements.md` 14349
- `.harness/specs/telemetry-emitters/spec-validation-report.md` 10902
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

### telemetry-emitters x asdd-design-agent

Before (97102 tokens):

- `.harness/specs/telemetry-emitters/design.md` 17343
- `.harness/specs/telemetry-emitters/requirements.md` 14349
- `.harness/specs/telemetry-emitters/spec-validation-report.md` 10902
- `.harness/state/registry.json` 9714
- `.harness/state/slices/telemetry-emitters/manifest.json` 8024
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (81500 tokens):

- `asdd context telemetry-emitters --budget 8000 (stdout)` 7564
- `.harness/specs/telemetry-emitters/design.md` 17343
- `.harness/specs/telemetry-emitters/requirements.md` 14349
- `.harness/specs/telemetry-emitters/spec-validation-report.md` 10902
- `.harness/state/slices/telemetry-emitters/manifest.json` 8024
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

### telemetry-emitters x asdd-task-planning-agent

Before (87589 tokens):

- `.harness/features/telemetry-emitters.features.json` 7256
- `.harness/specs/telemetry-emitters/design.md` 17343
- `.harness/specs/telemetry-emitters/requirements.md` 14349
- `.harness/specs/telemetry-emitters/tasks.md` 11871
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (76947 tokens):

- `asdd context telemetry-emitters --budget 8000 (stdout)` 7564
- `.harness/features/telemetry-emitters.features.json` 7256
- `.harness/specs/telemetry-emitters/design.md` 17343
- `.harness/specs/telemetry-emitters/requirements.md` 14349
- `.harness/specs/telemetry-emitters/tasks.md` 11871
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

### telemetry-emitters x asdd-implementation-agent

Before (109070 tokens):

- `.harness/features/telemetry-emitters.features.json` 7256
- `.harness/specs/telemetry-emitters/design.md` 17343
- `.harness/specs/telemetry-emitters/requirements.md` 14349
- `.harness/specs/telemetry-emitters/tasks.md` 11871
- `.harness/state/registry.json` 9714
- `.harness/state/slices/telemetry-emitters/manifest.json` 8024
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 3743
- `docs/architecture/domain-model.md` 8916

After (88883 tokens):

- `asdd context telemetry-emitters --budget 8000 (stdout)` 7564
- `.harness/features/telemetry-emitters.features.json` 7256
- `.harness/specs/telemetry-emitters/design.md` 17343
- `.harness/specs/telemetry-emitters/requirements.md` 14349
- `.harness/specs/telemetry-emitters/tasks.md` 11871
- `.harness/state/slices/telemetry-emitters/manifest.json` 8024
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 3743

### telemetry-emitters x asdd-qa-agent

Before (56851 tokens):

- `.harness/specs/telemetry-emitters/design.md` 17343
- `.harness/specs/telemetry-emitters/requirements.md` 14349
- `.harness/specs/telemetry-emitters/spec-coverage-report.md` 7778
- `.harness/specs/telemetry-emitters/tasks.md` 11871
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.project.md` 1098
- `AGENTS.md` 1369

After (64415 tokens):

- `asdd context telemetry-emitters --budget 8000 (stdout)` 7564
- `.harness/specs/telemetry-emitters/design.md` 17343
- `.harness/specs/telemetry-emitters/requirements.md` 14349
- `.harness/specs/telemetry-emitters/spec-coverage-report.md` 7778
- `.harness/specs/telemetry-emitters/tasks.md` 11871
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.project.md` 1098
- `AGENTS.md` 1369

### telemetry-emitters x asdd-refactor-agent

Before (59546 tokens):

- `.harness/specs/telemetry-emitters/design.md` 17343
- `.harness/specs/telemetry-emitters/requirements.md` 14349
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

After (57446 tokens):

- `asdd context telemetry-emitters --budget 8000 (stdout)` 7564
- `.harness/specs/telemetry-emitters/design.md` 17343
- `.harness/specs/telemetry-emitters/requirements.md` 14349
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `AGENTS.md` 1369

### telemetry-emitters x asdd-knowledge-agent

Before (149702 tokens):

- `.harness/specs/agents-spec/design.md` 1663
- `.harness/specs/agents-use-scripts/design.md` 399
- `.harness/specs/asdd-p0/design.md` 252
- `.harness/specs/asdd-p1/design.md` 369
- `.harness/specs/asdd-p2/design.md` 338
- `.harness/specs/asdd-p3/design.md` 353
- `.harness/specs/asdd-p4/design.md` 418
- `.harness/specs/asdd-roadmap/design.md` 68
- `.harness/specs/asdd-ui/design.md` 843
- `.harness/specs/context-pack-adoption/design.md` 9470
- `.harness/specs/context-pack-boot-scope/design.md` 8863
- `.harness/specs/context-pack-stale-owner/design.md` 648
- `.harness/specs/context-pack/design.md` 11603
- `.harness/specs/cost-metrics/design.md` 813
- `.harness/specs/docs-p5-wave1/design.md` 205
- `.harness/specs/egm-shaping/design.md` 827
- `.harness/specs/grounded-shaping/design.md` 851
- `.harness/specs/intent-intake/design.md` 741
- `.harness/specs/jev-gate-nest/design.md` 256
- `.harness/specs/jev-module/design.md` 1670
- `.harness/specs/kit-hygiene/design.md` 1853
- `.harness/specs/kit-playbook/design.md` 106
- `.harness/specs/knowledge-nest/design.md` 302
- `.harness/specs/learn-eval-gate/design.md` 964
- `.harness/specs/mcp-standalone/design.md` 423
- `.harness/specs/microkernel-polish/design.md` 669
- `.harness/specs/mutation-testing/design.md` 1411
- `.harness/specs/po-readonly-gate/design.md` 176
- `.harness/specs/review-quality/design.md` 827
- `.harness/specs/rule-coverage/design.md` 830
- `.harness/specs/security-review/design.md` 1393
- `.harness/specs/sensor-fixes/design.md` 469
- `.harness/specs/shaping-agent/design.md` 397
- `.harness/specs/shaping-cloud-setup/design.md` 560
- `.harness/specs/skill-eval-portable/design.md` 505
- `.harness/specs/skill-eval/design.md` 1144
- `.harness/specs/skills-spec/design.md` 1144
- `.harness/specs/spec-drift-adoption/design.md` 808
- `.harness/specs/spec-drift-apps/design.md` 912
- `.harness/specs/spec-drift-demand/design.md` 786
- `.harness/specs/spec-drift-depth/design.md` 1128
- `.harness/specs/spec-drift-empty/design.md` 740
- `.harness/specs/spec-drift-merge/design.md` 619
- `.harness/specs/steering-conformance/design.md` 397
- `.harness/specs/telemetry-emitters/design.md` 17343
- `.harness/specs/telemetry-phase2/design.md` 489
- `.harness/specs/tracker-binding/design.md` 598
- `.harness/specs/ui-gate-decisions/design.md` 1047
- `.harness/specs/ui-insights/design.md` 555
- `.harness/state/registry.json` 9714
- `.harness/state/slices/telemetry-emitters/manifest.json` 8024
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 3743
- `docs/dissent-log.md` 93
- `docs/knowledge-base/README.md` 185
- `docs/knowledge-base/steering-proposals/SP-001.md` 749
- `docs/knowledge-base/steering-proposals/SP-002.md` 852
- `docs/knowledge-base/steering-proposals/SP-003.md` 987
- `docs/knowledge-base/steering-proposals/SP-004.md` 891
- `docs/knowledge-base/steering-proposals/SP-005.md` 880
- `docs/knowledge-base/steering-proposals/SP-006.md` 959
- `docs/knowledge-base/steering-proposals/SP-007.md` 2241
- `docs/knowledge-base/steering-proposals/SP-008.md` 1712
- `docs/knowledge-base/steering-proposals/SP-009.md` 1147
- `docs/knowledge-base/steering-proposals/SP-010.md` 826
- `docs/knowledge-base/steering-proposals/SP-011.md` 362
- `docs/knowledge-base/steering-proposals/SP-012.md` 876
- `docs/knowledge-base/steering-proposals/SP-013.md` 944
- `docs/knowledge-base/steering-proposals/SP-014.md` 1261
- `docs/knowledge-base/steering-proposals/SP-015.md` 1161
- `docs/knowledge-base/steering-proposals/SP-016.md` 1368
- `docs/knowledge-base/steering-proposals/SP-017.md` 830
- `docs/knowledge-base/steering-proposals/SP-018.md` 1936
- `docs/knowledge-base/steering-proposals/SP-019.md` 862

After (78725 tokens):

- `asdd context telemetry-emitters --budget 8000 (stdout)` 7564
- `asdd context "design decision ADR telemetry-emitters" --budget 8000 (stdout)` 7894
- `.harness/specs/telemetry-emitters/design.md` 17343
- `.harness/state/slices/telemetry-emitters/manifest.json` 8024
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 3743
- `docs/dissent-log.md` 93
- `docs/knowledge-base/README.md` 185
- `docs/knowledge-base/steering-proposals/SP-001.md` 749
- `docs/knowledge-base/steering-proposals/SP-002.md` 852
- `docs/knowledge-base/steering-proposals/SP-003.md` 987
- `docs/knowledge-base/steering-proposals/SP-004.md` 891
- `docs/knowledge-base/steering-proposals/SP-005.md` 880
- `docs/knowledge-base/steering-proposals/SP-006.md` 959
- `docs/knowledge-base/steering-proposals/SP-007.md` 2241
- `docs/knowledge-base/steering-proposals/SP-008.md` 1712
- `docs/knowledge-base/steering-proposals/SP-009.md` 1147
- `docs/knowledge-base/steering-proposals/SP-010.md` 826
- `docs/knowledge-base/steering-proposals/SP-011.md` 362
- `docs/knowledge-base/steering-proposals/SP-012.md` 876
- `docs/knowledge-base/steering-proposals/SP-013.md` 944
- `docs/knowledge-base/steering-proposals/SP-014.md` 1261
- `docs/knowledge-base/steering-proposals/SP-015.md` 1161
- `docs/knowledge-base/steering-proposals/SP-016.md` 1368
- `docs/knowledge-base/steering-proposals/SP-017.md` 830
- `docs/knowledge-base/steering-proposals/SP-018.md` 1936
- `docs/knowledge-base/steering-proposals/SP-019.md` 862

### platform-contract x asdd-discovery-agent

Before (37845 tokens):

- `.harness/features/platform-contract.features.json` 1369
- `.harness/specs/platform-contract/intent.md` 424
- `.harness/state/registry.json` 9714
- `.harness/state/slices/platform-contract/manifest.json` 1362
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (17735 tokens):

- `asdd context platform-contract --budget 8000 (stdout)` 579
- `.harness/features/platform-contract.features.json` 1369
- `.harness/specs/platform-contract/intent.md` 424
- `.harness/state/slices/platform-contract/manifest.json` 1362
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

### platform-contract x asdd-lite-agent

Before (31066 tokens):

- `.harness/specs/platform-contract/intent.md` 424
- `.harness/specs/platform-contract/tasks.md` 332
- `.harness/state/registry.json` 9714
- `.harness/state/slices/platform-contract/manifest.json` 1362
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/structure.md` 1269
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (10956 tokens):

- `asdd context platform-contract --budget 8000 (stdout)` 579
- `.harness/specs/platform-contract/intent.md` 424
- `.harness/specs/platform-contract/tasks.md` 332
- `.harness/state/slices/platform-contract/manifest.json` 1362
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/session-loop.md` 2181
- `AGENTS.md` 1369

### platform-contract x asdd-spec-agent

Before (32234 tokens):

- `.harness/specs/platform-contract/intent.md` 424
- `.harness/state/registry.json` 9714
- `.harness/state/slices/platform-contract/manifest.json` 1362
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (23099 tokens):

- `asdd context platform-contract --budget 8000 (stdout)` 579
- `.harness/specs/platform-contract/intent.md` 424
- `.harness/state/slices/platform-contract/manifest.json` 1362
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

Missing mandatory files (not counted on either side):

- `.harness/specs/platform-contract/capability.md`

### platform-contract x asdd-validation-agent

Before (47939 tokens):

- `.harness/state/registry.json` 9714
- `.harness/state/slices/platform-contract/manifest.json` 1362
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916
- `docs/dissent-log.md` 93

After (25269 tokens):

- `asdd context platform-contract --budget 8000 (stdout)` 579
- `.harness/state/slices/platform-contract/manifest.json` 1362
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916
- `docs/dissent-log.md` 93

Missing mandatory files (not counted on either side):

- `.harness/specs/platform-contract/capability.md`
- `.harness/specs/platform-contract/requirements.md`

### platform-contract x asdd-domain-agent

Before (36770 tokens):

- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (23246 tokens):

- `asdd context platform-contract --budget 8000 (stdout)` 579
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

Missing mandatory files (not counted on either side):

- `.harness/specs/platform-contract/capability.md`
- `.harness/specs/platform-contract/requirements.md`
- `.harness/specs/platform-contract/spec-validation-report.md`

### platform-contract x asdd-design-agent

Before (47846 tokens):

- `.harness/state/registry.json` 9714
- `.harness/state/slices/platform-contract/manifest.json` 1362
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (25259 tokens):

- `asdd context platform-contract --budget 8000 (stdout)` 579
- `.harness/state/slices/platform-contract/manifest.json` 1362
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

Missing mandatory files (not counted on either side):

- `.harness/specs/platform-contract/requirements.md`
- `.harness/specs/platform-contract/spec-validation-report.md`

### platform-contract x asdd-task-planning-agent

Before (38471 tokens):

- `.harness/features/platform-contract.features.json` 1369
- `.harness/specs/platform-contract/tasks.md` 332
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (20844 tokens):

- `asdd context platform-contract --budget 8000 (stdout)` 579
- `.harness/features/platform-contract.features.json` 1369
- `.harness/specs/platform-contract/tasks.md` 332
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

Missing mandatory files (not counted on either side):

- `.harness/specs/platform-contract/design.md`
- `.harness/specs/platform-contract/requirements.md`

### platform-contract x asdd-implementation-agent

Before (53290 tokens):

- `.harness/features/platform-contract.features.json` 1369
- `.harness/specs/platform-contract/tasks.md` 332
- `.harness/state/registry.json` 9714
- `.harness/state/slices/platform-contract/manifest.json` 1362
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 3743
- `docs/architecture/domain-model.md` 8916

After (26118 tokens):

- `asdd context platform-contract --budget 8000 (stdout)` 579
- `.harness/features/platform-contract.features.json` 1369
- `.harness/specs/platform-contract/tasks.md` 332
- `.harness/state/slices/platform-contract/manifest.json` 1362
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 3743

Missing mandatory files (not counted on either side):

- `.harness/specs/platform-contract/design.md`
- `.harness/specs/platform-contract/requirements.md`

### platform-contract x asdd-qa-agent

Before (5842 tokens):

- `.harness/specs/platform-contract/tasks.md` 332
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.project.md` 1098
- `AGENTS.md` 1369

After (6421 tokens):

- `asdd context platform-contract --budget 8000 (stdout)` 579
- `.harness/specs/platform-contract/tasks.md` 332
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.project.md` 1098
- `AGENTS.md` 1369

Missing mandatory files (not counted on either side):

- `.harness/specs/platform-contract/design.md`
- `.harness/specs/platform-contract/requirements.md`

### platform-contract x asdd-refactor-agent

Before (27854 tokens):

- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

After (18769 tokens):

- `asdd context platform-contract --budget 8000 (stdout)` 579
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `AGENTS.md` 1369

Missing mandatory files (not counted on either side):

- `.harness/specs/platform-contract/design.md`
- `.harness/specs/platform-contract/requirements.md`

### platform-contract x asdd-knowledge-agent

Before (143040 tokens):

- `.harness/specs/agents-spec/design.md` 1663
- `.harness/specs/agents-use-scripts/design.md` 399
- `.harness/specs/asdd-p0/design.md` 252
- `.harness/specs/asdd-p1/design.md` 369
- `.harness/specs/asdd-p2/design.md` 338
- `.harness/specs/asdd-p3/design.md` 353
- `.harness/specs/asdd-p4/design.md` 418
- `.harness/specs/asdd-roadmap/design.md` 68
- `.harness/specs/asdd-ui/design.md` 843
- `.harness/specs/context-pack-adoption/design.md` 9470
- `.harness/specs/context-pack-boot-scope/design.md` 8863
- `.harness/specs/context-pack-stale-owner/design.md` 648
- `.harness/specs/context-pack/design.md` 11603
- `.harness/specs/cost-metrics/design.md` 813
- `.harness/specs/docs-p5-wave1/design.md` 205
- `.harness/specs/egm-shaping/design.md` 827
- `.harness/specs/grounded-shaping/design.md` 851
- `.harness/specs/intent-intake/design.md` 741
- `.harness/specs/jev-gate-nest/design.md` 256
- `.harness/specs/jev-module/design.md` 1670
- `.harness/specs/kit-hygiene/design.md` 1853
- `.harness/specs/kit-playbook/design.md` 106
- `.harness/specs/knowledge-nest/design.md` 302
- `.harness/specs/learn-eval-gate/design.md` 964
- `.harness/specs/mcp-standalone/design.md` 423
- `.harness/specs/microkernel-polish/design.md` 669
- `.harness/specs/mutation-testing/design.md` 1411
- `.harness/specs/po-readonly-gate/design.md` 176
- `.harness/specs/review-quality/design.md` 827
- `.harness/specs/rule-coverage/design.md` 830
- `.harness/specs/security-review/design.md` 1393
- `.harness/specs/sensor-fixes/design.md` 469
- `.harness/specs/shaping-agent/design.md` 397
- `.harness/specs/shaping-cloud-setup/design.md` 560
- `.harness/specs/skill-eval-portable/design.md` 505
- `.harness/specs/skill-eval/design.md` 1144
- `.harness/specs/skills-spec/design.md` 1144
- `.harness/specs/spec-drift-adoption/design.md` 808
- `.harness/specs/spec-drift-apps/design.md` 912
- `.harness/specs/spec-drift-demand/design.md` 786
- `.harness/specs/spec-drift-depth/design.md` 1128
- `.harness/specs/spec-drift-empty/design.md` 740
- `.harness/specs/spec-drift-merge/design.md` 619
- `.harness/specs/steering-conformance/design.md` 397
- `.harness/specs/telemetry-emitters/design.md` 17343
- `.harness/specs/telemetry-phase2/design.md` 489
- `.harness/specs/tracker-binding/design.md` 598
- `.harness/specs/ui-gate-decisions/design.md` 1047
- `.harness/specs/ui-insights/design.md` 555
- `.harness/state/registry.json` 9714
- `.harness/state/slices/platform-contract/manifest.json` 1362
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 3743
- `docs/dissent-log.md` 93
- `docs/knowledge-base/README.md` 185
- `docs/knowledge-base/steering-proposals/SP-001.md` 749
- `docs/knowledge-base/steering-proposals/SP-002.md` 852
- `docs/knowledge-base/steering-proposals/SP-003.md` 987
- `docs/knowledge-base/steering-proposals/SP-004.md` 891
- `docs/knowledge-base/steering-proposals/SP-005.md` 880
- `docs/knowledge-base/steering-proposals/SP-006.md` 959
- `docs/knowledge-base/steering-proposals/SP-007.md` 2241
- `docs/knowledge-base/steering-proposals/SP-008.md` 1712
- `docs/knowledge-base/steering-proposals/SP-009.md` 1147
- `docs/knowledge-base/steering-proposals/SP-010.md` 826
- `docs/knowledge-base/steering-proposals/SP-011.md` 362
- `docs/knowledge-base/steering-proposals/SP-012.md` 876
- `docs/knowledge-base/steering-proposals/SP-013.md` 944
- `docs/knowledge-base/steering-proposals/SP-014.md` 1261
- `docs/knowledge-base/steering-proposals/SP-015.md` 1161
- `docs/knowledge-base/steering-proposals/SP-016.md` 1368
- `docs/knowledge-base/steering-proposals/SP-017.md` 830
- `docs/knowledge-base/steering-proposals/SP-018.md` 1936
- `docs/knowledge-base/steering-proposals/SP-019.md` 862

After (47765 tokens):

- `asdd context platform-contract --budget 8000 (stdout)` 579
- `asdd context "design decision ADR platform-contract" --budget 8000 (stdout)` 7924
- `.harness/state/slices/platform-contract/manifest.json` 1362
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 3743
- `docs/dissent-log.md` 93
- `docs/knowledge-base/README.md` 185
- `docs/knowledge-base/steering-proposals/SP-001.md` 749
- `docs/knowledge-base/steering-proposals/SP-002.md` 852
- `docs/knowledge-base/steering-proposals/SP-003.md` 987
- `docs/knowledge-base/steering-proposals/SP-004.md` 891
- `docs/knowledge-base/steering-proposals/SP-005.md` 880
- `docs/knowledge-base/steering-proposals/SP-006.md` 959
- `docs/knowledge-base/steering-proposals/SP-007.md` 2241
- `docs/knowledge-base/steering-proposals/SP-008.md` 1712
- `docs/knowledge-base/steering-proposals/SP-009.md` 1147
- `docs/knowledge-base/steering-proposals/SP-010.md` 826
- `docs/knowledge-base/steering-proposals/SP-011.md` 362
- `docs/knowledge-base/steering-proposals/SP-012.md` 876
- `docs/knowledge-base/steering-proposals/SP-013.md` 944
- `docs/knowledge-base/steering-proposals/SP-014.md` 1261
- `docs/knowledge-base/steering-proposals/SP-015.md` 1161
- `docs/knowledge-base/steering-proposals/SP-016.md` 1368
- `docs/knowledge-base/steering-proposals/SP-017.md` 830
- `docs/knowledge-base/steering-proposals/SP-018.md` 1936
- `docs/knowledge-base/steering-proposals/SP-019.md` 862

### kit-hygiene x asdd-discovery-agent

Before (44590 tokens):

- `.harness/features/kit-hygiene.features.json` 2742
- `.harness/specs/kit-hygiene/capability.md` 1720
- `.harness/specs/kit-hygiene/intent.md` 906
- `.harness/specs/kit-hygiene/spec-validation-report.md` 645
- `.harness/state/registry.json` 9714
- `.harness/state/slices/kit-hygiene/manifest.json` 3887
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (31867 tokens):

- `asdd context kit-hygiene --budget 8000 (stdout)` 7966
- `.harness/features/kit-hygiene.features.json` 2742
- `.harness/specs/kit-hygiene/capability.md` 1720
- `.harness/specs/kit-hygiene/intent.md` 906
- `.harness/specs/kit-hygiene/spec-validation-report.md` 645
- `.harness/state/slices/kit-hygiene/manifest.json` 3887
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

### kit-hygiene x asdd-lite-agent

Before (37307 tokens):

- `.harness/specs/kit-hygiene/design.md` 1853
- `.harness/specs/kit-hygiene/intent.md` 906
- `.harness/specs/kit-hygiene/tasks.md` 1713
- `.harness/state/registry.json` 9714
- `.harness/state/slices/kit-hygiene/manifest.json` 3887
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/structure.md` 1269
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (24584 tokens):

- `asdd context kit-hygiene --budget 8000 (stdout)` 7966
- `.harness/specs/kit-hygiene/design.md` 1853
- `.harness/specs/kit-hygiene/intent.md` 906
- `.harness/specs/kit-hygiene/tasks.md` 1713
- `.harness/state/slices/kit-hygiene/manifest.json` 3887
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/session-loop.md` 2181
- `AGENTS.md` 1369

### kit-hygiene x asdd-spec-agent

Before (39398 tokens):

- `.harness/specs/kit-hygiene/capability.md` 1720
- `.harness/specs/kit-hygiene/intent.md` 906
- `.harness/specs/kit-hygiene/requirements.md` 1792
- `.harness/specs/kit-hygiene/spec-validation-report.md` 645
- `.harness/state/registry.json` 9714
- `.harness/state/slices/kit-hygiene/manifest.json` 3887
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (37650 tokens):

- `asdd context kit-hygiene --budget 8000 (stdout)` 7966
- `.harness/specs/kit-hygiene/capability.md` 1720
- `.harness/specs/kit-hygiene/intent.md` 906
- `.harness/specs/kit-hygiene/requirements.md` 1792
- `.harness/specs/kit-hygiene/spec-validation-report.md` 645
- `.harness/state/slices/kit-hygiene/manifest.json` 3887
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

### kit-hygiene x asdd-validation-agent

Before (54621 tokens):

- `.harness/specs/kit-hygiene/capability.md` 1720
- `.harness/specs/kit-hygiene/requirements.md` 1792
- `.harness/specs/kit-hygiene/spec-validation-report.md` 645
- `.harness/state/registry.json` 9714
- `.harness/state/slices/kit-hygiene/manifest.json` 3887
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916
- `docs/dissent-log.md` 93

After (39338 tokens):

- `asdd context kit-hygiene --budget 8000 (stdout)` 7966
- `.harness/specs/kit-hygiene/capability.md` 1720
- `.harness/specs/kit-hygiene/requirements.md` 1792
- `.harness/specs/kit-hygiene/spec-validation-report.md` 645
- `.harness/state/slices/kit-hygiene/manifest.json` 3887
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916
- `docs/dissent-log.md` 93

### kit-hygiene x asdd-domain-agent

Before (40927 tokens):

- `.harness/specs/kit-hygiene/capability.md` 1720
- `.harness/specs/kit-hygiene/requirements.md` 1792
- `.harness/specs/kit-hygiene/spec-validation-report.md` 645
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (34790 tokens):

- `asdd context kit-hygiene --budget 8000 (stdout)` 7966
- `.harness/specs/kit-hygiene/capability.md` 1720
- `.harness/specs/kit-hygiene/requirements.md` 1792
- `.harness/specs/kit-hygiene/spec-validation-report.md` 645
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

### kit-hygiene x asdd-design-agent

Before (54661 tokens):

- `.harness/specs/kit-hygiene/design.md` 1853
- `.harness/specs/kit-hygiene/requirements.md` 1792
- `.harness/specs/kit-hygiene/spec-validation-report.md` 645
- `.harness/state/registry.json` 9714
- `.harness/state/slices/kit-hygiene/manifest.json` 3887
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (39461 tokens):

- `asdd context kit-hygiene --budget 8000 (stdout)` 7966
- `.harness/specs/kit-hygiene/design.md` 1853
- `.harness/specs/kit-hygiene/requirements.md` 1792
- `.harness/specs/kit-hygiene/spec-validation-report.md` 645
- `.harness/state/slices/kit-hygiene/manifest.json` 3887
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

### kit-hygiene x asdd-task-planning-agent

Before (44870 tokens):

- `.harness/features/kit-hygiene.features.json` 2742
- `.harness/specs/kit-hygiene/design.md` 1853
- `.harness/specs/kit-hygiene/requirements.md` 1792
- `.harness/specs/kit-hygiene/tasks.md` 1713
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (34630 tokens):

- `asdd context kit-hygiene --budget 8000 (stdout)` 7966
- `.harness/features/kit-hygiene.features.json` 2742
- `.harness/specs/kit-hygiene/design.md` 1853
- `.harness/specs/kit-hygiene/requirements.md` 1792
- `.harness/specs/kit-hygiene/tasks.md` 1713
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

### kit-hygiene x asdd-implementation-agent

Before (62214 tokens):

- `.harness/features/kit-hygiene.features.json` 2742
- `.harness/specs/kit-hygiene/design.md` 1853
- `.harness/specs/kit-hygiene/requirements.md` 1792
- `.harness/specs/kit-hygiene/tasks.md` 1713
- `.harness/state/registry.json` 9714
- `.harness/state/slices/kit-hygiene/manifest.json` 3887
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 3743
- `docs/architecture/domain-model.md` 8916

After (42429 tokens):

- `asdd context kit-hygiene --budget 8000 (stdout)` 7966
- `.harness/features/kit-hygiene.features.json` 2742
- `.harness/specs/kit-hygiene/design.md` 1853
- `.harness/specs/kit-hygiene/requirements.md` 1792
- `.harness/specs/kit-hygiene/tasks.md` 1713
- `.harness/state/slices/kit-hygiene/manifest.json` 3887
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 3743

### kit-hygiene x asdd-qa-agent

Before (11737 tokens):

- `.harness/specs/kit-hygiene/design.md` 1853
- `.harness/specs/kit-hygiene/requirements.md` 1792
- `.harness/specs/kit-hygiene/spec-coverage-report.md` 869
- `.harness/specs/kit-hygiene/tasks.md` 1713
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.project.md` 1098
- `AGENTS.md` 1369

After (19703 tokens):

- `asdd context kit-hygiene --budget 8000 (stdout)` 7966
- `.harness/specs/kit-hygiene/design.md` 1853
- `.harness/specs/kit-hygiene/requirements.md` 1792
- `.harness/specs/kit-hygiene/spec-coverage-report.md` 869
- `.harness/specs/kit-hygiene/tasks.md` 1713
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.project.md` 1098
- `AGENTS.md` 1369

### kit-hygiene x asdd-refactor-agent

Before (31499 tokens):

- `.harness/specs/kit-hygiene/design.md` 1853
- `.harness/specs/kit-hygiene/requirements.md` 1792
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

After (29801 tokens):

- `asdd context kit-hygiene --budget 8000 (stdout)` 7966
- `.harness/specs/kit-hygiene/design.md` 1853
- `.harness/specs/kit-hygiene/requirements.md` 1792
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `AGENTS.md` 1369

### kit-hygiene x asdd-knowledge-agent

Before (145565 tokens):

- `.harness/specs/agents-spec/design.md` 1663
- `.harness/specs/agents-use-scripts/design.md` 399
- `.harness/specs/asdd-p0/design.md` 252
- `.harness/specs/asdd-p1/design.md` 369
- `.harness/specs/asdd-p2/design.md` 338
- `.harness/specs/asdd-p3/design.md` 353
- `.harness/specs/asdd-p4/design.md` 418
- `.harness/specs/asdd-roadmap/design.md` 68
- `.harness/specs/asdd-ui/design.md` 843
- `.harness/specs/context-pack-adoption/design.md` 9470
- `.harness/specs/context-pack-boot-scope/design.md` 8863
- `.harness/specs/context-pack-stale-owner/design.md` 648
- `.harness/specs/context-pack/design.md` 11603
- `.harness/specs/cost-metrics/design.md` 813
- `.harness/specs/docs-p5-wave1/design.md` 205
- `.harness/specs/egm-shaping/design.md` 827
- `.harness/specs/grounded-shaping/design.md` 851
- `.harness/specs/intent-intake/design.md` 741
- `.harness/specs/jev-gate-nest/design.md` 256
- `.harness/specs/jev-module/design.md` 1670
- `.harness/specs/kit-hygiene/design.md` 1853
- `.harness/specs/kit-playbook/design.md` 106
- `.harness/specs/knowledge-nest/design.md` 302
- `.harness/specs/learn-eval-gate/design.md` 964
- `.harness/specs/mcp-standalone/design.md` 423
- `.harness/specs/microkernel-polish/design.md` 669
- `.harness/specs/mutation-testing/design.md` 1411
- `.harness/specs/po-readonly-gate/design.md` 176
- `.harness/specs/review-quality/design.md` 827
- `.harness/specs/rule-coverage/design.md` 830
- `.harness/specs/security-review/design.md` 1393
- `.harness/specs/sensor-fixes/design.md` 469
- `.harness/specs/shaping-agent/design.md` 397
- `.harness/specs/shaping-cloud-setup/design.md` 560
- `.harness/specs/skill-eval-portable/design.md` 505
- `.harness/specs/skill-eval/design.md` 1144
- `.harness/specs/skills-spec/design.md` 1144
- `.harness/specs/spec-drift-adoption/design.md` 808
- `.harness/specs/spec-drift-apps/design.md` 912
- `.harness/specs/spec-drift-demand/design.md` 786
- `.harness/specs/spec-drift-depth/design.md` 1128
- `.harness/specs/spec-drift-empty/design.md` 740
- `.harness/specs/spec-drift-merge/design.md` 619
- `.harness/specs/steering-conformance/design.md` 397
- `.harness/specs/telemetry-emitters/design.md` 17343
- `.harness/specs/telemetry-phase2/design.md` 489
- `.harness/specs/tracker-binding/design.md` 598
- `.harness/specs/ui-gate-decisions/design.md` 1047
- `.harness/specs/ui-insights/design.md` 555
- `.harness/state/registry.json` 9714
- `.harness/state/slices/kit-hygiene/manifest.json` 3887
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 3743
- `docs/dissent-log.md` 93
- `docs/knowledge-base/README.md` 185
- `docs/knowledge-base/steering-proposals/SP-001.md` 749
- `docs/knowledge-base/steering-proposals/SP-002.md` 852
- `docs/knowledge-base/steering-proposals/SP-003.md` 987
- `docs/knowledge-base/steering-proposals/SP-004.md` 891
- `docs/knowledge-base/steering-proposals/SP-005.md` 880
- `docs/knowledge-base/steering-proposals/SP-006.md` 959
- `docs/knowledge-base/steering-proposals/SP-007.md` 2241
- `docs/knowledge-base/steering-proposals/SP-008.md` 1712
- `docs/knowledge-base/steering-proposals/SP-009.md` 1147
- `docs/knowledge-base/steering-proposals/SP-010.md` 826
- `docs/knowledge-base/steering-proposals/SP-011.md` 362
- `docs/knowledge-base/steering-proposals/SP-012.md` 876
- `docs/knowledge-base/steering-proposals/SP-013.md` 944
- `docs/knowledge-base/steering-proposals/SP-014.md` 1261
- `docs/knowledge-base/steering-proposals/SP-015.md` 1161
- `docs/knowledge-base/steering-proposals/SP-016.md` 1368
- `docs/knowledge-base/steering-proposals/SP-017.md` 830
- `docs/knowledge-base/steering-proposals/SP-018.md` 1936
- `docs/knowledge-base/steering-proposals/SP-019.md` 862

After (59210 tokens):

- `asdd context kit-hygiene --budget 8000 (stdout)` 7966
- `asdd context "design decision ADR kit-hygiene" --budget 8000 (stdout)` 7604
- `.harness/specs/kit-hygiene/design.md` 1853
- `.harness/state/slices/kit-hygiene/manifest.json` 3887
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 3743
- `docs/dissent-log.md` 93
- `docs/knowledge-base/README.md` 185
- `docs/knowledge-base/steering-proposals/SP-001.md` 749
- `docs/knowledge-base/steering-proposals/SP-002.md` 852
- `docs/knowledge-base/steering-proposals/SP-003.md` 987
- `docs/knowledge-base/steering-proposals/SP-004.md` 891
- `docs/knowledge-base/steering-proposals/SP-005.md` 880
- `docs/knowledge-base/steering-proposals/SP-006.md` 959
- `docs/knowledge-base/steering-proposals/SP-007.md` 2241
- `docs/knowledge-base/steering-proposals/SP-008.md` 1712
- `docs/knowledge-base/steering-proposals/SP-009.md` 1147
- `docs/knowledge-base/steering-proposals/SP-010.md` 826
- `docs/knowledge-base/steering-proposals/SP-011.md` 362
- `docs/knowledge-base/steering-proposals/SP-012.md` 876
- `docs/knowledge-base/steering-proposals/SP-013.md` 944
- `docs/knowledge-base/steering-proposals/SP-014.md` 1261
- `docs/knowledge-base/steering-proposals/SP-015.md` 1161
- `docs/knowledge-base/steering-proposals/SP-016.md` 1368
- `docs/knowledge-base/steering-proposals/SP-017.md` 830
- `docs/knowledge-base/steering-proposals/SP-018.md` 1936
- `docs/knowledge-base/steering-proposals/SP-019.md` 862

### cost-metrics x asdd-discovery-agent

Before (37574 tokens):

- `.harness/features/cost-metrics.features.json` 1111
- `.harness/specs/cost-metrics/capability.md` 223
- `.harness/state/registry.json` 9714
- `.harness/state/slices/cost-metrics/manifest.json` 1550
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (24822 tokens):

- `asdd context cost-metrics --budget 8000 (stdout)` 7937
- `.harness/features/cost-metrics.features.json` 1111
- `.harness/specs/cost-metrics/capability.md` 223
- `.harness/state/slices/cost-metrics/manifest.json` 1550
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

Missing mandatory files (not counted on either side):

- `.harness/specs/cost-metrics/intent.md`

### cost-metrics x asdd-lite-agent

Before (31938 tokens):

- `.harness/specs/cost-metrics/design.md` 813
- `.harness/specs/cost-metrics/spec.md` 419
- `.harness/specs/cost-metrics/tasks.md` 208
- `.harness/state/registry.json` 9714
- `.harness/state/slices/cost-metrics/manifest.json` 1550
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/structure.md` 1269
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (19186 tokens):

- `asdd context cost-metrics --budget 8000 (stdout)` 7937
- `.harness/specs/cost-metrics/design.md` 813
- `.harness/specs/cost-metrics/spec.md` 419
- `.harness/specs/cost-metrics/tasks.md` 208
- `.harness/state/slices/cost-metrics/manifest.json` 1550
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/session-loop.md` 2181
- `AGENTS.md` 1369

Missing mandatory files (not counted on either side):

- `.harness/specs/cost-metrics/intent.md`

### cost-metrics x asdd-spec-agent

Before (32349 tokens):

- `.harness/specs/cost-metrics/capability.md` 223
- `.harness/specs/cost-metrics/requirements.md` 128
- `.harness/state/registry.json` 9714
- `.harness/state/slices/cost-metrics/manifest.json` 1550
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (30572 tokens):

- `asdd context cost-metrics --budget 8000 (stdout)` 7937
- `.harness/specs/cost-metrics/capability.md` 223
- `.harness/specs/cost-metrics/requirements.md` 128
- `.harness/state/slices/cost-metrics/manifest.json` 1550
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

Missing mandatory files (not counted on either side):

- `.harness/specs/cost-metrics/intent.md`

### cost-metrics x asdd-validation-agent

Before (48478 tokens):

- `.harness/specs/cost-metrics/capability.md` 223
- `.harness/specs/cost-metrics/requirements.md` 128
- `.harness/state/registry.json` 9714
- `.harness/state/slices/cost-metrics/manifest.json` 1550
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916
- `docs/dissent-log.md` 93

After (33166 tokens):

- `asdd context cost-metrics --budget 8000 (stdout)` 7937
- `.harness/specs/cost-metrics/capability.md` 223
- `.harness/specs/cost-metrics/requirements.md` 128
- `.harness/state/slices/cost-metrics/manifest.json` 1550
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916
- `docs/dissent-log.md` 93

### cost-metrics x asdd-domain-agent

Before (37121 tokens):

- `.harness/specs/cost-metrics/capability.md` 223
- `.harness/specs/cost-metrics/requirements.md` 128
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (30955 tokens):

- `asdd context cost-metrics --budget 8000 (stdout)` 7937
- `.harness/specs/cost-metrics/capability.md` 223
- `.harness/specs/cost-metrics/requirements.md` 128
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

Missing mandatory files (not counted on either side):

- `.harness/specs/cost-metrics/spec-validation-report.md`

### cost-metrics x asdd-design-agent

Before (48975 tokens):

- `.harness/specs/cost-metrics/design.md` 813
- `.harness/specs/cost-metrics/requirements.md` 128
- `.harness/state/registry.json` 9714
- `.harness/state/slices/cost-metrics/manifest.json` 1550
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (33746 tokens):

- `asdd context cost-metrics --budget 8000 (stdout)` 7937
- `.harness/specs/cost-metrics/design.md` 813
- `.harness/specs/cost-metrics/requirements.md` 128
- `.harness/state/slices/cost-metrics/manifest.json` 1550
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

Missing mandatory files (not counted on either side):

- `.harness/specs/cost-metrics/spec-validation-report.md`

### cost-metrics x asdd-task-planning-agent

Before (39030 tokens):

- `.harness/features/cost-metrics.features.json` 1111
- `.harness/specs/cost-metrics/design.md` 813
- `.harness/specs/cost-metrics/requirements.md` 128
- `.harness/specs/cost-metrics/tasks.md` 208
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (28761 tokens):

- `asdd context cost-metrics --budget 8000 (stdout)` 7937
- `.harness/features/cost-metrics.features.json` 1111
- `.harness/specs/cost-metrics/design.md` 813
- `.harness/specs/cost-metrics/requirements.md` 128
- `.harness/specs/cost-metrics/tasks.md` 208
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

### cost-metrics x asdd-implementation-agent

Before (54037 tokens):

- `.harness/features/cost-metrics.features.json` 1111
- `.harness/specs/cost-metrics/design.md` 813
- `.harness/specs/cost-metrics/requirements.md` 128
- `.harness/specs/cost-metrics/tasks.md` 208
- `.harness/state/registry.json` 9714
- `.harness/state/slices/cost-metrics/manifest.json` 1550
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 3743
- `docs/architecture/domain-model.md` 8916

After (34223 tokens):

- `asdd context cost-metrics --budget 8000 (stdout)` 7937
- `.harness/features/cost-metrics.features.json` 1111
- `.harness/specs/cost-metrics/design.md` 813
- `.harness/specs/cost-metrics/requirements.md` 128
- `.harness/specs/cost-metrics/tasks.md` 208
- `.harness/state/slices/cost-metrics/manifest.json` 1550
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 3743

### cost-metrics x asdd-qa-agent

Before (6659 tokens):

- `.harness/specs/cost-metrics/design.md` 813
- `.harness/specs/cost-metrics/requirements.md` 128
- `.harness/specs/cost-metrics/tasks.md` 208
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.project.md` 1098
- `AGENTS.md` 1369

After (14596 tokens):

- `asdd context cost-metrics --budget 8000 (stdout)` 7937
- `.harness/specs/cost-metrics/design.md` 813
- `.harness/specs/cost-metrics/requirements.md` 128
- `.harness/specs/cost-metrics/tasks.md` 208
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.project.md` 1098
- `AGENTS.md` 1369

### cost-metrics x asdd-refactor-agent

Before (28795 tokens):

- `.harness/specs/cost-metrics/design.md` 813
- `.harness/specs/cost-metrics/requirements.md` 128
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

After (27068 tokens):

- `asdd context cost-metrics --budget 8000 (stdout)` 7937
- `.harness/specs/cost-metrics/design.md` 813
- `.harness/specs/cost-metrics/requirements.md` 128
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `AGENTS.md` 1369

### cost-metrics x asdd-knowledge-agent

Before (143228 tokens):

- `.harness/specs/agents-spec/design.md` 1663
- `.harness/specs/agents-use-scripts/design.md` 399
- `.harness/specs/asdd-p0/design.md` 252
- `.harness/specs/asdd-p1/design.md` 369
- `.harness/specs/asdd-p2/design.md` 338
- `.harness/specs/asdd-p3/design.md` 353
- `.harness/specs/asdd-p4/design.md` 418
- `.harness/specs/asdd-roadmap/design.md` 68
- `.harness/specs/asdd-ui/design.md` 843
- `.harness/specs/context-pack-adoption/design.md` 9470
- `.harness/specs/context-pack-boot-scope/design.md` 8863
- `.harness/specs/context-pack-stale-owner/design.md` 648
- `.harness/specs/context-pack/design.md` 11603
- `.harness/specs/cost-metrics/design.md` 813
- `.harness/specs/docs-p5-wave1/design.md` 205
- `.harness/specs/egm-shaping/design.md` 827
- `.harness/specs/grounded-shaping/design.md` 851
- `.harness/specs/intent-intake/design.md` 741
- `.harness/specs/jev-gate-nest/design.md` 256
- `.harness/specs/jev-module/design.md` 1670
- `.harness/specs/kit-hygiene/design.md` 1853
- `.harness/specs/kit-playbook/design.md` 106
- `.harness/specs/knowledge-nest/design.md` 302
- `.harness/specs/learn-eval-gate/design.md` 964
- `.harness/specs/mcp-standalone/design.md` 423
- `.harness/specs/microkernel-polish/design.md` 669
- `.harness/specs/mutation-testing/design.md` 1411
- `.harness/specs/po-readonly-gate/design.md` 176
- `.harness/specs/review-quality/design.md` 827
- `.harness/specs/rule-coverage/design.md` 830
- `.harness/specs/security-review/design.md` 1393
- `.harness/specs/sensor-fixes/design.md` 469
- `.harness/specs/shaping-agent/design.md` 397
- `.harness/specs/shaping-cloud-setup/design.md` 560
- `.harness/specs/skill-eval-portable/design.md` 505
- `.harness/specs/skill-eval/design.md` 1144
- `.harness/specs/skills-spec/design.md` 1144
- `.harness/specs/spec-drift-adoption/design.md` 808
- `.harness/specs/spec-drift-apps/design.md` 912
- `.harness/specs/spec-drift-demand/design.md` 786
- `.harness/specs/spec-drift-depth/design.md` 1128
- `.harness/specs/spec-drift-empty/design.md` 740
- `.harness/specs/spec-drift-merge/design.md` 619
- `.harness/specs/steering-conformance/design.md` 397
- `.harness/specs/telemetry-emitters/design.md` 17343
- `.harness/specs/telemetry-phase2/design.md` 489
- `.harness/specs/tracker-binding/design.md` 598
- `.harness/specs/ui-gate-decisions/design.md` 1047
- `.harness/specs/ui-insights/design.md` 555
- `.harness/state/registry.json` 9714
- `.harness/state/slices/cost-metrics/manifest.json` 1550
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 3743
- `docs/dissent-log.md` 93
- `docs/knowledge-base/README.md` 185
- `docs/knowledge-base/steering-proposals/SP-001.md` 749
- `docs/knowledge-base/steering-proposals/SP-002.md` 852
- `docs/knowledge-base/steering-proposals/SP-003.md` 987
- `docs/knowledge-base/steering-proposals/SP-004.md` 891
- `docs/knowledge-base/steering-proposals/SP-005.md` 880
- `docs/knowledge-base/steering-proposals/SP-006.md` 959
- `docs/knowledge-base/steering-proposals/SP-007.md` 2241
- `docs/knowledge-base/steering-proposals/SP-008.md` 1712
- `docs/knowledge-base/steering-proposals/SP-009.md` 1147
- `docs/knowledge-base/steering-proposals/SP-010.md` 826
- `docs/knowledge-base/steering-proposals/SP-011.md` 362
- `docs/knowledge-base/steering-proposals/SP-012.md` 876
- `docs/knowledge-base/steering-proposals/SP-013.md` 944
- `docs/knowledge-base/steering-proposals/SP-014.md` 1261
- `docs/knowledge-base/steering-proposals/SP-015.md` 1161
- `docs/knowledge-base/steering-proposals/SP-016.md` 1368
- `docs/knowledge-base/steering-proposals/SP-017.md` 830
- `docs/knowledge-base/steering-proposals/SP-018.md` 1936
- `docs/knowledge-base/steering-proposals/SP-019.md` 862

After (56168 tokens):

- `asdd context cost-metrics --budget 8000 (stdout)` 7937
- `asdd context "design decision ADR cost-metrics" --budget 8000 (stdout)` 7968
- `.harness/specs/cost-metrics/design.md` 813
- `.harness/state/slices/cost-metrics/manifest.json` 1550
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 3743
- `docs/dissent-log.md` 93
- `docs/knowledge-base/README.md` 185
- `docs/knowledge-base/steering-proposals/SP-001.md` 749
- `docs/knowledge-base/steering-proposals/SP-002.md` 852
- `docs/knowledge-base/steering-proposals/SP-003.md` 987
- `docs/knowledge-base/steering-proposals/SP-004.md` 891
- `docs/knowledge-base/steering-proposals/SP-005.md` 880
- `docs/knowledge-base/steering-proposals/SP-006.md` 959
- `docs/knowledge-base/steering-proposals/SP-007.md` 2241
- `docs/knowledge-base/steering-proposals/SP-008.md` 1712
- `docs/knowledge-base/steering-proposals/SP-009.md` 1147
- `docs/knowledge-base/steering-proposals/SP-010.md` 826
- `docs/knowledge-base/steering-proposals/SP-011.md` 362
- `docs/knowledge-base/steering-proposals/SP-012.md` 876
- `docs/knowledge-base/steering-proposals/SP-013.md` 944
- `docs/knowledge-base/steering-proposals/SP-014.md` 1261
- `docs/knowledge-base/steering-proposals/SP-015.md` 1161
- `docs/knowledge-base/steering-proposals/SP-016.md` 1368
- `docs/knowledge-base/steering-proposals/SP-017.md` 830
- `docs/knowledge-base/steering-proposals/SP-018.md` 1936
- `docs/knowledge-base/steering-proposals/SP-019.md` 862

### tracker-binding x asdd-discovery-agent

Before (37225 tokens):

- `.harness/features/tracker-binding.features.json` 881
- `.harness/specs/tracker-binding/capability.md` 209
- `.harness/state/registry.json` 9714
- `.harness/state/slices/tracker-binding/manifest.json` 1445
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (20185 tokens):

- `asdd context tracker-binding --budget 8000 (stdout)` 3649
- `.harness/features/tracker-binding.features.json` 881
- `.harness/specs/tracker-binding/capability.md` 209
- `.harness/state/slices/tracker-binding/manifest.json` 1445
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

Missing mandatory files (not counted on either side):

- `.harness/specs/tracker-binding/intent.md`

### tracker-binding x asdd-lite-agent

Before (31701 tokens):

- `.harness/specs/tracker-binding/design.md` 598
- `.harness/specs/tracker-binding/spec.md` 554
- `.harness/specs/tracker-binding/tasks.md` 156
- `.harness/state/registry.json` 9714
- `.harness/state/slices/tracker-binding/manifest.json` 1445
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/structure.md` 1269
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (14661 tokens):

- `asdd context tracker-binding --budget 8000 (stdout)` 3649
- `.harness/specs/tracker-binding/design.md` 598
- `.harness/specs/tracker-binding/spec.md` 554
- `.harness/specs/tracker-binding/tasks.md` 156
- `.harness/state/slices/tracker-binding/manifest.json` 1445
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/session-loop.md` 2181
- `AGENTS.md` 1369

Missing mandatory files (not counted on either side):

- `.harness/specs/tracker-binding/intent.md`

### tracker-binding x asdd-spec-agent

Before (32293 tokens):

- `.harness/specs/tracker-binding/capability.md` 209
- `.harness/specs/tracker-binding/requirements.md` 191
- `.harness/state/registry.json` 9714
- `.harness/state/slices/tracker-binding/manifest.json` 1445
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (26228 tokens):

- `asdd context tracker-binding --budget 8000 (stdout)` 3649
- `.harness/specs/tracker-binding/capability.md` 209
- `.harness/specs/tracker-binding/requirements.md` 191
- `.harness/state/slices/tracker-binding/manifest.json` 1445
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

Missing mandatory files (not counted on either side):

- `.harness/specs/tracker-binding/intent.md`

### tracker-binding x asdd-validation-agent

Before (48422 tokens):

- `.harness/specs/tracker-binding/capability.md` 209
- `.harness/specs/tracker-binding/requirements.md` 191
- `.harness/state/registry.json` 9714
- `.harness/state/slices/tracker-binding/manifest.json` 1445
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916
- `docs/dissent-log.md` 93

After (28822 tokens):

- `asdd context tracker-binding --budget 8000 (stdout)` 3649
- `.harness/specs/tracker-binding/capability.md` 209
- `.harness/specs/tracker-binding/requirements.md` 191
- `.harness/state/slices/tracker-binding/manifest.json` 1445
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916
- `docs/dissent-log.md` 93

### tracker-binding x asdd-domain-agent

Before (37170 tokens):

- `.harness/specs/tracker-binding/capability.md` 209
- `.harness/specs/tracker-binding/requirements.md` 191
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (26716 tokens):

- `asdd context tracker-binding --budget 8000 (stdout)` 3649
- `.harness/specs/tracker-binding/capability.md` 209
- `.harness/specs/tracker-binding/requirements.md` 191
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

Missing mandatory files (not counted on either side):

- `.harness/specs/tracker-binding/spec-validation-report.md`

### tracker-binding x asdd-design-agent

Before (48718 tokens):

- `.harness/specs/tracker-binding/design.md` 598
- `.harness/specs/tracker-binding/requirements.md` 191
- `.harness/state/registry.json` 9714
- `.harness/state/slices/tracker-binding/manifest.json` 1445
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (29201 tokens):

- `asdd context tracker-binding --budget 8000 (stdout)` 3649
- `.harness/specs/tracker-binding/design.md` 598
- `.harness/specs/tracker-binding/requirements.md` 191
- `.harness/state/slices/tracker-binding/manifest.json` 1445
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

Missing mandatory files (not counted on either side):

- `.harness/specs/tracker-binding/spec-validation-report.md`

### tracker-binding x asdd-task-planning-agent

Before (38596 tokens):

- `.harness/features/tracker-binding.features.json` 881
- `.harness/specs/tracker-binding/design.md` 598
- `.harness/specs/tracker-binding/requirements.md` 191
- `.harness/specs/tracker-binding/tasks.md` 156
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 8916

After (24039 tokens):

- `asdd context tracker-binding --budget 8000 (stdout)` 3649
- `.harness/features/tracker-binding.features.json` 881
- `.harness/specs/tracker-binding/design.md` 598
- `.harness/specs/tracker-binding/requirements.md` 191
- `.harness/specs/tracker-binding/tasks.md` 156
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

### tracker-binding x asdd-implementation-agent

Before (53498 tokens):

- `.harness/features/tracker-binding.features.json` 881
- `.harness/specs/tracker-binding/design.md` 598
- `.harness/specs/tracker-binding/requirements.md` 191
- `.harness/specs/tracker-binding/tasks.md` 156
- `.harness/state/registry.json` 9714
- `.harness/state/slices/tracker-binding/manifest.json` 1445
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 3743
- `docs/architecture/domain-model.md` 8916

After (29396 tokens):

- `asdd context tracker-binding --budget 8000 (stdout)` 3649
- `.harness/features/tracker-binding.features.json` 881
- `.harness/specs/tracker-binding/design.md` 598
- `.harness/specs/tracker-binding/requirements.md` 191
- `.harness/specs/tracker-binding/tasks.md` 156
- `.harness/state/slices/tracker-binding/manifest.json` 1445
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 3743

### tracker-binding x asdd-qa-agent

Before (6455 tokens):

- `.harness/specs/tracker-binding/design.md` 598
- `.harness/specs/tracker-binding/requirements.md` 191
- `.harness/specs/tracker-binding/tasks.md` 156
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.project.md` 1098
- `AGENTS.md` 1369

After (10104 tokens):

- `asdd context tracker-binding --budget 8000 (stdout)` 3649
- `.harness/specs/tracker-binding/design.md` 598
- `.harness/specs/tracker-binding/requirements.md` 191
- `.harness/specs/tracker-binding/tasks.md` 156
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.project.md` 1098
- `AGENTS.md` 1369

### tracker-binding x asdd-refactor-agent

Before (28643 tokens):

- `.harness/specs/tracker-binding/design.md` 598
- `.harness/specs/tracker-binding/requirements.md` 191
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

After (22628 tokens):

- `asdd context tracker-binding --budget 8000 (stdout)` 3649
- `.harness/specs/tracker-binding/design.md` 598
- `.harness/specs/tracker-binding/requirements.md` 191
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `AGENTS.md` 1369

### tracker-binding x asdd-knowledge-agent

Before (143123 tokens):

- `.harness/specs/agents-spec/design.md` 1663
- `.harness/specs/agents-use-scripts/design.md` 399
- `.harness/specs/asdd-p0/design.md` 252
- `.harness/specs/asdd-p1/design.md` 369
- `.harness/specs/asdd-p2/design.md` 338
- `.harness/specs/asdd-p3/design.md` 353
- `.harness/specs/asdd-p4/design.md` 418
- `.harness/specs/asdd-roadmap/design.md` 68
- `.harness/specs/asdd-ui/design.md` 843
- `.harness/specs/context-pack-adoption/design.md` 9470
- `.harness/specs/context-pack-boot-scope/design.md` 8863
- `.harness/specs/context-pack-stale-owner/design.md` 648
- `.harness/specs/context-pack/design.md` 11603
- `.harness/specs/cost-metrics/design.md` 813
- `.harness/specs/docs-p5-wave1/design.md` 205
- `.harness/specs/egm-shaping/design.md` 827
- `.harness/specs/grounded-shaping/design.md` 851
- `.harness/specs/intent-intake/design.md` 741
- `.harness/specs/jev-gate-nest/design.md` 256
- `.harness/specs/jev-module/design.md` 1670
- `.harness/specs/kit-hygiene/design.md` 1853
- `.harness/specs/kit-playbook/design.md` 106
- `.harness/specs/knowledge-nest/design.md` 302
- `.harness/specs/learn-eval-gate/design.md` 964
- `.harness/specs/mcp-standalone/design.md` 423
- `.harness/specs/microkernel-polish/design.md` 669
- `.harness/specs/mutation-testing/design.md` 1411
- `.harness/specs/po-readonly-gate/design.md` 176
- `.harness/specs/review-quality/design.md` 827
- `.harness/specs/rule-coverage/design.md` 830
- `.harness/specs/security-review/design.md` 1393
- `.harness/specs/sensor-fixes/design.md` 469
- `.harness/specs/shaping-agent/design.md` 397
- `.harness/specs/shaping-cloud-setup/design.md` 560
- `.harness/specs/skill-eval-portable/design.md` 505
- `.harness/specs/skill-eval/design.md` 1144
- `.harness/specs/skills-spec/design.md` 1144
- `.harness/specs/spec-drift-adoption/design.md` 808
- `.harness/specs/spec-drift-apps/design.md` 912
- `.harness/specs/spec-drift-demand/design.md` 786
- `.harness/specs/spec-drift-depth/design.md` 1128
- `.harness/specs/spec-drift-empty/design.md` 740
- `.harness/specs/spec-drift-merge/design.md` 619
- `.harness/specs/steering-conformance/design.md` 397
- `.harness/specs/telemetry-emitters/design.md` 17343
- `.harness/specs/telemetry-phase2/design.md` 489
- `.harness/specs/tracker-binding/design.md` 598
- `.harness/specs/ui-gate-decisions/design.md` 1047
- `.harness/specs/ui-insights/design.md` 555
- `.harness/state/registry.json` 9714
- `.harness/state/slices/tracker-binding/manifest.json` 1445
- `.harness/steering/README.md` 654
- `.harness/steering/_steering-profile.md` 1801
- `.harness/steering/_template-profile.md` 547
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/controls.md` 1429
- `.harness/steering/design-system.md` 108
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/structure.md` 1269
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 3743
- `docs/dissent-log.md` 93
- `docs/knowledge-base/README.md` 185
- `docs/knowledge-base/steering-proposals/SP-001.md` 749
- `docs/knowledge-base/steering-proposals/SP-002.md` 852
- `docs/knowledge-base/steering-proposals/SP-003.md` 987
- `docs/knowledge-base/steering-proposals/SP-004.md` 891
- `docs/knowledge-base/steering-proposals/SP-005.md` 880
- `docs/knowledge-base/steering-proposals/SP-006.md` 959
- `docs/knowledge-base/steering-proposals/SP-007.md` 2241
- `docs/knowledge-base/steering-proposals/SP-008.md` 1712
- `docs/knowledge-base/steering-proposals/SP-009.md` 1147
- `docs/knowledge-base/steering-proposals/SP-010.md` 826
- `docs/knowledge-base/steering-proposals/SP-011.md` 362
- `docs/knowledge-base/steering-proposals/SP-012.md` 876
- `docs/knowledge-base/steering-proposals/SP-013.md` 944
- `docs/knowledge-base/steering-proposals/SP-014.md` 1261
- `docs/knowledge-base/steering-proposals/SP-015.md` 1161
- `docs/knowledge-base/steering-proposals/SP-016.md` 1368
- `docs/knowledge-base/steering-proposals/SP-017.md` 830
- `docs/knowledge-base/steering-proposals/SP-018.md` 1936
- `docs/knowledge-base/steering-proposals/SP-019.md` 862

After (51562 tokens):

- `asdd context tracker-binding --budget 8000 (stdout)` 3649
- `asdd context "design decision ADR tracker-binding" --budget 8000 (stdout)` 7970
- `.harness/specs/tracker-binding/design.md` 598
- `.harness/state/slices/tracker-binding/manifest.json` 1445
- `.harness/steering/README.md` 654
- `.harness/steering/controls.md` 1429
- `.harness/steering/knowledge.md` 1110
- `.harness/steering/manifest.md` 1375
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 3743
- `docs/dissent-log.md` 93
- `docs/knowledge-base/README.md` 185
- `docs/knowledge-base/steering-proposals/SP-001.md` 749
- `docs/knowledge-base/steering-proposals/SP-002.md` 852
- `docs/knowledge-base/steering-proposals/SP-003.md` 987
- `docs/knowledge-base/steering-proposals/SP-004.md` 891
- `docs/knowledge-base/steering-proposals/SP-005.md` 880
- `docs/knowledge-base/steering-proposals/SP-006.md` 959
- `docs/knowledge-base/steering-proposals/SP-007.md` 2241
- `docs/knowledge-base/steering-proposals/SP-008.md` 1712
- `docs/knowledge-base/steering-proposals/SP-009.md` 1147
- `docs/knowledge-base/steering-proposals/SP-010.md` 826
- `docs/knowledge-base/steering-proposals/SP-011.md` 362
- `docs/knowledge-base/steering-proposals/SP-012.md` 876
- `docs/knowledge-base/steering-proposals/SP-013.md` 944
- `docs/knowledge-base/steering-proposals/SP-014.md` 1261
- `docs/knowledge-base/steering-proposals/SP-015.md` 1161
- `docs/knowledge-base/steering-proposals/SP-016.md` 1368
- `docs/knowledge-base/steering-proposals/SP-017.md` 830
- `docs/knowledge-base/steering-proposals/SP-018.md` 1936
- `docs/knowledge-base/steering-proposals/SP-019.md` 862
