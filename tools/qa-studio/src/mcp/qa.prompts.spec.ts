/** TASK-071 / TASK-099: the MCP prompts provider registers qa-review, qa-cases, qa-automate and qa-triage (design §2 C04, §3.2). */
import 'reflect-metadata';

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';

import type { Client } from '@modelcontextprotocol/client';
import { McpModule } from '@nestjs/mcp';
import { connectMcpClient } from '@nestjs/mcp/testing';
import { Test, type TestingModule } from '@nestjs/testing';

import { buildQaAutomateMessage } from './prompts/qa-automate.prompt.ts';
import { buildQaCasesPrompt } from './prompts/qa-cases.prompt.ts';
import { buildQaReviewMessage } from './prompts/qa-review.prompt.ts';
import { buildQaTriageMessage } from './prompts/qa-triage.prompt.ts';
import { QaPrompts } from './qa.prompts.ts';

const CRITERIA = '- Given a cart, when the user pays, then the order is confirmed.';

describe('QaPrompts (MCP prompts provider)', () => {
	let moduleRef: TestingModule;
	let client: Client;

	before(async () => {
		moduleRef = await Test.createTestingModule({
			imports: [McpModule.forRoot({ name: 'qa-studio-test', version: '0.0.0' })],
			providers: [QaPrompts],
		}).compile();
		await moduleRef.init();
		client = await connectMcpClient(moduleRef);
	});

	after(async () => {
		await client?.close();
		await moduleRef?.close();
	});

	const promptText = async (name: string, args: Record<string, string>): Promise<string> => {
		const r = await client.getPrompt({ name, arguments: args });
		const content = r.messages[0]?.content as { type?: string; text?: string } | undefined;
		assert.equal(content?.type, 'text');
		return content?.text ?? '';
	};

	test('REQ-001 c1 / REQ-002 c1 / REQ-003 c1 / REQ-004 c1: prompts/list shows exactly the four QA prompts with their arguments', async () => {
		const { prompts } = await client.listPrompts();
		assert.deepEqual(prompts.map((p) => p.name).sort(), ['qa-automate', 'qa-cases', 'qa-review', 'qa-triage']);
		const args = Object.fromEntries(
			prompts.map((p) => [p.name, (p.arguments ?? []).map((a) => ({ name: a.name, required: a.required ?? false }))]),
		);
		assert.deepEqual(args, {
			'qa-review': [{ name: 'criteria', required: true }],
			'qa-cases': [
				{ name: 'criteria', required: true },
				{ name: 'requirement_ref', required: false },
			],
			'qa-automate': [{ name: 'case_id', required: true }],
			'qa-triage': [{ name: 'source', required: false }],
		});
	});

	test('REQ-003 c1: qa-automate is listed with its title, description and required case_id argument', async () => {
		const { prompts } = await client.listPrompts();
		const automate = prompts.find((p) => p.name === 'qa-automate');
		assert.ok(automate);
		assert.equal(automate.title, 'Automate a test case');
		assert.match(automate.description ?? '', /reviewable change/);
		assert.deepEqual(
			automate.arguments?.map((a) => ({ name: a.name, required: a.required ?? false })),
			[{ name: 'case_id', required: true }],
		);
	});

	test('REQ-004 c1: qa-triage is listed with its title, description and optional source argument', async () => {
		const { prompts } = await client.listPrompts();
		const triage = prompts.find((p) => p.name === 'qa-triage');
		assert.ok(triage);
		assert.equal(triage.title, 'QA failure triage');
		assert.match(triage.description ?? '', /GitHub Actions run/);
		assert.deepEqual(
			triage.arguments?.map((a) => ({ name: a.name, required: a.required ?? false })),
			[{ name: 'source', required: false }],
		);
	});

	test('REQ-003 c1: prompts/get qa-automate returns the built message text', async () => {
		const text = await promptText('qa-automate', { case_id: 'TC-008' });
		assert.equal(text, buildQaAutomateMessage({ case_id: 'TC-008' }));
		assert.match(text, /qa_automate/);
		assert.match(text, /qa_submit_change/);
	});

	test('REQ-003 c1: prompts/get qa-automate with a malformed case_id is rejected by the args schema', async () => {
		await assert.rejects(client.getPrompt({ name: 'qa-automate', arguments: { case_id: 'case-8' } }));
		await assert.rejects(client.getPrompt({ name: 'qa-automate', arguments: {} }));
	});

	test('REQ-004 c1: prompts/get qa-triage returns the built message text, with and without a source', async () => {
		const local = await promptText('qa-triage', {});
		assert.equal(local, buildQaTriageMessage({}));
		assert.match(local, /configured local results/);
		const run = 'acme/shop#123';
		const withRun = await promptText('qa-triage', { source: run });
		assert.equal(withRun, buildQaTriageMessage({ source: run }));
		assert.match(withRun, /"github_run":"acme\/shop#123"/);
	});

	test('REQ-001 c1: qa-review is listed with its title, description and required criteria argument', async () => {
		const { prompts } = await client.listPrompts();
		const review = prompts.find((p) => p.name === 'qa-review');
		assert.ok(review);
		assert.equal(review.title, 'QA testability review');
		assert.match(review.description ?? '', /testability verdict/);
		assert.deepEqual(
			review.arguments?.map((a) => ({ name: a.name, required: a.required ?? false })),
			[{ name: 'criteria', required: true }],
		);
	});

	test('REQ-002 c1: qa-cases is listed with criteria (required) and requirement_ref (optional)', async () => {
		const { prompts } = await client.listPrompts();
		const cases = prompts.find((p) => p.name === 'qa-cases');
		assert.ok(cases);
		assert.equal(cases.title, 'Propose test cases');
		const args = Object.fromEntries((cases.arguments ?? []).map((a) => [a.name, a.required ?? false]));
		assert.deepEqual(args, { criteria: true, requirement_ref: false });
	});

	test('REQ-001 c1: prompts/get qa-review returns the built message text', async () => {
		const text = await promptText('qa-review', { criteria: CRITERIA });
		assert.equal(text, buildQaReviewMessage({ criteria: CRITERIA }));
		assert.match(text, /qa_review_testability/);
	});

	test('REQ-002 c1: prompts/get qa-cases returns the built message text, with and without a requirement_ref', async () => {
		assert.equal(await promptText('qa-cases', { criteria: CRITERIA }), buildQaCasesPrompt({ criteria: CRITERIA }));
		const withRef = await promptText('qa-cases', { criteria: CRITERIA, requirement_ref: 'PROJ-142' });
		assert.equal(withRef, buildQaCasesPrompt({ criteria: CRITERIA, requirement_ref: 'PROJ-142' }));
		assert.match(withRef, /requirement_ref "PROJ-142"/);
	});

	test('REQ-001 c1: prompts/get qa-review without criteria is rejected by the args schema', async () => {
		await assert.rejects(client.getPrompt({ name: 'qa-review', arguments: {} }));
	});
});
