import assert from 'node:assert/strict';
import * as nodeFs from 'node:fs/promises';
import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { QaRefusal } from '../domain/errors.ts';
import {
	createHarnessRequirementsSource,
	type HarnessFs,
	HarnessRequirementsSource,
	parseRequirementsMarkdown,
} from './harness-requirements.ts';

const CHECKOUT_MD = `# Requirements: checkout

## EARS Requirements

### REQ-001: Pay with a saved card (MUST)

**Category:** FEATURE
**Description:** The shopper pays with a saved card.

**Acceptance Criteria (EARS):**
- c1. When the shopper picks a saved card, the shop shall charge it.
- c2. If the card is expired, then the shop shall refuse it and name the card,
  with a continuation line.

**Open:** none.

### REQ-002 — Refund an order (P2)
**Event-driven:** When the clerk refunds, the shop shall pay back.

- c1. While a refund runs, the shop shall lock the order.

## Acceptance Criteria
### AC-001 — REQ-001
**Given** a saved card **When** paying **Then** charged.
`;

type Call = { readonly op: string; readonly path: string };

/** A real node:fs/promises wrapped to record every call (the spied fs of REQ-009 c3). */
function spyFs(): { readonly fs: HarnessFs; readonly calls: Call[] } {
	const calls: Call[] = [];
	const fs: HarnessFs = {
		stat: (p) => {
			calls.push({ op: 'stat', path: String(p) });
			return nodeFs.stat(p);
		},
		lstat: (p) => {
			calls.push({ op: 'lstat', path: String(p) });
			return nodeFs.lstat(p);
		},
		readdir: (p) => {
			calls.push({ op: 'readdir', path: String(p) });
			return nodeFs.readdir(p);
		},
		readFile: (p) => {
			calls.push({ op: 'readFile', path: String(p) });
			return nodeFs.readFile(p);
		},
		realpath: (p) => {
			calls.push({ op: 'realpath', path: String(p) });
			return nodeFs.realpath(p);
		},
	};
	return { fs, calls };
}

function rel(root: string, p: string): string {
	return relative(root, p).split(sep).join('/');
}

let base: string;

async function tree(name: string, files: Record<string, string>): Promise<string> {
	const root = join(base, name);
	await mkdir(root, { recursive: true });
	for (const [path, content] of Object.entries(files)) {
		const full = join(root, path);
		await mkdir(join(full, '..'), { recursive: true });
		await writeFile(full, content);
	}
	return realpath(root);
}

before(async () => {
	base = await mkdtemp(join(tmpdir(), 'qa-studio-ad05-'));
});

after(async () => {
	await rm(base, { recursive: true, force: true });
});

