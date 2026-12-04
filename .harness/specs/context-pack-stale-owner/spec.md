# context-pack-stale-owner — Spec (lite)

**Author:** asdd-lite-agent
**Model/Tool:** claude-opus-5-5
**Date:** 2026-12-03

## Intent

`asdd context` gives a Pack item the verdict `stale` when some Feature with a stale `evidence_hash` reaches it
(context-pack REQ-004 AC1, design §3.4 downward channel 1, then the REQ-005 roll-up). Hub files are covered by Features
of many finished slices, so a slice's own fresh Features, files and Requirements show `stale` without saying why. This
slice makes the pack name the stale owner Features behind every `stale` verdict, bounded per item, without changing any
verdict. It is the prerequisite of `context-pack-adoption` REQ-001 (intent.md).

## Definitions (this slice)

- **Stale owners** of a Pack item whose verdict is `stale`: the Features F with `E(F) = stale` (design §3.4 step 1)
  that the item's `stale` derives from:
  - file f: the Features covering f with `E(F) = stale` (channel 1, the `stale_from` of §3.4 step 2);
  - Feature F: F itself when `E(F) = stale`, plus the stale owners of its non-vendored files whose `V(f) = stale`;
  - Requirement R: the stale owners of its Features whose `V(F) = stale`;
  - AC / spec section: the stale owners of its parent Requirements (§3.4 step 5) whose `V(R) = stale`;
  - symbol in an owned file: the stale owners of that file (channel 2).
- **Stale owner limit**: `STALE_OWNER_LIMIT = 5` ids per item (PO 2026-12-03, lowered from 20 through the `context-pack`
  amendment of that date, so boot packs keep more items; context-pack requirements 1.4.0 REQ-013).

## Requirements

- **REQ-001.** When a Pack item has the verdict `stale`, the system shall name its stale owners as
  `feature:<slice-id>:<feature-id>` ids, in text after the item's labels and symbol fields and before ` parents`, as
  ` stale from <id>, <id>…`, and in `--json` as the item keys `stale_from` (ids) and `stale_from_count` (count)
  following `parents`.
- **REQ-002.** The system shall order the stale owner ids by id in UTF-16 code-unit order, locale-independent, so that
  the same repository state gives byte-identical output (context-pack REQ-010).
- **REQ-003.** When an item has more stale owners than `STALE_OWNER_LIMIT`, the system shall name only the first
  `STALE_OWNER_LIMIT` ids and state the rest as ` (+<m> more)` in text and as `stale_from_count` in JSON.
- **REQ-004.** The system shall not change any item's verdict or labels, and shall add no stale owners to an item whose
  verdict is not `stale` (a `gap` item keeps only its `stale evidence` label, CON-004).
- **REQ-005.** The budget fit (context-pack REQ-006…REQ-008) shall count the stale owner text of each kept item, so the
  printed size stays `ceil(bytes / 4)` and at most the budget unless the pack is over budget.

## Scope

- In: `cli/src/harness/context-pack.mjs` (`evaluateVerdicts`, `itemText`, `itemJson`), `cli/src/harness/context-pack.test.mjs`.
- Out: the verdict rules (REQ-004 AC1 policy), re-stamping stale Features of finished slices, excluding closed slices
  from channel 1, any `context-pack-adoption` behavior, the `context-pack` spec files (no amendment, see below).

## Domain placement

- Concepts: Pack item, Contrast verdict, Feature (context-pack Ubiquitous Language). No new domain term: "stale owner"
  is a slice-local definition of an output field, not a domain concept.
- Layer: harness CLI command module `cli/src/harness/context-pack.mjs` (pure stage `evaluateVerdicts` and renderer).
- Concrete artifacts specified: the `stale_from` / `stale_from_count` JSON keys and the ` stale from` text field.

## Specification home

Specified only in this slice. `context-pack-adoption` requirements already state that this behavior "is specified in
that slice, not here", and amending the DONE `context-pack` spec (design §6.2 output contract) needs
`asdd slice amend context-pack`, a PO/TL decision (open question Q1).

## Assumptions

- A Feature item whose own `E(F) = stale` names itself among its stale owners (own vs foreign is then visible).
- `parents`-style separator `, ` is used for the list; JSON keys are present only on `stale` items, so the JSON of
  other items is unchanged.
- Limit 20 is taken from the intent ("like the dropped summary"); the real-repo budget effect is reported (Q2).
