# Capability: context-pack-adoption — agents boot from the Context pack, cite it, and the effect is measured

**Author:** asdd-discovery-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent; codegraph explore, `asdd knowledge search|slice|sync --check`,
`node cli/bin/asdd.mjs context`, `asdd status --metrics --json`, node one-off reads of `spans.jsonl` and `registry.json`)
**Date:** 2026-11-29
**Status:** CONVERGED — PO accepted the recommendations Q1–Q5 and the stated assumptions as written
("acepto", eencinas, 2026-11-29, relayed by the coordinator session)
**Capability ID:** CAP-002 (behaviors BEH-01…BEH-06)

## Category
IMPROVEMENT

## Scope
- Pitch ID: ad-hoc (follow-up split from `context-pack`, PO decision 2026-11-27, context-pack discovery Q1)
- Scope ID: none — single-scope intent `context-pack-adoption`
- Scope class: must_have
- Depends on: `context-pack` (DONE 2026-11-29; `asdd context`, requirements 1.3.0).
- Prerequisite for BEH-01 only (Q1 a): owner attribution of `stale` in the pack (context-pack OBS-001), delivered by a
  small prerequisite intent or a context-pack spec amendment through the Spec agent. Not created by this slice:
  handoff to the coordinator / `product-delivery`. BEH-02…BEH-06 do not depend on it.

## Problem Statement
Each Pipeline agent starts a phase by reading whole files: steering bindings, `docs/architecture/domain-model.md`,
`.harness/state/registry.json`, and related specs. `context-pack` shipped `asdd context`, a budgeted pack of the same
spec-side and code-side context (≤ 8,000 estimated tokens), but no agent profile uses it, no session records what the
agent relied on, and the kit cannot show per-phase cost: 152 of the 154 usage spans in
`.harness/state/telemetry/spans.jsonl` (2026-11-17…29) have `slice_id`/`phase` null, so `metrics.cost.by_phase` has
one `null` row and one `knowledge` row. The squad (PO, Tech Lead) cannot tell whether the pack reduces what agents
read, and a reviewer cannot tell which spec items a phase result was based on.

## Business Context
The token cost of a slice is dominated by context reads. A baseline on 8 slices (2026-11-29, estimated tokens =
bytes / 4): common boot files (structure.md 1,269, product.md 790, domain-model.md 4,920, registry.json 9,381 =
16.4K) plus the slice spec `.md` files total 270,450 estimated tokens, against 46,730 for `asdd context <slice>` at
budget 8,000 — 83% less (median 78%), 95% less if the agent would also read the scope code files; every pack ≤ 8,000,
about 0.8 s per run. Caveats: estimated, not billed tokens; an agent may still read dropped items; one pack
(platform-contract) had only 5 items. The PO set the target from it (Q5): ≥ 70% fewer estimated boot-context tokens. **Superseded 2026-11-29 (PO,
spec Q-V5 b/c; the no-regression gate confirmed by the PO in Q-V6):** counting the reads the boot step keeps on
both sides gives ≈ 5%, so this slice gates on no regression and the reduction target moves to slice
`context-pack-boot-scope`.

Pre-adoption `metrics.cost.by_phase` snapshot (2026-11-29T23:52Z, `asdd status --metrics --json`, last 1 MiB of
`spans.jsonl`; also in session 003 evidence): `null` phase — input 3,510, output 1,249,418, cache_read 665,341,521,
cache_write 7,897,278; `knowledge` — input 154, output 44,456, cache_read 17,468,417, cache_write 369,418; totals —
input 3,664, output 1,293,874, cache_read 682,809,938, cache_write 8,266,696; `usd` null (no price table).

## Current implementation audit

