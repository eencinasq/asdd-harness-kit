import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { ProjectRoot } from '../application/project-root.ts';
import { SessionStore } from '../application/session-store.ts';
import type { EventLogger, LogEventName, LogPayload } from '../common/logger.ts';
import { QaFault, QaRefusal } from '../domain/errors.ts';
import { createRedactor } from '../domain/redaction.ts';
import { PAGE_LIMIT_BYTES, type SummaryItem, utf8ByteLength } from '../domain/text-summary.ts';
import {
	type ItemRef,
	type PresentedResult,
	projectRootLine,
	ResultPresenter,
	type ResultPresenterDeps,
	type ToolOutput,
} from './result-presenter.ts';

// Fixture credentials are assembled at run time so no literal credential shape sits in the source.
const GHP = `ghp_${'a1B2c3D4e5'.repeat(4)}`;
const ENV_SECRET = `s3cr3t-${'value'}-42`;
const PROJECT: ProjectRoot = { root: '/work/shop', source: 'env' };

interface LoggedEvent {
	name: LogEventName;
	payload: LogPayload;
}

function setup(overrides: Partial<ResultPresenterDeps> = {}) {
	let now = 1_000;
	let ids = 0;
	const events: LoggedEvent[] = [];
	const logger: EventLogger = {
		event: (name, payload = {}) => {
			events.push({ name, payload });
		},
	};
	const clock = () => now;
	const sessions = new SessionStore({ now: clock, newId: () => `result-${++ids}` });
	const presenter = new ResultPresenter({
		project: PROJECT,
		sessions,
		redactor: createRedactor({ env: { QA_API_TOKEN: ENV_SECRET } }),
		logger,
		now: clock,
		...overrides,
	});
	return {
		presenter,
		sessions,
		events,
		advance: (ms: number) => {
			now += ms;
		},
	};
}

function text(result: PresentedResult): string {
	assert.equal(result.content.length, 1);
	return result.content[0].text;
}

function structured(result: PresentedResult): Record<string, unknown> {
	return result.structuredContent;
}

/** About 9 KB of items: 90 items of ~100 bytes each. */
function nineKbItems(): SummaryItem[] {
	return Array.from({ length: 90 }, (_, i) => ({
		name: `TC-${String(i + 1).padStart(3, '0')}`,
		detail: `verdict verifiable ${'x'.repeat(80)}`,
	}));
}

