import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import {
	CASE_FIELD_ORDER,
	CASE_KINDS,
	CASE_PRIORITIES,
	CASE_STATUSES,
	CASE_TYPES,
	type CaseFileValidation,
	FLAKY_NOTE_MAX,
	REQUIRED_CASE_FIELDS,
	STORED_CASE_STATUS,
	serializeCase,
	type TestCase,
	testCaseSchema,
	validateCaseFile,
} from './test-case.ts';

const CASES_DIR = join(fileURLToPath(new URL('.', import.meta.url)), '../../test/fixtures/project/qa/cases/PROJ-142');

function fixture(id: string): { path: string; data: unknown } {
	const text = readFileSync(join(CASES_DIR, `${id}.yaml`), 'utf8');
	return { path: `qa/cases/PROJ-142/${id}.yaml`, data: parse(text, { schema: 'core' }) };
}

function valid(): Record<string, unknown> {
	return {
		id: 'TC-007',
		title: 'Login rejects a wrong password',
		requirement_ref: 'PROJ-142',
		kind: 'negative',
		type: 'web',
		priority: 'high',
		preconditions: 'A registered account exists; its password is in env QA_LOGIN_PASSWORD',
		steps: ['Open the login page', 'Enter the account email and a wrong password', 'Submit the form'],
		expected: 'The page shows "Invalid credentials" and the session stays signed out',
		status: 'approved',
		credentials: ['QA_LOGIN_PASSWORD'],
		flaky: { marked_at: '2026-11-25', failure_group: 'FG-3f9a1c2e', note: 'Timeout <n>ms' },
	};
}

const PATH = 'qa/cases/PROJ-142/TC-007.yaml';

function errorsOf(result: CaseFileValidation): { file: string; field: string; problem: string }[] {
	assert.equal(result.ok, false, 'expected an invalid case file');
	if (result.ok) return [];
	return result.errors.map(({ file, field, problem }) => ({ file, field, problem }));
}

function okCase(result: CaseFileValidation): TestCase {
	assert.equal(result.ok, true, `expected a valid case file: ${JSON.stringify(result)}`);
	if (!result.ok) throw new Error('unreachable');
	return result.case;
}

describe('D04 test case schema (design §4.3)', () => {
	test('REQ-002 c4: the scales are the design §4.3 values', () => {
		assert.deepEqual(CASE_KINDS, ['positive', 'negative', 'boundary']);
		assert.deepEqual(CASE_TYPES, ['web', 'API']);
		assert.deepEqual(CASE_PRIORITIES, ['high', 'medium', 'low']);
		assert.deepEqual(CASE_STATUSES, ['proposed', 'approved']);
		assert.equal(STORED_CASE_STATUS, 'approved');
		assert.equal(FLAKY_NOTE_MAX, 200);
		assert.deepEqual(REQUIRED_CASE_FIELDS, [
			'id',
			'title',
			'requirement_ref',
			'kind',
			'type',
			'priority',
			'preconditions',
			'steps',
			'expected',
			'status',
		]);
		assert.deepEqual(CASE_FIELD_ORDER, [...REQUIRED_CASE_FIELDS, 'credentials', 'flaky']);
	});

	for (const id of ['TC-001', 'TC-002', 'TC-003', 'TC-004']) {
		test(`REQ-002 c4: fixture ${id} is valid and round-trips through the serializer`, () => {
			const { path, data } = fixture(id);
			const result = validateCaseFile(path, data);
			const tc = okCase(result);
			assert.deepEqual(result.warnings, []);
			const written = serializeCase(tc);
			assert.deepEqual(written, data);
			assert.deepEqual(Object.keys(written), Object.keys(data as object));
		});
	}

	test('REQ-002 c4: a valid case keeps every field and its flaky flag', () => {
		const tc = okCase(validateCaseFile(PATH, valid()));
		assert.equal(tc.id, 'TC-007');
		assert.equal(tc.requirement_ref, 'PROJ-142');
		assert.equal(tc.status, 'approved');
		assert.deepEqual(tc.credentials, ['QA_LOGIN_PASSWORD']);
		assert.deepEqual(tc.flaky, { marked_at: '2026-11-25', failure_group: 'FG-3f9a1c2e', note: 'Timeout <n>ms' });
	});

	test('REQ-002 c4: the serializer writes the canonical field order and steps as a list', () => {
		const reordered = Object.fromEntries(Object.entries({ ...valid(), steps: 'Open the page' }).reverse());
		const tc = okCase(validateCaseFile(PATH, reordered));
		const written = serializeCase(tc);
		assert.deepEqual(Object.keys(written), CASE_FIELD_ORDER);
		assert.deepEqual(written.steps, ['Open the page']);
	});

	test('REQ-002 c4: optional fields are omitted when absent; unknown fields are ignored', () => {
		const data = { ...valid(), owner: 'someone' } as Record<string, unknown>;
		delete data.credentials;
		delete data.flaky;
		const tc = okCase(validateCaseFile(PATH, data));
		const written = serializeCase(tc);
		assert.deepEqual(Object.keys(written), REQUIRED_CASE_FIELDS);
		assert.equal('owner' in written, false);
	});

	test('REQ-002 c4: preconditions may be the empty string; text fields accept a list of strings', () => {
		const tc = okCase(
			validateCaseFile(PATH, { ...valid(), preconditions: '', expected: ['Shows an error', 'Stays signed out'] }),
		);
		assert.equal(tc.preconditions, '');
		assert.deepEqual(tc.expected, ['Shows an error', 'Stays signed out']);
	});

	test('REQ-002 c4: the zod schema accepts a valid case object and refuses a proposed status', () => {
		assert.equal(testCaseSchema.safeParse(valid()).success, true);
		assert.equal(testCaseSchema.safeParse({ ...valid(), status: 'proposed' }).success, false);
	});
});

