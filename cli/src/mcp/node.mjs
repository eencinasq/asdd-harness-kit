// The Node the kit's MCP servers run on (mcp-user-install REQ-006): an absolute binary of version >= 24.22.1, while the
// CLI itself may run on Node 22. Node built-ins only.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { delimiter, isAbsolute, join, resolve } from 'node:path';

export const MIN_NODE = [24, 22, 1];
export const MIN_NODE_TEXT = MIN_NODE.join('.');

/** [major, minor, patch] of a `x.y.z` / `vx.y.z` string, or null. */
export const parseVersion = (text) => {
  const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(String(text ?? '').trim());
  return m ? m.slice(1, 4).map(Number) : null;
};

/** a >= b for version triples. */
export const atLeast = (a, b) => {
  for (let i = 0; i < 3; i += 1) if (a[i] !== b[i]) return a[i] > b[i];
  return true;
};

/**
 * Runs `<bin>` to ask its version and its own `process.execPath` (a version-manager shim reports the real binary, which
 * is what gets registered: REQ-006 AC1). `{ version, path }`, or null when it does not run as Node.
 */
export function nodeInfoOf(bin) {
  try {
    const out = execFileSync(bin, ['-p', 'process.versions.node + "\\n" + process.execPath'], {
      encoding: 'utf8',
      timeout: 5000,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const [version, path] = out.trim().split('\n');
    return version && path && isAbsolute(path.trim()) ? { version: version.trim(), path: path.trim() } : null;
  } catch {
    return null;
  }
}

/** Absolute `name` executables on `PATH` (in order). */
export function onPath(name, env = process.env, platform = process.platform) {
  const exts = platform === 'win32' ? (env.PATHEXT ?? '.EXE;.CMD').split(';').map((e) => e.toLowerCase()) : [''];
  const out = [];
  for (const dir of String(env.PATH ?? '').split(platform === 'win32' ? ';' : delimiter)) {
    if (!dir || !isAbsolute(dir)) continue;
    for (const ext of exts) {
      const candidate = join(dir, `${name}${ext}`);
      if (existsSync(candidate)) out.push(candidate);
    }
  }
  return out;
}

/** nvm's installed Node binaries, newest first. */
function nvmNodes(env, home) {
  const dir = join(env.NVM_DIR || join(home, '.nvm'), 'versions/node');
  let names;
  try {
    names = readdirSync(dir);
  } catch {
    return [];
  }
  return names
    .map((n) => ({ n, v: parseVersion(n) }))
    .filter((x) => x.v)
    .sort((a, b) => (atLeast(a.v, b.v) ? -1 : 1))
    .map((x) => join(dir, x.n, 'bin', 'node'))
    .filter((p) => existsSync(p));
}

/**
 * The Supported Node: `--node`, else the running Node, else `node` on PATH, else the newest nvm Node — the first whose
 * version is >= 24.22.1. `--node` is final (no fallback).
 * @returns {{ ok: true, path: string, version: string } | { ok: false, message: string }}
 */
export function findNode({ flag, execPath = process.execPath, env = process.env, home, platform = process.platform, infoOf = nodeInfoOf } = {}) {
  if (flag) {
    const given = resolve(flag);
    const info = infoOf(given);
    const v = parseVersion(info?.version);
    if (!v) return { ok: false, message: `--node ${given} does not run as Node (the MCP servers need Node >= ${MIN_NODE_TEXT})` };
    if (!atLeast(v, MIN_NODE)) return { ok: false, message: `--node ${given} is Node ${info.version}; the MCP servers need Node >= ${MIN_NODE_TEXT}` };
    return { ok: true, path: info.path, version: info.version };
  }
  const seen = new Set();
  for (const candidate of [execPath, ...onPath('node', env, platform), ...nvmNodes(env, home)]) {
    if (!candidate || seen.has(candidate)) continue;
    seen.add(candidate);
    const info = candidate === process.execPath ? { version: process.versions.node, path: process.execPath } : infoOf(candidate);
    const v = parseVersion(info?.version);
    if (v && atLeast(v, MIN_NODE)) return { ok: true, path: info.path, version: info.version };
  }
  return {
    ok: false,
    message: `no Node >= ${MIN_NODE_TEXT} found (running ${process.versions.node}; looked at PATH and nvm). Install one, then pass it: asdd mcp install --node /abs/path/to/node`,
  };
}
