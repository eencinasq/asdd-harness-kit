# runtime-hooks — Spec (lite)

## Intent

Three hook-layer gaps from the runtime-layer review, each safe with one runtime installed or seven:

1. **Duplicate hooks (coexistence X-1).** Cursor runs its own hooks and, by default, the ones in
   `.claude/settings.json`. With Claude Code and Cursor both installed, a Cursor stop runs `asdd verify` twice and the
   gate twice (same verdict, double telemetry). Each kit hook names its owner runtime; a hook that another installed
   runtime triggers with its own payload, when that runtime has its own kit hook for the event, steps aside.
2. **Out-of-scope edits found late (Claude P-4).** The command gate covers `Bash` only. An edit outside the active slice
   is found by DRIFT-01 at Stop, after the work. `asdd gate-edit` decides at `PreToolUse(Write|Edit|NotebookEdit)` with
   the DRIFT-01 mapping; adoption starts in `warn`.
3. **Boot depends on the model (Claude P-3).** Nothing injects the kernel and the active slices when a session starts.
   `asdd boot` prints a budgeted summary; a fail-open Claude Code `SessionStart` hook runs it.

Mapped: `cli/src/harness/hook-owner.mjs` (new), `cli/src/harness/command-gate.mjs`,
`tools/jev-gate/src/harness/command-gate.mjs` and `tools/jev-gate/src/harness/hook-owner.mjs` (vendored copies), `cli/src/harness/verify-on-stop.mjs`,
`cli/src/harness/edit-gate.mjs` (new), `cli/src/harness/boot.mjs` (new), `cli/registry/contribution-points.json`,
`.harness/config/contribution-points.json` (`asdd kit self` copy), `cli/src/main.mjs`,
`cli/src/install/runtimes.mjs`, `cli/src/install/phases.mjs`, `cli/src/uninstall.mjs`, `cli/runtimes/cursor/hooks.json`,
`cli/runtimes/claude/README.md`, `.claude/settings.json` and `.cursor/hooks.json` (this repo's own, rewritten by the
installer), `cli/test/runtime-hooks.test.mjs` (new), `cli/test/registry.test.mjs` (command count), `cli/test/full-pipeline.sh` (smoke runs), `cli/test/install.sh`, `package.json` (test list),
`cli/scaffold/config/project.schema.json` and `.harness/config/project.schema.json` (`drift.edit_gate`)

## Requirements

- **REQ-001.** The installer shall pass the owner runtime to every kit hook it writes: `--owner=claude` in
  `.claude/settings.json`, `--owner=cursor` in `.cursor/hooks.json`; a re-install shall add the owner to an existing
  kit hook that has none, once.
- **REQ-002.** When a kit hook with an owner receives a payload of another runtime, and that runtime is listed in
  `.harness/config/project.json` → `runtimes` with its own kit hook for the same command, the hook shall answer neutrally
  (gate: allow in the payload's shape; verify: no block) and record no span and no signal.
- **REQ-003.** When the runtime that sent the payload has no kit hook of its own for the command (for example, Cursor in a
  project installed only for Claude Code), the hook shall run as it does today; the gate verdict shall stay identical for
  every payload shape.
- **REQ-004.** `asdd gate-edit` shall read a `PreToolUse` payload and, when no slice is editing, or the file is
  harness-managed or exempt, or the file is mapped by an editing slice the way DRIFT-01 maps it, answer with no
  decision (the runtime's own permission flow applies).
- **REQ-005.** When the file is not mapped, `asdd gate-edit` shall, in `enforce` mode, deny the edit with a reason that
  names the editing slices and where to map the file; in `warn` mode (the default) allow it with that message as a
  warning; in `off` mode answer with no decision. The mode comes from `HARNESS_EDIT_GATE`, else
  `.harness/config/project.json` → `drift.edit_gate`, else `warn`.
- **REQ-006.** The installer shall wire `asdd gate-edit --owner=claude` as a Claude Code `PreToolUse` hook with matcher
  `Write|Edit|NotebookEdit`; a deny or warning shall leave a telemetry span, and a deny a learning signal.
- **REQ-007.** `asdd boot` shall print the always-loaded steering files (name and description), each non-closed slice
  with its phase and mode, and the next ready feature of each slice in `implementation`, within a budget
  (`--budget`, default 6000 characters).
- **REQ-008.** The installer shall wire `asdd boot --owner=claude` as a fail-open Claude Code `SessionStart` hook: when
  `asdd` is missing or fails, it exits 0 with no output.
