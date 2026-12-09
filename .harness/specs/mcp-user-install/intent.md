# mcp-user-install — Intent

Source: runtime proposal P-7, decided by the user on 2026-12-08
(`docs/knowledge-base/runtime-proposals/claude-code-layers-v1.md`, section P-7, "Decisión (2026-12-08)").

The kit's chat MCP servers (`spec-drift`, `knowledge`, `qa-studio`) only run from a kit checkout after
`pnpm install && pnpm build` in each `tools/<name>/`. The npm package ships the `spec-drift` and `knowledge`
*sources* (no `dist/`, no dependencies) and nothing of `qa-studio`, so none of them works from the published package,
and projects get an empty MCP projection by design (CLI first, `AGENTS.md` rule 5).

Ship the three servers as self-contained bundles inside the kit package, like the CLI, and add
`asdd mcp install` / `asdd mcp uninstall [--client claude-desktop,claude-code,cursor]`, which copies the bundles to
`~/.asdd/mcp/<version>/` and registers them **at user level** in each client's own config. It is not
`asdd install --mcp`: projects keep their empty MCP projection, and other runtimes keep theirs. `jev-gate` stays out.

At user level a server does not know which project it serves: `spec-drift` already asks the client (`roots/list`);
`knowledge` and `qa-studio` must do the same, with an explicit environment pin still winning.

Constraints (user, 2026-12-08): never write the user's real client configs in tests (fake `HOME`/`APPDATA` only);
the servers need Node >= 24.22.1, so the registered command is an absolute Node of that version or the command fails
clearly; merging never touches other servers; uninstall removes only kit entries.

Mapped files:
- `cli/src/kit/mcp-bundle.mjs` (new) — builds the self-contained bundles into `cli/mcp/dist/<server>/`.
- `cli/src/mcp/install.mjs`, `cli/src/mcp/clients.mjs`, `cli/src/mcp/node.mjs` (new) — `asdd mcp install|uninstall`.
- `cli/src/main.mjs`, `cli/src/harness/commands.mjs` — dispatch and help of the `mcp` control group.
- `cli/registry/contribution-points.json` and its generated copy `.harness/config/contribution-points.json`.
- `cli/test/mcp-bundles.test.mjs`, `cli/test/mcp-install.test.mjs` (new), `cli/test/registry.test.mjs`,
  `cli/test/install.sh` (packaged-install checks), `cli/test/full-pipeline.sh` (`mcp install|uninstall` in its smoke SKIP set:
  they write user-level client config).
- `cli/src/kit/versions.mjs` — keep the generated `cli/mcp/dist/` out of the recorded kit files.
- `package.json` — `files`, `scripts` (`prepack`, `prepublishOnly`, `test`).
- `tools/spec-drift/src/audit/ci-templates.ts` (+ spec) — CI templates found inside the bundle.
- `tools/knowledge/src/**`, `tools/knowledge/test/**` — project root from MCP client roots.
- qa-studio project resolution: none here — `main` 1de8e60 (slice `qa-studio`, ADR-010) already follows client roots;
  this slice only verifies it from the bundle.
- Docs: `cli/mcp/README.md`, `README.md`, `tools/{spec-drift,knowledge,qa-studio}/README.md`,
  `docs/knowledge-base/runtime-proposals/{claude-code-layers-v1.md,README.md,kiro-layers-v1.md}`,
  `docs/architecture/domain-model.md`.
