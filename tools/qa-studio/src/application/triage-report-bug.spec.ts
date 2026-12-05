import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { parseYaml } from '../adapters/yaml-codec.ts';
import { QaFault } from '../domain/errors.ts';
import type { FsStat, ProjectFs, RelPath, WalkOptions, WalkResult } from '../ports/index.ts';
import { SessionStore } from './session-store.ts';
import { TRIAGE_SESSION_KIND, type TriageGroup, type TriageResult, type TriageSnapshot } from './triage.service.ts';
import { NO_CASE_LINK_TEXT, ReportBugService } from './triage-report-bug.ts';

const TOKEN = 'ghp_TESTTOKENabcdefghijklmnopqrstuvwxyz0123';
const SECRET_VALUE = 'hunter2-very-secret';

const CASE_TC001 = `id: TC-001
title: Login rejects a wrong password
requirement_ref: PROJ-142
kind: negative
type: web
priority: high
preconditions: A registered user exists
steps:
  - Open the login page
  - Enter the user name and a wrong password
  - Press Sign in
expected: An error message says the credentials are wrong
status: approved
credentials:
  - LOGIN_PASSWORD
`;

const CASE_INVALID = `id: TC-002
title: Missing fields
`;

/** In-memory read-only P01 fake: no write method exists, so the service cannot write a file. */
class MemoryFs implements ProjectFs {
	readonly root = '/project';
	readonly reads: string[] = [];
	constructor(private readonly files: Record<string, string>) {}
	async readText(path: RelPath): Promise<string> {
		this.reads.push(path);
		const text = this.files[path];
		if (text === undefined) throw new QaFault('INTERNAL', `missing ${path}`);
		return text;
	}
	async readBytes(path: RelPath): Promise<Uint8Array> {
		return new TextEncoder().encode(await this.readText(path));
	}
	async stat(path: RelPath): Promise<FsStat | null> {
		return this.files[path] === undefined ? null : ({ kind: 'file', size: this.files[path].length } as FsStat);
	}
	async list(): Promise<readonly string[]> {
		return [];
	}
	async walk(dir: RelPath, options: WalkOptions = {}): Promise<WalkResult> {
		const files = Object.keys(this.files)
			.filter((p) => p.startsWith(`${dir}/`))
			.filter((p) => (options.suffixes ?? ['']).some((s) => p.endsWith(s)))
			.sort();
		return { files, truncated: false };
	}
}

function result(overrides: Partial<TriageResult> = {}): TriageResult {
	return {
		test: 'tests/e2e/login.spec.ts > login fails',
		framework: 'playwright',
		test_path: 'tests/e2e/login.spec.ts',
		title: 'login fails',
		status: 'failed',
		case_link: 'TC-001',
		source_file: 'allure-results/a-result.json',
		evidence: {
			message: `Error: expected 401, got 500 (Authorization: Bearer ${TOKEN})`,
			trace_frame: 'at tests/e2e/login.spec.ts:12:5',
			attachments: [{ name: 'screenshot', type: 'image/png' }],
		},
		...overrides,
	};
}

function group(results: readonly TriageResult[]): TriageGroup {
	return {
		group_id: 'FG-0a1b2c3d',
		label: 'Login returns 500',
		label_source: 'default',
		default_label: 'Login returns 500',
		kind: 'signature',
		classes: ['assertion'],
		results,
	} as TriageGroup;
}

function setup(results: readonly TriageResult[], files: Record<string, string> = {}) {
	const store = new SessionStore();
	const snapshot: Omit<TriageSnapshot, 'triage_id'> = {
		source: { kind: 'local', paths: [] },
		read_at: '2026-11-26T00:00:00.000Z',
		groups: [group(results)],
		unparsed: [],
		missing: [],
		skipped: [],
		counts: { results: results.length, failed: results.length, groups: 1, unparsed: 0 },
	};
	const triageId = store.put<TriageSnapshot | null>(TRIAGE_SESSION_KIND, null);
	store.update(TRIAGE_SESSION_KIND, triageId, { triage_id: triageId, ...snapshot });
	const fs = new MemoryFs({ 'qa/cases/PROJ-142/TC-001.yaml': CASE_TC001, ...files });
	const service = new ReportBugService({
		fs,
		store,
		parseCase: (text) => parseYaml(text),
		env: { LOGIN_PASSWORD: SECRET_VALUE },
	});
	return { service, fs, triageId };
}

