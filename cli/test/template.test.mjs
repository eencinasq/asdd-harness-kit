// client-ci-seeds REQ-005: `asdd template` serves the artifact templates from the CLI; a project's own copy wins.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const KIT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const BIN = join(KIT_ROOT, 'cli/bin/asdd.mjs');
const asdd = (cwd, ...args) => spawnSync(process.execPath, [BIN, 'template', ...args], { cwd, encoding: 'utf8' });
const project = (fn) => () => {
  const dir = mkdtempSync(join(tmpdir(), 'asdd-template-'));
  try {
    fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

test('REQ-005: lists every shipped template', project((dir) => {
  const r = asdd(dir);
  assert.equal(r.status, 0);
  assert.deepEqual(r.stdout.trim().split('\n'), readdirSync(join(KIT_ROOT, 'cli/steering/templates')).sort());
}));

test('REQ-005: prints a template by name, with or without its extension', project((dir) => {
  const kit = readFileSync(join(KIT_ROOT, 'cli/steering/templates/capability.md'), 'utf8');
  assert.equal(asdd(dir, 'capability').stdout, kit);
  assert.equal(asdd(dir, 'capability.md').stdout, kit);
  assert.equal(asdd(dir, 'slice-manifest').status, 0);
}));

test('REQ-005: --out writes a new file and never overwrites', project((dir) => {
  assert.equal(asdd(dir, 'intent', '--out', '.harness/specs/s1/intent.md').status, 0);
  const out = join(dir, '.harness/specs/s1/intent.md');
  assert.equal(readFileSync(out, 'utf8'), readFileSync(join(KIT_ROOT, 'cli/steering/templates/intent.md'), 'utf8'));
  writeFileSync(out, 'mine\n');
  const again = asdd(dir, 'intent', '--out', '.harness/specs/s1/intent.md');
  assert.equal(again.status, 1);
  assert.equal(readFileSync(out, 'utf8'), 'mine\n');
}));

test('REQ-005: a project copy at .harness/steering/templates wins and is listed as such', project((dir) => {
  mkdirSync(join(dir, '.harness/steering/templates'), { recursive: true });
  writeFileSync(join(dir, '.harness/steering/templates/intent.md'), '# ours\n');
  assert.equal(asdd(dir, 'intent').stdout, '# ours\n');
  assert.match(asdd(dir).stdout, /^intent\.md {2}\(project copy\)$/m);
}));

test('REQ-005: an unknown name is a usage error that names the known templates', project((dir) => {
  const r = asdd(dir, 'nope');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /unknown template: nope \(known: .*capability\.md/);
  assert.ok(!existsSync(join(dir, '.harness')));
}));
