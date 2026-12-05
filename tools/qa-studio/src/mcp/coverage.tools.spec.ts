/**
 * TASK-068: C03 tool `qa_coverage` (design §6; REQ-005 c1, c2, c3, c6, c9, c10; REQ-006 c1, c2).
 */
import 'reflect-metadata';

import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import type { Client } from '@modelcontextprotocol/client';
import { McpModule } from '@nestjs/mcp';
import { connectMcpClient } from '@nestjs/mcp/testing';
import { Test, type TestingModule } from '@nestjs/testing';

import { NodeProjectFs } from '../adapters/node-project-fs.ts';
import { parseYaml } from '../adapters/yaml-codec.ts';
import type { CoverageAnswer, CoverageOptions } from '../application/coverage.service.ts';
import { openProjectContext, type ProjectContext } from '../application/project-context.ts';
import type { ProjectRoot } from '../application/project-root.ts';
import { SessionStore } from '../application/session-store.ts';
import { coverageSummaryItems } from '../cli/coverage.ts';
import type { EventLogger } from '../common/logger.ts';
import { QaFault } from '../domain/errors.ts';
import { createRedactor } from '../domain/redaction.ts';
import { renderSummaryItem } from '../domain/text-summary.ts';
import type { ProjectFs } from '../ports/index.ts';
import {
	COVERAGE_TOOL_DEPS,
	type CoverageToolDeps,
	CoverageTools,
	coverageItemRefs,
	coverageTitle,
	createCoverageService,
	QA_COVERAGE,
} from './coverage.tools.ts';
import { viewResourceUri } from './mcp-app.util.ts';
import { type PresentedResult, ResultPresenter } from './result-presenter.ts';

const PROJECT: ProjectRoot = { root: '/work/shop', source: 'env' };
const FIXTURE = realpathSync(fileURLToPath(new URL('../../test/fixtures/project', import.meta.url)));
const ALLURE_FIXTURE = realpathSync(
	fileURLToPath(new URL('../../test/fixtures/results/allure-results', import.meta.url)),
);

const quietLogger: EventLogger = { event: () => {} };

function answer(over: Partial<CoverageAnswer> = {}): CoverageAnswer {
	return {
		rows: [
			{
				requirementRef: 'PROJ-142',
				caseId: 'TC-001',
				caseTitle: 'Login succeeds',
				tests: [
					{
						path: 'tests/e2e/login.spec.ts',
						title: 'signs in',
						titlePath: ['signs in'],
						line: 8,
						lastResult: { status: 'none' },
					},
				],
			},
			{
				requirementRef: 'PROJ-142',
				caseId: 'TC-002',
				caseTitle: 'Wrong password',
				flaky: { marked_at: '2026-11-01', failure_group: 'timeouts' },
				tests: [
					{
						path: 'tests/e2e/login.spec.ts',
						title: 'rejects',
						titlePath: ['rejects'],
						line: 20,
						lastResult: { status: 'failed', timeMs: 1 },
					},
				],
			},
			{ requirementRef: 'PROJ-142', caseId: 'TC-004', caseTitle: 'Locked account', tests: [] },
		],
		gaps: [{ requirementRef: 'PROJ-142', caseId: 'TC-004', caseTitle: 'Locked account' }],
		orphans: [
			{ path: 'tests/e2e/login.spec.ts', title: 'forgot link', titlePath: ['forgot link'], line: 30, caseIds: [] },
		],
		invalidCases: [
			{
				file: 'qa/cases/PROJ-142/TC-900.yaml',
				errors: [
					{
						file: 'qa/cases/PROJ-142/TC-900.yaml',
						field: 'priority',
						problem: 'missing',
						message: 'qa/cases/PROJ-142/TC-900.yaml: priority is missing',
					},
				],
			},
		],
		counts: { approved: 3, automatedWithLink: 2, gaps: 1, orphans: 1, invalidFiles: 1 },
		resultsNote: 'no results location is configured in qa/qa-studio.yaml (results_locations)',
		warnings: [],
		unparsedResults: [],
		missingLocations: [],
		unreadableTests: [],
		truncated: false,
		...over,
	};
}

function context(over: Partial<ProjectContext> = {}): ProjectContext {
	return {
		project: PROJECT,
		config: { status: 'valid' },
		resultsLocations: { configured: false, playwrightAllure: [], bruno: [] },
		testLocations: { playwright: { origin: 'none' }, bruno: { origin: 'none' } },
		...over,
	} as ProjectContext;
}

