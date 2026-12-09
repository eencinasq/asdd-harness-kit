// `asdd mcp install` / `asdd mcp uninstall` (mcp-user-install REQ-003…006, ADR-001): copy the kit's self-contained MCP
// bundles to ~/.asdd/mcp/<version>/ and register spec-drift, knowledge and qa-studio at USER level in Claude Desktop,
// Claude Code and Cursor. Projects keep their empty MCP projection; this never touches a project.
// Installer layer: imports Shared only (paths, ui) and its own modules; main.mjs passes the parsed command line.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { CLI_ROOT, CliError, VERSION } from '../paths.mjs';
import { c, log } from '../ui.mjs';
import {
  CLIENTS,
  SERVERS,
  clientFile,
  parseClients,
  planInstall,
  planRemoval,
  readClientFile,
  referencedVersions,
  writeJsonAtomic,
} from './clients.mjs';
import { findNode, onPath } from './node.mjs';

/** The bundles the package ships (built by cli/src/kit/mcp-bundle.mjs). */
export const BUNDLES_DIR = join(CLI_ROOT, 'mcp/dist');

const LABEL = { add: 'ADD', update: 'UPDATE', replace: 'REPLACE', ok: 'OK', conflict: 'CONFLICT', remove: 'REMOVE', foreign: 'SKIP', absent: 'OK' };
const COLOR = { ADD: c.green, UPDATE: c.yellow, REPLACE: c.yellow, OK: c.dim, CONFLICT: c.red, REMOVE: c.yellow, SKIP: c.yellow };
const paint = (label) => (COLOR[label] ?? ((s) => s))(label.padEnd(8));

/** Real effects; tests replace any of them (NFR-001: a temp HOME, APPDATA, PATH — never the user's files). */
export function defaultDeps(overrides = {}) {
  const env = overrides.env ?? process.env;
  return {
    env,
    home: overrides.home ?? env.HOME ?? env.USERPROFILE ?? homedir(),
    platform: process.platform,
    bundlesDir: BUNDLES_DIR,
    version: VERSION,
    log,
    findNode,
    /** The `claude` CLI on PATH, or null. */
    claude: () => onPath('claude', env, overrides.platform ?? process.platform)[0] ?? null,
    /** Runs `claude <args>`; throws with its stderr on a non-zero exit. */
    runClaude: (bin, args) => execFileSync(bin, args, { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000 }),
    ...overrides,
  };
}

const installRootOf = (deps) => join(deps.home, '.asdd', 'mcp');

/** Kit-entry reach of every client file (all clients, not only the chosen ones). */
function referencedEverywhere(deps, installRoot) {
  const versions = new Set();
  for (const client of CLIENTS) {
    const read = readClientFile(clientFile(client, deps));
    if (read.error) return null; // unknown: keep everything
    for (const v of referencedVersions(read.data, installRoot)) versions.add(v);
  }
  return versions;
}

/** Copies one bundle folder into place through a temporary sibling and a rename. */
function copyBundle(from, to) {
  const tmp = `${to}.asdd-tmp`;
  rmSync(tmp, { recursive: true, force: true });
  cpSync(from, tmp, { recursive: true });
  rmSync(to, { recursive: true, force: true });
  renameSync(tmp, to);
}

/** Applies one client's plan: through the `claude` CLI (Claude Code, when on PATH) or an atomic file write. */
function applyClient(client, plan, { deps, file, claudeBin, entries }) {
  if (client === 'claude-code' && claudeBin) {
    for (const { name, action } of plan.actions) {
      if (action === 'update' || action === 'replace' || action === 'remove') deps.runClaude(claudeBin, ['mcp', 'remove', '--scope', 'user', name]);
      if (action === 'add' || action === 'update' || action === 'replace') {
        deps.runClaude(claudeBin, ['mcp', 'add-json', '--scope', 'user', name, JSON.stringify(plan.entries?.[name] ?? entries[name])]);
      }
    }
    return;
  }
  if (plan.changed) writeJsonAtomic(file, plan.next);
}

function report(deps, client, file, actions, via) {
  deps.log(`${c.bold(client)}  ${file}${via ? ` (via ${via})` : ''}`);
  for (const { name, action } of actions) deps.log(`  ${paint(LABEL[action])} ${name}`);
}

/**
 * `asdd mcp install`. All checks run before the first write (REQ-003 AC6); after them, a failing client is reported
 * and the others still run (AC7).
 * @param {{ values: { client?: string, node?: string, force?: boolean } }} parsed
 * @returns {number}
 */
