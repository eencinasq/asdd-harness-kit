// `asdd doctor [dir] [--json]`: what the kit needs on this machine and, in a project, the state of its install.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';

import { parseCommand } from './harness/commands.mjs';
import { describe, ignoreReport } from './install/ignored.mjs';
import { fileHash, filesUnder } from './install/context.mjs';
import { isKit, VERSION } from './paths.mjs';
import { localAsdd, versionFit } from './pin.mjs';
import { CLAUDE_MD_IMPORT } from './install/claude-md.mjs';

/** Runtimes whose install wires a kit verify hook (Claude Code and Devin Stop, Cursor and Kiro stop, OpenCode idle). */
const VERIFY_HOOK_RUNTIMES = ['claude', 'cursor', 'kiro', 'opencode', 'devin', 'codex'];

/**
 * Instruction files a runtime reads instead of the root AGENTS.md (runtime-native-hooks REQ-007).
 * `runtime` null: Codex reads AGENTS.override.md whether or not the kit installed a Codex layer.
 */
const AGENTS_SHADOWS = [
  { file: '.junie/AGENTS.md', runtime: 'junie', who: 'Junie' },
  { file: '.kimi-code/AGENTS.md', runtime: 'kimi', who: 'Kimi Code' },
  { file: 'AGENTS.override.md', runtime: null, who: 'Codex' },
];

/** Shadow files present in `dir` that never point at the root AGENTS.md, so the runtime skips the kit INIT. */
export function agentsShadows(dir, runtimes = []) {
  return AGENTS_SHADOWS.filter(({ file, runtime }) => (runtime === null || runtimes.includes(runtime)) && existsSync(join(dir, file)))
    .filter(({ file }) => {
      try {
        return !/AGENTS\.md/.test(readFileSync(join(dir, file), 'utf8'));
      } catch {
        return true;
      }
    });
}

const MIN_NODE = 22;

const readJson = (file) => {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};

const version = (cmd, args = ['--version']) => {
  const res = spawnSync(cmd, args, { encoding: 'utf8' });
  if (res.status !== 0 && res.error) return null;
  if (res.status !== 0) return null;
  const line = `${res.stdout || res.stderr}`.trim().split('\n')[0];
  return line || null;
};

const SEMGREP_CONFIGS = ['.semgrep.yml', '.semgrep.yaml', 'semgrep.yml', '.semgrep/architecture.yml'];

