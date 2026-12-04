# Boot-context measurement (context-pack-adoption REQ-006)

- Commit: `774d836e50a0e8c2c46091768fdd3c8bbd927484` (`git rev-parse HEAD`)
- Generated: 2026-12-04T03:46:33.967Z
- Pairs: 88 (baseline slices x slice-mode profiles)
- After set: `asdd context <slice> --budget 8000` stdout + kept reads (Appendix A rule 8)
- Estimated tokens: ceil(UTF-8 bytes / 4) per file, summed per pair

## Totals (gated: after sum <= before sum)

- Before sum: 4647980
- After sum: 3749364
- Actual reduction: 19.33%
- Gate: PASS (after <= before)

## Profiles whose after exceeds before

| slice | profile | before | after |
|---|---|---|---|
| context-pack | asdd-domain-agent | 51205 | 56900 |
| context-pack | asdd-qa-agent | 35718 | 43472 |
| context-pack | asdd-refactor-agent | 45648 | 51343 |
| mutation-testing | asdd-domain-agent | 38842 | 44773 |
| mutation-testing | asdd-qa-agent | 9398 | 17388 |
| mutation-testing | asdd-refactor-agent | 30523 | 36454 |
| cli-args | asdd-domain-agent | 36088 | 41983 |
| cli-args | asdd-qa-agent | 6139 | 14093 |
| cli-args | asdd-refactor-agent | 28320 | 34215 |
| telemetry-emitters | asdd-domain-agent | 70148 | 75653 |
| telemetry-emitters | asdd-qa-agent | 56851 | 64415 |
| telemetry-emitters | asdd-refactor-agent | 59546 | 65051 |
| platform-contract | asdd-qa-agent | 5842 | 6421 |
| kit-hygiene | asdd-domain-agent | 39687 | 45594 |
| kit-hygiene | asdd-qa-agent | 11737 | 19703 |
| kit-hygiene | asdd-refactor-agent | 31499 | 37406 |
| cost-metrics | asdd-domain-agent | 35881 | 41759 |
| cost-metrics | asdd-qa-agent | 6659 | 14596 |
| cost-metrics | asdd-refactor-agent | 28795 | 34673 |
| tracker-binding | asdd-domain-agent | 35930 | 37520 |
| tracker-binding | asdd-qa-agent | 6455 | 10104 |
| tracker-binding | asdd-refactor-agent | 28643 | 30233 |

## Per-pair tokens

| slice | profile | before | after |
|---|---|---|---|
| context-pack | asdd-discovery-agent | 58082 | 46447 |
| context-pack | asdd-lite-agent | 55455 | 43820 |
| context-pack | asdd-spec-agent | 52712 | 50812 |
| context-pack | asdd-validation-agent | 66649 | 62690 |
| context-pack | asdd-domain-agent | 51205 | 56900 |
| context-pack | asdd-design-agent | 74446 | 70487 |
| context-pack | asdd-task-planning-agent | 69907 | 67926 |
| context-pack | asdd-implementation-agent | 88528 | 76893 |
| context-pack | asdd-qa-agent | 35718 | 43472 |
| context-pack | asdd-refactor-agent | 45648 | 51343 |
| context-pack | asdd-knowledge-agent | 139540 | 76802 |
| mutation-testing | asdd-discovery-agent | 39603 | 28204 |
| mutation-testing | asdd-lite-agent | 32093 | 20694 |
| mutation-testing | asdd-spec-agent | 35382 | 33718 |
| mutation-testing | asdd-validation-agent | 50896 | 47173 |
| mutation-testing | asdd-domain-agent | 38842 | 44773 |
| mutation-testing | asdd-design-agent | 51716 | 47993 |
| mutation-testing | asdd-task-planning-agent | 39548 | 37803 |
| mutation-testing | asdd-implementation-agent | 54588 | 43189 |
| mutation-testing | asdd-qa-agent | 9398 | 17388 |
| mutation-testing | asdd-refactor-agent | 30523 | 36454 |
| mutation-testing | asdd-knowledge-agent | 133536 | 60842 |
| cli-args | asdd-discovery-agent | 36678 | 25243 |
| cli-args | asdd-lite-agent | 29629 | 18194 |
| cli-args | asdd-spec-agent | 31064 | 29364 |
| cli-args | asdd-validation-agent | 46734 | 42975 |
| cli-args | asdd-domain-agent | 36088 | 41983 |
| cli-args | asdd-design-agent | 46549 | 42790 |
| cli-args | asdd-task-planning-agent | 37997 | 36216 |
| cli-args | asdd-implementation-agent | 51486 | 40051 |
| cli-args | asdd-qa-agent | 6139 | 14093 |
| cli-args | asdd-refactor-agent | 28320 | 34215 |
| cli-args | asdd-knowledge-agent | 131985 | 57844 |
| telemetry-emitters | asdd-discovery-agent | 71655 | 59830 |
| telemetry-emitters | asdd-lite-agent | 65877 | 54052 |
| telemetry-emitters | asdd-spec-agent | 74506 | 72416 |
| telemetry-emitters | asdd-validation-agent | 87591 | 83442 |
| telemetry-emitters | asdd-domain-agent | 70148 | 75653 |
| telemetry-emitters | asdd-design-agent | 95802 | 91653 |
| telemetry-emitters | asdd-task-planning-agent | 86349 | 84178 |
| telemetry-emitters | asdd-implementation-agent | 106963 | 95138 |
| telemetry-emitters | asdd-qa-agent | 56851 | 64415 |
| telemetry-emitters | asdd-refactor-agent | 59546 | 65051 |
| telemetry-emitters | asdd-knowledge-agent | 139110 | 81922 |
| platform-contract | asdd-discovery-agent | 36545 | 17735 |
| platform-contract | asdd-lite-agent | 29766 | 10956 |
| platform-contract | asdd-spec-agent | 30934 | 21859 |
| platform-contract | asdd-validation-agent | 46639 | 35505 |
| platform-contract | asdd-domain-agent | 35530 | 34050 |
| platform-contract | asdd-design-agent | 46546 | 35412 |
| platform-contract | asdd-task-planning-agent | 37231 | 28075 |
| platform-contract | asdd-implementation-agent | 51183 | 32373 |
| platform-contract | asdd-qa-agent | 5842 | 6421 |
| platform-contract | asdd-refactor-agent | 27854 | 26374 |
| platform-contract | asdd-knowledge-agent | 132448 | 50932 |
| kit-hygiene | asdd-discovery-agent | 43290 | 31867 |
| kit-hygiene | asdd-lite-agent | 36007 | 24584 |
| kit-hygiene | asdd-spec-agent | 38098 | 36410 |
| kit-hygiene | asdd-validation-agent | 53321 | 49574 |
| kit-hygiene | asdd-domain-agent | 39687 | 45594 |
| kit-hygiene | asdd-design-agent | 53361 | 49614 |
| kit-hygiene | asdd-task-planning-agent | 43630 | 41861 |
| kit-hygiene | asdd-implementation-agent | 60107 | 48684 |
| kit-hygiene | asdd-qa-agent | 11737 | 19703 |
| kit-hygiene | asdd-refactor-agent | 31499 | 37406 |
| kit-hygiene | asdd-knowledge-agent | 134973 | 62697 |
| cost-metrics | asdd-discovery-agent | 36274 | 24822 |
| cost-metrics | asdd-lite-agent | 30638 | 19186 |
| cost-metrics | asdd-spec-agent | 31049 | 29332 |
| cost-metrics | asdd-validation-agent | 47178 | 43402 |
| cost-metrics | asdd-domain-agent | 35881 | 41759 |
| cost-metrics | asdd-design-agent | 47675 | 43899 |
| cost-metrics | asdd-task-planning-agent | 37790 | 35992 |
| cost-metrics | asdd-implementation-agent | 51930 | 40478 |
| cost-metrics | asdd-qa-agent | 6659 | 14596 |
| cost-metrics | asdd-refactor-agent | 28795 | 34673 |
| cost-metrics | asdd-knowledge-agent | 132636 | 59291 |
| tracker-binding | asdd-discovery-agent | 35925 | 20185 |
| tracker-binding | asdd-lite-agent | 30401 | 14661 |
| tracker-binding | asdd-spec-agent | 30993 | 24988 |
| tracker-binding | asdd-validation-agent | 47122 | 39058 |
| tracker-binding | asdd-domain-agent | 35930 | 37520 |
| tracker-binding | asdd-design-agent | 47418 | 39354 |
| tracker-binding | asdd-task-planning-agent | 37356 | 31270 |
| tracker-binding | asdd-implementation-agent | 51391 | 35651 |
| tracker-binding | asdd-qa-agent | 6455 | 10104 |
| tracker-binding | asdd-refactor-agent | 28643 | 30233 |
| tracker-binding | asdd-knowledge-agent | 132531 | 54683 |

