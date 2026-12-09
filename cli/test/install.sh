#!/usr/bin/env bash
# Smoke test for `asdd install` (no network).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
asdd() { node "$ROOT/cli/bin/asdd.mjs" "$@"; }
# Projects get no copy of the CLI: their hooks run the asdd package through a resolver (devDependency, else global).
export EXPECT_GATE="$(node --input-type=module -e "import { projectAsdd } from '$ROOT/cli/src/install/phases.mjs'; process.stdout.write(projectAsdd('gate --owner=cursor'))")"
export EXPECT_VERIFY="$(node --input-type=module -e "import { projectAsdd } from '$ROOT/cli/src/install/phases.mjs'; process.stdout.write(projectAsdd('verify --owner=cursor'))")"
# telemetry-emitters REQ-025 (design §12.2): the Claude load hook is fail-open; it never exits 2 like the gate resolver.
export EXPECT_CLAUDE_GATE="$(node --input-type=module -e "import { claudeHook, projectAsdd } from '$ROOT/cli/src/install/phases.mjs'; process.stdout.write(claudeHook(projectAsdd('gate --owner=claude')))")"
export EXPECT_CLAUDE_VERIFY="$(node --input-type=module -e "import { claudeHook, projectAsdd } from '$ROOT/cli/src/install/phases.mjs'; process.stdout.write(claudeHook(projectAsdd('verify --owner=claude')))")"
export EXPECT_OBSERVE_CLAUDE="$(node --input-type=module -e "import { claudeHook, observeCommand } from '$ROOT/cli/src/install/phases.mjs'; process.stdout.write(claudeHook(observeCommand({ self: false }, 'claude'), 0))")"
TEL_IGNORES=(.harness/state/telemetry/spans.jsonl .harness/state/telemetry/slices/)
# REQ-025: each telemetry gitignore line is in the project's .gitignore exactly once.
assert_tel_ignores_once() {
  local n
  for line in "${TEL_IGNORES[@]}"; do
    n="$(grep -cxF "$line" "$1/.gitignore" || true)"
    [[ "$n" == 1 ]] || { echo "$1/.gitignore has $line $n times (expected once)" >&2; exit 1; }
  done
}
# REQ-025 / D-3: the Claude PostToolUse load hook is wired once (matcher Read|Skill, timeout 10, no failClosed).
assert_claude_observe() {
  node -e '
    const s = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
    const entries = (s.hooks?.PostToolUse ?? []).filter((e) => (e.hooks ?? []).some((h) => / observe\b/.test(h.command ?? "")));
    if (entries.length !== 1) throw new Error(`expected one PostToolUse observe entry, got ${JSON.stringify(s.hooks?.PostToolUse)}`);
    const [e] = entries;
    const h = e.hooks.find((x) => / observe\b/.test(x.command));
    if (e.matcher !== "Read|Skill") throw new Error(`observe matcher ${e.matcher}`);
    if (h.command !== process.env.EXPECT_OBSERVE_CLAUDE) throw new Error(`observe command ${h.command}`);
    if (h.type !== "command" || h.timeout !== 10 || "failClosed" in h || "failClosed" in e) throw new Error(`observe entry ${JSON.stringify(e)}`);
  ' "$1"
}
# D-3 = hookless (2026-11-17): no Cursor load hook anywhere; hookless runtimes get none either.
assert_no_cursor_observe() {
  [[ -e "$1" ]] || return 0
  if grep -qE 'beforeReadFile| observe ' "$1"; then echo "$1 wires a Cursor observe hook (D-3 = hookless)" >&2; exit 1; fi
}
# True when a hooks JSON file runs exactly this command somewhere.
hook_has() { node -e 'const f=(v)=>Array.isArray(v)?v.some(f):v&&typeof v==="object"?Object.values(v).some(f):v===process.argv[2]; process.exit(f(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")))?0:1)' "$1" "$2"; }
TMP="$(mktemp -d "${TMPDIR:-/tmp}/asdd-install-test.XXXXXX")"
# Nested junk file fixture: must never be copied into the target
DSSTORE_FIXTURE="$ROOT/cli/skills/shape-up/.DS_Store"
touch "$DSSTORE_FIXTURE"
trap 'rm -rf "$TMP" "${RTMP:-}" "${MTMP:-}"; rm -f "$DSSTORE_FIXTURE"' EXIT

mkdir -p "$TMP/existing-app"
echo '# my product' >"$TMP/existing-app/README.md"
# Pretend project already has a filled binding that must be kept
mkdir -p "$TMP/existing-app/.harness/steering"
printf -- '---\ninclusion: auto\ntags:\n  - discovery\nclassification: binding\n---\n\n# KEEP ME\n' >"$TMP/existing-app/.harness/steering/product.md"
# Simulate an upgrade from a kit that still shipped Scrum-era files
mkdir -p "$TMP/existing-app/.agents/skills/product-delivery/agents" "$TMP/existing-app/.agents/skills/user-story-decomposition"
echo '# Sprint Planning Agent' >"$TMP/existing-app/.agents/skills/product-delivery/agents/sprint-planning.md"
echo '---' >"$TMP/existing-app/.agents/skills/user-story-decomposition/SKILL.md"
mkdir -p "$TMP/existing-app/.agents/skills/open-code-review" && printf -- '---\nname: open-code-review\n---\n' >"$TMP/existing-app/.agents/skills/open-code-review/SKILL.md"
mkdir -p "$TMP/existing-app/scripts" && echo '// old kit copy' >"$TMP/existing-app/scripts/migrate-v2-v3.mjs"
# Prior install tracked those scrum-era files as kit-managed (the collision guard reads this manifest)
mkdir -p "$TMP/existing-app/.harness/config"
cat >"$TMP/existing-app/.harness/config/installed-versions.json" <<'EOF'
{"kit_version":"3.0.0","artifacts":{},"managed_files":[".agents/skills/product-delivery/agents/sprint-planning.md",".agents/skills/user-story-decomposition/SKILL.md",".agents/skills/open-code-review/SKILL.md","scripts/migrate-v2-v3.mjs",".agents/mcp/spec-drift-auditor.mjs",".agents/mcp/knowledge-server.mjs",".agents/mcp/ui/drift-dashboard.html",".agents/mcp/bin/codegraph-mcp.cjs",".harness/steering/codegraph.md",".harness/scripts/check-invariants.mjs",".harness/scripts/validators/features.mjs",".harness/scripts/jev-command-gate.mjs",".harness/scripts/knowledge-store-kuzu.mjs",".harness/scripts/drift-lib.mjs",".harness/cli/bin/asdd.mjs",".agents/modules/loader/enable.md","scripts/enable-module.sh"]}
EOF
# Consumer-authored skill at a NON-colliding name — must survive the whole install
# (conforming: the profile linter also gates non-waived consumer bundles)
mkdir -p "$TMP/existing-app/.agents/skills/local-notes"
cat >"$TMP/existing-app/.agents/skills/local-notes/SKILL.md" <<'EOF'
---
name: local-notes
description: >-
  Local helper for this project. Use when running the local helper flow.
  Do NOT use for anything else.
---
# My Local Skill

Overview: operational boundary — writes nothing.

### Step 1 [C1·Remember×Factual] — Read
Action: read. Target: input. IA: read done.

## Verification
Manual check.

## Escalation Gate
Context: failure. Options: listed. Recommendation: pick. Decision Needed: human.

## Handoff & Convergence
None (terminal).
EOF
# A pre-CLI install kept the harness in .harness/scripts/: the kit's files go, a project's own script stays.
# The kit's copies go only because the prior install's manifest proves them (managed_files below).
mkdir -p "$TMP/existing-app/.harness/scripts/validators"
echo '// old kit copy' >"$TMP/existing-app/.harness/scripts/check-invariants.mjs"
echo '// old kit copy' >"$TMP/existing-app/.harness/scripts/validators/features.mjs"
echo '// old kit copy' >"$TMP/existing-app/.harness/scripts/jev-command-gate.mjs"
echo '// old kit copy' >"$TMP/existing-app/.harness/scripts/knowledge-store-kuzu.mjs"
echo '// old kit copy' >"$TMP/existing-app/.harness/scripts/drift-lib.mjs"
echo '// ours' >"$TMP/existing-app/.harness/scripts/team-report.mjs"
# Older kits copied the CLI into .harness/cli/ (provably the kit's: every file managed below), and ran a
# retired module loader (.agents/modules, scripts/enable-module.sh — both managed below)
mkdir -p "$TMP/existing-app/.harness/cli/bin" "$TMP/existing-app/.agents/modules/loader" "$TMP/existing-app/scripts"
echo '// old kit copy' >"$TMP/existing-app/.harness/cli/bin/asdd.mjs"
echo 'x' >"$TMP/existing-app/.agents/modules/loader/enable.md"
echo '#!/bin/sh' >"$TMP/existing-app/scripts/enable-module.sh"
# Older kits installed sqlite-vec into .harness/: it goes on upgrade
mkdir -p "$TMP/existing-app/.harness/node_modules/sqlite-vec"
printf '{"name":"asdd-harness-deps","private":true,"dependencies":{"sqlite-vec":"0.1.10-alpha.4"}}\n' >"$TMP/existing-app/.harness/package.json"
printf '{}\n' >"$TMP/existing-app/.harness/package-lock.json"
printf '.harness/node_modules\n' >>"$TMP/existing-app/.gitignore"
# The bash installer older kits copied into projects is replaced by the CLI
printf '#!/usr/bin/env bash\n# Install / upgrade asdd-harness-kit into an existing project.\n' >"$TMP/existing-app/scripts/install-into.sh"

echo "== cli =="
asdd --version | grep -qxF "$(node -p "require('$ROOT/package.json').version")"
asdd help | grep -q 'asdd install <dir>'
if asdd no-such-command 2>/dev/null; then echo "unknown command accepted" >&2; exit 1; fi

echo "== help contains new flags =="
asdd install --help | grep -q -- '--interactive'
asdd install --help | grep -q -- '--no-interactive'
asdd install --help | grep -q -- '--ci <provider>'

echo "== --no-interactive without target fails =="
if asdd install --no-interactive 2>/dev/null; then
  echo "expected failure for --no-interactive without target" >&2
  exit 1
fi

echo "== dry-run =="
asdd install "$TMP/existing-app" --dry-run --modules=http-api --runtime=cursor >/tmp/asdd-install-dry.log
head -20 /tmp/asdd-install-dry.log

echo "== install =="
asdd install "$TMP/existing-app" --modules=http-api --runtime=cursor,opencode,kimi,junie,devin,kiro --skip-deps

# binding preserved
grep -q 'KEEP ME' "$TMP/existing-app/.harness/steering/product.md"
# core present
test -f "$TMP/existing-app/.agents/agents/asdd-discovery-agent.md"
test -f "$TMP/existing-app/.agents/skills/api-and-interface-design/SKILL.md"
test -f "$TMP/existing-app/.agents/skills/shape-up/SKILL.md"
test -f "$TMP/existing-app/.agents/skills/shape-up/references/methodology.md"
test -f "$TMP/existing-app/.agents/skills/shape-up/references/conversions.md"
test -f "$TMP/existing-app/.agents/skills/product-delivery/references/shape-up-input.md"
test -f "$TMP/existing-app/.agents/skills/product-delivery/references/asdd-harness-handoff.md"
test -f "$TMP/existing-app/.agents/skills/product-delivery/contracts/scope-map.schema.yaml"
test -f "$TMP/existing-app/.agents/skills/product-delivery/examples/end-to-end-example.md"
# Retired Scrum-era kit files are removed on upgrade
test ! -e "$TMP/existing-app/.agents/skills/product-delivery/agents"
test ! -e "$TMP/existing-app/.agents/skills/user-story-decomposition"
test ! -e "$TMP/existing-app/.agents/skills/capability-prioritization"
test ! -e "$TMP/existing-app/.agents/skills/open-code-review"  # the open-code-review skill is retired
# Consumer-authored skill at a non-colliding name survives untouched
grep -q 'My Local Skill' "$TMP/existing-app/.agents/skills/local-notes/SKILL.md"
if grep -q 'open-code-review' "$TMP/existing-app/.harness/steering/skills.md"; then echo "skills index still lists open-code-review" >&2; exit 1; fi