// A CI line that runs `asdd check` (asdd, asdd-harness-kit, or the kit's cli/bin/asdd.mjs), not `asdd check-config`.
const RUNS_CHECK = /^(?!\s*#).*\basdd(?:-harness-kit|\.mjs)?\s+check(?![\w-])/m;

/** The first GitHub workflow or .gitlab-ci.yml that runs `asdd check`, or null (other CI providers are not read). */
export function ciGateFile(dir) {
  const workflows = join(dir, '.github/workflows');
  const files = existsSync(workflows)
    ? readdirSync(workflows).filter((f) => /\.ya?ml$/.test(f)).sort().map((f) => `.github/workflows/${f}`)
    : [];
  if (existsSync(join(dir, '.gitlab-ci.yml'))) files.push('.gitlab-ci.yml');
  return files.find((rel) => {
    try {
      return RUNS_CHECK.test(readFileSync(join(dir, rel), 'utf8'));
    } catch {
      return false;
    }
  }) ?? null;
}

/**
 * Codex trust (runtime-codex, CX-1): Codex ignores a project's .codex/ until the user trusts it, and runs each hook only
 * after the user approves it; both live in the user's ~/.codex/config.toml (CODEX_HOME), which the kit only reads.
 * An approval is keyed `<root>/.codex/hooks.json:<event>:<group>:<hook>` (live capture). A key present for every kit
 * hook counts as approved; Codex also re-asks when a hook's command changes, which only Codex can tell.
 * @returns {{ trusted: boolean, hooksApproved: boolean, unapproved: string[] }}
 */
export function codexTrust(dir, env = process.env) {
  let text = '';
  try {
    text = readFileSync(join(env.CODEX_HOME || join(homedir(), '.codex'), 'config.toml'), 'utf8');
  } catch {
    text = '';
  }
  const roots = [...new Set([dir, (() => { try { return realpathSync(dir); } catch { return dir; } })()])];
  const esc = (p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const trusted = roots.some((r) => new RegExp(`^\\[projects\\."${esc(r)}"\\]\\s*\\n(?:[^\\[].*\\n)*?\\s*trust_level\\s*=\\s*"trusted"`, 'm').test(text));
  const snake = (event) => event.replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase();
  const kit = [];
  for (const [event, groups] of Object.entries(readJson(join(dir, '.codex/hooks.json'))?.hooks ?? {})) {
    (Array.isArray(groups) ? groups : []).forEach((g, i) =>
      (g?.hooks ?? []).forEach((h, j) => {
        if (/ --owner=codex\b/.test(String(h?.command ?? ''))) kit.push(`${snake(event)}:${i}:${j}`);
      }));
  }
  const unapproved = kit.filter((key) => !roots.some((r) => text.includes(`[hooks.state."${r}/.codex/hooks.json:${key}"]`)));
  return { trusted, hooksApproved: unapproved.length === 0, unapproved };
}

/** @returns {{ id: string, level: 'ok'|'warn'|'fail', detail: string }[]} */
export function checks(dir) {
  const out = [];
  const add = (id, level, detail) => out.push({ id, level, detail });
  const node = process.versions.node.split('.').map(Number);

  add('node', node[0] >= MIN_NODE ? 'ok' : 'fail', node[0] >= MIN_NODE ? process.versions.node : `${process.versions.node}; the kit needs Node.js ${MIN_NODE} or newer`);
  const git = version('git');
  add('git', git ? 'ok' : 'fail', git ?? 'not found; install git');
  const npm = version('npm');
  add('npm', npm ? 'ok' : 'warn', npm ? `npm ${npm}` : 'not found; needed only for npx asdd-harness-kit');

  const codegraph = version('codegraph');
  const semgrepBin = process.env.HARNESS_SEMGREP || 'semgrep';
  const semgrep = version(semgrepBin);

  const project = readJson(join(dir, '.harness/config/project.json'));
  // Codegraph: agents explore code through the codegraph skill (the CLI). A project can require it.
  const cgRequired = project?.capabilities?.codegraph?.required === true;
  const cgMissing = cgRequired ? 'fail' : 'warn';
  if (!codegraph) {
    add('codegraph', cgMissing, `not found; the codegraph skill needs it: npm i -g codegraph${cgRequired ? ' (capabilities.codegraph.required)' : ''}`);
  } else if (!existsSync(join(dir, '.codegraph'))) {
    add('codegraph', project ? cgMissing : 'ok', project ? `codegraph ${codegraph} but no .codegraph/ index here; run: codegraph init` : `codegraph ${codegraph}`);
  } else {
    add('codegraph', 'ok', `codegraph ${codegraph}, index .codegraph/ present (codegraph status for freshness)`);
  }

  // Semgrep: architecture / audit scans (asdd audit, spec-drift verify_architecture_rules). A project can require it.
  const sgRequired = project?.capabilities?.semgrep?.required === true;
  const sgMissing = sgRequired ? 'fail' : 'warn';
  const configPath = SEMGREP_CONFIGS.find((rel) => existsSync(join(dir, rel)));
  if (!semgrep) {
    add(
      'semgrep',
      sgMissing,
      `not found; install Semgrep for architecture scans (pipx install semgrep, or set HARNESS_SEMGREP)${sgRequired ? ' (capabilities.semgrep.required)' : ''}`,
    );
  } else if (project && !configPath) {
    add(
      'semgrep',
      'ok',
      `${semgrepBin} ${semgrep}; no .semgrep.yml here — audit can generate rules from architecture bindings`,
    );
  } else if (configPath) {
    add('semgrep', 'ok', `${semgrepBin} ${semgrep}, config ${configPath}`);
  } else {
    add('semgrep', 'ok', `${semgrepBin} ${semgrep}`);
  }

  // GitHub CLI: only needed for `asdd install --pr` (ASDD_GH overrides the binary).
  const ghBin = process.env.ASDD_GH || 'gh';
  const gh = version(ghBin);
  const ghRequired = project?.capabilities?.gh?.required === true;
  const ghMissing = ghRequired ? 'fail' : 'warn';
  if (!gh) {
    add(
      'gh',
      ghMissing,
      `not found; needed for asdd install --pr (install GitHub CLI, or set ASDD_GH)${ghRequired ? ' (capabilities.gh.required)' : ''}`,
    );
  } else {
    add('gh', 'ok', `${ghBin} ${gh}`);
  }

  if (!project) {
    add('project', 'warn', `${dir} has no .harness/config/project.json; run: asdd install ${dir}`);
    return out;
  }
  if (existsSync(join(dir, '.harness/.installing'))) {
    add('install', 'fail', 'an install was interrupted (.harness/.installing); review git status, then: asdd install --force');
  }
  const record = readJson(join(dir, '.harness/config/installed-versions.json'));
  if (record?.skipped_files?.length) {
    add('changed', 'warn', `${record.skipped_files.length} kit file(s) changed here were not updated: ${record.skipped_files.slice(0, 3).join(', ')}${record.skipped_files.length > 3 ? ', …' : ''} (asdd install --force takes the kit version)`);
  } else if (record && !record.kit_files) {
    add('changed', 'warn', 'this install predates file hashes; run asdd install once so changed kit files are protected and asdd uninstall works');
  }
  // The kit repo's .agents/ and cli/ are its sources, not installed artifacts — the ownership report is for projects.
  if (record && !isKit(dir)) {
    const managed = new Set(record.managed_files ?? []);
    const seeded = new Set(Object.keys(record.seeded_files ?? {}));
    const edited = Object.entries(record.kit_files ?? {})
      .filter(([rel, hash]) => existsSync(join(dir, rel)) && fileHash(join(dir, rel)) !== hash)
      .map(([rel]) => rel);
    if (edited.length) {
      add('kit-files', 'warn', `${edited.length} kit file(s) carry project edits: ${edited.slice(0, 3).join(', ')}${edited.length > 3 ? ', …' : ''} — asdd install leaves them, --force restores the kit version`);
    }
    const unmanaged = ['.agents/agents', '.agents/skills', '.agents/rules', '.agents/mcp']
      .flatMap((d) => (existsSync(join(dir, d)) ? filesUnder(join(dir, d)).map((f) => `${d}/${f}`) : []))
      .filter((rel) => !managed.has(rel) && !seeded.has(rel));
    if (unmanaged.length) {
      add('kit-dirs', 'warn', `${unmanaged.length} file(s) inside kit-owned dirs were never kit-installed: ${unmanaged.slice(0, 3).join(', ')}${unmanaged.length > 3 ? ', …' : ''} — they stay the project's; install collision guards may halt on them`);
    } else {
      add('kit-dirs', 'ok', 'every file inside kit-owned dirs is kit-installed or a project seed');
    }
  }
  // asdd is a Node package, never copied into the project: its devDependency (pinned by the lockfile), or a global one.
  const installed = project.kit?.version ?? null;
  const onPath = (process.env.PATH ?? '').split(delimiter).some((d) => existsSync(join(d, 'asdd')));
  const local = localAsdd(dir);
  if (existsSync(join(dir, 'cli/steering/domain-layer.md')) && existsSync(join(dir, 'cli/bin/asdd.mjs'))) {
    add('cli', 'ok', 'kit repo: it runs cli/ itself (node cli/bin/asdd.mjs); its .harness/ is installed from cli/ (asdd kit self)');
  } else if (local) {
    const fit = versionFit(local.version, installed);
    add('cli', fit.level, `devDependency asdd ${local.version} (node_modules/asdd-harness-kit; hooks and a global asdd run it)${fit.level === 'ok' ? '' : `: ${fit.message}`}`);
  } else if (onPath) {
    const fit = versionFit(VERSION, installed);
    add('cli', fit.level, `global asdd ${VERSION} (no devDependency; hooks run the asdd on the PATH)${fit.level === 'ok' ? '' : `: ${fit.message}`}`);
  } else {
    add('cli', 'fail', 'asdd is not installed for this project, so its hooks fail closed: npm i -D asdd-harness-kit (pinned per project) or npm i -g asdd-harness-kit');
  }
  if (existsSync(join(dir, '.harness/cli'))) add('legacy-cli', 'warn', '.harness/cli/ is a CLI copy from an older kit; asdd install removes it (asdd is a Node package now)');
  // Committed harness files a .gitignore rule hides never reach the other clones (or CI).
  const ignored = ignoreReport(dir, Array.isArray(project.runtimes) ? project.runtimes : []);
  if (ignored.harness.length) {
    add('gitignore', 'fail', `ignored, so never committed: ${describe(ignored.harness)}; remove those rules from .gitignore`);
  } else if (ignored.runtime.length) {
    add('gitignore', 'warn', `runtime hook files are ignored, so other clones run without the hooks: ${describe(ignored.runtime)}`);
  } else {
    add('gitignore', 'ok', 'no ignore rule hides a committed harness file');
  }
  if (existsSync(join(dir, '.harness/scripts'))) add('legacy', 'warn', '.harness/scripts/ is still there (pre-CLI layout); asdd install removes the kit files there');
  add('kit', installed === VERSION ? 'ok' : 'warn', installed === VERSION ? `installed ${installed}` : `installed ${installed ?? 'unknown'}, this CLI is ${VERSION}; run: asdd install ${dir}`);
  // runtime-boot-dispatch REQ-003: Claude Code loads AGENTS.md (the INIT) only when CLAUDE.md imports it.
  if (Array.isArray(project.runtimes) && project.runtimes.includes('claude')) {
    const claudeMd = join(dir, 'CLAUDE.md');
    const text = existsSync(claudeMd) ? readFileSync(claudeMd, 'utf8') : '';
    const imports = text.split('\n').some((line) => line.trim() === CLAUDE_MD_IMPORT);
    add(
      'claude-md',
      imports ? 'ok' : 'warn',
      imports
        ? 'CLAUDE.md imports AGENTS.md, so Claude Code loads the INIT every session'
        : `CLAUDE.md does not import AGENTS.md, so Claude Code reads the INIT only if the model chooses to: add a line ${CLAUDE_MD_IMPORT}`,
    );
  }
  // runtime-codex: without trust Codex ignores .codex/ (MCP, agents, hooks); without approval its hooks never run.
  if ((project.runtimes ?? []).includes('codex')) {
    const { trusted, hooksApproved, unapproved } = codexTrust(dir);
    add(
      'codex-trust',
      trusted && hooksApproved ? 'ok' : 'warn',
      !trusted
        ? 'Codex does not trust this project, so it ignores .codex/ (MCP, agents, hooks): run codex here, choose to trust it, then approve the hooks'
        : !hooksApproved
          ? `Codex trusts this project but ${unapproved.length} kit hook(s) are not approved (${unapproved.join(', ')}), so they never run: open codex here and approve them`
          : 'Codex trusts this project and the kit hooks are approved',
    );
  }
  // REQ-007: a runtime-local instruction file that wins over AGENTS.md hides the INIT. The kit never edits it.
  for (const { file, who } of agentsShadows(dir, project.runtimes ?? [])) {
    add('agents-shadow', 'warn', `${file} exists and does not reference AGENTS.md, so ${who} reads it instead of the kit INIT: add a line that points to the root AGENTS.md`);
  }
  // Merge gate: without a CI job that runs asdd check, nothing blocks a merge. The kit reports; branch protection stays the adopter's.
  const gate = ciGateFile(dir);
  // Runtimes in VERIFY_HOOK_RUNTIMES get a kit verify hook (→ asdd verify); the others rely on CI alone.
  const verifyHook = (project.runtimes ?? []).some((r) => VERIFY_HOOK_RUNTIMES.includes(r));
  add(
    'ci-gate',
    gate ? 'ok' : 'warn',
    gate
      ? `${gate} runs asdd check (make that job a required status check so a failure blocks the merge)`
      : `no CI file runs asdd check, so nothing blocks a merge${verifyHook ? '' : ', and no installed runtime has a kit verify hook, so nothing checks this project automatically'}: asdd install ${dir} --ci github|gitlab (or copy .harness/examples/harness-gates.*.example), then make the job a required status check`,
  );
  add('bindings', project.bindings_complete ? 'ok' : 'warn', project.bindings_complete ? 'complete' : 'still stubs; fill .harness/steering/{product,structure,tech,domain-layer.project,quality-gates.project}.md');

  // The knowledge index needs no npm package: node:sqlite is built into Node >= 22.5 (else the JSONL backend).
  const sqlite = node[0] > 22 || (node[0] === 22 && node[1] >= 5);
  add('knowledge', sqlite ? 'ok' : 'warn', sqlite ? 'node:sqlite built in (no npm packages needed)' : `Node ${process.versions.node} has no node:sqlite: the knowledge index stays on JSONL`);
  if (existsSync(join(dir, '.harness/node_modules'))) {
    add('harness-deps', 'warn', '.harness/node_modules is left from an older kit; asdd install removes it (the harness needs no npm packages)');
  }
  return out;
}

/** @returns {number} exit status: 1 when any check fails */
export function doctor(argv) {
  const { values, args } = parseCommand('doctor', argv);
  const { json } = values;
  const dir = resolve(args.dir ?? '.');
  const results = checks(dir);
  const failed = results.some((r) => r.level === 'fail');
  if (json) process.stdout.write(`${JSON.stringify({ version: VERSION, dir, ok: !failed, checks: results })}\n`);
  else for (const { id, level, detail } of results) process.stdout.write(`${level === 'ok' ? 'ok  ' : level === 'warn' ? 'warn' : 'FAIL'}  ${id}: ${detail}\n`);
  return failed ? 1 : 0;
}
