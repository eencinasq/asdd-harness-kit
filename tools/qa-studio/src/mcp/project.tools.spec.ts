/** TASK-069: MCP tools qa_project and qa_requirements (design §6; REQ-007 c6, c8; REQ-009 c1, c3; REQ-003 c14). */
import 'reflect-metadata';

import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';

import type { Client } from '@modelcontextprotocol/client';
import { McpModule } from '@nestjs/mcp';
import { connectMcpClient } from '@nestjs/mcp/testing';
import { Test, type TestingModule } from '@nestjs/testing';

import type { ProjectContext } from '../application/project-context.ts';
import type { ProjectRoot } from '../application/project-root.ts';
import { RequirementsService } from '../application/requirements.service.ts';
import { SessionStore } from '../application/session-store.ts';
import type { EventLogger } from '../common/logger.ts';
import { QaFault } from '../domain/errors.ts';
import { createRedactor } from '../domain/redaction.ts';
import type { RequirementsListing, RequirementsSource } from '../ports/index.ts';
import {
	harnessRequirementsService,
	PROJECT_TOOL_DEPS,
	type ProjectToolDeps,
	ProjectTools,
	QA_PROJECT_TOOL,
	QA_REQUIREMENTS_TOOL,
} from './project.tools.ts';
import { type PresentedResult, ResultPresenter } from './result-presenter.ts';

const ENV_ROOT: ProjectRoot = { root: '/work/shop', source: 'env' };
const CLIENT_ROOT: ProjectRoot = { root: '/work/open', source: 'client-roots' };
const CWD_ROOT: ProjectRoot = { root: '/work/launch', source: 'cwd' };

const silentLogger: EventLogger = { event: () => {} };

function presenterFor(project: ProjectRoot): ResultPresenter {
	return new ResultPresenter({
		project,
		sessions: new SessionStore(),
		redactor: createRedactor({ env: {} }),
		logger: silentLogger,
	});
}

function contextFor(project: ProjectRoot, overrides: Partial<ProjectContext> = {}): ProjectContext {
	return {
		project,
		configPath: 'qa/qa-studio.yaml',
		config: { status: 'valid' },
		settings: undefined,
		testLocations: {
			playwright: {
				origin: 'config',
				location: 'e2e',
				source: 'qa/qa-studio.yaml frameworks.playwright.test_location',
			},
			bruno: { origin: 'detected', location: 'api/collection', source: 'bruno.json' },
		},
		playwrightConfig: 'playwright.config.ts',
		brunoCollection: 'api/collection',
		allowlist: {
			state: 'present',
			entries: [
				{ origin: 'https://staging.shop.test', source: 'playwright.config.ts', reviewed: true },
				{ origin: 'https://qa.shop.test', source: 'api/collection/environments/qa.bru', reviewed: false },
			],
			unreviewed: ['https://qa.shop.test'],
		},
		writeAllowlist: { projectRoot: project.root, playwrightTestLocation: 'e2e', brunoCollection: 'api/collection' },
		resultsLocations: { configured: true, playwrightAllure: ['allure-results'], bruno: ['api/reports'] },
		...overrides,
	} as ProjectContext;
}

function sourceOf(listing: RequirementsListing, calls: (string | undefined)[] = []): RequirementsSource {
	return {
		list: async (slice) => {
			calls.push(slice);
			return listing;
		},
	};
}

const LISTING = {
	available: true,
	entries: [
		{
			sliceId: 'checkout',
			reqId: 'REQ-002',
			ref: 'checkout.REQ-002',
			title: 'Pay by card',
			criteria: [{ key: 'c1', text: 'Card accepted.' }],
		},
		{
			sliceId: 'cart',
			reqId: 'REQ-001',
			ref: 'cart.REQ-001',
			title: 'Add item',
			criteria: [{ key: 'c1', text: 'Item added.' }],
		},
	],
	unreadable: [],
} satisfies RequirementsListing;

