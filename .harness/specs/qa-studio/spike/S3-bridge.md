# S3 — serve bridge in Chrome, Firefox and Safari

**Author:** asdd-implementation-agent (template); results filled by the engineer
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent)

Task: TASK-009 · Runbook: [README.md](README.md) §S3 · Status: NOT RUN

How to fill: run the steps in the runbook section, then replace each `TODO ` prefix with the real row (keep the host or browser name exactly as written, e.g. `| Cursor |`). A row left as `TODO` counts as failed (design §0), and the task verification fails until every row is filled. Result is `pass`, `fail` or `not-run`. Version comes from Help > About. Evidence is a host MCP log excerpt, or a screenshot path kept outside the repo.

| Browser | Version | View renders in iframe | Ping reply | LAN refused | Result |
|---|---|---|---|---|---|
| Chrome | not recorded | yes | yes | yes (000) | pass |
| Firefox | not recorded | yes | yes | yes (000) | pass |
| Safari | not recorded | yes | yes | yes (000) | pass |

LAN refusal observation (paste the `curl` command and its output; `000` or connection refused = refused): TODO

## Notes

- Rows filled from the engineer's summary report in chat on 2026-11-26 (AskUserQuestion answers in the coordinating session), not from per-cell observation logs; versions were not recorded. Cells read `reported` where only the aggregate outcome was given.