describe('AD05 harness requirements adapter', () => {
	test('REQ-009 c3: no .harness/specs gives available false and reads nothing under .harness', async () => {
		const root = await tree('no-specs', {
			'.harness/state/secret.json': '{}',
			'.harness/PROGRESS.md': '# progress',
			'qa/readme.md': 'x',
		});
		const { fs, calls } = spyFs();
		const listing = await new HarnessRequirementsSource(root, fs).list();
		assert.deepEqual(listing, { available: false });
		assert.deepEqual(
			calls.map((c) => ({ op: c.op, path: rel(root, c.path) })),
			[{ op: 'stat', path: '.harness/specs' }],
		);
	});

	test('REQ-009 c3: a .harness/specs that is a file is not a directory: available false, nothing read', async () => {
		const root = await tree('specs-file', { '.harness/specs': 'not a folder' });
		const { fs, calls } = spyFs();
		assert.deepEqual(await new HarnessRequirementsSource(root, fs).list(), { available: false });
		assert.deepEqual(
			calls.map((c) => c.op),
			['stat'],
		);
	});

	test('REQ-009 c3: a project without .harness at all gives available false', async () => {
		const root = await tree('plain', { 'package.json': '{}' });
		assert.deepEqual(await createHarnessRequirementsSource({ root }).list(), { available: false });
	});

	test('REQ-009 c2, REQ-007 c2: only .harness/specs/*/requirements.md files are opened', async () => {
		const root = await tree('full', {
			'.harness/specs/checkout/requirements.md': CHECKOUT_MD,
			'.harness/specs/checkout/design.md': '### REQ-999: not a requirement file',
			'.harness/specs/checkout/capability.md': 'x',
			'.harness/specs/checkout/adr/ADR-001-x.md': 'x',
			'.harness/specs/notes.md': '### REQ-998: top-level file',
			'.harness/specs/empty-slice/tasks.md': 'x',
			'.harness/state/slices/checkout/sessions/001.json': '{}',
			'.harness/PROGRESS.md': 'x',
		});
		const { fs, calls } = spyFs();
		const listing = await new HarnessRequirementsSource(root, fs).list();
		assert.equal(listing.available, true);
		const reads = calls.filter((c) => c.op === 'readFile').map((c) => rel(root, c.path));
		assert.deepEqual(reads, ['.harness/specs/checkout/requirements.md']);
		for (const call of calls) {
			const p = rel(root, call.path);
			if (p === '' || p === '.') continue;
			assert.ok(
				p === '.harness/specs' || /^\.harness\/specs\/[^/]+(\/requirements\.md)?$/.test(p),
				`unexpected ${call.op} of ${p}`,
			);
		}
		assert.ok(
			calls.filter((c) => c.op === 'readdir').every((c) => rel(root, c.path) === '.harness/specs'),
			'only .harness/specs is listed',
		);
	});

	test('REQ-009 c1: each REQ-NNN is offered as <slice-id>.REQ-NNN with its title and cN criteria', async () => {
		const root = await tree('refs', {
			'.harness/specs/checkout/requirements.md': CHECKOUT_MD,
			'.harness/specs/qa-studio/requirements.md': '### REQ-009: Harness adapter (SHOULD)\n\n- c1. Where x, y.\n',
		});
		const listing = await createHarnessRequirementsSource({ root }).list();
		assert.equal(listing.available, true);
		if (!listing.available) return;
		assert.deepEqual(listing.unreadable, []);
		assert.deepEqual(
			listing.entries.map((e) => e.ref),
			['checkout.REQ-001', 'checkout.REQ-002', 'qa-studio.REQ-009'],
		);
		const [first, second] = listing.entries;
		assert.deepEqual(first, {
			sliceId: 'checkout',
			reqId: 'REQ-001',
			ref: 'checkout.REQ-001',
			title: 'Pay with a saved card (MUST)',
			criteria: [
				{ key: 'c1', text: 'When the shopper picks a saved card, the shop shall charge it.' },
				{
					key: 'c2',
					text: 'If the card is expired, then the shop shall refuse it and name the card,\nwith a continuation line.',
				},
			],
		});
		assert.equal(second?.title, 'Refund an order (P2)');
		assert.deepEqual(second?.criteria, [{ key: 'c1', text: 'While a refund runs, the shop shall lock the order.' }]);
	});

	test('REQ-009 c1: a slice filter reads only that slice requirements file', async () => {
		const root = await tree('filter', {
			'.harness/specs/checkout/requirements.md': CHECKOUT_MD,
			'.harness/specs/billing/requirements.md': '### REQ-001: Bill\n- c1. x\n',
		});
		const { fs, calls } = spyFs();
		const listing = await new HarnessRequirementsSource(root, fs).list('billing');
		assert.equal(listing.available, true);
		if (!listing.available) return;
		assert.deepEqual(
			listing.entries.map((e) => e.ref),
			['billing.REQ-001'],
		);
		assert.deepEqual(
			calls.filter((c) => c.op === 'readFile').map((c) => rel(root, c.path)),
			['.harness/specs/billing/requirements.md'],
		);
	});

	test('REQ-009 c1: an unsafe slice filter is refused before any read under .harness', async () => {
		const root = await tree('unsafe', { '.harness/specs/a/requirements.md': '### REQ-001: A\n' });
		const { fs, calls } = spyFs();
		const source = new HarnessRequirementsSource(root, fs);
		for (const bad of ['../state', 'Checkout', 'a/b', '.', '']) {
			await assert.rejects(
				source.list(bad),
				(err: unknown) => err instanceof QaRefusal && err.code === 'REQUIREMENT_REF_UNSAFE',
			);
		}
		assert.deepEqual(calls, []);
	});

	test('REQ-009 c1: slice folders whose name is not a safe slice id are skipped unread', async () => {
		const root = await tree('bad-slice', {
			'.harness/specs/Bad Slice/requirements.md': '### REQ-001: x\n',
			'.harness/specs/ok/requirements.md': '### REQ-001: ok\n',
		});
		const { fs, calls } = spyFs();
		const listing = await new HarnessRequirementsSource(root, fs).list();
		assert.ok(listing.available);
		if (!listing.available) return;
		assert.deepEqual(
			listing.entries.map((e) => e.ref),
			['ok.REQ-001'],
		);
		assert.ok(!calls.some((c) => c.path.includes('Bad Slice')));
	});

	test('REQ-009 c2: a requirements.md symlinked outside the root is named unreadable, not read', async () => {
		const root = await tree('symlink', { '.harness/specs/ok/requirements.md': '### REQ-001: ok\n' });
		const outside = join(base, 'outside.md');
		await writeFile(outside, '### REQ-001: leaked\n');
		await mkdir(join(root, '.harness/specs/evil'), { recursive: true });
		await symlink(outside, join(root, '.harness/specs/evil/requirements.md'));
		const { fs, calls } = spyFs();
		const listing = await new HarnessRequirementsSource(root, fs).list();
		assert.ok(listing.available);
		if (!listing.available) return;
		assert.deepEqual(
			listing.entries.map((e) => e.ref),
			['ok.REQ-001'],
		);
		assert.deepEqual(listing.unreadable, [
			{ path: '.harness/specs/evil/requirements.md', reason: 'not a regular file inside the project' },
		]);
		assert.ok(!calls.some((c) => c.op === 'readFile' && c.path.includes('evil')));
	});

	test('REQ-009 c2: an oversized requirements.md is named unreadable and the rest is listed', async () => {
		const root = await tree('big', {
			'.harness/specs/big/requirements.md': `### REQ-001: big\n${'x'.repeat(2_000)}\n`,
			'.harness/specs/ok/requirements.md': '### REQ-001: ok\n',
		});
		const listing = await createHarnessRequirementsSource({ root, maxBytes: 1_000 }).list();
		assert.ok(listing.available);
		if (!listing.available) return;
		assert.deepEqual(
			listing.entries.map((e) => e.ref),
			['ok.REQ-001'],
		);
		assert.deepEqual(listing.unreadable, [{ path: '.harness/specs/big/requirements.md', reason: 'too large' }]);
	});

	test('REQ-009 c1: an empty .harness/specs is available with no entries', async () => {
		const root = await tree('empty', {});
		await mkdir(join(root, '.harness/specs'), { recursive: true });
		assert.deepEqual(await createHarnessRequirementsSource({ root }).list(), {
			available: true,
			entries: [],
			unreadable: [],
		});
	});
});

