# runtime-boot-dispatch — Design (lite)

## What changes

| Area | Change |
|------|--------|
| `cli/src/install/claude-md.mjs` (new) | `CLAUDE_MD` (current text) and `CLAUDE_MD_LEGACY` (the old one-liner), shared by install, uninstall, doctor. |
| `cli/src/install/runtimes.mjs` | Writes the new `CLAUDE.md`; replaces an exact legacy one-liner; keeps any other file. |
| `cli/src/uninstall.mjs` | Removes either kit text. |
| `cli/src/doctor.mjs` | `claude-md` check (REQ-003); `ci-gate` wording when no installed runtime has a kit verify hook (REQ-007). |
| `cli/agents/asdd-implementation-agent.md` | `dispatch:` map (`claude: main-thread`, `cursor: nested`, other five `unverified`); a dispatch-plan rule when no sub-agent tool exists (REQ-006). |
| `cli/agents/_runtime-template.md` | Rule 8 names the dispatch map and the dispatch plan. |
| `cli/src/kit/agents-lint.mjs` | `AL-104`: an orchestrator declares a valid mode for each of the seven runtimes. |
| `cli/src/harness/harness-status.mjs` | "Orchestrator by runtime" block for slices in `implementation` (REQ-005). |
| `cli/runtimes/claude/README.md` | How to run the implementation phase in Claude Code. |

## Domain terms

- **Dispatch mode:** how the orchestrator reaches its sub-agents in one runtime — `main-thread` (it must be the
  session's main agent), `nested` (it may run as a sub-agent and still start sub-agents), `unverified` (not yet
  checked against that runtime).

## Decisions

- The legacy one-liner stays as the second line, so runtimes that read `CLAUDE.md` without `@` import support behave
  as before (coexistence X-2).
- `asdd status` cannot know which runtime calls it; it lists every installed runtime instead of choosing one.
- `unverified` is a valid mode: the lint requires the declaration, not a fact nobody has checked.
