/**
 * `/text/<view>`: the REQ-006 c7 fallback of `qa-studio serve` (design §3.4, ADR-008). Also the content when the
 * bridge spike S3 fails. Each of the four views (`testability`, `cases`, `coverage`, `triage`) is served as its text
 * summary inside one escaped `<pre>`:
 * - The text is the same as the first line block of the C06 tool result: the project-root line, the optional title,
 *   then one D11 `renderSummaryItem` line per item, unpaged (the browser has no `qa_next_page`).
 * - No script at all, and a CSP without `script-src` under `default-src 'none'`, so nothing can run even if an item
 *   carried markup. Every character of the text is HTML-escaped (`<script>` in an item comes out as text).
 * - Every string goes through the D10 redactor one value at a time (project line, title, item name and detail), as the
 *   presenter does, so the text equals the tool's and secrets are masked (REQ-006 c6).
 * - C08 {@link LoopbackGuard} on the controller: a foreign Host or Origin gets a bare 403 (REQ-006 c4).
 * - A refusal or fault while computing a view is a page naming the code and the redacted message (never a stack, never
 *   a 500). An unknown view is 404.
 * - Triage reuses the latest triage instead of reading on every load (TL sess-qa-studio-329: the session store keeps
 *   at most 20 triage snapshots, so refreshes must not evict an engineer's active triage). `/text/triage` shows
 *   `latest('triage')`: the latest `qa_triage` ok result of this process or the latest read of this page. Only when
 *   there is none (or with `?refresh=1`) does it call `triage()`, which reads once and stores ONE snapshot; a result
 *   carrying `readAt` is then `record`ed, so later loads reuse it. The page shows `Read at <read_at>`.
 * - Triage never blocks the page: when `triage()` has not answered within `triageBudgetMs` (default
 *   {@link TRIAGE_TEXT_BUDGET_MS}), the page says {@link TRIAGE_STILL_RUNNING} instead of waiting; the read is still
 *   recorded when it ends, so the next load shows it without reading again.
 *
 * Wiring (TASK-080, serve app): provide {@link TEXT_VIEWS_DEPS} with a {@link TextViewsDeps}:
 * - `redactor`: the one process-wide D10 redactor (the presenter's).
 * - `projectLine()`: `projectRootLine(project)` from src/mcp/result-presenter.ts for the root of this `serve` process
 *   (the same `ProjectRoot` the presenter was built with), so the first line equals the tool's.
 * - `coverage()`: recomputed from disk on every call: open the project context, run A07 `CoverageService` (e.g.
 *   `createCoverageService` from src/mcp/coverage.tools.ts), and return `{ title, items }` where `items` are
 *   `coverageSummaryItems(answer, redactor)` from src/cli/coverage.ts (prefixed by the `CONFIG_INVALID` item when the
 *   config is invalid), i.e. the same `ToolOutput.title`/`items` the `qa_coverage` tool hands to the presenter. May
 *   throw `QaRefusal`/`QaFault`; the page names the code.
 * - `triage()`: one read from disk: open the project context and read the configured results locations through A06
 *   `TriageService.read` (`createTriageServices` from src/mcp/triage.tools.ts, with a short budget), and return the
 *   `qa_triage` `ToolOutput.title`/`items` plus `readAt` (the snapshot's `read_at`). With no results location
 *   configured those items carry the `results_note`; a `status: running` answer returns
 *   `{ title: TRIAGE_STILL_RUNNING, items: [] }` (no `readAt`, so it is not recorded). Called only when no triage is
 *   recorded yet or on `?refresh=1`; concurrent loads should share one in-flight read.
 * - `triageBudgetMs` (optional): how long the page waits for `triage()`.
 * - `latest(view)`: the latest `{ title, items }` a tool of THIS process produced for the view, or null. Record it
 *   with one {@link LatestTextViews} instance: wrap the app-wide `ResultPresenter.run` (or the tool deps) so that a
 *   successful (`ok`) `ToolOutput` of `qa_review_testability` is recorded as `testability`, one of
 *   `qa_propose_cases` / `qa_edit_proposed_case` / `qa_approve_case` as `cases`, and a done `qa_triage` as `triage`
 *   (with `readAt` = `data.read_at`); refusals, faults and running answers are not recorded. Then
 *   `latest: (view) => latestViews.latest(view)` and `record: (view, s) => latestViews.record(view, s)`.
 */