| Area | Status | Evidence |
|---|---|---|
| Boot step in profiles | missing | 0 of 13 `cli/agents/asdd-*.md` mention `asdd context`. Boot reads differ per profile: discovery, lite, spec read `structure.md`/`product.md`; design, discovery, implementation, validation, knowledge, spec read `registry.json`; qa, refactor, spike-researcher read none of the four common files. `.agents/agents/` copies are byte-identical; `.claude/agents/` are rendered by `asdd install` (`cli/runtimes/README.md`). |
| `asdd context` on an early-phase slice | implemented, partial for this use | `node cli/bin/asdd.mjs context context-pack-adoption` exit 0, 0.98 s, 454 estimated tokens: 0 spec-side items (the indexed `spec:context-pack-adoption:intent` is not a pack item), 13 code symbols of `context-pack.mjs`, 1 `stale` (`commands.mjs:141 parseCommand`, a hub file — OBS-001). |
| `stale` through hub files | conflicting | context-pack OBS-001: 34 stale Features in 23 finished slices share `package.json`, `cli/README.md`, `sync-knowledge.mjs`, `contribution-points.json`; the pack does not name the owner. Knowledge recommends fixing this before adoption. |
| KNO rules | partial | `cli/steering/knowledge.md:41` KNO-03 says "context pack" for `asdd knowledge slice`; `:50` KNO-07 says "stale `generated_at`"; also `cli/agents/asdd-spec-agent.md:85`, `asdd-implementation-agent.md:72,92`. |
| `context_refs` sensor | missing | No `context_refs` in `cli/src/harness/validators/` (16 files) or any session. 44 `phase_completed` sessions already exist in the 6 other `in_progress` slices (pr-review-dashboard-ux 39). MAN-09 forbids editing them. |
| Span attribution | implemented, ineffective here | `cli/src/harness/telemetry-lib.mjs:295` `attribute()`: `HARNESS_SLICE_ID` if set, else the single `in_progress` slice, else null. Registry has 7 `in_progress` slices and `HARNESS_SLICE_ID` is unset, so rule 3 (null) applies. `verify-on-stop.mjs:76` uses it. |
| Usage source | partial | `verify-on-stop.mjs:98-101` reads only the payload `transcript_path` (main session). Sub-agent transcripts are separate files (`~/.claude/projects/<project>/<session>/subagents/agent-*.jsonl`); the main transcript holds 0 `isSidechain` entries; `.claude/settings.json` has no SubagentStop hook. Phase agents dispatched as sub-agents are therefore not in any usage span. |
| Cost metrics window | partial | `cost-lib.mjs:22` reads the last 1 MiB of `spans.jsonl`; the file is 1,040,835 bytes today, so "before" snapshots start leaving the window. `usd` is null (no `model-prices.json`). |
| Verification | unknown | Profile and steering text have no test; `cli/test/agents-lint.test.mjs` lints profile structure only. |

## Actors
- **Pipeline agent** (the 13 `cli/agents/asdd-*.md` profiles at run time): runs the boot step, writes `context_refs`
  on its `phase_completed` session.
- **Runtime hook host** (Claude Code; Cursor and Devin without usage data): runs Verify-on-Stop, which emits the
  usage span.
- **Tech Lead**: sets the sensor severity in `.harness/config/project.json`; reads `asdd check` and
  `asdd status --metrics --json`.
- **PO**: sets the reduction target and judges the before/after comparison.

## Domain Entities Involved
- **Context pack / Pack item**: read at boot; Pack item ids are what `context_refs` cites.
- **Session**: `phase_completed` gains the `context_refs` attribute (new attribute, Domain agent).
- **Slice**: its `status` decides whether the sensor applies; its `phase` is the attribution target.
- **Span**: the Verify-on-Stop `hook` span with `attributes.usage` ("usage span", new name, Domain agent).
- **Knowledge index**: resolves `context_refs` ids.
- **Guidance document**: the 13 agent profiles and `cli/steering/knowledge.md`.

## Functional Scope (Behaviors)
- **BEH-01 Boot step.** When a Pipeline agent starts a phase on a slice, it runs `asdd context <slice-id>` before any
  other context read, and uses the pack in place of its reference reads: steering bindings (`structure.md`,
  `product.md`), `registry.json`, `domain-model.md` read as reference, and prior slices' specs. The agent still reads
  its phase input (e.g. `intent.md` for Discovery, `capability.md` for Spec) and the file it writes (e.g.
  `domain-model.md` for the Domain agent) in full. When `asdd context` is not available or exits 2, the agent makes
  today's reads and states the fallback in its session `concerns`. The Shaping agent and the Spike researcher, which
  have no slice, run query mode `asdd context "<query>"`. Depends on the OBS-001 prerequisite (Q1).
- **BEH-02 One knowledge rule.** `cli/steering/knowledge.md` states one rule for knowledge and codegraph that points
  to `asdd context`; KNO-07 says a stale index means `asdd knowledge sync --check` fails; KNO-03 and the spec and
  implementation profiles say "slice bundle" for the `asdd knowledge slice` output.
- **BEH-03 `context_refs` on phase_completed.** When a Pipeline agent writes a `phase_completed` session, the session
  carries `context_refs`, an array of the Knowledge-index node ids (`req:`, `ac:`, `spec:`, `feature:`, `file:`) it
  relied on; never chunk ids and never `sym:` ids (they do not resolve in the Knowledge index; PO-accepted).
