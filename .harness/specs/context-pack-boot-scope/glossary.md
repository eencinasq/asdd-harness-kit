# context-pack-boot-scope — Glossary

**Author:** asdd-discovery-agent
**Model/Tool:** claude-opus-5-5 (skill `domain-language-extraction`)
**Date:** 2026-12-04
Source text: `.harness/specs/context-pack-boot-scope/intent.md` (cited as intent:<line>). Compared with
`docs/architecture/domain-model.md` (sections Context pack, Context pack adoption).

## Core domain entities
- **Context pack** — output of one `asdd context <slice|query>` run. source: intent:7,16,19. Label: matches. Confidence: high.
- **Guidance document** — `AGENTS.md`, steering files, agent profiles read at boot. source: intent:8-9,33-34. Label: matches. Confidence: high.
- **Knowledge index** — backs `asdd knowledge` and the query-mode pack. source: intent:9 ("knowledge base"). Label: matches (the intent's "knowledge base" means `docs/knowledge-base/`, a separate thing). Confidence: medium.

## Personas
- **Pipeline agent** — "every agent" running a profile. source: intent:8. Label: matches. Confidence: high.
- **Knowledge agent** — the Pipeline agent of the knowledge phase. source: intent:9,25. Label: matches. Confidence: high.
- **PO** — sets the reduction target. source: intent:21,24. Label: matches. Confidence: high.
- **Spec agent** — receives the `asdd context` amendment. source: intent:20. Label: matches. Confidence: high.

## Domain processes
- **Boot step** — run `asdd context` first, then use the pack in place of Reference reads. source: intent:4,7. Label: matches. Confidence: high.
- **Targeted section lookup** — read one section by id instead of a whole file. source: intent:16-17. Label: new — ASSUMPTION — CONFIRMATION REQUIRED (no command exists; definition only matters if S3 is in scope). Confidence: low.

## Business rules
- **Kept read** — a boot read that is not replaced (Phase input, Write target, Gate input, or unchanged read). source: intent:10,22. Label: new as a named term (the domain model lists "kept reads" inside the Boot step attributes only) — ASSUMPTION — CONFIRMATION REQUIRED. Confidence: medium.
- **Gate input stays whole** — `domain-model.md` for Spec/Validation/Design. source: intent:17-18. Label: matches (Boot read classes, TL Q-V4). Confidence: high.
- **Paired per-profile method** — before and after both count kept reads. source: intent:21-22. Label: matches (adoption Appendix A rule 8). Confidence: high.

## Metrics
- **Boot context reduction** — (before − after) / before, estimated tokens, 8 slices × 11 profiles; current 6.28%, gated target ≥ 28% total (PO Q1 a, 2026-12-04). source: intent:11-12,21. Label: matches (REQ-006). Confidence: high.

## Terms to avoid
- **"knowledge base"** for the Knowledge index — say Knowledge index; `docs/knowledge-base/` is the curated notes directory. source: intent:9. Label: conflict of usage, resolved by context. Confidence: medium.

## Open questions
- Confirm **Kept read** as a named value of Boot read classes (Domain agent).
- Targeted section lookup: not needed (PO Q4: S3 out of scope); kept for a follow-up intent.
- Boot context reduction target: resolved, ≥ 28% total (PO Q1 a).

## Spec additions (asdd-spec-agent, claude-opus-5-5, 2026-12-04)
Defined in `requirements.md` → Definitions; built only from terms of `domain-model.md` (Guidance document `inclusion`/tags,
Context pack, Boot read classes, Phase). No new domain entity.
- **Whole-dir profiles** — the 7 slice-mode profiles with a whole `.harness/steering/` Mandatory row. Label: slice-local
  qualifier. Confidence: high (grep verified).
- **Tag-scoped steering set** — always files + phase-tagged auto files + steering files named by other rows (`AGENTS.md`
  INIT step 4, PO Q2). Label: slice-local qualifier. Confidence: high.
- **Query-mode pack** — a Context pack from `asdd context "<query>"`. Label: matches (Context pack). Confidence: high.
- **Knowledge pack query** — `design decision ADR <slice-id>`. Label: slice-local. Confidence: medium (one probe).
- **Boot-scope method / Adoption method** — the two measurement methods of `asdd kit measure-boot`. Label: slice-local.
  Confidence: high.
- **Kept read** — still used as in the Boot step attributes; confirmation as a Boot read class value stays open (Domain
  agent).

## Spec 1.0.1 additions (asdd-spec-agent, claude-opus-5-5, 2026-12-04)
- **Tag-scoped steering set** — now the enumerated Appendix A row per whole-dir profile (always kernel files + phase-tagged
  auto files + steering files named anywhere in the profile, minus `structure.md`/`product.md`). Confidence: high.
- **Out-of-scope steering** — a steering file outside a profile's set; not read at boot or on fallback. Label: new —
  pending Domain agent (DOM-001, accepted Q-V4). Confidence: medium.
- **Kit verification threshold** — numeric cutoff in kit-only code citing its PO decision (≥ 25%, PO Q-V3). Label: new —
  pending Domain agent (DOM-002). Confidence: medium.
- **Boot context reduction** target: ≥ 25% total (PO Q-V3 supersedes Q1's ≥ 28%).
