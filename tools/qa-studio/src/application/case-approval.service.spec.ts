import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { QaFault, QaRefusal, type QaRefusalCode } from '../domain/errors.ts';
import { testCaseSchema } from '../domain/test-case.ts';
import type { WriteAllowlist } from '../domain/write-allowlist.ts';
import type {
	CreateExclusiveResult,
	DomainEventName,
	EventLog,
	FileToWrite,
	FileWriter,
	FsStat,
	ProjectFs,
	WalkResult,
} from '../ports/index.ts';
import { type CaseApprovalDeps, CaseApprovalService, KeyedMutex } from './case-approval.service.ts';
import { CaseProposalService, type SubmittedCase } from './case-proposal.service.ts';
import { SessionStore } from './session-store.ts';

const STORY = '# Login\n\n- AC-1: A wrong password is rejected\n';

/** In-memory project: the fs reads what the writer created, so allocation sees earlier approvals. */
function memoryProject(initial: Record<string, string> = {}) {
	const files = new Map(Object.entries(initial));
	const fs: ProjectFs = {
		root: '/project',
		async readText(path) {
			const text = files.get(path);
			if (text === undefined) throw new QaFault('INTERNAL', `missing ${path}`);
			return text;
		},
		async readBytes() {
			throw new Error('not used');
		},
		async stat(path): Promise<FsStat | null> {
			return files.has(path) ? { kind: 'file', size: 0, mtimeMs: 0 } : null;
		},
		async list(dir) {
			const prefix = `${dir}/`;
			const names = [...files.keys()]
				.filter((f) => f.startsWith(prefix))
				.map((f) => f.slice(prefix.length).split('/')[0] ?? '');
			// Yield so that unserialized approvals would interleave here.
			await new Promise((resolve) => setImmediate(resolve));
			return [...new Set(names)].sort();
		},
		async walk(): Promise<WalkResult> {
			return { files: [], truncated: false };
		},
	};
	/** Paths taken by "another process": reported as `exists` without being listed. */
	const takenElsewhere = new Set<string>();
	const results: CreateExclusiveResult[] = [];
	const writer: FileWriter & { results: CreateExclusiveResult[] } = {
		results,
		async createExclusive(file: FileToWrite) {
			await new Promise((resolve) => setImmediate(resolve));
			const exists = files.has(file.path) || takenElsewhere.has(file.path);
			const result: CreateExclusiveResult = exists
				? { status: 'exists', path: file.path }
				: { status: 'created', path: file.path };
			if (!exists) files.set(file.path, file.content);
			results.push(result);
			return result;
		},
		async writeAll() {
			throw new Error('not used');
		},
		async ensureDir() {
			throw new Error('not used');
		},
	};
	return { files, fs, writer, takenElsewhere };
}

const ALLOWLIST: WriteAllowlist = { projectRoot: '/project' };

