# OpenCode plugin events — live capture

- **method:** `live-capture`
- **runtime:** `opencode` v2.4.6, headless `--standalone run --auto`, macOS, 2026-12-08
- **how:** a throwaway git project with one plugin in `.opencode/plugins/` that logged every event it hooked; the agent
  read a file, ran a shell command, edited and created files, and dispatched one subagent.
- **sanitized:** workspace root → `/workspace/project`, session ids → `ses_000N`; for `experimental.idle` the
  `session.get` result keeps only `id`, `parentID`, `agent`, `title`, `location`. Nothing else changed.

## What the capture showed (used by runtime-native-hooks)

| Hook | Shape used by the kit |
|---|---|
| plugin module | `export default { id, setup(ctx) }`; a v1 function export is rejected |
| `ctx.tool.hook('execute.before', e)` | `e.tool` `read` / `shell` / `edit` / `write` / `subagent`, `e.sessionID`, `e.input` (`command`; `path` relative or absolute, `content`, `oldString`/`newString`) |
| block a tool call | throwing from the hook fails the call; the thrown message reaches the model as the tool error |
| subagent tools | a subagent's tools fire the same hook (own `sessionID`), so the gates cover subagents |
| `ctx.session.hook('experimental.idle', e)` | `e.sessionID`, `e.background[]` (work still running; idle fires again when it ends) |
| `ctx.session.get({ sessionID })` | `parentID` set only on a subagent's session |
| continue the session | `ctx.session.synthetic({ sessionID, text })` made the agent keep working on the text |
| `ctx.session.hook('context', e)` | `e.sessionID`, `e.agent`, `e.system[]` of `{ type: 'text', text }` parts (4 in the capture), `e.tools`; fires before every model call. A part pushed onto `e.system` reached the model: asked for a code word only the plugin added, it answered it (opencode v2.4.6, 2026-12-08, `session.context.json`; system texts elided) |

The live run of the shipped plugin (`cli/runtimes/opencode/asdd-plugin.js`) in an installed project: a shell write under
`HARNESS_GATE_MODE=readonly` failed with the gate's reason, a write outside the editing slice failed under
`HARNESS_EDIT_GATE=enforce` (the file was not created), and a failing `asdd check` at idle continued the session until
the check passed — spans labeled `opencode` for `command-gate`, `edit-gate` and `verify-on-stop`.
