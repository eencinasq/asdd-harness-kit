/** TASK-078: `/text/<view>`, the escaped `<pre>` fallback of `serve` (design §3.4, ADR-008; REQ-006 c4, c7). */
import 'reflect-metadata';

import assert from 'node:assert/strict';
import { request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, beforeEach, describe, test } from 'node:test';

import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { SessionStore } from '../application/session-store.ts';
import type { EventLogger } from '../common/logger.ts';
import { QaFault } from '../domain/errors.ts';
import { createRedactor } from '../domain/redaction.ts';
import { renderSummaryItem } from '../domain/text-summary.ts';
import { projectRootLine, ResultPresenter } from '../mcp/result-presenter.ts';
import {
	escapeHtml,
	type LatestTextView,
	LatestTextViews,
	TEXT_VIEW_CSP,
	TEXT_VIEWS_DEPS,
	type TextViewSummary,
	TextViewsController,
	type TextViewsDeps,
	TRIAGE_STILL_RUNNING,
	textViewHtml,
} from './text-views.controller.ts';

const PROJECT = { root: '/work/shop', source: 'env' } as const;
const PROJECT_LINE = projectRootLine(PROJECT);
const SECRET = 'sk-live-0123456789abcdef';
const redactor = createRedactor({ env: { SHOP_API_TOKEN: SECRET } });
const quietLogger: EventLogger = { event: () => {} };

const COVERAGE: TextViewSummary = {
	title: 'Coverage: 1 case, 1 gap, 0 orphans, 0 invalid files.',
	items: [
		{ name: 'PROJ-1 TC-001', detail: 'Pay with card\ne2e/pay.spec.ts:4 pays (last result passed)' },
		{ name: 'gap PROJ-1 TC-002', detail: 'Refund <script>alert(1)</script> & "quote" \'single\'' },
		{ name: 'counts', detail: 'approved 2, automated with link 1, gaps 1, orphans 0, invalid files 0' },
	],
};

const TRIAGE: TextViewSummary = {
	title: 'Triage T-1: 2 failure groups from 3 failed results, 0 unparsed files.',
	items: [
		{ name: 'counts', detail: '5 results read, 3 failed results in 2 groups, 0 unparsed files' },
		{ name: 'FG-3f9a1c2e Checkout <button> missing', detail: 'assertion | Expected visible | checkout.spec.ts:7' },
		{ name: 'FG-3f9a1c2e result 1: pays', detail: `case: TC-001; playwright failed\nerror: token ${SECRET}` },
		{ name: 'FG-0b1d2e3f Login 401', detail: 'http | 401 | login.bru' },
	],
};

const TESTABILITY: TextViewSummary = {
	title: 'Testability review: 1 criterion.',
	items: [{ name: 'c1', detail: `testable; uses token ${SECRET}` }],
};

const READ_AT = '2026-11-26T10:00:00.000Z';
/** What the deps' disk read answers: the qa_triage summary with the snapshot's `read_at`. */
const TRIAGE_READ: TextViewSummary = { ...TRIAGE, readAt: READ_AT };

class FakeDeps implements TextViewsDeps {
	readonly redactor = redactor;
	latestViews = new LatestTextViews();
	coverageCalls = 0;
	coverageResult: () => Promise<TextViewSummary> = async () => COVERAGE;
	triageCalls = 0;
	triageResult: () => Promise<TextViewSummary> = async () => TRIAGE;
	triageBudgetMs = 2000;
	async projectLine(): Promise<string> {
		return PROJECT_LINE;
	}
	async coverage(): Promise<TextViewSummary> {
		this.coverageCalls++;
		return this.coverageResult();
	}
	async triage(): Promise<TextViewSummary> {
		this.triageCalls++;
		return this.triageResult();
	}
	latest(view: LatestTextView): TextViewSummary | null {
		return this.latestViews.latest(view);
	}
	record(view: LatestTextView, summary: TextViewSummary): void {
		this.latestViews.record(view, summary);
	}
}

/** The first page the C06 presenter returns for the same summary (what an MCP host gets). */
const toolText = async (summary: TextViewSummary): Promise<string> => {
	const presenter = new ResultPresenter({
		project: PROJECT,
		sessions: new SessionStore(),
		redactor,
		logger: quietLogger,
	});
	const result = await presenter.run('qa_coverage', () => ({ ...summary }));
	return result.content[0].text;
};

interface Reply {
	readonly status: number;
	readonly headers: Record<string, string | string[] | undefined>;
	readonly body: string;
}