function toolsWith(
	project: ProjectRoot,
	options: { context?: ProjectContext | (() => Promise<ProjectContext>); source?: RequirementsSource } = {},
): ProjectTools {
	const ctx = options.context ?? contextFor(project);
	const deps: ProjectToolDeps = {
		presenter: presenterFor(project),
		openContext: typeof ctx === 'function' ? ctx : async () => ctx,
		requirements: () => new RequirementsService(options.source ?? sourceOf(LISTING)),
	};
	return new ProjectTools(deps);
}

const text = (r: PresentedResult): string => r.content[0].text;

describe('qa_project', () => {
	test('REQ-007 c6: names the root and its source (env), config state, locations, allowlist, results', async () => {
		const r = await toolsWith(ENV_ROOT).project();
		assert.equal(r.isError, undefined);
		const lines = text(r).split('\n');
		assert.equal(lines[0], 'Project root: /work/shop (from env).');
		assert.match(text(r), /- project root: \/work\/shop \(source env\)/);
		assert.match(text(r), /- config qa\/qa-studio\.yaml: valid/);
		assert.match(text(r), /- playwright test location: e2e \(config: qa\/qa-studio\.yaml/);
		assert.match(text(r), /- bruno test location: api\/collection \(detected: bruno\.json\)/);
		assert.match(text(r), /- results locations: playwright_allure allure-results; bruno api\/reports/);
		assert.match(text(r), /- harness adapter: available \(2 references\)/);

		const s = r.structuredContent;
		assert.deepEqual(s.project, { root: '/work/shop', source: 'env' });
		assert.deepEqual(s.config, { path: 'qa/qa-studio.yaml', status: 'valid' });
		assert.deepEqual(s.test_locations, {
			playwright: {
				origin: 'config',
				location: 'e2e',
				source: 'qa/qa-studio.yaml frameworks.playwright.test_location',
			},
			bruno: { origin: 'detected', location: 'api/collection', source: 'bruno.json' },
		});
		assert.equal(s.playwright_config, 'playwright.config.ts');
		assert.equal(s.bruno_collection, 'api/collection');
		assert.deepEqual(s.results_locations, {
			configured: true,
			playwright_allure: ['allure-results'],
			bruno: ['api/reports'],
		});
		assert.deepEqual(s.harness_adapter, { available: true, references: 2 });
		assert.equal(s.outcome, 'ok');
	});

	test('REQ-007 c8, c11: without a project-root variable the root is the one the MCP client has open, and says so', async () => {
		const r = await toolsWith(CLIENT_ROOT).project();
		assert.equal(text(r).split('\n')[0], 'Project root: /work/open (from client-roots).');
		assert.match(text(r), /- project root: \/work\/open \(source client-roots\)/);
		assert.deepEqual(r.structuredContent.project, { root: '/work/open', source: 'client-roots' });
	});

	test('REQ-007 c8, c11: with no variable and no client root the root is the working directory, and says so', async () => {
		const r = await toolsWith(CWD_ROOT).project();
		assert.equal(text(r).split('\n')[0], 'Project root: /work/launch (from cwd).');
		assert.match(text(r), /- project root: \/work\/launch \(source cwd\)/);
		assert.deepEqual(r.structuredContent.project, { root: '/work/launch', source: 'cwd' });
	});

	test('REQ-003 c14: the allowlist state is reported and unreviewed entries are named as a warning', async () => {
		const r = await toolsWith(ENV_ROOT).project();
		assert.match(text(r), /- environment allowlist: present \(2 entries, 1 unreviewed\)/);
		assert.match(text(r), /- unreviewed origin https:\/\/qa\.shop\.test: effective, review it in qa\/qa-studio\.yaml/);
		assert.deepEqual(r.structuredContent.allowlist, {
			state: 'present',
			entries: [
				{ origin: 'https://staging.shop.test', source: 'playwright.config.ts', reviewed: true },
				{ origin: 'https://qa.shop.test', source: 'api/collection/environments/qa.bru', reviewed: false },
			],
			unreviewed: ['https://qa.shop.test'],
		});

		const empty = await toolsWith(ENV_ROOT, {
			context: contextFor(ENV_ROOT, { allowlist: { state: 'empty', entries: [], unreviewed: [] } }),
		}).project();
		assert.match(text(empty), /- environment allowlist: empty \(generation and healing refuse\)/);
		assert.equal((empty.structuredContent.allowlist as { state: string }).state, 'empty');
	});

	test('REQ-007 c6: an invalid config names its keys; nothing configured shows none and the results note', async () => {
		const fault = new QaFault('CONFIG_INVALID', 'qa/qa-studio.yaml is invalid: frameworks.playwright.test_location');
		const r = await toolsWith(ENV_ROOT, {
			context: contextFor(ENV_ROOT, {
				config: { status: 'invalid', keys: ['frameworks.playwright.test_location'], fault },
				testLocations: { playwright: { origin: 'none' }, bruno: { origin: 'none' } },
				playwrightConfig: undefined,
				brunoCollection: undefined,
				resultsLocations: {
					configured: false,
					playwrightAllure: [],
					bruno: [],
					note: 'no results location is configured',
				},
			}),
		}).project();
		assert.equal(r.isError, undefined);
		assert.match(text(r), /- config qa\/qa-studio\.yaml: invalid \(frameworks\.playwright\.test_location\)/);
		assert.match(text(r), /- playwright test location: none/);
		assert.match(text(r), /- results locations: none \(no results location is configured\)/);
		assert.deepEqual(r.structuredContent.config, {
			path: 'qa/qa-studio.yaml',
			status: 'invalid',
			keys: ['frameworks.playwright.test_location'],
			message: fault.message,
		});
		assert.deepEqual(r.structuredContent.test_locations, { playwright: { origin: 'none' }, bruno: { origin: 'none' } });
	});

	test('REQ-007 c6: an unresolvable root is the PROJECT_ROOT_INVALID fault (isError)', async () => {
		const r = await toolsWith(ENV_ROOT, {
			context: async () => {
				throw new QaFault('PROJECT_ROOT_INVALID', 'QA_STUDIO_PROJECT_ROOT /nope is not an existing directory');
			},
		}).project();
		assert.equal(r.isError, true);
		assert.equal(r.structuredContent.code, 'PROJECT_ROOT_INVALID');
		assert.equal(r.structuredContent.outcome, 'fault');
	});
});

describe('qa_requirements', () => {
	test('REQ-009 c1: lists slice-qualified references with title and criteria, sorted', async () => {
		const r = await toolsWith(ENV_ROOT).requirements({});
		assert.equal(r.isError, undefined);
		assert.match(text(r), /Requirements: 2 references\./);
		assert.match(text(r), /- cart\.REQ-001: Add item \(c1\)/);
		assert.match(text(r), /- checkout\.REQ-002: Pay by card \(c1\)/);
		assert.equal(r.structuredContent.available, true);
		assert.deepEqual(r.structuredContent.references, [
			{ ref: 'cart.REQ-001', title: 'Add item', criteria: [{ key: 'c1', text: 'Item added.' }] },
			{ ref: 'checkout.REQ-002', title: 'Pay by card', criteria: [{ key: 'c1', text: 'Card accepted.' }] },
		]);
	});

	test('REQ-009 c1: a slice filter is passed to the source and echoed', async () => {
		const calls: (string | undefined)[] = [];
		const r = await toolsWith(ENV_ROOT, { source: sourceOf(LISTING, calls) }).requirements({ slice: 'cart' });
		assert.deepEqual(calls, ['cart']);
		assert.equal(r.structuredContent.slice, 'cart');
		assert.deepEqual(
			(r.structuredContent.references as { ref: string }[]).map((x) => x.ref),
			['cart.REQ-001'],
		);
	});

	test('REQ-009 c1: an unsafe slice is a REQUIREMENT_REF_UNSAFE refusal (a result, not an error)', async () => {
		const calls: (string | undefined)[] = [];
		const r = await toolsWith(ENV_ROOT, { source: sourceOf(LISTING, calls) }).requirements({ slice: '../etc' });
		assert.equal(r.isError, undefined);
		assert.equal(r.structuredContent.outcome, 'refused');
		assert.equal(r.structuredContent.code, 'REQUIREMENT_REF_UNSAFE');
		assert.deepEqual(calls, []);
	});

	test('REQ-009 c1: unreadable requirement files are named, not fatal', async () => {
		const r = await toolsWith(ENV_ROOT, {
			source: sourceOf({ ...LISTING, unreadable: [{ path: 'specs/broken/requirements.md', reason: 'too large' }] }),
		}).requirements({});
		assert.match(text(r), /- unreadable specs\/broken\/requirements\.md: too large/);
	});
});

describe('REQ-009 c3: a project without harness specs (real adapter over an empty folder)', () => {
	let dir: string;
	before(async () => {
		dir = await mkdtemp(join(tmpdir(), 'qa-studio-project-tools-'));
	});
	after(async () => {
		await rm(dir, { recursive: true, force: true });
	});

	function realTools(): ProjectTools {
		const project: ProjectRoot = { root: dir, source: 'env' };
		return new ProjectTools({
			presenter: presenterFor(project),
			openContext: async () => contextFor(project),
			requirements: harnessRequirementsService,
		});
	}

	test('REQ-009 c3: qa_requirements answers available false as a plain result', async () => {
		const r = await realTools().requirements({});
		assert.equal(r.isError, undefined);
		assert.equal(r.structuredContent.outcome, 'ok');
		assert.equal(r.structuredContent.available, false);
		assert.match(text(r), /Harness requirements are not available in this project/);
	});

	test('REQ-009 c3: qa_project reports the harness adapter as not available', async () => {
		const r = await realTools().project();
		assert.deepEqual(r.structuredContent.harness_adapter, { available: false });
		assert.match(text(r), /- harness adapter: not available/);
	});
});

describe('ProjectTools over MCP (tools/list, tools/call)', () => {
	let moduleRef: TestingModule;
	let client: Client;

	before(async () => {
		const deps: ProjectToolDeps = {
			presenter: presenterFor(ENV_ROOT),
			openContext: async () => contextFor(ENV_ROOT),
			requirements: () => new RequirementsService(sourceOf(LISTING)),
		};
		moduleRef = await Test.createTestingModule({
			imports: [McpModule.forRoot({ name: 'qa-studio-test', version: '0.0.0' })],
			providers: [ProjectTools, { provide: PROJECT_TOOL_DEPS, useValue: deps }],
		}).compile();
		await moduleRef.init();
		client = await connectMcpClient(moduleRef);
	});

	after(async () => {
		await client?.close();
		await moduleRef?.close();
	});

	test('REQ-001 (qa-studio-output-schema): both tools declare an object outputSchema with the result envelope', async () => {
		const { tools } = await client.listTools();
		for (const name of [QA_PROJECT_TOOL, QA_REQUIREMENTS_TOOL]) {
			const schema = tools.find((t) => t.name === name)?.outputSchema;
			assert.equal(schema?.type, 'object', name);
			assert.ok(Object.keys(schema?.properties ?? {}).includes('outcome'), name);
		}
	});

	test('REQ-007 c6 / REQ-009 c1: both tools are listed, model-visible, with no view', async () => {
		const { tools } = await client.listTools();
		const byName = new Map(tools.map((t) => [t.name, t]));
		for (const name of [QA_PROJECT_TOOL, QA_REQUIREMENTS_TOOL]) {
			const tool = byName.get(name);
			assert.ok(tool, `${name} listed`);
			assert.equal((tool._meta as Record<string, unknown> | undefined)?.ui, undefined);
			assert.equal(tool.annotations?.readOnlyHint, true);
		}
		const schema = byName.get(QA_REQUIREMENTS_TOOL)?.inputSchema as { properties?: Record<string, unknown> };
		assert.ok(schema.properties && 'slice' in schema.properties);
	});

	test('REQ-009 c1 / REQ-007 c6: tools/call returns the presenter result', async () => {
		const req = await client.callTool({ name: QA_REQUIREMENTS_TOOL, arguments: { slice: 'checkout' } });
		assert.equal((req.structuredContent as { slice?: string }).slice, 'checkout');
		const proj = await client.callTool({ name: QA_PROJECT_TOOL, arguments: {} });
		const first = (proj.content as { text: string }[])[0]?.text ?? '';
		assert.match(first, /^Project root: \/work\/shop \(from env\)\./);
	});
});
