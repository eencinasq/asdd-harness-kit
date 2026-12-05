import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
	escapeHtml,
	html,
	joinHtml,
	listInfo,
	nextPageRequest,
	pageInfoOf,
	pageListsOf,
	renderError,
	renderPager,
	renderRefusal,
	renderSummaryFallback,
	renderView,
	type SafeHtml,
	summaryTextOf,
	toViewModel,
} from './render.ts';

interface Rows {
	readonly rows: readonly { readonly id: string; readonly text: string }[];
}

const isRows = (value: Record<string, unknown>): value is Record<string, unknown> & Rows =>
	Array.isArray(value['rows']);

const renderRows = (data: Rows): SafeHtml =>
	html`<ul>${data.rows.map((row) => html`<li data-testid="row">${row.id}: ${row.text}</li>`)}</ul>`;

const text = (value: string) => ({ type: 'text', text: value });

describe('escaping', () => {
	test('escapes the five HTML-special characters', () => {
		assert.equal(escapeHtml(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
	});

	test('REQ-006 c1: a <script> in item text is rendered as text, never as markup', () => {
		const model = toViewModel(
			{
				content: [text('Project root: /p')],
				structuredContent: {
					result_id: 'r-1',
					page: 1,
					pages: 1,
					rows: [{ id: 'C1', text: '<script>alert(1)</script>' }],
				},
			},
			isRows,
		);
		const out = renderView(model, renderRows).html;
		assert.equal(out.includes('<script>'), false, out);
		assert.ok(out.includes('&lt;script&gt;alert(1)&lt;/script&gt;'), out);
	});

	test('html`` escapes interpolated strings and attribute values, keeps SafeHtml and arrays of SafeHtml', () => {
		const inner = html`<b>${'<i>'}</b>`;
		const out = html`<p title=${'" onmouseover="x'}>${inner}${[html`<br>`, html`<hr>`]}${42}${null}${undefined}</p>`;
		assert.equal(out.html, '<p title=&quot; onmouseover=&quot;x><b>&lt;i&gt;</b><br><hr>42</p>');
	});

	test('a plain object that looks like SafeHtml is still escaped', () => {
		const forged = { html: '<img src=x onerror=alert(1)>' } as unknown as SafeHtml;
		assert.equal(html`${forged}`.html.includes('<img'), false);
	});

	test('joinHtml concatenates fragments with an escaped separator', () => {
		assert.equal(joinHtml([html`<i>a</i>`, html`<i>b</i>`], '<>').html, '<i>a</i>&lt;&gt;<i>b</i>');
	});
});

describe('result to view model', () => {
	test('REQ-006 c1: without structuredContent the text summary is the view (fallback)', () => {
		const model = toViewModel({ content: [text('Project root: /p (cwd)'), text('- TC-001: passed')] }, isRows);
		assert.equal(model.kind, 'summary');
		const out = renderView(model, renderRows).html;
		assert.ok(out.includes('data-testid="view-summary"'), out);
		assert.ok(out.includes('Project root: /p (cwd)\n- TC-001: passed'), out);
	});

	test('REQ-006 c1: structuredContent that is not the view payload falls back to the summary', () => {
		const model = toViewModel({ content: [text('- C1: testable')], structuredContent: { other: true } }, isRows);
		assert.equal(model.kind, 'summary');
		assert.equal(model.summary, '- C1: testable');
	});

	test('REQ-006 c1: the summary fallback escapes markup in the text', () => {
		const out = renderSummaryFallback('- C1: <script>x</script>').html;
		assert.equal(out.includes('<script>'), false);
		assert.ok(out.includes('&lt;script&gt;'));
	});

	test('maps the envelope (project, result_id, page, pages) and keeps the payload', () => {
		const model = toViewModel(
			{
				content: [text('summary')],
				structuredContent: {
					project: { root: '/work/app', source: 'flag' },
					result_id: 'r-9',
					page: 2,
					pages: 3,
					rows: [],
				},
			},
			isRows,
		);
		assert.equal(model.kind, 'data');
		if (model.kind !== 'data') return;
		assert.equal(model.project, '/work/app');
		assert.deepEqual(model.paging, { resultId: 'r-9', page: 2, pages: 3 });
		assert.deepEqual(model.data.rows, []);
		assert.equal(model.summary, 'summary');
	});

	test('a string project is kept as is; a missing envelope gives no paging', () => {
		const model = toViewModel({ structuredContent: { project: '/x', rows: [] } }, isRows);
		assert.equal(model.kind, 'data');
		if (model.kind !== 'data') return;
		assert.equal(model.project, '/x');
		assert.equal(model.paging, null);
	});

	test('isError maps to an error with the content text', () => {
		const model = toViewModel({ isError: true, content: [text('INTERNAL: boom')] }, isRows);
		assert.deepEqual(model, { kind: 'error', message: 'INTERNAL: boom' });
		const fallback = toViewModel({ isError: true }, isRows);
		assert.equal(fallback.kind, 'error');
		assert.ok(fallback.kind === 'error' && fallback.message.length > 0);
	});

	test('REQ-006 c5: a refusal in structuredContent is a refusal, not an error', () => {
		const model = toViewModel(
			{
				content: [text('Refused: REVIEW_INCOMPLETE')],
				structuredContent: {
					outcome: 'refused',
					code: 'REVIEW_INCOMPLETE',
					message: 'criteria without verdict',
					named: [
						{ kind: 'criterion', name: 'C2' },
						{ kind: 'field', name: 'verdict', detail: '<b>' },
					],
				},
			},
			isRows,
		);
		assert.equal(model.kind, 'refusal');
		if (model.kind !== 'refusal') return;
		assert.equal(model.code, 'REVIEW_INCOMPLETE');
		assert.deepEqual(model.named, ['C2', 'verdict (<b>)']);
		const out = renderRefusal(model).html;
		assert.ok(out.includes('data-testid="view-refusal"'));
		assert.ok(out.includes('verdict (&lt;b&gt;)'));
	});

	test('summaryTextOf joins text parts and skips non-text content', () => {
		assert.equal(summaryTextOf({ content: [text('a'), { type: 'image', data: 'x' }, text('b')] }), 'a\nb');
		assert.equal(summaryTextOf({}), '');
	});

	test('pageInfoOf rejects malformed envelopes', () => {
		assert.equal(pageInfoOf({ result_id: 'r', page: 0, pages: 2 }), null);
		assert.equal(pageInfoOf({ result_id: '', page: 1, pages: 2 }), null);
		assert.equal(pageInfoOf({ result_id: 'r', page: 3, pages: 2 }), null);
		assert.equal(pageInfoOf({ result_id: 'r', page: 1.5, pages: 2 }), null);
		assert.deepEqual(pageInfoOf({ result_id: 'r', page: 1, pages: 2 }), { resultId: 'r', page: 1, pages: 2 });
	});
});

describe('paging', () => {
	test('REQ-006 c2: the next page request names qa_next_page with result_id and page + 1', () => {
		assert.deepEqual(nextPageRequest({ resultId: 'r-1', page: 1, pages: 3 }), {
			name: 'qa_next_page',
			arguments: { result_id: 'r-1', page: 2 },
		});
	});

	test('REQ-006 c2: there is no next page on the last page or without paging', () => {
		assert.equal(nextPageRequest({ resultId: 'r-1', page: 3, pages: 3 }), null);
		assert.equal(nextPageRequest(null), null);
	});

	test('REQ-006 c2: the pager shows the position and a next button only when a next page exists', () => {
		const first = renderPager({ resultId: 'r-1', page: 1, pages: 2 }).html;
		assert.ok(first.includes('data-testid="view-page-indicator"'), first);
		assert.ok(first.includes('Page 1 of 2'), first);
		assert.ok(first.includes('data-testid="view-next-page-btn"'), first);
		const last = renderPager({ resultId: 'r-1', page: 2, pages: 2 }).html;
		assert.equal(last.includes('view-next-page-btn'), false, last);
		assert.equal(renderPager(null).html, '');
		assert.equal(renderPager({ resultId: 'r', page: 1, pages: 1 }).html, '');
	});

	test('REQ-006 c2: a data view on a paged result carries the pager after the view content', () => {
		const model = toViewModel(
			{ structuredContent: { result_id: 'r-2', page: 1, pages: 2, rows: [{ id: 'C1', text: 'ok' }] } },
			isRows,
		);
		const out = renderView(model, renderRows).html;
		assert.ok(out.indexOf('data-testid="row"') < out.indexOf('view-next-page-btn'), out);
	});
});

describe('paged lists (ADR-006 page_lists)', () => {
	const page2 = {
		content: [text('rows 51-100')],
		structuredContent: {
			project: '/p',
			result_id: 'r-7',
			page: 2,
			pages: 6,
			outcome: 'ok',
			rows: [
				{ id: 'C51', text: 'a' },
				{ id: 'C52', text: 'b' },
			],
			page_lists: { rows: { total: 300 } },
		},
	};

	test('REQ-006 c2: a page-2 result maps page_lists totals and paging onto the data model', () => {
		const model = toViewModel(page2, isRows);
		assert.equal(model.kind, 'data');
		if (model.kind !== 'data') return;
		assert.deepEqual(model.paging, { resultId: 'r-7', page: 2, pages: 6 });
		assert.deepEqual(model.lists, { rows: { total: 300 } });
		assert.equal(model.lists['rows']?.total, 300);
		assert.equal(model.data.rows.length, 2);
	});

	test('REQ-006 c2: listInfo gives the shown count of the current page and the full total', () => {
		const model = toViewModel(page2, isRows);
		assert.ok(model.kind === 'data');
		assert.deepEqual(listInfo(model, 'rows'), { shown: 2, total: 300 });
		assert.deepEqual(listInfo(model, 'missing'), { shown: 0, total: null });
	});

	test('REQ-006 c2: the pager shows the page position and the list totals', () => {
		const model = toViewModel(page2, isRows);
		assert.ok(model.kind === 'data');
		const pager = renderPager(model.paging, model.lists).html;
		assert.ok(pager.includes('Page 2 of 6'), pager);
		assert.ok(pager.includes('data-testid="view-page-totals"'), pager);
		assert.ok(pager.includes('rows: 300'), pager);
		const out = renderView(model, renderRows).html;
		assert.ok(out.includes('rows: 300'), out);
		assert.ok(out.includes('view-next-page-btn'), out);
	});

	test('REQ-006 c2: without page_lists the model has no lists and the pager is unchanged', () => {
		const model = toViewModel(
			{ structuredContent: { result_id: 'r-2', page: 1, pages: 2, rows: [{ id: 'C1', text: 'ok' }] } },
			isRows,
		);
		assert.ok(model.kind === 'data');
		assert.deepEqual(model.lists, {});
		assert.equal(renderPager(model.paging, model.lists).html, renderPager(model.paging).html);
		assert.equal(renderPager(model.paging).html.includes('view-page-totals'), false);
		// A one-page result without page_lists: the shown list is the whole list.
		const single = toViewModel({ structuredContent: { rows: [{ id: 'C1', text: 'ok' }] } }, isRows);
		assert.ok(single.kind === 'data');
		assert.deepEqual(listInfo(single, 'rows'), { shown: 1, total: 1 });
		// Paged without page_lists: the total is unknown, never the page slice.
		assert.deepEqual(listInfo(model, 'rows'), { shown: 1, total: null });
	});

	test('pageListsOf skips malformed entries', () => {
		assert.deepEqual(
			pageListsOf({
				page_lists: { a: { total: 3 }, b: { total: -1 }, c: { total: 1.5 }, d: 'x', e: { total: 0 } },
			}),
			{ a: { total: 3 }, e: { total: 0 } },
		);
		assert.deepEqual(pageListsOf({ page_lists: [1, 2] }), {});
		assert.deepEqual(pageListsOf({}), {});
	});
});

describe('error display', () => {
	test('renderError is an alert with view-error and escaped text', () => {
		const out = renderError('<img src=x onerror=alert(1)>').html;
		assert.ok(out.includes('role="alert"'));
		assert.ok(out.includes('data-testid="view-error"'));
		assert.equal(out.includes('<img'), false);
	});
});