import { Controller, Get, Header, Inject, NotFoundException, Param, Query, UseGuards } from '@nestjs/common';

import { QaFault, QaRefusal } from '../domain/errors.ts';
import type { Redactor } from '../domain/redaction.ts';
import { renderSummaryItem, type SummaryItem } from '../domain/text-summary.ts';
import { LoopbackGuard } from './loopback.guard.ts';

export const TEXT_VIEWS = ['testability', 'cases', 'coverage', 'triage'] as const;
export type TextView = (typeof TEXT_VIEWS)[number];

/**
 * The views whose content is the latest result of this process: testability and cases only ever; triage until a
 * read from disk is needed (none recorded yet, or `?refresh=1`).
 */
export type LatestTextView = 'testability' | 'cases' | 'triage';

/** What a view shows: the tool's `ToolOutput.title` and `items` (src/mcp/result-presenter.ts). */
export interface TextViewSummary {
	readonly title?: string;
	readonly items: readonly SummaryItem[];
	/** Triage only: when the shown snapshot was read (`read_at`, ISO 8601). */
	readonly readAt?: string;
}

export interface TextViewsDeps {
	/** The one process-wide D10 redactor. */
	readonly redactor: Redactor;
	/** The project-root line of every tool result (`projectRootLine`), for the root of this process. */
	projectLine(): Promise<string>;
	/** The coverage summary, recomputed from disk on every call (same items as `qa_coverage` and the CLI). */
	coverage(): Promise<TextViewSummary>;
	/**
	 * One read of the configured results locations from disk (as `qa_triage`; stores one triage snapshot), with
	 * `readAt`. Called only when no triage is recorded yet or on `?refresh=1`.
	 */
	triage(): Promise<TextViewSummary>;
	/** How long the page waits for {@link triage}; default {@link TRIAGE_TEXT_BUDGET_MS}. */
	readonly triageBudgetMs?: number;
	/** The latest summary a tool of this process produced for the view, or null when none ran yet. */
	latest(view: LatestTextView): TextViewSummary | null;
	/** Records a summary as the latest of the view (the triage page records each read that carries `readAt`). */
	record(view: LatestTextView, summary: TextViewSummary): void;
}

export const TEXT_VIEWS_DEPS = Symbol('TEXT_VIEWS_DEPS');

/** No script source is allowed anywhere: everything falls back to `default-src 'none'`. */
export const TEXT_VIEW_CSP = "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";

const NOTHING_YET: Record<Exclude<LatestTextView, 'triage'>, string> = {
	testability:
		'No testability review in this process yet. Run qa_review_testability from an MCP host connected to this server.',
	cases: 'No cases result in this process yet. Run qa_propose_cases from an MCP host connected to this server.',
};

/** What `/text/triage` says when the read has not finished within its budget. */
export const TRIAGE_STILL_RUNNING =
	'Triage still running; use the Triage view (qa_triage from an MCP host) or reload this page later.';

/** The `Read at` line's second half: how to read the results again. */
export const TRIAGE_REFRESH_HINT =
	'reload /text/triage?refresh=1 to read the results again, or use the Triage view (qa_triage).';

/** Default wait of `/text/triage` for the triage read, in ms. */
export const TRIAGE_TEXT_BUDGET_MS = 3000;

/** Resolves with the value, or with `fallback` once `ms` passed; never leaves a timer behind. */
async function withinBudget<T>(work: Promise<T>, ms: number, fallback: T): Promise<T> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const late = new Promise<T>((resolve) => {
		timer = setTimeout(() => resolve(fallback), ms);
	});
	try {
		return await Promise.race([work, late]);
	} finally {
		clearTimeout(timer);
	}
}

/** Keeps the latest summary per view, recorded by the serve app (see the file header). */
export class LatestTextViews {
	private readonly views = new Map<LatestTextView, TextViewSummary>();

	record(view: LatestTextView, summary: TextViewSummary): void {
		const items = summary.items.map((item) => ({ ...item }));
		this.views.set(view, {
			...(summary.title === undefined ? {} : { title: summary.title }),
			items,
			...(summary.readAt === undefined ? {} : { readAt: summary.readAt }),
		});
	}