interface Setup {
	readonly tools: CoverageTools;
	readonly presenter: ResultPresenter;
	readonly calls: (CoverageOptions | undefined)[];
	readonly contexts: ProjectContext[];
}

function setup(
	options: { answer?: CoverageAnswer; context?: ProjectContext; openContext?: () => Promise<ProjectContext> } = {},
): Setup {
	const calls: (CoverageOptions | undefined)[] = [];
	const contexts: ProjectContext[] = [];
	const redactor = createRedactor({ env: {} });
	const presenter = new ResultPresenter({
		project: PROJECT,
		sessions: new SessionStore(),
		redactor,
		logger: quietLogger,
	});
	const deps: CoverageToolDeps = {
		presenter,
		redactor,
		openContext: options.openContext ?? (async () => options.context ?? context()),
		coverage: (ctx) => {
			contexts.push(ctx);
			return {
				compute: async (_c: unknown, o?: CoverageOptions) => {
					calls.push(o);
					return options.answer ?? answer();
				},
			};
		},
	};
	return { tools: new CoverageTools(deps), presenter, calls, contexts };
}

const text = (r: PresentedResult): string => r.content[0].text;

describe('qa_coverage handler (fake service)', () => {
	test('REQ-005 c1: structuredContent carries rows, gaps, orphans, counts, invalid_cases and results_note', async () => {
		const { tools } = setup();
		const r = await tools.coverage({});
		assert.equal(r.isError, undefined);
		const sc = r.structuredContent;
		const a = answer();
		assert.equal(sc.outcome, 'ok');
		assert.deepEqual(sc.rows, a.rows);
		assert.deepEqual(sc.gaps, a.gaps);
		assert.deepEqual(sc.orphans, a.orphans);
		assert.deepEqual(sc.counts, a.counts);
		assert.deepEqual(sc.invalid_cases, a.invalidCases);
		assert.equal(sc.results_note, a.resultsNote);
		assert.equal(sc.requirement_ref, null);
	});

	test('REQ-005 c1 / REQ-006 c1: the text names the project root first and every coverage summary item of the CLI', async () => {
		const { tools } = setup();
		const r = await tools.coverage({});
		const lines = text(r).split('\n');
		assert.equal(lines[0], 'Project root: /work/shop (from env).');
		for (const item of coverageSummaryItems(answer(), createRedactor({ env: {} }))) {
			assert.ok(text(r).includes(renderSummaryItem(item)), `missing item ${item.name}`);
		}
	});

	test('REQ-005 c1: requirement_ref filters through the service; without it the service gets no filter', async () => {
		const s = setup();
		await s.tools.coverage({ requirement_ref: 'PROJ-142' });
		await s.tools.coverage({});
		assert.deepEqual(s.calls, [{ requirementRef: 'PROJ-142' }, {}]);
		const r = await s.tools.coverage({ requirement_ref: 'PROJ-142' });
		assert.equal(r.structuredContent.requirement_ref, 'PROJ-142');
		assert.match(text(r), /PROJ-142/);
	});

	test('REQ-005 c1: an unsafe requirement_ref is refused (REQUIREMENT_REF_UNSAFE) and no coverage is computed', async () => {
		const s = setup();
		const r = await s.tools.coverage({ requirement_ref: '../etc' });
		assert.equal(r.isError, undefined);
		assert.equal(r.structuredContent.outcome, 'refused');
		assert.equal(r.structuredContent.code, 'REQUIREMENT_REF_UNSAFE');
		assert.deepEqual(s.calls, []);
	});

	test('REQ-005 c2: a test without a result shows last result none in text and payload', async () => {
		const r = await setup().tools.coverage({});
		assert.match(text(r), /tests\/e2e\/login\.spec\.ts:8 signs in \(last result none\)/);
		const rows = r.structuredContent.rows as CoverageAnswer['rows'];
		assert.deepEqual(rows[0]?.tests[0]?.lastResult, { status: 'none' });
	});

	test('REQ-005 c3: a case without an automated test is listed as a gap', async () => {
		const r = await setup().tools.coverage({});
		assert.match(text(r), /^- gap PROJ-142 TC-004: Locked account$/m);
	});

	test('REQ-005 c6: counts and orphans are in the text and the title', async () => {
		const r = await setup().tools.coverage({});
		assert.match(text(r), /^- counts: approved 3, automated with link 2, gaps 1, orphans 1, invalid files 1$/m);
		assert.match(text(r), /^- orphan tests\/e2e\/login\.spec\.ts:30 forgot link: no case link$/m);
		assert.match(text(r).split('\n')[1] ?? '', /^Coverage: 3 cases, 1 gap, 1 orphan, 1 invalid file\.$/);
	});

	test('REQ-005 c9: an invalid case file is named; a flaky case keeps its row', async () => {
		const r = await setup().tools.coverage({});
		assert.match(text(r), /^- invalid qa\/cases\/PROJ-142\/TC-900\.yaml: .*priority is missing$/m);
		assert.match(text(r), /flaky since 2026-11-01 \(timeouts\)/);
		const rows = r.structuredContent.rows as CoverageAnswer['rows'];
		assert.ok(rows.some((row) => row.caseId === 'TC-002'));
	});

	test('REQ-005 c10: with no results location the text and payload say why every last result is none', async () => {
		const r = await setup().tools.coverage({});
		assert.match(text(r), /^- results: no results location is configured/m);
		const without = await setup({ answer: answer({ resultsNote: undefined }) }).tools.coverage({});
		assert.equal(without.structuredContent.results_note, null);
		assert.doesNotMatch(text(without), /^- results:/m);
	});

	test('REQ-005 c1: an invalid config goes on with detection and names the invalid keys (design §3.5)', async () => {
		const fault = new QaFault('CONFIG_INVALID', 'invalid');
		const s = setup({ context: context({ config: { status: 'invalid', keys: ['version', 'frameworks.x'], fault } }) });
		const r = await s.tools.coverage({});
		assert.equal(r.isError, undefined);
		assert.equal(r.structuredContent.outcome, 'ok');
		assert.deepEqual(r.structuredContent.config_invalid_keys, ['version', 'frameworks.x']);
		assert.match(
			text(r),
			/^- CONFIG_INVALID: qa\/qa-studio\.yaml is invalid \(version, frameworks\.x\); using detection\.$/m,
		);
		assert.equal(s.calls.length, 1);
		const valid = await setup().tools.coverage({});
		assert.deepEqual(valid.structuredContent.config_invalid_keys, []);
	});

	test('REQ-005 c1: the service is built per call from the context opened for that call', async () => {
		let n = 0;
		const s = setup({ openContext: async () => context({ project: { root: `/p${++n}`, source: 'env' } }) });
		await s.tools.coverage({});
		await s.tools.coverage({});
		assert.deepEqual(
			s.contexts.map((c) => c.project.root),
			['/p1', '/p2'],
		);
	});

	test('REQ-005 c1: a root that cannot be resolved is a fault (isError)', async () => {
		const s = setup({
			openContext: async () => {
				throw new QaFault('PROJECT_ROOT_INVALID', 'Project root is not a directory.');
			},
		});
		const r = await s.tools.coverage({});
		assert.equal(r.isError, true);
		assert.equal(r.structuredContent.code, 'PROJECT_ROOT_INVALID');
	});

	test('REQ-006 c2: a large coverage answer is paged at 8 KB with a result_id', async () => {
		const many = answer({
			rows: Array.from({ length: 200 }, (_, i) => ({
				requirementRef: 'PROJ-142',
				caseId: `TC-${String(i + 1).padStart(3, '0')}`,
				caseTitle: `Case number ${i + 1} with a reasonably long title to fill the page`,
				tests: [],
			})),
		});
		const r = await setup({ answer: many }).tools.coverage({});
		assert.ok(Buffer.byteLength(text(r), 'utf8') <= 8192);
		assert.ok((r.structuredContent.pages as number) > 1);
		assert.equal(typeof r.structuredContent.result_id, 'string');
		assert.equal((r.structuredContent.page_lists as Record<string, { total: number }>).rows?.total, 200);
	});

	const manyCases = (n: number): CoverageAnswer =>
		answer({
			rows: Array.from({ length: n }, (_, i) => ({
				requirementRef: 'PROJ-142',
				caseId: `TC-${String(i + 1).padStart(3, '0')}`,
				caseTitle: `Case number ${i + 1}`,
				tests: [],
			})),
			counts: { approved: n, automatedWithLink: 0, gaps: 1, orphans: 1, invalidFiles: 1 },
		});

	test('REQ-006 c2 (ADR-006): 300 cases span pages; each page carries exactly the rows its text names', async () => {
		const s = setup({ answer: manyCases(300) });
		const first = await s.tools.coverage({});
		const sc1 = first.structuredContent;
		const pages = sc1.pages as number;
		assert.ok(pages > 1);
		const all: PresentedResult[] = [first];
		for (let p = 2; p <= pages; p++) all.push(s.presenter.nextPage(sc1.result_id as string, p));
		const seen: string[] = [];
		for (const r of all) {
			const sc = r.structuredContent;
			const rows = sc.rows as CoverageAnswer['rows'];
			const named = [...text(r).matchAll(/^- PROJ-142 (TC-\d+):/gm)].map((m) => m[1]);
			assert.deepEqual(
				rows.map((row) => row.caseId),
				named,
			);
			assert.deepEqual(sc.counts, manyCases(300).counts);
			assert.deepEqual(sc.page_lists, {
				rows: { total: 300 },
				gaps: { total: 1 },
				orphans: { total: 1 },
				invalid_cases: { total: 1 },
			});
			assert.equal(sc.results_note, answer().resultsNote);
			seen.push(...rows.map((row) => row.caseId));
		}
		assert.equal(seen.length, 300);
		assert.equal(new Set(seen).size, 300);
		const lists = (key: string): unknown[] => all.flatMap((r) => r.structuredContent[key] as unknown[]);
		assert.deepEqual(lists('gaps'), manyCases(300).gaps);
		assert.deepEqual(lists('orphans'), manyCases(300).orphans);
		assert.deepEqual(lists('invalid_cases'), manyCases(300).invalidCases);
	});

	test('REQ-006 c1: the text items are exactly the CLI coverageSummaryItems (after CONFIG_INVALID when invalid)', async () => {
		const redactor = createRedactor({ env: {} });
		const r = await setup().tools.coverage({});
		const lines = text(r).split('\n');
		assert.equal(lines.slice(2).join('\n'), coverageSummaryItems(answer(), redactor).map(renderSummaryItem).join('\n'));
	});

	test('REQ-006 c2 (ADR-006): coverageItemRefs points each row, gap, orphan and invalid item at its element', () => {
		const redactor = createRedactor({ env: {} });
		for (const a of [answer(), answer({ resultsNote: undefined })]) {
			const items = coverageSummaryItems(a, redactor);
			const refs = coverageItemRefs(a);
			assert.equal(refs.length, items.length);
			items.forEach((item, i) => {
				const ref = refs[i];
				if (ref === null || ref === undefined) {
					assert.doesNotMatch(item.name, /^(PROJ-|gap |orphan |invalid )/);
					return;
				}
				const expected = {
					rows: (k: number) => `${a.rows[k]?.requirementRef} ${a.rows[k]?.caseId}`,
					gaps: (k: number) => `gap ${a.gaps[k]?.requirementRef} ${a.gaps[k]?.caseId}`,
					orphans: (k: number) => `orphan ${a.orphans[k]?.path}:${a.orphans[k]?.line} ${a.orphans[k]?.title}`,
					invalid_cases: (k: number) => `invalid ${a.invalidCases[k]?.file}`,
				}[ref.list as 'rows'];
				assert.equal(item.name, expected(ref.index));
			});
		}
	});

	test('REQ-006 c2: a one-page result carries the full lists and page_lists', async () => {
		const r = await setup().tools.coverage({});
		assert.equal(r.structuredContent.pages, 1);
		assert.deepEqual(r.structuredContent.rows, answer().rows);
		assert.deepEqual((r.structuredContent.page_lists as Record<string, { total: number }>).rows, { total: 3 });
	});

	test('coverageTitle is exported and words the counts', () => {
		assert.equal(coverageTitle(answer(), undefined), 'Coverage: 3 cases, 1 gap, 1 orphan, 1 invalid file.');
		assert.equal(
			coverageTitle(answer(), 'PROJ-142'),
			'Coverage of PROJ-142: 3 cases, 1 gap, 1 orphan, 1 invalid file.',
		);
	});
});

