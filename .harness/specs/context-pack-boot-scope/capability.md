# Capability: context-pack-boot-scope — Pipeline agents boot from a narrower set of kept reads, measured and gated

**Author:** asdd-discovery-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent; `node cli/bin/asdd.mjs context` (slice and query mode),
`asdd knowledge search`, `measure()` of `cli/src/harness/measure-boot-context.mjs` re-run in a scratch script with
per-file categories and what-if replacements, grep/sed reads; the codegraph MCP server was disconnected and the pack
covered the code side)
**Date:** 2026-12-04
**Status:** CONVERGED — PO accepted the recommendations Q1–Q5 and the stated assumptions ("si", eencinas,
2026-12-04, relayed by the coordinator session)
**Capability ID:** CAP-003 (behaviors BEH-01…BEH-05)

## Category
IMPROVEMENT

## Scope
- Pitch ID: ad-hoc (follow-up split from `context-pack-adoption`, PO decision 2026-11-29, spec question Q-V5 option c;
  QA F-01 carried by PO 2026-12-04, option c)
- Scope ID: none — single-scope intent `context-pack-boot-scope`
- Scope class: must_have
- Depends on: `context-pack-adoption` (DONE 2026-12-04; boot step, `context_refs` sensor, `asdd kit measure-boot`).
- One observable outcome: the measured boot context of the 11 slice-mode profiles drops by a PO-set percentage under
  the adoption slice's paired method. BEH-01…BEH-05 all serve that outcome (no `SCOPE_SPLIT_REQUIRED`).

## Problem Statement
After `context-pack-adoption`, every slice-mode Pipeline agent still loads most of its boot context whole: the
measured reduction is 6.28% (4,648,148 → 4,356,055 estimated tokens, 88 pairs, `.harness/specs/context-pack-adoption/measurement.md`),
and 29 of 88 pairs read more than before (domain, qa, refactor, knowledge), because the Context pack is added on top
and nothing else is dropped. The kept reads that dominate are named by measurement, not guessed (see Business
Context). The Pipeline agents of the kit and of every Installed project pay this context on each phase run.

## Business Context
Re-measured at HEAD `63f08c8` with `measure()` (same method: before = pinned profiles at `6783123` resolved by
Appendix A rules 1–10; after = pack stdout + kept reads; ceil(bytes/4)): before 4,653,700, after 4,361,319, 6.28%.
Share of the after set by category:

| Category | After tokens | Share | Class today |
|---|---:|---:|---|
| Steering files other than quality-gate and domain-layer files | 1,349,488 | 30.9% | kept (7 profiles read the whole `.harness/steering/` dir) |
| Own slice specs (`.harness/specs/<slice-id>/*`) | 714,167 | 16.4% | Phase input / Write target |
| Context pack stdout (budget 8,000) | 565,323 | 13.0% | added by adoption |
| Other slices' `design.md` (Knowledge only) | 529,435 | 12.1% | Phase input by Appendix A rule 10 (F-01 a) |
| `domain-model.md` | 245,632 | 5.6% | Gate input (Spec, Validation, Design; Domain writes it) |
| `docs/knowledge-base/**` (Knowledge only) | 163,759 | 3.8% | kept |
| Quality-gate files | 160,064 | 3.7% | kept |
| Domain-layer files | 131,200 | 3.0% | kept |
| `AGENTS.md` | 120,472 | 2.8% | kept (runtime-loaded) |
| `registry.json` (Knowledge only) | 77,304 | 1.8% | Phase input by rule 10 |
| Slice manifests, features files, logs | ≈ 304,000 | ≈ 7% | kept |

The floor under the paired method is the reads no option removes (own slice specs, pack, `domain-model.md` gate
input, `AGENTS.md`: 1,645,594 tokens), so the highest reachable reduction is about **64.6%**; the old ≥ 70% figure
(superseded `context-pack-adoption/capability.md`) is not reachable by this method without shrinking phase inputs or
the pack. Lesson L-1 (`docs/knowledge-base/slices/context-pack-adoption.md`) applies: method first, then target.

## Current implementation audit

