import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { QaFault, QaRefusal, type QaRefusalCode } from '../domain/errors.ts';
import type {
	FileWriter,
	FsStat,
	ProjectFs,
	RequirementsListing,
	RequirementsSource,
	WalkResult,
} from '../ports/index.ts';
import {
	type CaseProposalDeps,
	CaseProposalService,
	MAX_PROPOSED_CASES,
	readFrontMatterRef,
	type SubmittedCase,
} from './case-proposal.service.ts';
import { SessionStore } from './session-store.ts';

const STORY = `# Login

## Acceptance criteria
- AC-1: A wrong password is rejected
- AC-2: A locked account cannot sign in
`;

function memoryFs(files: Record<string, string> = {}): ProjectFs & { reads: string[] } {
	const reads: string[] = [];
	return {
		root: '/project',
		reads,
		async readText(path) {
			reads.push(path);
			const text = files[path];
			if (text === undefined) throw new QaFault('INTERNAL', `missing ${path}`);
			return text;
		},
		async readBytes() {
			throw new Error('not used');
		},
		async stat(path): Promise<FsStat | null> {
			if (files[path] !== undefined) return { kind: 'file', size: files[path].length, mtimeMs: 0 };
			const dir = `${path}/`;
			return Object.keys(files).some((f) => f.startsWith(dir)) ? { kind: 'directory', size: 0, mtimeMs: 0 } : null;
		},
		async list(dir) {
			const prefix = `${dir}/`;
			const names = Object.keys(files)
				.filter((f) => f.startsWith(prefix))
				.map((f) => f.slice(prefix.length).split('/')[0] ?? '');
			return [...new Set(names)].sort();
		},
		async walk(): Promise<WalkResult> {
			return { files: [], truncated: false };
		},
	};
}

/** A FileWriter spy: every call is recorded and fails the test (REQ-002 c3). */
function spyWriter(): FileWriter & { calls: string[] } {
	const calls: string[] = [];
	return {
		calls,
		async createExclusive(file) {
			calls.push(`createExclusive ${file.path}`);
			return { status: 'created', path: file.path };
		},
		async writeAll(files) {
			calls.push(`writeAll ${files.map((f) => f.path).join(',')}`);
			return { written: files.map((f) => f.path) };
		},
		async ensureDir(dir) {
			calls.push(`ensureDir ${dir}`);
		},
	};
}

function harness(listing: RequirementsListing): RequirementsSource & { calls: (string | undefined)[] } {
	const calls: (string | undefined)[] = [];
	return {
		calls,
		async list(sliceId) {
			calls.push(sliceId);
			return listing;
		},
	};
}

/** Minimal YAML stand-in for the injected parser: the fixture files are JSON (a YAML subset). */
const parseCaseText = (text: string): unknown => JSON.parse(text);

function setup(overrides: Partial<CaseProposalDeps> = {}) {
	const sessions = new SessionStore({
		now: () => 1_000,
		newId: (() => {
			let n = 0;
			return () => `prop-${++n}`;
		})(),
	});
	const fs = memoryFs();
	const deps: CaseProposalDeps = { fs, sessions, parseCaseText, ...overrides };
	return { service: new CaseProposalService(deps), sessions, fs };
}

function aCase(overrides: Record<string, unknown> = {}): SubmittedCase {
	return {
		title: 'Login rejects a wrong password',
		kind: 'negative',
		type: 'web',
		priority: 'high',
		preconditions: 'A registered account exists',
		steps: ['Open the login page', 'Enter a wrong password', 'Submit'],
		expected: 'The page shows "Invalid credentials"',
		...overrides,
	} as SubmittedCase;
}

async function refusal(promise: Promise<unknown>, code: QaRefusalCode): Promise<QaRefusal> {
	try {
		await promise;
	} catch (err) {
		assert.ok(err instanceof QaRefusal, `expected QaRefusal, got ${String(err)}`);
		assert.equal(err.code, code);
		return err;
	}
	assert.fail(`expected refusal ${code}`);
}