describe('createCoverageService on the fixture project (P2 composition)', () => {
	const temps: string[] = [];
	after(() => {
		for (const dir of temps) rmSync(dir, { recursive: true, force: true });
	});

	async function open(dir: string): Promise<{ fs: ProjectFs; ctx: ProjectContext }> {
		let fs: ProjectFs | undefined;
		const ctx = await openProjectContext({
			rootInput: { mode: 'cli', flag: dir, env: {}, cwd: dir, probe: { isDirectory: async () => true } },
			openFs: async (root) => {
				fs = await NodeProjectFs.open(root);
				return fs;
			},
			parseConfig: (t, source) => parseYaml(t, { source }),
		});
		return { fs: fs as ProjectFs, ctx };
	}

	function copy(withResults: boolean): string {
		const dir = realpathSync(mkdtempSync(join(tmpdir(), 'qa-studio-coverage-tool-')));
		temps.push(dir);
		cpSync(FIXTURE, dir, { recursive: true });
		if (withResults) {
			cpSync(ALLURE_FIXTURE, join(dir, 'allure-results'), { recursive: true });
			const configPath = join(dir, 'qa', 'qa-studio.yaml');
			writeFileSync(
				configPath,
				`${readFileSync(configPath, 'utf8')}\nresults_locations:\n  playwright_allure: [allure-results]\n`,
			);
		}
		return dir;
	}

	test('REQ-005 c2: the Allure reader gets the Playwright testDir, so a fixture result reaches its row', async () => {
		const { fs, ctx } = await open(copy(true));
		const redactor = createRedactor({ env: {} });
		const result = await createCoverageService(fs, ctx, redactor).compute(ctx, { requirementRef: 'PROJ-142' });
		const row = result.rows.find((r) => r.caseId === 'TC-001');
		assert.ok(row);
		assert.deepEqual(
			row.tests.map((t) => t.lastResult.status),
			['passed'],
		);
		assert.equal(result.resultsNote, undefined);
	});

	test('REQ-005 c2, c10: without a results location every last result is none and the note says why', async () => {
		const { fs, ctx } = await open(copy(false));
		const result = await createCoverageService(fs, ctx, createRedactor({ env: {} })).compute(ctx);
		for (const row of result.rows) for (const t of row.tests) assert.equal(t.lastResult.status, 'none');
		assert.match(result.resultsNote ?? '', /no results location/);
	});
});

