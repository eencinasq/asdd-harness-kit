# runtime-cursor-hooks — Design (lite)

## Decisions

1. **Detect the runtime from the payload.** Cursor's events are camelCase (`preToolUse`, `sessionStart`) and Claude
   Code's are PascalCase. `payloadRuntime` in `edit-gate.mjs` and `bootRuntime` in `boot.mjs` choose the answer's
   shape from that, as `command-gate.mjs` already does. The `--owner` flag only matters for the owner rule.
2. **Decide only on what was captured.** `CURSOR_EDIT_TOOLS = ['Write']`. A tool name the IDE might send but the capture
   never showed gets no decision. Stop and CI still catch it through DRIFT-01.
3. **Warn mode has no channel in Cursor.** The capture showed an `allow` message is dropped, so the hook answers nothing
   and records the span. Enforce mode is the only one that speaks in Cursor.
4. **Fail-open.** Neither new Cursor hook is `failClosed`, and boot ends in `exit 0` (`exit /b 0` in cmd). gate-edit
   uses the same resolver as gate, so a missing `asdd` is reported as a broken install.
5. **Owner rule.** `OWN_HOOKS.cursor` gains `gate-edit` and `boot`. Claude Code's copies, which Cursor imports, step
   aside, so with both runtimes installed there is one decision and one boot per event.
6. **Owner-flag fix.** `upgradeHookCommand` rewrote `node cli/bin/asdd.mjs gate` without consuming a trailing
   `--owner=…`, so each kit-repo re-install appended one more. It also matched `gate-edit`. `VERB_TAIL` now absorbs any
   existing owner flags, and the verb must not be followed by `[\w-]`.

## Traceability

| REQ | Code | Test |
|---|---|---|
| REQ-001 | `cli/test/fixtures/runtimes/cursor/`, `runtimes.mjs` `VERB_TAIL` | `runtime-cursor-hooks.test.mjs` REQ-001 |
| REQ-002 | `edit-gate.mjs` `payloadRuntime`, `CURSOR_EDIT_TOOLS`, `editGateOutput(result, runtime)`; `hook-owner.mjs` | REQ-002 tests |
| REQ-003 | `boot.mjs` `bootRuntime`, `bootOutput`, `run` | REQ-003 tests |
| REQ-004 | `runtimes.mjs` `cursorExtraHooks`; `phases.mjs` `bootCommand(…, shell)`; `uninstall.mjs`; `cli/runtimes/cursor/hooks.json` | REQ-004 tests |
