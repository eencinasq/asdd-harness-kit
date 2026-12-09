# client-ci-seeds — Spec (lite)

## Intent

Every install copies four CI files into the project's `.harness/examples/`: the merge gate for GitHub and GitLab, the
scheduled audit workflow and a CODEOWNERS example. They are kit templates, not harness state. They clutter every
project, they are refreshed on each install, and nothing reads them. A project that wants one of them should ask the
`asdd` CLI to write it where it belongs, under `.github/` (or `.gitlab-ci.yml`).

This supersedes the "templates in `.harness/examples/`" part of ci-merge-gate REQ-002. The rest of REQ-002 still holds:
without `--ci` nothing is written under `.github/` and no `.gitlab-ci.yml`, and a bad `--ci` fails before any write.

Three more kit files under the project's `.harness/config/` are kit-internal and leave too (Tech Lead, 2026-12-09):
the contribution-point registry, the version stamp `versions.json` (its data is already in `installed-versions.json`)
and the kit's skill-profile waivers. The CLI reads its own copies from the package. The kit repo keeps them as self
copies.

`.agents/mcp/` is installed only when the project needs it (Tech Lead, 2026-12-09). Since mcp-user-install the kit's
servers are registered per user, so a project got an empty `mcp.json` seed linked into every runtime, launchers nothing
uses, the projection script and the kit's MCP README. Now the project writes `.agents/mcp/mcp.json` when it has
servers of its own, and `asdd install` links and projects it; the script runs from the kit.

The artifact templates (`.harness/steering/templates/`) leave every project too, the kit repo included (Tech Lead,
2026-12-09). They ship with the CLI; `asdd template` lists, prints or writes one, and a project's own copy at
`.harness/steering/templates/<file>` wins, so a team can still customize one.

Not in this slice: the schemas, `models.json`, `steering.registry.json` and the folder READMEs.

Mapped:
- Registry: `cli/registry/contribution-points.json` (the four `files` rows, `retired.kit_paths`, the `--ci-extras`
  flag) and its installed copy `.harness/config/contribution-points.json`
- Templates: `.github/CODEOWNERS.harness.example` → `cli/templates/ci/CODEOWNERS.harness`,
  `.github/workflows/harness-audit.yml.example` → `cli/templates/ci/harness-audit.github.yml`, `package.json` (`files`)
- Installer: `cli/src/install/options.mjs`, `cli/src/install/index.mjs`, `cli/src/install/phases.mjs`,
  `cli/src/install/runtimes.mjs`, `cli/src/doctor.mjs`, `cli/mcp/sync-runtime-mcp.cjs` and its self copy
  `.agents/mcp/sync-runtime-mcp.cjs`
- Readers: `cli/src/harness/check-skill-profile.mjs`, `cli/src/harness/check-skill-fleet.mjs`,
  `cli/src/harness/sync-state.mjs` and its vendored copies `tools/{jev-gate,knowledge,spec-drift}/src/harness/sync-state.mjs`,
  `cli/src/kit/versions.mjs`
- Tests: `cli/test/install.sh`, `cli/test/registry.test.mjs`, `cli/test/runtime-codex.test.mjs`,
  `cli/test/install-lifecycle.test.mjs`
- Self copies kept: `.harness/config/{contribution-points,versions,skill-profile-waivers}.json`; removed:
  `.harness/steering/templates/`
- Docs: `README.md`, `cli/README.md`, `cli/runtimes/README.md`, `cli/mcp/README.md` and its self copy
  `.agents/mcp/README.md`, `docs/PLAYBOOK.md`, `cli/steering/spec-drift.md` and its copy
  `.harness/steering/spec-drift.md`, `.harness/steering/structure.md`
- Generated: `cli/versions.json`, `.harness/config/versions.json`, `.harness/config/installed-versions.json`,
  `.harness/config/project.json`

## Requirements

### REQ-001: No CI copies under `.harness/`

- WHEN `asdd install` runs without `--ci` and `--ci-extras`, the installer SHALL write no `.harness/examples/`, nothing
  under `.github/` and no `.gitlab-ci.yml`.
- WHEN a project upgrades and its `.harness/examples/` holds only files the kit installed, the installer SHALL remove it;
  a file the kit cannot prove it wrote stays, with a warning.
- The npm package SHALL ship the CI templates only under `cli/templates/ci/` and nothing under `.github/`.

AC-001: a plain install has no `.harness/examples`, no `.github` and no `.gitlab-ci.yml`; an upgrade removes a
kit-managed `.harness/examples/`; the registry has no `.harness/examples/` row and retires the path; `npm pack` lists
both new templates and no `.github/` file.

### REQ-002: `--ci-extras audit,codeowners`

