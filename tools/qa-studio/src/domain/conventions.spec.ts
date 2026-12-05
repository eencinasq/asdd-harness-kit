import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
	CONVENTION_ITEMS,
	type ConventionInput,
	detectBrunoBaseUrlVariable,
	detectBrunoCollectionRoot,
	detectBrunoEnvironmentNames,
	detectConventionSet,
	detectFrameworks,
	detectHosts,
	detectPageObjectFolder,
	detectPlaywrightConfigFile,
	detectTagStyle,
	detectTestSuffix,
	extractAllureResultsDir,
	extractBaseUrl,
	extractBrunoEnvironmentHosts,
	extractBrunoEnvironmentVars,
	extractBrunoReportPaths,
	extractTestDir,
	extractTestIdAttribute,
	extractUploadArtifacts,
	NONE,
	toOrigin,
} from './conventions.ts';

const PW_CONFIG = `import { defineConfig, devices } from '@playwright/test';

// testDir: './commented-out',
/* baseURL: 'https://commented.example' */
export default defineConfig({
	testDir: './tests/e2e',
	reporter: [
		['list'],
		['allure-playwright', { resultsDir: 'out/allure-results', detail: true }],
	],
	use: {
		baseURL: 'https://Staging.Shop.example/app',
		testIdAttribute: "data-qa",
	},
});
`;

const PW_CONFIG_NON_LITERAL = `import path from 'node:path';
const baseURL = 'http://127.0.0.1:4173';
export default defineConfig({
	testDir: path.join(__dirname, 'e2e'),
	use: { baseURL, testIdAttribute: process.env.TEST_ID },
});
`;

const PACKAGE_JSON = JSON.stringify({
	scripts: {
		'test:api':
			'cd api-tests && bru run --env local --reporter-json reports/bruno.json --reporter-junit=reports/bruno-junit.xml',
		'test:e2e': 'playwright test',
	},
	devDependencies: { '@playwright/test': '1.50.0', 'allure-playwright': '3.0.0' },
});

const ENV_LOCAL = `vars {
  baseUrl: http://localhost:3000
  user: alice
  ~oldHost: http://old.example
}
vars:secret [
  token
]
`;

const ENV_STAGING = `vars {
  baseUrl: https://api.staging.example
  apiKey: {{process.env.API_KEY}}
}
`;

const REQUEST_BRU = `meta {
  name: Get cart
  type: http
  seq: 1
  tags: [
    TC-003
  ]
}

get {
  url: {{baseUrl}}/cart
  body: none
}
`;

const WORKFLOW = `name: e2e
on: [push]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Upload Allure
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: allure-results # keep
          path: out/allure-results
      - name: Upload Bruno
        uses: actions/upload-artifact@v4
        with:
          name: "bruno-report"
          path: |
            api-tests/reports/bruno.json
            api-tests/reports/bruno-junit.xml
      - uses: actions/upload-artifact@v4
        with:
          name: playwright-trace-\${{ matrix.shard }}
          path: test-results
      - name: Not an upload
        uses: actions/cache@v4
        with:
          name: cache-thing
`;

const TEST_TAG_OPTION = `import { test, expect } from '@playwright/test';
test('login works', { tag: '@TC-001' }, async ({ page }) => {});
test('logout works', { tag: ['@TC-002', '@smoke'] }, async ({ page }) => {});
`;

const TEST_TITLE_TAG = `import { test } from '@playwright/test';
test('checkout @TC-004', async ({ page }) => {});
test.describe('cart @smoke', () => {});
`;

const PATHS = [
	'package.json',
	'playwright.config.ts',
	'tests/e2e/login.spec.ts',
	'tests/e2e/cart.spec.ts',
	'tests/e2e/helpers.ts',
	'tests/e2e/pages/login.page.ts',
	'tests/e2e/pages/cart.page.ts',
	'api-tests/bruno.json',
	'api-tests/cart/get-cart.bru',
	'api-tests/environments/staging.bru',
	'api-tests/environments/local.bru',
	'node_modules/some-pkg/bruno.json',
	'.github/workflows/e2e.yml',
];

function fullInput(): ConventionInput {
	return {
		paths: PATHS,
		files: {
			'package.json': PACKAGE_JSON,
			'playwright.config.ts': PW_CONFIG,
			'tests/e2e/login.spec.ts': TEST_TAG_OPTION,
			'tests/e2e/cart.spec.ts': TEST_TAG_OPTION,
			'api-tests/cart/get-cart.bru': REQUEST_BRU,
			'api-tests/environments/local.bru': ENV_LOCAL,
			'api-tests/environments/staging.bru': ENV_STAGING,
			'.github/workflows/e2e.yml': WORKFLOW,
		},
	};
}

