// The MCP clients `asdd mcp install` registers the kit's servers in, at user level (mcp-user-install REQ-003…005):
// where each keeps its user config, and pure JSON planning over its `mcpServers`. Node built-ins only.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative } from 'node:path';

export const CLIENTS = ['claude-desktop', 'claude-code', 'cursor'];
export const SERVERS = ['spec-drift', 'knowledge', 'qa-studio'];

/** The user config file of `client` (REQ-003 Definitions). */
export function clientFile(client, { home, platform = process.platform, env = process.env }) {
  switch (client) {
    case 'claude-desktop':
      if (platform === 'darwin') return join(home, 'Library/Application Support/Claude/claude_desktop_config.json');
      if (platform === 'win32') return join(env.APPDATA || join(home, 'AppData/Roaming'), 'Claude/claude_desktop_config.json');
      return join(env.XDG_CONFIG_HOME || join(home, '.config'), 'Claude/claude_desktop_config.json');
    case 'claude-code':
      // Claude Code (CLI and the desktop app's Code tab) keeps user-scope servers at the top of ~/.claude.json.
      return env.CLAUDE_CONFIG_DIR ? join(env.CLAUDE_CONFIG_DIR, '.claude.json') : join(home, '.claude.json');
    case 'cursor':
      return join(home, '.cursor/mcp.json');
    default:
      throw new Error(`unknown client ${client}`);
  }
}

/** Parsed `--client` list (default: every client); unknown names are returned apart. */
export function parseClients(value) {
  const names = value ? String(value).split(',').map((s) => s.trim()).filter(Boolean) : CLIENTS;
  return { clients: [...new Set(names)].filter((n) => CLIENTS.includes(n)), unknown: names.filter((n) => !CLIENTS.includes(n)) };
}

/**
 * Reads a client file: `{ data }` (an empty object when missing), or `{ error }` when it exists but is not a JSON
 * object. The content is never echoed (it may hold tokens, NFR-002).
 */
export function readClientFile(path) {
  let text;
  try {
    text = readFileSync(path, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return { data: {}, exists: false };
    return { error: `${path} cannot be read (${error.code ?? 'error'})` };
  }
  try {
    const data = JSON.parse(text);
    if (!data || typeof data !== 'object' || Array.isArray(data)) return { error: `${path} is not a JSON object` };
    if (data.mcpServers !== undefined && (typeof data.mcpServers !== 'object' || data.mcpServers === null || Array.isArray(data.mcpServers))) {
      return { error: `${path}: mcpServers is not an object` };
    }
    return { data, exists: true };
  } catch {
    return { error: `${path} is not valid JSON` };
  }
}

/** True when `path` lies inside `root`. */
export const inside = (path, root) => {
  const rel = relative(root, String(path));
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel);
};

/** A kit entry: its first argument lies inside the install root (~/.asdd/mcp). */
export const isKitEntry = (entry, installRoot) => Boolean(entry && Array.isArray(entry.args) && entry.args.length && inside(entry.args[0], installRoot));

const normalize = (e) => ({
  type: e?.type ?? 'stdio',
  command: e?.command,
  args: e?.args ?? [],
  env: e?.env && Object.keys(e.env).length ? e.env : {},
});

/** Same launch: command, args, env (absent = empty) and type (absent = stdio). */
export const sameEntry = (a, b) => JSON.stringify(normalize(a)) === JSON.stringify(normalize(b));

/**
 * Plans the registration of `entries` ({ name → entry }) in a client file's data. Pure.
 * @returns {{ actions: { name: string, action: 'add'|'update'|'ok'|'replace'|'conflict' }[], next: object, changed: boolean, entries: object }}
 */
export function planInstall(data, entries, { installRoot, force = false }) {
  const servers = { ...(data.mcpServers ?? {}) };
  const actions = [];
  const planned = {};
  for (let [name, entry] of Object.entries(entries)) {
    const current = servers[name];
    let action;
    if (current === undefined) action = 'add';
    else if (!isKitEntry(current, installRoot)) action = force ? 'replace' : 'conflict';
    else {
      // A kit entry keeps the env the user pinned in it (HARNESS_ROOT, QA_STUDIO_PROJECT_ROOT) across upgrades.
      if (current.env && Object.keys(current.env).length) entry = { ...entry, env: current.env };
      action = sameEntry(current, entry) ? 'ok' : 'update';
    }
    if (action === 'add' || action === 'update' || action === 'replace') servers[name] = entry;
    planned[name] = entry;
    actions.push({ name, action });
  }
  const changed = actions.some((a) => ['add', 'update', 'replace'].includes(a.action));
  return { actions, next: changed ? { ...data, mcpServers: servers } : data, changed, entries: planned };
}

/**
 * Plans the removal of the kit entries named `names` from a client file's data. Pure.
 * @returns {{ actions: { name: string, action: 'remove'|'foreign'|'absent' }[], next: object, changed: boolean }}
 */
export function planRemoval(data, names, { installRoot }) {
  const servers = { ...(data.mcpServers ?? {}) };
  const actions = [];
  for (const name of names) {
    const current = servers[name];
    let action = 'absent';
    if (current !== undefined) action = isKitEntry(current, installRoot) ? 'remove' : 'foreign';
    if (action === 'remove') delete servers[name];
    actions.push({ name, action });
  }
  const changed = actions.some((a) => a.action === 'remove');
  return { actions, next: changed ? { ...data, mcpServers: servers } : data, changed };
}

/** The `~/.asdd/mcp/<version>` folders a client file's kit entries point into. */
export function referencedVersions(data, installRoot) {
  const out = new Set();
  for (const entry of Object.values(data?.mcpServers ?? {})) {
    if (!isKitEntry(entry, installRoot)) continue;
    out.add(relative(installRoot, entry.args[0]).split(/[\\/]/)[0]);
  }
  return out;
}

/** Writes JSON through a temporary file and a rename, creating missing folders (REQ-004 AC5). */
export function writeJsonAtomic(path, data) {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.asdd-${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`);
  renameSync(tmp, path);
}