## Cost by phase (reported, not gated)

Pre-adoption snapshot (2026-11-29T23:52Z, discovery gate evidence), reported, not gated:

| phase | input | output | cache_read | cache_write | usd |
|---|---|---|---|---|---|
| null | 3510 | 1249418 | 665341521 | 7897278 | null |
| knowledge | 154 | 44456 | 17468417 | 369418 | null |
| totals | 3664 | 1293874 | 682809938 | 8266696 | null |

Current `asdd status --metrics --json` `cost.by_phase` at 2026-12-04T03:46:33.967Z, reported, not gated:

| phase | input | output | cache_read | cache_write | usd |
|---|---|---|---|---|---|
| null | 4148 | 1419713 | 721205640 | 10093646 | null |
| knowledge | 154 | 44456 | 17468417 | 369418 | null |
| discovery | 72 | 20084 | 12529097 | 48844 | null |

Usage window limit: `cost.by_phase` counts only usage in the last 64 MiB of `.harness/state/telemetry/spans.jsonl` (design ADR-006, about 160 active days at the 2026-11 rate of at most 0.4 MB/day); older usage is not counted.

## Per-pair file lists

### context-pack x asdd-discovery-agent

Before (58082 tokens):

- `.harness/features/context-pack.features.json` 7319
- `.harness/specs/context-pack/anti-patterns.md` 949
- `.harness/specs/context-pack/capability.md` 2764
- `.harness/specs/context-pack/glossary.md` 1283
- `.harness/specs/context-pack/intent.md` 909
- `.harness/specs/context-pack/spec-validation-report.md` 5437
- `.harness/state/registry.json` 9654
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
- `docs/architecture/domain-model.md` 7676

After (46447 tokens):

- `asdd context context-pack --budget 8000 (stdout)` 7754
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

Before (55455 tokens):

