import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { parseYaml } from '../adapters/yaml-codec.ts';
import { QaFault, QaRefusal } from '../domain/errors.ts';
import type { FsStat, ProjectFs, RelPath, WalkOptions, WalkResult } from '../ports/index.ts';
import {
	type AutomationContext,
	type AutomationResult,
	AutomationService,
	DEFAULT_GENERATOR,
	STAGING_ROOT,
	stagingFolder,
} from './automation.service.ts';
import type { EnvironmentAllowlist } from './project-context.ts';

// ---- fakes -------------------------------------------------------------------------------------------------------

class MemoryFs implements ProjectFs {
	readonly root = '/work/shop';
	readonly #files: Map<string, string>;

	constructor(files: Record<string, string>) {
		this.#files = new Map(Object.entries(files));
	}

	async readText(path: RelPath): Promise<string> {
		const text = this.#files.get(path);
		if (text === undefined) throw new QaFault('INTERNAL', `not found: ${path}`);
		return text;
	}

	async readBytes(path: RelPath): Promise<Uint8Array> {
		return new TextEncoder().encode(await this.readText(path));
	}

	async stat(path: RelPath): Promise<FsStat | null> {
		if (this.#files.has(path)) return { kind: 'file', size: 0, mtimeMs: 0 };
		return [...this.#files.keys()].some((p) => p.startsWith(`${path}/`))
			? { kind: 'directory', size: 0, mtimeMs: 0 }
			: null;
	}

	async list(): Promise<readonly string[]> {
		return [];
	}

	async walk(dir: RelPath, options: WalkOptions = {}): Promise<WalkResult> {
		const prefix = dir === '.' || dir === '' ? '' : `${dir}/`;
		const suffixes = options.suffixes;
		const files = [...this.#files.keys()]
			.filter((p) => p.startsWith(prefix))
			.filter((p) => suffixes === undefined || suffixes.some((s) => p.endsWith(s)))
			.sort();
		return { files, truncated: false };
	}
}

const parseCase = (text: string, source: string): unknown => parseYaml(text, { source });

function caseYaml(fields: Record<string, string>): string {
	const base: Record<string, string> = {
		id: 'TC-008',
		title: 'Login rejects a wrong password',
		requirement_ref: 'PROJ-142',
		kind: 'negative',
		type: 'web',
		priority: 'high',
		preconditions: 'A registered account exists; its password is in env QA_LOGIN_PASSWORD',
		steps: '\n  - Open the login page\n  - Enter the account email and a wrong password\n  - Submit the form',
		expected: 'The page shows "Invalid credentials" and the session stays signed out',
		status: 'approved',
		credentials: '[QA_LOGIN_PASSWORD]',
		...fields,
	};
	return `${Object.entries(base)
		.map(([k, v]) => `${k}: ${v.startsWith('\n') || v.startsWith('[') || v.startsWith("'") ? v : JSON.stringify(v)}`)
		.join('\n')}\n`;
}

const API_CASE = caseYaml({
	id: 'TC-009',
	title: 'Cart API returns the added item',
	requirement_ref: 'PROJ-150',
	type: 'API',
	steps: '\n  - POST /cart with one item\n  - GET /cart',
	expected: 'The response lists the item',
	credentials: '[QA_API_TOKEN]',
});

function allowlistOf(entries: { origin: string; reviewed: boolean }[] | undefined): EnvironmentAllowlist {
	if (entries === undefined) return { state: 'absent', entries: [], unreviewed: [] };
	return {
		state: entries.length === 0 ? 'empty' : 'present',
		entries: entries.map((e) => ({ ...e, source: 'test' })),
		unreviewed: entries.filter((e) => !e.reviewed).map((e) => e.origin),
	};
}

const ALLOWLIST = allowlistOf([
	{ origin: 'https://staging.shop.example', reviewed: true },
	{ origin: 'http://localhost:3000', reviewed: false },
]);

function context(overrides: Partial<AutomationContext> = {}): AutomationContext {
	return {
		allowlist: ALLOWLIST,
		testLocations: {
			playwright: { origin: 'config', location: 'tests/e2e', source: 'qa/qa-studio.yaml' },
			bruno: { origin: 'config', location: 'api-tests', source: 'qa/qa-studio.yaml' },
		},
		brunoCollection: 'api-tests',
		playwrightConfig: 'playwright.config.ts',
		settings: {
			version: 1,
			conventions: {
				playwright_test_suffix: '.spec.ts',
				playwright_test_id_attribute: 'data-qa',
				playwright_tag_style: 'tag-option',
				playwright_page_objects: 'tests/pages',
				bruno_environments: ['local', 'staging'],
				bruno_base_url_variable: 'baseUrl',
			},
		},
		config: { status: 'valid' },
		...overrides,
	};
}

const FILES: Record<string, string> = {
	'qa/cases/PROJ-142/TC-008.yaml': caseYaml({}),
	'qa/cases/PROJ-150/TC-009.yaml': API_CASE,
	'qa/cases/PROJ-142/TC-010.yaml': caseYaml({ id: 'TC-010', status: 'draft' }),
	'tests/e2e/cart.spec.ts': "test('cart', async () => {});\n",
	'tests/e2e/checkout.spec.ts': "test('checkout', async () => {});\n",
	'api-tests/bruno.json': '{}',
	'api-tests/cart/get-cart.bru': 'meta {\n  name: get cart\n}\n',
	'api-tests/environments/local.bru': 'vars {\n  baseUrl: http://localhost:3000\n}\n',
	'playwright.config.ts': "export default { use: { testIdAttribute: 'data-test' } };\n",
};

function service(files: Record<string, string> = FILES, ctx: AutomationContext = context()): AutomationService {
	return new AutomationService({ fs: new MemoryFs(files), parseCase, context: ctx });
}

async function refusal(promise: Promise<unknown>): Promise<QaRefusal> {
	try {
		await promise;
	} catch (error) {
		if (error instanceof QaRefusal) return error;
		throw error;
	}
	assert.fail('expected a QaRefusal');
}

function text(result: AutomationResult): string {
	return result.directive.join('\n');
}

// ---- gates -------------------------------------------------------------------------------------------------------

describe('A04 AutomationService gates', () => {
	test('REQ-003 c9: a case whose status is not approved is refused with CASE_NOT_APPROVED naming the status', async () => {
		const err = await refusal(service().automate({ case_id: 'TC-010' }));
		assert.equal(err.code, 'CASE_NOT_APPROVED');
		assert.match(err.message, /draft/);
		assert.deepEqual(
			err.named.find((n) => n.kind === 'status'),
			{ kind: 'status', name: 'draft', detail: 'TC-010' },
		);
		assert.ok(err.named.some((n) => n.kind === 'case' && n.name === 'TC-010'));
	});

	test('REQ-003 c9: an unknown case id is refused with CASE_NOT_APPROVED and status not_found', async () => {
		const err = await refusal(service().automate({ case_id: 'TC-404' }));
		assert.equal(err.code, 'CASE_NOT_APPROVED');
		assert.ok(err.named.some((n) => n.kind === 'status' && n.name === 'not_found'));
	});

	test('REQ-003 c9: a malformed case id is refused (not_found), never searched', async () => {
		const err = await refusal(service().automate({ case_id: '../TC-008' }));
		assert.equal(err.code, 'CASE_NOT_APPROVED');
	});

	test('REQ-003 c9: an approved file that fails the case schema is refused with status invalid and the field', async () => {
		const files = { ...FILES, 'qa/cases/PROJ-142/TC-008.yaml': caseYaml({ kind: 'weird' }) };
		const err = await refusal(service(files).automate({ case_id: 'TC-008' }));
		assert.equal(err.code, 'CASE_NOT_APPROVED');
		assert.ok(err.named.some((n) => n.kind === 'status' && n.name === 'invalid'));
		assert.ok(err.named.some((n) => n.kind === 'field' && n.name === 'kind'));
	});

	test('REQ-003 c9: a duplicated case id is refused naming both files', async () => {
		const files = { ...FILES, 'qa/cases/OTHER-1/TC-008.yaml': caseYaml({ requirement_ref: 'OTHER-1' }) };
		const err = await refusal(service(files).automate({ case_id: 'TC-008' }));
		assert.equal(err.code, 'CASE_NOT_APPROVED');
		assert.equal(err.named.filter((n) => n.kind === 'file').length, 2);
	});

	for (const [label, allowlist] of [
		['absent', allowlistOf(undefined)],
		['empty', allowlistOf([])],
	] as const) {
		test(`REQ-003 c14: an ${label} allowlist is refused with ENV_ALLOWLIST_EMPTY and no directive`, async () => {
			for (const generator of [undefined, 'test-agents', 'playwright-mcp'] as const) {
				const err = await refusal(
					service(FILES, context({ allowlist })).automate({
						case_id: 'TC-008',
						...(generator === undefined ? {} : { generator }),
					}),
				);
				assert.equal(err.code, 'ENV_ALLOWLIST_EMPTY');
				assert.match(err.message, /environment_allowlist/);
				assert.ok(err.named.some((n) => n.kind === 'key' && n.name === 'environment_allowlist'));
			}
			const api = await refusal(service(FILES, context({ allowlist })).automate({ case_id: 'TC-009' }));
			assert.equal(api.code, 'ENV_ALLOWLIST_EMPTY');
		});
	}

	test('REQ-003 c14: an invalid config with an unreadable allowlist refuses and names the invalid keys', async () => {
		const fault = new QaFault('CONFIG_INVALID', 'bad');
		const ctx = context({
			allowlist: allowlistOf(undefined),
			config: { status: 'invalid', keys: ['environment_allowlist'], fault },
		});
		const err = await refusal(service(FILES, ctx).automate({ case_id: 'TC-008' }));
		assert.equal(err.code, 'ENV_ALLOWLIST_EMPTY');
		assert.match(err.message, /invalid/);
	});

	test('REQ-003 c9: the status gate runs before the allowlist gate', async () => {
		const err = await refusal(service(FILES, context({ allowlist: allowlistOf([]) })).automate({ case_id: 'TC-010' }));
		assert.equal(err.code, 'CASE_NOT_APPROVED');
	});
});

// ---- web: Test Agents directive ----------------------------------------------------------------------------------

describe('A04 web, Test Agents directive', () => {
	// Premise change by spec 1.2.5 (sess-qa-studio-391; checkpoint sess-qa-studio-390): the default generator is
	// playwright-mcp (the generation brief, verified by spike S4); test-agents is an explicit, unverified option.
	test('REQ-003 c1: generator omitted defaults to playwright-mcp (the generation brief)', async () => {
		assert.equal(DEFAULT_GENERATOR, 'playwright-mcp');
		const result = await service().automate({ case_id: 'TC-008' });
		assert.equal(result.mode, 'generation_brief');
		assert.ok((result.suggested_locators ?? []).length > 0);
		assert.match(text(result), /Playwright MCP/);
	});

	test('REQ-003 c12: explicit generator test-agents still gives the Test Agents directive, marked unverified', async () => {
		const explicit = await service().automate({ case_id: 'TC-008', generator: 'test-agents' });
		assert.equal(explicit.mode, 'test_agents_directive');
		assert.match(text(explicit), /not verified by the P0 spike/);
	});

	test('REQ-003 c12: the directive carries the plan, the @TC-NNN tag rule, the staging rule and qa_submit_change', async () => {
		const result = await service().automate({ case_id: 'TC-008', generator: 'test-agents' });
		const t = text(result);
		assert.equal(result.case.id, 'TC-008');
		assert.deepEqual(result.plan.steps, [
			'Open the login page',
			'Enter the account email and a wrong password',
			'Submit the form',
		]);
		assert.match(t, /Open the login page/);
		assert.match(t, /Invalid credentials/);
		assert.match(result.tag_rule, /@TC-008/);
		assert.match(result.tag_rule, /tag: \['@TC-008'\]/);
		assert.match(result.tag_rule, /PROJ-142/, 'the tag rule forbids the requirement reference');
		assert.match(t, /@TC-008/);
		assert.equal(result.change_key, 'automate-TC-008');
		assert.equal(result.staging_rule.folder, `${STAGING_ROOT}/automate-TC-008/`);
		assert.equal(stagingFolder('automate-TC-008'), '$TMPDIR/qa-studio/automate-TC-008/');
		assert.match(t, /\$TMPDIR\/qa-studio\/automate-TC-008\//);
		assert.match(t, /qa_submit_change/);
		assert.match(t, /never write/i);
		assert.match(t, /Test Agents/);
		assert.match(t, /without generator[^\n]*generation brief/, 'the fallback to the default brief is named');
		assert.match(t, /process\.env\.QA_LOGIN_PASSWORD/);
		assert.equal(result.target_location, 'tests/e2e');
		assert.equal(result.target_path, 'tests/e2e/login-rejects-a-wrong-password.spec.ts');
		assert.deepEqual(result.example_paths, ['tests/e2e/cart.spec.ts', 'tests/e2e/checkout.spec.ts']);
		assert.equal(result.suggested_locators, undefined);
	});

	test('REQ-003 c1: tag style title puts @TC-NNN in the test title', async () => {
		const ctx = context({
			settings: { version: 1, conventions: { playwright_tag_style: 'title' } },
		});
		const result = await service(FILES, ctx).automate({ case_id: 'TC-008', generator: 'test-agents' });
		assert.match(result.tag_rule, /Login rejects a wrong password @TC-008/);
	});

	test('REQ-003 c13: the directive passes the allowlist and says the agent may open only those hosts', async () => {
		const result = await service().automate({ case_id: 'TC-008', generator: 'test-agents' });
		assert.deepEqual(result.allowlist.origins, ['https://staging.shop.example', 'http://localhost:3000']);
		const t = text(result);
		assert.match(t, /only/i);
		assert.match(t, /https:\/\/staging\.shop\.example/);
		assert.match(t, /http:\/\/localhost:3000/);
	});

	test('REQ-003 c13: unreviewed allowlist entries are flagged in the result and the directive', async () => {
		const result = await service().automate({ case_id: 'TC-008', generator: 'test-agents' });
		assert.deepEqual(result.allowlist.unreviewed, ['http://localhost:3000']);
		assert.deepEqual(
			result.allowlist.entries.map((e) => [e.origin, e.reviewed]),
			[
				['https://staging.shop.example', true],
				['http://localhost:3000', false],
			],
		);
		assert.ok(result.warnings.some((w) => w.includes('http://localhost:3000') && /review/i.test(w)));
		assert.match(text(result), /unreviewed/i);
	});

	test('REQ-003 c13: a fully reviewed allowlist produces no review warning', async () => {
		const ctx = context({ allowlist: allowlistOf([{ origin: 'https://staging.shop.example', reviewed: true }]) });
		const result = await service(FILES, ctx).automate({ case_id: 'TC-008', generator: 'test-agents' });
		assert.deepEqual(result.allowlist.unreviewed, []);
		assert.ok(!result.warnings.some((w) => /review/i.test(w)));
	});
});

// ---- web: generation brief ---------------------------------------------------------------------------------------

describe('A04 web, generation brief (playwright-mcp)', () => {
	test('REQ-003 c12: generator playwright-mcp returns a brief with steps, suggested locators and example paths', async () => {
		const result = await service().automate({ case_id: 'TC-008', generator: 'playwright-mcp' });
		assert.equal(result.mode, 'generation_brief');
		const t = text(result);
		assert.match(t, /Playwright MCP/);
		assert.match(t, /Submit the form/);
		assert.match(t, /@TC-008/);
		assert.match(t, /qa_submit_change/);
		assert.match(t, /\$TMPDIR\/qa-studio\/automate-TC-008\//);
		assert.doesNotMatch(t, /generator: playwright-mcp/, 'the brief does not redirect to itself');
		assert.match(t, /generator: test-agents[^\n]*not verified by the P0 spike/, 'the brief names the explicit option');
		assert.deepEqual(result.example_paths, ['tests/e2e/cart.spec.ts', 'tests/e2e/checkout.spec.ts']);
		const locators = result.suggested_locators ?? [];
		assert.ok(locators.length > 0);
		assert.ok(locators.some((l) => l.example.startsWith('page.getByRole(')));
		assert.ok(locators.some((l) => l.example.startsWith('page.getByTestId(') && /data-qa/.test(l.note)));
		assert.ok(locators.some((l) => l.example === "page.getByText('Invalid credentials')"));
		assert.equal(result.conventions.test_id_attribute, 'data-qa');
		assert.equal(result.conventions.page_objects, 'tests/pages');
	});

	test('REQ-003 c12, c13: the brief also carries the allowlist with unreviewed entries', async () => {
		const result = await service().automate({ case_id: 'TC-008', generator: 'playwright-mcp' });
		assert.deepEqual(result.allowlist.origins, ['https://staging.shop.example', 'http://localhost:3000']);
		assert.deepEqual(result.allowlist.unreviewed, ['http://localhost:3000']);
		assert.match(text(result), /only/i);
	});

	test('REQ-003 c12: without conventions in the config, testIdAttribute is read statically from the Playwright config (D12)', async () => {
		const ctx = context({ settings: { version: 1 } });
		const result = await service(FILES, ctx).automate({ case_id: 'TC-008', generator: 'playwright-mcp' });
		assert.equal(result.conventions.test_id_attribute, 'data-test');
		assert.equal(result.conventions.tag_style, 'tag-option');
		assert.equal(result.target_path, 'tests/e2e/login-rejects-a-wrong-password.spec.ts');
	});

	test('REQ-003 c12: no Playwright test location is reported as a warning, the brief is still built', async () => {
		const ctx = context({
			testLocations: { playwright: { origin: 'none' }, bruno: { origin: 'none' } },
		});
		const result = await service(FILES, ctx).automate({ case_id: 'TC-008', generator: 'playwright-mcp' });
		assert.equal(result.target_location, undefined);
		assert.equal(result.target_path, undefined);
		assert.ok(result.warnings.some((w) => /test_location/.test(w)));
	});
});

// ---- API: Bruno directive ----------------------------------------------------------------------------------------

describe('A04 API, Bruno directive', () => {
	test('REQ-003 c2: an API case gets a Bruno directive with collection, environments, meta tags and credential rules', async () => {
		const result = await service().automate({ case_id: 'TC-009' });
		assert.equal(result.mode, 'bruno_directive');
		const t = text(result);
		assert.equal(result.target_location, 'api-tests');
		assert.deepEqual(result.bruno?.environments, ['local', 'staging']);
		assert.equal(result.bruno?.base_url_variable, 'baseUrl');
		assert.match(result.tag_rule, /tags: \[TC-009\]/);
		assert.match(result.tag_rule, /PROJ-150/);
		assert.match(t, /meta/);
		assert.match(t, /\{\{process\.env\.QA_API_TOKEN\}\}/);
		assert.match(t, /local, staging/);
		assert.match(t, /qa_submit_change/);
		assert.match(t, /\$TMPDIR\/qa-studio\/automate-TC-009\//);
		assert.equal(result.target_path, 'api-tests/cart-api-returns-the-added-item.bru');
		assert.deepEqual(result.example_paths, ['api-tests/cart/get-cart.bru']);
		assert.equal(result.suggested_locators, undefined);
	});

	test('REQ-003 c2, c13: the Bruno directive carries the allowlist and flags unreviewed entries', async () => {
		const result = await service().automate({ case_id: 'TC-009' });
		assert.deepEqual(result.allowlist.origins, ['https://staging.shop.example', 'http://localhost:3000']);
		assert.deepEqual(result.allowlist.unreviewed, ['http://localhost:3000']);
		assert.match(text(result), /https:\/\/staging\.shop\.example/);
	});

	test('REQ-003 c2: the generator argument is ignored for an API case (web only) with a note', async () => {
		const result = await service().automate({ case_id: 'TC-009', generator: 'playwright-mcp' });
		assert.equal(result.mode, 'bruno_directive');
		assert.ok(result.warnings.some((w) => /generator/.test(w)));
	});

	test('REQ-003 c2: without configured environment names, they are detected from the collection', async () => {
		const ctx = context({ settings: { version: 1 } });
		const result = await service(FILES, ctx).automate({ case_id: 'TC-009' });
		assert.deepEqual(result.bruno?.environments, ['local']);
	});
});

describe('A04 domain event logs (REQ-006 c6)', () => {
	type Logged = { name: string; payload?: Readonly<Record<string, unknown>> };

	function logged(ctx: AutomationContext = context(), files: Record<string, string> = FILES) {
		const events: Logged[] = [];
		const svc = new AutomationService({
			fs: new MemoryFs(files),
			parseCase,
			context: ctx,
			events: { event: (name, payload) => events.push({ name, payload }) },
		});
		return { svc, events };
	}

	test('REQ-006 c6: ENV_ALLOWLIST_EMPTY logs allowlist_refusal once with the code, the case id and the config path', async () => {
		const { svc, events } = logged(context({ allowlist: allowlistOf([]) }));
		const err = await refusal(svc.automate({ case_id: 'TC-008' }));
		assert.equal(err.code, 'ENV_ALLOWLIST_EMPTY');
		assert.deepEqual(events, [
			{
				name: 'allowlist_refusal',
				payload: { code: 'ENV_ALLOWLIST_EMPTY', case_id: 'TC-008', paths: ['qa/qa-studio.yaml'] },
			},
		]);
	});

	test('REQ-006 c6: a directive, and a CASE_NOT_APPROVED refusal, log nothing', async () => {
		const { svc, events } = logged();
		const result = await svc.automate({ case_id: 'TC-008' });
		assert.equal(result.mode, 'generation_brief');
		await svc.automate({ case_id: 'TC-009' });
		const gated = logged(context({ allowlist: allowlistOf([]) }));
		assert.equal((await refusal(gated.svc.automate({ case_id: 'TC-010' }))).code, 'CASE_NOT_APPROVED');
		assert.deepEqual(events, []);
		assert.deepEqual(gated.events, []);
	});

	test('REQ-006 c6: a throwing event log never changes the refusal', async () => {
		const svc = new AutomationService({
			fs: new MemoryFs(FILES),
			parseCase,
			context: context({ allowlist: allowlistOf(undefined) }),
			events: {
				event: () => {
					throw new Error('logger down');
				},
			},
		});
		assert.equal((await refusal(svc.automate({ case_id: 'TC-008' }))).code, 'ENV_ALLOWLIST_EMPTY');
	});
});