export function install(parsed, overrides = {}) {
  const deps = defaultDeps(overrides);
  const { clients, unknown } = parseClients(parsed.values.client);
  if (unknown.length || !clients.length) {
    throw new CliError(`unknown client ${unknown.join(', ') || '(none)'}: use --client ${CLIENTS.join(',')}`, 2);
  }
  const missing = SERVERS.filter((s) => !existsSync(join(deps.bundlesDir, s, 'bin', `${s}.mjs`)));
  if (missing.length) {
    throw new CliError(
      `this asdd has no MCP bundles for ${missing.join(', ')} (${deps.bundlesDir}); a published package ships them — in a kit checkout run: node cli/src/kit/mcp-bundle.mjs`,
    );
  }
  const node = deps.findNode({ flag: parsed.values.node, env: deps.env, home: deps.home, platform: deps.platform });
  if (!node.ok) throw new CliError(node.message);

  const installRoot = installRootOf(deps);
  const installDir = join(installRoot, deps.version);
  const entries = Object.fromEntries(SERVERS.map((s) => [s, { command: node.path, args: [join(installDir, s, 'bin', `${s}.mjs`)] }]));
  const claudeBin = clients.includes('claude-code') ? deps.claude() : null;

  const plans = [];
  const problems = [];
  for (const client of clients) {
    const file = clientFile(client, deps);
    const read = readClientFile(file);
    if (read.error) {
      problems.push(`${client}: ${read.error}; fix or move it, then rerun (nothing was written)`);
      continue;
    }
    const plan = planInstall(read.data, entries, { installRoot, force: Boolean(parsed.values.force) });
    for (const { name } of plan.actions.filter((a) => a.action === 'conflict')) {
      problems.push(`${client}: ${file} already has an mcpServers.${name} the kit did not write; remove it or rerun with --force to replace it`);
    }
    plans.push({ client, file, plan });
  }
  if (problems.length) throw new CliError(`asdd mcp install wrote nothing:\n  ${problems.join('\n  ')}`);

  for (const s of SERVERS) copyBundle(join(deps.bundlesDir, s), join(installDir, s));

  let failed = 0;
  for (const { client, file, plan } of plans) {
    const via = client === 'claude-code' && claudeBin ? 'claude mcp --scope user' : '';
    try {
      applyClient(client, plan, { deps, file, claudeBin, entries });
      report(deps, client, file, plan.actions, via);
    } catch (error) {
      failed += 1;
      const detail = String(error.stderr || error.message || error).trim().split('\n')[0];
      deps.log(`${c.red('✗')} ${client}: ${detail}`);
    }
  }

  // REQ-005 AC4: drop older version folders no client entry points into.
  const keep = referencedEverywhere(deps, installRoot);
  if (keep) {
    for (const name of readdirSync(installRoot)) {
      if (name !== deps.version && !keep.has(name)) rmSync(join(installRoot, name), { recursive: true, force: true });
    }
  }
  deps.log(`Node ${node.version} (${node.path}); servers in ${installDir}. Restart the clients to load them.`);
  return failed ? 1 : 0;
}

/**
 * `asdd mcp uninstall`: only kit entries go (REQ-005); the install root goes once no client file references it.
 * @returns {number}
 */
export function uninstall(parsed, overrides = {}) {
  const deps = defaultDeps(overrides);
  const { clients, unknown } = parseClients(parsed.values.client);
  if (unknown.length || !clients.length) {
    throw new CliError(`unknown client ${unknown.join(', ') || '(none)'}: use --client ${CLIENTS.join(',')}`, 2);
  }
  const installRoot = installRootOf(deps);
  const claudeBin = clients.includes('claude-code') ? deps.claude() : null;

  const plans = [];
  const problems = [];
  for (const client of clients) {
    const file = clientFile(client, deps);
    const read = readClientFile(file);
    if (read.error) problems.push(`${client}: ${read.error}; nothing was changed`);
    else plans.push({ client, file, plan: planRemoval(read.data, SERVERS, { installRoot }) });
  }
  if (problems.length) throw new CliError(`asdd mcp uninstall changed nothing:\n  ${problems.join('\n  ')}`);

  let failed = 0;
  for (const { client, file, plan } of plans) {
    const via = client === 'claude-code' && claudeBin ? 'claude mcp --scope user' : '';
    try {
      applyClient(client, plan, { deps, file, claudeBin, entries: {} });
      report(deps, client, file, plan.actions, via);
    } catch (error) {
      failed += 1;
      deps.log(`${c.red('✗')} ${client}: ${String(error.stderr || error.message || error).trim().split('\n')[0]}`);
    }
  }
  const keep = referencedEverywhere(deps, installRoot);
  if (keep && keep.size === 0 && existsSync(installRoot)) {
    rmSync(installRoot, { recursive: true, force: true });
    deps.log(`removed ${installRoot}`);
  }
  return failed ? 1 : 0;
}

/** Entry from main.mjs: `asdd mcp <install|uninstall>` with its parsed options. */
export function run(sub, parsed, overrides) {
  return sub === 'install' ? install(parsed, overrides) : uninstall(parsed, overrides);
}