| Area | Status | Evidence |
|---|---|---|
| Steering scope in profiles | conflicting | `AGENTS.md` INIT step 4 loads `inclusion: auto` steering "only `tags` intersecting the phase … skip the rest". Seven profiles list the whole dir as Mandatory: `cli/agents/asdd-validation-agent.md:102`, `asdd-domain-agent.md:99`, `asdd-design-agent.md:105`, `asdd-task-planning-agent.md:104`, `asdd-implementation-agent.md:115`, `asdd-refactor-agent.md:107`, `asdd-knowledge-agent.md:110`. Discovery (`:68`) and Spec (`:65`) already scope by tag. Appendix A resolves the seven as `.harness/steering/*.md` (≈ 20,285 tokens per pair, including the non-rule contract files `_steering-profile.md` and `_template-profile.md`). |
| Knowledge boot reads | implemented as kept | `cli/agents/asdd-knowledge-agent.md:61` boot step keeps `registry.json`; Inputs table `:102` (`registry.json`), `:104` (`.harness/specs/*/design.md`) Mandatory. `measure-boot-context.mjs:453-458` `isKnowledgePhaseInput` keeps both (rule 10). Knowledge pairs: 1,079,439 before, 1,114,360 after (+3.2%). |
| Query-mode pack | implemented | `asdd context "design decision ADR telemetry"` exit 0, 7,857 estimated tokens, 25 spec-side items incl. design `Decisions` sections of other slices — a candidate replacement for reading every `design.md`. |
| Targeted section lookup | missing | No command returns one steering section by id; `asdd knowledge search "QG-DIS-01"` returns session chunks only, no steering chunk (steering is not in the Knowledge index). |
| Phase-relevant steering in the pack | missing | `asdd context` packs spec-side and code-side items only (`cli/src/harness/context-pack.mjs` `specItems`, `codeSide`); no steering items. |
| QA pairs | regress | QA reads no Reference read, so the pack is pure addition: 138,799 → 190,192 (+37%) over 8 slices. |
| Measurement tool | partial for this slice | `measure-boot-context.mjs:449-458` hard-codes the replaced classes (`REFERENCE_FILES`, `DOMAIN_MODEL_KEEPERS`, rule 10) and the default output path `.harness/specs/context-pack-adoption/measurement.md` (`:433`). New replaced classes need code changes here. |
| Always-loaded byte cap | constraint | `cli/test/guidance.test.mjs:114` (kit-hygiene REQ-013): always-loaded steering + `AGENTS.md` < 36,627 bytes; today 36,624 (3 bytes headroom). Any option that edits `AGENTS.md` or an `inclusion: always` file must be byte-neutral or smaller. |
| Verification | unknown | The estimates below are scratch what-if runs of `measure()`, not repository tests; the quality-gate figure rests on an assumed 30% section share. |

## Estimates per option (what-if on `measure()` at HEAD, before sum 4,653,700, current after 4,361,319)

| Option | What changes | After | Reduction | Pairs that regress | Needs `asdd context` change |
|---|---|---:|---:|---:|---|
| S0 today | — | 4,361,319 | 6.28% | 29 | — |
| S1 Knowledge F-01 | Knowledge drops `registry.json` and other slices' `design.md`; adds one query-mode pack counted at 8,000 per pair | 3,818,580 | 17.95% | 22 | no |
| S2 Tag-scoped steering | The 7 whole-dir profiles keep only `inclusion: always` + phase-tagged steering + the steering files their rows name | 3,784,839 | 18.67% | 8 | no |
| S1 + S2 | both | 3,242,100 | **30.33%** | 8 (all QA) | no |
| + S3 Quality-gate section lookup | quality-gate files replaced by the sections the phase needs (ASSUMPTION — 30% of their text) | 3,060,612 | 34.23% | 7 | yes (a lookup command or pack items) |
| + S5 Kernel digest | `inclusion: always` files replaced by a ≤ 2,000-token phase digest | 2,710,628 | 41.75% | 8 | yes; changes `AGENTS.md` INIT kernel order |
| `docs/knowledge-base/*.md` by search (S4) | Knowledge drops top-level knowledge-base files | — | +0.03 pt | — | no (negligible; dropped) |
| Ceiling | every read except own specs, pack, gate input, `AGENTS.md` | 1,645,594 | ≈ 64.6% | — | — |

