// mcp-user-install REQ-003…007, NFR-001: `asdd mcp install|uninstall` against a temporary HOME, APPDATA,
// CLAUDE_CONFIG_DIR and PATH only. No test reads or writes the real client files or the real ~/.asdd.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { clientFile, isKitEntry, parseClients, planInstall } from '../src/mcp/clients.mjs';
import { install, uninstall } from '../src/mcp/install.mjs';
import { findNode } from '../src/mcp/node.mjs';

const KIT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const SERVERS = ['spec-drift', 'knowledge', 'qa-studio'];
const tmps = [];
after(() => {
  for (const t of tmps) rmSync(t, { recursive: true, force: true });
});

/** A sandbox: fake home, bin dir (PATH), bundles; never the real ones. */
function sandbox() {
  const root = mkdtempSync(join(tmpdir(), 'asdd-mcp-'));
  tmps.push(root);
  const home = join(root, 'home');
  const bin = join(root, 'bin');
  const bundles = join(root, 'bundles');
  mkdirSync(home, { recursive: true });
  mkdirSync(bin, { recursive: true });
  for (const s of SERVERS) {
    mkdirSync(join(bundles, s, 'bin'), { recursive: true });
    writeFileSync(join(bundles, s, 'bin', `${s}.mjs`), `// ${s}\n`);
  }
  const env = { HOME: home, PATH: bin, APPDATA: join(home, 'AppData/Roaming') };
  const lines = [];
  const deps = {
    env,
    home,
    platform: 'darwin',
    bundlesDir: bundles,
    version: '9.9.9',
    log: (l) => lines.push(l),
    findNode: () => ({ ok: true, path: '/opt/node24/bin/node', version: '24.22.3' }),
  };
  return { root, home, bin, bundles, env, deps, lines };
}

const files = (home) => ({
  'claude-desktop': join(home, 'Library/Application Support/Claude/claude_desktop_config.json'),
  'claude-code': join(home, '.claude.json'),
  cursor: join(home, '.cursor/mcp.json'),
});
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const opts = (values = {}) => ({ values });

/** A fake `claude` CLI: records its argv and applies add-json/remove to $HOME/.claude.json like the real one. */
function fakeClaude(bin, { fail = false } = {}) {
  const log = join(bin, 'claude.log');
  writeFileSync(
    join(bin, 'claude'),
    `#!${process.execPath}
const fs = require('fs'); const path = require('path');
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify(process.argv.slice(2)) + '\\n');
if (${fail}) { process.stderr.write('claude: boom\\n'); process.exit(3); }
const file = path.join(process.env.HOME, '.claude.json');
const data = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
data.mcpServers ??= {};
const [, cmd, , scope, name, json] = process.argv.slice(2);
if (scope !== 'user') process.exit(9);
if (cmd === 'add-json') data.mcpServers[name] = { type: 'stdio', ...JSON.parse(json), env: {} };
if (cmd === 'remove') delete data.mcpServers[name];
fs.writeFileSync(file, JSON.stringify(data, null, 2));
`,
  );
  chmodSync(join(bin, 'claude'), 0o755);
  return () => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
}

test('mcp-user-install REQ-003 AC1/AC2: install copies the bundles and registers the three servers in every client', () => {
  const s = sandbox();
  assert.equal(install(opts(), s.deps), 0);
  const dir = join(s.home, '.asdd/mcp/9.9.9');
  for (const srv of SERVERS) assert.ok(existsSync(join(dir, srv, 'bin', `${srv}.mjs`)), `${srv} copied`);
  for (const [client, file] of Object.entries(files(s.home))) {
    const servers = readJson(file).mcpServers;
    assert.deepEqual(Object.keys(servers).sort(), [...SERVERS].sort(), client);
    for (const srv of SERVERS) {
      assert.deepEqual(servers[srv], { command: '/opt/node24/bin/node', args: [join(dir, srv, 'bin', `${srv}.mjs`)] }, `${client} ${srv}`);
    }
  }
});