const get = (port: number, path: string, headers: Record<string, string>): Promise<Reply> =>
	new Promise((resolve, reject) => {
		const req = request({ host: '127.0.0.1', port, path, method: 'GET', headers }, (res) => {
			let body = '';
			res.setEncoding('utf8');
			res.on('data', (chunk: string) => {
				body += chunk;
			});
			res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }));
		});
		req.on('error', reject);
		req.end();
	});

/** The text inside `<pre>`, unescaped as a browser would show it. */
const preText = (html: string): string => {
	const match = /<pre>([\s\S]*)<\/pre>/.exec(html);
	assert.ok(match, 'the page has a <pre>');
	return (match[1] as string)
		.replaceAll('&lt;', '<')
		.replaceAll('&gt;', '>')
		.replaceAll('&quot;', '"')
		.replaceAll('&#39;', "'")
		.replaceAll('&amp;', '&');
};

describe('/text/<view> pure rendering (design §3.4)', () => {
	test('escapeHtml escapes the five HTML-significant characters', () => {
		assert.equal(escapeHtml(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
	});

	test('REQ-006 c7: a <script> inside an item comes out as text, never as a tag', () => {
		const html = textViewHtml('coverage', 'line with <script>alert(1)</script>');
		assert.doesNotMatch(html, /<script/i);
		assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
	});

	test('LatestTextViews keeps the latest summary per view, as a copy', () => {
		const latest = new LatestTextViews();
		assert.equal(latest.latest('testability'), null);
		const items = [{ name: 'c1', detail: 'first' }];
		latest.record('testability', { title: 'T', items });
		items.push({ name: 'c2', detail: 'mutated later' });
		latest.record('cases', { items: [{ name: 'TC-001' }] });
		assert.deepEqual(latest.latest('testability'), { title: 'T', items: [{ name: 'c1', detail: 'first' }] });
		latest.record('testability', { items: [{ name: 'c9' }] });
		assert.deepEqual(latest.latest('testability'), { items: [{ name: 'c9' }] });
		assert.deepEqual(latest.latest('cases'), { items: [{ name: 'TC-001' }] });
	});
});

describe('TextViewsController over HTTP (Nest app on 127.0.0.1)', () => {
	let app: INestApplication;
	let port: number;
	const deps = new FakeDeps();
	const local = { host: '127.0.0.1:3013' };

	before(async () => {
		const moduleRef = await Test.createTestingModule({
			controllers: [TextViewsController],
			providers: [{ provide: TEXT_VIEWS_DEPS, useValue: deps }],
		}).compile();
		app = moduleRef.createNestApplication({ logger: false });
		await app.listen(0, '127.0.0.1');
		port = (app.getHttpServer().address() as AddressInfo).port;
	});

	after(async () => {
		await app?.close();
	});

	beforeEach(() => {
		deps.coverageResult = async () => COVERAGE;
		deps.triageResult = async () => TRIAGE;
		deps.triageBudgetMs = 2000;
		deps.latestViews = new LatestTextViews();
	});

	test('REQ-006 c7: /text/coverage is the tool summary as escaped <pre>, with no <script> in the response', async () => {
		const reply = await get(port, '/text/coverage', local);
		assert.equal(reply.status, 200);
		assert.match(String(reply.headers['content-type']), /^text\/html; charset=utf-8/i);
		assert.doesNotMatch(reply.body, /<script/i);
		assert.match(reply.body, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
		assert.equal(preText(reply.body), await toolText(COVERAGE));
		assert.equal(
			preText(reply.body),
			[PROJECT_LINE, COVERAGE.title, ...COVERAGE.items.map(renderSummaryItem)].join('\n'),
		);
	});

	test('REQ-006 c7: every view response carries a CSP that forbids scripts', async () => {
		for (const view of ['testability', 'cases', 'coverage', 'triage']) {
			const reply = await get(port, `/text/${view}`, local);
			assert.equal(reply.status, 200, view);
			assert.equal(reply.headers['content-security-policy'], TEXT_VIEW_CSP, view);
			assert.equal(reply.headers['x-content-type-options'], 'nosniff', view);
			assert.doesNotMatch(reply.body, /<script/i, view);
		}
		assert.match(TEXT_VIEW_CSP, /default-src 'none'/);
		assert.doesNotMatch(TEXT_VIEW_CSP, /script-src/);
	});

	test('REQ-006 c7: coverage is recomputed on each request (from disk, through the deps)', async () => {
		const before = deps.coverageCalls;
		await get(port, '/text/coverage', local);
		deps.coverageResult = async () => ({ items: [{ name: 'counts', detail: 'approved 0' }] });
		const second = await get(port, '/text/coverage', local);
		assert.equal(deps.coverageCalls, before + 2);
		assert.equal(preText(second.body), [PROJECT_LINE, '- counts: approved 0'].join('\n'));
	});

	test('REQ-006 c7: testability and cases show the latest result of this process, or say there is none yet', async () => {
		const empty = await get(port, '/text/cases', local);
		assert.equal(empty.status, 200);
		assert.match(preText(empty.body), /No cases result in this process yet/);

		deps.latestViews.record('testability', TESTABILITY);
		const reply = await get(port, '/text/testability', local);
		assert.equal(preText(reply.body), await toolText(TESTABILITY));
	});

	test('REQ-006 c6: secrets in items are masked by the redactor', async () => {
		deps.latestViews.record('testability', TESTABILITY);
		const reply = await get(port, '/text/testability', local);
		assert.ok(!reply.body.includes(SECRET));
	});

	test('REQ-006 c7: /text/triage shows the groups for a project with results (the qa_triage summary)', async () => {
		const reply = await get(port, '/text/triage', local);
		assert.equal(reply.status, 200);
		assert.doesNotMatch(reply.body, /<script/i);
		assert.doesNotMatch(reply.body, /<button>/);
		assert.equal(preText(reply.body), await toolText(TRIAGE));
		assert.match(preText(reply.body), /- FG-3f9a1c2e Checkout <button> missing: /);
		assert.match(preText(reply.body), /- FG-0b1d2e3f Login 401: /);
		assert.ok(!reply.body.includes(SECRET), 'REQ-006 c6: evidence is masked');
		assert.doesNotMatch(reply.body, /not available yet/);
	});

	test('REQ-006 c7: loading /text/triage N times reads (and stores) at most one triage snapshot', async () => {
		deps.triageResult = async () => TRIAGE_READ;
		const before = deps.triageCalls;
		const pages: string[] = [];
		for (let i = 0; i < 5; i++) pages.push(preText((await get(port, '/text/triage', local)).body));
		assert.equal(deps.triageCalls, before + 1, 'one read, reused by the later loads');
		assert.equal(new Set(pages).size, 1);
		assert.match(pages[0] as string, /- FG-0b1d2e3f Login 401: /);
	});

	test('REQ-006 c7: /text/triage shows when the shown triage was read (read_at)', async () => {
		deps.triageResult = async () => TRIAGE_READ;
		const text = preText((await get(port, '/text/triage', local)).body);
		const lines = text.split('\n');
		assert.equal(lines[0], PROJECT_LINE);
		assert.equal(lines[1], TRIAGE.title);
		assert.match(lines[2] as string, new RegExp(`^Read at ${READ_AT.replaceAll('.', '\\.')}`));
		assert.match(lines[2] as string, /\/text\/triage\?refresh=1/);
		assert.equal(
			lines.slice(3).join('\n'),
			TRIAGE.items.map((item) => renderSummaryItem(redactor.redactValue({ ...item }))).join('\n'),
		);
	});

	test('REQ-006 c7: the latest qa_triage result of this process is shown without reading from disk', async () => {
		const before = deps.triageCalls;
		deps.record('triage', {
			title: 'Triage T-9: 1 failure group from 1 failed result, 0 unparsed files.',
			items: [{ name: 'FG-99999999 Payment declined', detail: 'assertion | declined | pay.spec.ts:3' }],
			readAt: '2026-11-26T11:00:00.000Z',
		});
		const text = preText((await get(port, '/text/triage', local)).body);
		assert.equal(deps.triageCalls, before, 'no read');
		assert.match(text, /Triage T-9: 1 failure group/);
		assert.match(text, /- FG-99999999 Payment declined: /);
		assert.match(text, /Read at 2026-11-26T11:00:00\.000Z/);
	});

	test('REQ-006 c7: /text/triage?refresh=1 reads once more, and later loads reuse that read', async () => {
		deps.triageResult = async () => TRIAGE_READ;
		await get(port, '/text/triage', local);
		const before = deps.triageCalls;
		deps.triageResult = async () => ({
			items: [{ name: 'counts', detail: '0 results read' }],
			readAt: '2026-11-26T12:00:00.000Z',
		});
		const refreshed = preText((await get(port, '/text/triage?refresh=1', local)).body);
		assert.equal(deps.triageCalls, before + 1);
		assert.match(refreshed, /- counts: 0 results read/);
		const later = preText((await get(port, '/text/triage', local)).body);
		assert.equal(deps.triageCalls, before + 1);
		assert.equal(later, refreshed);
	});

	test('REQ-006 c7: a read that ends after the budget is shown on the next load without reading again', async () => {
		deps.triageBudgetMs = 30;
		let finish: (summary: TextViewSummary) => void = () => {};
		deps.triageResult = () =>
			new Promise<TextViewSummary>((resolve) => {
				finish = resolve;
			});
		const first = preText((await get(port, '/text/triage', local)).body);
		assert.equal(first, [PROJECT_LINE, TRIAGE_STILL_RUNNING].join('\n'));
		const before = deps.triageCalls;
		finish(TRIAGE_READ);
		await new Promise((resolve) => setImmediate(resolve));
		const next = preText((await get(port, '/text/triage', local)).body);
		assert.equal(deps.triageCalls, before);
		assert.match(next, /- FG-3f9a1c2e Checkout <button> missing: /);
	});

	test('REQ-006 c7: a triage read over the budget answers "still running" instead of waiting', async () => {
		deps.triageBudgetMs = 50;
		deps.triageResult = () => new Promise<TextViewSummary>(() => {});
		const started = Date.now();
		const reply = await get(port, '/text/triage', local);
		assert.ok(Date.now() - started < 1500, 'the page does not wait for the read');
		assert.equal(reply.status, 200);
		assert.equal(preText(reply.body), [PROJECT_LINE, TRIAGE_STILL_RUNNING].join('\n'));
		assert.match(TRIAGE_STILL_RUNNING, /triage still running; use the Triage view/i);
	});

	test('REQ-006 c7: a triage fault is a page naming the code, without a stack or a 500', async () => {
		deps.triageResult = async () => {
			throw new QaFault('GITHUB_RUN_NOT_FOUND', `bad <i>file</i> ${SECRET}`);
		};
		const reply = await get(port, '/text/triage', local);
		assert.equal(reply.status, 200);
		assert.match(preText(reply.body), /Error \(GITHUB_RUN_NOT_FOUND\): bad <i>file<\/i>/);
		assert.ok(!reply.body.includes(SECRET));
		deps.triageResult = async () => {
			throw new Error('boom at /secret/stack.ts:1');
		};
		const internal = await get(port, '/text/triage', local);
		assert.match(preText(internal.body), /Error \(INTERNAL\): the triage view could not be computed/);
		assert.doesNotMatch(internal.body, /stack\.ts/);
	});

	test('REQ-006 c7: a coverage fault is a page naming the code, without a stack or a 500', async () => {
		deps.coverageResult = async () => {
			throw new QaFault('PROJECT_ROOT_INVALID', `root <b>bad</b> ${SECRET}`);
		};
		const reply = await get(port, '/text/coverage', local);
		assert.equal(reply.status, 200);
		const text = preText(reply.body);
		assert.match(text, /Error \(PROJECT_ROOT_INVALID\): root <b>bad<\/b>/);
		assert.ok(!reply.body.includes(SECRET));
		assert.doesNotMatch(reply.body, /<b>/);

		deps.coverageResult = async () => {
			throw new Error('boom at /secret/stack.ts:1');
		};
		const internal = await get(port, '/text/coverage', local);
		assert.equal(internal.status, 200);
		assert.match(preText(internal.body), /Error \(INTERNAL\)/);
		assert.doesNotMatch(internal.body, /stack\.ts/);
	});

	test('an unknown view is 404', async () => {
		const reply = await get(port, '/text/admin', local);
		assert.equal(reply.status, 404);
	});

	test('REQ-006 c4: the loopback guard is applied: a foreign Host gets 403', async () => {
		for (const view of ['coverage', 'triage', 'admin']) {
			const reply = await get(port, `/text/${view}`, { host: 'evil.example:3013' });
			assert.equal(reply.status, 403, view);
			assert.ok(!reply.body.includes('evil.example'));
		}
		const rebinding = await get(port, '/text/coverage', { host: '127.0.0.1.evil.example' });
		assert.equal(rebinding.status, 403);
	});

	test('REQ-006 c4: a foreign Origin gets 403 even with a loopback Host', async () => {
		const reply = await get(port, '/text/coverage', { ...local, origin: 'http://evil.example' });
		assert.equal(reply.status, 403);
	});
});
