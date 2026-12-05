import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
	statSync,
	writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { after, describe, test } from 'node:test';
import { NodeProjectFs } from '../adapters/node-project-fs.ts';
import { parseYaml, parseYamlDocument, stringifyYamlDocument } from '../adapters/yaml-codec.ts';
import { QaFault, QaRefusal } from '../domain/errors.ts';
import { FLAKY_NOTE_MAX, validateCaseFile } from '../domain/test-case.ts';
import {
	getPendingChange,
	MAX_CHANGE_FILES,
	ReviewableChangeService,
	type SubmitChangeInput,
} from './reviewable-change.service.ts';
import { SessionStore } from './session-store.ts';
import { TRIAGE_SESSION_KIND, type TriageGroup, type TriageResult, type TriageSnapshot } from './triage.service.ts';
import { type FlakyMap, MARK_FLAKY_PURPOSE, MarkFlakyService } from './triage-mark-flaky.ts';

const tempDirs: string[] = [];
after(() => {
	for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

const GROUP = 'FG-3f9a1c2e';
/** 2026-11-25T10:00:00Z */
const NOW = Date.UTC(2026, 10, 25, 10, 0, 0);

function caseYaml(id: string, ref: string, extra: string[] = []): string {
	return [
		`id: ${id}`,
		`title: Case ${id}`,
		`requirement_ref: ${ref}`,
		'kind: positive',
		'type: web',
		'priority: high',
		"preconditions: ''",
		'steps:',
		'  - Open the page',
		'expected: It works',
		'status: approved',
		...extra,
		'',
	].join('\n');
}

function makeProject(): string {
	const base = realpathSync(mkdtempSync(join(tmpdir(), 'qa-studio-flaky-')));
	tempDirs.push(base);
	const root = join(base, 'project');
	const files: Record<string, string> = {
		'qa/cases/PROJ-142/TC-007.yaml': caseYaml('TC-007', 'PROJ-142', ['credentials: [QA_LOGIN_PASSWORD]']),
		'qa/cases/PROJ-150/TC-009.yaml': caseYaml('TC-009', 'PROJ-150'),
		'qa/cases/PROJ-150/TC-010.yaml': 'id: TC-010\nstatus: approved\n',
		'qa/cases/PROJ-150/TC-011.yaml': COMMENTED_CASE,
		'qa/cases/PROJ-160/TC-020.yaml': caseYaml('TC-020', 'PROJ-160'),
		'qa/cases/PROJ-160/TC-021.yaml': caseYaml('TC-021', 'PROJ-160'),
		'qa/cases/PROJ-160/TC-022.yaml': caseYaml('TC-022', 'PROJ-160'),
		'qa/cases/PROJ-160/TC-023.yaml': caseYaml('TC-023', 'PROJ-160'),
		'tests/e2e/cart.spec.ts': "test('cart', { tag: '@TC-007' }, async () => {});\n",
	};
	for (const [path, content] of Object.entries(files)) {
		mkdirSync(dirname(join(root, path)), { recursive: true });
		writeFileSync(join(root, path), content);
	}
	return root;
}

/** Every entry under `dir` with its type, size, mtime and content: the file-system snapshot. */
function snapshot(dir: string): Record<string, string> {
	const out: Record<string, string> = {};
	const walk = (abs: string) => {
		for (const entry of readdirSync(abs, { withFileTypes: true })) {
			const child = join(abs, entry.name);
			const rel = relative(dir, child);
			const st = statSync(child);
			if (entry.isDirectory()) {
				out[rel] = `dir ${st.mtimeMs}`;
				walk(child);
			} else out[rel] = `file ${st.size} ${st.mtimeMs} ${readFileSync(child, 'utf8')}`;
		}
	};
	walk(dir);
	return out;
}

function result(test: string, caseLink: string | undefined, message: string): TriageResult {
	return {
		test: `tests/e2e/cart.spec.ts > ${test}`,
		framework: 'playwright',
		test_path: 'tests/e2e/cart.spec.ts',
		title: test,
		status: 'failed',
		...(caseLink === undefined ? {} : { case_link: caseLink }),
		source_file: 'allure-results/a-result.json',
		evidence: { message, attachments: [] },
	};
}

function group(results: TriageResult[]): TriageGroup {
	return {
		group_id: GROUP,
		label: 'Timeout on submit',
		label_source: 'default',
		default_label: 'Timeout on submit',
		kind: 'signature',
		classes: ['timeout'],
		results,
	};
}

function putTriage(store: SessionStore, groups: TriageGroup[]): string {
	const snap: TriageSnapshot = {
		triage_id: '',
		source: { kind: 'local', paths: ['allure-results'] },
		read_at: new Date(NOW).toISOString(),
		groups,
		unparsed: [],
		missing: [],
		skipped: [],
		counts: { results: 3, failed: 3, groups: groups.length, unparsed: 0 },
	};
	const id = store.put<TriageSnapshot>(TRIAGE_SESSION_KIND, snap);
	store.update<TriageSnapshot>(TRIAGE_SESSION_KIND, id, { ...snap, triage_id: id });
	return id;
}

const sha256 = (content: string): string => createHash('sha256').update(content, 'utf8').digest('hex');

/** The AD07 document rewrite the composition root injects (TL sess-qa-studio-329): comments and key order kept. */
function setFlaky(text: string, flaky: FlakyMap): string {
	const doc = parseYamlDocument(text);
	doc.set('flaky', doc.createNode({ ...flaky }));
	return stringifyYamlDocument(doc);
}

const COMMENTED_CASE = [
	'# Owned by the checkout squad; keep the steps in sync with PROJ-150.',
	'id: TC-011',
	'title: Case TC-011 # inline comment',
	'requirement_ref: PROJ-150',
	'kind: positive',
	'type: web',
	'priority: high',
	"preconditions: ''",
	'steps:',
	'  # the first step opens the cart',
	'  - Open the page',
	'expected: It works',
	'status: approved',
	'',
].join('\n');

async function harness() {
	const root = makeProject();
	const fs = await NodeProjectFs.open(root);
	const store = new SessionStore();
	const changes = new ReviewableChangeService({
		fs,
		store,
		hash: sha256,
		context: {
			writeAllowlist: { projectRoot: fs.root, playwrightTestLocation: 'tests/e2e' },
			allowlist: { entries: [] },
		},
	});
	const submitted: SubmitChangeInput[] = [];
	const spy = {
		submit: (input: SubmitChangeInput) => {
			submitted.push(input);
			return changes.submit(input);
		},
	};
	const service = new MarkFlakyService({
		fs,
		store,
		changes: spy,
		parse: (text) => parseYaml(text),
		setFlaky,
		now: () => NOW,
	});
	return { root, store, service, submitted };
}

function caseFrom(content: string, path: string) {
	const v = validateCaseFile(path, parseYaml(content));
	assert.ok(v.ok, `valid case file ${path}`);
	return v.case;
}

describe('MarkFlakyService (TASK-094)', () => {
	test('REQ-004 c14: adds the flaky map to each linked case, keeps status, names the unlinked result', async () => {
		const { store, service, submitted } = await harness();
		const longLine = `Timeout 5000ms waiting for getByTestId('submit') ${'x'.repeat(300)}`;
		const triageId = putTriage(store, [
			group([
				result('submits', 'TC-007', `${longLine}\n    at cart.spec.ts:12`),
				result('submits again', 'TC-007', 'Timeout again'),
				result('pays', 'TC-009', 'Timeout 3000ms'),
				result('no link', undefined, 'Timeout 1000ms'),
			]),
		]);

		const out = await service.markFlaky({ triage_id: triageId, group_id: GROUP });

		assert.equal(submitted.length, 1, 'one reviewable change');
		assert.deepEqual(
			out.files.map((f) => [f.path, f.action]),
			[
				['qa/cases/PROJ-142/TC-007.yaml', 'modify'],
				['qa/cases/PROJ-150/TC-009.yaml', 'modify'],
			],
		);
		const held = getPendingChange(store, out.change_id);
		const tc7 = caseFrom(held.files[0].content, held.files[0].path);
		assert.equal(tc7.status, 'approved');
		assert.deepEqual(tc7.credentials, ['QA_LOGIN_PASSWORD']);
		assert.equal(tc7.flaky?.marked_at, '2026-11-25');
		assert.equal(tc7.flaky?.failure_group, GROUP);
		assert.ok(tc7.flaky?.note !== undefined && tc7.flaky.note.length <= FLAKY_NOTE_MAX);
		assert.ok(tc7.flaky?.note?.startsWith('Timeout <n>ms') || tc7.flaky?.note?.startsWith('Timeout 5000ms'));
		assert.ok(!tc7.flaky?.note?.includes('\n'), 'first line only');
		const tc9 = caseFrom(held.files[1].content, held.files[1].path);
		assert.equal(tc9.status, 'approved');
		assert.equal(tc9.flaky?.failure_group, GROUP);
		assert.match(held.files[1].diff, /\+flaky:/);

		assert.deepEqual(
			out.skipped.map((s) => [s.code, s.test]),
			[['NO_LINKED_RESULT', 'tests/e2e/cart.spec.ts > no link']],
		);
		assert.deepEqual(out.marked, [
			{ case_id: 'TC-007', path: 'qa/cases/PROJ-142/TC-007.yaml' },
			{ case_id: 'TC-009', path: 'qa/cases/PROJ-150/TC-009.yaml' },
		]);
	});

	test('REQ-004 c14: the note is masked (D10) and at most 200 characters', async () => {
		const { store, service } = await harness();
		const triageId = putTriage(store, [
			group([result('submits', 'TC-009', `Bearer abcdefghijklmnopqrstuvwxyz0123456789 failed ${'y'.repeat(400)}`)]),
		]);
		const out = await service.markFlaky({ triage_id: triageId, group_id: GROUP });
		const held = getPendingChange(store, out.change_id);
		const note = caseFrom(held.files[0].content, held.files[0].path).flaky?.note ?? '';
		assert.ok(note.length > 0 && note.length <= FLAKY_NOTE_MAX);
		assert.ok(!note.includes('abcdefghijklmnopqrstuvwxyz0123456789'), 'the secret is masked');
	});

	test('REQ-004 c14: a linked case without a valid case file is skipped and named', async () => {
		const { store, service } = await harness();
		const triageId = putTriage(store, [
			group([result('a', 'TC-009', 'Timeout'), result('b', 'TC-042', 'Timeout'), result('c', 'TC-010', 'Timeout')]),
		]);
		const out = await service.markFlaky({ triage_id: triageId, group_id: GROUP });
		assert.deepEqual(
			out.files.map((f) => f.path),
			['qa/cases/PROJ-150/TC-009.yaml'],
		);
		assert.deepEqual(
			out.skipped.map((s) => [s.code, s.case_id]),
			[
				['CASE_NOT_APPROVED', 'TC-042'],
				['CASE_NOT_APPROVED', 'TC-010'],
			],
		);
	});

	test('REQ-004 c14: a group with no linked result is refused with NO_LINKED_RESULT naming each result', async () => {
		const { store, service, submitted } = await harness();
		const triageId = putTriage(store, [group([result('x', undefined, 'Timeout'), result('y', undefined, 'Timeout')])]);
		await assert.rejects(
			service.markFlaky({ triage_id: triageId, group_id: GROUP }),
			(error: unknown) =>
				error instanceof QaRefusal &&
				error.code === 'NO_LINKED_RESULT' &&
				error.named.length === 2 &&
				error.named.every((n) => n.kind === 'result'),
		);
		assert.equal(submitted.length, 0);
	});

	test('REQ-004 c9: the change is pending and nothing is written', async () => {
		const { root, store, service } = await harness();
		const triageId = putTriage(store, [group([result('a', 'TC-007', 'Timeout'), result('b', undefined, 'x')])]);
		const before = snapshot(root);
		const out = await service.markFlaky({ triage_id: triageId, group_id: GROUP });
		assert.deepEqual(snapshot(root), before, 'the project is byte-identical');
		const held = getPendingChange(store, out.change_id);
		assert.equal(held.files.length, 1);
		assert.equal(held.files[0].kind, 'case-file');
		assert.ok(held.files[0].base_sha256, 'base hash recorded for the staleness check');
	});

	test('REQ-004 c14: the change carries the dedicated mark_flaky purpose (TL sess-qa-studio-329)', async () => {
		const { store, service, submitted } = await harness();
		const triageId = putTriage(store, [group([result('a', 'TC-009', 'Timeout')])]);
		const out = await service.markFlaky({ triage_id: triageId, group_id: GROUP });
		assert.equal(MARK_FLAKY_PURPOSE, 'mark_flaky');
		assert.equal(submitted[0]?.purpose, 'mark_flaky');
		assert.equal(submitted[0]?.case_id, undefined);
		assert.equal(out.purpose, 'mark_flaky');
		assert.equal(getPendingChange(store, out.change_id).purpose, 'mark_flaky');
	});

	test('REQ-004 c14: a commented case file keeps its comments and other fields byte-identical; only flaky is added', async () => {
		const { root, store, service } = await harness();
		const triageId = putTriage(store, [group([result('a', 'TC-011', 'Timeout 3000ms\n  at x')])]);
		const out = await service.markFlaky({ triage_id: triageId, group_id: GROUP });
		const held = getPendingChange(store, out.change_id);
		const original = readFileSync(join(root, 'qa/cases/PROJ-150/TC-011.yaml'), 'utf8');
		const content = held.files[0]?.content ?? '';
		const tc = caseFrom(content, held.files[0]?.path ?? '');
		assert.ok(tc.flaky?.note, 'a note');
		assert.ok(content.startsWith(original), `the original text is kept byte for byte:\n${content}`);
		assert.equal(
			content.slice(original.length),
			`flaky:\n  marked_at: 2026-11-25\n  failure_group: ${GROUP}\n  note: ${tc.flaky.note}\n`,
		);
		assert.equal(tc.status, 'approved');
	});

	test('REQ-004 c14: more than 5 linked cases is refused with TOO_MANY_LINKED_CASES naming them, before submitting', async () => {
		const { store, service, submitted } = await harness();
		const ids = ['TC-007', 'TC-009', 'TC-011', 'TC-020', 'TC-021', 'TC-022', 'TC-023'];
		const triageId = putTriage(store, [group(ids.map((id) => result(`t ${id}`, id, 'Timeout')))]);
		let caught: unknown;
		try {
			await service.markFlaky({ triage_id: triageId, group_id: GROUP });
		} catch (error) {
			caught = error;
		}
		assert.ok(caught instanceof QaRefusal, `a refusal, never the INTERNAL fault: ${String(caught)}`);
		assert.equal(caught.code, 'TOO_MANY_LINKED_CASES');
		assert.deepEqual(
			caught.named.map((n) => [n.kind, n.name]),
			ids.map((id) => ['case', id]),
		);
		assert.match(caught.message, /in parts/);
		assert.match(caught.message, new RegExp(`at most ${MAX_CHANGE_FILES}`));
		assert.match(
			caught.message,
			/call qa_triage_action again with action mark_flaky and case_ids listing at most 5 of: TC-007, TC-009, TC-011, TC-020, TC-021, TC-022, TC-023/,
			'the refusal says how to call again with case_ids (TL sess-qa-studio-358)',
		);
		assert.equal(submitted.length, 0, 'nothing submitted');
	});

	test('REQ-004 c14: case_ids marks exactly the chosen cases of a 7-case group in one change (TL sess-qa-studio-358)', async () => {
		const { store, service, submitted } = await harness();
		const ids = ['TC-007', 'TC-009', 'TC-011', 'TC-020', 'TC-021', 'TC-022', 'TC-023'];
		const triageId = putTriage(store, [
			group([...ids.map((id) => result(`t ${id}`, id, 'Timeout')), result('no link', undefined, 'Timeout')]),
		]);
		const out = await service.markFlaky({
			triage_id: triageId,
			group_id: GROUP,
			case_ids: ['TC-022', 'TC-009', 'TC-020'],
		});
		assert.equal(submitted.length, 1, 'one change');
		assert.equal(submitted[0]?.purpose, 'mark_flaky');
		assert.deepEqual(
			out.files.map((f) => f.path),
			['qa/cases/PROJ-150/TC-009.yaml', 'qa/cases/PROJ-160/TC-020.yaml', 'qa/cases/PROJ-160/TC-022.yaml'],
		);
		assert.deepEqual(
			out.marked.map((m) => m.case_id),
			['TC-009', 'TC-020', 'TC-022'],
		);
		const held = getPendingChange(store, out.change_id);
		for (const file of held.files) {
			const tc = caseFrom(file.content, file.path);
			assert.equal(tc.status, 'approved');
			assert.equal(tc.flaky?.failure_group, GROUP);
		}
		assert.deepEqual(
			out.skipped.map((s) => [s.code, s.test]),
			[['NO_LINKED_RESULT', 'tests/e2e/cart.spec.ts > no link']],
			'results without a link are still skipped and named',
		);
	});

	test('REQ-004 c14: with case_ids, the linked cases not selected are listed in not_selected (TL sess-qa-studio-369)', async () => {
		const { store, service } = await harness();
		const ids = ['TC-007', 'TC-009', 'TC-011', 'TC-020', 'TC-021', 'TC-022', 'TC-023'];
		const triageId = putTriage(store, [
			group([
				...ids.map((id) => result(`t ${id}`, id, 'Timeout')),
				result('t TC-021 again', 'TC-021', 'Timeout'),
				result('no link', undefined, 'Timeout'),
			]),
		]);
		const out = await service.markFlaky({
			triage_id: triageId,
			group_id: GROUP,
			case_ids: ['TC-022', 'TC-009', 'TC-020'],
		});
		assert.deepEqual(
			out.marked.map((m) => m.case_id),
			['TC-009', 'TC-020', 'TC-022'],
		);
		assert.deepEqual(out.not_selected, [
			{ case_id: 'TC-007', test: 'tests/e2e/cart.spec.ts > t TC-007', test_path: 'tests/e2e/cart.spec.ts' },
			{ case_id: 'TC-011', test: 'tests/e2e/cart.spec.ts > t TC-011', test_path: 'tests/e2e/cart.spec.ts' },
			{ case_id: 'TC-021', test: 'tests/e2e/cart.spec.ts > t TC-021', test_path: 'tests/e2e/cart.spec.ts' },
			{ case_id: 'TC-023', test: 'tests/e2e/cart.spec.ts > t TC-023', test_path: 'tests/e2e/cart.spec.ts' },
		]);
	});

	test('REQ-004 c14: without case_ids, not_selected is empty (TL sess-qa-studio-369)', async () => {
		const { store, service } = await harness();
		const triageId = putTriage(store, [group([result('a', 'TC-007', 'Timeout'), result('b', 'TC-009', 'Timeout')])]);
		const out = await service.markFlaky({ triage_id: triageId, group_id: GROUP });
		assert.deepEqual(out.not_selected, []);
	});

	test('REQ-004 c14: a case_ids entry no result of the group links is refused with NO_LINKED_RESULT naming it; nothing submitted', async () => {
		const { root, store, service, submitted } = await harness();
		const triageId = putTriage(store, [group([result('a', 'TC-007', 'Timeout'), result('b', 'TC-009', 'Timeout')])]);
		const before = snapshot(root);
		let caught: unknown;
		try {
			await service.markFlaky({ triage_id: triageId, group_id: GROUP, case_ids: ['TC-007', 'TC-020'] });
		} catch (error) {
			caught = error;
		}
		assert.ok(caught instanceof QaRefusal, `a refusal: ${String(caught)}`);
		assert.equal(caught.code, 'NO_LINKED_RESULT');
		assert.deepEqual(
			caught.named.map((n) => [n.kind, n.name]),
			[['case', 'TC-020']],
		);
		assert.match(caught.message, /TC-020/);
		assert.equal(submitted.length, 0, 'nothing submitted');
		assert.deepEqual(snapshot(root), before, 'nothing written');
	});

	test('REQ-004 c14: more than 5 case_ids is refused with TOO_MANY_LINKED_CASES before submitting (defence in depth)', async () => {
		const { store, service, submitted } = await harness();
		const ids = ['TC-007', 'TC-009', 'TC-011', 'TC-020', 'TC-021', 'TC-022'];
		const triageId = putTriage(store, [group(ids.map((id) => result(`t ${id}`, id, 'Timeout')))]);
		await assert.rejects(
			service.markFlaky({ triage_id: triageId, group_id: GROUP, case_ids: ids }),
			(error: unknown) =>
				error instanceof QaRefusal &&
				error.code === 'TOO_MANY_LINKED_CASES' &&
				error.named.map((n) => n.name).join() === ids.join(),
		);
		assert.equal(submitted.length, 0);
	});

	test('REQ-004 c14: exactly 5 linked cases is one change', async () => {
		const { store, service } = await harness();
		const ids = ['TC-007', 'TC-009', 'TC-011', 'TC-020', 'TC-021'];
		const triageId = putTriage(store, [group(ids.map((id) => result(`t ${id}`, id, 'Timeout')))]);
		const out = await service.markFlaky({ triage_id: triageId, group_id: GROUP });
		assert.equal(out.files.length, 5);
	});

	test('an unknown group is RESULT_EXPIRED', async () => {
		const { store, service } = await harness();
		const triageId = putTriage(store, [group([result('a', 'TC-007', 'Timeout')])]);
		await assert.rejects(
			service.markFlaky({ triage_id: triageId, group_id: 'FG-00000000' }),
			(error: unknown) => error instanceof QaFault && error.code === 'RESULT_EXPIRED',
		);
	});
});