test('mcp-user-install REQ-004 AC1/AC2: other servers and keys stay; a second run rewrites nothing', () => {
  const s = sandbox();
  const cursor = files(s.home).cursor;
  mkdirSync(dirname(cursor), { recursive: true });
  const original = { theme: 'dark', mcpServers: { github: { command: 'gh-mcp', env: { TOKEN: 'secret-value' } } } };
  writeFileSync(cursor, JSON.stringify(original));
  assert.equal(install(opts({ client: 'cursor' }), s.deps), 0);
  const after1 = readJson(cursor);
  assert.equal(after1.theme, 'dark');
  assert.deepEqual(after1.mcpServers.github, original.mcpServers.github);
  assert.ok(!s.lines.join('\n').includes('secret-value'), 'NFR-002: no file content is printed');
  const bytes = readFileSync(cursor, 'utf8');
  const mtime = statSync(cursor).mtimeMs;
  s.lines.length = 0;
  assert.equal(install(opts({ client: 'cursor' }), s.deps), 0);
  assert.equal(readFileSync(cursor, 'utf8'), bytes);
  assert.equal(statSync(cursor).mtimeMs, mtime, 'not rewritten');
  assert.equal(s.lines.filter((l) => /^\s+\S*OK/.test(l)).length, 3, s.lines.join('\n'));
});

test('mcp-user-install REQ-004 AC3, REQ-003 AC6: a foreign same-name entry blocks every write unless --force', () => {
  const s = sandbox();
  const cursor = files(s.home).cursor;
  mkdirSync(dirname(cursor), { recursive: true });
  writeFileSync(cursor, JSON.stringify({ mcpServers: { knowledge: { command: 'node', args: ['/my/kit/tools/knowledge/bin/knowledge.mjs'] } } }));
  const before = readFileSync(cursor, 'utf8');
  assert.throws(() => install(opts(), s.deps), (e) => e.code === 1 && /mcpServers\.knowledge/.test(e.message) && /--force/.test(e.message));
  assert.equal(readFileSync(cursor, 'utf8'), before);
  assert.ok(!existsSync(join(s.home, '.asdd')), 'no bundle copied');
  assert.ok(!existsSync(files(s.home)['claude-code']), 'no other client written');
  assert.equal(install(opts({ force: true }), s.deps), 0);
  assert.match(readJson(cursor).mcpServers.knowledge.args[0], /\.asdd\/mcp\/9\.9\.9\/knowledge/);
});

test('mcp-user-install REQ-004 AC4: an invalid client file is left alone and nothing is written', () => {
  const s = sandbox();
  const desktop = files(s.home)['claude-desktop'];
  mkdirSync(dirname(desktop), { recursive: true });
  writeFileSync(desktop, '{ not json');
  assert.throws(() => install(opts(), s.deps), (e) => e.code === 1 && /not valid JSON/.test(e.message));
  assert.equal(readFileSync(desktop, 'utf8'), '{ not json');
  assert.ok(!existsSync(files(s.home).cursor));
});

test('mcp-user-install REQ-003 AC3, REQ-004 AC2: Claude Code goes through `claude mcp add-json --scope user`; a rerun calls nothing', () => {
  const s = sandbox();
  const calls = fakeClaude(s.bin);
  assert.equal(install(opts({ client: 'claude-code' }), s.deps), 0);
  const adds = calls().filter((a) => a[1] === 'add-json');
  assert.equal(adds.length, 3);
  for (const a of adds) assert.deepEqual(a.slice(0, 4), ['mcp', 'add-json', '--scope', 'user']);
  assert.deepEqual(Object.keys(readJson(files(s.home)['claude-code']).mcpServers).sort(), [...SERVERS].sort());
  const n = calls().length;
  assert.equal(install(opts({ client: 'claude-code' }), s.deps), 0);
  assert.equal(calls().length, n, 'no claude call on the second run');
});

test('mcp-user-install REQ-003 AC7: a failing client is reported, the others are still registered, exit 1', () => {
  const s = sandbox();
  fakeClaude(s.bin, { fail: true });
  assert.equal(install(opts(), s.deps), 1);
  assert.match(s.lines.join('\n'), /claude-code: claude: boom/);
  assert.ok(readJson(files(s.home).cursor).mcpServers['spec-drift']);
  assert.ok(readJson(files(s.home)['claude-desktop']).mcpServers['spec-drift']);
});

test('mcp-user-install REQ-005: uninstall removes only kit entries, then the install root once nothing references it', () => {
  const s = sandbox();
  assert.equal(install(opts(), s.deps), 0);
  const cursor = files(s.home).cursor;
  const data = readJson(cursor);
  data.mcpServers.mine = { command: 'x' };
  writeFileSync(cursor, JSON.stringify(data));
  assert.equal(uninstall(opts({ client: 'cursor' }), s.deps), 0);
  assert.deepEqual(Object.keys(readJson(cursor).mcpServers), ['mine']);
  assert.ok(existsSync(join(s.home, '.asdd/mcp')), 'other clients still reference it');
  assert.equal(uninstall(opts(), s.deps), 0);
  assert.ok(!existsSync(join(s.home, '.asdd/mcp')), 'install root removed');
  for (const f of Object.values(files(s.home))) assert.deepEqual(Object.keys(readJson(f).mcpServers).filter((k) => SERVERS.includes(k)), []);
});

