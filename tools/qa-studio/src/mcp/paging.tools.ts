/**
 * C03 tool `qa_next_page` (design §6; REQ-006 c2): page N ≥ 2 of any paged result, with the same shape as page 1.
 *
 * Thin: zod input → the one app-wide C06 {@link ResultPresenter}, whose `nextPage` reads the stored pages of any tool
 * and answers `RESULT_EXPIRED` (isError) for an unknown or expired id or a page out of range.
 *
 * Visibility is model + app (design §6) and no view is linked: every view pages through it with `callServerTool`, and
 * the model follows the text footer. A `resourceUri` would make the host open one fixed view for any tool's page, so
 * the `_meta` carries only `ui.visibility` (optional `resourceUri` in the MCP Apps `McpUiToolMeta`).
 */
import { Inject, Injectable } from '@nestjs/common';
import { Tool } from '@nestjs/mcp';
import { z } from 'zod';

import type { AppToolVisibility } from './mcp-app.util.ts';
import { QaNextPageOutput } from './output-schemas.ts';
import { NEXT_PAGE_TOOL, type PresentedResult, type ResultPresenter } from './result-presenter.ts';

export const QA_NEXT_PAGE = NEXT_PAGE_TOOL;

export const QaNextPageInput = z.object({
	result_id: z.string().min(1).max(200).describe('The result_id of a paged result, from its structuredContent.'),
	page: z.number().int().min(2).describe('The 1-based page to return; page 1 is the original result.'),
});

export type QaNextPageArgs = z.infer<typeof QaNextPageInput>;

export interface PagingToolDeps {
	/** The one app-wide presenter, so pages stored by any tool are found. */
	readonly presenter: ResultPresenter;
}

export const PAGING_TOOL_DEPS = Symbol('PAGING_TOOL_DEPS');

const NEXT_PAGE_VISIBILITY: readonly AppToolVisibility[] = ['model', 'app'];

@Injectable()
export class PagingTools {
	constructor(@Inject(PAGING_TOOL_DEPS) private readonly deps: PagingToolDeps) {}

	@Tool({
		name: QA_NEXT_PAGE,
		title: 'Next page of a result',
		description:
			'Return page N (N >= 2) of a paged QA Studio result, with the same shape as page 1. Use the result_id and ' +
			'page named in the "Next page" footer of the text summary. An expired (1 h) or unknown result_id, or a page ' +
			'past the last, is RESULT_EXPIRED: run the original tool again.',
		inputSchema: QaNextPageInput,
		outputSchema: QaNextPageOutput,
		annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
		_meta: { ui: { visibility: [...NEXT_PAGE_VISIBILITY] } },
	})
	async nextPage(args: QaNextPageArgs): Promise<PresentedResult> {
		return this.deps.presenter.nextPage(args.result_id, args.page);
	}
}