describe('A03 case proposal service: reference resolution (design §4.3)', () => {
	test('REQ-002 c8: no argument, no front matter, no harness reference: asks and holds nothing', async () => {
		const { service, sessions } = setup();
		const err = await refusal(service.propose({ text: STORY, cases: [aCase()] }), 'REQUIREMENT_REF_REQUIRED');
		assert.match(err.message, /requirement reference/i);
		assert.equal(sessions.size('proposal'), 0);
	});

	test('REQ-002 c8: the argument wins over front matter and the harness reference', async () => {
		const source = harness({ available: true, entries: [], unreadable: [] });
		const { service } = setup({ requirements: source });
		const text = `---\nrequirement_ref: FROM-FM\n---\n${STORY}`;
		const result = await service.propose({ text, requirement_ref: 'PROJ-142', adapter_ref: 'checkout.REQ-004' });
		assert.equal(result.requirement_ref, 'PROJ-142');
		assert.equal(result.requirement_ref_source, 'argument');
		assert.deepEqual(source.calls, []);
	});

	test('REQ-002 c8: YAML front matter `requirement_ref:` is used when no argument is given', async () => {
		const { service } = setup();
		const result = await service.propose({ text: `---\nrequirement_ref: "story-login"\n---\n${STORY}` });
		assert.equal(result.requirement_ref, 'story-login');
		assert.equal(result.requirement_ref_source, 'front_matter');
	});

	test('REQ-002 c8: a `Requirement-Ref:` line is front matter too', async () => {
		assert.equal(readFrontMatterRef(`Requirement-Ref: PROJ-7\n${STORY}`), 'PROJ-7');
		assert.equal(readFrontMatterRef(STORY), undefined);
		assert.equal(readFrontMatterRef('- requirement_ref: X is a list item, not front matter'), undefined);
	});

	test('REQ-002 c8: a harness reference listed by the RequirementsSource is used third', async () => {
		const source = harness({
			available: true,
			unreadable: [],
			entries: [{ sliceId: 'checkout', reqId: 'REQ-004', ref: 'checkout.REQ-004', title: 'Pay', criteria: [] }],
		});
		const { service } = setup({ requirements: source });
		const result = await service.propose({ text: STORY, adapter_ref: 'checkout.REQ-004' });
		assert.equal(result.requirement_ref, 'checkout.REQ-004');
		assert.equal(result.requirement_ref_source, 'harness');
		assert.deepEqual(source.calls, ['checkout']);
	});

	test('REQ-002 c8: a harness reference the adapter does not list, or no adapter, still asks', async () => {
		const unavailable = setup({ requirements: harness({ available: false }) });
		await refusal(
			unavailable.service.propose({ text: STORY, adapter_ref: 'checkout.REQ-004' }),
			'REQUIREMENT_REF_REQUIRED',
		);
		const noAdapter = setup();
		await refusal(
			noAdapter.service.propose({ text: STORY, adapter_ref: 'checkout.REQ-004' }),
			'REQUIREMENT_REF_REQUIRED',
		);
		const unlisted = setup({ requirements: harness({ available: true, entries: [], unreadable: [] }) });
		await refusal(
			unlisted.service.propose({ text: STORY, adapter_ref: 'checkout.REQ-009' }),
			'REQUIREMENT_REF_REQUIRED',
		);
		assert.equal(unlisted.sessions.size('proposal'), 0);
	});

	for (const bad of ['', '.', '..', '.hidden', 'a/b', 'a\\b', 'a\u0001b', '../etc']) {
		test(`REQ-002 c9: unsafe reference ${JSON.stringify(bad)} is refused, named, and nothing is held or written`, async () => {
			const writer = spyWriter();
			const sessions = new SessionStore();
			const service = new CaseProposalService({ fs: memoryFs(), sessions, parseCaseText, ...{ writer } });
			const err = await refusal(
				service.propose({ text: STORY, requirement_ref: bad, cases: [aCase()] }),
				'REQUIREMENT_REF_UNSAFE',
			);
			assert.deepEqual(
				err.named.map((n) => n.name),
				[bad],
			);
			assert.equal(sessions.size('proposal'), 0);
			assert.deepEqual(writer.calls, []);
		});
	}

	test('REQ-002 c9: an unsafe front-matter reference is refused, not skipped', async () => {
		const { service } = setup();
		await refusal(service.propose({ text: `Requirement-Ref: ../x\n${STORY}` }), 'REQUIREMENT_REF_UNSAFE');
	});
});