# project.json derives name from directory
grep -q '"project_id": "existing-app"' "$TMP/existing-app/.harness/config/project.json"
# harness/kit version tracks package.json, never a hardcoded value
KIT_VER="$(node -e "process.stdout.write(require('$ROOT/package.json').version)")"
grep -q "\"harness_version\": \"$KIT_VER\"" "$TMP/existing-app/.harness/config/project.json"
grep -q "\"version\": \"$KIT_VER\"" "$TMP/existing-app/.harness/config/project.json"
# Jev is not part of the harness or the ASDD pipeline (only the kit's jev-gate MCP server, for chat): no install has it
assert_no_jev() {
  local app="$1"
  for f in .harness/cli/src/harness/jev-client.mjs .harness/cli/src/harness/jev-gates.mjs .harness/cli/dist/harness/jev-client.mjs .harness/cli/dist/harness/jev-gates.mjs tools/jev-gate .agents/mcp/jev-gate-server.mjs .harness/steering/jev.md; do
    if [[ -e "$app/$f" ]]; then echo "Jev file in a project: $f" >&2; exit 1; fi
  done
  node -e '
    const [projectPath, mcpPath] = process.argv.slice(1);
    const project = require(projectPath);
    const mcp = require("fs").existsSync(mcpPath) ? require(mcpPath) : {};
    if (project.capabilities && "jev" in project.capabilities) throw new Error("capabilities.jev in a project");
    if (project.modules && "jev" in project.modules) throw new Error("modules.jev in a project");
    if ("jev-gate" in (mcp.mcpServers ?? {})) throw new Error("jev-gate MCP entry in a project");
  ' "$app/.harness/config/project.json" "$app/.agents/mcp/mcp.json"
  if (cd "$app" && asdd jev status >/dev/null 2>&1); then echo "asdd jev still runs" >&2; exit 1; fi
}
assert_no_jev "$TMP/existing-app"
(cd "$TMP/existing-app" && asdd check-config >/dev/null && asdd check >/dev/null)
if grep -rlE "from ['\"][^'\"]*jev-(client|gates)\.mjs['\"]|import\(['\"][^'\"]*jev-(client|gates)\.mjs" --include='*.mjs' "$TMP/existing-app/.harness" "$TMP/existing-app/.agents"; then
  echo "a default install imports Jev code" >&2; exit 1
fi
# The Shape Up and Product Delivery gates are decided by a human, recorded with decided_by (no Jev)
for skill in shape-up product-delivery; do
  if grep -qi 'jev' "$TMP/existing-app/.agents/skills/$skill/SKILL.md"; then echo "$skill skill still mentions Jev" >&2; exit 1; fi
  for phrase in 'decided_by'; do
    grep -q "$phrase" "$TMP/existing-app/.agents/skills/$skill/SKILL.md" || { echo "$skill skill misses: $phrase" >&2; exit 1; }
  done
done
# jev-module REQ-012: core guidance points to the command-gate CLI (the MCP README ships in the package, not in projects)
grep -q 'asdd gate' "$ROOT/cli/mcp/README.md"
# Knowledge index (vector/graph-lite projection of specs + state)
# tools/* MCP servers stay in the kit; projects get the CLI + an empty mcp.json seed
test ! -e "$TMP/existing-app/tools/knowledge"
test ! -e "$TMP/existing-app/tools/spec-drift"
test ! -e "$TMP/existing-app/tools/jev-gate"
test ! -e "$TMP/existing-app/tools/qa-studio"  # qa-studio REQ-007 c4: QA Studio stays in the kit
test ! -e "$TMP/existing-app/.agents/mcp/knowledge-server.mjs"
# client-ci-seeds REQ-004: no project MCP servers, so no seed, launchers, script or README (a module's adapters may stay)
for f in mcp.json bin sync-runtime-mcp.cjs README.md mcp.opencode.json mcp.codex.toml; do test ! -e "$TMP/existing-app/.agents/mcp/$f"; done
# Spec drift sensor lives in the project CLI (REQ-029); the Nest MCP App stays in the kit
test ! -e "$TMP/existing-app/tools/drift-dashboard"
test ! -e "$TMP/existing-app/.agents/mcp/spec-drift-auditor.mjs"
test -f "$TMP/existing-app/.harness/audits/README.md"
# client-ci-seeds REQ-001 (supersedes ci-merge-gate REQ-002's examples): without --ci / --ci-extras no CI file is
# written anywhere: no .harness/examples/, no .github/, no .gitlab-ci.yml
test ! -e "$TMP/existing-app/.harness/examples"
# client-ci-seeds REQ-003: the CLI reads its own registry, version stamp and skill waivers; projects get no copy
for f in contribution-points.json versions.json skill-profile-waivers.json; do test ! -e "$TMP/existing-app/.harness/config/$f"; done
test ! -e "$TMP/existing-app/.github"
test ! -e "$TMP/existing-app/.gitlab-ci.yml"
test -f "$TMP/existing-app/.agents/skills/codebase-audit/SKILL.md"
(cd "$TMP/existing-app" && asdd audit --no-write >/dev/null)
(cd "$TMP/existing-app" && asdd learn >/dev/null)
test -f "$TMP/existing-app/.harness/state/learning/patterns.json"
# client-ci-seeds REQ-005: the templates ship with the CLI; asdd template serves them in the project
test ! -e "$TMP/existing-app/.harness/steering/templates"
grep -q '{{pattern}}' <<<"$(cd "$TMP/existing-app" && asdd template steering-proposal)"
# The kit's own domain model never ships; projects get the stub (kit-hygiene REQ-011, AC-008)
cmp -s "$ROOT/cli/templates/docs/domain-model.md" "$TMP/existing-app/docs/architecture/domain-model.md"
# The kit's own failure and dissent logs (its slice history) never ship; projects get empty logs
cmp -s "$ROOT/cli/templates/docs/agent-failure-log.md" "$TMP/existing-app/docs/agent-failure-log.md"
cmp -s "$ROOT/cli/templates/docs/dissent-log.md" "$TMP/existing-app/docs/dissent-log.md"
# No lock or progress scaffolding (kit-hygiene REQ-012, AC-008)
test ! -e "$TMP/existing-app/.harness/state/locks"
test ! -e "$TMP/existing-app/.harness/progress"
node -e 'const p = require(process.argv[1]).paths; if ("locks" in p || "progress" in p) throw new Error("project.json declares paths.locks or paths.progress");' "$TMP/existing-app/.harness/config/project.json"
# Shipped guidance (kit-hygiene REQ-001/002 stale, REQ-006/007 cutoffs, REQ-010/013 budget) is checked where it lands: the installed project
asdd kit guidance --only stale "$TMP/existing-app"
asdd kit guidance --only cutoffs "$TMP/existing-app"
asdd kit guidance --only budget "$TMP/existing-app"
asdd kit guidance --only asserts "$ROOT"
# Kit development artifacts never reach a project: not by the installer, not by the npm package
if grep -rqs 'Project binding for the kit itself' "$TMP/existing-app/.harness" "$TMP/existing-app/docs"; then
  echo "kit-only binding text leaked into the installed project" >&2; exit 1
fi
test -z "$(find "$TMP/existing-app/.harness/specs" "$TMP/existing-app/.harness/state/archive" -mindepth 1 -not -name README.md 2>/dev/null)"
test ! -e "$TMP/existing-app/docs/knowledge-base/steering-proposals"
# jev-module REQ-010: this slice's own artifacts never land in a project (the loop below covers every kit slice)
test ! -e "$TMP/existing-app/.harness/specs/jev-module"
test ! -e "$TMP/existing-app/.harness/features/jev-module.features.json"
for kit_slice in "$ROOT"/.harness/specs/*/ "$ROOT"/.harness/state/archive/*/; do
  [[ -d "$kit_slice" ]] || continue
  name="$(basename "$kit_slice")"
  test ! -e "$TMP/existing-app/.harness/specs/$name"
  test ! -e "$TMP/existing-app/.harness/state/slices/$name"
  test ! -e "$TMP/existing-app/.harness/features/$name.features.json"
