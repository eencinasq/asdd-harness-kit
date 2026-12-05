import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { QaRefusal } from '../domain/errors.ts';
import { isRequirementRef } from '../domain/requirement-ref.ts';
import type { RequirementEntry, RequirementsListing, RequirementsSource } from '../ports/index.ts';
import { RequirementsService } from './requirements.service.ts';

/** Fake P05 source: records every call and answers with a fixed listing. */
function sourceOf(listing: RequirementsListing): RequirementsSource & { calls: (string | undefined)[] } {
	const calls: (string | undefined)[] = [];
	return {
		calls,
		list: async (sliceId?: string) => {
			calls.push(sliceId);
			if (!listing.available || sliceId === undefined) return listing;
			return { ...listing, entries: listing.entries.filter((entry) => entry.sliceId === sliceId) };
		},
	};
}

function entry(sliceId: string, reqId: string, title: string, keys: string[] = ['c1']): RequirementEntry {
	return {
		sliceId,
		reqId,
		ref: `${sliceId}.${reqId}`,
		title,
		criteria: keys.map((key) => ({ key, text: `${reqId} ${key} text` })),
	};
}

const CHECKOUT_2 = entry('checkout', 'REQ-002', 'Pay by card', ['c1', 'c2']);
const CHECKOUT_1 = entry('checkout', 'REQ-001', 'Add to cart');
const SEARCH_1 = entry('search', 'REQ-001', 'Find a product');

const AVAILABLE: RequirementsListing = {
	available: true,
	entries: [SEARCH_1, CHECKOUT_2, CHECKOUT_1],
	unreadable: [{ path: 'specs/broken/requirements.md', reason: 'not found' }],
};

describe('A09 requirements service (REQ-009)', () => {
	test('REQ-009 c1: offers each harness requirement as a slice-qualified <slice-id>.REQ-NNN reference', async () => {
		const service = new RequirementsService(sourceOf(AVAILABLE));
		const answer = await service.list();
		assert.equal(answer.available, true);
		assert.ok(answer.available);
		assert.deepEqual(
			answer.references.map((reference) => reference.ref),
			['checkout.REQ-001', 'checkout.REQ-002', 'search.REQ-001'],
		);
		for (const reference of answer.references) {
			assert.ok(isRequirementRef(reference.ref), `${reference.ref} is a single safe path segment`);
		}
	});

	test('REQ-009 c1: each reference carries its title and criteria', async () => {
		const answer = await new RequirementsService(sourceOf(AVAILABLE)).list();
		assert.ok(answer.available);
		const card = answer.references.find((reference) => reference.ref === 'checkout.REQ-002');
		assert.deepEqual(card, {
			ref: 'checkout.REQ-002',
			title: 'Pay by card',
			criteria: [
				{ key: 'c1', text: 'REQ-002 c1 text' },
				{ key: 'c2', text: 'REQ-002 c2 text' },
			],
		});
	});

	test('REQ-009 c1: the same REQ-NNN in two slices gives two distinct references', async () => {
		const answer = await new RequirementsService(sourceOf(AVAILABLE)).list();
		assert.ok(answer.available);
		const refs: string[] = answer.references.map((reference) => reference.ref);
		assert.ok(refs.includes('checkout.REQ-001'));
		assert.ok(refs.includes('search.REQ-001'));
		assert.equal(new Set(refs).size, refs.length);
	});

	test('REQ-009 c1: the slice argument narrows the references to that slice', async () => {
		const source = sourceOf(AVAILABLE);
		const answer = await new RequirementsService(source).list('search');
		assert.deepEqual(source.calls, ['search']);
		assert.ok(answer.available);
		assert.equal(answer.slice, 'search');
		assert.deepEqual(
			answer.references.map((reference) => reference.ref),
			['search.REQ-001'],
		);
	});

	test('REQ-009 c1: the reference is rebuilt from the slice and REQ id, not taken from the source as given', async () => {
		const tampered: RequirementsListing = {
			available: true,
			entries: [{ ...CHECKOUT_1, ref: '../escape' }],
			unreadable: [],
		};
		const answer = await new RequirementsService(sourceOf(tampered)).list();
		assert.ok(answer.available);
		assert.deepEqual(
			answer.references.map((reference) => reference.ref),
			['checkout.REQ-001'],
		);
	});

	test('REQ-009 c1: an entry whose slice or REQ id is malformed is not offered', async () => {
		const malformed: RequirementsListing = {
			available: true,
			entries: [entry('Bad Slice', 'REQ-001', 'x'), entry('checkout', 'REQ-1', 'y'), CHECKOUT_1],
			unreadable: [],
		};
		const answer = await new RequirementsService(sourceOf(malformed)).list();
		assert.ok(answer.available);
		assert.deepEqual(
			answer.references.map((reference) => reference.ref),
			['checkout.REQ-001'],
		);
	});

	test('REQ-009 c1: requirement files the source could not read are named, not fatal', async () => {
		const answer = await new RequirementsService(sourceOf(AVAILABLE)).list();
		assert.ok(answer.available);
		assert.deepEqual(answer.unreadable, [{ path: 'specs/broken/requirements.md', reason: 'not found' }]);
	});

	test('REQ-009 c1: an unsafe slice argument is refused before the source is asked', async () => {
		const source = sourceOf(AVAILABLE);
		await assert.rejects(new RequirementsService(source).list('../other'), (error: unknown) => {
			assert.ok(error instanceof QaRefusal);
			assert.equal(error.code, 'REQUIREMENT_REF_UNSAFE');
			assert.ok(error.named.some((item) => item.name === '../other'));
			return true;
		});
		assert.deepEqual(source.calls, []);
	});

	test('REQ-009 c3: without harness specs the answer says available false plainly, with no error', async () => {
		const source = sourceOf({ available: false });
		const answer = await new RequirementsService(source).list();
		assert.equal(answer.available, false);
		assert.ok(!answer.available);
		assert.match(answer.message, /not available/);
		assert.equal('references' in answer, false);
		assert.deepEqual(source.calls, [undefined]);
	});

	test('REQ-009 c3: a slice argument on a project without harness specs still answers available false', async () => {
		const answer = await new RequirementsService(sourceOf({ available: false })).list('checkout');
		assert.equal(answer.available, false);
	});
});