describe('A03 case proposal service: criteria and approved cases', () => {
	test('REQ-002 c1: without cases it returns the criteria (D02) and the approved cases for the reference', async () => {
		const fs = memoryFs({
			'qa/cases/PROJ-142/TC-001.yaml': JSON.stringify({
				id: 'TC-001',
				title: 'Login works',
				requirement_ref: 'PROJ-142',
				kind: 'positive',
				type: 'web',
				priority: 'high',
				preconditions: '',
				steps: 'Sign in',
				expected: 'Signed in',
				status: 'approved',
			}),
			'qa/cases/PROJ-142/TC-002.yaml': JSON.stringify({ id: 'TC-002', title: 'broken' }),
			'qa/cases/PROJ-142/notes.txt': 'ignored',
			'qa/cases/OTHER/TC-003.yaml': '{}',
		});
		const { service, sessions } = setup({ fs });
		const result = await service.propose({ text: STORY, requirement_ref: 'PROJ-142' });
		assert.deepEqual(
			result.criteria.map((c) => c.key),
			['AC-1', 'AC-2'],
		);
		assert.deepEqual(
			result.approved_cases.map((c) => c.id),
			['TC-001'],
		);
		assert.deepEqual(result.approved_cases[0]?.steps, ['Sign in']);
		assert.deepEqual(
			result.invalid_case_files.map((f) => f.file),
			['qa/cases/PROJ-142/TC-002.yaml'],
		);
		assert.equal(result.proposal_id, undefined);
		assert.equal(sessions.size('proposal'), 0);
		assert.ok(!fs.reads.some((p) => p.includes('OTHER')));
	});

	test('REQ-002 c1: no folder for the reference gives no approved cases', async () => {
		const { service } = setup();
		const result = await service.propose({ text: STORY, requirement_ref: 'NEW-1' });
		assert.deepEqual(result.approved_cases, []);
		assert.deepEqual(result.invalid_case_files, []);
	});
});