describe('D12 Playwright config extractors (ADR-009)', () => {
	test('REQ-008 c5: the Playwright config file is detected from the path list, root first', () => {
		assert.deepEqual(detectPlaywrightConfigFile(['e2e/playwright.config.js', 'playwright.config.ts']), {
			status: 'detected',
			value: 'playwright.config.ts',
			source: 'playwright.config.ts',
		});
		assert.equal(detectPlaywrightConfigFile(['e2e/playwright.config.mjs']).status, 'detected');
		assert.deepEqual(detectPlaywrightConfigFile(['src/index.ts', 'node_modules/x/playwright.config.ts']), NONE);
	});

	test('REQ-008 c5: testDir, testIdAttribute and baseURL literals are extracted, commented values ignored', () => {
		assert.equal(extractTestDir(PW_CONFIG).status, 'detected');
		assert.equal(detectedValue(extractTestDir(PW_CONFIG)), './tests/e2e');
		assert.equal(detectedValue(extractTestIdAttribute(PW_CONFIG)), 'data-qa');
		assert.equal(detectedValue(extractBaseUrl(PW_CONFIG)), 'https://Staging.Shop.example/app');
	});

	test('REQ-008 c5: a non-literal value is reported as non-literal, never evaluated', () => {
		const dir = extractTestDir(PW_CONFIG_NON_LITERAL);
		assert.equal(dir.status, 'non-literal');
		assert.equal(dir.status === 'non-literal' && dir.expression, "path.join(__dirname, 'e2e')");
		assert.equal(extractTestIdAttribute(PW_CONFIG_NON_LITERAL).status, 'non-literal');
		const base = extractBaseUrl(PW_CONFIG_NON_LITERAL);
		assert.equal(base.status, 'non-literal');
		assert.equal(base.status === 'non-literal' && base.expression, 'baseURL');
	});

	test('REQ-008 c5: an absent key is reported as none detected', () => {
		const text = 'export default defineConfig({ use: {} });';
		assert.deepEqual(extractTestDir(text), NONE);
		assert.deepEqual(extractTestIdAttribute(text), NONE);
		assert.deepEqual(extractBaseUrl(text), NONE);
		assert.deepEqual(extractAllureResultsDir(text, undefined), NONE);
	});

	test('REQ-008 c5: a template literal with an interpolation is non-literal, a plain one is a literal', () => {
		assert.equal(detectedValue(extractTestDir('defineConfig({ testDir: `e2e` })')), 'e2e');
		// biome-ignore lint/suspicious/noTemplateCurlyInString: config source text holding a template literal
		assert.equal(extractBaseUrl('defineConfig({ use: { baseURL: `http://${host}` } })').status, 'non-literal');
	});

	test('REQ-008 c5: the test file suffix is the most frequent suffix of the test files', () => {
		assert.equal(detectedValue(detectTestSuffix(['a.spec.ts', 'b.spec.ts', 'c.test.ts', 'd.ts'])), '.spec.ts');
		assert.equal(detectedValue(detectTestSuffix(['a.test.js'])), '.test.js');
		assert.deepEqual(detectTestSuffix(['a.ts', 'README.md']), NONE);
	});

	test('REQ-008 c5: the tag style is the tag option or the title tag', () => {
		assert.equal(detectedValue(detectTagStyle([TEST_TAG_OPTION])), 'tag-option');
		assert.equal(detectedValue(detectTagStyle([TEST_TITLE_TAG])), 'title');
		assert.deepEqual(detectTagStyle(["test('plain', async () => {});"]), NONE);
	});

	test('REQ-008 c5: the page-object folder is detected, preferring one under the test directory', () => {
		assert.equal(detectedValue(detectPageObjectFolder(PATHS, 'tests/e2e')), 'tests/e2e/pages');
		assert.equal(
			detectedValue(detectPageObjectFolder(['src/pages/index.tsx', 'e2e/page-objects/login.ts'], 'e2e')),
			'e2e/page-objects',
		);
		assert.deepEqual(detectPageObjectFolder(['tests/a.spec.ts'], 'tests'), NONE);
	});
});