- `.harness/specs/context-pack/design.md` 11603
- `.harness/specs/context-pack/intent.md` 909
- `.harness/specs/context-pack/tasks.md` 9264
- `.harness/state/registry.json` 9654
- `.harness/state/slices/context-pack/manifest.json` 6031
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/structure.md` 1269
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 7676

After (43820 tokens):

- `asdd context context-pack --budget 8000 (stdout)` 7754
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

Before (52712 tokens):

- `.harness/specs/context-pack/anti-patterns.md` 949
- `.harness/specs/context-pack/capability.md` 2764
- `.harness/specs/context-pack/glossary.md` 1283
- `.harness/specs/context-pack/intent.md` 909
- `.harness/specs/context-pack/requirements.md` 6191
- `.harness/specs/context-pack/spec-validation-report.md` 5437
- `.harness/state/registry.json` 9654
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
- `docs/architecture/domain-model.md` 7676

After (50812 tokens):

- `asdd context context-pack --budget 8000 (stdout)` 7754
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
- `docs/architecture/domain-model.md` 7676

### context-pack x asdd-validation-agent

Before (66649 tokens):

- `.harness/specs/context-pack/anti-patterns.md` 949
- `.harness/specs/context-pack/capability.md` 2764
- `.harness/specs/context-pack/requirements.md` 6191
- `.harness/specs/context-pack/spec-validation-report.md` 5437
- `.harness/state/registry.json` 9654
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
- `docs/architecture/domain-model.md` 7676
- `docs/dissent-log.md` 93

After (62690 tokens):

- `asdd context context-pack --budget 8000 (stdout)` 7754
- `.harness/specs/context-pack/anti-patterns.md` 949
- `.harness/specs/context-pack/capability.md` 2764
- `.harness/specs/context-pack/requirements.md` 6191
- `.harness/specs/context-pack/spec-validation-report.md` 5437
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 7676
- `docs/dissent-log.md` 93

### context-pack x asdd-domain-agent

Before (51205 tokens):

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
- `docs/architecture/domain-model.md` 7676

After (56900 tokens):

- `asdd context context-pack --budget 8000 (stdout)` 7754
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 7676

### context-pack x asdd-design-agent

Before (74446 tokens):

- `.harness/specs/context-pack/design.md` 11603
- `.harness/specs/context-pack/requirements.md` 6191
- `.harness/specs/context-pack/spec-validation-report.md` 5437
- `.harness/state/registry.json` 9654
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
- `docs/architecture/domain-model.md` 7676

After (70487 tokens):

- `asdd context context-pack --budget 8000 (stdout)` 7754
- `.harness/specs/context-pack/design.md` 11603
- `.harness/specs/context-pack/requirements.md` 6191
- `.harness/specs/context-pack/spec-validation-report.md` 5437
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 7676

### context-pack x asdd-task-planning-agent

Before (69907 tokens):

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
- `docs/architecture/domain-model.md` 7676

After (67926 tokens):

- `asdd context context-pack --budget 8000 (stdout)` 7754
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

### context-pack x asdd-implementation-agent

Before (88528 tokens):

- `.harness/features/context-pack.features.json` 7319
- `.harness/specs/context-pack/design.md` 11603
- `.harness/specs/context-pack/requirements.md` 6191
- `.harness/specs/context-pack/tasks.md` 9264
- `.harness/state/registry.json` 9654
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
- `docs/agent-failure-log.md` 2936
- `docs/architecture/domain-model.md` 7676

After (76893 tokens):

- `asdd context context-pack --budget 8000 (stdout)` 7754
- `.harness/features/context-pack.features.json` 7319
- `.harness/specs/context-pack/design.md` 11603
- `.harness/specs/context-pack/requirements.md` 6191
- `.harness/specs/context-pack/tasks.md` 9264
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 2936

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

After (43472 tokens):

- `asdd context context-pack --budget 8000 (stdout)` 7754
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

After (51343 tokens):

- `asdd context context-pack --budget 8000 (stdout)` 7754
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

### context-pack x asdd-knowledge-agent

Before (139540 tokens):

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
- `.harness/state/registry.json` 9654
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
- `docs/agent-failure-log.md` 2936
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

After (76802 tokens):

- `asdd context context-pack --budget 8000 (stdout)` 7754
- `.harness/specs/context-pack/design.md` 11603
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 2936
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

### mutation-testing x asdd-discovery-agent

Before (39603 tokens):

- `.harness/features/mutation-testing.features.json` 1237
- `.harness/specs/mutation-testing/capability.md` 498
- `.harness/specs/mutation-testing/glossary.md` 143
- `.harness/specs/mutation-testing/intent.md` 472
- `.harness/specs/mutation-testing/spec-validation-report.md` 1413
- `.harness/state/registry.json` 9654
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
- `docs/architecture/domain-model.md` 7676

After (28204 tokens):

- `asdd context mutation-testing --budget 8000 (stdout)` 7990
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

Before (32093 tokens):

- `.harness/specs/mutation-testing/design.md` 1411
- `.harness/specs/mutation-testing/intent.md` 472
- `.harness/specs/mutation-testing/tasks.md` 112
- `.harness/state/registry.json` 9654
- `.harness/state/slices/mutation-testing/manifest.json` 2450
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/structure.md` 1269
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 7676

After (20694 tokens):

- `asdd context mutation-testing --budget 8000 (stdout)` 7990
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

Before (35382 tokens):

- `.harness/specs/mutation-testing/capability.md` 498
- `.harness/specs/mutation-testing/glossary.md` 143
- `.harness/specs/mutation-testing/intent.md` 472
- `.harness/specs/mutation-testing/requirements.md` 1258
- `.harness/specs/mutation-testing/spec-validation-report.md` 1413
- `.harness/state/registry.json` 9654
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
- `docs/architecture/domain-model.md` 7676

After (33718 tokens):

- `asdd context mutation-testing --budget 8000 (stdout)` 7990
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
- `docs/architecture/domain-model.md` 7676

### mutation-testing x asdd-validation-agent

Before (50896 tokens):

- `.harness/specs/mutation-testing/capability.md` 498
- `.harness/specs/mutation-testing/requirements.md` 1258
- `.harness/specs/mutation-testing/spec-validation-report.md` 1413
- `.harness/state/registry.json` 9654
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
- `docs/architecture/domain-model.md` 7676
- `docs/dissent-log.md` 93

After (47173 tokens):

- `asdd context mutation-testing --budget 8000 (stdout)` 7990
- `.harness/specs/mutation-testing/capability.md` 498
- `.harness/specs/mutation-testing/requirements.md` 1258
- `.harness/specs/mutation-testing/spec-validation-report.md` 1413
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 7676
- `docs/dissent-log.md` 93

### mutation-testing x asdd-domain-agent

Before (38842 tokens):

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
- `docs/architecture/domain-model.md` 7676

After (44773 tokens):

