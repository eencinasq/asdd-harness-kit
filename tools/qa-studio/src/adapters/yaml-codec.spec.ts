import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { QaFault } from '../domain/errors.ts';
import {
	mergeAbsent,
	parseYaml,
	parseYamlDocument,
	stringifyYaml,
	stringifyYamlDocument,
	YAML_MAX_ALIAS_COUNT,
} from './yaml-codec.ts';

const COMMENTED_CONFIG = `# QA Studio project config, edited by hand
version: 1
# where the Playwright tests live
locations:
  playwright: e2e/specs # custom location
  bruno: api/collection
environments:
  allowlist:
    - origin: https://staging.example.test
      reviewed: true
`;

function expectFault(fn: () => unknown, code: string): QaFault {
	try {
		fn();
	} catch (error) {
		assert.ok(error instanceof QaFault, `expected QaFault, got ${String(error)}`);
		assert.equal(error.code, code);
		return error;
	}
	assert.fail('expected a QaFault');
}

describe('AD07 yaml codec: merge absent keys', () => {
	test('REQ-008 c6: a commented config keeps its comments and set values after merge', () => {
		const doc = parseYamlDocument(COMMENTED_CONFIG);
		mergeAbsent(doc, {
			version: 1,
			locations: { playwright: 'tests', bruno: 'api/collection', results: 'test-results' },
		});
		const out = stringifyYamlDocument(doc);
		assert.match(out, /^# QA Studio project config, edited by hand\n/);
		assert.match(out, /# where the Playwright tests live\n/);
		assert.match(out, /playwright: e2e\/specs # custom location/);
		const value = parseYaml(out) as { locations: Record<string, string> };
		assert.equal(value.locations.playwright, 'e2e/specs');
		assert.equal(value.locations.bruno, 'api/collection');
	});

	test('REQ-008 c6: only absent keys are added, after the existing keys, keeping key order', () => {
		const doc = parseYamlDocument(COMMENTED_CONFIG);
		const result = mergeAbsent(doc, {
			version: 1,
			locations: { playwright: 'tests', results: 'test-results' },
			conventions: { case_folder: 'qa/cases' },
		});
		assert.deepEqual(result.added, ['locations.results', 'conventions']);
		assert.equal(result.changed, true);
		const value = parseYaml(stringifyYamlDocument(doc)) as Record<string, unknown>;
		assert.deepEqual(Object.keys(value), ['version', 'locations', 'environments', 'conventions']);
		assert.deepEqual(Object.keys(value.locations as object), ['playwright', 'bruno', 'results']);
		assert.deepEqual(value.conventions, { case_folder: 'qa/cases' });
		assert.deepEqual((value.environments as { allowlist: unknown[] }).allowlist, [
			{ origin: 'https://staging.example.test', reviewed: true },
		]);
	});

	test('REQ-008 c6: set values that differ from detection are kept and listed', () => {
		const doc = parseYamlDocument(COMMENTED_CONFIG);
		const result = mergeAbsent(doc, {
			version: 1,
			locations: { playwright: 'tests', bruno: 'api/collection' },
			environments: { allowlist: [] },
		});
		assert.deepEqual(result.added, []);
		assert.equal(result.changed, false);
		assert.deepEqual(result.differing, [
			{ key: 'locations.playwright', current: 'e2e/specs', detected: 'tests' },
			{
				key: 'environments.allowlist',
				current: [{ origin: 'https://staging.example.test', reviewed: true }],
				detected: [],
			},
		]);
		assert.equal(stringifyYamlDocument(doc), COMMENTED_CONFIG);
	});

	test('REQ-008 c6: an explicit null is a set value, not an absent key', () => {
		const doc = parseYamlDocument('version: 1\nlocations: null\n');
		const result = mergeAbsent(doc, { locations: { playwright: 'tests' } });
		assert.deepEqual(result.added, []);
		assert.deepEqual(result.differing, [{ key: 'locations', current: null, detected: { playwright: 'tests' } }]);
	});

	test('REQ-008 c6: an empty document receives every detected key', () => {
		const doc = parseYamlDocument('# only a comment\n');
		const result = mergeAbsent(doc, { version: 1, locations: { playwright: 'tests' } });
		assert.deepEqual(result.added, ['version', 'locations']);
		assert.deepEqual(parseYaml(stringifyYamlDocument(doc)), { version: 1, locations: { playwright: 'tests' } });
		assert.match(stringifyYamlDocument(doc), /# only a comment/);
	});

	test('REQ-008 c6: a document whose root is not a mapping is CONFIG_INVALID and is not changed', () => {
		const doc = parseYamlDocument('- a\n- b\n');
		expectFault(() => mergeAbsent(doc, { version: 1 }), 'CONFIG_INVALID');
		assert.equal(stringifyYamlDocument(doc), '- a\n- b\n');
	});
});

describe('AD07 yaml codec: safe parse (SEC-09)', () => {
	test('REQ-008 c6 SEC-09: an alias bomb is refused', () => {
		const bomb = [
			'a: &a [x, x, x, x, x, x, x, x, x, x]',
			'b: &b [*a, *a, *a, *a, *a, *a, *a, *a, *a, *a]',
			'c: &c [*b, *b, *b, *b, *b, *b, *b, *b, *b, *b]',
			'd: &d [*c, *c, *c, *c, *c, *c, *c, *c, *c, *c]',
			'e: [*d, *d, *d, *d, *d, *d, *d, *d, *d, *d]',
		].join('\n');
		expectFault(() => parseYamlDocument(bomb, { source: 'qa/qa-studio.yaml' }), 'CONFIG_INVALID');
		expectFault(() => parseYaml(bomb), 'CONFIG_INVALID');
	});

	test('SEC-09: a few plain aliases under the cap still parse', () => {
		assert.ok(YAML_MAX_ALIAS_COUNT > 0);
		assert.deepEqual(parseYaml('a: &x 1\nb: *x\n'), { a: 1, b: 1 });
	});

	test('SEC-09: a document over the size cap is refused before parsing', () => {
		const fault = expectFault(
			() => parseYamlDocument(`k: ${'x'.repeat(200)}\n`, { maxBytes: 100, source: 'qa/qa-studio.yaml' }),
			'CONFIG_INVALID',
		);
		assert.deepEqual(fault.named[0], { kind: 'file', name: 'qa/qa-studio.yaml', detail: 'size cap exceeded' });
	});

	test('SEC-09: custom and language tags are not resolved', () => {
		expectFault(() => parseYaml('run: !!js/function "function () { return 1 }"\n'), 'CONFIG_INVALID');
		expectFault(() => parseYaml('x: !custom value\n'), 'CONFIG_INVALID');
	});

	test('SEC-09: the core schema is used (no YAML 1.1 booleans or merge keys)', () => {
		assert.deepEqual(parseYaml('a: yes\nb: on\nc: true\n'), { a: 'yes', b: 'on', c: true });
		assert.deepEqual(parseYaml('base: &b {x: 1}\nchild:\n  <<: *b\n'), { base: { x: 1 }, child: { '<<': { x: 1 } } });
	});

	test('SEC-09: a syntax error is CONFIG_INVALID naming the source', () => {
		const fault = expectFault(
			() => parseYaml('a: [1, 2\n', { source: 'qa/cases/REQ-001/TC-001.yaml' }),
			'CONFIG_INVALID',
		);
		assert.equal(fault.named[0]?.name, 'qa/cases/REQ-001/TC-001.yaml');
	});

	test('SEC-09: duplicate keys are refused', () => {
		expectFault(() => parseYaml('a: 1\na: 2\n'), 'CONFIG_INVALID');
	});

	test('stringifyYaml round-trips a plain value', () => {
		const value = { id: 'TC-001', steps: ['open', 'check'], priority: 2 };
		assert.deepEqual(parseYaml(stringifyYaml(value)), value);
	});
});