done
# --ignore-scripts: prepack (npm run build) prints to stdout, which would land before the JSON
(cd "$ROOT" && npm pack --dry-run --json --ignore-scripts 2>/dev/null) | node -e '
  const files = JSON.parse(require("fs").readFileSync(0, "utf8"))[0].files.map((f) => f.path);
  const kitOnly = /^docs\/(architecture\/domain-model|agent-failure-log|dissent-log)\.md$|^\.harness\/(specs|state\/slices|state\/archive|state\/learning)\/.+\/|^\.harness\/state\/archive\/.+\.json$|^\.harness\/features\/.+\.features\.json$|^\.harness\/state\/registry\.json$|^\.harness\/config\/project\.json$|^\.harness\/audits\/.+\.json$|^docs\/knowledge-base\/steering-proposals\/|^\.harness\/steering\/(product|structure|tech|design-system|domain-layer\.project|quality-gates\.project)\.md$/;
  const leaked = files.filter((f) => kitOnly.test(f));
  if (leaked.length) throw new Error(`npm package ships kit-only files: ${leaked.join(", ")}`);
  // telemetry-emitters REQ-024: no span stream and no rollup in the package
  const data = files.filter((f) => /spans\.jsonl$|profiling\.json$|(^|\/)telemetry\/slices\//.test(f));
  if (data.length) throw new Error(`npm package ships telemetry data: ${data.join(", ")}`);
  for (const f of ["cli/templates/bindings/product.md", "cli/templates/ci/harness-gates.github.yml", "cli/templates/ci/harness-gates.gitlab-ci.yml", "cli/templates/ci/harness-audit.github.yml", "cli/templates/ci/CODEOWNERS.harness", "cli/bin/asdd.mjs", "cli/scaffold/specs/README.md", "cli/steering/session-loop.md", "cli/versions.json", "cli/scaffold/state/telemetry/telemetry.schema.json", "cli/scaffold/state/telemetry/README.md"])
    if (!files.includes(f)) throw new Error(`npm package misses ${f}`);
  // Everything a project receives ships inside cli/; the kit .harness/ (its slices, state, bindings) never ships.
  // Jev is only the jev-gate MCP server in the kit repo (clone it to use Jev): never in the package
  // client-ci-seeds REQ-001: the CI templates ship only under cli/templates/ci/, never as .github/ examples
  if (files.some((f) => f.startsWith(".github/"))) throw new Error("npm package ships .github/ files");
  const dev = files.filter((f) => f.startsWith("cli/test/") || f.startsWith("scripts/") || f.startsWith(".harness/") || /jev/i.test(f));
  if (dev.length) throw new Error(`npm package ships kit tests or retired scripts: ${dev.join(", ")}`);
  // qa-studio REQ-007 c4: QA Studio is a kit tool; the package ships no tools/qa-studio/ path
  const qa = files.filter((f) => f.startsWith("tools/qa-studio/"));
  if (qa.length) throw new Error(`npm package ships tools/qa-studio: ${qa.join(", ")}`);
  // mcp-user-install REQ-002 AC1: no server sources (tools/**); the self-contained bundles ship under cli/mcp/dist/
  const tools = files.filter((f) => f.startsWith("tools/"));
  if (tools.length) throw new Error(`npm package ships tools/ sources: ${tools.slice(0, 5).join(", ")}`);
  if (require("fs").existsSync(process.argv[1] + "/cli/mcp/dist/qa-studio/bin/qa-studio.mjs"))
    for (const s of ["spec-drift", "knowledge", "qa-studio"])
      if (!files.includes(`cli/mcp/dist/${s}/bin/${s}.mjs`)) throw new Error(`npm package misses the ${s} MCP bundle`);
' "$ROOT"
# The CLI as people install it (once per machine): npm pack, then a global install, then asdd install in a repository.
# Installs from the kit checkout never notice a file the package forgot; this does.
PKG_DIR="$TMP/pack" && mkdir -p "$PKG_DIR/prefix" "$PKG_DIR/app"
(cd "$ROOT" && npm pack --pack-destination "$PKG_DIR" >"$PKG_DIR/pack.log" 2>&1) || { echo "npm pack failed (root dev dependencies installed? run npm ci):" >&2; tail -20 "$PKG_DIR/pack.log" >&2; exit 1; }
npm i -g --prefix "$PKG_DIR/prefix" "$PKG_DIR"/asdd-harness-kit-*.tgz >"$PKG_DIR/install.log" 2>&1 || { echo "global install of the packed tarball failed:" >&2; tail -20 "$PKG_DIR/install.log" >&2; exit 1; }
(cd "$PKG_DIR/app" && git init -q && env PATH="$PKG_DIR/prefix/bin:$PATH" asdd install . --runtime=cursor,claude --modules=all --no-interactive >/dev/null 2>&1)
# agents-spec REQ-004: an auditor gets no Edit and no Agent on Claude Code; the orchestrator gets Agent
grep -qx 'tools: Read, Grep, Glob, Bash, Write' "$PKG_DIR/app/.claude/agents/asdd-validation-agent.md"
grep -qx 'tools: Read, Grep, Glob, Bash, Write, Edit, Agent' "$PKG_DIR/app/.claude/agents/asdd-implementation-agent.md"
grep -qx 'disallowedTools: Agent' "$PKG_DIR/app/.claude/agents/asdd-e2e-tester.md"
grep -qx 'maxTurns: 40' "$PKG_DIR/app/.claude/agents/asdd-validation-agent.md"
test ! -e "$PKG_DIR/app/.harness/cli"
# mcp-user-install REQ-003/REQ-006: the packaged asdd registers its own bundles at user level (fake HOME only), when
# the package carries them (prepack built them: the tools are built here) and a Node >= 24.22.1 exists on this machine.
PKG_KIT="$(find "$PKG_DIR/prefix" -path '*/asdd-harness-kit/cli/mcp/dist' -type d | head -1)"
NODE24="$(ls -d "${NVM_DIR:-$HOME/.nvm}"/versions/node/v2[4-9].*/bin/node 2>/dev/null | tail -1)"
if [[ -n "$PKG_KIT" && -f "$PKG_KIT/qa-studio/bin/qa-studio.mjs" && -n "$NODE24" ]]; then
  MCP_HOME="$TMP/mcp-home" && mkdir -p "$MCP_HOME"
  env HOME="$MCP_HOME" PATH="$PKG_DIR/prefix/bin:$(dirname "$(command -v node)")" asdd mcp install --client cursor,claude-desktop --node "$NODE24" >/dev/null
  node -e '
    const fs = require("fs"); const f = process.argv[1] + "/.cursor/mcp.json";
    const s = JSON.parse(fs.readFileSync(f, "utf8")).mcpServers;
    for (const n of ["spec-drift", "knowledge", "qa-studio"]) if (!fs.existsSync(s[n].args[0])) throw new Error(`${n} not copied: ${s[n].args[0]}`);
  ' "$MCP_HOME"
  env HOME="$MCP_HOME" PATH="$PKG_DIR/prefix/bin:$(dirname "$(command -v node)")" asdd mcp uninstall >/dev/null
  test ! -e "$MCP_HOME/.asdd/mcp"
  echo "OK packaged asdd mcp install/uninstall (fake HOME)"
else
  echo "SKIP packaged asdd mcp install: no MCP bundles in the package or no Node >= 24 under nvm"
fi
# ui-assets-dist REQ-003: the package ships the asdd ui static assets in cli/dist (the package has no cli/src)
for f in index.html app.js styles.css; do
  test -f "$(find "$PKG_DIR/prefix" -path '*/asdd-harness-kit/cli/dist/harness/ui' -type d | head -1)/$f" || { echo "package misses cli/dist/harness/ui/$f" >&2; exit 1; }
done
# skill-eval-portable REQ-002 REQ-004: the package ships the skill-eval fixtures, and they pass in the installed app
SKILL_EVAL_DIR="$(find "$PKG_DIR/prefix" -path '*/asdd-harness-kit/cli/eval/skills' -type d | head -1)"
test -n "$SKILL_EVAL_DIR" && ls "$SKILL_EVAL_DIR"/*/*.json >/dev/null || { echo "package misses cli/eval/skills fixtures" >&2; exit 1; }
if grep -rq 'cli/bin/asdd.mjs' "$SKILL_EVAL_DIR"; then echo "shipped skill-eval fixtures hard-code the kit CLI path" >&2; exit 1; fi
SKILL_EVAL_OUT="$(cd "$PKG_DIR/app" && env PATH="$PKG_DIR/prefix/bin:$PATH" asdd skill-eval 2>&1)" || { echo "$SKILL_EVAL_OUT" >&2; echo "asdd skill-eval failed in the installed app" >&2; exit 1; }
grep -qE 'total [0-9]+/[0-9]+ pass' <<<"$SKILL_EVAL_OUT"
echo '{"command":"git status"}' | (cd "$PKG_DIR/app" && env PATH="$PKG_DIR/prefix/bin:$PATH" sh -c "$EXPECT_GATE") | grep -q '"permission": *"allow"'
(cd "$PKG_DIR/app" && env PATH="$PKG_DIR/prefix/bin:$PATH" asdd check >/dev/null)
# telemetry-emitters REQ-025: the packaged install gets the telemetry location and a Claude load hook that records a load
test -f "$PKG_DIR/app/.harness/state/telemetry/telemetry.schema.json"
# (the gate run above already appended its command span: count tool spans only)
tool_spans() { node -e 'const fs=require("fs");const p=process.argv[1];process.stdout.write(String(fs.existsSync(p)?fs.readFileSync(p,"utf8").split("\n").filter((l)=>l&&JSON.parse(l).kind==="tool").length:0))' "$1"; }
[[ "$(tool_spans "$PKG_DIR/app/.harness/state/telemetry/spans.jsonl")" == 0 ]]
assert_claude_observe "$PKG_DIR/app/.claude/settings.json"
assert_no_cursor_observe "$PKG_DIR/app/.cursor/hooks.json"
PKG_APP_REAL="$(cd "$PKG_DIR/app" && pwd -P)"
OBS_OUT="$(cd "$PKG_DIR/app" && sed "s#\${REPO}#$PKG_APP_REAL#g" "$ROOT/cli/test/fixtures/telemetry/claude/posttooluse-read-steering.json" | node -e 'process.stdout.write(JSON.stringify(JSON.parse(require("fs").readFileSync(0,"utf8")).payload))' | env PATH="$PKG_DIR/prefix/bin:$PATH" sh -c "$EXPECT_OBSERVE_CLAUDE" 2>&1)"
test -z "$OBS_OUT"
[[ "$(tool_spans "$PKG_DIR/app/.harness/state/telemetry/spans.jsonl")" == 1 ]] || { echo "the packaged observe hook recorded no tool span" >&2; exit 1; }
# kit-owned (refresh) files are recorded so spec drift exempts them; project-owned seeds are not
node -e '
  const m = require(process.argv[1]).managed_files || [];
  for (const f of [".harness/cli/bin/asdd.mjs", "scripts/install-into.sh", ".cursor/rules/asdd-steering.mdc", ".cursor/agents/asdd-discovery-agent.md", ".harness/config/project.json", "opencode.json", ".harness/package.json", ".harness/scripts/knowledge-store-kuzu.mjs", ".harness/scripts/drift-lib.mjs"])
    if (!m.includes(f)) throw new Error(`managed_files misses ${f}`);
  for (const f of ["AGENTS.md", ".harness/steering/product.md", "README.md"])
    if (m.includes(f)) throw new Error(`managed_files wrongly lists ${f}`);
  const s = require(process.argv[1]).seeded_files || {};
  if (!/^[0-9a-f]{64}$/.test(s["docs/dissent-log.md"] || "")) throw new Error("seeded_files misses docs/dissent-log.md");
  if ("README.md" in s) throw new Error("seeded_files wrongly lists the project README.md");
' "$TMP/existing-app/.harness/config/installed-versions.json"
# No npm packages in the project: the harness uses node:sqlite (built in) and exact cosine search.
# The upgrade removes what older kits installed (.harness/package.json, lock, node_modules, the .gitignore line).
test ! -e "$TMP/existing-app/.harness/package.json"
test ! -e "$TMP/existing-app/.harness/package-lock.json"
test ! -e "$TMP/existing-app/.harness/node_modules"
if grep -qxF '.harness/node_modules' "$TMP/existing-app/.gitignore"; then echo "kit .gitignore line .harness/node_modules kept" >&2; exit 1; fi
grep -qxF '.harness/knowledge' "$TMP/existing-app/.gitignore"
# telemetry-emitters REQ-025: the telemetry location gets the shipped contract files and no data file
TEL="$TMP/existing-app/.harness/state/telemetry"
cmp -s "$ROOT/cli/scaffold/state/telemetry/telemetry.schema.json" "$TEL/telemetry.schema.json"
cmp -s "$ROOT/cli/scaffold/state/telemetry/README.md" "$TEL/README.md"
test ! -e "$TEL/spans.jsonl"
test ! -e "$TEL/slices"
assert_tel_ignores_once "$TMP/existing-app"
assert_no_cursor_observe "$TMP/existing-app/.cursor/hooks.json"
test ! -e "$TMP/existing-app/.claude/settings.json"

# Shape Up -> Product Delivery integration contract.
grep -q '^name: shape-up$' "$TMP/existing-app/.agents/skills/shape-up/SKILL.md"
grep -q '^name: product-delivery$' "$TMP/existing-app/.agents/skills/product-delivery/SKILL.md"
# skills-spec REQ-002: product-delivery owns the scope map (its own schema), with no file link into shape-up
grep -q 'contracts/scope-map.schema.yaml' "$TMP/existing-app/.agents/skills/product-delivery/SKILL.md"
if grep -q 'shape-up/references' "$TMP/existing-app/.agents/skills/product-delivery/SKILL.md"; then
  echo "product-delivery still reads the scope map format from shape-up" >&2; exit 1
fi
grep -q 'bundle_type: shape_up_pitch_bundle' "$TMP/existing-app/.agents/skills/shape-up/references/conversions.md"
grep -q 'source_pitch_id:' "$TMP/existing-app/.agents/skills/shape-up/references/conversions.md"
grep -q 'const: scope_map' "$TMP/existing-app/.agents/skills/product-delivery/contracts/scope-map.schema.yaml"
grep -q 'scope choice' "$TMP/existing-app/.agents/skills/product-delivery/SKILL.md"
if rg -n 'sprint-plan|user-story|Sprint Plan|EPIC-[0-9]|US-[0-9]|jev_slice_choice' \
  "$TMP/existing-app/.agents/skills/shape-up" \
  "$TMP/existing-app/.agents/skills/product-delivery" \
  "$TMP/existing-app/.agents/skills/external-trackers" \
  "$ROOT/cli/steering/templates/intent.md"; then
  echo "Scrum artifact found in the Shape Up workflow" >&2
  exit 1
fi

if rg -n 'shape-up-pitch|ai-product-delivery' \
  "$TMP/existing-app/.agents/skills/shape-up" \
  "$TMP/existing-app/.agents/skills/product-delivery"; then
  echo "stale skill name found in Shape Up/Product Delivery integration" >&2
  exit 1
fi
test -L "$TMP/existing-app/.cursor/skills"
test -f "$TMP/existing-app/.harness/steering/controls.md"
grep -q 'Precedence' "$TMP/existing-app/.harness/steering/controls.md"
grep -q 'api-and-interface-design' "$TMP/existing-app/.harness/steering/skills.md"
grep -q 'skills-index:start' "$TMP/existing-app/.harness/steering/skills.md"
test -f "$TMP/existing-app/.cursor/hooks.json"
hook_has "$TMP/existing-app/.cursor/hooks.json" "$EXPECT_VERIFY"
hook_has "$TMP/existing-app/.cursor/hooks.json" "$EXPECT_GATE"
grep -q 'beforeShellExecution' "$TMP/existing-app/.cursor/hooks.json"
grep -q '"failClosed": true' "$TMP/existing-app/.cursor/hooks.json"
# command gate speaks the Cursor beforeShellExecution contract
(cd "$TMP/existing-app" && echo '{"command":"git status"}' | asdd gate) | grep -q '"permission": *"allow"'
(cd "$TMP/existing-app" && echo '{"command":"rm -rf /tmp/anything"}' | asdd gate) | grep -q '"permission": *"deny"'
# command gate speaks the Claude Code PreToolUse contract
(cd "$TMP/existing-app" && echo '{"hook_event_name":"PreToolUse","tool_name":"Bash","tool_input":{"command":"git status"}}' | asdd gate) | grep -q '"permissionDecision": *"allow"'
(cd "$TMP/existing-app" && echo '{"hook_event_name":"PreToolUse","tool_name":"Bash","tool_input":{"command":"rm -rf /tmp/anything"}}' | asdd gate) | grep -q '"permissionDecision": *"deny"'
test -f "$TMP/existing-app/.harness/config/project.schema.json"
test ! -e "$TMP/existing-app/scripts/harness-migrate.mjs"
test ! -e "$TMP/existing-app/scripts/migrate-v2-v3.mjs"
# Pipeline, Jev, and drift docs were merged into the kit README (linked by URL)
test ! -e "$TMP/existing-app/docs/pipeline-documentation.md"
test ! -e "$TMP/existing-app/docs/jev-integration.md"
test ! -e "$TMP/existing-app/docs/architecture/spec-drift-and-audit.md"
(cd "$TMP/existing-app" && asdd check-config)
test ! -e "$TMP/existing-app/runtimes"
test ! -e "$TMP/existing-app/.agents/modules"
test ! -e "$TMP/existing-app/scripts/enable-module.sh"

# Kit-internal / dev-only files must never be installed, kit tests included
if find "$TMP/existing-app/.harness" "$TMP/existing-app/.agents" -path '*/node_modules' -prune -o \( -name '*.test.*' -o -name '*.spec.*' \) -print | grep .; then
  echo "kit test files were installed (listed above)" >&2
  exit 1
fi
test ! -e "$TMP/existing-app/scripts/install-into.sh"
test ! -e "$TMP/existing-app/.harness/scripts/check-invariants.mjs"
test ! -e "$TMP/existing-app/.harness/scripts/validators"
test ! -e "$TMP/existing-app/.harness/scripts/jev-command-gate.mjs"
grep -q '// ours' "$TMP/existing-app/.harness/scripts/team-report.mjs"
# No copy of the CLI in the project: asdd is the npm package (a devDependency, or global)
test ! -e "$TMP/existing-app/.harness/cli"
[[ "$(cd "$TMP/existing-app" && asdd --version)" == "$KIT_VER" ]]
(cd "$TMP/existing-app" && asdd status >/dev/null)
grep -q '"invariants": "asdd check"' "$TMP/existing-app/.harness/config/project.json"
# The hooks find asdd: none installed fails closed (exit 2, how to install); a global one runs; a devDependency wins
NODE_DIR="$(dirname "$(command -v node)")"
GBIN="$TMP/global-bin" && mkdir -p "$GBIN"
printf '#!/bin/sh\nexec node "%s/cli/bin/asdd.mjs" "$@"\n' "$ROOT" >"$GBIN/asdd" && chmod +x "$GBIN/asdd"
run_hook() { (cd "$TMP/existing-app" && env PATH="$1" sh -c "$EXPECT_GATE"); }
set +e; NO_ASDD="$(echo '{"command":"ls"}' | run_hook "$NODE_DIR:/usr/bin:/bin" 2>&1)"; NO_ASDD_CODE=$?; set -e
[[ "$NO_ASDD_CODE" == 2 ]] && grep -q 'asdd is not installed: npm i -D asdd-harness-kit' <<<"$NO_ASDD"
echo '{"command":"git status"}' | run_hook "$GBIN:$NODE_DIR:/usr/bin:/bin" | grep -q '"permission": *"allow"'
echo '{"command":"rm -rf /tmp/anything"}' | run_hook "$GBIN:$NODE_DIR:/usr/bin:/bin" | grep -q '"permission": *"deny"'
mkdir -p "$TMP/existing-app/node_modules/.bin"
ln -s "$ROOT" "$TMP/existing-app/node_modules/asdd-harness-kit"
ln -s ../asdd-harness-kit/cli/bin/asdd.mjs "$TMP/existing-app/node_modules/.bin/asdd"
echo '{"command":"git status"}' | run_hook "$NODE_DIR:/usr/bin:/bin" | grep -q '"permission": *"allow"'
grep -q '^ok    cli: devDependency asdd' <<<"$(asdd doctor "$TMP/existing-app" 2>&1 || true)"
rm -rf "$TMP/existing-app/node_modules"
test ! -e "$TMP/existing-app/cli"
test ! -e "$TMP/existing-app/scripts/generate-versions.mjs"
test ! -e "$TMP/existing-app/scripts/npx-install.cjs"
test ! -e "$TMP/existing-app/scripts/test-install-into.sh"
test ! -e "$TMP/existing-app/scripts/test-lifecycle.sh"
test ! -e "$TMP/existing-app/scripts/test-full-flow.sh"
test ! -e "$TMP/existing-app/package.json"
test ! -e "$TMP/existing-app/.npmignore"
test ! -e "$TMP/existing-app/.github"
test ! -e "$TMP/existing-app/.idea"
test ! -e "$TMP/existing-app/LICENSE"
test ! -e "$TMP/existing-app/.harness/state/registry.json"
test ! -e "$TMP/existing-app/.harness/progress/agent-audit-2026-10-01.md"
test -z "$(find "$TMP/existing-app" \( -name '.DS_Store' -o -name '._*' \) -print -quit)"
# target's own files are never clobbered
grep -q 'my product' "$TMP/existing-app/README.md"
test -f "$TMP/existing-app/.agents/skills/api-and-interface-design/SKILL.md"
test -L "$TMP/existing-app/.opencode/skills"
# agents-spec REQ-004: Claude Code, Cursor, and OpenCode get agent files rendered from the canonical capabilities
test -f "$TMP/existing-app/.opencode/agents/asdd-discovery-agent.md" && test ! -L "$TMP/existing-app/.opencode/agents/asdd-discovery-agent.md"
grep -q 'Rendered by asdd install from .agents/agents/asdd-qa-agent.md' "$TMP/existing-app/.opencode/agents/asdd-qa-agent.md"
oc_qa="$(sed -n '/^---$/,/^---$/p' "$TMP/existing-app/.opencode/agents/asdd-qa-agent.md")"
grep -q 'resource: ".harness/specs/\*/spec-coverage-report.md"' <<<"$oc_qa"
grep -q 'action: subagent' <<<"$oc_qa"
if grep -q 'action: subagent' <<<"$(sed -n '/^---$/,/^---$/p' "$TMP/existing-app/.opencode/agents/asdd-implementation-agent.md")"; then
  echo "the orchestrator must keep its sub-agents on OpenCode" >&2; exit 1
fi
grep -qx 'readonly: true' "$TMP/existing-app/.cursor/agents/asdd-spike-researcher.md"
if grep -qx 'readonly: true' "$TMP/existing-app/.cursor/agents/asdd-validation-agent.md"; then
  echo "an auditor still writes its report on Cursor" >&2; exit 1
fi
test -f "$TMP/existing-app/opencode.json"
test -L "$TMP/existing-app/.kimi-code/agents"
test -L "$TMP/existing-app/.kimi-code/skills"
test ! -e "$TMP/existing-app/.kimi-code/mcp.json"  # client-ci-seeds REQ-004: no project MCP servers, no link
test -L "$TMP/existing-app/.junie/skills"
test -L "$TMP/existing-app/.junie/agents/asdd-discovery-agent.md"
test ! -e "$TMP/existing-app/.junie/mcp/mcp.json"  # client-ci-seeds REQ-004: no project MCP servers, no link
test -L "$TMP/existing-app/.devin/skills"
# Devin ignores capabilities: rendered allowlists (runtime-native-hooks REQ-006)
test -f "$TMP/existing-app/.devin/agents/asdd-discovery-agent.md" && test ! -L "$TMP/existing-app/.devin/agents/asdd-discovery-agent.md"
grep -q "^tools: Read, Grep, Glob, exec$" "$TMP/existing-app/.devin/agents/asdd-spike-researcher.md"
test ! -e "$TMP/existing-app/.devin/mcp_config.json"  # client-ci-seeds REQ-004: no project MCP servers, no link
test -L "$TMP/existing-app/.kiro/skills"
# Kiro reads JSON agents only: rendered native V3 agents carrying the kit hooks (runtime-native-hooks REQ-002)
test -f "$TMP/existing-app/.kiro/agents/asdd-discovery-agent.json" && test ! -L "$TMP/existing-app/.kiro/agents/asdd-discovery-agent.json"
test ! -e "$TMP/existing-app/.kiro/agents/asdd-discovery-agent.md"
node -e 'const a=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));if(a.allowedTools||!a.hooks.every((h)=>/--owner=kiro/.test(h.action.command)))throw new Error("kiro agent: V2 key or hook without --owner=kiro")' "$TMP/existing-app/.kiro/agents/asdd-discovery-agent.json"
test ! -e "$TMP/existing-app/.kiro/settings/mcp.json"  # client-ci-seeds REQ-004: no project MCP servers, no link

# existing hooks.json gains verify-on-stop without dropping other hooks
printf '%s\n' '{"version":1,"hooks":{"beforeShellExecution":[{"command":"echo keep-me"}]}}' >"$TMP/existing-app/.cursor/hooks.json"
asdd install "$TMP/existing-app" --runtime=cursor --skip-deps >/dev/null
grep -q 'echo keep-me' "$TMP/existing-app/.cursor/hooks.json"
hook_has "$TMP/existing-app/.cursor/hooks.json" "$EXPECT_VERIFY"
hook_has "$TMP/existing-app/.cursor/hooks.json" "$EXPECT_GATE"

# existing mcp.json keeps project servers; kit tools/*, retired auditor, and legacy knowledge-server go
mkdir -p "$TMP/existing-app/.agents/mcp"
printf '%s\n' '{"mcpServers":{"mine":{"type":"stdio","command":"echo"},"codegraph":{"type":"stdio","command":"node","args":[".agents/mcp/bin/codegraph-mcp.cjs"]},"spec-drift-auditor":{"type":"stdio","command":"node","args":[".agents/mcp/spec-drift-auditor.mjs"]},"knowledge":{"type":"stdio","command":"node","args":[".agents/mcp/knowledge-server.mjs"],"enabled":true},"spec-drift":{"type":"stdio","command":"node","args":["tools/spec-drift/bin/spec-drift.mjs"]}}}' >"$TMP/existing-app/.agents/mcp/mcp.json"
mkdir -p "$TMP/existing-app/.agents/mcp/ui" "$TMP/existing-app/tools/knowledge" "$TMP/existing-app/tools/spec-drift"
printf '%s\n' '{"name":"knowledge"}' >"$TMP/existing-app/tools/knowledge/package.json"
printf '%s\n' '{"name":"spec-drift"}' >"$TMP/existing-app/tools/spec-drift/package.json"
printf 'old\n' >"$TMP/existing-app/.agents/mcp/spec-drift-auditor.mjs"
printf 'old\n' >"$TMP/existing-app/.agents/mcp/knowledge-server.mjs"
printf 'old\n' >"$TMP/existing-app/.agents/mcp/ui/drift-dashboard.html"
asdd install "$TMP/existing-app" --skip-deps >/dev/null
grep -q '"mine"' "$TMP/existing-app/.agents/mcp/mcp.json"
# Codegraph is a skill on the CLI: the kit MCP entry, launcher, and steering go on upgrade
if grep -q '"codegraph"' "$TMP/existing-app/.agents/mcp/mcp.json"; then echo "kit codegraph MCP entry still registered" >&2; exit 1; fi
test -f "$TMP/existing-app/.agents/skills/codegraph/SKILL.md"
test ! -e "$TMP/existing-app/.agents/mcp/bin/codegraph-mcp.cjs"
test ! -e "$TMP/existing-app/.harness/steering/codegraph.md"
grep -q '| `codegraph` |' "$TMP/existing-app/.harness/steering/skills.md"
if grep -q '"spec-drift"' "$TMP/existing-app/.agents/mcp/mcp.json"; then echo "tools/spec-drift MCP entry still registered" >&2; exit 1; fi
if grep -q '"spec-drift-auditor"' "$TMP/existing-app/.agents/mcp/mcp.json"; then echo "retired spec-drift-auditor still registered" >&2; exit 1; fi
if grep -q '"knowledge"' "$TMP/existing-app/.agents/mcp/mcp.json"; then echo "legacy knowledge MCP entry still registered" >&2; exit 1; fi
test ! -e "$TMP/existing-app/.agents/mcp/spec-drift-auditor.mjs"
test ! -e "$TMP/existing-app/.agents/mcp/ui/drift-dashboard.html"
test ! -e "$TMP/existing-app/.agents/mcp/knowledge-server.mjs"
test ! -e "$TMP/existing-app/tools/knowledge"
test ! -e "$TMP/existing-app/tools/spec-drift"

# Orca was never wired: a fresh install has no capabilities.orca, and an upgrade drops the block older kits seeded
node -e 'if ("orca" in (require(process.argv[1]).capabilities ?? {})) throw new Error("capabilities.orca still seeded")' "$TMP/existing-app/.harness/config/project.json"
node -e 'const fs=require("fs");const p=process.argv[1];const d=JSON.parse(fs.readFileSync(p,"utf8"));d.capabilities.orca={enabled:false,experimental:true};fs.writeFileSync(p,JSON.stringify(d,null,2))' "$TMP/existing-app/.harness/config/project.json"
# REQ-025: a stream the project already has survives a reinstall (copyTree never prunes)
printf '%s\n' '{"seed":"kept"}' >"$TEL/spans.jsonl"
# second run keeps binding, does not require --force for create-only, stays hook-idempotent
asdd install "$TMP/existing-app" --skip-deps >/dev/null
grep -q 'KEEP ME' "$TMP/existing-app/.harness/steering/product.md"
grep -qxF '{"seed":"kept"}' "$TEL/spans.jsonl"
rm -f "$TEL/spans.jsonl"
assert_tel_ignores_once "$TMP/existing-app"
node -e 'if ("orca" in (require(process.argv[1]).capabilities ?? {})) throw new Error("upgrade kept the seeded capabilities.orca")' "$TMP/existing-app/.harness/config/project.json"
GATE_COUNT="$(node -e "const h=JSON.parse(require('fs').readFileSync('$TMP/existing-app/.cursor/hooks.json','utf8')); process.stdout.write(String((h.hooks.beforeShellExecution||[]).filter((e)=>e?.command===process.env.EXPECT_GATE).length))")"
[[ "$GATE_COUNT" == "1" ]]

# Upgrade (kit-hygiene REQ-008, AC-006): an old gate entry is rewritten, never duplicated
printf '%s\n' '{"version":1,"hooks":{"beforeShellExecution":[{"command":"node .harness/scripts/jev-command-gate.mjs","timeout":30,"failClosed":true},{"command":"node tools/jev-command-gate.mjs --mine"}],"stop":[{"command":"node .harness/scripts/verify-on-stop.mjs"}]}}' >"$TMP/existing-app/.cursor/hooks.json"
mkdir -p "$TMP/existing-app/.claude"
printf '%s\n' '{"hooks":{"PreToolUse":[{"matcher":"Bash","hooks":[{"type":"command","command":"node .harness/scripts/command-gate.mjs"}]}]}}' >"$TMP/existing-app/.claude/settings.json"
asdd install "$TMP/existing-app" --runtime=cursor,claude --skip-deps >/dev/null
node -e '
  const fs = require("fs");
  const [cursorPath, claudePath] = process.argv.slice(1);
  const cursor = JSON.parse(fs.readFileSync(cursorPath, "utf8")).hooks.beforeShellExecution.map((e) => e.command);
  const claude = JSON.parse(fs.readFileSync(claudePath, "utf8")).hooks.PreToolUse.flatMap((e) => e.hooks.map((h) => h.command));
  for (const [name, cmds, want] of [["cursor", cursor, process.env.EXPECT_GATE], ["claude", claude, process.env.EXPECT_CLAUDE_GATE]]) {
    const gates = cmds.filter((c) => c.includes(".harness/scripts/") || c.includes("asdd.mjs gate") || / gate( --owner=[a-z]+)?$/.test(c));
    if (gates.length !== 1 || gates[0] !== want)
      throw new Error(`${name}: expected one gate entry calling command-gate.mjs, got ${JSON.stringify(cmds)}`);
  }
  if (!cursor.includes("node tools/jev-command-gate.mjs --mine")) throw new Error("a project-owned hook with a similar name was rewritten");
  const stop = JSON.parse(fs.readFileSync(cursorPath, "utf8")).hooks.stop.map((e) => e.command);
  if (stop.join() !== process.env.EXPECT_VERIFY) throw new Error(`cursor stop hook not moved to the CLI: ${stop}`);
' "$TMP/existing-app/.cursor/hooks.json" "$TMP/existing-app/.claude/settings.json"

# ------------------------------------------------------------------
# Per-runtime MCP validation
# ------------------------------------------------------------------
validate_runtime_mcp() {
  local target="$1" runtime="$2" mcp_path="$3"
  echo "== runtime $runtime MCP =="
  if [[ -e "$target/$mcp_path" ]]; then
    node -e "JSON.parse(require('fs').readFileSync('$target/$mcp_path', 'utf8'))" || {
      echo "invalid MCP JSON for $runtime at $mcp_path" >&2
      exit 1
    }
    echo "  MCP OK"
  else
    echo "  no MCP config"
  fi
}

RTMP="$(mktemp -d "${TMPDIR:-/tmp}/asdd-rt-test.XXXXXX")"

for rt in cursor claude opencode kimi junie devin kiro codex; do
  echo "== runtime $rt =="
  # client-ci-seeds REQ-004: the links and projections exist only for a project that declares a server
  mkdir -p "$RTMP/$rt-app/.agents/mcp"
  printf '%s\n' '{"mcpServers":{"mine":{"type":"stdio","command":"echo","args":["hi"]}}}' >"$RTMP/$rt-app/.agents/mcp/mcp.json"
  asdd install "$RTMP/$rt-app" --runtime="$rt" --no-interactive --skip-deps >/dev/null 2>&1
  case "$rt" in
    cursor)
      test -L "$RTMP/$rt-app/.cursor/skills"
      test -L "$RTMP/$rt-app/.cursor/mcp.json"
      validate_runtime_mcp "$RTMP/$rt-app" "$rt" ".cursor/mcp.json"
      ;;
    claude)
      test -L "$RTMP/$rt-app/.claude/skills"
      test -L "$RTMP/$rt-app/.mcp.json"
      validate_runtime_mcp "$RTMP/$rt-app" "$rt" ".mcp.json"
      test -f "$RTMP/$rt-app/CLAUDE.md"
      test -f "$RTMP/$rt-app/.claude/settings.json"
      hook_has "$RTMP/$rt-app/.claude/settings.json" "$EXPECT_CLAUDE_GATE"
      hook_has "$RTMP/$rt-app/.claude/settings.json" "$EXPECT_CLAUDE_VERIFY"
      assert_claude_observe "$RTMP/$rt-app/.claude/settings.json"
      # claude-hook-cwd REQ-002: a second install leaves the root-anchored hooks unchanged (no double wrap)
      cp "$RTMP/$rt-app/.claude/settings.json" "$RTMP/$rt-app/settings.before.json"
      (cd "$RTMP/$rt-app" && env PATH="$GBIN:$NODE_DIR:/usr/bin:/bin" node "$ROOT/cli/bin/asdd.mjs" install . --runtime=claude --no-interactive >/dev/null 2>&1)
      cmp -s "$RTMP/$rt-app/settings.before.json" "$RTMP/$rt-app/.claude/settings.json" || { echo "second install changed the claude hooks" >&2; diff "$RTMP/$rt-app/settings.before.json" "$RTMP/$rt-app/.claude/settings.json" >&2; exit 1; }
      rm "$RTMP/$rt-app/settings.before.json"
      # context-pack-adoption TASK-015 (REQ-005, ADR-001): exactly one root-anchored SubagentStop → verify, after re-install too
      node -e 'const s=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));const l=(s.hooks.SubagentStop||[]).flatMap((e)=>e.hooks||[]);if(l.length!==1||l[0].command!==process.argv[2])throw new Error(`claude SubagentStop hooks: ${JSON.stringify(l)}`)' "$RTMP/$rt-app/.claude/settings.json" "$EXPECT_CLAUDE_VERIFY"
      # claude-hook-cwd REQ-003: a hook run from a subfolder runs asdd at the project root (CLAUDE_PROJECT_DIR)
      mkdir -p "$RTMP/$rt-app/sub/dir"
      node -e 'const s=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));const cmds=Object.values(s.hooks).flat().flatMap((e)=>e.hooks).map((h)=>h.command);for (const v of ["gate","verify","observe"]){const c=cmds.find((x)=>new RegExp(` ${v}\\b`).test(x));if(!c||!c.startsWith("cd \"${CLAUDE_PROJECT_DIR:-.}\" || exit ")) throw new Error(`claude ${v} hook does not start at the project root: ${c}`)}' "$RTMP/$rt-app/.claude/settings.json"
      SUB_GATE="$(node -e 'const s=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));process.stdout.write(s.hooks.PreToolUse.flatMap((e)=>e.hooks).find((h)=>/ gate\b/.test(h.command)).command)' "$RTMP/$rt-app/.claude/settings.json")"
      echo '{"hook_event_name":"PreToolUse","tool_input":{"command":"git status"}}' | (cd "$RTMP/$rt-app/sub/dir" && env CLAUDE_PROJECT_DIR="$RTMP/$rt-app" PATH="$GBIN:$NODE_DIR:/usr/bin:/bin" sh -c "$SUB_GATE") | grep -q '"permissionDecision":"allow"' || { echo "claude gate hook failed from a subfolder" >&2; exit 1; }
      # REQ-025 / NFR-003: asdd unresolvable → the load hook exits 0 and prints nothing (exit 2 would reach the model)
      set +e; OBS_OUT="$(cd "$RTMP/$rt-app" && echo '{}' | env PATH="$NODE_DIR:/usr/bin:/bin" sh -c "$EXPECT_OBSERVE_CLAUDE" 2>&1)"; OBS_CODE=$?; set -e
      [[ "$OBS_CODE" == 0 && -z "$OBS_OUT" ]] || { echo "observe hook without asdd: exit $OBS_CODE, output: $OBS_OUT" >&2; exit 1; }
      # asdd resolvable: a committed Claude fixture still yields exit 0 and no output
      APP_REAL="$(cd "$RTMP/$rt-app" && pwd -P)"
      set +e; OBS_OUT="$(cd "$RTMP/$rt-app" && sed "s#\${REPO}#$APP_REAL#g" "$ROOT/cli/test/fixtures/telemetry/claude/posttooluse-read-steering.json" | node -e 'process.stdout.write(JSON.stringify(JSON.parse(require("fs").readFileSync(0,"utf8")).payload))' | env PATH="$GBIN:$NODE_DIR:/usr/bin:/bin" sh -c "$EXPECT_OBSERVE_CLAUDE" 2>&1)"; OBS_CODE=$?; set -e
      [[ "$OBS_CODE" == 0 && -z "$OBS_OUT" ]] || { echo "observe hook with asdd: exit $OBS_CODE, output: $OBS_OUT" >&2; exit 1; }
      ;;
    opencode)
      test -L "$RTMP/$rt-app/.opencode/skills"
      grep -q "export default { id: 'asdd', setup }" "$RTMP/$rt-app/.opencode/plugins/asdd.js" || { echo "OpenCode plugin missing" >&2; exit 1; }
      test -f "$RTMP/$rt-app/opencode.json"
      node -e "const o=JSON.parse(require('fs').readFileSync('$RTMP/$rt-app/opencode.json','utf8')); if(!o.mcp||!o.mcp.servers||!o.mcp.servers.mine) throw new Error('missing mcp.servers.mine')" || {
        echo "OpenCode opencode.json missing embedded MCP" >&2; exit 1
      }
      echo "  MCP OK (embedded in opencode.json)"
      ;;
    kimi)
      test -L "$RTMP/$rt-app/.kimi-code/skills"
      test -L "$RTMP/$rt-app/.kimi-code/mcp.json"
      validate_runtime_mcp "$RTMP/$rt-app" "$rt" ".kimi-code/mcp.json"
      ;;
    junie)
      test -L "$RTMP/$rt-app/.junie/skills"
      test -L "$RTMP/$rt-app/.junie/mcp/mcp.json"
      validate_runtime_mcp "$RTMP/$rt-app" "$rt" ".junie/mcp/mcp.json"
      ;;
    devin)
      test -L "$RTMP/$rt-app/.devin/skills"
      test -L "$RTMP/$rt-app/.devin/mcp_config.json"
      # Devin's own hooks: the flat event map, Devin's matchers (runtime-native-hooks REQ-005)
      node -e 'const h=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));if(h.hooks||h.PreToolUse[0].matcher!=="exec"||!/verify --owner=devin/.test(h.Stop[0].hooks[0].command))throw new Error("devin hooks")' "$RTMP/$rt-app/.devin/hooks.v1.json"
      validate_runtime_mcp "$RTMP/$rt-app" "$rt" ".devin/mcp_config.json"
      ;;
    kiro)
      test -L "$RTMP/$rt-app/.kiro/skills"
      test -f "$RTMP/$rt-app/.kiro/agents/asdd-qa-agent.json"
      test -L "$RTMP/$rt-app/.kiro/settings/mcp.json"
      validate_runtime_mcp "$RTMP/$rt-app" "$rt" ".kiro/settings/mcp.json"
      ;;
    codex)
      # runtime-codex: TOML agents, Claude-shaped hooks with Codex matchers, MCP block only, no skills link
      test -f "$RTMP/$rt-app/.codex/agents/asdd-qa-agent.toml"
      test ! -e "$RTMP/$rt-app/.codex/skills"
      test -f "$RTMP/$rt-app/.agents/mcp/mcp.codex.toml"
      grep -q '^# --- end MCP ---$' "$RTMP/$rt-app/.codex/config.toml"
      node -e 'const h=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).hooks;if(h.PreToolUse[0].matcher!=="Bash"||!/apply_patch/.test(h.PreToolUse[1].matcher)||!/verify --owner=codex/.test(h.Stop[0].hooks[0].command))throw new Error("codex hooks")' "$RTMP/$rt-app/.codex/hooks.json"
      ;;
  esac
  # REQ-025: every install provisions the telemetry location without data; only Claude gets a load hook (D-3)
  test -f "$RTMP/$rt-app/.harness/state/telemetry/telemetry.schema.json"
  test -f "$RTMP/$rt-app/.harness/state/telemetry/README.md"
  test ! -e "$RTMP/$rt-app/.harness/state/telemetry/slices"
  assert_tel_ignores_once "$RTMP/$rt-app"
  assert_no_cursor_observe "$RTMP/$rt-app/.cursor/hooks.json"
  if [[ "$rt" != claude ]]; then
    if grep -rqsE ' observe |PostToolUse' "$RTMP/$rt-app/.claude/settings.json" "$RTMP/$rt-app/opencode.json"; then echo "$rt install wired a load hook" >&2; exit 1; fi
  fi
