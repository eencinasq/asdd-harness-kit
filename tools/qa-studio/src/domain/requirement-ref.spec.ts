import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { QaRefusal } from './errors.ts';
import {
	formatHarnessRef,
	isRequirementRef,
	parseHarnessRef,
	parseRequirementRef,
	REQUIREMENT_REF_PATTERN,
	type RequirementRef,
} from './requirement-ref.ts';

function assertRefusedByName(value: unknown): void {
	assert.throws(
		() => parseRequirementRef(value),
		(error: unknown) => {
			assert.ok(error instanceof QaRefusal, 'expected a QaRefusal');
			assert.equal(error.code, 'REQUIREMENT_REF_UNSAFE');
			assert.deepEqual(error.named, [{ kind: 'value', name: String(value) }]);
			return true;
		},
	);
}

describe('D01 requirement reference (design §4.3)', () => {
	const unsafe: ReadonlyArray<readonly [string, string]> = [
		['parent traversal', '../x'],
		['leading dot', '.hidden'],
		['forward slash', 'a/b'],
		['backslash', 'a\\b'],
		['a space', 'PROJ 142'],
		['a control character', 'PROJ\u0007142'],
		['a newline', 'PROJ-142\n'],
		['101 characters', `A${'b'.repeat(100)}`],
		['empty', ''],
		['dot', '.'],
		['dot dot', '..'],
	];
	for (const [label, value] of unsafe) {
		test(`REQ-002 c9: refuses ${label} with REQUIREMENT_REF_UNSAFE and names the value`, () => {
			assertRefusedByName(value);
			assert.equal(isRequirementRef(value), false);
		});
	}

	test('REQ-002 c9: refuses a non-string value by name', () => {
		assertRefusedByName(142);
		assertRefusedByName(undefined);
	});

	test('REQ-002 c9: the refusal message names the value with control characters escaped', () => {
		try {
			parseRequirementRef('a\u0000b');
			assert.fail('expected a refusal');
		} catch (error) {
			assert.ok(error instanceof QaRefusal);
			assert.match(error.message, /"a\\u0000b"/);
		}
	});

	for (const value of ['PROJ-142', 'story-login', 'checkout.REQ-004', 'A', `A${'b'.repeat(99)}`, 'v1_2']) {
		test(`REQ-002 c9: accepts ${value.length > 20 ? `a ${value.length}-character value` : value}`, () => {
			const ref: RequirementRef = parseRequirementRef(value);
			assert.equal(ref, value);
			assert.equal(isRequirementRef(value), true);
		});
	}

	test('REQ-002 c9: the pattern is case-sensitive and anchored', () => {
		assert.equal(REQUIREMENT_REF_PATTERN.source, '^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$');
		assert.equal(REQUIREMENT_REF_PATTERN.flags, '');
	});
});

describe('D01 slice-qualified harness form (design §4.3)', () => {
	test('REQ-009 c1: formats <slice-id>.REQ-NNN as a safe requirement reference', () => {
		const ref = formatHarnessRef('checkout', 'REQ-004');
		assert.equal(ref, 'checkout.REQ-004');
		assert.equal(isRequirementRef(ref), true);
	});

	test('REQ-009 c1: the slice form round-trips through parse and format', () => {
		for (const [sliceId, reqId] of [
			['checkout', 'REQ-004'],
			['qa-studio', 'REQ-009'],
			['telemetry-phase2', 'REQ-1234'],
		] as const) {
			const ref = formatHarnessRef(sliceId, reqId);
			assert.deepEqual(parseHarnessRef(ref), { sliceId, reqId });
			assert.equal(formatHarnessRef(sliceId, reqId), parseRequirementRef(ref));
		}
	});

	test('REQ-009 c1: a value that is not the slice form parses to undefined', () => {
		for (const value of [
			'PROJ-142',
			'Checkout.REQ-004',
			'checkout.REQ-4',
			'checkout.req-004',
			'a.b.REQ-001',
			'.REQ-001',
		]) {
			assert.equal(parseHarnessRef(value), undefined, value);
		}
	});

	test('REQ-009 c1: refuses an unsafe slice id or requirement id by name', () => {
		for (const [sliceId, reqId] of [
			['Checkout', 'REQ-004'],
			['check_out', 'REQ-004'],
			['../x', 'REQ-004'],
			['', 'REQ-004'],
			['checkout', 'REQ-4'],
			['checkout', 'REQ-004/x'],
		] as const) {
			assert.throws(
				() => formatHarnessRef(sliceId, reqId),
				(error: unknown) =>
					error instanceof QaRefusal &&
					error.code === 'REQUIREMENT_REF_UNSAFE' &&
					error.named[0]?.name === `${sliceId}.${reqId}`,
			);
		}
	});

	test('REQ-009 c1: a slice reference longer than 100 characters is refused', () => {
		assert.equal(formatHarnessRef('a'.repeat(92), 'REQ-001').length, 100);
		assert.throws(() => formatHarnessRef('a'.repeat(93), 'REQ-001'), QaRefusal);
	});
});
