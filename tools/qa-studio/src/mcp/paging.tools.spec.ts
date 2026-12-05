/** TASK-070: MCP tool qa_next_page (design §6; REQ-006 c2). */
import 'reflect-metadata';

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';

import type { Client } from '@modelcontextprotocol/client';
import { McpModule } from '@nestjs/mcp';
import { connectMcpClient } from '@nestjs/mcp/testing';
import { Test, type TestingModule } from '@nestjs/testing';

import { SessionStore } from '../application/session-store.ts';
import type { EventLogger } from '../common/logger.ts';
import { createRedactor } from '../domain/redaction.ts';
import type { SummaryItem } from '../domain/text-summary.ts';
import { PAGING_TOOL_DEPS, PagingTools, QA_NEXT_PAGE, QaNextPageInput } from './paging.tools.ts';
import { type PresentedResult, ResultPresenter } from './result-presenter.ts';

const HOUR_MS = 60 * 60 * 1000;
const LIMIT_BYTES = 512;

function setup() {
	let now = 1_000;
	let ids = 0;
	const logger: EventLogger = { event: () => {} };
	const clock = () => now;
	const presenter = new ResultPresenter({
		project: { root: '/work/shop', source: 'env' },
		sessions: new SessionStore({ now: clock, newId: () => `result-${++ids}` }),
		redactor: createRedactor({ env: {} }),
		logger,
		now: clock,
		limitBytes: LIMIT_BYTES,
	});
	return {
		presenter,
		tools: new PagingTools({ presenter }),
		advance: (ms: number) => {
			now += ms;
		},
	};
}

const items = (count: number): SummaryItem[] =>
	Array.from({ length: count }, (_, i) => ({ name: `TC-${String(i + 1).padStart(3, '0')}`, detail: 'approved' }));

/** Stores a paged result the way another tool (here: qa_coverage) does on the shared presenter. */
async function storedByAnotherTool(presenter: ResultPresenter): Promise<PresentedResult> {
	const first = await presenter.run('qa_coverage', () => ({
		title: 'Coverage: 40 rows.',
		items: items(40),
		data: { rows: [{ ref: 'PROJ-1' }], gaps: [], counts: { rows: 40 } },
	}));
	assert.ok((first.structuredContent.pages as number) >= 2, 'fixture must page');
	return first;
}

describe('PagingTools (qa_next_page)', () => {
	test('REQ-006 c2: returns page 2 of a result stored by another tool on the same presenter, same shape', async () => {
		const { presenter, tools } = setup();
		const first = await storedByAnotherTool(presenter);
		const resultId = first.structuredContent.result_id as string;

		const second = await tools.nextPage({ result_id: resultId, page: 2 });

		assert.equal(second.isError, undefined);
		assert.deepEqual(Object.keys(second.structuredContent).sort(), Object.keys(first.structuredContent).sort());
		assert.equal(second.structuredContent.page, 2);
		assert.equal(second.structuredContent.result_id, resultId);
		assert.equal(second.structuredContent.pages, first.structuredContent.pages);
		assert.deepEqual(second.structuredContent.rows, first.structuredContent.rows);
		assert.equal(second.content.length, 1);
		assert.match(second.content[0].text, /^Project root: \/work\/shop \(from env\)\./);
		assert.notEqual(second.content[0].text, first.content[0].text);
	});

	test('REQ-006 c2: every item appears on exactly one page when walked through qa_next_page', async () => {
		const { presenter, tools } = setup();
		const first = await storedByAnotherTool(presenter);
		const resultId = first.structuredContent.result_id as string;
		const pages = first.structuredContent.pages as number;
		const texts = [first.content[0].text];
		for (let page = 2; page <= pages; page++) {
			texts.push((await tools.nextPage({ result_id: resultId, page })).content[0].text);
		}
		for (const item of items(40)) {
			const hits = texts.filter((t) => t.includes(`${item.name}`)).length;
			assert.equal(hits, 1, `${item.name} on exactly one page`);
		}
	});

	test('REQ-006 c2: an unknown result id is a RESULT_EXPIRED fault', async () => {
		const { tools } = setup();
		const result = await tools.nextPage({ result_id: 'no-such-result', page: 2 });
		assert.equal(result.isError, true);
		assert.equal(result.structuredContent.code, 'RESULT_EXPIRED');
		assert.equal(result.structuredContent.outcome, 'fault');
	});

	test('REQ-006 c2: an expired result id (after 1 h) is a RESULT_EXPIRED fault', async () => {
		const { presenter, tools, advance } = setup();
		const first = await storedByAnotherTool(presenter);
		advance(HOUR_MS + 1);
		const result = await tools.nextPage({ result_id: first.structuredContent.result_id as string, page: 2 });
		assert.equal(result.isError, true);
		assert.equal(result.structuredContent.code, 'RESULT_EXPIRED');
	});

	test('REQ-006 c2: a page past the last one is a RESULT_EXPIRED fault', async () => {
		const { presenter, tools } = setup();
		const first = await storedByAnotherTool(presenter);
		const result = await tools.nextPage({
			result_id: first.structuredContent.result_id as string,
			page: (first.structuredContent.pages as number) + 1,
		});
		assert.equal(result.isError, true);
		assert.equal(result.structuredContent.code, 'RESULT_EXPIRED');
	});

	test('REQ-006 c2: the input schema takes result_id and an integer page >= 2', () => {
		assert.equal(QaNextPageInput.safeParse({ result_id: 'r-1', page: 2 }).success, true);
		assert.equal(QaNextPageInput.safeParse({ result_id: 'r-1', page: 1 }).success, false);
		assert.equal(QaNextPageInput.safeParse({ result_id: 'r-1', page: 2.5 }).success, false);
		assert.equal(QaNextPageInput.safeParse({ result_id: '', page: 2 }).success, false);
		assert.equal(QaNextPageInput.safeParse({ page: 2 }).success, false);
	});
});