- `asdd context mutation-testing --budget 8000 (stdout)` 7990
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 7676

### mutation-testing x asdd-design-agent

Before (51716 tokens):

- `.harness/specs/mutation-testing/design.md` 1411
- `.harness/specs/mutation-testing/requirements.md` 1258
- `.harness/specs/mutation-testing/spec-validation-report.md` 1413
- `.harness/state/registry.json` 9654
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
- `docs/architecture/domain-model.md` 7676

After (47993 tokens):

- `asdd context mutation-testing --budget 8000 (stdout)` 7990
- `.harness/specs/mutation-testing/design.md` 1411
- `.harness/specs/mutation-testing/requirements.md` 1258
- `.harness/specs/mutation-testing/spec-validation-report.md` 1413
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 7676

### mutation-testing x asdd-task-planning-agent

Before (39548 tokens):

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
- `docs/architecture/domain-model.md` 7676

After (37803 tokens):

- `asdd context mutation-testing --budget 8000 (stdout)` 7990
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

### mutation-testing x asdd-implementation-agent

Before (54588 tokens):

- `.harness/features/mutation-testing.features.json` 1237
- `.harness/specs/mutation-testing/design.md` 1411
- `.harness/specs/mutation-testing/requirements.md` 1258
- `.harness/specs/mutation-testing/tasks.md` 112
- `.harness/state/registry.json` 9654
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
- `docs/agent-failure-log.md` 2936
- `docs/architecture/domain-model.md` 7676

After (43189 tokens):

- `asdd context mutation-testing --budget 8000 (stdout)` 7990
- `.harness/features/mutation-testing.features.json` 1237
- `.harness/specs/mutation-testing/design.md` 1411
- `.harness/specs/mutation-testing/requirements.md` 1258
- `.harness/specs/mutation-testing/tasks.md` 112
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 2936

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

After (17388 tokens):

- `asdd context mutation-testing --budget 8000 (stdout)` 7990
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

After (36454 tokens):

- `asdd context mutation-testing --budget 8000 (stdout)` 7990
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

### mutation-testing x asdd-knowledge-agent

Before (133536 tokens):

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
- `.harness/state/registry.json` 9654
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
- `docs/agent-failure-log.md` 2936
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

After (60842 tokens):

- `asdd context mutation-testing --budget 8000 (stdout)` 7990
- `.harness/specs/mutation-testing/design.md` 1411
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 2936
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

### cli-args x asdd-discovery-agent

Before (36678 tokens):

- `.harness/features/cli-args.features.json` 1838
- `.harness/specs/cli-args/capability.md` 92
- `.harness/specs/cli-args/intent.md` 459
- `.harness/state/registry.json` 9654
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
- `docs/architecture/domain-model.md` 7676

After (25243 tokens):

- `asdd context cli-args --budget 8000 (stdout)` 7954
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

Before (29629 tokens):

- `.harness/specs/cli-args/intent.md` 459
- `.harness/specs/cli-args/spec.md` 460
- `.harness/specs/cli-args/tasks.md` 163
- `.harness/state/registry.json` 9654
- `.harness/state/slices/cli-args/manifest.json` 899
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/structure.md` 1269
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 7676

After (18194 tokens):

- `asdd context cli-args --budget 8000 (stdout)` 7954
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

Before (31064 tokens):

- `.harness/specs/cli-args/capability.md` 92
- `.harness/specs/cli-args/intent.md` 459
- `.harness/specs/cli-args/requirements.md` 466
- `.harness/state/registry.json` 9654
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
- `docs/architecture/domain-model.md` 7676

After (29364 tokens):

- `asdd context cli-args --budget 8000 (stdout)` 7954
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
- `docs/architecture/domain-model.md` 7676

### cli-args x asdd-validation-agent

Before (46734 tokens):

- `.harness/specs/cli-args/capability.md` 92
- `.harness/specs/cli-args/requirements.md` 466
- `.harness/state/registry.json` 9654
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
- `docs/architecture/domain-model.md` 7676
- `docs/dissent-log.md` 93

After (42975 tokens):

- `asdd context cli-args --budget 8000 (stdout)` 7954
- `.harness/specs/cli-args/capability.md` 92
- `.harness/specs/cli-args/requirements.md` 466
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 7676
- `docs/dissent-log.md` 93

### cli-args x asdd-domain-agent

Before (36088 tokens):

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
- `docs/architecture/domain-model.md` 7676

After (41983 tokens):

- `asdd context cli-args --budget 8000 (stdout)` 7954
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 7676

Missing mandatory files (not counted on either side):

- `.harness/specs/cli-args/spec-validation-report.md`

### cli-args x asdd-design-agent

Before (46549 tokens):

- `.harness/specs/cli-args/requirements.md` 466
- `.harness/state/registry.json` 9654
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
- `docs/architecture/domain-model.md` 7676

After (42790 tokens):

- `asdd context cli-args --budget 8000 (stdout)` 7954
- `.harness/specs/cli-args/requirements.md` 466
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 7676

Missing mandatory files (not counted on either side):

- `.harness/specs/cli-args/spec-validation-report.md`

### cli-args x asdd-task-planning-agent

Before (37997 tokens):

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
- `docs/architecture/domain-model.md` 7676

After (36216 tokens):

- `asdd context cli-args --budget 8000 (stdout)` 7954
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

Missing mandatory files (not counted on either side):

- `.harness/specs/cli-args/design.md`

### cli-args x asdd-implementation-agent

Before (51486 tokens):

- `.harness/features/cli-args.features.json` 1838
- `.harness/specs/cli-args/requirements.md` 466
- `.harness/specs/cli-args/tasks.md` 163
- `.harness/state/registry.json` 9654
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
- `docs/agent-failure-log.md` 2936
- `docs/architecture/domain-model.md` 7676

After (40051 tokens):

- `asdd context cli-args --budget 8000 (stdout)` 7954
- `.harness/features/cli-args.features.json` 1838
- `.harness/specs/cli-args/requirements.md` 466
- `.harness/specs/cli-args/tasks.md` 163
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 2936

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

After (14093 tokens):

- `asdd context cli-args --budget 8000 (stdout)` 7954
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

After (34215 tokens):

- `asdd context cli-args --budget 8000 (stdout)` 7954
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

Missing mandatory files (not counted on either side):

- `.harness/specs/cli-args/design.md`

### cli-args x asdd-knowledge-agent

Before (131985 tokens):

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
- `.harness/state/registry.json` 9654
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
- `docs/agent-failure-log.md` 2936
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

After (57844 tokens):

- `asdd context cli-args --budget 8000 (stdout)` 7954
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 2936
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

### telemetry-emitters x asdd-discovery-agent

Before (71655 tokens):

- `.harness/features/telemetry-emitters.features.json` 7256
- `.harness/specs/telemetry-emitters/anti-patterns.md` 1725
- `.harness/specs/telemetry-emitters/capability.md` 7314
- `.harness/specs/telemetry-emitters/glossary.md` 2053
- `.harness/specs/telemetry-emitters/intent.md` 991
- `.harness/specs/telemetry-emitters/spec-validation-report.md` 10902
- `.harness/state/registry.json` 9654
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
- `docs/architecture/domain-model.md` 7676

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

Before (65877 tokens):

- `.harness/specs/telemetry-emitters/design.md` 17343
- `.harness/specs/telemetry-emitters/intent.md` 991
- `.harness/specs/telemetry-emitters/tasks.md` 11871
- `.harness/state/registry.json` 9654
- `.harness/state/slices/telemetry-emitters/manifest.json` 8024
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/structure.md` 1269
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 7676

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