describe('D04 invalid case files are named with file and field (REQ-005 c9)', () => {
	test('REQ-005 c9: fixture TC-900 (missing expected) is invalid, naming the file and the field', () => {
		const { path, data } = fixture('TC-900');
		assert.deepEqual(errorsOf(validateCaseFile(path, data)), [
			{ file: 'qa/cases/PROJ-142/TC-900.yaml', field: 'expected', problem: 'missing' },
		]);
	});

	for (const field of [
		'id',
		'title',
		'requirement_ref',
		'kind',
		'type',
		'priority',
		'preconditions',
		'steps',
		'expected',
		'status',
	]) {
		test(`REQ-005 c9: a missing ${field} is named`, () => {
			const data = valid();
			delete data[field];
			const errors = errorsOf(validateCaseFile(PATH, data));
			assert.ok(
				errors.some((e) => e.field === field && e.problem === 'missing' && e.file === PATH),
				JSON.stringify(errors),
			);
		});
	}

	const invalidValues: [string, unknown][] = [
		['status', 'proposed'],
		['status', 'retired'],
		['kind', 'happy'],
		['type', 'api'],
		['priority', 'urgent'],
		['title', ''],
		['steps', []],
		['steps', ['Open', '']],
		['expected', '   '],
		['expected', 42],
		['preconditions', []],
		['preconditions', null],
		['id', 'TC-07'],
		['id', 'TC-008'],
		['requirement_ref', '../etc'],
		['requirement_ref', 'PROJ-999'],
	];
	for (const [field, value] of invalidValues) {
		test(`REQ-005 c9: ${field} = ${JSON.stringify(value)} is invalid and named`, () => {
			const errors = errorsOf(validateCaseFile(PATH, { ...valid(), [field]: value }));
			assert.deepEqual(
				errors.map((e) => [e.file, e.field]),
				[[PATH, field]],
			);
		});
	}

	test('REQ-005 c9: the error message names the file and the field', () => {
		const result = validateCaseFile(PATH, { ...valid(), status: 'proposed' });
		assert.equal(result.ok, false);
		if (result.ok) return;
		const [error] = result.errors;
		assert.ok(error?.message.includes(PATH));
		assert.ok(error?.message.includes('status'));
	});

	test('REQ-005 c9: every missing or invalid field is listed, in canonical order', () => {
		const data = valid();
		delete data.title;
		data.priority = 'urgent';
		assert.deepEqual(
			errorsOf(validateCaseFile(PATH, data)).map((e) => [e.field, e.problem]),
			[
				['title', 'missing'],
				['priority', 'invalid'],
			],
		);
	});

	test('REQ-005 c9: a document that is not a mapping is invalid and named', () => {
		for (const data of [null, 'text', ['a'], 3]) {
			const errors = errorsOf(validateCaseFile(PATH, data));
			assert.equal(errors.length, 1);
			assert.equal(errors[0]?.file, PATH);
			assert.equal(errors[0]?.field, '(document)');
		}
	});

	test('REQ-005 c9: the file name and the folder are read from a Windows-style path too', () => {
		okCase(validateCaseFile('qa\\cases\\PROJ-142\\TC-007.yaml', valid()));
	});
});