describe('PagingTools over MCP (Nest module)', () => {
	let moduleRef: TestingModule;
	let client: Client;
	const ctx = setup();

	before(async () => {
		moduleRef = await Test.createTestingModule({
			imports: [McpModule.forRoot({ name: 'qa-studio-test', version: '0.0.0' })],
			providers: [PagingTools, { provide: PAGING_TOOL_DEPS, useValue: { presenter: ctx.presenter } }],
		}).compile();
		await moduleRef.init();
		client = await connectMcpClient(moduleRef);
	});

	after(async () => {
		await client?.close();
		await moduleRef?.close();
	});

	test('REQ-006 c2: tools/list shows qa_next_page callable by model and app, with no linked view', async () => {
		const { tools } = await client.listTools();
		const tool = tools.find((t) => t.name === QA_NEXT_PAGE);
		assert.ok(tool);
		const ui = (tool._meta as { ui?: { visibility?: string[]; resourceUri?: string } } | undefined)?.ui;
		assert.deepEqual(ui?.visibility, ['model', 'app']);
		assert.equal(ui?.resourceUri, undefined);
		assert.deepEqual(Object.keys(tool.inputSchema.properties ?? {}).sort(), ['page', 'result_id']);
		assert.deepEqual([...(tool.inputSchema.required ?? [])].sort(), ['page', 'result_id']);
	});

	test('REQ-001 (qa-studio-output-schema): qa_next_page declares an object outputSchema with the result envelope', async () => {
		const { tools } = await client.listTools();
		for (const name of [QA_NEXT_PAGE]) {
			const schema = tools.find((t) => t.name === name)?.outputSchema;
			assert.equal(schema?.type, 'object', name);
			assert.ok(Object.keys(schema?.properties ?? {}).includes('outcome'), name);
		}
	});

	test('REQ-006 c2: tools/call returns page 2 with the same structuredContent keys as page 1', async () => {
		const first = await storedByAnotherTool(ctx.presenter);
		const resultId = first.structuredContent.result_id as string;
		const r = await client.callTool({ name: QA_NEXT_PAGE, arguments: { result_id: resultId, page: 2 } });
		assert.notEqual(r.isError, true);
		const sc = r.structuredContent as Record<string, unknown>;
		assert.equal(sc.page, 2);
		assert.deepEqual(Object.keys(sc).sort(), Object.keys(first.structuredContent).sort());
	});

	test('REQ-006 c2: tools/call refuses page 1 at the input schema', async () => {
		const r = await client.callTool({ name: QA_NEXT_PAGE, arguments: { result_id: 'r-1', page: 1 } });
		assert.equal(r.isError, true);
	});

	test('REQ-006 c2: tools/call with an unknown result id is a RESULT_EXPIRED fault', async () => {
		const r = await client.callTool({ name: QA_NEXT_PAGE, arguments: { result_id: 'gone', page: 2 } });
		assert.equal(r.isError, true);
		assert.equal((r.structuredContent as Record<string, unknown>).code, 'RESULT_EXPIRED');
	});
});