## Actors
- **Pipeline agent** (domain model, section Context pack adoption): runs one phase of one slice and performs the Boot
  step; the 11 slice-mode profiles are the subjects of the change.
- **PO (eencinas)**: sets the gated reduction target and decides which kept reads become replaced.
- **Tech Lead**: confirms the Tier 1 precedence between `AGENTS.md` INIT and the profiles (Q2) and the gate input list.
- **Spec agent**: receives any `asdd context` amendment (BEH-03) as a spec change, not a silent edit.

## Domain Entities Involved
- **Pipeline agent**, **Boot step**, **Boot read classes** (Reference read, Phase input, Write target, Gate input):
  the slice reclassifies reads between these classes per profile (matches `domain-model.md`).
- **Context pack** (slice and query mode): replaces the reclassified reads.
- **Guidance document**: the 13 profiles (`cli/agents/` + `.agents/agents/` copies) and steering files whose read
  scope changes; **Always-loaded steering** budget is a constraint.
- **Knowledge index**: source of the query-mode pack for the Knowledge agent.
- New term flagged (ASSUMPTION — CONFIRMATION REQUIRED, see `glossary.md`): **Kept read** (any boot read not replaced,
  used by the Boot step definition but not a defined value) and **Targeted lookup** (a read of one section by id; only
  needed if S3 is in scope).

## Functional Scope (Behaviors)
- **BEH-01 — Per-profile read classification.** For each of the 11 slice-mode profiles, the slice states which kept
  reads become replaced (by the slice pack, a query-mode pack, or tag scoping) and which stay whole; the 7 whole-dir
  profiles load only `inclusion: always` steering, phase-tagged `inclusion: auto` steering, and the steering files
  their Inputs rows name (S2, PO Q2: `AGENTS.md` INIT step 4 wins). `domain-model.md` stays whole for Spec,
  Validation, Design (Q-V4).
- **BEH-02 — Knowledge agent boots without every design.md.** When the Knowledge agent starts a knowledge phase, it
  reads its own slice's `design.md` and slice manifest in full and replaces `registry.json` and other slices'
  `design.md` with the slice pack plus a query-mode pack; other slices' files are read on demand only when a pack or
  `asdd knowledge trace` item names them (S1, PO Q3). This reverses `context-pack-adoption` requirements 1.3.2
  Appendix A rule 10 (PO/TL F-01 option a, 2026-12-04): for this slice's measurement, `registry.json` and other
  slices' `design.md` are Reference reads of the Knowledge agent. Accepted risk (PO Q3): the Knowledge agent can miss
  a cross-slice conflict that only a full read of another slice's `design.md` would show; the mitigation is the
  on-demand read of any `design.md` that a pack item or `asdd knowledge trace` result names.
- **BEH-03 — `asdd context` additions, through the Spec agent.** Whatever the pack must add for a read to be
  dropped is stated as a context-pack spec amendment. With S1 + S2 (PO Q4) nothing is added, so no context-pack
  amendment is raised by this slice; S3 and S5 would need one and are out of scope.
- **BEH-04 — Profile and copy consistency.** Each changed profile states its boot step, replaced reads, kept reads,
  and fallback; the `.agents/agents/` copy is identical to `cli/agents/`; the always-loaded byte cap still holds.
- **BEH-05 — Measured, gated reduction.** `asdd kit measure-boot` measures the new after set with the adoption
  method (paired per profile, kept reads counted on both sides, generated files pinned, pinned before set at
  `6783123`) and the gate fails when the total actual reduction is below 25% (PO Q-V3, superseding Q1 a 28%; Q5 a); the report is written
  to `.harness/specs/context-pack-boot-scope/measurement.md`, lists the resolved files, and lists the pairs whose
  after exceeds before. QA's 8 pairs are reported as a known increase and do not fail the gate (PO Q5).