describe('ReportBugService (TASK-093)', () => {
	const realFetch = globalThis.fetch;
	let fetchCalls: unknown[][];

	beforeEach(() => {
		fetchCalls = [];
		globalThis.fetch = ((...args: unknown[]) => {
			fetchCalls.push(args);
			return Promise.reject(new Error('network is not allowed'));
		}) as typeof fetch;
	});
	afterEach(() => {
		globalThis.fetch = realFetch;
	});

	test('REQ-004 c13: the text holds the case ID, requirement reference, title, steps, expected and masked evidence', async () => {
		const { service, triageId } = setup([result()]);
		const out = await service.reportBug(triageId, 'FG-0a1b2c3d');
		assert.equal(out.triage_id, triageId);
		assert.equal(out.group_id, 'FG-0a1b2c3d');
		const { text } = out;
		assert.match(text, /FG-0a1b2c3d/);
		assert.match(text, /Login returns 500/);
		assert.match(text, /TC-001/);
		assert.match(text, /PROJ-142/);
		assert.match(text, /Login rejects a wrong password/);
		assert.match(text, /1\. Open the login page/);
		assert.match(text, /2\. Enter the user name and a wrong password/);
		assert.match(text, /3\. Press Sign in/);
		assert.match(text, /An error message says the credentials are wrong/);
		assert.match(text, /expected 401, got 500/);
		assert.match(text, /tests\/e2e\/login\.spec\.ts:12:5/);
		assert.match(text, /screenshot \(image\/png\)/);
		assert.ok(!text.includes(TOKEN), 'the token is masked');
	});

	test('REQ-004 c13: case text and evidence go through D10 (credential values of the case are masked)', async () => {
		const leaky = CASE_TC001.replace('Press Sign in', `Type ${SECRET_VALUE} and press Sign in`);
		const { service, triageId } = setup(
			[result({ evidence: { message: `password was ${SECRET_VALUE}`, attachments: [] } })],
			{ 'qa/cases/PROJ-142/TC-001.yaml': leaky },
		);
		const { text } = await service.reportBug(triageId, 'FG-0a1b2c3d');
		assert.ok(!text.includes(SECRET_VALUE), 'the credential value is masked');
		assert.match(text, /<secret:LOGIN_PASSWORD>|<redacted>/);
	});

	test('REQ-004 c13: a failed result without a case link says so in place of the case ID and requirement reference', async () => {
		const unlinked = result({ case_link: undefined, test: 'tests/e2e/other.spec.ts > other', title: 'other' });
		delete (unlinked as { case_link?: string }).case_link;
		const { service, triageId } = setup([result(), unlinked]);
		const { text } = await service.reportBug(triageId, 'FG-0a1b2c3d');
		assert.ok(text.includes(NO_CASE_LINK_TEXT));
		assert.match(text, /tests\/e2e\/other\.spec\.ts > other/);
		assert.match(text, /TC-001/);
	});

	test('REQ-004 c13: an unreadable or invalid case file is named and the evidence is still reported', async () => {
		const { service, triageId } = setup(
			[result({ case_link: 'TC-002' }), result({ case_link: 'TC-009', test: 'x > y' })],
			{ 'qa/cases/PROJ-142/TC-002.yaml': CASE_INVALID },
		);
		const { text } = await service.reportBug(triageId, 'FG-0a1b2c3d');
		assert.match(text, /TC-002/);
		assert.match(text, /not a valid case file/);
		assert.match(text, /TC-009/);
		assert.match(text, /no case file/);
		assert.match(text, /expected 401, got 500/);
	});

	test('REQ-004 c10: report-bug makes no network call and writes no file (fetch spied)', async () => {
		const { service, fs, triageId } = setup([result()]);
		await service.reportBug(triageId, 'FG-0a1b2c3d');
		assert.equal(fetchCalls.length, 0);
		assert.deepEqual(fs.reads, ['qa/cases/PROJ-142/TC-001.yaml']);
	});

	test('REQ-004 c13: an unknown triage or group is RESULT_EXPIRED', async () => {
		const { service, triageId } = setup([result()]);
		await assert.rejects(service.reportBug(triageId, 'FG-ffffffff'), (e: unknown) => {
			return e instanceof QaFault && e.code === 'RESULT_EXPIRED';
		});
		await assert.rejects(service.reportBug('nope', 'FG-0a1b2c3d'), (e: unknown) => {
			return e instanceof QaFault && e.code === 'RESULT_EXPIRED';
		});
	});
});
