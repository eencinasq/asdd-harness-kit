/**
 * TASK-081: review and cases over stdio (REQ-001 c5, c6; REQ-002 c3, c4, c5, c8, c9, c10).
 *
 * Spawns the built server the way an MCP host does: `node bin/qa-studio.mjs` (no command = MCP on stdio) through the
 * `@modelcontextprotocol/client` stdio transport. `QA_STUDIO_PROJECT_ROOT` points at a temp copy of
 * `test/fixtures/project` (removed afterwards), never the committed fixture. Run `pnpm build` first (dist/main.js).
 *
 * Covers every REQ-001 refusal code (NO_CRITERIA as outcome `empty`, REVIEW_INCOMPLETE, REWRITE_MISSING), every
 * REQ-002 refusal code (REQUIREMENT_REF_REQUIRED, REQUIREMENT_REF_UNSAFE, PROPOSAL_INVALID, CREDENTIAL_LITERAL), a full
 * propose -> edit -> approve flow, a refused second approval of the same key, and a content-hash snapshot of the whole
 * temp project before and after proposing and editing (nothing is written while a case is proposed).
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { parse as parseYaml } from 'yaml';

const PACKAGE_ROOT = fileURLToPath(new URL('../..', import.meta.url));
const BIN = join(PACKAGE_ROOT, 'bin/qa-studio.mjs');
const DIST_MAIN = join(PACKAGE_ROOT, 'dist/main.js');
const FIXTURE_PROJECT = join(PACKAGE_ROOT, 'test/fixtures/project');
const REF = 'PROJ-142';

const STORY = [
	'# Login',
	'',
	'## Acceptance criteria',
	'',
	'- AC-1: A registered user signs in with a valid email and password and sees the account menu.',
	'- AC-2: A wrong password shows the error "Invalid credentials" and keeps the user signed out.',
	'- AC-3: The login page should feel fast.',
	'',
].join('\n');

/** A reason category of the verdict schema (design ADR-004). */
const REASON_CATEGORY = 'ambiguous_term';

const NO_CRITERIA_TEXT = 'The login page lets people sign in. There is no list of criteria in this paragraph.';

type CallResult = Awaited<ReturnType<Client['callTool']>>;

interface Named {
	readonly kind: string;
	readonly name: string;
	readonly detail?: string;
}

interface Structured {
	readonly outcome?: string;
	readonly code?: string;
	readonly named?: readonly Named[];
	readonly [key: string]: unknown;
}

const textOf = (result: CallResult): string =>
	(result.content as Array<{ type: string; text?: string }>).map((c) => c.text ?? '').join('\n');

const structuredOf = (result: CallResult): Structured => (result.structuredContent ?? {}) as Structured;

/** Asserts a refusal: a normal result (never `isError`) with the outcome and code, returning its payload. */
function assertRefused(result: CallResult, code: string, outcome = 'refused'): Structured {
	assert.notEqual(result.isError, true, `a refusal is a result, not an error: ${textOf(result)}`);
	const sc = structuredOf(result);
	assert.equal(sc.outcome, outcome, textOf(result));
	assert.equal(sc.code, code, textOf(result));
	assert.match(textOf(result), new RegExp(`\\(${code}\\)`));
	return sc;
}

function assertOk(result: CallResult): Structured {
	assert.notEqual(result.isError, true, textOf(result));
	const sc = structuredOf(result);
	assert.equal(sc.outcome, 'ok', textOf(result));
	return sc;
}

const namedNames = (sc: Structured): string[] => (sc.named ?? []).map((n) => n.name);

/** sha256 of every file under `root`, keyed by relative path (directories show up through their files). */
function snapshot(root: string): Map<string, string> {
	const out = new Map<string, string>();
	const walk = (dir: string): void => {
		for (const entry of readdirSync(dir, { withFileTypes: true })) {
			const full = join(dir, entry.name);
			if (entry.isDirectory()) walk(full);
			else out.set(relative(root, full), createHash('sha256').update(readFileSync(full)).digest('hex'));
		}
	};
	walk(root);
	return out;
}

function assertSameSnapshot(before: Map<string, string>, root: string, why: string): void {
	assert.deepEqual([...snapshot(root).entries()].sort(), [...before.entries()].sort(), why);
}

const validCase = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
	title: 'Login succeeds with a valid account',
	kind: 'positive',
	type: 'web',
	priority: 'high',
	preconditions: 'A registered account; email in env QA_LOGIN_EMAIL, password in env QA_LOGIN_PASSWORD',
	steps: ['Open the login page', 'Enter the account email and password', 'Submit the form'],
	expected: 'The account menu is visible',
	credentials: ['QA_LOGIN_EMAIL', 'QA_LOGIN_PASSWORD'],
	...overrides,
});