## Out of Scope
- The boot step mechanism, the `context_refs` sensor, and span attribution (`context-pack-adoption`).
- Owner attribution of `stale` (`context-pack-stale-owner`).
- Shrinking phase inputs or write targets, and the 8,000 pack budget (context-pack REQ-007).
- The query-mode profiles (Shaping agent, Spike researcher): not in the 88-pair measurement.
- Replacing `docs/knowledge-base/*.md` reads (S4: +0.03 points).
- S3 (quality-gate section lookup) and S5 (kernel digest) (PO Q4); a follow-up intent only if more than S1 + S2
  is needed.
- A per-profile no-regression rule: the gate is on the total only (PO Q5).

## Non-Functional Requirements
### Performance
- Gated total actual reduction ≥ 25% (PO Q-V3 2026-12-04, superseding Q1 a ≥ 28%; estimates 28.98–30.33%) over 8 baseline slices × 11 slice-mode profiles,
  `measure-boot` method, before set pinned at `6783123`.
- Boot step limits from adoption REQ-001 unchanged: ≤ 3 s p95 per phase, ≤ 8,000 estimated tokens per pack; the
  Knowledge agent's extra query-mode pack is ≤ 8,000 estimated tokens.
- Always-loaded steering + `AGENTS.md` < 36,627 bytes (`cli/test/guidance.test.mjs:114`).
### Security
No new data class; packs and profiles hold repository text only. `security-rules.md` unchanged.

## Success Metrics
- `asdd kit measure-boot --check` exits 0 with total actual reduction ≥ 25% (PO Q-V3; estimates 28.98–30.33% for S1 + S2).
- 11 of 11 slice-mode profiles and their copies state the new kept and replaced reads; `asdd kit agents-lint` exits 0.
- Post-ship (not an acceptance criterion): Knowledge-phase `cache_read_tokens` per run in `asdd status --metrics`
  lower than the pre-adoption snapshot, reported by the Knowledge agent.

## Open Questions
None blocking. PO decisions (eencinas, 2026-12-04, "si" to the Discovery recommendations):

1. **Q1 — Target:** (a) gated total actual reduction ≥ 28% with S1 + S2 (estimate 30.33%). ≥ 70% is not reachable
   by this method (ceiling ≈ 64.6%). **Superseded 2026-12-04 by PO Q-V3 (validation): gated target ≥ 25%** (validator scratch run 28.98%).
2. **Q2 — Steering scope:** `AGENTS.md` INIT step 4 wins over the 7 whole-dir profiles; they load the always-loaded
   files, the phase-tagged files, and the steering files their Inputs rows name.
3. **Q3 — Knowledge F-01:** yes; reverses adoption Appendix A rule 10; cross-slice-conflict risk accepted with the
   on-demand read mitigation (BEH-02).
4. **Q4 — S3, S5:** out of scope; a follow-up intent only if more than S1 + S2 is needed.
5. **Q5 — Gate:** baseline is the pinned pre-adoption before set (`6783123`); gate on the total only; QA's 8 pairs
   reported as a known increase.

Confirmed assumptions: the measurement goes to `.harness/specs/context-pack-boot-scope/measurement.md`;
`cli/src/harness/measure-boot-context.mjs` and `cli/src/harness/measure-boot-context.test.mjs` join the mapped
files; the 8 baseline slices and 11 slice-mode profiles stay as in `context-pack-adoption`.

For Spec (not blocking): whether `measure-boot` gets a slice-scoped mode or a second replaced-class table (the adoption
report at `.harness/specs/context-pack-adoption/measurement.md` must still `--check`); how the profiles name the
Knowledge agent's query-mode pack query; confirming **Kept read** as a Boot read class value (Domain agent).

## Confidence Score
0.88

Uncertainty factors: estimates come from a scratch what-if run of `measure()` at HEAD `63f08c8`, not from the tool
(2.33 points margin to the original 28% gate; ≥ 25% since PO Q-V3); the tag-scoped steering sets rely on current `tags` frontmatter, which later
steering edits can change; the Knowledge agent's on-demand reads are outside the measured boot set; the always-loaded
cap (36,624 / 36,627 bytes) is untouched by S1 + S2 but leaves no room if Spec adds text to `AGENTS.md`.
Anti-pattern score 1.0 (see `anti-patterns.md`).