function setup(initial: Record<string, string> = {}, overrides: Partial<CaseApprovalDeps> = {}) {
	const project = memoryProject(initial);
	const sessions = new SessionStore({ now: () => 1_000 });
	const proposals = new CaseProposalService({ fs: project.fs, sessions, parseCaseText: (t) => JSON.parse(t) });
	const deps: CaseApprovalDeps = {
		fs: project.fs,
		writer: project.writer,
		proposals,
		writeAllowlist: () => ALLOWLIST,
		stringify: (value) => `${JSON.stringify(value, null, 2)}\n`,
		mutex: new KeyedMutex(),
		...overrides,
	};
	return { ...project, proposals, service: new CaseApprovalService(deps) };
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

async function propose(proposals: CaseProposalService, cases: SubmittedCase[], ref = 'PROJ-142') {
	const result = await proposals.propose({ text: STORY, requirement_ref: ref, cases });
	return result.proposal_id as string;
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

describe('A03 case approval service: the case file (REQ-002 c4)', () => {
	test('REQ-002 c4: writes qa/cases/<ref>/TC-NNN.yaml with the §4.3 fields and status approved', async () => {
		const { service, proposals, files } = setup();
		const id = await propose(proposals, [aCase()]);
		const approved = await service.approve({ proposal_id: id, key: 'P-1' });

		assert.equal(approved.id, 'TC-001');
		assert.equal(approved.path, 'qa/cases/PROJ-142/TC-001.yaml');
		const written = JSON.parse(files.get(approved.path) ?? 'null');
		assert.deepEqual(Object.keys(written), [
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
		]);
		assert.equal(written.id, 'TC-001');
		assert.equal(written.requirement_ref, 'PROJ-142');
		assert.equal(written.status, 'approved');
		assert.deepEqual(written.steps, ['Open the login page', 'Enter a wrong password', 'Submit']);
		assert.ok(testCaseSchema.safeParse(written).success);
		assert.deepEqual(approved.case, written);
	});

	test('REQ-002 c4: applies the edits given with the approval before writing', async () => {
		const { service, proposals, files } = setup();
		const id = await propose(proposals, [aCase()]);
		const approved = await service.approve({ proposal_id: id, key: 'P-1', edits: { priority: 'low' } });
		assert.equal(JSON.parse(files.get(approved.path) ?? 'null').priority, 'low');
		assert.equal(proposals.getCase(id, 'P-1').priority, 'low');
	});

	test('REQ-002 c4: an invalid edit is refused with PROPOSAL_INVALID and nothing is written', async () => {
		const { service, proposals, writer } = setup();
		const id = await propose(proposals, [aCase()]);
		await refusal(service.approve({ proposal_id: id, key: 'P-1', edits: { kind: 'sideways' } }), 'PROPOSAL_INVALID');
		assert.equal(writer.results.length, 0);
	});

	test('REQ-002 c4: the target path is checked against the write allowlist before the writer is called', async () => {
		const { service, proposals, writer } = setup({}, { writeAllowlist: () => ({ projectRoot: 'relative/root' }) });
		const id = await propose(proposals, [aCase()]);
		await assert.rejects(
			service.approve({ proposal_id: id, key: 'P-1' }),
			(err: unknown) => err instanceof QaFault && err.code === 'PROJECT_ROOT_INVALID',
		);
		assert.equal(writer.results.length, 0);
	});
});

describe('A03 case approval service: ID allocation (REQ-002 c5)', () => {
	test('REQ-002 c5: allocates the highest TC number across every reference folder plus one', async () => {
		const { service, proposals } = setup({
			'qa/cases/PROJ-142/TC-002.yaml': '{}',
			'qa/cases/OTHER-1/TC-007.yaml': '{}',
			'qa/cases/OTHER-1/notes.md': '',
		});
		const id = await propose(proposals, [aCase()]);
		const approved = await service.approve({ proposal_id: id, key: 'P-1' });
		assert.equal(approved.id, 'TC-008');
	});

	test('REQ-002 c5: two concurrent approvals get distinct ids without an EEXIST collision', async () => {
		const { service, proposals, writer } = setup({ 'qa/cases/PROJ-142/TC-001.yaml': '{}' });
		const id = await propose(proposals, [aCase(), aCase({ title: 'Locked account cannot sign in' })]);
		const [a, b] = await Promise.all([
			service.approve({ proposal_id: id, key: 'P-1' }),
			service.approve({ proposal_id: id, key: 'P-2' }),
		]);
		assert.deepEqual([a.id, b.id].sort(), ['TC-002', 'TC-003']);
		assert.ok(writer.results.every((r) => r.status === 'created'));
	});

	test('REQ-002 c5: two service instances sharing the default mutex also get distinct ids', async () => {
		const project = memoryProject();
		const sessions = new SessionStore();
		const proposals = new CaseProposalService({ fs: project.fs, sessions, parseCaseText: JSON.parse });
		const deps: CaseApprovalDeps = {
			fs: project.fs,
			writer: project.writer,
			proposals,
			writeAllowlist: async () => ALLOWLIST,
			stringify: JSON.stringify,
		};
		const id = await propose(proposals, [aCase(), aCase()]);
		const [a, b] = await Promise.all([
			new CaseApprovalService(deps).approve({ proposal_id: id, key: 'P-1' }),
			new CaseApprovalService(deps).approve({ proposal_id: id, key: 'P-2' }),
		]);
		assert.notEqual(a.id, b.id);
		assert.ok(project.writer.results.every((r) => r.status === 'created'));
	});

	test('REQ-002 c5: on EEXIST the id is recomputed and creation retried', async () => {
		const { service, proposals, writer, takenElsewhere, files } = setup({ 'qa/cases/PROJ-142/TC-002.yaml': '{}' });
		takenElsewhere.add('qa/cases/PROJ-142/TC-003.yaml');
		takenElsewhere.add('qa/cases/PROJ-142/TC-004.yaml');
		const id = await propose(proposals, [aCase()]);
		const approved = await service.approve({ proposal_id: id, key: 'P-1' });
		assert.equal(approved.id, 'TC-005');
		assert.deepEqual(
			writer.results.map((r) => `${r.status} ${r.path}`),
			[
				'exists qa/cases/PROJ-142/TC-003.yaml',
				'exists qa/cases/PROJ-142/TC-004.yaml',
				'created qa/cases/PROJ-142/TC-005.yaml',
			],
		);
		assert.equal(JSON.parse(files.get(approved.path) ?? 'null').id, 'TC-005');
	});

	test('REQ-002 c5: gives up with a fault after the retry limit', async () => {
		const always: FileWriter = {
			async createExclusive(file) {
				return { status: 'exists', path: file.path };
			},
			async writeAll() {
				throw new Error('not used');
			},
			async ensureDir() {
				throw new Error('not used');
			},
		};
		const { service, proposals } = setup({}, { writer: always });
		const id = await propose(proposals, [aCase()]);
		await assert.rejects(
			service.approve({ proposal_id: id, key: 'P-1' }),
			(err: unknown) => err instanceof QaFault && err.code === 'INTERNAL',
		);
	});
});

describe('A03 case approval service: credentials (REQ-002 c6)', () => {
	test('REQ-002 c6: writes the environment variable names in credentials', async () => {
		const { service, proposals, files } = setup();
		const id = await propose(proposals, [
			aCase({ preconditions: 'Log in with password: QA_USER_PASSWORD', credentials: ['QA_USER_PASSWORD'] }),
		]);
		const approved = await service.approve({ proposal_id: id, key: 'P-1' });
		const written = JSON.parse(files.get(approved.path) ?? 'null');
		assert.deepEqual(written.credentials, ['QA_USER_PASSWORD']);
	});

	test('REQ-002 c6: a credential literal in a text field is refused with CREDENTIAL_LITERAL naming the field', async () => {
		const { service, proposals, writer } = setup();
		const id = await propose(proposals, [aCase({ steps: ['Open the login page', 'Enter password: hunter2'] })]);
		const err = await refusal(service.approve({ proposal_id: id, key: 'P-1' }), 'CREDENTIAL_LITERAL');
		assert.ok(err.named.some((n) => n.kind === 'field' && n.name === 'steps[1]'));
		assert.ok(!JSON.stringify(err.toResult()).includes('hunter2'));
		assert.equal(writer.results.length, 0);
	});

	test('REQ-002 c6: a literal in the credentials edit is refused with CREDENTIAL_LITERAL, not stored', async () => {
		const { service, proposals, writer } = setup();
		const id = await propose(proposals, [aCase()]);
		const err = await refusal(
			service.approve({ proposal_id: id, key: 'P-1', edits: { credentials: ['hunter2'] } }),
			'CREDENTIAL_LITERAL',
		);
		assert.ok(err.named.some((n) => n.kind === 'field' && n.name === 'credentials[0]'));
		assert.ok(!JSON.stringify(err.toResult()).includes('hunter2'));
		assert.equal(proposals.getCase(id, 'P-1').credentials, undefined);
		assert.equal(writer.results.length, 0);
	});

	test('REQ-002 c6: a token-shaped literal in an edited text field is refused', async () => {
		const { service, proposals, writer } = setup();
		const id = await propose(proposals, [aCase()]);
		await refusal(
			service.approve({
				proposal_id: id,
				key: 'P-1',
				edits: { expected: 'The header carries AKIAABCDEFGHIJKLMNOP' },
			}),
			'CREDENTIAL_LITERAL',
		);
		assert.equal(writer.results.length, 0);
	});
});

type LoggedEvent = { name: DomainEventName; payload?: Readonly<Record<string, unknown>> };

function recorder(): { events: LoggedEvent[]; log: EventLog } {
	const events: LoggedEvent[] = [];
	return { events, log: { event: (name, payload) => events.push({ name, payload }) } };
}

describe('A03 case approval service: domain event logs (REQ-006 c6)', () => {
	test('REQ-006 c6: case_approved is logged once after the write, with the id and requirement_ref only', async () => {
		const { events, log } = recorder();
		const { service, proposals } = setup({}, { events: log });
		const id = await propose(proposals, [
			aCase({ preconditions: 'Log in with password: QA_USER_PASSWORD', credentials: ['QA_USER_PASSWORD'] }),
		]);

		await service.approve({ proposal_id: id, key: 'P-1' });

		assert.deepEqual(events, [{ name: 'case_approved', payload: { id: 'TC-001', requirement_ref: 'PROJ-142' } }]);
		const text = JSON.stringify(events);
		for (const content of ['Login rejects', 'wrong password', 'QA_USER_PASSWORD', 'qa/cases']) {
			assert.ok(!text.includes(content), `payload carries ${content}`);
		}
	});

	test('REQ-006 c6: case_approved is logged only once the file exists', async () => {
		const seen: boolean[] = [];
		const { service, proposals, files } = setup(
			{},
			{
				events: {
					event: (name) => {
						if (name === 'case_approved') seen.push(files.has('qa/cases/PROJ-142/TC-001.yaml'));
					},
				},
			},
		);
		const id = await propose(proposals, [aCase()]);
		await service.approve({ proposal_id: id, key: 'P-1' });
		assert.deepEqual(seen, [true]);
	});

	test('REQ-006 c6: a refused approval logs no case_approved', async () => {
		const { events, log } = recorder();
		const { service, proposals } = setup({}, { events: log });
		const id = await propose(proposals, [
			aCase({ steps: ['Open the login page', 'Enter password: hunter2'] }),
			aCase(),
		]);
		await refusal(service.approve({ proposal_id: id, key: 'P-1' }), 'CREDENTIAL_LITERAL');
		await refusal(service.approve({ proposal_id: id, key: 'P-2', edits: { kind: 'sideways' } }), 'PROPOSAL_INVALID');
		assert.deepEqual(events, []);
	});

	test('REQ-006 c6: a PATH_NOT_ALLOWED refusal logs allowlist_refusal once with the code and the path, no case_approved', async () => {
		const { events, log } = recorder();
		const { service, proposals, writer } = setup({}, { events: log });
		const id = await propose(proposals, [aCase()], 'NODE_MODULES');
		await refusal(service.approve({ proposal_id: id, key: 'P-1' }), 'PATH_NOT_ALLOWED');
		assert.equal(writer.results.length, 0);
		assert.deepEqual(events, [
			{
				name: 'allowlist_refusal',
				payload: { code: 'PATH_NOT_ALLOWED', paths: ['qa/cases/NODE_MODULES/TC-001.yaml'] },
			},
		]);
	});

	test('REQ-006 c6: a throwing event log never breaks the approval', async () => {
		const { service, proposals, files } = setup(
			{},
			{
				events: {
					event: () => {
						throw new Error('logger down');
					},
				},
			},
		);
		const id = await propose(proposals, [aCase()]);
		const approved = await service.approve({ proposal_id: id, key: 'P-1' });
		assert.equal(approved.id, 'TC-001');
		assert.ok(files.has(approved.path));
	});
});

describe('KeyedMutex', () => {
	test('runs tasks with the same key one at a time, in arrival order', async () => {
		const mutex = new KeyedMutex();
		const order: string[] = [];
		const task = (name: string) => async () => {
			order.push(`start ${name}`);
			await new Promise((resolve) => setImmediate(resolve));
			order.push(`end ${name}`);
		};
		await Promise.all([mutex.run('k', task('a')), mutex.run('k', task('b'))]);
		assert.deepEqual(order, ['start a', 'end a', 'start b', 'end b']);
	});

	test('a failed task does not block the next one', async () => {
		const mutex = new KeyedMutex();
		await assert.rejects(
			mutex.run('k', async () => {
				throw new Error('boom');
			}),
		);
		assert.equal(await mutex.run('k', async () => 42), 42);
	});
});