describe('review and cases over stdio (TASK-081)', () => {
	let projectRoot = '';
	let client: Client;

	const call = (name: string, args: Record<string, unknown>): Promise<CallResult> =>
		client.callTool({ name, arguments: args });

	const propose = (args: Record<string, unknown>): Promise<CallResult> => call('qa_propose_cases', args);

	/** Proposes valid cases for REF and returns the proposal id. */
	async function proposeValid(cases: Record<string, unknown>[]): Promise<string> {
		const sc = assertOk(await propose({ text: STORY, requirement_ref: REF, cases }));
		assert.equal(sc['stage'], 'proposed');
		const id = sc['proposal_id'];
		assert.equal(typeof id, 'string');
		return id as string;
	}

	before(async () => {
		assert.ok(existsSync(DIST_MAIN), `dist/main.js is missing; run pnpm build first (${DIST_MAIN})`);
		projectRoot = realpathSync(mkdtempSync(join(tmpdir(), 'qa-studio-e2e-review-cases-')));
		cpSync(FIXTURE_PROJECT, projectRoot, { recursive: true });
		const env: Record<string, string> = {};
		for (const [key, value] of Object.entries(process.env)) if (value !== undefined) env[key] = value;
		env['QA_STUDIO_PROJECT_ROOT'] = projectRoot;
		client = new Client({ name: 'qa-studio-e2e', version: '0.0.0' });
		await client.connect(
			new StdioClientTransport({
				command: process.execPath,
				args: [BIN],
				cwd: projectRoot,
				env,
				stderr: 'ignore',
			}),
		);
	});

	after(async () => {
		await client?.close();
		if (projectRoot !== '') rmSync(projectRoot, { recursive: true, force: true });
	});

	test('the server lists the review and case tools and names the temp project root', async () => {
		const { tools } = await client.listTools();
		const names = tools.map((t) => t.name);
		for (const name of ['qa_review_testability', 'qa_propose_cases', 'qa_edit_proposed_case', 'qa_approve_case']) {
			assert.ok(names.includes(name), `missing tool ${name}`);
		}
		const first = await call('qa_review_testability', { text: STORY });
		assert.equal(textOf(first).split('\n')[0], `Project root: ${projectRoot} (from env).`);
	});

	// ---- REQ-001 ----

	test('REQ-001 c5: a text without acceptance criteria is outcome empty (NO_CRITERIA) and returns no verdict', async () => {
		const extract = await call('qa_review_testability', { text: NO_CRITERIA_TEXT });
		const sc = assertRefused(extract, 'NO_CRITERIA', 'empty');
		assert.equal(sc['review'], undefined);
		assert.equal(sc['criteria'], undefined);

		const submit = await call('qa_review_testability', {
			text: NO_CRITERIA_TEXT,
			verdicts: [{ criterion: 'AC-1', verdict: 'verifiable' }],
		});
		const submitted = assertRefused(submit, 'NO_CRITERIA', 'empty');
		assert.equal(submitted['review'], undefined, 'no verdict is returned');
		assert.equal(submitted['review_id'], undefined);
	});

	test('REQ-001 c6: a review that leaves out a criterion is refused (REVIEW_INCOMPLETE) naming it', async () => {
		const extract = assertOk(await call('qa_review_testability', { text: STORY }));
		const keys = (extract['criteria'] as { key: string }[]).map((c) => c.key);
		assert.deepEqual(keys, ['AC-1', 'AC-2', 'AC-3']);

		const result = await call('qa_review_testability', {
			text: STORY,
			verdicts: [
				{ criterion: 'AC-1', verdict: 'verifiable' },
				{ criterion: 'AC-2', verdict: 'verifiable' },
			],
		});
		const sc = assertRefused(result, 'REVIEW_INCOMPLETE');
		assert.ok(namedNames(sc).includes('AC-3'), JSON.stringify(sc.named));
		assert.match(textOf(result), /AC-3/);
		assert.equal(sc['review'], undefined);
	});

	test('REQ-001 c6: a review that gives a criterion two verdicts is refused (REVIEW_INCOMPLETE) naming it', async () => {
		const result = await call('qa_review_testability', {
			text: STORY,
			verdicts: [
				{ criterion: 'AC-1', verdict: 'verifiable' },
				{ criterion: 'AC-2', verdict: 'verifiable' },
				{ criterion: 'AC-2', verdict: 'verifiable' },
				{
					criterion: 'AC-3',
					verdict: 'not_verifiable',
					reason: 'fast is not measurable',
					reason_category: REASON_CATEGORY,
					rewrite: 'The login page shows the form within 2 seconds on a 4G connection.',
				},
			],
		});
		const sc = assertRefused(result, 'REVIEW_INCOMPLETE');
		assert.ok(namedNames(sc).includes('AC-2'), JSON.stringify(sc.named));
		assert.ok(!namedNames(sc).includes('AC-1'));
	});

	test('REQ-001 c2: a not_verifiable verdict without a rewrite is refused (REWRITE_MISSING) naming it', async () => {
		const result = await call('qa_review_testability', {
			text: STORY,
			verdicts: [
				{ criterion: 'AC-1', verdict: 'verifiable' },
				{ criterion: 'AC-2', verdict: 'verifiable' },
				{ criterion: 'AC-3', verdict: 'not_verifiable', reason: 'fast is not measurable' },
			],
		});
		const sc = assertRefused(result, 'REWRITE_MISSING');
		assert.ok(namedNames(sc).includes('AC-3'), JSON.stringify(sc.named));
	});

	test('REQ-001 c1, c2: a complete review returns one verdict per criterion and the rewrite for the PO', async () => {
		const sc = assertOk(
			await call('qa_review_testability', {
				text: STORY,
				verdicts: [
					{ criterion: 'AC-1', verdict: 'verifiable' },
					{ criterion: 'AC-2', verdict: 'verifiable' },
					{
						criterion: 'AC-3',
						verdict: 'not_verifiable',
						reason: 'fast is not measurable',
						reason_category: REASON_CATEGORY,
						rewrite: 'The login page shows the form within 2 seconds on a 4G connection.',
					},
				],
			}),
		);
		assert.equal(sc['stage'], 'review');
		const review = sc['review'] as { key: string; verdict: string; rewrite?: string }[];
		assert.deepEqual(
			review.map((r) => [r.key, r.verdict]),
			[
				['AC-1', 'verifiable'],
				['AC-2', 'verifiable'],
				['AC-3', 'not_verifiable'],
			],
		);
		assert.match(review[2]?.rewrite ?? '', /within 2 seconds/);

		// REQ-001 c3, c7: the review ran with no view; qa_show_review then opens the Testability view with the findings.
		const { tools } = await client.listTools();
		const metaOf = (name: string) =>
			(tools.find((t) => t.name === name)?._meta ?? {}) as { ui?: { resourceUri?: string } };
		assert.equal(metaOf('qa_review_testability').ui, undefined);
		assert.equal(metaOf('qa_show_review').ui?.resourceUri, 'ui://qa-studio/testability.html');
		const shown = assertOk(await call('qa_show_review', { review_id: sc['review_id'] }));
		assert.deepEqual(shown['review'], sc['review']);
		assert.deepEqual(shown['counts'], sc['counts']);
	});

	// ---- REQ-002 refusals ----

	test('REQ-002 c8: criteria without a requirement reference are refused (REQUIREMENT_REF_REQUIRED) and nothing is proposed', async () => {
		const before = snapshot(projectRoot);
		const result = await propose({ text: STORY, cases: [validCase()] });
		const sc = assertRefused(result, 'REQUIREMENT_REF_REQUIRED');
		assert.ok(namedNames(sc).includes('requirement_ref'));
		assert.match(textOf(result), /Ask the engineer/);
		assert.equal(sc['proposal_id'], undefined);
		assert.equal(sc['proposed'], undefined);
		assertSameSnapshot(before, projectRoot, 'a refused proposal writes nothing');
	});

	test('REQ-002 c8: a harness reference the adapter does not supply is refused (REQUIREMENT_REF_REQUIRED)', async () => {
		const result = await propose({ text: STORY, adapter_ref: 'login-slice.REQ-001', cases: [validCase()] });
		const sc = assertRefused(result, 'REQUIREMENT_REF_REQUIRED');
		assert.equal(sc['proposal_id'], undefined);
	});

	for (const unsafe of ['..', '.', '.hidden', 'a/b', 'a\\b', 'PROJ\u0007142', '../qa-escape']) {
		test(`REQ-002 c9: requirement reference ${JSON.stringify(unsafe)} is refused (REQUIREMENT_REF_UNSAFE), named, and no file is written`, async () => {
			const before = snapshot(projectRoot);
			const result = await propose({ text: STORY, requirement_ref: unsafe, cases: [validCase()] });
			const sc = assertRefused(result, 'REQUIREMENT_REF_UNSAFE');
			assert.ok(namedNames(sc).includes(unsafe), JSON.stringify(sc.named));
			assert.equal(sc['proposal_id'], undefined);
			assertSameSnapshot(before, projectRoot, 'an unsafe reference writes nothing');
		});
	}

	test('REQ-002 c9: an unsafe front-matter reference is refused (REQUIREMENT_REF_UNSAFE) and no file is written', async () => {
		const before = snapshot(projectRoot);
		const text = `---\nrequirement_ref: ../../etc\n---\n${STORY}`;
		const sc = assertRefused(await propose({ text, cases: [validCase()] }), 'REQUIREMENT_REF_UNSAFE');
		assert.ok(namedNames(sc).includes('../../etc'), JSON.stringify(sc.named));
		assertSameSnapshot(before, projectRoot, 'an unsafe front-matter reference writes nothing');
	});

	test('REQ-002 c9: an edit to an unsafe requirement reference is refused (REQUIREMENT_REF_UNSAFE) and approval writes no file', async () => {
		const proposalId = await proposeValid([validCase()]);
		const before = snapshot(projectRoot);
		const edit = await call('qa_edit_proposed_case', {
			proposal_id: proposalId,
			key: 'P-1',
			fields: { requirement_ref: '../outside' },
		});
		assert.ok(namedNames(assertRefused(edit, 'REQUIREMENT_REF_UNSAFE')).includes('../outside'));
		const approve = await call('qa_approve_case', {
			proposal_id: proposalId,
			key: 'P-1',
			edits: { requirement_ref: '..' },
		});
		assert.ok(namedNames(assertRefused(approve, 'REQUIREMENT_REF_UNSAFE')).includes('..'));
		assertSameSnapshot(before, projectRoot, 'an unsafe reference on approval writes nothing');
	});

	test('REQ-002 c10: a case without a kind is refused (PROPOSAL_INVALID) naming the case and the field', async () => {
		const { kind: _kind, ...noKind } = validCase();
		const sc = assertRefused(
			await propose({ text: STORY, requirement_ref: REF, cases: [validCase(), noKind] }),
			'PROPOSAL_INVALID',
		);
		const named = sc.named ?? [];
		assert.ok(
			named.some((n) => n.kind === 'case' && n.name === 'P-2'),
			JSON.stringify(named),
		);
		assert.ok(named.some((n) => n.kind === 'field' && n.name === 'kind' && n.detail === 'P-2'));
		assert.ok(!named.some((n) => n.name === 'P-1'), 'the valid case is not named');
		assert.equal(sc['proposal_id'], undefined, 'nothing is held');
	});

	test('REQ-002 c10: a case with more than one kind or type is refused (PROPOSAL_INVALID) naming each field', async () => {
		const sc = assertRefused(
			await propose({
				text: STORY,
				requirement_ref: REF,
				cases: [validCase({ kind: ['positive', 'negative'] }), validCase({ type: ['web', 'API'] })],
			}),
			'PROPOSAL_INVALID',
		);
		const named = sc.named ?? [];
		assert.ok(
			named.some((n) => n.kind === 'field' && n.name === 'kind' && n.detail === 'P-1'),
			JSON.stringify(named),
		);
		assert.ok(named.some((n) => n.kind === 'field' && n.name === 'type' && n.detail === 'P-2'));
	});

	test('REQ-002 c10: a case with an invalid type or a mismatched requirement reference is refused (PROPOSAL_INVALID)', async () => {
		const sc = assertRefused(
			await propose({
				text: STORY,
				requirement_ref: REF,
				cases: [validCase({ type: 'mobile' }), validCase({ requirement_ref: 'PROJ-999' })],
			}),
			'PROPOSAL_INVALID',
		);
		const named = sc.named ?? [];
		assert.ok(
			named.some((n) => n.kind === 'field' && n.name === 'type' && n.detail === 'P-1'),
			JSON.stringify(named),
		);
		assert.ok(named.some((n) => n.kind === 'field' && n.name === 'requirement_ref' && n.detail === 'P-2'));
	});

	test('REQ-002 c6: a credential value given on approval is refused (CREDENTIAL_LITERAL), never echoed, and no file is written', async () => {
		const proposalId = await proposeValid([validCase()]);
		const before = snapshot(projectRoot);
		const secret = 'hunter2-Sup3r';
		const result = await call('qa_approve_case', {
			proposal_id: proposalId,
			key: 'P-1',
			edits: { credentials: [secret] },
		});
		const sc = assertRefused(result, 'CREDENTIAL_LITERAL');
		assert.ok(
			namedNames(sc).some((n) => n.startsWith('credentials')),
			JSON.stringify(sc.named),
		);
		assert.ok(!JSON.stringify(result).includes(secret), 'the credential value is never echoed');
		assertSameSnapshot(before, projectRoot, 'a refused approval writes nothing');
	});

	// ---- REQ-002 flow ----

	test('REQ-002 c3, c4: propose -> edit -> approve writes nothing while proposed, then one approved TC-NNN.yaml', async () => {
		const before = snapshot(projectRoot);
		const existing = readdirSync(join(projectRoot, 'qa/cases', REF));

		const proposed = assertOk(
			await propose({
				text: STORY,
				requirement_ref: REF,
				cases: [
					validCase(),
					validCase({
						title: 'Wrong password is rejected',
						kind: 'negative',
						expected: 'The error "Invalid credentials" is shown',
					}),
				],
			}),
		);
		const proposalId = proposed['proposal_id'] as string;
		const cases = proposed['proposed'] as { key: string; status: string; requirement_ref: string }[];
		assert.deepEqual(
			cases.map((c) => [c.key, c.status, c.requirement_ref]),
			[
				['P-1', 'proposed', REF],
				['P-2', 'proposed', REF],
			],
		);
		assertSameSnapshot(before, projectRoot, 'REQ-002 c3: no file is written after proposing');

		const edited = assertOk(
			await call('qa_edit_proposed_case', {
				proposal_id: proposalId,
				key: 'P-2',
				fields: { priority: 'medium', title: 'A wrong password keeps the user signed out' },
			}),
		);
		const editedCase = edited['case'] as { status: string; priority: string; title: string };
		assert.equal(editedCase.status, 'proposed');
		assert.equal(editedCase.priority, 'medium');
		assertSameSnapshot(before, projectRoot, 'REQ-002 c3: no file is written after editing');

		const approved = assertOk(await call('qa_approve_case', { proposal_id: proposalId, key: 'P-2' }));
		const id = approved['id'] as string;
		const path = approved['path'] as string;
		assert.match(id, /^TC-\d{3,}$/);
		assert.ok(!existing.includes(`${id}.yaml`), `REQ-002 c5: ${id} is not used by another case`);
		assert.equal(path, `qa/cases/${REF}/${id}.yaml`);

		const after = snapshot(projectRoot);
		const added = [...after.keys()].filter((k) => !before.has(k));
		assert.deepEqual(added, [join('qa/cases', REF, `${id}.yaml`)], 'exactly one file is written');
		for (const [file, hash] of before) assert.equal(after.get(file), hash, `${file} is unchanged`);

		const written = parseYaml(readFileSync(join(projectRoot, path), 'utf8')) as Record<string, unknown>;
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
			assert.ok(field in written, `REQ-002 c4: field ${field} is written`);
		}
		assert.equal(written['status'], 'approved');
		assert.equal(written['requirement_ref'], REF);
		assert.equal(written['id'], id);
		assert.equal(written['kind'], 'negative');
		assert.equal(written['priority'], 'medium');
		assert.equal(written['title'], 'A wrong password keeps the user signed out');
		assert.deepEqual(written['credentials'], ['QA_LOGIN_EMAIL', 'QA_LOGIN_PASSWORD']);

		const remaining = approved['proposed'] as { key: string }[];
		assert.deepEqual(
			remaining.map((c) => c.key),
			['P-1'],
		);

		// P1 carry-over: the same key cannot be approved twice, and the refusal writes nothing.
		const beforeSecond = snapshot(projectRoot);
		const second = await call('qa_approve_case', { proposal_id: proposalId, key: 'P-2' });
		const sc = assertRefused(second, 'PROPOSAL_INVALID');
		assert.ok(namedNames(sc).includes('P-2'), JSON.stringify(sc.named));
		assertSameSnapshot(beforeSecond, projectRoot, 'a second approval of the same key writes nothing');
	});

	test('REQ-002 c5: a second approval of the last case is refused with PROPOSAL_INVALID naming the key', async () => {
		const proposalId = await proposeValid([validCase({ title: 'Single case proposal' })]);
		const first = assertOk(await call('qa_approve_case', { proposal_id: proposalId, key: 'P-1' }));
		assert.equal(first['proposal_open'], false);
		assert.ok(existsSync(join(projectRoot, first['path'] as string)));

		const before = snapshot(projectRoot);
		const again = await call('qa_approve_case', { proposal_id: proposalId, key: 'P-1' });
		// The closed proposal stays held with no cases until its TTL ends: the key is unknown (refusal, not a fault).
		const sc = assertRefused(again, 'PROPOSAL_INVALID');
		assert.ok(namedNames(sc).includes('P-1'), JSON.stringify(sc.named));
		assertSameSnapshot(before, projectRoot, 'a second approval of a closed proposal writes nothing');
	});
});