- WHEN `asdd install` runs with `--ci-extras audit`, the installer SHALL write `.github/workflows/harness-audit.yml` from
  `cli/templates/ci/harness-audit.github.yml` when the file is missing.
- WHEN it runs with `--ci-extras codeowners`, the installer SHALL write `.github/CODEOWNERS` from
  `cli/templates/ci/CODEOWNERS.harness` when the file is missing.
- Each file SHALL be recorded as a project seed, never as a kit file, and never overwritten, not even with `--force`.
- IF the file exists, THEN the installer SHALL leave it unchanged and warn with the path of the kit template.
- IF a name is not `audit` or `codeowners`, THEN the installer SHALL fail before any write with
  `unknown --ci-extras: <names> (expected audit, codeowners)`.

AC-002: `--ci-extras=audit,codeowners` writes both files equal to the templates and records them in `seeded_files`
only; an existing CODEOWNERS is unchanged and the output names `cli/templates/ci/CODEOWNERS.harness`;
`--ci-extras=audit,jenkins` exits non-zero and the target stays empty; with `--ci gitlab` and an existing
`.gitlab-ci.yml`, the warning names `cli/templates/ci/harness-gates.gitlab-ci.yml`.

### REQ-003: Kit-internal config stays in the package

- WHEN `asdd install` writes a project, the installer SHALL NOT write `.harness/config/contribution-points.json`,
  `.harness/config/versions.json` or `.harness/config/skill-profile-waivers.json`.
- WHEN a project upgrades and those files are ones the kit installed, the installer SHALL remove them.
- WHEN a project has no copy, `asdd sync` SHALL read the vocabulary from the CLI's own registry and the skill-profile
  checks SHALL read the waivers shipped with the CLI.
- WHEN the kit repo installs itself (`asdd kit self`), the installer SHALL keep the three files as self copies.

AC-003: a plain install has none of the three files; an upgrade removes kit-managed copies, then `asdd sync` passes and
both `loadWaivers` read the package list; `kit self --check` and `kit versions --check` exit 0 in the kit repo.

### REQ-004: Project MCP files only on demand

- WHEN `asdd install` writes a project, the installer SHALL NOT write `.agents/mcp/bin/`,
  `.agents/mcp/sync-runtime-mcp.cjs`, `.agents/mcp/README.md` or an empty `.agents/mcp/mcp.json`.
- WHILE `.agents/mcp/mcp.json` declares no server, the installer SHALL create no runtime MCP link (`.cursor/mcp.json`,
  `.mcp.json`, Kimi, Junie, Devin, Kiro), no OpenCode or Codex projection, no `mcp` key in `opencode.json` and no
  `.codex/config.toml` for MCP.
- WHEN `.agents/mcp/mcp.json` declares at least one server, the installer SHALL link it into each runtime and project
  it for OpenCode and Codex, running `cli/mcp/sync-runtime-mcp.cjs` from the kit against the project.
- WHEN a project upgrades, the installer SHALL remove the empty seed, the kit's links to it, the projections, an empty
  `mcp` key and the marked Codex block, and the retired helper files the kit installed; a project's own MCP file stays.
- `--force-mcp` SHALL remove `.agents/mcp/mcp.json`.

AC-004: a plain install (and one with all eight runtimes) has none of those paths; the runtime matrix with one
project server links and projects it; an upgrade from an older layout removes the seed, links, projections, helper
files and empty folders and keeps a project-owned `.devin/mcp_config.json`; the Codex tests pass with and without a
project server; uninstall keeps the project's `mcp.json`.

### REQ-005: Artifact templates served by the CLI

- WHEN `asdd install` or `asdd kit self` writes a project, the installer SHALL NOT write `.harness/steering/templates/`.
- WHEN `asdd template` runs without a name, it SHALL list every template; with a name (extension optional) it SHALL
  print the template; with `--out <path>` it SHALL write it to that path when the path does not exist, and exit 1
  without writing otherwise; an unknown name SHALL exit 2 naming the known templates.
- WHERE the project has `.harness/steering/templates/<file>`, `asdd template` and `asdd learn --propose` SHALL use it
  instead of the CLI's copy.
- WHEN a project upgrades, the installer SHALL remove each template the kit wrote that is unchanged, keep an edited or
  added one with a warning, and remove the folder when nothing is kept.
- Agents, skills and steering SHALL name `asdd template`, never the `.harness/steering/templates/` path.

AC-005: a plain install has no `.harness/steering/templates`; `asdd template steering-proposal` prints the template in
the project; the upgrade keeps exactly the edited and the added template and `asdd template intent` prints the edited
one; `cli/test/template.test.mjs` passes; no shipped agent, skill or steering file names the old path.