Before (74506 tokens):

- `.harness/specs/telemetry-emitters/anti-patterns.md` 1725
- `.harness/specs/telemetry-emitters/capability.md` 7314
- `.harness/specs/telemetry-emitters/glossary.md` 2053
- `.harness/specs/telemetry-emitters/intent.md` 991
- `.harness/specs/telemetry-emitters/requirements.md` 14349
- `.harness/specs/telemetry-emitters/spec-validation-report.md` 10902
- `.harness/state/registry.json` 9654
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
- `docs/architecture/domain-model.md` 7676

After (72416 tokens):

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
- `docs/architecture/domain-model.md` 7676

### telemetry-emitters x asdd-validation-agent

Before (87591 tokens):

- `.harness/specs/telemetry-emitters/anti-patterns.md` 1725
- `.harness/specs/telemetry-emitters/capability.md` 7314
- `.harness/specs/telemetry-emitters/requirements.md` 14349
- `.harness/specs/telemetry-emitters/spec-validation-report.md` 10902
- `.harness/state/registry.json` 9654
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
- `docs/architecture/domain-model.md` 7676
- `docs/dissent-log.md` 93

After (83442 tokens):

- `asdd context telemetry-emitters --budget 8000 (stdout)` 7564
- `.harness/specs/telemetry-emitters/anti-patterns.md` 1725
- `.harness/specs/telemetry-emitters/capability.md` 7314
- `.harness/specs/telemetry-emitters/requirements.md` 14349
- `.harness/specs/telemetry-emitters/spec-validation-report.md` 10902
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 7676
- `docs/dissent-log.md` 93

### telemetry-emitters x asdd-domain-agent

Before (70148 tokens):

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
- `docs/architecture/domain-model.md` 7676

After (75653 tokens):

- `asdd context telemetry-emitters --budget 8000 (stdout)` 7564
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 7676

### telemetry-emitters x asdd-design-agent

Before (95802 tokens):

- `.harness/specs/telemetry-emitters/design.md` 17343
- `.harness/specs/telemetry-emitters/requirements.md` 14349
- `.harness/specs/telemetry-emitters/spec-validation-report.md` 10902
- `.harness/state/registry.json` 9654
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
- `docs/architecture/domain-model.md` 7676

After (91653 tokens):

- `asdd context telemetry-emitters --budget 8000 (stdout)` 7564
- `.harness/specs/telemetry-emitters/design.md` 17343
- `.harness/specs/telemetry-emitters/requirements.md` 14349
- `.harness/specs/telemetry-emitters/spec-validation-report.md` 10902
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 7676

### telemetry-emitters x asdd-task-planning-agent

Before (86349 tokens):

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
- `docs/architecture/domain-model.md` 7676

After (84178 tokens):

- `asdd context telemetry-emitters --budget 8000 (stdout)` 7564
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

### telemetry-emitters x asdd-implementation-agent

Before (106963 tokens):

- `.harness/features/telemetry-emitters.features.json` 7256
- `.harness/specs/telemetry-emitters/design.md` 17343
- `.harness/specs/telemetry-emitters/requirements.md` 14349
- `.harness/specs/telemetry-emitters/tasks.md` 11871
- `.harness/state/registry.json` 9654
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
- `docs/agent-failure-log.md` 2936
- `docs/architecture/domain-model.md` 7676

After (95138 tokens):

- `asdd context telemetry-emitters --budget 8000 (stdout)` 7564
- `.harness/features/telemetry-emitters.features.json` 7256
- `.harness/specs/telemetry-emitters/design.md` 17343
- `.harness/specs/telemetry-emitters/requirements.md` 14349
- `.harness/specs/telemetry-emitters/tasks.md` 11871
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 2936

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

After (65051 tokens):

- `asdd context telemetry-emitters --budget 8000 (stdout)` 7564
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

### telemetry-emitters x asdd-knowledge-agent

Before (139110 tokens):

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
- `.harness/state/registry.json` 9654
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
- `docs/agent-failure-log.md` 2936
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

After (81922 tokens):

- `asdd context telemetry-emitters --budget 8000 (stdout)` 7564
- `.harness/specs/telemetry-emitters/design.md` 17343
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 2936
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

