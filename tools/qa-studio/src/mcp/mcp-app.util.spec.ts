import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { RESOURCE_MIME_TYPE, RESOURCE_URI_META_KEY } from '@modelcontextprotocol/ext-apps/server';

import { QaFault } from '../domain/errors.ts';
import {
	appToolMeta,
	defaultViewDistDir,
	QA_STUDIO_APP_VIEWS,
	QA_STUDIO_VIEWS,
	readAppHtml,
	VIEW_DIST_DIR,
	viewHtmlFile,
	viewNotBuiltMessage,
	viewResourceUri,
} from './mcp-app.util.ts';

describe('C05 MCP App helpers (design §2 C05, §6)', () => {
	let distUi: string;

	before(async () => {
		distUi = await mkdtemp(join(tmpdir(), 'qa-studio-mcp-app-'));
	});

	after(async () => {
		await rm(distUi, { recursive: true, force: true });
	});

	test('REQ-006 c5: app-only visibility meta excludes the model', () => {
		const uri = viewResourceUri('cases');
		const meta = appToolMeta(uri, ['app']);
		const ui = meta['ui'] as { resourceUri: string; visibility: string[] };
		assert.equal(ui.resourceUri, 'ui://qa-studio/cases.html');
		assert.deepEqual(ui.visibility, ['app']);
		assert.ok(!ui.visibility.includes('model'));
		assert.equal(meta[RESOURCE_URI_META_KEY], uri);
	});

	test('REQ-006 c5: model + app tools declare both; no visibility means the host default', () => {
		const both = appToolMeta(viewResourceUri('testability'), ['model', 'app']);
		assert.deepEqual((both['ui'] as { visibility: string[] }).visibility, ['model', 'app']);

		const plain = appToolMeta(viewResourceUri('coverage'));
		assert.deepEqual(plain['ui'], { resourceUri: 'ui://qa-studio/coverage.html' });
		assert.equal(plain[RESOURCE_URI_META_KEY], 'ui://qa-studio/coverage.html');
	});

	test('REQ-001 c3: views, resource URIs and the dist path are fixed constants', () => {
		assert.deepEqual([...QA_STUDIO_VIEWS], ['testability', 'cases', 'coverage']);
		assert.deepEqual([...QA_STUDIO_APP_VIEWS], ['testability', 'cases', 'coverage', 'triage']);
		assert.equal(viewResourceUri('testability'), 'ui://qa-studio/testability.html');
		assert.equal(VIEW_DIST_DIR, 'dist/ui');
		assert.equal(viewHtmlFile('coverage'), 'dist/ui/coverage.html');
		assert.ok(defaultViewDistDir().endsWith(`${sep}qa-studio${sep}dist${sep}ui`), defaultViewDistDir());
	});

	test('REQ-004 c4: the triage view has its resource URI, dist file and not-built message', async () => {
		assert.equal(viewResourceUri('triage'), 'ui://qa-studio/triage.html');
		assert.equal(viewHtmlFile('triage'), 'dist/ui/triage.html');
		assert.equal(
			viewNotBuiltMessage('triage'),
			'MCP App view "triage" is not built: dist/ui/triage.html is missing. ' +
				'Run "pnpm -C tools/qa-studio build" to build the views.',
		);
		await writeFile(join(distUi, 'triage.html'), '<!doctype html><p>triage</p>');
		const read = await readAppHtml('triage', distUi);
		assert.equal(read.contents[0]?.uri, 'ui://qa-studio/triage.html');
		assert.equal((read.contents[0] as { text: string }).text, '<!doctype html><p>triage</p>');
	});

	test('REQ-001 c3: readAppHtml serves the built view with the MCP App MIME type, read at request time', async () => {
		const file = join(distUi, 'testability.html');
		await writeFile(file, '<!doctype html><p>v1</p>');
		const first = await readAppHtml('testability', distUi);
		assert.deepEqual(first, {
			contents: [
				{ uri: 'ui://qa-studio/testability.html', mimeType: RESOURCE_MIME_TYPE, text: '<!doctype html><p>v1</p>' },
			],
		});

		await writeFile(file, '<!doctype html><p>v2</p>');
		const second = await readAppHtml('testability', distUi);
		assert.equal((second.contents[0] as { text: string }).text, '<!doctype html><p>v2</p>');
	});

	test('REQ-001 c3: a view that is not built fails with a QaFault naming the missing file, not an empty page', async () => {
		await assert.rejects(readAppHtml('coverage', distUi), (error: unknown) => {
			assert.ok(error instanceof QaFault);
			assert.equal(error.code, 'INTERNAL');
			assert.equal(
				error.message,
				'MCP App view "coverage" is not built: dist/ui/coverage.html is missing. ' +
					'Run "pnpm -C tools/qa-studio build" to build the views.',
			);
			assert.equal(error.message, viewNotBuiltMessage('coverage'));
			assert.ok(!error.message.includes(distUi), 'the message carries no absolute path');
			assert.deepEqual(error.named, [{ kind: 'file', name: 'dist/ui/coverage.html' }]);
			assert.equal(error.toResult().isError, true);
			return true;
		});
	});

	test('REQ-001 c3: an empty build output counts as not built', async () => {
		await writeFile(join(distUi, 'cases.html'), '  \n');
		await assert.rejects(readAppHtml('cases', distUi), (error: unknown) => {
			assert.ok(error instanceof QaFault);
			assert.equal(error.message, viewNotBuiltMessage('cases'));
			return true;
		});
	});
});