done

# ------------------------------------------------------------------
# runtime-coexistence REQ-001: all runtimes in one project (eight with runtime-codex)
# ------------------------------------------------------------------
echo "== all runtimes in one project =="
ALL_RT="claude,cursor,opencode,kiro,devin,junie,kimi,codex"
mkdir -p "$RTMP/all-app"
(cd "$RTMP/all-app" && git init -q && printf '{"name":"all-app","version":"1.0.0"}\n' >package.json)
ALL_OUT="$(asdd install "$RTMP/all-app" --runtime="$ALL_RT" --no-interactive --skip-deps 2>&1)"
grep -qE ' [0-9]+ created, 0 updated, 0 unchanged, 0 skipped' <<<"$ALL_OUT" || { echo "seven-runtime install skipped or rewrote files:" >&2; grep -E 'created|SKIP' <<<"$ALL_OUT" >&2; exit 1; }
for d in .claude/agents .cursor/agents .opencode/agents .devin/agents .junie/agents .kimi-code/agents; do
  test -e "$RTMP/all-app/$d/asdd-qa-agent.md" || { echo "missing $d/asdd-qa-agent.md with all runtimes" >&2; exit 1; }
done
test -f "$RTMP/all-app/.kiro/agents/asdd-qa-agent.json" || { echo "missing .kiro/agents/asdd-qa-agent.json with all runtimes" >&2; exit 1; }
test -f "$RTMP/all-app/.opencode/plugins/asdd.js" || { echo "missing .opencode/plugins/asdd.js with all runtimes" >&2; exit 1; }
test -f "$RTMP/all-app/.codex/agents/asdd-qa-agent.toml" || { echo "missing .codex/agents/asdd-qa-agent.toml with all runtimes" >&2; exit 1; }
ALL_AGAIN="$(asdd install "$RTMP/all-app" --runtime="$ALL_RT" --no-interactive --skip-deps 2>&1)"
grep -qE ' 0 created, 0 updated, [0-9]+ unchanged, 0 skipped' <<<"$ALL_AGAIN" || { echo "second seven-runtime install was not a no-op:" >&2; grep -E 'created' <<<"$ALL_AGAIN" >&2; exit 1; }
node -e 'const r=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).runtimes;if([...r].sort().join()!==process.argv[2].split(",").sort().join())throw new Error(`project.json runtimes: ${r}`)' "$RTMP/all-app/.harness/config/project.json" "$ALL_RT"
# client-ci-seeds REQ-004: no project MCP server, so no MCP file in any runtime
MCP_PATHS=".agents/mcp .cursor/mcp.json .mcp.json .kimi-code/mcp.json .junie/mcp .devin/mcp_config.json .kiro/settings/mcp.json .codex/config.toml"
for f in $MCP_PATHS; do test ! -e "$RTMP/all-app/$f" || { echo "MCP file without project servers: $f" >&2; exit 1; }; done
node -e 'if ("mcp" in JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))) throw new Error("opencode.json has an mcp key")' "$RTMP/all-app/opencode.json"
# Upgrade: the empty seed, kit links and projections an older kit wrote go; the project's own files stay
cp -R "$RTMP/all-app" "$RTMP/old-mcp-app"
mkdir -p "$RTMP/old-mcp-app/.agents/mcp/bin" "$RTMP/old-mcp-app/.kiro/settings" "$RTMP/old-mcp-app/.junie/mcp"
printf '{\n  "mcpServers": {}\n}\n' >"$RTMP/old-mcp-app/.agents/mcp/mcp.json"
printf 'x\n' >"$RTMP/old-mcp-app/.agents/mcp/mcp.codex.toml"
printf 'x\n' >"$RTMP/old-mcp-app/.agents/mcp/mcp.opencode.json"
for f in sync-runtime-mcp.cjs README.md bin/npx-mcp.cjs bin/resolve-node.cjs; do cp "$ROOT/cli/mcp/$f" "$RTMP/old-mcp-app/.agents/mcp/$f"; done
ln -s ../.agents/mcp/mcp.json "$RTMP/old-mcp-app/.cursor/mcp.json"
ln -s .agents/mcp/mcp.json "$RTMP/old-mcp-app/.mcp.json"
ln -s ../../.agents/mcp/mcp.json "$RTMP/old-mcp-app/.kiro/settings/mcp.json"
ln -s ../../.agents/mcp/mcp.json "$RTMP/old-mcp-app/.junie/mcp/mcp.json"
printf '{"mcpServers":{"own":{"command":"echo"}}}\n' >"$RTMP/old-mcp-app/.devin/mcp_config.json"
node -e '
  const fs = require("fs"); const [oc, iv] = process.argv.slice(1);
  const o = JSON.parse(fs.readFileSync(oc, "utf8")); o.mcp = { servers: {} }; fs.writeFileSync(oc, JSON.stringify(o));
  const v = JSON.parse(fs.readFileSync(iv, "utf8"));
  v.managed_files.push(".agents/mcp/sync-runtime-mcp.cjs", ".agents/mcp/README.md", ".agents/mcp/bin/npx-mcp.cjs", ".agents/mcp/bin/resolve-node.cjs", ".agents/mcp/mcp.json");
  fs.writeFileSync(iv, JSON.stringify(v, null, 2));