test('mcp-user-install REQ-005 AC2: uninstall keeps a same-name entry the kit did not write', () => {
  const s = sandbox();
  const cursor = files(s.home).cursor;
  mkdirSync(dirname(cursor), { recursive: true });
  writeFileSync(cursor, JSON.stringify({ mcpServers: { 'spec-drift': { command: 'node', args: ['/kit/tools/spec-drift/bin/spec-drift.mjs'] } } }));
  assert.equal(uninstall(opts({ client: 'cursor' }), s.deps), 0);
  assert.ok(readJson(cursor).mcpServers['spec-drift']);
  assert.match(s.lines.join('\n'), /SKIP\s+spec-drift/);
});

test('mcp-user-install REQ-004 AC6: an env pin the user added to a kit entry survives a reinstall and an upgrade', () => {
  const s = sandbox();
  assert.equal(install(opts({ client: 'cursor' }), s.deps), 0);
  const cursor = files(s.home).cursor;
  const data = readJson(cursor);
  data.mcpServers['qa-studio'].env = { QA_STUDIO_PROJECT_ROOT: '/work/app' };
  writeFileSync(cursor, JSON.stringify(data));
  assert.equal(install(opts({ client: 'cursor' }), s.deps), 0);
  assert.deepEqual(readJson(cursor).mcpServers['qa-studio'].env, { QA_STUDIO_PROJECT_ROOT: '/work/app' });
  assert.equal(install(opts({ client: 'cursor' }), { ...s.deps, version: '9.9.10' }), 0);
  const entry = readJson(cursor).mcpServers['qa-studio'];
  assert.match(entry.args[0], /9\.9\.10/);
  assert.deepEqual(entry.env, { QA_STUDIO_PROJECT_ROOT: '/work/app' });
});

test('mcp-user-install REQ-005 AC4: install prunes older version folders no client references', () => {
  const s = sandbox();
  assert.equal(install(opts(), s.deps), 0);
  mkdirSync(join(s.home, '.asdd/mcp/1.0.0/knowledge'), { recursive: true });
  assert.equal(install(opts(), { ...s.deps, version: '9.9.10' }), 0);
  assert.ok(!existsSync(join(s.home, '.asdd/mcp/1.0.0')));
  assert.ok(!existsSync(join(s.home, '.asdd/mcp/9.9.9')), 'every client moved to 9.9.10');
  assert.ok(existsSync(join(s.home, '.asdd/mcp/9.9.10/qa-studio')));
});

test('mcp-user-install REQ-003 AC4/AC5: unknown client exits 2, missing bundles exit 1, nothing written', () => {
  const s = sandbox();
  assert.throws(() => install(opts({ client: 'vscode' }), s.deps), (e) => e.code === 2 && /claude-desktop,claude-code,cursor/.test(e.message));
  rmSync(join(s.bundles, 'qa-studio'), { recursive: true });
  assert.throws(() => install(opts(), s.deps), (e) => e.code === 1 && /qa-studio/.test(e.message) && /mcp-bundle\.mjs/.test(e.message));
  assert.ok(!existsSync(join(s.home, '.asdd')));
  assert.ok(!existsSync(files(s.home).cursor));
});