describe('A03 case proposal service: validate and hold', () => {
	test('REQ-002 c1: submitted cases are held as `proposed` with keys P-n and the reference', async () => {
		const { service, sessions } = setup();
		const result = await service.propose({
			text: STORY,
			requirement_ref: 'PROJ-142',
			cases: [aCase(), aCase({ kind: 'boundary', type: 'API', steps: 'One step' })],
		});
		assert.equal(result.proposal_id, 'prop-1');
		assert.deepEqual(
			result.proposed?.map((c) => [c.key, c.status, c.requirement_ref, c.kind, c.type]),
			[
				['P-1', 'proposed', 'PROJ-142', 'negative', 'web'],
				['P-2', 'proposed', 'PROJ-142', 'boundary', 'API'],
			],
		);
		assert.deepEqual(result.proposed?.[1]?.steps, ['One step']);
		assert.equal(sessions.size('proposal'), 1);
		assert.deepEqual(service.getCase('prop-1', 'P-2').kind, 'boundary');
	});

	test('REQ-002 c3: proposing cases never touches the file system for writing (spied FileWriter)', async () => {
		const writer = spyWriter();
		const fs = memoryFs();
		// The writer is wired next to the service's own dependencies, as the composition root would have it at hand.
		const wiring = { fs, sessions: new SessionStore(), parseCaseText, writer };
		const service = new CaseProposalService(wiring);
		const { proposal_id } = await service.propose({ text: STORY, requirement_ref: 'PROJ-142', cases: [aCase()] });
		await service.edit(proposal_id ?? '', 'P-1', { priority: 'low' });
		assert.deepEqual(writer.calls, []);
		assert.ok(fs.reads.every((p) => p.startsWith('qa/cases/PROJ-142/')));
	});

	const invalid: [string, Record<string, unknown>, string][] = [
		['missing kind', { kind: undefined }, 'kind'],
		['two kinds', { kind: ['positive', 'negative'] }, 'kind'],
		['unknown kind', { kind: 'happy' }, 'kind'],
		['missing type', { type: undefined }, 'type'],
		['two types', { type: ['web', 'API'] }, 'type'],
		['lower-case api type', { type: 'api' }, 'type'],
		['other requirement reference', { requirement_ref: 'OTHER-1' }, 'requirement_ref'],
		['empty title', { title: ' ' }, 'title'],
		['bad priority', { priority: 'urgent' }, 'priority'],
		['empty steps', { steps: [] }, 'steps'],
		['missing expected', { expected: undefined }, 'expected'],
		['credential value', { credentials: ['hunter2!'] }, 'credentials'],
		['status approved', { status: 'approved' }, 'status'],
		['id set', { id: 'TC-001' }, 'id'],
	];
	for (const [label, override, field] of invalid) {
		test(`REQ-002 c10: a case with ${label} is refused naming the case and the field \`${field}\``, async () => {
			const { service, sessions } = setup();
			const err = await refusal(
				service.propose({ text: STORY, requirement_ref: 'PROJ-142', cases: [aCase(), aCase(override)] }),
				'PROPOSAL_INVALID',
			);
			assert.deepEqual(
				err.named.filter((n) => n.kind === 'field').map((n) => [n.name, n.detail]),
				[[field, 'P-2']],
			);
			assert.ok(err.named.some((n) => n.kind === 'case' && n.name === 'P-2'));
			assert.match(err.message, new RegExp(`P-2.*${field}`));
			assert.equal(sessions.size('proposal'), 0);
		});
	}

	test('REQ-002 c10: a case that is not an object is refused naming the case', async () => {
		const { service } = setup();
		const err = await refusal(
			service.propose({ text: STORY, requirement_ref: 'PROJ-142', cases: ['nope' as unknown as SubmittedCase] }),
			'PROPOSAL_INVALID',
		);
		assert.ok(err.named.some((n) => n.kind === 'case' && n.name === 'P-1'));
	});

	test(`REQ-002 c10: more than ${MAX_PROPOSED_CASES} cases, or an empty list, is refused naming \`cases\``, async () => {
		const { service } = setup();
		const many = Array.from({ length: MAX_PROPOSED_CASES + 1 }, () => aCase());
		const err = await refusal(
			service.propose({ text: STORY, requirement_ref: 'PROJ-142', cases: many }),
			'PROPOSAL_INVALID',
		);
		assert.deepEqual(
			err.named.map((n) => n.name),
			['cases'],
		);
		await refusal(service.propose({ text: STORY, requirement_ref: 'PROJ-142', cases: [] }), 'PROPOSAL_INVALID');
		const ok = await service.propose({
			text: STORY,
			requirement_ref: 'PROJ-142',
			cases: Array.from({ length: MAX_PROPOSED_CASES }, () => aCase()),
		});
		assert.equal(ok.proposed?.length, MAX_PROPOSED_CASES);
	});
});