describe('D12 Bruno extractors (ADR-009)', () => {
	test('REQ-008 c5: the Bruno collection root is the folder holding bruno.json, outside node_modules', () => {
		assert.equal(detectedValue(detectBrunoCollectionRoot(PATHS)), 'api-tests');
		assert.equal(detectedValue(detectBrunoCollectionRoot(['bruno.json'])), '.');
		assert.deepEqual(detectBrunoCollectionRoot(['node_modules/x/bruno.json']), NONE);
	});

	test('REQ-008 c5: the Bruno environment names come from <collection>/environments/*.bru, sorted', () => {
		assert.deepEqual(detectedValue(detectBrunoEnvironmentNames(PATHS, 'api-tests')), ['local', 'staging']);
		assert.deepEqual(detectBrunoEnvironmentNames(['api-tests/bruno.json'], 'api-tests'), NONE);
	});

	test('REQ-008 c5: environment vars are read from the vars block, disabled vars skipped', () => {
		assert.deepEqual(extractBrunoEnvironmentVars(ENV_LOCAL), { baseUrl: 'http://localhost:3000', user: 'alice' });
		assert.deepEqual(extractBrunoEnvironmentVars('meta {}'), {});
	});

	test('REQ-008 c5: the base-URL variable name is the one the requests start their url with', () => {
		assert.equal(detectedValue(detectBrunoBaseUrlVariable([ENV_LOCAL], [REQUEST_BRU])), 'baseUrl');
		assert.equal(detectedValue(detectBrunoBaseUrlVariable(['vars {\n  host: https://x.example\n}\n'], [])), 'host');
		assert.deepEqual(detectBrunoBaseUrlVariable(['vars {\n  user: bob\n}\n'], []), NONE);
	});

	test('REQ-008 c8: Bruno environment hosts are the origins of absolute URL values', () => {
		assert.deepEqual(extractBrunoEnvironmentHosts(ENV_LOCAL), ['http://localhost:3000']);
		assert.deepEqual(extractBrunoEnvironmentHosts(ENV_STAGING), ['https://api.staging.example']);
	});
});

describe('D12 results and GitHub Actions extractors (ADR-009)', () => {
	test('REQ-008 c5: the Allure results directory comes from the allure-playwright reporter option', () => {
		assert.equal(detectedValue(extractAllureResultsDir(PW_CONFIG, undefined)), 'out/allure-results');
	});

	test('REQ-008 c5: allure-playwright as a dependency with no folder set defaults to allure-results', () => {
		const result = extractAllureResultsDir('defineConfig({})', PACKAGE_JSON);
		assert.equal(detectedValue(result), 'allure-results');
		assert.equal(
			detectedValue(extractAllureResultsDir("reporter: [['allure-playwright']]", undefined)),
			'allure-results',
		);
	});

	test('REQ-008 c5: Bruno report paths come from the package.json bru run reporter flags', () => {
		assert.deepEqual(detectedValue(extractBrunoReportPaths(PACKAGE_JSON)), [
			'api-tests/reports/bruno-junit.xml',
			'api-tests/reports/bruno.json',
		]);
		assert.deepEqual(extractBrunoReportPaths('{"scripts":{"t":"jest"}}'), NONE);
		assert.deepEqual(extractBrunoReportPaths('not json'), NONE);
	});

	test('REQ-008 c5: upload-artifact steps are read from workflow YAML text with names and paths', () => {
		assert.deepEqual(extractUploadArtifacts(WORKFLOW), [
			{ name: 'allure-results', literal: true, paths: ['out/allure-results'] },
			{
				name: 'bruno-report',
				literal: true,
				paths: ['api-tests/reports/bruno.json', 'api-tests/reports/bruno-junit.xml'],
			},
			// biome-ignore lint/suspicious/noTemplateCurlyInString: a GitHub Actions expression, not a JS template
			{ name: 'playwright-trace-${{ matrix.shard }}', literal: false, paths: ['test-results'] },
		]);
		assert.deepEqual(extractUploadArtifacts('jobs: {}'), []);
	});

	test('REQ-008 c5: toOrigin normalizes to scheme://host[:port] and rejects non-http values', () => {
		assert.equal(toOrigin('https://Staging.Shop.example/app?x=1'), 'https://staging.shop.example');
		assert.equal(toOrigin('http://localhost:3000/'), 'http://localhost:3000');
		assert.equal(toOrigin('https://x.example:443'), 'https://x.example');
		assert.equal(toOrigin('ftp://x.example'), undefined);
		assert.equal(toOrigin('{{baseUrl}}'), undefined);
	});
});