' "$RTMP/old-mcp-app/opencode.json" "$RTMP/old-mcp-app/.harness/config/installed-versions.json"
asdd install "$RTMP/old-mcp-app" --runtime="$ALL_RT" --no-interactive --skip-deps >/dev/null 2>&1
for f in .agents/mcp .cursor/mcp.json .mcp.json .kiro/settings/mcp.json .junie/mcp; do
  test ! -e "$RTMP/old-mcp-app/$f" && test ! -L "$RTMP/old-mcp-app/$f" || { echo "upgrade left $f" >&2; exit 1; }
done
grep -q '"own"' "$RTMP/old-mcp-app/.devin/mcp_config.json"
node -e 'if ("mcp" in JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))) throw new Error("opencode.json kept the empty mcp key")' "$RTMP/old-mcp-app/opencode.json"
(cd "$RTMP/all-app" && asdd check >/dev/null) || { echo "asdd check failed with all runtimes installed" >&2; exit 1; }
asdd uninstall "$RTMP/all-app" >/dev/null
for d in .claude/agents .cursor/agents .opencode/agents .kiro/agents .devin/agents .junie/agents .kimi-code; do
  test ! -e "$RTMP/all-app/$d/asdd-qa-agent.md" || { echo "uninstall left $d/asdd-qa-agent.md" >&2; exit 1; }