describe('A03 case proposal service: edit', () => {
	async function held() {
		const ctx = setup();
		const result = await ctx.service.propose({
			text: STORY,
			requirement_ref: 'PROJ-142',
			cases: [aCase(), aCase({ title: 'Second' })],
		});
		return { ...ctx, id: result.proposal_id ?? '' };
	}

	test('REQ-002 c2: an edit to every c4 field before approval is applied and kept', async () => {
		const { service, id } = await held();
		const updated = await service.edit(id, 'P-2', {
			title: 'Edited',
			requirement_ref: 'PROJ-143',
			kind: 'boundary',
			type: 'API',
			priority: 'low',
			preconditions: ['One', 'Two'],
			steps: 'Single step',
			expected: 'Edited outcome',
			credentials: ['QA_LOGIN_PASSWORD'],
		});
		assert.equal(updated.key, 'P-2');
		assert.equal(updated.status, 'proposed');
		assert.equal(updated.title, 'Edited');
		assert.equal(updated.requirement_ref, 'PROJ-143');
		assert.deepEqual(updated.steps, ['Single step']);
		assert.deepEqual(updated.credentials, ['QA_LOGIN_PASSWORD']);
		assert.deepEqual(service.getCase(id, 'P-2'), updated);
		assert.equal(service.getCase(id, 'P-1').title, 'Login rejects a wrong password');
	});

	test('REQ-002 c2: an edit is re-validated; an invalid one is refused naming the field and changes nothing', async () => {
		const { service, id } = await held();
		const err = await refusal(service.edit(id, 'P-1', { kind: 'sideways' as never }), 'PROPOSAL_INVALID');
		assert.deepEqual(
			err.named.filter((n) => n.kind === 'field').map((n) => n.name),
			['kind'],
		);
		assert.equal(service.getCase(id, 'P-1').kind, 'negative');
	});

	test('REQ-002 c2, c9: an edit to an unsafe requirement reference is refused with REQUIREMENT_REF_UNSAFE', async () => {
		const { service, id } = await held();
		await refusal(service.edit(id, 'P-1', { requirement_ref: '../x' }), 'REQUIREMENT_REF_UNSAFE');
		assert.equal(service.getCase(id, 'P-1').requirement_ref, 'PROJ-142');
	});

	test('REQ-002 c2: `id` and `status` are not editable before approval, and unknown fields are refused', async () => {
		const { service, id } = await held();
		for (const field of ['id', 'status', 'colour']) {
			const err = await refusal(service.edit(id, 'P-1', { [field]: 'x' } as never), 'PROPOSAL_INVALID');
			assert.ok(err.named.some((n) => n.kind === 'field' && n.name === field));
		}
	});

	test('REQ-002 c2: an unknown key is refused naming the key; an unknown proposal is RESULT_EXPIRED', async () => {
		const { service, id } = await held();
		const err = await refusal(service.edit(id, 'P-9', { priority: 'low' }), 'PROPOSAL_INVALID');
		assert.ok(err.named.some((n) => n.kind === 'key' && n.name === 'P-9'));
		await assert.rejects(service.edit('nope', 'P-1', { priority: 'low' }), (e: unknown) => {
			assert.ok(e instanceof QaFault);
			assert.equal(e.code, 'RESULT_EXPIRED');
			return true;
		});
	});
});

