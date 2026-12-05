import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { caseIdNumber, findDuplicateIds, isCaseId, nextCaseId, TC_ID_PATTERN } from './tc-id.ts';

describe('D04 TC-ID allocation (design §4.3)', () => {
	test('REQ-002 c5: the next id after TC-007 and TC-012 is TC-013', () => {
		assert.equal(nextCaseId(['TC-007', 'TC-012']), 'TC-013');
	});

	test('REQ-002 c5: the next id is the highest plus one, whatever the input order', () => {
		assert.equal(nextCaseId(['TC-012', 'TC-001', 'TC-007']), 'TC-013');
	});

	test('REQ-002 c5: the first id with no existing case is TC-001', () => {
		assert.equal(nextCaseId([]), 'TC-001');
	});

	test('REQ-002 c5: after TC-999 the next id is TC-1000 (padding is a minimum of 3 digits)', () => {
		assert.equal(nextCaseId(['TC-999']), 'TC-1000');
		assert.equal(nextCaseId(['TC-1000', 'TC-042']), 'TC-1001');
	});

	test('REQ-002 c5: the next id is never one already in use, even with duplicates and gaps', () => {
		const existing = ['TC-003', 'TC-003', 'TC-010'];
		const next = nextCaseId(existing);
		assert.equal(next, 'TC-011');
		assert.equal(existing.includes(next), false);
	});

	test('REQ-002 c5: strings that are not TC-NNN ids are ignored', () => {
		assert.equal(nextCaseId(['TC-07', 'tc-500', 'TC-abc', 'README', 'TC-004']), 'TC-005');
		assert.equal(nextCaseId(['TC-12', 'X-900']), 'TC-001');
	});

	test('REQ-002 c5: the id pattern is ^TC-\\d{3,}$', () => {
		assert.equal(TC_ID_PATTERN.source, '^TC-\\d{3,}$');
		assert.equal(isCaseId('TC-001'), true);
		assert.equal(isCaseId('TC-1000'), true);
		assert.equal(isCaseId('TC-01'), false);
		assert.equal(isCaseId(' TC-001'), false);
		assert.equal(caseIdNumber('TC-042'), 42);
		assert.equal(caseIdNumber('TC-42'), undefined);
	});
});

describe('D04 duplicate TC-ID detection (design §4.3)', () => {
	test('REQ-002 c5: a duplicate id names both files', () => {
		const duplicates = findDuplicateIds([
			{ path: 'qa/cases/PROJ-1/TC-001.yaml', id: 'TC-001' },
			{ path: 'qa/cases/PROJ-2/TC-002.yaml', id: 'TC-002' },
			{ path: 'qa/cases/PROJ-2/TC-001.yaml', id: 'TC-001' },
		]);
		assert.deepEqual(duplicates, [
			{ id: 'TC-001', files: ['qa/cases/PROJ-1/TC-001.yaml', 'qa/cases/PROJ-2/TC-001.yaml'] },
		]);
	});

	test('REQ-002 c5: no duplicates gives an empty list', () => {
		assert.deepEqual(
			findDuplicateIds([
				{ path: 'qa/cases/A/TC-001.yaml', id: 'TC-001' },
				{ path: 'qa/cases/A/TC-002.yaml', id: 'TC-002' },
			]),
			[],
		);
		assert.deepEqual(findDuplicateIds([]), []);
	});

	test('REQ-002 c5: three files sharing an id give every pair', () => {
		const duplicates = findDuplicateIds([
			{ path: 'c.yaml', id: 'TC-005' },
			{ path: 'a.yaml', id: 'TC-005' },
			{ path: 'b.yaml', id: 'TC-005' },
		]);
		assert.deepEqual(duplicates, [
			{ id: 'TC-005', files: ['c.yaml', 'a.yaml'] },
			{ id: 'TC-005', files: ['c.yaml', 'b.yaml'] },
			{ id: 'TC-005', files: ['a.yaml', 'b.yaml'] },
		]);
	});

	test('REQ-002 c5: pairs are ordered by id, then by input order', () => {
		const duplicates = findDuplicateIds([
			{ path: 'x2.yaml', id: 'TC-010' },
			{ path: 'y1.yaml', id: 'TC-002' },
			{ path: 'x1.yaml', id: 'TC-010' },
			{ path: 'y2.yaml', id: 'TC-002' },
		]);
		assert.deepEqual(
			duplicates.map((d) => d.id),
			['TC-002', 'TC-010'],
		);
		assert.deepEqual(duplicates[1]?.files, ['x2.yaml', 'x1.yaml']);
	});
});