done
for f in .kiro/agents/asdd-qa-agent.json .opencode/plugins/asdd.js .codex/agents/asdd-qa-agent.toml .codex/hooks.json .codex/config.toml; do
  test ! -e "$RTMP/all-app/$f" || { echo "uninstall left $f" >&2; exit 1; }
done

# ------------------------------------------------------------------
# Per-module validation
# ------------------------------------------------------------------
MTMP="$(mktemp -d "${TMPDIR:-/tmp}/asdd-mod-test.XXXXXX")"

for mod in bruno playwright-e2e web-ui http-api; do
  echo "== module $mod =="
  mkdir -p "$MTMP/$mod-app"
  asdd install "$MTMP/$mod-app" --modules="$mod" --no-interactive --skip-deps >/dev/null 2>&1
  case "$mod" in
    bruno)
      test -f "$MTMP/$mod-app/.agents/agents/asdd-integration-tester.md"
      ;;
    playwright-e2e)
      test -f "$MTMP/$mod-app/.agents/agents/asdd-e2e-tester.md"
      ;;
    web-ui)
      test -d "$MTMP/$mod-app/.agents/skills/frontend-ui-engineering"
      ;;
    http-api)
      test -d "$MTMP/$mod-app/.agents/skills/api-and-interface-design"
      # spec compliance adapter for the spec-drift server's verify_spec_compliance (REQ-029)
      test -f "$MTMP/$mod-app/.agents/mcp/adapters/openapi.mjs"
      test ! -e "$MTMP/$mod-app/.agents/mcp/adapters/openapi.test.mjs"
      ;;
  esac
  echo "  OK"
done

# all modules together
echo "== module all =="
mkdir -p "$MTMP/all-app"
asdd install "$MTMP/all-app" --modules=all --no-interactive --skip-deps >/dev/null 2>&1
test -f "$MTMP/all-app/.agents/agents/asdd-integration-tester.md"
test -f "$MTMP/all-app/.agents/agents/asdd-e2e-tester.md"
test -d "$MTMP/all-app/.agents/skills/frontend-ui-engineering"
test -d "$MTMP/all-app/.agents/skills/api-and-interface-design"
assert_no_jev "$MTMP/all-app"
# Jev is not an installable module, and a bad module or runtime fails before anything is written
mkdir -p "$MTMP/jev-app"
if asdd install "$MTMP/jev-app" --modules=jev --no-interactive --skip-deps >/dev/null 2>&1; then echo "--modules=jev accepted" >&2; exit 1; fi
JEV_OUT="$(asdd install "$MTMP/jev-app" --modules=jev --no-interactive --skip-deps 2>&1 || true)"
grep -q 'only the jev-gate MCP server in the kit repo' <<<"$JEV_OUT"
test -z "$(ls -A "$MTMP/jev-app")"
if asdd install "$MTMP/jev-app" --runtime=vim --no-interactive --skip-deps >/dev/null 2>&1; then echo "--runtime=vim accepted" >&2; exit 1; fi
test -z "$(ls -A "$MTMP/jev-app")"
echo "  OK"

# .gitignore: committed harness files must reach the repository (other clones, CI)
echo "== .gitignore: common rules (node_modules/, dist/) are fine; an ignored .harness/ stops the install =="
mkdir -p "$MTMP/gi-dist" && (cd "$MTMP/gi-dist" && git init -q && printf 'node_modules/\ndist/\n' >.gitignore)
asdd install "$MTMP/gi-dist" --runtime=cursor --no-interactive --skip-deps >/dev/null
grep -q '^ok    gitignore' <<<"$(asdd doctor "$MTMP/gi-dist" 2>&1 || true)"
mkdir -p "$MTMP/gi-harness" && (cd "$MTMP/gi-harness" && git init -q && printf '.harness/\n' >.gitignore)
GI_OUT="$(asdd install "$MTMP/gi-harness" --no-interactive --skip-deps 2>&1 || true)"
grep -q 'ignore rules hide harness files the team must commit' <<<"$GI_OUT"
test "$(ls -A "$MTMP/gi-harness" | tr '\n' ' ')" = ".git .gitignore "
asdd install "$MTMP/gi-harness" --force --no-interactive --skip-deps >/dev/null 2>&1
test -f "$MTMP/gi-harness/.harness/config/project.json"
if asdd doctor "$MTMP/gi-harness" >/dev/null 2>&1; then echo "doctor passed an ignored .harness/" >&2; exit 1; fi
grep -q '^FAIL  gitignore' <<<"$(asdd doctor "$MTMP/gi-harness" 2>&1 || true)"
mkdir -p "$MTMP/gi-cursor" && (cd "$MTMP/gi-cursor" && git init -q && printf '.cursor/\n' >.gitignore)
GI_OUT="$(asdd install "$MTMP/gi-cursor" --runtime=cursor --no-interactive --skip-deps 2>&1)"
grep -q 'runtime hook files are ignored' <<<"$GI_OUT"
grep -q '^warn  gitignore' <<<"$(asdd doctor "$MTMP/gi-cursor" 2>&1 || true)"
echo "  OK"