describe('D12 convention set, frameworks and hosts (ADR-009)', () => {
	test('REQ-008 c5: every item of the closed convention set is reported with a value', () => {
		const set = detectConventionSet(fullInput());
		assert.deepEqual(Object.keys(set).sort(), [...CONVENTION_ITEMS].sort());
		assert.equal(CONVENTION_ITEMS.length, 13);
		assert.equal(detectedValue(set.playwright_config), 'playwright.config.ts');
		assert.equal(detectedValue(set.playwright_test_dir), 'tests/e2e');
		assert.equal(detectedValue(set.playwright_test_suffix), '.spec.ts');
		assert.equal(detectedValue(set.playwright_test_id_attribute), 'data-qa');
		assert.equal(detectedValue(set.playwright_base_url), 'https://Staging.Shop.example/app');
		assert.equal(detectedValue(set.playwright_tag_style), 'tag-option');
		assert.equal(detectedValue(set.playwright_page_objects), 'tests/e2e/pages');
		assert.equal(detectedValue(set.bruno_collection), 'api-tests');
		assert.deepEqual(detectedValue(set.bruno_environments), ['local', 'staging']);
		assert.equal(detectedValue(set.bruno_base_url_variable), 'baseUrl');
		assert.equal(detectedValue(set.allure_results_dir), 'out/allure-results');
		assert.deepEqual(detectedValue(set.bruno_report_paths), [
			'api-tests/reports/bruno-junit.xml',
			'api-tests/reports/bruno.json',
		]);
		assert.deepEqual(detectedValue(set.github_artifacts), ['allure-results', 'bruno-report']);
	});

	test('REQ-008 c5: an empty project reports every convention item as none detected', () => {
		const set = detectConventionSet({ paths: [], files: {} });
		for (const item of CONVENTION_ITEMS) {
			assert.deepEqual(set[item], NONE, item);
		}
	});

	test('REQ-008 c5: a config in a subfolder resolves testDir and the Allure folder against that folder', () => {
		const set = detectConventionSet({
			paths: ['web/playwright.config.ts', 'web/specs/a.spec.ts'],
			files: {
				'web/playwright.config.ts':
					"defineConfig({ testDir: './specs', reporter: [['allure-playwright', { resultsDir: '../allure' }]] })",
			},
		});
		assert.equal(detectedValue(set.playwright_test_dir), 'web/specs');
		assert.equal(detectedValue(set.allure_results_dir), 'allure');
	});

	test('REQ-008 c1: Playwright and Bruno are reported with their test locations', () => {
		const frameworks = detectFrameworks(fullInput());
		assert.deepEqual(frameworks.playwright, {
			detected: true,
			config: 'playwright.config.ts',
			testLocation: { status: 'detected', value: 'tests/e2e', source: 'playwright.config.ts testDir' },
		});
		assert.deepEqual(frameworks.bruno, { detected: true, collection: 'api-tests' });
	});

	test('REQ-008 c1: a Playwright config without testDir reports the config folder as the test location', () => {
		const frameworks = detectFrameworks({
			paths: ['playwright.config.ts'],
			files: { 'playwright.config.ts': 'defineConfig({})' },
		});
		assert.equal(detectedValue(frameworks.playwright.testLocation), '.');
	});

	test('REQ-008 c1: no framework is detected in an empty project', () => {
		const frameworks = detectFrameworks({ paths: ['README.md'], files: {} });
		assert.equal(frameworks.playwright.detected, false);
		assert.equal(frameworks.bruno.detected, false);
		assert.deepEqual(frameworks.playwright.testLocation, NONE);
	});

	test('REQ-008 c8: the Playwright baseURL and the Bruno environment hosts are reported with their source', () => {
		assert.deepEqual(detectHosts(fullInput()), [
			{ origin: 'https://staging.shop.example', source: 'playwright.config.ts use.baseURL' },
			{ origin: 'http://localhost:3000', source: 'bruno environment "local"' },
			{ origin: 'https://api.staging.example', source: 'bruno environment "staging"' },
		]);
		assert.deepEqual(detectHosts({ paths: [], files: {} }), []);
	});

	test('REQ-008 c8: a non-literal baseURL contributes no host', () => {
		assert.deepEqual(
			detectHosts({ paths: ['playwright.config.ts'], files: { 'playwright.config.ts': PW_CONFIG_NON_LITERAL } }),
			[],
		);
	});
});

function detectedValue<T>(detection: { status: string; value?: T }): T | undefined {
	return detection.status === 'detected' ? detection.value : undefined;
}
