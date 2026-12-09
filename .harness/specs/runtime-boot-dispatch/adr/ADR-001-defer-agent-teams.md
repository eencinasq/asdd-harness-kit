# ADR-001: Defer Claude Code Agent Teams; parallelism stays in the orchestrator

**Author:** claude (implementation session, runtime-layer review)
**Model/Tool:** claude-opus-5-5 (Claude Code)

## Status
Proposed: awaiting Tech Lead acceptance. It records Claude proposal P-8 and Cursor proposal C-8 from the runtime-layer review, 2026-12-08.

## Date
2026-12-08

## Context
Claude Code offers Agent Teams: several agent sessions that run at the same time and send messages to each other. The
kit runs one phase at a time behind gates. Inside the implementation phase, `asdd-implementation-agent` runs tasks in
parallel in waves. Each task gets a unique owner and a disjoint scope (`.harness/steering/session-loop.md`). Where a
runtime gives the orchestrator no sub-agent tool, it returns a dispatch plan instead (runtime-boot-dispatch REQ-004,
REQ-006).

Decision drivers:
- D1 The pipeline is sequential by design: every phase ends at a gate that a person or a sensor decides.
- D2 Parallel work already has one model in the kit: waves, unique owners, disjoint `scope_paths`, and one writer for
  the tracker and sessions. A second model would need its own conflict rules.
- D3 Only Claude Code has Agent Teams, and it is experimental there. Cursor has its own parallel features: async
  sub-agents and background agents. The kit keeps the same behavior across eight runtimes (runtime-coexistence,
  runtime-codex).

## Decision
- The kit does not use Agent Teams, Cursor's async sub-agents or background agents, and installs nothing for them.
- Parallelism stays inside the orchestrator: waves for a runtime with nested dispatch, a dispatch plan for a runtime
  without it (`dispatch` in the orchestrator's frontmatter).
- Revisit this decision when any one of these holds:
  1. two phases of one slice must run at the same time and exchange messages (for example QA and refactor);
  2. the main-thread orchestrator (`claude --agent asdd-implementation-agent`) runs out of context on real slices;
  3. Agent Teams leaves experimental status in Claude Code.
  The same conditions apply to Cursor (C-8). Meeting one of them in either runtime reopens this ADR for both.

## Consequences
- No new runtime surface, and no new coexistence case.
- A large slice in Claude Code runs its waves from the main thread. Its context grows with the number of tasks, which
  is condition 2 above.
- The decision costs nothing to reverse: an Agent Teams adapter would sit next to the dispatch modes and would not
  replace them.
