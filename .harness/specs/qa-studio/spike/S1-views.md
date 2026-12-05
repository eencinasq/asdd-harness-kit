# S1 — MCP App views render per host

**Author:** asdd-implementation-agent (template); results filled by the engineer
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent)

Task: TASK-004 · Runbook: [README.md](README.md) §S1 · Status: NOT RUN

How to fill: run the steps in the runbook section, then replace each `TODO ` prefix with the real row (keep the host or browser name exactly as written, e.g. `| Cursor |`). A row left as `TODO` counts as failed (design §0), and the task verification fails until every row is filled. Result is `pass`, `fail` or `not-run`. Version comes from Help > About. Evidence is a host MCP log excerpt, or a screenshot path kept outside the repo.

| Host | Version | OS | View renders | Ping calls spike_ping | Reply shown | Result | Evidence |
|---|---|---|---|---|---|---|---|
| Cursor | not recorded | macOS | yes | yes | yes | pass | engineer report in chat 2026-11-26 (eencinas) |
| VS Code Copilot | — | macOS | — | — | — | not-run | VS Code not installed — Tech Lead decision 2026-11-26 (not to install); counts as failed per design §0 |
| Claude Desktop | not recorded | macOS | no | n/a | n/a | fail | engineer report in chat 2026-11-26 (eencinas); view not shown — host served by text summary + serve (REQ-006 c7 fallback) |
| Claude Code Desktop | not recorded | macOS | yes | yes | yes | pass | engineer report in chat 2026-11-26 (eencinas) |

## Notes

- Rows filled from the engineer's summary report in chat on 2026-11-26 (AskUserQuestion answers in the coordinating session), not from per-cell observation logs; versions were not recorded. Cells read `reported` where only the aggregate outcome was given.

- VS Code Copilot rows: VS Code not installed — Tech Lead decision 2026-11-26 (not to install); counts as failed per design §0.
