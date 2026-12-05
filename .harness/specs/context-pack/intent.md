# context-pack — Intent

Agents spend most of their context answering "what already exists?" by reading whole files: each profile
`Read`s `structure.md`, `product.md`, `domain-model.md` and `registry.json` in full, and then whatever specs
(878 KB / ~220K tokens across 79 slices) and code (~66K lines) look related. The instructions to use
`codegraph explore` and `asdd knowledge` already exist, but only as prose in each profile and in
`knowledge.md` (KNO-01…07), with no sensor behind them. Measured on 2026-11-27: 0 calls to the `knowledge` MCP
and 2 real `asdd knowledge search` runs across every Claude Code transcript of this machine, while the index is
rebuilt on every `asdd sync` (75 `sync-state/knowledge-index` spans).

The two indexes already share a key: the knowledge graph links 387 requirements → 248 features → 624 `file:`
nodes, and codegraph indexes the symbols of those same files. Nobody joins them.

Add `asdd context <slice-id|query> [--budget <tokens>]`: one deterministic command that returns a budgeted
context pack contrasting what the specs say with what the code has, so an agent reads in full only what the pack
flags.

1. **Spec side** — matching REQ / AC / spec-section ids and excerpts (`knowledge search` / `slice`), never whole files.
2. **Trace** — REQ → feature → `file:` (`knowledge trace`).
3. **Code side** — `codegraph explore` on the traced files and the query terms: the relevant symbols, not files.
4. **Contrast** — per item one of: `implemented` (REQ traced, symbols present), `gap` (REQ with no file, or a
   traced file that lost its symbols), `unspecified` (matching code no REQ covers), `stale` (file changed after
   its feature's `evidence_hash`).
5. **Budget** — cut by relevance to `--budget`, list what was left out by id so it can be requested.

Then make it the first step instead of prose: agent profiles replace their whole-file boot `Read`s with
`asdd context`, `knowledge.md` folds the codegraph guidance into one rule, and a sensor in `asdd check` requires
the phase artifact to cite the pack ids it relied on (`context_refs`), so "mandatory" becomes checkable.
Before/after is measured with the existing `cost-metrics` token spans per slice and phase.

Mapped files (to be confirmed in discovery):
- `cli/src/harness/context-pack.mjs` (new) and its test — the command; joins `knowledge-query.mjs` and the
  `codegraph` CLI.
- `cli/src/harness/knowledge-query.mjs` — reused for search / slice / trace (no behavior change expected).
- `cli/registry/contribution-points.json` — the `context` command entry (args/flags).
- `cli/src/harness/check-invariants.mjs` (or a new sensor module) and its test — the `context_refs` check.
- `cli/agents/*.md` — boot reads replaced by `asdd context` (13 profiles).
- `cli/steering/knowledge.md` — one rule for knowledge + codegraph; KNO invariants point at `asdd context`.
- `cli/skills/codegraph/SKILL.md` — reference `asdd context` as the spec-aware entry point.
- `cli/README.md`, `docs/architecture/domain-model.md` — command row and domain terms (context pack, gap,
  unspecified, stale).
- `tools/knowledge/` — expose the pack as an MCP tool only if discovery shows an MCP-only host needs it.

Fail closed: when `knowledge status` reports no index or a stale `generated_at`, or `codegraph` is missing or
unindexed, the pack says so and never reports "no prior art" (KNO-07).

Not in scope: moving harness data to an external database or a central service (discarded 2026-11-27); changing
the knowledge index format or codegraph itself; embeddings configuration; trimming kernel steering text.