	latest(view: LatestTextView): TextViewSummary | null {
		return this.views.get(view) ?? null;
	}
}

const ESCAPES: Readonly<Record<string, string>> = {
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;',
	'"': '&quot;',
	"'": '&#39;',
};

export function escapeHtml(text: string): string {
	return text.replace(/[&<>"']/g, (ch) => ESCAPES[ch] as string);
}

/** The whole page: escaped title and `<pre>`, no script, no external resource. */
export function textViewHtml(view: TextView, text: string): string {
	return [
		'<!doctype html>',
		'<html lang="en">',
		'<head>',
		'<meta charset="utf-8">',
		`<title>QA Studio: ${escapeHtml(view)}</title>`,
		'</head>',
		'<body>',
		`<pre>${escapeHtml(text)}</pre>`,
		'</body>',
		'</html>',
		'',
	].join('\n');
}

const isTextView = (value: string): value is TextView => (TEXT_VIEWS as readonly string[]).includes(value);

@Controller('text')
@UseGuards(LoopbackGuard)
export class TextViewsController {
	constructor(@Inject(TEXT_VIEWS_DEPS) private readonly deps: TextViewsDeps) {}

	@Get(':view')
	@Header('Content-Type', 'text/html; charset=utf-8')
	@Header('Content-Security-Policy', TEXT_VIEW_CSP)
	@Header('X-Content-Type-Options', 'nosniff')
	@Header('Referrer-Policy', 'no-referrer')
	@Header('Cache-Control', 'no-store')
	async view(@Param('view') view: string, @Query('refresh') refresh?: unknown): Promise<string> {
		if (!isTextView(view)) throw new NotFoundException();
		return textViewHtml(view, await this.text(view, { refresh: refresh === '1' }));
	}

	/**
	 * The view's text: project line, then the title, the `Read at` line (triage) and the items (or a fixed line), each
	 * value redacted. `refresh` (triage only) reads from disk even when a triage is recorded.
	 */
	async text(view: TextView, options: { readonly refresh?: boolean } = {}): Promise<string> {
		const { redactor } = this.deps;
		const lines = [redactor.redact(await this.deps.projectLine())];
		const summary = await this.summary(view, options.refresh === true);
		if (summary.title !== undefined && summary.title !== '') lines.push(redactor.redact(summary.title));
		if (summary.readAt !== undefined) {
			lines.push(redactor.redact(`Read at ${summary.readAt}; ${TRIAGE_REFRESH_HINT}`));
		}
		const items = redactor.redactValue(summary.items.map((item) => ({ ...item })));
		lines.push(...items.map(renderSummaryItem));
		return lines.join('\n');
	}

	private async summary(view: TextView, refresh: boolean): Promise<TextViewSummary> {
		switch (view) {
			case 'triage': {
				const shown = refresh ? null : this.deps.latest('triage');
				if (shown !== null) return shown;
				try {
					const work = this.deps.triage();
					// Recorded even when it ends after the budget; a late failure must not become an unhandled rejection.
					work.then(
						(read) => {
							if (read.readAt !== undefined) this.deps.record('triage', read);
						},
						() => {},
					);
					const still: TextViewSummary = { title: TRIAGE_STILL_RUNNING, items: [] };
					return await withinBudget(work, this.deps.triageBudgetMs ?? TRIAGE_TEXT_BUDGET_MS, still);
				} catch (error) {
					return this.errorSummary(view, error);
				}
			}
			case 'coverage':
				try {
					return await this.deps.coverage();
				} catch (error) {
					return this.errorSummary(view, error);
				}
			default:
				return this.deps.latest(view) ?? { title: NOTHING_YET[view], items: [] };
		}
	}

	/** Same title wording as the presenter's refusal and fault results; never a stack. */
	private errorSummary(view: TextView, error: unknown): TextViewSummary {
		if (error instanceof QaRefusal || error instanceof QaFault) {
			const label = error instanceof QaRefusal ? 'Refused' : 'Error';
			return { title: `${label} (${error.code}): ${this.deps.redactor.redactEvidence(error.message)}`, items: [] };
		}
		return { title: `Error (INTERNAL): the ${view} view could not be computed.`, items: [] };
	}
}
