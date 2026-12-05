# context-pack-boot-scope — Intent

Follow-up split from `context-pack-adoption` (PO decision 2026-11-29, spec question Q-V5 option c). Depends on
`context-pack-adoption` reaching DONE (the boot step, the `context_refs` sensor, and the paired per-profile
measurement of its REQ-006 must exist first).

**Problem.** `context-pack-adoption` REQ-001 replaces only the *reference reads* at boot (steering bindings,
`registry.json`, the domain model read as reference, prior specs). Every agent still reads `AGENTS.md`, the whole
`.harness/steering/*.md` set it lists, the quality-gate and domain-layer files, and (Knowledge agent) the logs and
knowledge base. Counting those kept reads on both sides, the adoption spec estimates the boot context drops only
≈ 5% (before ≈ 4.23 M, after ≈ 4.04 M estimated tokens over 8 baseline slices × 11 slice-mode profiles; Spec
session 009, requirements 1.2.0 Q-V5). The large saving the 2026-11-29 benchmark suggested (83%) needs the pack, or
targeted lookups, to replace more of what agents read at boot.

**Behavior wanted (to refine in Discovery).**
1. Decide per profile which kept reads can be replaced by the pack, a query-mode pack, or a targeted section lookup
   (e.g. one quality-gate section by id instead of the whole file), and which must stay whole (gate inputs such as
   `domain-model.md` for Spec/Validation/Design, PO Q-V4).
2. Whatever `asdd context` must add so those reads can be dropped (e.g. steering rules relevant to the phase), as an
   amendment through the Spec agent, not silently.
3. A measured, gated reduction target set by the PO, using the adoption slice's paired per-profile method
   (before and after both count kept reads).

**Carried from `context-pack-adoption` QA F-01 (PO 2026-12-04, option c).** The Knowledge agent profile
(`cli/agents/asdd-knowledge-agent.md:61,102,104`) still reads `.harness/state/registry.json` and every slice's
`design.md` at boot. Adoption requirements 1.3.2 classify them as Knowledge phase inputs (option a), which leaves the
measured boot reduction at about 6% instead of 19%. This slice decides whether the pack (slice or query mode) or
targeted lookups can replace those reads for the Knowledge agent, and re-measures with `asdd kit measure-boot`.

**Out of scope.** The boot step mechanism, the sensor, and span attribution (`context-pack-adoption`); owner
attribution of `stale` (`context-pack-stale-owner`).

**Mapped files (to be confirmed in Discovery):** `cli/agents/*.md` and their installed copies, `AGENTS.md`,
`cli/steering/*.md` boot sections, possibly `cli/src/harness/context-pack.mjs` and its spec.
