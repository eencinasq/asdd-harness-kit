# S2 — MCP prompts usable as slash commands per host

**Author:** asdd-implementation-agent (template); results filled by the engineer
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent)

Task: TASK-005 · Runbook: [README.md](README.md) §S2 · Status: NOT RUN

How to fill: run the steps in the runbook section, then replace each `TODO ` prefix with the real row (keep the host or browser name exactly as written, e.g. `| Cursor |`). A row left as `TODO` counts as failed (design §0), and the task verification fails until every row is filled. Result is `pass`, `fail` or `not-run`. Version comes from Help > About. Evidence is a host MCP log excerpt, or a screenshot path kept outside the repo.

| Host | Version | Prompt | Listed | Takes argument | Runs (echo seen) | Result |
|---|---|---|---|---|---|---|
| Cursor | not recorded | qa-review | yes | yes | yes | pass |
| Cursor | not recorded | qa-cases | yes | yes | yes | pass |
| Cursor | not recorded | qa-automate | yes | yes | yes | pass |
| Cursor | not recorded | qa-triage | yes | yes | yes | pass |
| VS Code Copilot | not installed | qa-review | — | — | — | not-run |
| VS Code Copilot | not installed | qa-cases | — | — | — | not-run |
| VS Code Copilot | not installed | qa-automate | — | — | — | not-run |
| VS Code Copilot | not installed | qa-triage | — | — | — | not-run |
| Claude Desktop | not recorded | qa-review | yes | yes | yes | pass |
| Claude Desktop | not recorded | qa-cases | yes | yes | yes | pass |
| Claude Desktop | not recorded | qa-automate | yes | yes | yes | pass |
| Claude Desktop | not recorded | qa-triage | yes | yes | yes | pass |
| Claude Code Desktop | not recorded | qa-review | yes | yes | yes | pass |
| Claude Code Desktop | not recorded | qa-cases | yes | yes | yes | pass |
| Claude Code Desktop | not recorded | qa-automate | yes | yes | yes | pass |
| Claude Code Desktop | not recorded | qa-triage | yes | yes | yes | pass |

## Notes

- Rows filled from the engineer's summary report in chat on 2026-11-26 (AskUserQuestion answers in the coordinating session), not from per-cell observation logs; versions were not recorded. Cells read `reported` where only the aggregate outcome was given.

- VS Code Copilot rows: VS Code not installed — Tech Lead decision 2026-11-26 (not to install); counts as failed per design §0.