# ci-merge-gate REQ-001..003: the merge gate is written only with --ci, once; then the file is the project's
echo "== merge gate: --ci github|gitlab writes the workflow once; a bad provider writes nothing =="
# REQ-003: on pull requests, the project's tests, then asdd sync, then asdd check (both providers)
for f in harness-gates.github.yml harness-gates.gitlab-ci.yml; do
  node -e '
    const text = require("fs").readFileSync(process.argv[1], "utf8");
    const at = (re) => text.split("\n").findIndex((l) => re.test(l) && !/^\s*#/.test(l));
    const [tests, sync, check] = [at(/npm test/), at(/asdd sync/), at(/asdd check(?![\w-])/)];
    if (!(tests >= 0 && tests < sync && sync < check)) throw new Error(`${process.argv[1]}: tests ${tests}, sync ${sync}, check ${check} out of order`);
    if (!/pull_request:|merge_request_event/.test(text)) throw new Error(`${process.argv[1]} does not run on pull requests`);
  ' "$ROOT/cli/templates/ci/$f"
done
mkdir -p "$MTMP/ci-bad"
CI_OUT="$(asdd install "$MTMP/ci-bad" --ci=jenkins --no-interactive --skip-deps 2>&1 && echo ACCEPTED || true)"
grep -q 'unknown --ci: jenkins (expected github or gitlab)' <<<"$CI_OUT"
if grep -q ACCEPTED <<<"$CI_OUT"; then echo "--ci=jenkins accepted" >&2; exit 1; fi
test -z "$(ls -A "$MTMP/ci-bad")"
mkdir -p "$MTMP/ci-gh"
asdd install "$MTMP/ci-gh" --ci=github --no-interactive --skip-deps >/dev/null
cmp -s "$ROOT/cli/templates/ci/harness-gates.github.yml" "$MTMP/ci-gh/.github/workflows/harness-gates.yml"
test ! -e "$MTMP/ci-gh/.gitlab-ci.yml"
# Project-owned: recorded as a seed, never as a kit file
node -e '
  const v = require(process.argv[1]);
  const rel = ".github/workflows/harness-gates.yml";
  if (!(rel in (v.seeded_files || {}))) throw new Error(`${rel} not recorded as a seed`);
  if (rel in (v.kit_files || {}) || (v.managed_files || []).includes(rel)) throw new Error(`${rel} recorded as kit-owned`);
' "$MTMP/ci-gh/.harness/config/installed-versions.json"
# Create-once: the project's edit survives a rerun with --ci, even with --force
echo '# project edit' >>"$MTMP/ci-gh/.github/workflows/harness-gates.yml"
cp "$MTMP/ci-gh/.github/workflows/harness-gates.yml" "$MTMP/ci-gh.before"
asdd install "$MTMP/ci-gh" --ci=github --force --no-interactive --skip-deps >/dev/null
cmp -s "$MTMP/ci-gh.before" "$MTMP/ci-gh/.github/workflows/harness-gates.yml"
# GitLab: a new .gitlab-ci.yml is the template; an existing one is never touched (the adopter adds the job)
mkdir -p "$MTMP/ci-gl-new"
asdd install "$MTMP/ci-gl-new" --ci=gitlab --no-interactive --skip-deps >/dev/null
cmp -s "$ROOT/cli/templates/ci/harness-gates.gitlab-ci.yml" "$MTMP/ci-gl-new/.gitlab-ci.yml"
test ! -e "$MTMP/ci-gl-new/.github"
mkdir -p "$MTMP/ci-gl"
printf 'test:\n  script: [make test]\n' >"$MTMP/ci-gl/.gitlab-ci.yml"
cp "$MTMP/ci-gl/.gitlab-ci.yml" "$MTMP/ci-gl.before"
GL_OUT="$(asdd install "$MTMP/ci-gl" --ci=gitlab --no-interactive --skip-deps 2>&1)"
grep -q 'cli/templates/ci/harness-gates.gitlab-ci.yml' <<<"$GL_OUT"
cmp -s "$MTMP/ci-gl.before" "$MTMP/ci-gl/.gitlab-ci.yml"
# client-ci-seeds REQ-002: --ci-extras writes the audit workflow and CODEOWNERS once, as project seeds; a bad name
# writes nothing; an existing CODEOWNERS stays and the warning names the kit template
echo "== CI extras: --ci-extras audit,codeowners writes each file once =="
mkdir -p "$MTMP/cx-bad"
CX_OUT="$(asdd install "$MTMP/cx-bad" --ci-extras=audit,jenkins --no-interactive --skip-deps 2>&1 && echo ACCEPTED || true)"
grep -q 'unknown --ci-extras: jenkins (expected audit, codeowners)' <<<"$CX_OUT"
if grep -q ACCEPTED <<<"$CX_OUT"; then echo "--ci-extras=jenkins accepted" >&2; exit 1; fi
test -z "$(ls -A "$MTMP/cx-bad")"
mkdir -p "$MTMP/cx"
asdd install "$MTMP/cx" --ci-extras=audit,codeowners --no-interactive --skip-deps >/dev/null
cmp -s "$ROOT/cli/templates/ci/harness-audit.github.yml" "$MTMP/cx/.github/workflows/harness-audit.yml"
cmp -s "$ROOT/cli/templates/ci/CODEOWNERS.harness" "$MTMP/cx/.github/CODEOWNERS"
test ! -e "$MTMP/cx/.github/workflows/harness-gates.yml"
node -e '
  const v = require(process.argv[1]);
  for (const rel of [".github/workflows/harness-audit.yml", ".github/CODEOWNERS"]) {
    if (!(rel in (v.seeded_files || {}))) throw new Error(`${rel} not recorded as a seed`);
    if ((v.managed_files || []).includes(rel)) throw new Error(`${rel} recorded as kit-owned`);
  }
' "$MTMP/cx/.harness/config/installed-versions.json"
mkdir -p "$MTMP/cx-own/.github" && printf '* @someone\n' >"$MTMP/cx-own/.github/CODEOWNERS"
CX_OUT="$(asdd install "$MTMP/cx-own" --ci-extras=codeowners --no-interactive --skip-deps 2>&1)"
grep -q '.github/CODEOWNERS exists and stays as it is' <<<"$CX_OUT"
grep -q 'cli/templates/ci/CODEOWNERS.harness' <<<"$CX_OUT"
test "$(cat "$MTMP/cx-own/.github/CODEOWNERS")" = '* @someone'
# Upgrade: a .harness/examples/ an older kit installed is removed (provably kit-owned)
mkdir -p "$MTMP/cx-old"
asdd install "$MTMP/cx-old" --no-interactive --skip-deps >/dev/null
mkdir -p "$MTMP/cx-old/.harness/examples"
printf 'example\n' >"$MTMP/cx-old/.harness/examples/harness-gates.yml.example"
for f in contribution-points.json versions.json skill-profile-waivers.json; do cp "$ROOT/.harness/config/$f" "$MTMP/cx-old/.harness/config/$f"; done
node -e '
  const f = process.argv[1]; const v = require(f);
  v.managed_files.push(".harness/examples/harness-gates.yml.example", ".harness/config/contribution-points.json",
    ".harness/config/versions.json", ".harness/config/skill-profile-waivers.json");
  require("fs").writeFileSync(f, JSON.stringify(v, null, 2));
' "$MTMP/cx-old/.harness/config/installed-versions.json"
asdd install "$MTMP/cx-old" --no-interactive --skip-deps >/dev/null
test ! -e "$MTMP/cx-old/.harness/examples"
for f in contribution-points.json versions.json skill-profile-waivers.json; do test ! -e "$MTMP/cx-old/.harness/config/$f"; done
# The upgraded project still syncs and checks with the CLI's own registry and waivers
(cd "$MTMP/cx-old" && asdd sync >/dev/null)
ROOT="$ROOT" node --input-type=module -e '
  const root = process.argv[1];
  for (const m of ["check-skill-profile", "check-skill-fleet"]) {
    const { loadWaivers } = await import(`${process.env.ROOT}/cli/src/harness/${m}.mjs`);
    if (!loadWaivers(root).has(".agents/skills/codegraph")) throw new Error(`${m}: package waivers not read`);
  }
' "$MTMP/cx-old"
# client-ci-seeds REQ-005: templates an older kit installed go when unchanged; an edited or added one stays and wins
mkdir -p "$MTMP/cx-old/.harness/steering/templates"
cp "$ROOT"/cli/steering/templates/* "$MTMP/cx-old/.harness/steering/templates/"
node -e '
  const fs = require("fs"); const crypto = require("crypto"); const [app, iv] = process.argv.slice(1);
  const v = JSON.parse(fs.readFileSync(iv, "utf8")); v.kit_files ??= {};
  for (const f of fs.readdirSync(`${app}/.harness/steering/templates`)) v.managed_files.push(`.harness/steering/templates/${f}`);
  for (const f of fs.readdirSync(`${app}/.harness/steering/templates`))
    v.kit_files[`.harness/steering/templates/${f}`] = crypto.createHash("sha256").update(fs.readFileSync(`${app}/.harness/steering/templates/${f}`)).digest("hex");
  fs.writeFileSync(iv, JSON.stringify(v, null, 2));
' "$MTMP/cx-old" "$MTMP/cx-old/.harness/config/installed-versions.json"
printf '# Our intent\n' >"$MTMP/cx-old/.harness/steering/templates/intent.md"
printf '# Our ADR\n' >"$MTMP/cx-old/.harness/steering/templates/adr.md"
TPL_OUT="$(asdd install "$MTMP/cx-old" --no-interactive --skip-deps 2>&1)"
grep -q "kept as the project's own templates" <<<"$TPL_OUT"
test "$(ls "$MTMP/cx-old/.harness/steering/templates" | sort | tr '\n' ' ')" = 'adr.md intent.md '
test "$(cd "$MTMP/cx-old" && asdd template intent)" = '# Our intent'
grep -q 'Confidence Score' <<<"$(cd "$MTMP/cx-old" && asdd template capability)"
grep -q 'adr.md  (project copy)' <<<"$(cd "$MTMP/cx-old" && asdd template)"
echo "  OK"
# ci-merge-gate REQ-004: doctor warns until a CI file runs asdd check, with the next step; then ok with the file
DOC="$(asdd doctor "$MTMP/ci-gl" 2>&1 || true)"
grep -q '^warn  ci-gate: no CI file runs asdd check' <<<"$DOC"
grep -qF -- 'ci-gl --ci github|gitlab' <<<"$DOC"
grep -q 'required status check' <<<"$DOC"
grep -q '^ok    ci-gate: .github/workflows/harness-gates.yml runs asdd check' <<<"$(asdd doctor "$MTMP/ci-gh" 2>&1 || true)"
grep -q '^ok    ci-gate: .gitlab-ci.yml runs asdd check' <<<"$(asdd doctor "$MTMP/ci-gl-new" 2>&1 || true)"
# check-config is not check
mkdir -p "$MTMP/ci-gh/.github/workflows.keep" && mv "$MTMP/ci-gh/.github/workflows/harness-gates.yml" "$MTMP/ci-gh/.github/workflows.keep/"
printf 'jobs:\n  c:\n    steps:\n      - run: npx asdd check-config\n' >"$MTMP/ci-gh/.github/workflows/config.yaml"
grep -q '^warn  ci-gate' <<<"$(asdd doctor "$MTMP/ci-gh" 2>&1 || true)"
printf '      - run: node cli/bin/asdd.mjs check --record\n' >>"$MTMP/ci-gh/.github/workflows/config.yaml"
grep -q '^ok    ci-gate: .github/workflows/config.yaml runs asdd check' <<<"$(asdd doctor "$MTMP/ci-gh" 2>&1 || true)"
echo "  OK"

# Upgrade of a project that had the old jev module (or a pre-module Jev install): every trace of it goes
echo "== upgrade: the old jev module and the retired jev-gate-server.mjs are removed =="
mkdir -p "$MTMP/legacy-app"
asdd install "$MTMP/legacy-app" --no-interactive --skip-deps >/dev/null 2>&1
assert_no_jev "$MTMP/legacy-app"
mkdir -p "$MTMP/legacy-app/.harness/scripts" "$MTMP/legacy-app/.harness/cli/src/harness" "$MTMP/legacy-app/.harness/cli/dist/harness"
for f in jev-client.mjs jev-gates.mjs; do
  printf '// old kit copy\n' >"$MTMP/legacy-app/.harness/cli/src/harness/$f"
  printf '// old kit copy\n' >"$MTMP/legacy-app/.harness/cli/dist/harness/$f"
  printf '// old kit copy\n' >"$MTMP/legacy-app/.harness/scripts/$f"
done
printf -- '---\ninclusion: auto\n---\n# Jev module\n' >"$MTMP/legacy-app/.harness/steering/jev.md"
# An install by an older kit: the CLI copied into .harness/cli/, and hooks calling that copy
mkdir -p "$MTMP/legacy-app/.harness/cli/bin" "$MTMP/legacy-app/.cursor"
printf '// old kit copy\n' >"$MTMP/legacy-app/.harness/cli/bin/asdd.mjs"
printf '%s\n' '{"version":1,"hooks":{"beforeShellExecution":[{"command":"node .harness/cli/bin/asdd.mjs gate","timeout":30,"failClosed":true}],"stop":[{"command":"node .harness/cli/bin/asdd.mjs verify"}]}}' >"$MTMP/legacy-app/.cursor/hooks.json"
mkdir -p "$MTMP/legacy-app/.agents/mcp" && printf 'old\n' >"$MTMP/legacy-app/.agents/mcp/jev-gate-server.mjs"
# The retired files are provably kit-managed (an old kit recorded them) — the provenance-gated retires then remove them
node -e '
  const fs = require("fs");
  const p = process.argv[1];
  const d = JSON.parse(fs.readFileSync(p, "utf8"));
  d.managed_files = [...new Set([...(d.managed_files ?? []), ".agents/mcp/jev-gate-server.mjs", ".harness/steering/jev.md", ".harness/scripts/jev-client.mjs", ".harness/scripts/jev-gates.mjs"])];
  fs.writeFileSync(p, JSON.stringify(d, null, 2) + "\n");
' "$MTMP/legacy-app/.harness/config/installed-versions.json"
node -e '
  const fs = require("fs");
  const [p, m] = process.argv.slice(1);
  const d = JSON.parse(fs.readFileSync(p, "utf8"));
  d.capabilities.jev = { enabled: true, required: false, required_by: ["shape-up", "product-delivery"], apiKey: "", endpoint: "https://api.typesafe.ai/v1", fallbackPolicy: "fail-closed" };
  d.modules = { ...(d.modules ?? {}), jev: true };
  fs.writeFileSync(p, JSON.stringify(d, null, 2) + "\n");
  const mcp = fs.existsSync(m) ? JSON.parse(fs.readFileSync(m, "utf8")) : { mcpServers: {} };
  mcp.mcpServers["jev-gate"] = { type: "stdio", command: "node", args: [".agents/mcp/jev-gate-server.mjs"], enabled: true };
  fs.writeFileSync(m, JSON.stringify(mcp, null, 2) + "\n");
' "$MTMP/legacy-app/.harness/config/project.json" "$MTMP/legacy-app/.agents/mcp/mcp.json"
asdd install "$MTMP/legacy-app" --runtime=cursor --no-interactive --skip-deps >/dev/null 2>&1
assert_no_jev "$MTMP/legacy-app"
test ! -e "$MTMP/legacy-app/.harness/scripts/jev-gates.mjs"
hook_has "$MTMP/legacy-app/.cursor/hooks.json" "$EXPECT_GATE"
hook_has "$MTMP/legacy-app/.cursor/hooks.json" "$EXPECT_VERIFY"
if grep -q 'harness/cli' "$MTMP/legacy-app/.cursor/hooks.json"; then echo "a hook still calls the old .harness/cli copy" >&2; exit 1; fi
test ! -e "$MTMP/legacy-app/.harness/cli"
(cd "$MTMP/legacy-app" && asdd check-config >/dev/null)
echo "  OK"

echo "== versions: one project version; every refreshed file has an entry =="
VTMP="$(mktemp -d "${TMPDIR:-/tmp}/asdd-versions-test.XXXXXX")"
mkdir -p "$VTMP/app"
HARNESS_TRACE_REFRESH="$VTMP/refresh.log" asdd install "$VTMP/app" \
  --runtime=cursor,claude,opencode,kimi,junie,devin,kiro,codex --modules=all --no-interactive --skip-deps >/dev/null
node -e '
  const fs = require("fs");
  const [pkgPath, versionsPath, tracePath] = process.argv.slice(1);
  const version = require(pkgPath).version;
  const v = require(versionsPath);
  if (v.kit_version !== version) throw new Error(`kit_version ${v.kit_version} != package.json ${version}`);
  const off = Object.entries(v.artifacts).filter(([, ver]) => ver !== version).map(([f]) => f);
  if (off.length) throw new Error(`artifacts not at ${version} (run: asdd kit versions): ${off.join(", ")}`);
  const traced = [...new Set(fs.readFileSync(tracePath, "utf8").split("\n").filter(Boolean))];
  const missing = traced.filter((f) => !(f in v.artifacts));
  if (missing.length) throw new Error(`refreshed but never versioned (add to cli/src/kit/versions.mjs): ${missing.join(", ")}`);
' "$ROOT/package.json" "$ROOT/cli/versions.json" "$VTMP/refresh.log"
rm -rf "$VTMP"

echo "== collision guard: unmanaged same-name files halt (baseline + module sites); dry-run reports; legacy halts =="
CTMP="$(mktemp -d "${TMPDIR:-/tmp}/asdd-guard-test.XXXXXX")"

# Baseline site: consumer file inside a kit-shipped dir, not in managed_files → halt, file untouched
mkdir -p "$CTMP/app/.agents/skills/shape-up" "$CTMP/app/.harness/config"
echo '# consumer notes' >"$CTMP/app/.agents/skills/shape-up/notes.md"
cat >"$CTMP/app/.harness/config/installed-versions.json" <<'EOF'
{"kit_version":"3.0.0","artifacts":{},"managed_files":[".agents/skills/shape-up/SKILL.md"]}
EOF
if asdd install "$CTMP/app" --no-interactive --skip-deps >"$CTMP/baseline.log" 2>&1; then
  echo "expected collision guard to halt on baseline site" >&2; exit 1
fi
grep -q 'collision' "$CTMP/baseline.log"
grep -q 'consumer notes' "$CTMP/app/.agents/skills/shape-up/notes.md"
# --force never bypasses the guard
if asdd install "$CTMP/app" --no-interactive --skip-deps --force >/dev/null 2>&1; then
  echo "expected collision guard to halt even with --force" >&2; exit 1
fi
# --dry-run reports without halting
asdd install "$CTMP/app" --no-interactive --dry-run --skip-deps >"$CTMP/dry.log" 2>&1
grep -qi 'collision' "$CTMP/dry.log"
grep -qi 'dry-run' "$CTMP/dry.log"

# Module site: consumer-authored dir colliding with an http-api skill → halt only when the module copies
# (the consumer variant must itself pass the installed profile/fleet linters —
#  the guard checks provenance, not conformance)
mkdir -p "$CTMP/app2/.agents/skills/api-and-interface-design" "$CTMP/app2/.harness/config"
cat >"$CTMP/app2/.agents/skills/api-and-interface-design/SKILL.md" <<'EOF'
---
name: api-and-interface-design
description: >-
  Consumer-maintained API conventions for this repo. Use when reviewing
  local endpoint conventions. Do NOT use for kit-managed API design work.
---

# Consumer API conventions

Boundary: records local endpoint conventions only — it does not design new
contracts or replace the kit skill.

### Step 1: Record Convention [C1×Remember]

Write the local convention as a checklist entry.

## Verification

- Conventions listed match the endpoints in this repo.

## Escalation Gate

Halt and report **Context → Options → Recommendation → Decision Needed** when
a convention conflicts with the kit API design skill.

## Handoff & Convergence

`None (terminal)` — findings return to the invoking session.
EOF
cat >"$CTMP/app2/.harness/config/installed-versions.json" <<'EOF'
{"kit_version":"3.0.0","artifacts":{},"managed_files":[".agents/skills/shape-up/SKILL.md"]}
EOF
asdd install "$CTMP/app2" --no-interactive --skip-deps >/dev/null 2>&1   # no module → name not copied → proceeds
if asdd install "$CTMP/app2" --no-interactive --modules=http-api --skip-deps >"$CTMP/module.log" 2>&1; then
  echo "expected collision guard to halt on module site" >&2; exit 1
fi
grep -q 'collision' "$CTMP/module.log"
grep -q '# Consumer API conventions' "$CTMP/app2/.agents/skills/api-and-interface-design/SKILL.md"

# Legacy: colliding tree + no manifest → documented halt
mkdir -p "$CTMP/app3/.agents/skills/shape-up"
echo '# consumer' >"$CTMP/app3/.agents/skills/shape-up/notes.md"
if asdd install "$CTMP/app3" --no-interactive --skip-deps >"$CTMP/legacy.log" 2>&1; then
  echo "expected legacy halt" >&2; exit 1
fi
grep -q 'LEGACY INSTALL' "$CTMP/legacy.log"

# Recovery UX: --rehome-colliding-skills moves the colliding dir aside and proceeds
mkdir -p "$CTMP/app4/.agents/skills/shape-up" "$CTMP/app4/.harness/config"
cat >"$CTMP/app4/.agents/skills/shape-up/SKILL.md" <<'EOF'
---
name: shape-up
description: consumer variant
---
# consumer variant
EOF
cat >"$CTMP/app4/.harness/config/installed-versions.json" <<'EOF'
{"kit_version":"3.0.0","artifacts":{},"managed_files":[]}
EOF
asdd install "$CTMP/app4" --no-interactive --skip-deps --rehome-colliding-skills >"$CTMP/rehome.log" 2>&1 \
  || { echo "expected rehome run to succeed" >&2; tail -5 "$CTMP/rehome.log" >&2; exit 1; }
grep -q 'consumer variant' "$CTMP/app4/.agents/skills.local/shape-up/SKILL.md" \
  || { echo "consumer skill not preserved under .agents/skills.local/" >&2; exit 1; }
[[ -f "$CTMP/app4/.agents/skills/shape-up/SKILL.md" ]] \
  || { echo "kit shape-up not installed after rehome" >&2; exit 1; }
grep -q 'name: shape-up' "$CTMP/app4/.agents/skills/shape-up/SKILL.md" \
  || { echo "kit SKILL.md missing after rehome" >&2; exit 1; }
grep -qi 'rehomed' "$CTMP/rehome.log"

rm -rf "$CTMP"
echo "  OK"

echo "== rule collision guard: unmanaged same-name file halts; dry-run reports; unique-name consumer rules survive =="
CTMP="$(mktemp -d "${TMPDIR:-/tmp}/asdd-rule-guard.XXXXXX")"

# Baseline site: consumer file named like a kit source file, not in managed_files → halt, file untouched
mkdir -p "$CTMP/app/.agents/rules" "$CTMP/app/.harness/config"
echo '# consumer rule profile' >"$CTMP/app/.agents/rules/_rule-profile.md"
cat >"$CTMP/app/.harness/config/installed-versions.json" <<'EOF'
{"kit_version":"3.0.0","artifacts":{},"managed_files":[".agents/rules/other.md"]}
EOF
if asdd install "$CTMP/app" --no-interactive --skip-deps >"$CTMP/baseline.log" 2>&1; then
  echo "expected rule collision guard to halt on baseline site" >&2; exit 1
fi
grep -q 'rule.*collision\|collision' "$CTMP/baseline.log"
grep -q 'consumer rule profile' "$CTMP/app/.agents/rules/_rule-profile.md"
# --force never bypasses the guard
if asdd install "$CTMP/app" --no-interactive --skip-deps --force >/dev/null 2>&1; then
  echo "expected rule collision guard to halt even with --force" >&2; exit 1
fi
# --dry-run reports without halting
asdd install "$CTMP/app" --no-interactive --dry-run --skip-deps >"$CTMP/dry.log" 2>&1
grep -qi 'collision' "$CTMP/dry.log"
grep -qi 'dry-run' "$CTMP/dry.log"

# Legacy: colliding file + no manifest → documented halt
mkdir -p "$CTMP/app2/.agents/rules"
echo '# consumer' >"$CTMP/app2/.agents/rules/_rule-profile.md"
if asdd install "$CTMP/app2" --no-interactive --skip-deps >"$CTMP/legacy.log" 2>&1; then
  echo "expected legacy halt" >&2; exit 1
fi
grep -q 'LEGACY INSTALL' "$CTMP/legacy.log"

# Non-colliding consumer rules are never clobbered
mkdir -p "$CTMP/app3/.agents/rules" "$CTMP/app3/.harness/config"
echo '# consumer domain rule' >"$CTMP/app3/.agents/rules/payments.md"
cat >"$CTMP/app3/.harness/config/installed-versions.json" <<'EOF'
{"kit_version":"3.0.0","artifacts":{},"managed_files":[]}
EOF
asdd install "$CTMP/app3" --no-interactive --skip-deps >"$CTMP/clean.log" 2>&1 \
  || { echo "expected clean run with unique-name consumer rule" >&2; tail -5 "$CTMP/clean.log" >&2; exit 1; }
grep -q 'consumer domain rule' "$CTMP/app3/.agents/rules/payments.md"
[[ -f "$CTMP/app3/.agents/rules/_rule-profile.md" ]] \
  || { echo "kit _rule-profile.md not installed" >&2; exit 1; }

rm -rf "$CTMP"
echo "  OK"

echo "OK asdd install smoke test"