### platform-contract x asdd-discovery-agent

Before (36545 tokens):

- `.harness/features/platform-contract.features.json` 1369
- `.harness/specs/platform-contract/intent.md` 424
- `.harness/state/registry.json` 9654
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
- `docs/architecture/domain-model.md` 7676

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

Before (29766 tokens):

- `.harness/specs/platform-contract/intent.md` 424
- `.harness/specs/platform-contract/tasks.md` 332
- `.harness/state/registry.json` 9654
- `.harness/state/slices/platform-contract/manifest.json` 1362
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/structure.md` 1269
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 7676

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

Before (30934 tokens):

- `.harness/specs/platform-contract/intent.md` 424
- `.harness/state/registry.json` 9654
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
- `docs/architecture/domain-model.md` 7676

After (21859 tokens):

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
- `docs/architecture/domain-model.md` 7676

Missing mandatory files (not counted on either side):

- `.harness/specs/platform-contract/capability.md`

### platform-contract x asdd-validation-agent

Before (46639 tokens):

- `.harness/state/registry.json` 9654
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
- `docs/architecture/domain-model.md` 7676
- `docs/dissent-log.md` 93

After (35505 tokens):

- `asdd context platform-contract --budget 8000 (stdout)` 579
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 7676
- `docs/dissent-log.md` 93

Missing mandatory files (not counted on either side):

- `.harness/specs/platform-contract/capability.md`
- `.harness/specs/platform-contract/requirements.md`

### platform-contract x asdd-domain-agent

Before (35530 tokens):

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
- `docs/architecture/domain-model.md` 7676

After (34050 tokens):

- `asdd context platform-contract --budget 8000 (stdout)` 579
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 7676

Missing mandatory files (not counted on either side):

- `.harness/specs/platform-contract/capability.md`
- `.harness/specs/platform-contract/requirements.md`
- `.harness/specs/platform-contract/spec-validation-report.md`

### platform-contract x asdd-design-agent

Before (46546 tokens):

- `.harness/state/registry.json` 9654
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
- `docs/architecture/domain-model.md` 7676

After (35412 tokens):

- `asdd context platform-contract --budget 8000 (stdout)` 579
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 7676

Missing mandatory files (not counted on either side):

- `.harness/specs/platform-contract/requirements.md`
- `.harness/specs/platform-contract/spec-validation-report.md`

### platform-contract x asdd-task-planning-agent

Before (37231 tokens):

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
- `docs/architecture/domain-model.md` 7676

After (28075 tokens):

- `asdd context platform-contract --budget 8000 (stdout)` 579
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

Missing mandatory files (not counted on either side):

- `.harness/specs/platform-contract/design.md`
- `.harness/specs/platform-contract/requirements.md`

### platform-contract x asdd-implementation-agent

Before (51183 tokens):

- `.harness/features/platform-contract.features.json` 1369
- `.harness/specs/platform-contract/tasks.md` 332
- `.harness/state/registry.json` 9654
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
- `docs/agent-failure-log.md` 2936
- `docs/architecture/domain-model.md` 7676

After (32373 tokens):

- `asdd context platform-contract --budget 8000 (stdout)` 579
- `.harness/features/platform-contract.features.json` 1369
- `.harness/specs/platform-contract/tasks.md` 332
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 2936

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

After (26374 tokens):

- `asdd context platform-contract --budget 8000 (stdout)` 579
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

Missing mandatory files (not counted on either side):

- `.harness/specs/platform-contract/design.md`
- `.harness/specs/platform-contract/requirements.md`

### platform-contract x asdd-knowledge-agent

Before (132448 tokens):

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
- `.harness/state/registry.json` 9654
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
- `docs/agent-failure-log.md` 2936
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

After (50932 tokens):

- `asdd context platform-contract --budget 8000 (stdout)` 579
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 2936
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

### kit-hygiene x asdd-discovery-agent

Before (43290 tokens):

- `.harness/features/kit-hygiene.features.json` 2742
- `.harness/specs/kit-hygiene/capability.md` 1720
- `.harness/specs/kit-hygiene/intent.md` 906
- `.harness/specs/kit-hygiene/spec-validation-report.md` 645
- `.harness/state/registry.json` 9654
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
- `docs/architecture/domain-model.md` 7676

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

Before (36007 tokens):

- `.harness/specs/kit-hygiene/design.md` 1853
- `.harness/specs/kit-hygiene/intent.md` 906
- `.harness/specs/kit-hygiene/tasks.md` 1713
- `.harness/state/registry.json` 9654
- `.harness/state/slices/kit-hygiene/manifest.json` 3887
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/structure.md` 1269
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 7676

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

Before (38098 tokens):

- `.harness/specs/kit-hygiene/capability.md` 1720
- `.harness/specs/kit-hygiene/intent.md` 906
- `.harness/specs/kit-hygiene/requirements.md` 1792
- `.harness/specs/kit-hygiene/spec-validation-report.md` 645
- `.harness/state/registry.json` 9654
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
- `docs/architecture/domain-model.md` 7676

After (36410 tokens):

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
- `docs/architecture/domain-model.md` 7676

### kit-hygiene x asdd-validation-agent

Before (53321 tokens):

- `.harness/specs/kit-hygiene/capability.md` 1720
- `.harness/specs/kit-hygiene/requirements.md` 1792
- `.harness/specs/kit-hygiene/spec-validation-report.md` 645
- `.harness/state/registry.json` 9654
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
- `docs/architecture/domain-model.md` 7676
- `docs/dissent-log.md` 93

After (49574 tokens):

- `asdd context kit-hygiene --budget 8000 (stdout)` 7966
- `.harness/specs/kit-hygiene/capability.md` 1720
- `.harness/specs/kit-hygiene/requirements.md` 1792
- `.harness/specs/kit-hygiene/spec-validation-report.md` 645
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 7676
- `docs/dissent-log.md` 93