describe('qa_coverage over MCP (Nest module)', () => {
	let moduleRef: TestingModule;
	let client: Client;

	before(async () => {
		const { tools } = setup();
		moduleRef = await Test.createTestingModule({
			imports: [McpModule.forRoot({ name: 'qa-studio-test', version: '0.0.0' })],
			providers: [CoverageTools, { provide: COVERAGE_TOOL_DEPS, useValue: Reflect.get(tools, 'deps') }],
		}).compile();
		await moduleRef.init();
		client = await connectMcpClient(moduleRef);
	});

	after(async () => {
		await client?.close();
		await moduleRef?.close();
	});

	test('REQ-001 (qa-studio-output-schema): qa_coverage declares an object outputSchema with the result envelope', async () => {
		const { tools } = await client.listTools();
		for (const name of [QA_COVERAGE]) {
			const schema = tools.find((t) => t.name === name)?.outputSchema;
			assert.equal(schema?.type, 'object', name);
			assert.ok(Object.keys(schema?.properties ?? {}).includes('outcome'), name);
		}
	});

	test('REQ-005 c1: tools/list shows qa_coverage linked to the coverage view with an optional requirement_ref', async () => {
		const { tools } = await client.listTools();
		const tool = tools.find((t) => t.name === QA_COVERAGE);
		assert.ok(tool);
		const ui = (tool._meta as { ui?: { resourceUri?: string; visibility?: string[] } } | undefined)?.ui;
		assert.equal(ui?.resourceUri, viewResourceUri('coverage'));
		assert.equal(ui?.visibility, undefined);
		const schema = tool.inputSchema as { properties?: Record<string, unknown>; required?: string[] };
		assert.ok(schema.properties?.requirement_ref);
		assert.ok(!(schema.required ?? []).includes('requirement_ref'));
	});

	test('REQ-005 c1: tools/call returns the coverage payload and the text summary', async () => {
		const r = (await client.callTool({ name: QA_COVERAGE, arguments: { requirement_ref: 'PROJ-142' } })) as {
			content: { type: string; text: string }[];
			structuredContent: Record<string, unknown>;
			isError?: boolean;
		};
		assert.notEqual(r.isError, true);
		assert.match(r.content[0]?.text ?? '', /^Project root: \/work\/shop \(from env\)\./);
		assert.deepEqual(r.structuredContent.counts, answer().counts);
		assert.ok(Array.isArray(r.structuredContent.invalid_cases));
	});
});
