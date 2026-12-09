# runtime-cursor-hooks — Spec (lite)

## Intent

The Cursor proposals (C-3 boot, C-4 edit gate) waited for a live payload. A capture with `cursor-agent` 2026.10.01
(`cli/test/fixtures/runtimes/cursor/`) now shows what Cursor sends and what it obeys:

- `preToolUse` fires for every tool. Edits and new files arrive as tool `Write` with an absolute `tool_input.file_path`,
  and `matcher: "Write"` filters out the rest.
- `{"permission":"deny",…}` blocks the write and empty stdout lets it through. The `agent_message` of an `allow`
  never reaches the model.
- The `additional_context` of `sessionStart` reaches the model.
- A subagent's tools fire the same hooks.
- Headless `-p` fires no `stop`, `subagentStart` or `subagentStop`.

So Cursor gets the same edit gate and session boot as Claude Code, each answering in Cursor's own shape. Every
re-install of this repo appended one more `--owner=cursor` to its Cursor hooks. That bug is fixed here.

Not in this slice:
- **C-6 `subagentStop`:** not seen in the capture.
- **C-2 skill duplicates:** needs the IDE.
- **C-7 plugin:** packaging, like P-6.
- **C-5 read telemetry:** reopens D-3 across the telemetry slices, so it gets its own task if accepted.

Mapped: `cli/test/fixtures/runtimes/cursor/` (new), `cli/src/harness/edit-gate.mjs`, `cli/src/harness/boot.mjs`,
`cli/src/harness/hook-owner.mjs` and `tools/jev-gate/src/harness/hook-owner.mjs` (vendored copy),
`cli/src/install/runtimes.mjs`, `cli/src/install/phases.mjs`, `cli/src/install/index.mjs` (install summary line),
`cli/src/uninstall.mjs`, `cli/runtimes/cursor/hooks.json`, `.cursor/hooks.json` (this repo's own, rewritten by the
installer), `README.md` (hook table prose), `cli/test/runtime-cursor-hooks.test.mjs` (new),
`cli/test/runtime-hooks.test.mjs` (owner table now includes Cursor's boot), `package.json` (test list)

## Requirements

- **REQ-001.** The kit shall keep the live-captured Cursor payloads as sanitized fixtures, marked
  `method: live-capture` with the runtime version. A re-install shall leave exactly one `--owner=<runtime>` on each
  kit hook and shall never rewrite `gate-edit` as `gate`.
- **REQ-002.** When `asdd gate-edit` receives a Cursor `preToolUse` payload for tool `Write`, it shall reach the same
  decision as for Claude Code with the same file and slice state. In enforce mode it shall deny with
  `{"permission":"deny","user_message","agent_message"}`. In warn mode it shall answer nothing and still record the
  span. It shall give no decision for any other Cursor tool. Claude Code's copy shall step aside for a Cursor call when
  Cursor is installed with its own `gate-edit` hook.
- **REQ-003.** When `asdd boot` receives Cursor's `sessionStart` payload, it shall answer
  `{"additional_context": <summary>}`. For Claude Code, or with no payload, it shall print plain text. Claude Code's copy
  shall answer `{}` for a Cursor call when Cursor is installed with its own boot hook.
- **REQ-004.** The installer shall wire `asdd gate-edit --owner=cursor` on Cursor `preToolUse` with matcher `Write`, and
  `asdd boot --owner=cursor` on `sessionStart`. Neither hook shall be `failClosed`, boot shall exit 0 when `asdd` is
  missing (cmd form on Windows), the wiring shall be idempotent, the project's own entries shall be kept, and uninstall
  shall remove both hooks.
