# runtime-hooks — Design (lite)

## Owner rule (REQ-001…003)

- `cli/src/harness/hook-owner.mjs` (no parser import, like the hooks): `ownerArg(argv)` reads `--owner=<runtime>` /
  `--owner <runtime>`; `OWN_HOOKS = { claude: [gate, verify, gate-edit, boot], cursor: [gate, verify] }` is what the
  installer wires per runtime; `defersToOwner({ root, owner, detected, hook })` is true only when an owner is set, the
  payload's runtime differs from it, that runtime is in `project.json` → `runtimes`, and `OWN_HOOKS[detected]` has
  the hook. Any read error → false (run the hook: fail toward checking, never toward skipping).
- `command-gate.mjs`: `runHook({ owner })` writes the neutral allow for the payload's shape and returns before the
  verdict, the span, and the signal. The owner module loads lazily with a catch, so the vendored copy (no
  `hook-owner.mjs`) runs every call as today. `run(argv)` passes `ownerArg(argv)`.
- `verify-on-stop.mjs`: same check on its detected runtime; a deferred call prints `{}` and exits 0.
- Payload runtime: existing detectors (`gateRuntime`, `hookRuntime`). A Claude-shaped payload that Cursor sends to an
  imported hook is detected as Claude and runs (double run, same verdict): safe; a live fixture decides whether a
  Cursor env signal is needed (coexistence X-1 step 5).
- Installer: hook commands are `asdd <verb> --owner=<rt>`. The upgrade path rewrites a kit gate/verify hook whose
  command lacks `--owner=` onto the target command once. `cli/runtimes/cursor/hooks.json` carries `--owner=cursor`.
- Registry: `gate`, `verify` gain the `owner` string flag (the dispatcher validates parser-free hooks).

## Edit gate (REQ-004…006)

- `cli/src/harness/edit-gate.mjs` reuses `drift-lib.mjs`: editing slices (`in_progress` and phase `implementation`/`qa`
  or an `in_progress` feature), `mappedPaths` (+ exact files of DONE/PARKED slices), `isExempt` with
  `harnessManaged`, vendored-source mapping, and test files (DRIFT-01 maps a test by REQ mention, unknowable before the
  write: allowed here, checked at Stop).
- Path: `tool_input.file_path` (Write/Edit) or `tool_input.notebook_path`, made repo-relative; outside the repo →
  no decision.
- Output (Claude `PreToolUse`): no decision = empty stdout; deny =
  `hookSpecificOutput.permissionDecision: deny` + reason; warn = `systemMessage` + `hookSpecificOutput.additionalContext`
  (no `permissionDecision`, so the user's permission flow still applies).
- Mode: `HARNESS_EDIT_GATE` → `project.json drift.edit_gate` → `warn`; unknown values → `warn`.
- Telemetry/learning lazy and best-effort, after the answer is written: span `process_name: edit-gate`, attributes
  `verdict`, `path`; deny → `writeRaw` signal `edit:out-of-scope`.
- Fail-open on internal error (no decision): an edit gate must not lock the session on a broken harness; DRIFT-01 at
  Stop stays the closed sensor.

## Boot (REQ-007, REQ-008)

- `cli/src/harness/boot.mjs`: steering files with `inclusion: always` (name + `description` frontmatter), registry
  slices not DONE/ABANDONED/PARKED with phase and mode, and for `implementation` slices the first feature not passing
  whose `depends_on` are all passing. Output is truncated at `--budget` characters (default 6000 ≈ 1.5k tokens).
- Claude `SessionStart` hook: `asdd boot --owner=claude`, fail-open wrapper like `observe` (exit 0, no output on
  failure), timeout 10.
- Registry: `boot` (flags `budget`, `owner`), `gate-edit` (flag `owner`, stdin payload).
