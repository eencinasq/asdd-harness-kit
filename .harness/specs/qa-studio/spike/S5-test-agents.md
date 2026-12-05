# S5 — Playwright Test Agents per host and --allowed-origins

**Author:** asdd-implementation-agent (template); results filled by the engineer
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent)

Task: TASK-008 · Runbook: [README.md](README.md) §S5 · Status: NOT RUN

How to fill: run the steps in the runbook section, then replace each `TODO ` prefix with the real row (keep the host or browser name exactly as written, e.g. `| Cursor |`). A row left as `TODO` counts as failed (design §0), and the task verification fails until every row is filled. Result is `pass`, `fail` or `not-run`. Version comes from Help > About. Evidence is a host MCP log excerpt, or a screenshot path kept outside the repo.

`npx playwright init-agents --help` loops listed (paste): TODO

| Host | Version | Loop used | Generator yes/no | Healer yes/no | allowed-origins blocks example.com | Result |
|---|---|---|---|---|---|---|
| Cursor | not recorded | reported (playwright-mcp) | yes | yes | yes (reported) | pass |
| VS Code Copilot | not installed | — | — | — | — | not-run |
| Claude Desktop | not recorded | reported (playwright-mcp) | yes | yes | yes (reported) | pass |
| Claude Code Desktop | not recorded | claude | yes | yes | yes (reported) | pass |

## Notes

- Rows filled from the engineer's summary report in chat on 2026-11-26 (AskUserQuestion answers in the coordinating session), not from per-cell observation logs; versions were not recorded. Cells read `reported` where only the aggregate outcome was given.

- VS Code Copilot rows: VS Code not installed — Tech Lead decision 2026-11-26 (not to install); counts as failed per design §0.
