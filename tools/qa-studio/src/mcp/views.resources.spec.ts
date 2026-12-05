/**
 * TASK-072, TASK-102: the MCP App view resources (design §2 C05, §6; REQ-001 c3, REQ-002 c2, REQ-004 c4, REQ-005 c4,
 * REQ-006 c5).
 */
import 'reflect-metadata';

import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';

import type { Client } from '@modelcontextprotocol/client';
import { McpModule } from '@nestjs/mcp';
import { connectMcpClient } from '@nestjs/mcp/testing';
import { Test, type TestingModule } from '@nestjs/testing';

import { QaFault } from '../domain/errors.ts';
import { RESOURCE_MIME_TYPE, viewNotBuiltMessage, viewResourceUri } from './mcp-app.util.ts';
import { VIEW_RESOURCES_DEPS, ViewResources } from './views.resources.ts';

const html = (view: string): string => `<!doctype html><html><body data-testid="${view}-root">${view}</body></html>`;

describe('ViewResources (MCP App view resources)', () => {
	let distUiDir: string;
	let moduleRef: TestingModule;
	let client: Client;

	before(async () => {
		distUiDir = await mkdtemp(join(tmpdir(), 'qa-studio-views-'));
		// testability, cases and triage are built; coverage is deliberately missing.
		await writeFile(join(distUiDir, 'testability.html'), html('testability'));
		await writeFile(join(distUiDir, 'cases.html'), html('cases'));
		await writeFile(join(distUiDir, 'triage.html'), html('triage'));
		moduleRef = await Test.createTestingModule({
			imports: [McpModule.forRoot({ name: 'qa-studio-test', version: '0.0.0' })],
			providers: [ViewResources, { provide: VIEW_RESOURCES_DEPS, useValue: { distUiDir } }],
		}).compile();
		await moduleRef.init();
		client = await connectMcpClient(moduleRef);
	});

	after(async () => {
		await client?.close();
		await moduleRef?.close();
		await rm(distUiDir, { recursive: true, force: true });
	});

	test('REQ-001 c3 / REQ-002 c2 / REQ-004 c4 / REQ-005 c4: resources/list shows the four views with the MCP App MIME type', async () => {
		const { resources } = await client.listResources();
		assert.deepEqual(
			resources.map((r) => ({ uri: r.uri, mimeType: r.mimeType })).sort((a, b) => a.uri.localeCompare(b.uri)),
			[
				{ uri: 'ui://qa-studio/cases.html', mimeType: RESOURCE_MIME_TYPE },
				{ uri: 'ui://qa-studio/coverage.html', mimeType: RESOURCE_MIME_TYPE },
				{ uri: 'ui://qa-studio/testability.html', mimeType: RESOURCE_MIME_TYPE },
				{ uri: 'ui://qa-studio/triage.html', mimeType: RESOURCE_MIME_TYPE },
			],
		);
	});

	test('REQ-001 c3: resources/read of the testability view returns its built HTML', async () => {
		const r = await client.readResource({ uri: viewResourceUri('testability') });
		assert.equal(r.contents.length, 1);
		const [content] = r.contents;
		assert.equal(content?.uri, 'ui://qa-studio/testability.html');
		assert.equal(content?.mimeType, RESOURCE_MIME_TYPE);
		assert.equal((content as { text?: string }).text, html('testability'));
	});

	test('REQ-002 c2: resources/read of the cases view returns its built HTML', async () => {
		const r = await client.readResource({ uri: viewResourceUri('cases') });
		assert.equal((r.contents[0] as { text?: string }).text, html('cases'));
		assert.equal(r.contents[0]?.mimeType, RESOURCE_MIME_TYPE);
	});

	test('REQ-004 c4: resources/read of the triage view returns its built HTML', async () => {
		const r = await client.readResource({ uri: viewResourceUri('triage') });
		assert.equal(r.contents.length, 1);
		assert.equal(r.contents[0]?.uri, 'ui://qa-studio/triage.html');
		assert.equal(r.contents[0]?.mimeType, RESOURCE_MIME_TYPE);
		assert.equal((r.contents[0] as { text?: string }).text, html('triage'));
	});

	test('REQ-005 c4 / REQ-006 c5: reading a view that is not built is a JSON-RPC error, never an empty page', async () => {
		// @nestjs/mcp masks a non-protocol resource error as "Internal server error"; the QaFault itself is pinned below.
		await assert.rejects(client.readResource({ uri: viewResourceUri('coverage') }), (error: unknown) => {
			assert.ok(error instanceof Error);
			assert.match(error.message, /Internal server error/);
			return true;
		});
	});

	test('REQ-005 c4: the handler itself throws the QaFault from readAppHtml for a view that is not built', async () => {
		const resources = new ViewResources({ distUiDir });
		await assert.rejects(resources.coverage(), (error: unknown) => {
			assert.ok(error instanceof QaFault);
			assert.equal(error.code, 'INTERNAL');
			assert.equal(error.message, viewNotBuiltMessage('coverage'));
			return true;
		});
	});

	test('REQ-006 c5: the handlers serve each view from the injected dist folder', async () => {
		const resources = new ViewResources({ distUiDir });
		assert.equal(((await resources.testability()).contents[0] as { text?: string }).text, html('testability'));
		assert.equal(((await resources.cases()).contents[0] as { text?: string }).text, html('cases'));
		assert.equal(((await resources.triage()).contents[0] as { text?: string }).text, html('triage'));
	});
});
