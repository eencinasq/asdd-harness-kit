import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { inlineScriptBodies, serveHostCsp, serveHostCspFor, sha256Source } from './csp.ts';
import {
	FRAME_SANDBOX,
	RELAYED_METHOD,
	relayDecision,
	runArguments,
	SERVE_VIEWS,
	textFallbackPath,
	viewById,
} from './views.ts';

const INDEX_HTML = readFileSync(new URL('./index.html', import.meta.url), 'utf-8');

describe('serve host views (REQ-006 c3)', () => {
	test('REQ-006 c3: four tabs map to the four ui:// view resources', () => {
		assert.deepEqual(
			SERVE_VIEWS.map((v) => [v.id, v.resourceUri]),
			[
				['testability', 'ui://qa-studio/testability.html'],
				['cases', 'ui://qa-studio/cases.html'],
				['coverage', 'ui://qa-studio/coverage.html'],
				['triage', 'ui://qa-studio/triage.html'],
			],
		);
	});

	test('REQ-006 c3: each tab runs the tool that opens its view', () => {
		assert.deepEqual(
			SERVE_VIEWS.map((v) => [v.id, v.tool]),
			[
				['testability', 'qa_review_testability'],
				['cases', 'qa_propose_cases'],
				['coverage', 'qa_coverage'],
				['triage', 'qa_triage'],
			],
		);
	});

	test('REQ-006 c3: viewById finds a view and rejects an unknown id', () => {
		assert.equal(viewById('coverage')?.tool, 'qa_coverage');
		assert.equal(viewById('settings'), undefined);
		assert.equal(viewById('__proto__'), undefined);
	});

	test('REQ-006 c7: each view names its /text fallback', () => {
		assert.deepEqual(
			SERVE_VIEWS.map((v) => textFallbackPath(v)),
			['/text/testability', '/text/cases', '/text/coverage', '/text/triage'],
		);
	});
});

describe('run arguments (REQ-006 c3)', () => {
	const view = (id: string) => {
		const found = viewById(id);
		assert.ok(found);
		return found;
	};

	test('REQ-006 c3: coverage and triage run with no input', () => {
		assert.deepEqual(runArguments(view('coverage'), { text: '', requirementRef: '' }), { ok: true, args: {} });
		assert.deepEqual(runArguments(view('triage'), { text: 'ignored', requirementRef: 'x' }), { ok: true, args: {} });
	});

	test('REQ-006 c3: coverage passes a requirement filter when one is given', () => {
		assert.deepEqual(runArguments(view('coverage'), { text: '', requirementRef: ' auth.REQ-001 ' }), {
			ok: true,
			args: { requirement_ref: 'auth.REQ-001' },
		});
	});

	test('REQ-006 c3: testability needs criteria text', () => {
		const missing = runArguments(view('testability'), { text: '   ', requirementRef: '' });
		assert.equal(missing.ok, false);
		assert.deepEqual(runArguments(view('testability'), { text: 'Given x', requirementRef: 'ref' }), {
			ok: true,
			args: { text: 'Given x' },
		});
	});

	test('REQ-006 c3: cases passes text and an optional requirement reference', () => {
		assert.equal(runArguments(view('cases'), { text: '', requirementRef: 'r' }).ok, false);
		assert.deepEqual(runArguments(view('cases'), { text: 'Given x', requirementRef: '' }), {
			ok: true,
			args: { text: 'Given x' },
		});
		assert.deepEqual(runArguments(view('cases'), { text: 'Given x', requirementRef: 'auth.REQ-001' }), {
			ok: true,
			args: { text: 'Given x', requirement_ref: 'auth.REQ-001' },
		});
	});
});

