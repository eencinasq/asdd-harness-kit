/**
 * TASK-067: MCP tools qa_propose_cases, qa_edit_proposed_case, qa_approve_case (design §5.2, §6; REQ-002 c1, c2, c4,
 * c8, c9, c10; REQ-006 c5). Real adapters on a temp copy of test/fixtures/project.
 */
import 'reflect-metadata';

import assert from 'node:assert/strict';
import { cp, mkdtemp, readdir, readFile, realpath, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, afterEach, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import type { Client } from '@modelcontextprotocol/client';
import { CLIENT_CAPABILITIES_META_KEY, isInputRequiredResult } from '@modelcontextprotocol/server';
import { type McpContext, McpModule } from '@nestjs/mcp';
import { connectMcpClient } from '@nestjs/mcp/testing';
import { Test, type TestingModule } from '@nestjs/testing';

import { AtomicFileWriter } from '../adapters/atomic-file-writer.ts';
import { NodeProjectFs } from '../adapters/node-project-fs.ts';
import { parseYaml, stringifyYaml } from '../adapters/yaml-codec.ts';
import { CaseApprovalService } from '../application/case-approval.service.ts';
import { CaseProposalService } from '../application/case-proposal.service.ts';
import { loadProjectContext, type ProjectContext } from '../application/project-context.ts';
import { SessionStore } from '../application/session-store.ts';
import type { EventLogger } from '../common/logger.ts';
import { QaFault } from '../domain/errors.ts';
import { createRedactor } from '../domain/redaction.ts';
import type { RequirementsSource } from '../ports/index.ts';
import {
	APPROVE_CASE_TOOL,
	CASES_TOOL_DEPS,
	type CaseServices,
	type CasesToolDeps,
	CasesTools,
	createCaseServices,
	EDIT_PROPOSED_CASE_TOOL,
	PROPOSE_CASES_TOOL,
	REQUIREMENT_REF_QUESTION,
} from './cases.tools.ts';
import { type PresentedResult, ResultPresenter } from './result-presenter.ts';

const FIXTURE = fileURLToPath(new URL('../../test/fixtures/project', import.meta.url));
const CASES_URI = 'ui://qa-studio/cases.html';
const silentLogger: EventLogger = { event: () => {} };

/**
 * Handles without digit runs. The default `randomUUID` handle can start with 8 digits and a hyphen, which the D10
 * redactor masks as `<number>` in the result, so the returned `proposal_id` would not be found again (reported to the
 * coordinator; the composition root owns the store's id generator).
 */
let handleSeq = 0;
const newSessions = (): SessionStore => new SessionStore({ newId: () => `handle-${(++handleSeq).toString(36)}` });

const CRITERIA =
	'- Given a cart, when the user pays, then the order is confirmed.\n- Given an empty cart, payment is refused.';

const validCase = (overrides: Record<string, unknown> = {}) => ({
	title: 'Pay a full cart',
	kind: 'positive',
	type: 'web',
	priority: 'high',
	preconditions: 'A cart with one item',
	steps: ['Open the cart', 'Pay'],
	expected: 'The order is confirmed',
	...overrides,
});

interface Setup {
	readonly root: string;
	readonly tools: CasesTools;
	readonly deps: CasesToolDeps;
	readonly sessions: SessionStore;
}

const roots: string[] = [];

async function copyFixture(): Promise<string> {
	const dir = await mkdtemp(join(tmpdir(), 'qa-cases-tools-'));
	roots.push(dir);
	await cp(FIXTURE, dir, { recursive: true });
	return realpath(dir);
}

function openContextAt(root: string): () => Promise<ProjectContext> {
	return async () =>
		loadProjectContext({
			project: { root, source: 'flag' },
			fs: await NodeProjectFs.open(root),
			parseConfig: (text, source) => parseYaml(text, { source }),
		});
}

async function setup(
	options: {
		requirements?: (ctx: ProjectContext) => RequirementsSource;
		cases?: (base: (ctx: ProjectContext) => Promise<CaseServices>) => CasesToolDeps['cases'];
	} = {},
): Promise<Setup> {
	const root = await copyFixture();
	const sessions = newSessions();
	const presenter = new ResultPresenter({
		project: { root, source: 'flag' },
		sessions,
		redactor: createRedactor({ env: {} }),
		logger: silentLogger,
	});
	const base = createCaseServices({ sessions, requirements: options.requirements });
	const deps: CasesToolDeps = {
		presenter,
		openContext: openContextAt(root),
		cases: options.cases ? options.cases(base) : base,
	};
	return { root, tools: new CasesTools(deps), deps, sessions };
}

afterEach(async () => {
	await Promise.all(roots.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

const sc = (r: PresentedResult | unknown): Record<string, unknown> => (r as PresentedResult).structuredContent;

function presented(r: unknown): PresentedResult {
	assert.ok(!isInputRequiredResult(r), 'expected a presented result, got an input request');
	return r as PresentedResult;
}

async function caseFiles(root: string, ref: string): Promise<string[]> {
	try {
		return (await readdir(join(root, 'qa', 'cases', ref))).sort();
	} catch {
		return [];
	}
}

function capableCtx(inputResponses?: Record<string, unknown>): McpContext {
	return {
		era: 'modern',
		server: { mcpReq: { envelope: { [CLIENT_CAPABILITIES_META_KEY]: { elicitation: {} } }, inputResponses } },
	} as unknown as McpContext;
}

async function proposeTwo(tools: CasesTools, ref = 'PROJ-7'): Promise<string> {
	const r = presented(
		await tools.proposeCases({
			text: CRITERIA,
			requirement_ref: ref,
			cases: [validCase(), validCase({ title: 'Pay an empty cart', kind: 'negative' })],
		}),
	);
	assert.equal(sc(r).outcome, 'ok', JSON.stringify(sc(r)));
	return sc(r).proposal_id as string;
}

describe('CasesTools: qa_propose_cases', () => {
	test('REQ-002 c1: without cases returns the criteria and approved cases of the reference', async () => {
		const { tools } = await setup();
		const r = presented(await tools.proposeCases({ text: CRITERIA, requirement_ref: 'PROJ-142' }));
		assert.equal(r.isError, undefined, JSON.stringify(r.structuredContent));
		assert.equal(sc(r).stage, 'criteria');
		assert.equal(sc(r).requirement_ref, 'PROJ-142');
		assert.equal((sc(r).criteria as unknown[]).length, 2);
		assert.ok((sc(r).approved_cases as { id: string }[]).some((c) => c.id === 'TC-001'));
		assert.equal(sc(r).proposal_id, undefined);
	});

	test('REQ-002 c1: holds submitted cases in status proposed with one kind, one type and the reference; writes nothing', async () => {
		const { tools, root } = await setup();
		const before = await caseFiles(root, 'PROJ-7');
		const r = presented(await tools.proposeCases({ text: CRITERIA, requirement_ref: 'PROJ-7', cases: [validCase()] }));
		assert.equal(sc(r).stage, 'proposed');
		assert.ok(typeof sc(r).proposal_id === 'string');
		const [held] = sc(r).proposed as Record<string, unknown>[];
		assert.deepEqual(
			{ key: held?.key, status: held?.status, kind: held?.kind, type: held?.type, ref: held?.requirement_ref },
			{ key: 'P-1', status: 'proposed', kind: 'positive', type: 'web', ref: 'PROJ-7' },
		);
		assert.match(r.content[0].text, /P-1 proposed/);
		assert.deepEqual(await caseFiles(root, 'PROJ-7'), before);
	});

	test('REQ-002 c10: a case without exactly one kind or a type is refused naming the case and field', async () => {
		const { tools } = await setup();
		const r = presented(
			await tools.proposeCases({
				text: CRITERIA,
				requirement_ref: 'PROJ-7',
				cases: [validCase(), validCase({ kind: ['positive', 'negative'], type: undefined })],
			}),
		);
		assert.equal(r.isError, undefined, JSON.stringify(r.structuredContent));
		assert.equal(sc(r).outcome, 'refused');
		assert.equal(sc(r).code, 'PROPOSAL_INVALID');
		const named = sc(r).named as { kind: string; name: string; detail?: string }[];
		assert.ok(named.some((n) => n.kind === 'field' && n.name === 'kind' && n.detail === 'P-2'));
		assert.ok(named.some((n) => n.kind === 'field' && n.name === 'type' && n.detail === 'P-2'));
	});

	test('REQ-002 c9: an unsafe requirement reference is refused and named', async () => {
		const { tools } = await setup();
		const r = presented(await tools.proposeCases({ text: CRITERIA, requirement_ref: '../etc', cases: [validCase()] }));
		assert.equal(sc(r).code, 'REQUIREMENT_REF_UNSAFE');
		assert.equal(r.isError, undefined, JSON.stringify(r.structuredContent));
	});

	test('REQ-002 c8: a reference picked from the harness adapter (adapter_ref) is used when listed', async () => {
		const requirements: RequirementsSource = {
			list: async () => ({
				available: true,
				entries: [{ sliceId: 'checkout', reqId: 'REQ-001', ref: 'checkout.REQ-001', title: 'Pay', criteria: [] }],
				unreadable: [],
			}),
		};
		const { tools } = await setup({ requirements: () => requirements });
		const r = presented(await tools.proposeCases({ text: CRITERIA, adapter_ref: 'checkout.REQ-001' }));
		assert.equal(sc(r).outcome, 'ok', JSON.stringify(sc(r)));
		assert.equal(sc(r).requirement_ref, 'checkout.REQ-001');
		assert.equal(sc(r).requirement_ref_source, 'harness');
	});

	test('REQ-002 c8 / REQ-006 c5: no reference and no elicitation capability: the text question, a normal result, no proposal', async () => {
		const { tools, sessions } = await setup();
		const r = presented(await tools.proposeCases({ text: CRITERIA, cases: [validCase()] }));
		assert.equal(r.isError, undefined, JSON.stringify(r.structuredContent));
		assert.equal(sc(r).outcome, 'refused');
		assert.equal(sc(r).code, 'REQUIREMENT_REF_REQUIRED');
		assert.equal(sc(r).proposal_id, undefined);
		assert.match(r.content[0].text, /Ask the engineer/);
		assert.equal(sessions.size('proposal'), 0);
	});

	test('REQ-002 c8: a legacy-era client is never asked through elicitation', async () => {
		const { tools } = await setup();
		const legacy = { ...capableCtx(), era: 'legacy' } as unknown as McpContext;
		const r = presented(await tools.proposeCases({ text: CRITERIA }, legacy));
		assert.equal(sc(r).code, 'REQUIREMENT_REF_REQUIRED');
	});

	test('REQ-002 c8: a client declaring elicitation is asked for the reference with a form, and nothing is proposed', async () => {
		const { tools } = await setup();
		const r = await tools.proposeCases({ text: CRITERIA, cases: [validCase()] }, capableCtx());
		assert.ok(isInputRequiredResult(r), 'expected an input_required result');
		const request = (r as unknown as { inputRequests: Record<string, { method?: string; params?: unknown }> })
			.inputRequests[REQUIREMENT_REF_QUESTION];
		assert.ok(request, 'the requirement_ref question is asked');
		assert.match(JSON.stringify(request), /requirement_ref/);
		assert.match(JSON.stringify(request), /requirement reference/i);
	});

	test('REQ-002 c8: the retried call with the accepted answer proposes under that reference', async () => {
		const { tools } = await setup();
		const ctx = capableCtx({
			[REQUIREMENT_REF_QUESTION]: { action: 'accept', content: { requirement_ref: 'PROJ-55' } },
		});
		const r = presented(await tools.proposeCases({ text: CRITERIA, cases: [validCase()] }, ctx));
		assert.equal(sc(r).outcome, 'ok', JSON.stringify(sc(r)));
		assert.equal(sc(r).requirement_ref, 'PROJ-55');
		assert.equal(sc(r).requirement_ref_source, 'argument');
		assert.equal((sc(r).proposed as unknown[]).length, 1);
	});

	test('REQ-002 c8: a declined form falls back to the text question', async () => {
		const { tools } = await setup();
		const ctx = capableCtx({ [REQUIREMENT_REF_QUESTION]: { action: 'decline' } });
		const r = presented(await tools.proposeCases({ text: CRITERIA }, ctx));
		assert.equal(sc(r).code, 'REQUIREMENT_REF_REQUIRED');
		assert.equal(r.isError, undefined, JSON.stringify(r.structuredContent));
	});

	test('REQ-002 c9: an unsafe answered reference is refused, not asked again', async () => {
		const { tools } = await setup();
		const ctx = capableCtx({ [REQUIREMENT_REF_QUESTION]: { action: 'accept', content: { requirement_ref: '..' } } });
		const r = presented(await tools.proposeCases({ text: CRITERIA }, ctx));
		assert.equal(sc(r).code, 'REQUIREMENT_REF_UNSAFE');
	});
});

describe('CasesTools: qa_edit_proposed_case', () => {
	test('REQ-002 c2: applies the edit, keeps the case proposed and returns the whole proposal', async () => {
		const { tools, root } = await setup();
		const id = await proposeTwo(tools);
		const r = await tools.editProposedCase({
			proposal_id: id,
			key: 'P-1',
			fields: { priority: 'low', title: 'Renamed' },
		});
		assert.equal(sc(r).outcome, 'ok', JSON.stringify(sc(r)));
		const edited = sc(r).case as Record<string, unknown>;
		assert.equal(edited.priority, 'low');
		assert.equal(edited.title, 'Renamed');
		assert.equal(edited.status, 'proposed');
		assert.equal((sc(r).proposed as unknown[]).length, 2);
		assert.deepEqual(await caseFiles(root, 'PROJ-7'), []);
	});

	test('REQ-002 c2: an invalid edit is refused naming the field; an unknown key is refused', async () => {
		const { tools } = await setup();
		const id = await proposeTwo(tools);
		const bad = await tools.editProposedCase({ proposal_id: id, key: 'P-1', fields: { kind: 'sideways' } });
		assert.equal(sc(bad).code, 'PROPOSAL_INVALID');
		assert.ok((sc(bad).named as { name: string }[]).some((n) => n.name === 'kind'));
		const unknown = await tools.editProposedCase({ proposal_id: id, key: 'P-9', fields: { priority: 'low' } });
		assert.equal(sc(unknown).code, 'PROPOSAL_INVALID');
	});

	test('REQ-002 c2: an unknown proposal_id is RESULT_EXPIRED (isError)', async () => {
		const { tools } = await setup();
		const r = await tools.editProposedCase({ proposal_id: 'nope', key: 'P-1', fields: { priority: 'low' } });
		assert.equal(r.isError, true);
		assert.equal(sc(r).code, 'RESULT_EXPIRED');
	});
});

describe('CasesTools: qa_approve_case', () => {
	test('REQ-002 c4: returns the id and path and writes the case file with status approved', async () => {
		const { tools, root } = await setup();
		const id = await proposeTwo(tools);
		const r = await tools.approveCase({ proposal_id: id, key: 'P-1', edits: { priority: 'medium' } });
		assert.equal(sc(r).outcome, 'ok', JSON.stringify(sc(r)));
		assert.equal(sc(r).id, 'TC-902');
		assert.equal(sc(r).path, 'qa/cases/PROJ-7/TC-902.yaml');
		assert.match(r.content[0].text, /TC-902/);
		const written = parseYaml(await readFile(join(root, 'qa/cases/PROJ-7/TC-902.yaml'), 'utf8')) as Record<
			string,
			unknown
		>;
		assert.equal(written.status, 'approved');
		assert.equal(written.requirement_ref, 'PROJ-7');
		assert.equal(written.priority, 'medium');
		// The remaining proposal is returned so the Cases view updates.
		assert.deepEqual(
			(sc(r).proposed as { key: string }[]).map((c) => c.key),
			['P-2'],
		);
		assert.equal(sc(r).proposal_open, true);
	});

	test('REQ-002 c4: a case cannot be approved twice; the second call is refused and writes nothing', async () => {
		const { tools, root } = await setup();
		const id = await proposeTwo(tools);
		const first = await tools.approveCase({ proposal_id: id, key: 'P-1' });
		assert.equal(sc(first).outcome, 'ok', JSON.stringify(sc(first)));
		const filesAfterFirst = await caseFiles(root, 'PROJ-7');

		const second = await tools.approveCase({ proposal_id: id, key: 'P-1' });
		assert.equal(second.isError, undefined, JSON.stringify(second.structuredContent));
		assert.equal(sc(second).outcome, 'refused');
		assert.equal(sc(second).code, 'PROPOSAL_INVALID');
		assert.ok((sc(second).named as { kind: string; name: string }[]).some((n) => n.kind === 'key' && n.name === 'P-1'));
		assert.deepEqual(await caseFiles(root, 'PROJ-7'), filesAfterFirst);
	});

	test('REQ-002 c4: two concurrent approvals of the same key write exactly one file', async () => {
		const { tools, root } = await setup();
		const id = await proposeTwo(tools);
		const results = await Promise.all([
			tools.approveCase({ proposal_id: id, key: 'P-2' }),
			tools.approveCase({ proposal_id: id, key: 'P-2' }),
		]);
		assert.deepEqual(results.map((r) => sc(r).outcome).sort(), ['ok', 'refused']);
		assert.equal((await caseFiles(root, 'PROJ-7')).length, 1);
	});

	test('REQ-002 c4: approving the last case closes the proposal', async () => {
		const { tools } = await setup();
		const id = await proposeTwo(tools);
		await tools.approveCase({ proposal_id: id, key: 'P-1' });
		const last = await tools.approveCase({ proposal_id: id, key: 'P-2' });
		assert.equal(sc(last).outcome, 'ok');
		assert.deepEqual(sc(last).proposed, []);
		assert.equal(sc(last).proposal_open, false);
	});

	test('REQ-002 c4: a failed removal after a successful write keeps the approval and reports the failure', async () => {
		const { tools, root } = await setup({
			cases: (base) => async (ctx) => {
				const services = await base(ctx);
				services.proposals.remove = () => {
					throw new QaFault('RESULT_EXPIRED', 'the proposal expired');
				};
				return services;
			},
		});
		const id = await proposeTwo(tools);
		const r = await tools.approveCase({ proposal_id: id, key: 'P-1' });
		assert.equal(r.isError, undefined, JSON.stringify(r.structuredContent));
		assert.equal(sc(r).outcome, 'ok', JSON.stringify(sc(r)));
		assert.equal(sc(r).id, 'TC-902');
		assert.match(String(sc(r).removal_error), /RESULT_EXPIRED/);
		assert.match(r.content[0].text, /not removed from the proposal/);
		assert.deepEqual(await caseFiles(root, 'PROJ-7'), ['TC-902.yaml']);
	});

	test('REQ-002 c6: a credential literal in the edits is refused and nothing is written', async () => {
		const { tools, root } = await setup();
		const id = await proposeTwo(tools);
		const r = await tools.approveCase({ proposal_id: id, key: 'P-1', edits: { credentials: ['hunter2!secret'] } });
		assert.equal(sc(r).code, 'CREDENTIAL_LITERAL');
		assert.deepEqual(await caseFiles(root, 'PROJ-7'), []);
	});

	test('REQ-002 c4: the deps factory builds the writer WITH the write allowlist (symlinked case folder is refused)', async () => {
		const { tools, root } = await setup();
		// qa/cases/PROJ-9 is a symlink to tests/ inside the root: the lexical path is allowed, the real one is not.
		await symlink(join(root, 'tests'), join(root, 'qa/cases/PROJ-9'), 'dir');
		const id = await proposeTwo(tools, 'PROJ-9');
		const r = await tools.approveCase({ proposal_id: id, key: 'P-1' });
		assert.equal(sc(r).code, 'PATH_NOT_ALLOWED');
		assert.deepEqual(
			(await readdir(join(root, 'tests'))).filter((n) => n.endsWith('.yaml')),
			[],
		);
	});

	test('control: a writer WITHOUT the allowlist would write through that symlink (the test above discriminates)', async () => {
		const sessions = newSessions();
		const { tools, root } = await setup({
			cases: () => async (ctx) => {
				const fs = await NodeProjectFs.open(ctx.project.root);
				const proposals = new CaseProposalService({ fs, sessions, parseCaseText: (t) => parseYaml(t) });
				const approval = new CaseApprovalService({
					fs,
					writer: new AtomicFileWriter({ projectRoot: ctx.project.root }),
					proposals,
					writeAllowlist: () => ctx.writeAllowlist,
					stringify: stringifyYaml,
				});
				return { proposals, approval };
			},
		});
		await symlink(join(root, 'tests'), join(root, 'qa/cases/PROJ-9'), 'dir');
		const id = await proposeTwo(tools, 'PROJ-9');
		const r = await tools.approveCase({ proposal_id: id, key: 'P-1' });
		assert.equal(sc(r).outcome, 'ok', JSON.stringify(sc(r)));
		assert.ok((await readdir(join(root, 'tests'))).includes('TC-902.yaml'));
	});
});

describe('CasesTools over MCP (tools/list, tools/call)', () => {
	let moduleRef: TestingModule;
	let client: Client;
	let root: string;

	before(async () => {
		root = await mkdtemp(join(tmpdir(), 'qa-cases-mcp-'));
		await cp(FIXTURE, root, { recursive: true });
		root = await realpath(root);
		const sharedSessions = newSessions();
		const presenter = new ResultPresenter({
			project: { root, source: 'flag' },
			sessions: sharedSessions,
			redactor: createRedactor({ env: {} }),
			logger: silentLogger,
		});
		const deps: CasesToolDeps = {
			presenter,
			openContext: openContextAt(root),
			cases: createCaseServices({ sessions: sharedSessions }),
		};
		moduleRef = await Test.createTestingModule({
			imports: [McpModule.forRoot({ name: 'qa-studio-test', version: '0.0.0' })],
			providers: [CasesTools, { provide: CASES_TOOL_DEPS, useValue: deps }],
		}).compile();
		await moduleRef.init();
		client = await connectMcpClient(moduleRef);
	});

	after(async () => {
		await client?.close();
		await moduleRef?.close();
		await rm(root, { recursive: true, force: true });
	});

	test('REQ-001 (qa-studio-output-schema): the three tools declare an object outputSchema with the result envelope', async () => {
		const { tools } = await client.listTools();
		for (const name of [PROPOSE_CASES_TOOL, EDIT_PROPOSED_CASE_TOOL, APPROVE_CASE_TOOL]) {
			const schema = tools.find((t) => t.name === name)?.outputSchema;
			assert.equal(schema?.type, 'object', name);
			assert.ok(Object.keys(schema?.properties ?? {}).includes('outcome'), name);
		}
	});

	test('REQ-002 c2 / REQ-006 c5: lists the three tools on the Cases view; edit is app only', async () => {
		const { tools } = await client.listTools();
		const byName = new Map(tools.map((t) => [t.name, t]));
		for (const name of [PROPOSE_CASES_TOOL, EDIT_PROPOSED_CASE_TOOL, APPROVE_CASE_TOOL]) {
			const ui = (byName.get(name)?._meta as { ui?: { resourceUri?: string; visibility?: string[] } })?.ui;
			assert.equal(ui?.resourceUri, CASES_URI, name);
		}
		const visibility = (name: string) =>
			(byName.get(name)?._meta as { ui?: { visibility?: string[] } } | undefined)?.ui?.visibility;
		assert.deepEqual(visibility(EDIT_PROPOSED_CASE_TOOL), ['app']);
		assert.equal(visibility(PROPOSE_CASES_TOOL), undefined);
		assert.equal(visibility(APPROVE_CASE_TOOL), undefined);
		const props = Object.keys(
			(byName.get(PROPOSE_CASES_TOOL)?.inputSchema as { properties?: Record<string, unknown> } | undefined)
				?.properties ?? {},
		);
		assert.deepEqual(props.sort(), ['adapter_ref', 'cases', 'requirement_ref', 'text']);
	});

	test('REQ-002 c1, c4: propose then approve end to end over MCP', async () => {
		const proposed = (await client.callTool({
			name: PROPOSE_CASES_TOOL,
			arguments: { text: CRITERIA, requirement_ref: 'PROJ-8', cases: [validCase()] },
		})) as PresentedResult;
		assert.equal(proposed.structuredContent.outcome, 'ok', JSON.stringify(proposed.structuredContent));
		const approved = (await client.callTool({
			name: APPROVE_CASE_TOOL,
			arguments: { proposal_id: proposed.structuredContent.proposal_id, key: 'P-1' },
		})) as PresentedResult;
		assert.equal(approved.structuredContent.outcome, 'ok', JSON.stringify(approved.structuredContent));
		assert.equal(approved.structuredContent.path, `qa/cases/PROJ-8/${approved.structuredContent.id}.yaml`);
	});

	test('REQ-002 c8: a client without the elicitation capability gets the text question', async () => {
		const r = (await client.callTool({ name: PROPOSE_CASES_TOOL, arguments: { text: CRITERIA } })) as PresentedResult;
		assert.equal(r.isError, undefined, JSON.stringify(r.structuredContent));
		assert.equal(r.structuredContent.code, 'REQUIREMENT_REF_REQUIRED');
	});
});

// ---- ADR-006 paged structuredContent (TL decisions sess-qa-studio-207) ----

/** Every page of a result: page 1 as returned, the rest through `qa_next_page` (the presenter's `nextPage`). */
function allPages(deps: CasesToolDeps, first: PresentedResult): PresentedResult[] {
	const pages = [first];
	const total = sc(first).pages as number;
	for (let p = 2; p <= total; p++) pages.push(deps.presenter.nextPage(sc(first).result_id as string, p));
	return pages;
}

/** The proposed case keys a page's text names (`P-N proposed`). */
function keysInText(page: PresentedResult): string[] {
	return [...page.content[0].text.matchAll(/\b(P-\d+) proposed\b/g)].map((m) => m[1] as string);
}

const keysOf = (page: PresentedResult): string[] => ((sc(page).proposed ?? []) as { key: string }[]).map((c) => c.key);

const manyCases = (n: number) => Array.from({ length: n }, (_, i) => validCase({ title: `Pay cart number ${i + 1}` }));

async function proposeMany(tools: CasesTools, n: number): Promise<PresentedResult> {
	return presented(await tools.proposeCases({ text: CRITERIA, requirement_ref: 'PROJ-7', cases: manyCases(n) }));
}

/** Asserts the ADR-006 page contract for `proposed`: each page holds exactly what its text names, each case once. */
function assertProposedPaged(pages: readonly PresentedResult[], total: number, header: readonly string[]): void {
	assert.ok(pages.length > 1, `expected more than one page, got ${pages.length}`);
	const seen: string[] = [];
	for (const page of pages) {
		assert.equal(page.isError, undefined, JSON.stringify(sc(page)));
		assert.deepEqual(keysOf(page), keysInText(page), `page ${sc(page).page}`);
		assert.deepEqual((sc(page).page_lists as Record<string, { total: number }>).proposed, { total });
		for (const key of header) assert.notEqual(sc(page)[key], undefined, `${key} on page ${sc(page).page}`);
		seen.push(...keysOf(page));
	}
	assert.equal(seen.length, total);
	assert.equal(new Set(seen).size, total);
}

describe('CasesTools: paged structuredContent (ADR-006)', () => {
	test('REQ-002 c1 / REQ-006 c2: a propose of 200 cases pages structuredContent.proposed with the text', async () => {
		const { tools, deps } = await setup();
		const first = await proposeMany(tools, 200);
		assert.equal(sc(first).outcome, 'ok', JSON.stringify(sc(first)).slice(0, 500));
		const pages = allPages(deps, first);
		assertProposedPaged(pages, 200, ['proposal_id', 'stage', 'requirement_ref', 'requirement_ref_source']);
		for (const page of pages) assert.equal(sc(page).proposal_id, sc(first).proposal_id);
		const lists = sc(first).page_lists as Record<string, { total: number }>;
		assert.deepEqual(Object.keys(lists).sort(), ['approved_cases', 'criteria', 'invalid_case_files', 'proposed']);
		assert.equal(lists.criteria?.total, 2);
	});

	test('REQ-002 c1: the criteria stage pages criteria, approved_cases and invalid_case_files', async () => {
		const { tools } = await setup();
		const r = presented(await tools.proposeCases({ text: CRITERIA, requirement_ref: 'PROJ-142' }));
		const lists = sc(r).page_lists as Record<string, { total: number }>;
		assert.deepEqual(Object.keys(lists).sort(), ['approved_cases', 'criteria', 'invalid_case_files']);
		assert.equal(lists.criteria?.total, 2);
		assert.equal(lists.approved_cases?.total, (sc(r).approved_cases as unknown[]).length);
	});

	test('REQ-002 c2: an edit of a 200-case proposal pages proposed; the edited case is on every page', async () => {
		const { tools, deps } = await setup();
		const id = sc(await proposeMany(tools, 200)).proposal_id as string;
		const first = await tools.editProposedCase({ proposal_id: id, key: 'P-150', fields: { priority: 'low' } });
		assert.equal(sc(first).outcome, 'ok', JSON.stringify(sc(first)).slice(0, 500));
		const pages = allPages(deps, first);
		assertProposedPaged(pages, 200, ['proposal_id', 'stage', 'requirement_ref', 'case']);
		for (const page of pages) assert.equal((sc(page).case as { key: string }).key, 'P-150');
	});

	test('REQ-002 c4: an approval in a 200-case proposal pages the remaining proposed; id and path on every page', async () => {
		const { tools, deps } = await setup();
		const id = sc(await proposeMany(tools, 200)).proposal_id as string;
		const first = await tools.approveCase({ proposal_id: id, key: 'P-1' });
		assert.equal(sc(first).outcome, 'ok', JSON.stringify(sc(first)).slice(0, 500));
		const pages = allPages(deps, first);
		assertProposedPaged(pages, 199, ['id', 'path', 'proposal_id', 'proposal_open', 'case', 'stage']);
		for (const page of pages) {
			assert.equal(sc(page).id, 'TC-902');
			assert.equal(sc(page).proposal_open, true);
		}
	});
});