test('mcp-user-install REQ-006: Supported Node — --node is final, shims register the real binary, nvm newest wins', () => {
  const s = sandbox();
  const fake = (name, version, real) => {
    const p = join(s.root, name);
    writeFileSync(p, `#!/bin/sh\necho ${version}\necho ${real}\n`);
    chmodSync(p, 0o755);
    return p;
  };
  const old = fake('old-node', '22.23.3', '/old/node');
  const shim = fake('shim-node', '24.22.1', '/real/v24/bin/node');
  assert.match(findNode({ flag: old, home: s.home, env: s.env }).message, /is Node 22\.23\.3; the MCP servers need Node >= 24\.22\.1/);
  assert.match(findNode({ flag: join(s.root, 'nope'), home: s.home, env: s.env }).message, /does not run as Node/);
  assert.deepEqual(findNode({ flag: shim, home: s.home, env: s.env }), { ok: true, path: '/real/v24/bin/node', version: '24.22.1' });
  // No --node: the running Node is skipped when too old (a fake execPath), PATH, then nvm newest first.
  const nvm = join(s.root, 'nvm');
  for (const [v, real] of [['v24.22.1', '/n/24.22.1'], ['v24.22.3', '/n/24.22.3'], ['v22.23.3', '/n/22']]) {
    mkdirSync(join(nvm, 'versions/node', v, 'bin'), { recursive: true });
    const p = join(nvm, 'versions/node', v, 'bin/node');
    writeFileSync(p, `#!/bin/sh\necho ${v.slice(1)}\necho ${real}\n`);
    chmodSync(p, 0o755);
  }
  const found = findNode({ execPath: old, home: s.home, env: { PATH: s.bin, NVM_DIR: nvm } });
  assert.deepEqual(found, { ok: true, path: '/n/24.22.3', version: '24.22.3' });
  const none = findNode({ execPath: old, home: s.home, env: { PATH: s.bin, NVM_DIR: join(s.root, 'none') } });
  assert.equal(none.ok, false);
  assert.match(none.message, /no Node >= 24\.22\.1 found.*--node/);
});

test('mcp-user-install REQ-003 Definitions: client files per OS; --client parsing; kit entries by install root', () => {
  const home = '/h';
  assert.equal(clientFile('claude-desktop', { home, platform: 'win32', env: { APPDATA: 'C:/Users/u/AppData/Roaming' } }), join('C:/Users/u/AppData/Roaming', 'Claude/claude_desktop_config.json'));
  assert.equal(clientFile('claude-desktop', { home, platform: 'linux', env: {} }), '/h/.config/Claude/claude_desktop_config.json');
  assert.equal(clientFile('claude-code', { home, env: { CLAUDE_CONFIG_DIR: '/cfg' } }), '/cfg/.claude.json');
  assert.equal(clientFile('cursor', { home, env: {} }), '/h/.cursor/mcp.json');
  assert.deepEqual(parseClients('cursor, vscode'), { clients: ['cursor'], unknown: ['vscode'] });
  assert.ok(isKitEntry({ args: ['/h/.asdd/mcp/1/knowledge/bin/knowledge.mjs'] }, '/h/.asdd/mcp'));
  assert.ok(!isKitEntry({ args: ['/h/.asdd/mcpx/knowledge.mjs'] }, '/h/.asdd/mcp'));
  // A claude-written entry (type stdio, empty env) equals the planned one: no update.
  const entry = { command: '/n', args: ['/h/.asdd/mcp/1/knowledge/bin/knowledge.mjs'] };
  const plan = planInstall({ mcpServers: { knowledge: { type: 'stdio', ...entry, env: {} } } }, { knowledge: entry }, { installRoot: '/h/.asdd/mcp' });
  assert.deepEqual(plan.actions, [{ name: 'knowledge', action: 'ok' }]);
});

test('mcp-user-install REQ-007 AC1: the CLI dispatches mcp install|uninstall with a fake HOME (end to end)', { skip: !existsSync(join(KIT, 'cli/mcp/dist/qa-studio/bin/qa-studio.mjs')) && 'no built bundles (node cli/src/kit/mcp-bundle.mjs)' }, () => {
  const s = sandbox();
  const node = join(s.root, 'node24');
  writeFileSync(node, `#!/bin/sh\necho 24.22.9\necho /usr/local/bin/node24\n`);
  chmodSync(node, 0o755);
  const env = { HOME: s.home, PATH: s.bin, APPDATA: s.env.APPDATA, NO_COLOR: '1' };
  const asdd = (args) => spawnSync(process.execPath, [join(KIT, 'cli/bin/asdd.mjs'), ...args], { env, encoding: 'utf8', cwd: s.root });
  const help = asdd(['mcp', 'install', '--help']);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /--client <list>/);
  assert.equal(asdd(['mcp', 'install', '--client', 'nope']).status, 2);
  const r = asdd(['mcp', 'install', '--client', 'cursor', '--node', node]);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const entry = readJson(files(s.home).cursor).mcpServers.knowledge;
  assert.equal(entry.command, '/usr/local/bin/node24');
  assert.ok(existsSync(entry.args[0]));
  const u = asdd(['mcp', 'uninstall', '--client', 'cursor']);
  assert.equal(u.status, 0, u.stderr);
  assert.ok(!existsSync(join(s.home, '.asdd/mcp')));
});