### kit-hygiene x asdd-domain-agent

Before (39687 tokens):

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
- `docs/architecture/domain-model.md` 7676

After (45594 tokens):

- `asdd context kit-hygiene --budget 8000 (stdout)` 7966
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 7676

### kit-hygiene x asdd-design-agent

Before (53361 tokens):

- `.harness/specs/kit-hygiene/design.md` 1853
- `.harness/specs/kit-hygiene/requirements.md` 1792
- `.harness/specs/kit-hygiene/spec-validation-report.md` 645
- `.harness/state/registry.json` 9654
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
- `docs/architecture/domain-model.md` 7676

After (49614 tokens):

- `asdd context kit-hygiene --budget 8000 (stdout)` 7966
- `.harness/specs/kit-hygiene/design.md` 1853
- `.harness/specs/kit-hygiene/requirements.md` 1792
- `.harness/specs/kit-hygiene/spec-validation-report.md` 645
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 7676

### kit-hygiene x asdd-task-planning-agent

Before (43630 tokens):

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
- `docs/architecture/domain-model.md` 7676

After (41861 tokens):

- `asdd context kit-hygiene --budget 8000 (stdout)` 7966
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

### kit-hygiene x asdd-implementation-agent

Before (60107 tokens):

- `.harness/features/kit-hygiene.features.json` 2742
- `.harness/specs/kit-hygiene/design.md` 1853
- `.harness/specs/kit-hygiene/requirements.md` 1792
- `.harness/specs/kit-hygiene/tasks.md` 1713
- `.harness/state/registry.json` 9654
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
- `docs/agent-failure-log.md` 2936
- `docs/architecture/domain-model.md` 7676

After (48684 tokens):

- `asdd context kit-hygiene --budget 8000 (stdout)` 7966
- `.harness/features/kit-hygiene.features.json` 2742
- `.harness/specs/kit-hygiene/design.md` 1853
- `.harness/specs/kit-hygiene/requirements.md` 1792
- `.harness/specs/kit-hygiene/tasks.md` 1713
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 2936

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

After (37406 tokens):

- `asdd context kit-hygiene --budget 8000 (stdout)` 7966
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

### kit-hygiene x asdd-knowledge-agent

Before (134973 tokens):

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
- `.harness/state/registry.json` 9654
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
- `docs/agent-failure-log.md` 2936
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

After (62697 tokens):

- `asdd context kit-hygiene --budget 8000 (stdout)` 7966
- `.harness/specs/kit-hygiene/design.md` 1853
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 2936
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

### cost-metrics x asdd-discovery-agent

Before (36274 tokens):

- `.harness/features/cost-metrics.features.json` 1111
- `.harness/specs/cost-metrics/capability.md` 223
- `.harness/state/registry.json` 9654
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
- `docs/architecture/domain-model.md` 7676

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

Before (30638 tokens):

- `.harness/specs/cost-metrics/design.md` 813
- `.harness/specs/cost-metrics/spec.md` 419
- `.harness/specs/cost-metrics/tasks.md` 208
- `.harness/state/registry.json` 9654
- `.harness/state/slices/cost-metrics/manifest.json` 1550
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/structure.md` 1269
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 7676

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

Before (31049 tokens):

- `.harness/specs/cost-metrics/capability.md` 223
- `.harness/specs/cost-metrics/requirements.md` 128
- `.harness/state/registry.json` 9654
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
- `docs/architecture/domain-model.md` 7676

After (29332 tokens):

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
- `docs/architecture/domain-model.md` 7676

Missing mandatory files (not counted on either side):

- `.harness/specs/cost-metrics/intent.md`

### cost-metrics x asdd-validation-agent

Before (47178 tokens):

- `.harness/specs/cost-metrics/capability.md` 223
- `.harness/specs/cost-metrics/requirements.md` 128
- `.harness/state/registry.json` 9654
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
- `docs/architecture/domain-model.md` 7676
- `docs/dissent-log.md` 93

After (43402 tokens):

- `asdd context cost-metrics --budget 8000 (stdout)` 7937
- `.harness/specs/cost-metrics/capability.md` 223
- `.harness/specs/cost-metrics/requirements.md` 128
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 7676
- `docs/dissent-log.md` 93

### cost-metrics x asdd-domain-agent

Before (35881 tokens):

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
- `docs/architecture/domain-model.md` 7676

After (41759 tokens):

- `asdd context cost-metrics --budget 8000 (stdout)` 7937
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 7676

Missing mandatory files (not counted on either side):

- `.harness/specs/cost-metrics/spec-validation-report.md`

### cost-metrics x asdd-design-agent

Before (47675 tokens):

- `.harness/specs/cost-metrics/design.md` 813
- `.harness/specs/cost-metrics/requirements.md` 128
- `.harness/state/registry.json` 9654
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
- `docs/architecture/domain-model.md` 7676

After (43899 tokens):

- `asdd context cost-metrics --budget 8000 (stdout)` 7937
- `.harness/specs/cost-metrics/design.md` 813
- `.harness/specs/cost-metrics/requirements.md` 128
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 7676

Missing mandatory files (not counted on either side):

- `.harness/specs/cost-metrics/spec-validation-report.md`

### cost-metrics x asdd-task-planning-agent

Before (37790 tokens):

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
- `docs/architecture/domain-model.md` 7676

After (35992 tokens):

- `asdd context cost-metrics --budget 8000 (stdout)` 7937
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

### cost-metrics x asdd-implementation-agent

Before (51930 tokens):

- `.harness/features/cost-metrics.features.json` 1111
- `.harness/specs/cost-metrics/design.md` 813
- `.harness/specs/cost-metrics/requirements.md` 128
- `.harness/specs/cost-metrics/tasks.md` 208
- `.harness/state/registry.json` 9654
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
- `docs/agent-failure-log.md` 2936
- `docs/architecture/domain-model.md` 7676

After (40478 tokens):

- `asdd context cost-metrics --budget 8000 (stdout)` 7937
- `.harness/features/cost-metrics.features.json` 1111
- `.harness/specs/cost-metrics/design.md` 813
- `.harness/specs/cost-metrics/requirements.md` 128
- `.harness/specs/cost-metrics/tasks.md` 208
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 2936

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

After (34673 tokens):

- `asdd context cost-metrics --budget 8000 (stdout)` 7937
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

### cost-metrics x asdd-knowledge-agent

Before (132636 tokens):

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
- `.harness/state/registry.json` 9654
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
- `docs/agent-failure-log.md` 2936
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

After (59291 tokens):

- `asdd context cost-metrics --budget 8000 (stdout)` 7937
- `.harness/specs/cost-metrics/design.md` 813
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 2936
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

### tracker-binding x asdd-discovery-agent

Before (35925 tokens):

- `.harness/features/tracker-binding.features.json` 881
- `.harness/specs/tracker-binding/capability.md` 209
- `.harness/state/registry.json` 9654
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
- `docs/architecture/domain-model.md` 7676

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

Before (30401 tokens):

- `.harness/specs/tracker-binding/design.md` 598
- `.harness/specs/tracker-binding/spec.md` 554
- `.harness/specs/tracker-binding/tasks.md` 156
- `.harness/state/registry.json` 9654
- `.harness/state/slices/tracker-binding/manifest.json` 1445
- `.harness/steering/asdd-lite.md` 1694
- `.harness/steering/domain-layer.md` 1052
- `.harness/steering/domain-layer.project.md` 588
- `.harness/steering/manifest.md` 1375
- `.harness/steering/product.md` 790
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/structure.md` 1269
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 7676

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