describe('A03 case proposal service: remove an approved case', () => {
	function expired(fn: () => unknown): void {
		assert.throws(fn, (e: unknown) => {
			assert.ok(e instanceof QaFault);
			assert.equal(e.code, 'RESULT_EXPIRED');
			return true;
		});
	}

	function unknownKey(fn: () => unknown, key: string): void {
		assert.throws(fn, (e: unknown) => {
			assert.ok(e instanceof QaRefusal, `expected QaRefusal, got ${String(e)}`);
			assert.equal(e.code, 'PROPOSAL_INVALID');
			assert.ok(e.named.some((n) => n.kind === 'key' && n.name === key));
			return true;
		});
	}

	test("REQ-002 c5: an approved case can't be approved again: removed from the held proposal", async () => {
		const { service } = setup();
		const result = await service.propose({
			text: STORY,
			requirement_ref: 'PROJ-142',
			cases: [aCase(), aCase({ title: 'Second' })],
		});
		const id = result.proposal_id ?? '';
		const approved = service.getCase(id, 'P-1');
		const remaining = service.remove(id, 'P-1');
		assert.deepEqual(
			remaining.cases.map((c) => c.key),
			['P-2'],
		);
		assert.equal(remaining.requirement_ref, 'PROJ-142');
		assert.deepEqual(service.get(id), remaining);
		assert.equal(approved.key, 'P-1');
		unknownKey(() => service.getCase(id, 'P-1'), 'P-1');
		assert.equal(service.getCase(id, 'P-2').title, 'Second');
	});

	test('REQ-002 c5: removing the last case keeps the proposal held with no cases until its TTL ends', async () => {
		let now = 1_000;
		const sessions = new SessionStore({ now: () => now, newId: () => 'prop-last' });
		const service = new CaseProposalService({ fs: memoryFs(), sessions, parseCaseText });
		await service.propose({ text: STORY, requirement_ref: 'PROJ-142', cases: [aCase()] });
		const remaining = service.remove('prop-last', 'P-1');
		assert.deepEqual(remaining.cases, []);
		assert.equal(sessions.size('proposal'), 1);
		assert.deepEqual(service.get('prop-last'), { requirement_ref: 'PROJ-142', cases: [] });
		unknownKey(() => service.getCase('prop-last', 'P-1'), 'P-1');
		await assert.rejects(service.edit('prop-last', 'P-1', { priority: 'low' }), (e: unknown) => {
			assert.ok(e instanceof QaRefusal);
			assert.equal(e.code, 'PROPOSAL_INVALID');
			assert.ok(e.named.some((n) => n.kind === 'key' && n.name === 'P-1'));
			return true;
		});
		now = 1_000 + 24 * 60 * 60 * 1000;
		expired(() => service.get('prop-last'));
		expired(() => service.getCase('prop-last', 'P-1'));
	});

	test('REQ-002 c5: a second approval of the last case is refused with PROPOSAL_INVALID naming the key', async () => {
		const { service } = setup();
		const result = await service.propose({ text: STORY, requirement_ref: 'PROJ-142', cases: [aCase()] });
		const id = result.proposal_id ?? '';
		service.getCase(id, 'P-1');
		service.remove(id, 'P-1');
		unknownKey(() => service.getCase(id, 'P-1'), 'P-1');
		unknownKey(() => service.remove(id, 'P-1'), 'P-1');
		assert.deepEqual(service.get(id).cases, []);
	});

	test('REQ-002 c5: an unknown key is refused like getCase and changes nothing; an unknown proposal is RESULT_EXPIRED', async () => {
		const { service } = setup();
		const result = await service.propose({ text: STORY, requirement_ref: 'PROJ-142', cases: [aCase()] });
		const id = result.proposal_id ?? '';
		unknownKey(() => service.remove(id, 'P-9'), 'P-9');
		assert.equal(service.get(id).cases.length, 1);
		expired(() => service.remove('nope', 'P-1'));
	});

	test('REQ-002 c5: a remove keeps the proposal TTL; an expired proposal is RESULT_EXPIRED', async () => {
		let now = 1_000;
		const sessions = new SessionStore({ now: () => now, newId: () => 'prop-ttl' });
		const service = new CaseProposalService({ fs: memoryFs(), sessions, parseCaseText });
		await service.propose({ text: STORY, requirement_ref: 'PROJ-142', cases: [aCase(), aCase(), aCase()] });
		const ttl = 24 * 60 * 60 * 1000;
		now = 1_000 + ttl - 1;
		service.remove('prop-ttl', 'P-1');
		now = 1_000 + ttl;
		expired(() => service.get('prop-ttl'));
		expired(() => service.remove('prop-ttl', 'P-2'));
	});
});
