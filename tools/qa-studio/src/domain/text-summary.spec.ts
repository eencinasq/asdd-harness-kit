import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { QaFault } from './errors.ts';
import {
	PAGE_LIMIT_BYTES,
	paginateSummary,
	renderSummaryItem,
	type SummaryItem,
	TRUNCATION_MARKER,
	utf8ByteLength,
} from './text-summary.ts';

/** Deterministic PRNG (mulberry32) so the property test is reproducible without a dependency. */
function prng(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

const ALPHABET = ['a', 'Z', '7', ' ', '-', 'é', 'ñ', '€', '中', '文', '😀', '🧪', '\t'];

function randomText(rand: () => number, maxLen: number): string {
	const len = Math.floor(rand() * maxLen);
	let out = '';
	for (let i = 0; i < len; i++) out += ALPHABET[Math.floor(rand() * ALPHABET.length)];
	return out;
}

function randomItems(rand: () => number, index: number): SummaryItem[] {
	const count = Math.floor(rand() * 400);
	const items: SummaryItem[] = [];
	for (let i = 0; i < count; i++) {
		const roll = rand();
		const detailMax = roll < 0.02 ? 12_000 : roll < 0.1 ? 2_000 : 120;
		items.push({ name: `ITEM-${index}-${i}`, detail: rand() < 0.2 ? undefined : randomText(rand, detailMax) });
	}
	return items;
}

describe('D11 text summary paging (design §9, ADR-006)', () => {
	test('REQ-006 c2: byte length is measured in UTF-8 bytes, not characters', () => {
		assert.equal(utf8ByteLength('abc'), 3);
		assert.equal(utf8ByteLength('é'), 2);
		assert.equal(utf8ByteLength('€'), 3);
		assert.equal(utf8ByteLength('😀'), 4);
		assert.equal(PAGE_LIMIT_BYTES, 8192);
	});

	test('REQ-006 c1: an item renders its name and its detail', () => {
		assert.equal(renderSummaryItem({ name: 'TC-001' }), '- TC-001');
		assert.equal(renderSummaryItem({ name: 'TC-001', detail: 'approved' }), '- TC-001: approved');
		assert.equal(renderSummaryItem({ name: 'gap', detail: 'line one\nline two' }), '- gap: line one\n  line two');
	});

	test('REQ-006 c1: a small summary is one page that names every item, with the header and no next-page note', () => {
		const items: SummaryItem[] = [
			{ name: 'TC-001', detail: 'verifiable' },
			{ name: 'TC-002', detail: 'not_verifiable' },
			{ name: 'counts', detail: 'verifiable 1, not_verifiable 1' },
			{ name: 'gap REQ-003', detail: 'no case' },
		];
		const result = paginateSummary(items, { header: 'Project: /work/app (source: --project)' });
		assert.equal(result.pageCount, 1);
		assert.equal(result.pages.length, 1);
		const [page] = result.pages;
		assert.ok(page);
		assert.ok(page.text.startsWith('Project: /work/app (source: --project)\n'));
		for (const item of items) assert.ok(page.text.includes(item.name), `${item.name} named`);
		assert.deepEqual(page.itemIndexes, [0, 1, 2, 3]);
		assert.equal(page.text.includes('qa_next_page'), false);
	});

	test('REQ-006 c2: an empty item list still yields one page', () => {
		const result = paginateSummary([], { header: 'Project: /p' });
		assert.equal(result.pageCount, 1);
		assert.deepEqual(result.pages[0]?.itemIndexes, []);
		assert.equal(result.pages[0]?.text, 'Project: /p');
	});

	test('REQ-006 c2: a 9 KB summary is paged, page 1 is <= 8 KB and states the exact next call', () => {
		const items: SummaryItem[] = Array.from({ length: 90 }, (_, i) => ({
			name: `TC-${String(i + 1).padStart(3, '0')}`,
			detail: 'x'.repeat(90),
		}));
		const result = paginateSummary(items, { header: 'Project: /p', resultId: 'r-42' });
		assert.ok(result.pageCount >= 2);
		const first = result.pages[0];
		assert.ok(first);
		assert.ok(utf8ByteLength(first.text) <= PAGE_LIMIT_BYTES);
		assert.ok(first.text.includes('qa_next_page {"result_id":"r-42","page":2}'), first.text.slice(-200));
		const last = result.pages[result.pageCount - 1];
		assert.ok(last);
		assert.equal(last.text.includes('qa_next_page'), false);
		for (const page of result.pages) assert.ok(page.text.startsWith('Project: /p\n'));
	});

	test('REQ-006 c2: an oversized item is truncated with a marker on its own page and never split', () => {
		const items: SummaryItem[] = [
			{ name: 'A', detail: 'small' },
			{ name: 'HUGE', detail: '€'.repeat(5000) },
			{ name: 'B', detail: 'small' },
		];
		const result = paginateSummary(items, { header: 'Project: /p', resultId: 'r1' });
		const hugePage = result.pages.find((p) => p.itemIndexes.includes(1));
		assert.ok(hugePage);
		assert.deepEqual(hugePage.itemIndexes, [1]);
		assert.deepEqual(hugePage.truncatedIndexes, [1]);
		assert.ok(hugePage.text.includes(TRUNCATION_MARKER));
		assert.ok(hugePage.text.includes('- HUGE: '));
		assert.ok(utf8ByteLength(hugePage.text) <= PAGE_LIMIT_BYTES);
		assert.equal(hugePage.text.includes('�'), false);
		for (const page of result.pages) assert.ok(utf8ByteLength(page.text) <= PAGE_LIMIT_BYTES);
	});

	test('REQ-006 c2: a header that leaves no room for an item is a fault', () => {
		assert.throws(
			() => paginateSummary([{ name: 'x' }], { header: 'h'.repeat(PAGE_LIMIT_BYTES) }),
			(error: unknown) => error instanceof QaFault && error.code === 'INTERNAL',
		);
	});

	test('REQ-006 c2: property: every page <= 8,192 bytes and every item on exactly one page (multibyte, random lists)', () => {
		for (let run = 0; run < 150; run++) {
			const rand = prng(1000 + run);
			const items = randomItems(rand, run);
			const header = `Project: /work/${randomText(rand, 40)} (source: cwd)`;
			const resultId = rand() < 0.5 ? `res-${run}` : undefined;
			const result = paginateSummary(items, { header, resultId });

			assert.equal(result.pageCount, result.pages.length);
			assert.ok(result.pageCount >= 1);
			const seen = new Array<number>(items.length).fill(0);
			result.pages.forEach((page, p) => {
				assert.equal(page.page, p + 1);
				assert.ok(utf8ByteLength(page.text) <= PAGE_LIMIT_BYTES, `run ${run} page ${p + 1} too large`);
				assert.ok(page.text.startsWith(header));
				if (p < result.pageCount - 1) {
					assert.ok(page.text.includes(`"page":${p + 2}}`), `run ${run} page ${p + 1} states the next call`);
				}
				for (const i of page.itemIndexes) {
					seen[i] = (seen[i] ?? 0) + 1;
					const item = items[i];
					assert.ok(item);
					assert.ok(page.text.includes(`- ${item.name}`), `run ${run}: ${item.name} named on its page`);
				}
			});
			seen.forEach((n, i) => {
				assert.equal(n, 1, `run ${run}: item ${i} appears on exactly one page`);
			});
			const order = result.pages.flatMap((p) => [...p.itemIndexes]);
			assert.deepEqual(
				order,
				items.map((_, i) => i),
			);
		}
	});

	test('REQ-006 c2: a custom limit is honoured byte-exactly', () => {
		const items: SummaryItem[] = Array.from({ length: 50 }, (_, i) => ({ name: `I${i}`, detail: '中文😀'.repeat(5) }));
		const result = paginateSummary(items, { header: 'H', limitBytes: 512, resultId: 'r' });
		assert.ok(result.pageCount > 1);
		for (const page of result.pages) assert.ok(utf8ByteLength(page.text) <= 512);
	});
});
