# context-pack-stale-owner — Design (lite)

**Author:** asdd-lite-agent
**Model/Tool:** claude-opus-5-5
**Date:** 2026-12-03

## What changes

`cli/src/harness/context-pack.mjs` only:

1. **`evaluateVerdicts`** (pure, design §3.4 of context-pack) computes, next to each verdict, the set of stale owners
   (spec.md Definitions) in the same pass and order:
   - `files`: `stale_from` already exists (channel 1, owners filtered by `E(F) = stale`).
   - `features`: per rolled-up Feature, `{F if E(F) = stale} ∪ stale_from(f)` over its files with `V(f) = stale`.
   - `requirements`: union over its Features with `V(F) = stale`.
   - AC / spec section: union over the parent Requirements used by step 5 with `V(R) = stale`.
   - symbol in an owned file: the file's `stale_from`.
   Each `stale` output item gets `stale_from`: the full sorted id list (`byId`, UTF-16). Non-`stale` items get no field.
   Verdicts and labels are computed exactly as before (REQ-004); the function stays pure and idempotent.
2. **`itemText`**: ` stale from <first ≤ STALE_OWNER_LIMIT ids joined by ", ">[ (+<m> more)]` after the symbol fields,
   before ` parents`.
3. **`itemJson`**: after `parents`, `stale_from` (first ≤ limit ids) and `stale_from_count` when the item has stale
   owners.
4. `export const STALE_OWNER_LIMIT = 20`.

`packLengths` and `fitBudget` need no change: they measure `itemText` / `itemJson`, so the new bytes are counted
(REQ-005), and the final in-budget assertion still guards the result.

## Domain placement

Pure evaluation stays in `evaluateVerdicts`; output shape stays in the renderer (§6.2). No I/O added, no new imports
(context-pack TASK-013 forbidden-imports test keeps holding).

## Domain impact

None (no new Ubiquitous Language term; "stale owner" is an output field defined in spec.md).

## ADRs

None. No architectural decision: an additive output field computed in the existing pure pass.

## Risks

- **Budget pressure on hub-heavy packs:** every `stale` roll-up item (Requirement, AC, spec section) can carry up to 20
  ids, so fewer items fit 8,000 estimated tokens. Mitigation: per-item bound; the real-repo before/after kept count is
  reported, and the limit is a PO question (Q2).
- **Golden drift:** `renderFixture` items carry no `stale_from`, so the TASK-011/012 goldens and sizes are unchanged;
  new goldens pin the new field.
- **Own evidence goes stale:** editing `context-pack.mjs` and its test makes the `context-pack` slice's Features that
  cover them `stale` (the very channel-1 effect); this is reported, not re-stamped (out of scope).