- **BEH-04 Sensor.** When `asdd check` runs, a validator under `cli/src/harness/validators/` reports each
  `phase_completed` session of an `in_progress` slice that has no `context_refs` or cites an id that does not resolve
  in the Knowledge index, at the severity set in `.harness/config/project.json` (default `warn`). It checks only
  sessions whose `timestamp` is at or after the cutover date stored next to that severity in `project.json`, for every
  writer (agents and humans). Sessions of closed slices are exempt (SP-003). When no Knowledge index exists, it
  reports one INFO finding naming the missing index instead of one finding per id.
- **BEH-05 Span attribution, including sub-agents.** When a Runtime hook host ends a main session or a sub-agent,
  the kit records that run's token usage in a usage span carrying the `slice_id` and `phase` of the slice the run
  worked on, also when more than one slice is `in_progress`. When that slice cannot be determined, both stay null
  (never guessed). The signal that determines the slice is a Design decision (Q4 a).
- **BEH-06 Before/after measurement.** When the boot step has shipped, re-running the baseline measurement on the same
  8 baseline slices (estimated tokens = UTF-8 bytes / 4 of the files an agent reads at boot, against the
  `asdd context <slice>` pack at budget 8,000 plus the kept reads, paired per profile; requirements 1.3.0) shows no regression
  (summed after ≤ summed before) and records the actual reduction; the gated reduction target is
  `context-pack-boot-scope`'s (PO Q-V5). `asdd status --metrics --json` `metrics.cost.by_phase` is reported, not gated, over ≥ 5 slices that
  complete a phase after adoption, against the pre-adoption snapshot below.

## Out of Scope
- The `asdd context` command itself, including owner attribution of `stale` (context-pack OBS-001) unless the PO
  decides otherwise in Q1.
- An MCP tool for the pack (context-pack discovery Q8).
- Moving harness data to an external database.
- Editing past session files (MAN-09).
- Re-stamping the 34 stale Features of finished slices (tracker hygiene, separate intent per context-pack slice notes).
- SP-014/SP-015 (validation/QA override sensors) and OBS-004 (REQ-008 AC4 reading): reviewed, no effect on this scope.

## Non-Functional Requirements
### Performance
- Boot step adds ≤ 3 s p95 per phase (context-pack REQ-011 bound; measured 0.98 s on this slice).
- The boot pack stays ≤ 8,000 estimated tokens at the default budget (context-pack REQ-007).
- The sensor adds ≤ 1 s to `asdd check` on this repository (PO-accepted).
- Verify-on-Stop keeps exiting 0 and keeps its payload unchanged when attribution fails (TEL-4 fail-open).
### Security
- A usage span carries no transcript path, prompt text, or absolute path (TEL-1). `context_refs` holds ids only.
- Data class: internal project metadata.

## Success Metrics
- 13 of 13 agent profiles carry the boot step (11 slice mode, 2 query mode).
- After adoption, ≥ 95% of usage spans of runs that worked on a slice (main session and sub-agents) have non-null
  `slice_id` and `phase` (PO-accepted; today 2 of 154).
- `asdd check` reports 0 `context_refs` findings on `phase_completed` sessions at or after the cutover date.
- Boot context no larger than before on the 8 baseline slices, actual reduction recorded (gated; the reduction
  target is `context-pack-boot-scope`'s, PO Q-V5); billed `by_phase` reported over ≥ 5
  slices (not gated).

## Open Questions
All answered (PO "acepto", 2026-11-29): Q1 (a) prerequisite intent for OBS-001, BEH-01 depends on it; Q2 reference
reads replaced, phase input and write target kept, fallback noted in `concerns`, query mode for Shaping and Spike
researcher; Q3 cutover date next to the severity in `project.json`, every writer, one INFO with no index; Q4 (a)
attribution plus sub-agent usage, signal chosen in Design, unknown stays null; Q5 ≥ 70% estimated boot-context tokens
on the 8 baseline slices, `by_phase` reported not gated over ≥ 5 slices, snapshot saved (Business Context).

Handoffs:
- **Coordinator / `product-delivery`:** create the OBS-001 prerequisite (owner attribution of `stale` in the pack) as
  a small intent or a context-pack spec amendment; BEH-01 tasks depend on it.
- **Design:** the slice-determining signal for BEH-05 and how sub-agent usage reaches a span.
- **Domain agent:** add `context_refs` (Session attribute), "usage span" (Span with `attributes.usage`), "boot step";
  apply the "slice bundle" rename in KNO-03 and the spec and implementation profiles.

## Confidence Score
0.86

Uncertainty factors: the BEH-05 signal and the sub-agent capture path are unproven (Design must verify the runtime's
sub-agent hook payload and transcript location at the code path); BEH-01 waits on a prerequisite slice that does not
exist yet; the baseline re-measurement is a script, not a repository test. Anti-pattern score 1.0
(see `anti-patterns.md`).
