/**
 * C04 prompts provider (design §2, §3.2; REQ-006 c5, REQ-003 c1, REQ-004 c1): registers the prompt definitions
 * qa-review, qa-cases, qa-automate and qa-triage as MCP prompts.
 * The texts live in ./prompts/*.prompt.ts as plain data; this class only binds them to @nestjs/mcp.
 */
import { Injectable } from '@nestjs/common';
import { Prompt } from '@nestjs/mcp';

import { QA_AUTOMATE_PROMPT, type QaAutomateArgsInput } from './prompts/qa-automate.prompt.ts';
import { QA_CASES_PROMPT, type QaCasesArgsInput } from './prompts/qa-cases.prompt.ts';
import { QA_REVIEW_PROMPT, type QaReviewArgsInput } from './prompts/qa-review.prompt.ts';
import { QA_TRIAGE_PROMPT, type QaTriageArgsInput } from './prompts/qa-triage.prompt.ts';

@Injectable()
export class QaPrompts {
	@Prompt({
		name: QA_REVIEW_PROMPT.name,
		title: QA_REVIEW_PROMPT.title,
		description: QA_REVIEW_PROMPT.description,
		argsSchema: QA_REVIEW_PROMPT.argsSchema,
	})
	qaReview(args: QaReviewArgsInput): string {
		return QA_REVIEW_PROMPT.build(args);
	}

	@Prompt({
		name: QA_CASES_PROMPT.name,
		title: QA_CASES_PROMPT.title,
		description: QA_CASES_PROMPT.description,
		argsSchema: QA_CASES_PROMPT.argsSchema,
	})
	qaCases(args: QaCasesArgsInput): string {
		return QA_CASES_PROMPT.build(args);
	}

	@Prompt({
		name: QA_AUTOMATE_PROMPT.name,
		title: QA_AUTOMATE_PROMPT.title,
		description: QA_AUTOMATE_PROMPT.description,
		argsSchema: QA_AUTOMATE_PROMPT.argsSchema,
	})
	qaAutomate(args: QaAutomateArgsInput): string {
		return QA_AUTOMATE_PROMPT.build(args);
	}

	@Prompt({
		name: QA_TRIAGE_PROMPT.name,
		title: QA_TRIAGE_PROMPT.title,
		description: QA_TRIAGE_PROMPT.description,
		argsSchema: QA_TRIAGE_PROMPT.argsSchema,
	})
	qaTriage(args: QaTriageArgsInput): string {
		return QA_TRIAGE_PROMPT.build(args);
	}
}