Before (30993 tokens):

- `.harness/specs/tracker-binding/capability.md` 209
- `.harness/specs/tracker-binding/requirements.md` 191
- `.harness/state/registry.json` 9654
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
- `docs/architecture/domain-model.md` 7676

After (24988 tokens):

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
- `docs/architecture/domain-model.md` 7676

Missing mandatory files (not counted on either side):

- `.harness/specs/tracker-binding/intent.md`

### tracker-binding x asdd-validation-agent

Before (47122 tokens):

- `.harness/specs/tracker-binding/capability.md` 209
- `.harness/specs/tracker-binding/requirements.md` 191
- `.harness/state/registry.json` 9654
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
- `docs/architecture/domain-model.md` 7676
- `docs/dissent-log.md` 93

After (39058 tokens):

- `asdd context tracker-binding --budget 8000 (stdout)` 3649
- `.harness/specs/tracker-binding/capability.md` 209
- `.harness/specs/tracker-binding/requirements.md` 191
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 7676
- `docs/dissent-log.md` 93

### tracker-binding x asdd-domain-agent

Before (35930 tokens):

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
- `docs/architecture/domain-model.md` 7676

After (37520 tokens):

- `asdd context tracker-binding --budget 8000 (stdout)` 3649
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 7676

Missing mandatory files (not counted on either side):

- `.harness/specs/tracker-binding/spec-validation-report.md`

### tracker-binding x asdd-design-agent

Before (47418 tokens):

- `.harness/specs/tracker-binding/design.md` 598
- `.harness/specs/tracker-binding/requirements.md` 191
- `.harness/state/registry.json` 9654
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
- `docs/architecture/domain-model.md` 7676

After (39354 tokens):

- `asdd context tracker-binding --budget 8000 (stdout)` 3649
- `.harness/specs/tracker-binding/design.md` 598
- `.harness/specs/tracker-binding/requirements.md` 191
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/architecture/domain-model.md` 7676

Missing mandatory files (not counted on either side):

- `.harness/specs/tracker-binding/spec-validation-report.md`

### tracker-binding x asdd-task-planning-agent

Before (37356 tokens):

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
- `docs/architecture/domain-model.md` 7676

After (31270 tokens):

- `asdd context tracker-binding --budget 8000 (stdout)` 3649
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

### tracker-binding x asdd-implementation-agent

Before (51391 tokens):

- `.harness/features/tracker-binding.features.json` 881
- `.harness/specs/tracker-binding/design.md` 598
- `.harness/specs/tracker-binding/requirements.md` 191
- `.harness/specs/tracker-binding/tasks.md` 156
- `.harness/state/registry.json` 9654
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
- `docs/agent-failure-log.md` 2936
- `docs/architecture/domain-model.md` 7676

After (35651 tokens):

- `asdd context tracker-binding --budget 8000 (stdout)` 3649
- `.harness/features/tracker-binding.features.json` 881
- `.harness/specs/tracker-binding/design.md` 598
- `.harness/specs/tracker-binding/requirements.md` 191
- `.harness/specs/tracker-binding/tasks.md` 156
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 2936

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

After (30233 tokens):

- `asdd context tracker-binding --budget 8000 (stdout)` 3649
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369

### tracker-binding x asdd-knowledge-agent

Before (132531 tokens):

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
- `.harness/state/registry.json` 9654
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
- `docs/agent-failure-log.md` 2936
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

After (54683 tokens):

- `asdd context tracker-binding --budget 8000 (stdout)` 3649
- `.harness/specs/tracker-binding/design.md` 598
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
- `.harness/steering/quality-gates.exec.md` 2062
- `.harness/steering/quality-gates.learn.md` 1363
- `.harness/steering/quality-gates.md` 1403
- `.harness/steering/quality-gates.phases.md` 1549
- `.harness/steering/quality-gates.project.md` 1098
- `.harness/steering/security-rules.md` 525
- `.harness/steering/session-loop.md` 2181
- `.harness/steering/skills.md` 1626
- `.harness/steering/spec-drift.md` 1718
- `.harness/steering/tech.md` 543
- `AGENTS.md` 1369
- `docs/agent-failure-log.md` 2936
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