describe('C06 result presenter (design §2 C06, §3.3, §6, ADR-006, ADR-007)', () => {
	test('REQ-007 c6: the first text line names the project root and its source (ADR-007)', async () => {
		const { presenter } = setup();
		const result = await presenter.run('qa_coverage', () => ({ items: [{ name: 'REQ-001', detail: 'covered' }] }));
		assert.equal(text(result).split('\n')[0], projectRootLine(PROJECT));
		assert.equal(projectRootLine(PROJECT), 'Project root: /work/shop (from env).');
		assert.deepEqual(structured(result).project, { root: '/work/shop', source: 'env' });
	});

	test('REQ-006 c1: every summary item is named in the text, with title and view payload in structuredContent', async () => {
		const { presenter } = setup();
		const items = [
			{ name: 'AC-1', detail: 'verifiable' },
			{ name: 'AC-2', detail: 'not_verifiable' },
			{ name: 'gap REQ-003' },
		];
		const result = await presenter.run('qa_review_testability', () => ({
			title: 'Testability review: 2 criteria.',
			items,
			data: { counts: { verifiable: 1, not_verifiable: 1 } },
		}));
		const body = text(result);
		assert.equal(body.split('\n')[1], 'Testability review: 2 criteria.');
		for (const item of items) assert.match(body, new RegExp(`- ${item.name}`));
		assert.equal(result.isError, undefined);
		const sc = structured(result);
		assert.equal(sc.outcome, 'ok');
		assert.equal(sc.page, 1);
		assert.equal(sc.pages, 1);
		assert.equal(sc.result_id, null);
		assert.deepEqual(sc.counts, { verifiable: 1, not_verifiable: 1 });
		assert.deepEqual(sc.page_lists, {}, 'page_lists is always present');
	});

	test('REQ-006 c1: the view payload cannot overwrite the reserved keys (project, result_id, page, pages, outcome)', async () => {
		const { presenter } = setup();
		const result = await presenter.run('qa_coverage', () => ({
			items: [],
			data: { project: 'spoofed', page: 9, pages: 9, result_id: 'x', outcome: 'refused', rows: [] },
		}));
		const sc = structured(result);
		assert.deepEqual(sc.project, { root: '/work/shop', source: 'env' });
		assert.equal(sc.page, 1);
		assert.equal(sc.pages, 1);
		assert.equal(sc.result_id, null);
		assert.equal(sc.outcome, 'ok');
		assert.deepEqual(sc.rows, []);
	});

	test('REQ-006 c2: a 9 KB summary is paged, page 1 is at most 8 KB, result_id returned and later pages kept', async () => {
		const { presenter, events } = setup();
		const items = nineKbItems();
		const first = await presenter.run('qa_coverage', () => ({ items, data: { rows: items.length } }));
		const firstText = text(first);
		assert.ok(utf8ByteLength(firstText) <= PAGE_LIMIT_BYTES, 'page 1 is at most 8 KB');
		const sc = structured(first);
		assert.equal(sc.result_id, 'result-1');
		assert.equal(sc.page, 1);
		assert.equal(sc.pages, 2);
		assert.equal(sc.rows, 90);
		assert.match(firstText, /Next page: qa_next_page \{"result_id":"result-1","page":2\}/);
		assert.equal(firstText.split('\n')[0], projectRootLine(PROJECT));

		const second = presenter.nextPage('result-1', 2);
		const secondText = text(second);
		assert.ok(utf8ByteLength(secondText) <= PAGE_LIMIT_BYTES);
		assert.equal(secondText.split('\n')[0], projectRootLine(PROJECT), 'every page names the root');
		const sc2 = structured(second);
		assert.equal(sc2.page, 2);
		assert.equal(sc2.pages, 2);
		assert.equal(sc2.result_id, 'result-1');
		assert.equal(sc2.rows, 90, 'without pagedLists every page repeats the full payload');

		// Every item appears on exactly one page.
		for (const item of items) {
			const on = [firstText, secondText].filter((t) => t.includes(`- ${item.name}:`)).length;
			assert.equal(on, 1, `${item.name} is on exactly one page`);
		}
		const calls = events.filter((e) => e.name === 'tool_call');
		assert.deepEqual(
			calls.map((e) => [e.payload.tool, e.payload.pages]),
			[
				['qa_coverage', 2],
				['qa_next_page', 2],
			],
		);
	});

	test('REQ-006 c2: an expired or unknown result_id answers RESULT_EXPIRED as a fault, never an empty page', async () => {
		const { presenter, advance } = setup();
		await presenter.run('qa_coverage', () => ({ items: nineKbItems() }));
		advance(60 * 60 * 1000 + 1);
		const expired = presenter.nextPage('result-1', 2);
		assert.equal(expired.isError, true);
		assert.equal(structured(expired).code, 'RESULT_EXPIRED');
		assert.match(text(expired), /RESULT_EXPIRED/);
		assert.match(text(expired), /result-1/);

		const outOfRange = setup();
		await outOfRange.presenter.run('qa_coverage', () => ({ items: nineKbItems() }));
		const missing = outOfRange.presenter.nextPage('result-1', 3);
		assert.equal(missing.isError, true);
		assert.equal(structured(missing).code, 'RESULT_EXPIRED');
	});

	test('REQ-006 c2: a single-page result stores nothing in the session store', async () => {
		const { presenter, sessions } = setup();
		await presenter.run('qa_coverage', () => ({ items: [{ name: 'REQ-001' }] }));
		assert.equal(sessions.size('page'), 0);
	});

	test('REQ-006 c6: a token and an environment secret are masked in text, structuredContent and the header', async () => {
		const { presenter, events } = setup({ project: { root: `/work/${ENV_SECRET}`, source: 'flag' } });
		const result = await presenter.run('qa_triage', () => ({
			title: `Run with ${GHP}`,
			items: [{ name: 'FG-0011aabb', detail: `Authorization: Bearer ${GHP} and ${ENV_SECRET}` }],
			data: { groups: [{ evidence: `token ${GHP}`, nested: [ENV_SECRET] }] },
		}));
		const everything = JSON.stringify(result);
		assert.ok(!everything.includes(GHP), 'no token in the result');
		assert.ok(!everything.includes(ENV_SECRET), 'no environment secret in the result');
		assert.match(text(result), /<secret:QA_API_TOKEN>/);
		assert.match(text(result), /- FG-0011aabb/);
		assert.ok(!JSON.stringify(events).includes(ENV_SECRET));
	});

	test('REQ-006 c6: a refusal message and its named items are masked', async () => {
		const { presenter } = setup();
		const result = await presenter.run('qa_submit_change', () => {
			throw new QaRefusal('CREDENTIAL_LITERAL', `Literal ${GHP} found`, [
				{ kind: 'file', name: 'tests/login.spec.ts', detail: `value ${GHP}` },
			]);
		});
		assert.ok(!JSON.stringify(result).includes(GHP));
	});

	test('REQ-006 c5: a refusal is a normal result (not isError) with outcome refused, code and named items in text', async () => {
		const { presenter, events } = setup();
		const result = await presenter.run('qa_review_testability', () => {
			throw new QaRefusal('REVIEW_INCOMPLETE', 'Every criterion needs exactly one verdict.', [
				{ kind: 'criterion', name: 'AC-2', detail: 'missing' },
				{ kind: 'criterion', name: 'AC-4', detail: 'judged twice' },
			]);
		});
		assert.notEqual(result.isError, true);
		const sc = structured(result);
		assert.equal(sc.outcome, 'refused');
		assert.equal(sc.code, 'REVIEW_INCOMPLETE');
		assert.deepEqual(
			(sc.named as { name: string }[]).map((n) => n.name),
			['AC-2', 'AC-4'],
		);
		const body = text(result);
		assert.equal(body.split('\n')[0], projectRootLine(PROJECT));
		assert.match(body, /REVIEW_INCOMPLETE/);
		assert.match(body, /- criterion AC-2: missing/);
		assert.match(body, /- criterion AC-4: judged twice/);
		const call = events.find((e) => e.name === 'tool_call');
		assert.equal(call?.payload.outcome, 'refused');
		assert.equal(call?.payload.code, 'REVIEW_INCOMPLETE');
	});

	test('REQ-001 c5: NO_CRITERIA maps to outcome empty, still not an error', async () => {
		const { presenter } = setup();
		const result = await presenter.run('qa_review_testability', () => {
			throw new QaRefusal('NO_CRITERIA', 'No acceptance criterion found.');
		});
		assert.notEqual(result.isError, true);
		assert.equal(structured(result).outcome, 'empty');
	});

	test('REQ-006 c5: a QaFault maps to isError true with a redacted message and its code', async () => {
		const { presenter, events } = setup();
		const result = await presenter.run('qa_coverage', () => {
			throw new QaFault('CONFIG_INVALID', `qa/qa-studio.yaml is invalid near ${GHP}`, [
				{ kind: 'key', name: 'results_locations' },
			]);
		});
		assert.equal(result.isError, true);
		const sc = structured(result);
		assert.equal(sc.outcome, 'fault');
		assert.equal(sc.code, 'CONFIG_INVALID');
		assert.match(text(result), /CONFIG_INVALID/);
		assert.match(text(result), /- key results_locations/);
		assert.ok(!JSON.stringify(result).includes(GHP));
		assert.equal(events.find((e) => e.name === 'tool_call')?.payload.outcome, 'fault');
	});

	test('REQ-006 c6: an unexpected error maps to QaFault INTERNAL without a stack trace in the result', async () => {
		const { presenter } = setup();
		const result = await presenter.run('qa_coverage', () => {
			throw new TypeError(`Cannot read properties of undefined (key ${GHP})`);
		});
		assert.equal(result.isError, true);
		assert.equal(structured(result).code, 'INTERNAL');
		const everything = JSON.stringify(result);
		assert.ok(!everything.includes('    at '), 'no stack frame');
		assert.ok(!everything.includes(GHP));
		assert.match(text(result), /Cannot read properties of undefined/);
	});

	test('REQ-007 c6: without a resolved root the header says so and structuredContent.project is null', async () => {
		const { presenter } = setup({ project: undefined });
		const result = await presenter.run('qa_project', () => {
			throw new QaFault('PROJECT_ROOT_INVALID', 'QA_STUDIO_PROJECT_ROOT is not a directory', [
				{ kind: 'value', name: '/nope' },
			]);
		});
		assert.equal(text(result).split('\n')[0], projectRootLine(undefined));
		assert.equal(structured(result).project, null);
		assert.equal(result.isError, true);
	});

	test('design §8: tool_call carries tool, outcome, duration_ms, items, pages and project_source', async () => {
		const { presenter, events, advance } = setup();
		await presenter.run('qa_coverage', () => {
			advance(250);
			return { items: [{ name: 'a' }, { name: 'b' }] };
		});
		assert.deepEqual(events, [
			{
				name: 'tool_call',
				payload: { tool: 'qa_coverage', outcome: 'ok', duration_ms: 250, items: 2, pages: 1, project_source: 'env' },
			},
		]);
	});

	test('design §8: a running result logs outcome running and never budget_exceeded', async () => {
		const { presenter, events, advance } = setup();
		await presenter.run('qa_triage', () => {
			advance(12_000);
			return { status: 'running', items: [{ name: 'run_id', detail: 'abc' }] };
		});
		assert.equal(events.length, 1);
		assert.equal(events[0]?.payload.outcome, 'running');
	});

	test('REQ-001 c4 / design §8: a synchronous call over 10,000 ms logs budget_exceeded with cases and results', async () => {
		const { presenter, events, advance } = setup();
		await presenter.run('qa_coverage', () => {
			advance(10_001);
			return { items: [], budget: { cases: 300, results: 1200 } };
		});
		const budget = events.find((e) => e.name === 'budget_exceeded');
		assert.deepEqual(budget?.payload, { tool: 'qa_coverage', duration_ms: 10_001, cases: 300, results: 1200 });

		const fast = setup();
		await fast.presenter.run('qa_coverage', () => {
			fast.advance(10_000);
			return { items: [] };
		});
		assert.equal(
			fast.events.some((e) => e.name === 'budget_exceeded'),
			false,
		);
	});

	test('present() and presentError() build the same results without run()', () => {
		const { presenter } = setup();
		const ok = presenter.present('qa_project', { items: [{ name: 'root' }] });
		assert.equal(structured(ok).outcome, 'ok');
		const refused = presenter.presentError('qa_approve_case', new QaRefusal('CASE_NOT_APPROVED', 'nope'));
		assert.equal(structured(refused).outcome, 'refused');
		assert.notEqual(refused.isError, true);
	});
});