describe('D04 flaky flag and other optional fields never exclude a file (REQ-004 c14, REQ-005 c9)', () => {
	test('REQ-004 c14: fixture TC-901 (bad flaky) is valid with a warning naming file and flaky', () => {
		const { path, data } = fixture('TC-901');
		const result = validateCaseFile(path, data);
		const tc = okCase(result);
		assert.equal(tc.id, 'TC-901');
		assert.equal(tc.status, 'approved');
		assert.equal(tc.flaky, undefined);
		assert.ok(result.warnings.length >= 1);
		for (const w of result.warnings) {
			assert.equal(w.file, 'qa/cases/PROJ-142/TC-901.yaml');
			assert.equal(w.field.split('.')[0], 'flaky');
		}
	});

	const badFlaky: [string, unknown][] = [
		['marked_at', { marked_at: 'yesterday', failure_group: 'FG-3f9a1c2e' }],
		['marked_at', { marked_at: '2026-02-30', failure_group: 'FG-3f9a1c2e' }],
		['failure_group', { marked_at: '2026-11-25' }],
		['failure_group', { marked_at: '2026-11-25', failure_group: 'FG-xyz' }],
		['note', { marked_at: '2026-11-25', failure_group: 'FG-3f9a1c2e', note: 'x'.repeat(201) }],
		['flaky', 'yes'],
	];
	for (const [part, flaky] of badFlaky) {
		test(`REQ-004 c14: an invalid flaky (${part}) is a warning and the file is kept`, () => {
			const result = validateCaseFile(PATH, { ...valid(), flaky });
			const tc = okCase(result);
			assert.equal(tc.flaky, undefined);
			assert.equal(tc.status, 'approved');
			assert.equal(result.warnings.length, 1);
			const field = part === 'flaky' ? 'flaky' : `flaky.${part}`;
			assert.equal(result.warnings[0]?.field, field);
			assert.ok(result.warnings[0]?.message.includes(PATH));
		});
	}

	test('REQ-004 c14: a note of exactly 200 characters is accepted', () => {
		const note = 'x'.repeat(200);
		const tc = okCase(
			validateCaseFile(PATH, { ...valid(), flaky: { marked_at: '2026-11-25', failure_group: 'FG-3f9a1c2e', note } }),
		);
		assert.equal(tc.flaky?.note, note);
	});

	test('REQ-004 c14: a Date-typed marked_at (YAML 1.1 parsers) is kept as an ISO date', () => {
		const tc = okCase(
			validateCaseFile(PATH, {
				...valid(),
				flaky: { marked_at: new Date('2026-11-25T00:00:00Z'), failure_group: 'FG-3f9a1c2e' },
			}),
		);
		assert.deepEqual(tc.flaky, { marked_at: '2026-11-25', failure_group: 'FG-3f9a1c2e' });
	});

	test('REQ-005 c9: an invalid flaky does not hide an invalid listed field', () => {
		const result = validateCaseFile(PATH, { ...valid(), status: 'draft', flaky: 'yes' });
		assert.deepEqual(errorsOf(result), [{ file: PATH, field: 'status', problem: 'invalid' }]);
		assert.deepEqual(
			result.warnings.map((w) => w.field),
			['flaky'],
		);
	});

	test('REQ-005 c9: invalid credentials are a warning (not a REQ-002 c4 field) and the file is kept', () => {
		const result = validateCaseFile(PATH, { ...valid(), credentials: ['hunter2'] });
		const tc = okCase(result);
		assert.equal(tc.credentials, undefined);
		assert.deepEqual(
			result.warnings.map((w) => [w.file, w.field]),
			[[PATH, 'credentials']],
		);
	});
});
