import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { extractCriteria, requireCriteria } from './criteria.ts';
import { QaRefusal } from './errors.ts';

describe('D02 acceptance-criterion extraction (design §4.3)', () => {
	test('REQ-001 c1: a headed section yields its top-level items, up to the next heading of the same level', () => {
		const text = [
			'# Story: login',
			'- not a criterion (before the heading)',
			'## Acceptance Criteria',
			'- The user signs in with a valid password',
			'- A wrong password shows an error',
			'### Notes inside the section',
			'- Locked accounts cannot sign in',
			'## Out of scope',
			'- Password reset',
		].join('\n');
		assert.deepEqual(extractCriteria(text), [
			{ key: 'AC-1', text: 'The user signs in with a valid password' },
			{ key: 'AC-2', text: 'A wrong password shows an error' },
			{ key: 'AC-3', text: 'Locked accounts cannot sign in' },
		]);
	});

	test('REQ-001 c1: the heading match is case-insensitive and a higher-level heading ends the section', () => {
		const text = ['### Given these ACCEPTANCE criteria:', '* one', '+ two', '# Other', '- three'].join('\n');
		assert.deepEqual(extractCriteria(text), [
			{ key: 'AC-1', text: 'one' },
			{ key: 'AC-2', text: 'two' },
		]);
	});

	test('REQ-001 c1: without an acceptance-criteria heading every top-level list item is a criterion', () => {
		const text = 'As a shopper I want to pay.\n\n- Card payments succeed\n# Details\n- Refunds are shown\n';
		assert.deepEqual(extractCriteria(text), [
			{ key: 'AC-1', text: 'Card payments succeed' },
			{ key: 'AC-2', text: 'Refunds are shown' },
		]);
	});

	test('REQ-001 c1: nested items and continuation lines belong to their parent item', () => {
		const text = [
			'Acceptance criteria follow.',
			'- Checkout totals are correct',
			'  including taxes',
			'  - VAT at 21%',
			'\t- shipping fees',
			'- Coupons apply once',
		].join('\n');
		assert.deepEqual(extractCriteria(text), [
			{
				key: 'AC-1',
				text: 'Checkout totals are correct\nincluding taxes\n- VAT at 21%\n- shipping fees',
			},
			{ key: 'AC-2', text: 'Coupons apply once' },
		]);
	});

	test('REQ-001 c1: numbered items with "." and ")" markers are criteria', () => {
		const text = '## Acceptance criteria\n1. First rule\n2) Second rule\n10. Tenth rule\n';
		assert.deepEqual(
			extractCriteria(text).map((c) => c.text),
			['First rule', 'Second rule', 'Tenth rule'],
		);
	});

	test('REQ-001 c1: an AC, REQ or c identifier is kept as the key, other items get AC-<n> by position', () => {
		const text = [
			'- AC-7: Orders over 50 ship free',
			'- REQ_002. Prices include VAT',
			'- c3) Stock is reserved',
			'- AC12: compact identifier',
			'- Plain criterion',
			'- ACME rocket is not an identifier',
		].join('\n');
		assert.deepEqual(extractCriteria(text), [
			{ key: 'AC-7', text: 'Orders over 50 ship free' },
			{ key: 'REQ_002', text: 'Prices include VAT' },
			{ key: 'c3', text: 'Stock is reserved' },
			{ key: 'AC12', text: 'compact identifier' },
			{ key: 'AC-5', text: 'Plain criterion' },
			{ key: 'AC-6', text: 'ACME rocket is not an identifier' },
		]);
	});

	test('REQ-001 c1: a repeated key is made unique deterministically', () => {
		const text = '- AC-2: first\n- AC-2: second\n- third\n';
		assert.deepEqual(
			extractCriteria(text).map((c) => c.key),
			['AC-2', 'AC-2~2', 'AC-3'],
		);
	});

	test('REQ-001 c1: CRLF and tab input give the same keys and texts as LF input; same text, same keys', () => {
		const lf = '## Acceptance criteria\n- AC-1: a\n  more\n- b\n';
		const crlf = lf.replaceAll('\n', '\r\n').replace('  more', '\tmore');
		assert.deepEqual(extractCriteria(crlf), extractCriteria(lf));
		assert.deepEqual(extractCriteria(lf), extractCriteria(lf));
	});

	test('REQ-001 c1: list markers inside a fenced code block belong to the item, not new criteria', () => {
		const text = '- Payload is valid\n  ```\n- not an item\n  ```\n- Second\n';
		assert.deepEqual(
			extractCriteria(text).map((c) => c.key),
			['AC-1', 'AC-2'],
		);
	});

	test('REQ-001 c5: text with no list item gives an empty result', () => {
		assert.deepEqual(extractCriteria(''), []);
		assert.deepEqual(extractCriteria('As a user I want to log in.\nIt should be fast.'), []);
		assert.deepEqual(extractCriteria('## Acceptance criteria\nNone yet.\n## Notes\n- a note'), []);
	});

	test('REQ-001 c5: requireCriteria refuses empty text with NO_CRITERIA (outcome empty)', () => {
		assert.throws(
			() => requireCriteria('No list here'),
			(error: unknown) =>
				error instanceof QaRefusal && error.code === 'NO_CRITERIA' && error.toResult().outcome === 'empty',
		);
		assert.deepEqual(requireCriteria('- one'), [{ key: 'AC-1', text: 'one' }]);
	});
});