describe('bridge relay allow-list (REQ-006 c3, c4)', () => {
	const coverage = viewById('coverage');
	const cases = viewById('cases');
	const triage = viewById('triage');
	assert.ok(coverage && cases && triage);

	test('REQ-006 c4: the bridge relays only tools/call', () => {
		assert.equal(RELAYED_METHOD, 'tools/call');
		for (const method of ['resources/read', 'resources/list', 'prompts/list', 'sampling/createMessage']) {
			assert.equal(relayDecision(coverage, { method, name: 'qa_coverage' }).allowed, false, method);
		}
	});

	test('REQ-006 c3: a view may call its own tool, its app tools and qa_next_page', () => {
		assert.equal(relayDecision(coverage, { method: 'tools/call', name: 'qa_coverage' }).allowed, true);
		assert.equal(relayDecision(coverage, { method: 'tools/call', name: 'qa_next_page' }).allowed, true);
		for (const name of ['qa_edit_proposed_case', 'qa_approve_case', 'qa_resolve_change']) {
			assert.equal(relayDecision(cases, { method: 'tools/call', name }).allowed, true, name);
		}
		for (const name of ['qa_triage_action', 'qa_resolve_change']) {
			assert.equal(relayDecision(triage, { method: 'tools/call', name }).allowed, true, name);
		}
	});

	test("REQ-006 c4: a view may not call another view's tools or model-only tools", () => {
		for (const name of ['qa_approve_case', 'qa_triage_action', 'qa_submit_change', 'qa_automate', 'qa_project']) {
			const decision = relayDecision(coverage, { method: 'tools/call', name });
			assert.equal(decision.allowed, false, name);
			assert.match(decision.allowed ? '' : decision.reason, /not allowed/);
		}
		assert.equal(relayDecision(cases, { method: 'tools/call', name: 'qa_submit_change' }).allowed, false);
		assert.equal(relayDecision(triage, { method: 'tools/call', name: '' }).allowed, false);
	});
});

describe('host page markup (REQ-006 c3, c4)', () => {
	test('REQ-006 c4: the view iframe is sandboxed with allow-scripts and without allow-same-origin', () => {
		assert.equal(FRAME_SANDBOX, 'allow-scripts');
		const frame = INDEX_HTML.match(/<iframe\b[^>]*>/);
		assert.ok(frame, 'index.html has an iframe');
		assert.match(frame[0], /\bsandbox="allow-scripts"/);
		assert.doesNotMatch(INDEX_HTML, /allow-same-origin/);
		assert.match(frame[0], /data-testid="serve-frame"/);
	});

	test('REQ-006 c3: the page carries the serve data-testids and loads main.ts', () => {
		for (const id of ['serve-view-select', 'serve-run-btn', 'serve-frame', 'serve-status', 'serve-error']) {
			assert.match(INDEX_HTML, new RegExp(`data-testid="${id}"`), id);
		}
		assert.match(INDEX_HTML, /<script type="module" src="\.\/main\.ts"><\/script>/);
	});
});

describe('host page CSP (REQ-006 c4)', () => {
	const expectedHash = (body: string) => `'sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}'`;

	test('REQ-006 c4: inline script bodies are extracted, external scripts skipped', () => {
		const page =
			'<script type="module" crossorigin>const a = "<b>";\n</script><script src="/x.js"></script>' +
			'<SCRIPT>b()</SCRIPT>';
		assert.deepEqual(inlineScriptBodies(page), ['const a = "<b>";\n', 'b()']);
	});

	test('REQ-006 c4: hashes match the CSP sha256 source format', async () => {
		assert.equal(await sha256Source('const a = 1;'), expectedHash('const a = 1;'));
	});

	test('REQ-006 c4: the policy allows self plus the hashed inline scripts, /mcp on self, and no framing', () => {
		const csp = serveHostCsp(["'sha256-AAA='"]);
		assert.match(csp, /default-src 'none'/);
		assert.match(csp, /script-src 'self' 'sha256-AAA='/);
		assert.match(csp, /connect-src 'self'/);
		assert.match(csp, /frame-ancestors 'none'/);
		assert.match(csp, /form-action 'none'/);
		assert.match(csp, /base-uri 'none'/);
		assert.doesNotMatch(csp, /unsafe-eval/);
		assert.doesNotMatch(csp, /script-src[^;]*unsafe-inline/);
	});

	test('REQ-006 c4: serveHostCspFor hashes the host page and every view (srcdoc inherits the CSP)', async () => {
		const host = '<script type="module">host()</script>';
		const view = '<script type="module">view()</script><script type="module">view()</script>';
		const csp = await serveHostCspFor([host, view]);
		const scriptSrc = csp.split('; ').find((d) => d.startsWith('script-src ')) ?? '';
		assert.equal(scriptSrc, `script-src 'self' ${expectedHash('host()')} ${expectedHash('view()')}`);
	});
});