describe('parseRequirementsMarkdown', () => {
	test('REQ-009 c1: parses colon and dash headings and ignores AC-NNN headings', () => {
		const entries = parseRequirementsMarkdown('checkout', CHECKOUT_MD);
		assert.deepEqual(
			entries.map((e) => [e.reqId, e.title, e.criteria.length]),
			[
				['REQ-001', 'Pay with a saved card (MUST)', 2],
				['REQ-002', 'Refund an order (P2)', 1],
			],
		);
	});

	test('REQ-009 c1: keeps only cN criteria and none when the section has no list', () => {
		const md = '## REQ-010: Bare\nJust text.\n\n## REQ-011: Mixed\n- note without key\n- c3. Real one\n';
		const entries = parseRequirementsMarkdown('s', md);
		assert.deepEqual(entries[0]?.criteria, []);
		assert.deepEqual(entries[1]?.criteria, [{ key: 'c3', text: 'Real one' }]);
	});

	test('REQ-009 c1: a repeated REQ id keeps the first section only', () => {
		const entries = parseRequirementsMarkdown('s', '### REQ-001: A\n- c1. a\n### REQ-001: B\n- c1. b\n');
		assert.deepEqual(
			entries.map((e) => e.title),
			['A'],
		);
	});

	test('REQ-009 c1: entries are frozen plain records', () => {
		const [entry] = parseRequirementsMarkdown('s', '### REQ-001: A\n- c1. a\n');
		assert.ok(Object.isFrozen(entry));
		assert.ok(Object.isFrozen(entry?.criteria));
	});
});