/** About 9 KB of rows: one header item, then one item per row, each referencing its row. */
function pagedRowsOutput(rowCount = 90, unreferenced: readonly number[] = []): ToolOutput {
	const rows = Array.from({ length: rowCount }, (_, i) => ({ id: `TC-${String(i + 1).padStart(3, '0')}`, n: i }));
	const items: SummaryItem[] = [{ name: 'Rows', detail: `${rowCount} rows` }];
	const itemRefs: (ItemRef | null)[] = [null];
	for (const row of rows) {
		if (unreferenced.includes(row.n)) continue;
		items.push({ name: row.id, detail: `verdict verifiable ${'x'.repeat(80)}` });
		itemRefs.push({ list: 'rows', index: row.n });
	}
	return {
		title: 'Coverage',
		items,
		itemRefs,
		pagedLists: ['rows'],
		data: { rows, counts: { rows: rowCount }, results_note: 'note', invalid_cases: [{ id: 'bad' }] },
	};
}

function rowIds(sc: Record<string, unknown>): string[] {
	return (sc.rows as { id: string }[]).map((r) => r.id);
}

describe('C06 paged structuredContent (ADR-006, TL decisions sess-qa-studio-207)', () => {
	test('REQ-006 c2: with pagedLists, page 1 carries only page-1 rows and qa_next_page page 2 the rest, each once', async () => {
		const { presenter } = setup();
		const first = await presenter.run('qa_coverage', () => pagedRowsOutput());
		const sc1 = structured(first);
		assert.equal(sc1.pages, 2);
		const second = presenter.nextPage(sc1.result_id as string, 2);
		const sc2 = structured(second);
		assert.equal(sc2.page, 2);
		const ids1 = rowIds(sc1);
		const ids2 = rowIds(sc2);
		assert.ok(ids1.length > 0 && ids2.length > 0, 'both pages carry rows');
		assert.ok(ids1.length < 90 && ids2.length < 90, 'no page carries the full list');
		// The rows of a page are the rows its text names.
		for (const id of ids1) assert.match(text(first), new RegExp(`- ${id}:`));
		for (const id of ids2) assert.match(text(second), new RegExp(`- ${id}:`));
		const all = [...ids1, ...ids2];
		assert.equal(all.length, 90, 'every row appears exactly once across pages');
		assert.equal(new Set(all).size, 90);
		assert.deepEqual(all, [...all].sort(), 'rows stay in index order');
	});

	test('REQ-006 c2: header (non-paged) data keys repeat on every page', async () => {
		const { presenter } = setup();
		const first = await presenter.run('qa_coverage', () => pagedRowsOutput());
		const second = presenter.nextPage('result-1', 2);
		for (const sc of [structured(first), structured(second)]) {
			assert.deepEqual(sc.counts, { rows: 90 });
			assert.equal(sc.results_note, 'note');
			assert.deepEqual(sc.invalid_cases, [{ id: 'bad' }]);
			assert.deepEqual(sc.project, { root: '/work/shop', source: 'env' });
			assert.equal(sc.result_id, 'result-1');
			assert.equal(sc.pages, 2);
			assert.equal(sc.outcome, 'ok');
		}
	});

	test('REQ-006 c2: page_lists names the full size of every paged list on every page', async () => {
		const { presenter } = setup();
		const first = await presenter.run('qa_coverage', () => pagedRowsOutput());
		const second = presenter.nextPage('result-1', 2);
		assert.deepEqual(structured(first).page_lists, { rows: { total: 90 } });
		assert.deepEqual(structured(second).page_lists, { rows: { total: 90 } });
	});

	test('REQ-006 c2: elements of a paged list that no item references go on page 1', async () => {
		const { presenter } = setup();
		const first = await presenter.run('qa_coverage', () => pagedRowsOutput(95, [3, 94]));
		const sc1 = structured(first);
		assert.ok((sc1.pages as number) > 1);
		const ids1 = rowIds(sc1);
		assert.ok(ids1.includes('TC-004') && ids1.includes('TC-095'), 'unreferenced rows are on page 1');
		assert.deepEqual(ids1, [...ids1].sort(), 'page 1 rows stay in index order');
		const later: string[] = [];
		for (let p = 2; p <= (sc1.pages as number); p++)
			later.push(...rowIds(structured(presenter.nextPage('result-1', p))));
		assert.ok(!later.includes('TC-004') && !later.includes('TC-095'));
		assert.equal(ids1.length + later.length, 95);
		assert.deepEqual(structured(first).page_lists, { rows: { total: 95 } });
	});

	test('REQ-006 c2: a one-page result with pagedLists is unchanged (full data) and carries page_lists', async () => {
		const { presenter, sessions } = setup();
		const rows = [{ id: 'TC-001' }, { id: 'TC-002' }, { id: 'TC-003' }];
		const result = await presenter.run('qa_coverage', () => ({
			items: [{ name: 'TC-001' }, { name: 'TC-002' }],
			itemRefs: [
				{ list: 'rows', index: 0 },
				{ list: 'rows', index: 1 },
			],
			pagedLists: ['rows'],
			data: { rows, counts: { rows: 3 } },
		}));
		const sc = structured(result);
		assert.equal(sc.pages, 1);
		assert.deepEqual(sc.rows, rows);
		assert.deepEqual(sc.counts, { rows: 3 });
		assert.deepEqual(sc.page_lists, { rows: { total: 3 } });
		assert.equal(sessions.size('page'), 0);
	});

	test('REQ-006 c2: page_lists cannot be overwritten by the payload', async () => {
		const { presenter } = setup();
		const result = await presenter.run('qa_coverage', () => ({
			items: [],
			pagedLists: ['rows'],
			data: { rows: [1, 2], page_lists: 'spoofed' },
		}));
		assert.deepEqual(structured(result).page_lists, { rows: { total: 2 } });
	});

	test('REQ-006 c2: invalid itemRefs or pagedLists are an INTERNAL fault, never a partial page', async () => {
		const cases: [string, ToolOutput][] = [
			['refs length differs', { items: [{ name: 'a' }, { name: 'b' }], itemRefs: [null], data: { rows: [1] } }],
			[
				'ref to an unknown list',
				{ items: [{ name: 'a' }], itemRefs: [{ list: 'nope', index: 0 }], pagedLists: ['rows'], data: { rows: [1] } },
			],
			[
				'ref index out of range',
				{ items: [{ name: 'a' }], itemRefs: [{ list: 'rows', index: 1 }], pagedLists: ['rows'], data: { rows: [1] } },
			],
			[
				'ref index not an integer',
				{ items: [{ name: 'a' }], itemRefs: [{ list: 'rows', index: 0.5 }], pagedLists: ['rows'], data: { rows: [1] } },
			],
			['paged list not an array', { items: [{ name: 'a' }], pagedLists: ['rows'], data: { rows: 'x' } }],
			['paged list missing', { items: [{ name: 'a' }], pagedLists: ['rows'], data: {} }],
		];
		for (const [label, output] of cases) {
			const { presenter, sessions } = setup();
			const result = await presenter.run('qa_coverage', () => output);
			assert.equal(result.isError, true, label);
			assert.equal(structured(result).code, 'INTERNAL', label);
			assert.equal(structured(result).rows, undefined, `${label}: no partial page`);
			assert.equal(sessions.size('page'), 0, label);
		}
	});
});
