/**
 * `qa-studio serve` app (C08, TASK-080; design §3.4, §5.8; ADR-008; REQ-006 c3, c4, c7).
 *
 * One Nest HTTP process, listening on `127.0.0.1` only (default port {@link DEFAULT_SERVE_PORT}). A `--host` that is
 * not a loopback name (`127.0.0.1`, `localhost`, `::1`) is refused with `HOST_NOT_ALLOWED` before anything listens;
 * an accepted name still binds `127.0.0.1` (design §3.4: "bound only to 127.0.0.1"). Routes, all behind the C08
 * {@link LoopbackGuard} (foreign Host or Origin: bare 403):
 * - `/mcp`: Streamable HTTP over the SAME {@link AppModule} as stdio (`mcpHttpPath`), so URL-registered hosts share
 *   this process's reviews and proposals.
 * - `/`: the bridge host page `dist/ui/serve-host/index.html` (TASK-076), read once at start-up, with the CSP that
 *   `serveHostCspFor` computes from it and the built views (a rebuild needs a restart). When the page or a P2 view is
 *   not built, `/` is a script-free page naming the build command and linking every `/text/<view>`, never a 500.
 * - `/text/<view>`: {@link TextViewsController}, wired from the app-wide `QA_RUNTIME` as its file header says:
 *   testability and cases are the latest `ok` outputs of this process (recorded through `onToolOutput`), coverage is
 *   recomputed from disk with the same title and items as `qa_coverage`. Triage REUSES the latest triage (TL
 *   sess-qa-studio-329; the store keeps at most 20 triage snapshots): the latest done `qa_triage` output recorded
 *   through `onToolOutput`, or the latest read of the page. Only when none exists (or on `?refresh=1`) are the
 *   configured results locations read once through the `qa_triage` handler itself (same title and items; one
 *   snapshot), with a short read budget so a slow read answers "still running" instead of holding the page;
 *   concurrent loads share one in-flight read, and a `running` answer is polled by its `run_id` on the next load
 *   instead of starting another read.
 *
 * Logs go to stderr through the structured logger (or the given sink); nothing is written to stdout.
 */
import { readFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';

import { Controller, type DynamicModule, Get, Inject, Module, type Provider, Res, UseGuards } from '@nestjs/common';
import { ModuleRef, NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';

import { serveHostCspFor } from '../../ui/serve-host/csp.ts';
import { AppModule, QA_RUNTIME, type QaRuntime } from '../app.module.ts';
import type { CoverageAnswer } from '../application/coverage.service.ts';
import { PROJECT_CONFIG_PATH } from '../application/project-config.schema.ts';
import { coverageSummaryItems } from '../cli/coverage.ts';
import { createLogger, type LogSink } from '../common/logger.ts';
import { QaRefusal } from '../domain/errors.ts';
import { createRedactor } from '../domain/redaction.ts';
import type { SummaryItem } from '../domain/text-summary.ts';
import { DEFAULT_SERVER_BIN_PATH, kitCheckoutOf } from '../main.ts';
import { createCoverageService } from '../mcp/coverage.tools.ts';
import { defaultViewDistDir, QA_STUDIO_VIEWS, VIEW_DIST_DIR } from '../mcp/mcp-app.util.ts';
import type { PresentedResult, ResultPresenter, ToolOutput } from '../mcp/result-presenter.ts';
import { projectRootLine } from '../mcp/result-presenter.ts';
import { createTriageServices, type TriageToolDeps, TriageTools } from '../mcp/triage.tools.ts';
import { LoopbackGuard } from './loopback.guard.ts';
import {
	escapeHtml,
	type LatestTextView,
	LatestTextViews,
	TEXT_VIEW_CSP,
	TEXT_VIEWS,
	TEXT_VIEWS_DEPS,
	type TextViewSummary,
	TextViewsController,
	type TextViewsDeps,
	TRIAGE_STILL_RUNNING,
} from './text-views.controller.ts';

/** Default port (ADR-008: next to the kit's 3010–3012). */
export const DEFAULT_SERVE_PORT = 3013;

/** The only address `serve` listens on. */
export const SERVE_LISTEN_ADDRESS = '127.0.0.1';

/** `--host` values accepted (each still binds {@link SERVE_LISTEN_ADDRESS}). */
export const LOOPBACK_SERVE_HOSTS: readonly string[] = ['127.0.0.1', 'localhost', '::1'];

/** The build command named when the views are not built. */
export const SERVE_BUILD_COMMAND = 'pnpm -C tools/qa-studio build';

export interface ServeOptions {
	/** `--host`; only a loopback name is accepted. Default `127.0.0.1`. */
	readonly host?: string;
	/** `--port`; default {@link DEFAULT_SERVE_PORT}. `0` picks a free port. */
	readonly port?: number;
	/** The kit checkout (root when `QA_STUDIO_PROJECT_ROOT` is unset). Default: derived from {@link binPath}. */
	readonly kitCheckout?: string;
	/** The bin entry that started `serve`; the kit checkout is derived from it when `kitCheckout` is unset. */
	readonly binPath?: string;
	readonly env?: Readonly<Record<string, string | undefined>>;
	readonly cwd?: string;
	/** Log sink; defaults to stderr. */
	readonly logSink?: LogSink;
	/** Folder holding the built views; default this package's `dist/ui`. */
	readonly distUiDir?: string;
}

export interface ServeHandle {
	/** The listening URL, e.g. `http://127.0.0.1:3013/`. */
	readonly url: string;
	/** Stops the listener and closes the app. */
	close(): Promise<void>;
}

/** Refuses a non-loopback `--host` (REQ-006 c4), with text the CLI can print as is. */
export function assertLoopbackHost(host: string): void {
	if (LOOPBACK_SERVE_HOSTS.includes(host.trim().toLowerCase())) return;
	throw new QaRefusal(
		'HOST_NOT_ALLOWED',
		`--host ${host} is refused: qa-studio serve listens on loopback only (${SERVE_LISTEN_ADDRESS}). ` +
			`Use ${LOOPBACK_SERVE_HOSTS.join(', ')}, or omit --host.`,
		[{ kind: 'host', name: host, detail: 'not a loopback name' }],
	);
}

/** What `/` serves: the built host page with its CSP, or the not-built page naming the missing files. */
export type HostPage =
	| { readonly built: true; readonly html: string; readonly csp: string }
	| { readonly built: false; readonly missing: readonly string[] };

const SERVE_HOST_PAGE = Symbol('SERVE_HOST_PAGE');

const HOST_PAGE_FILE = join('serve-host', 'index.html');
/** P3 view: hashed when built, not required. */
const OPTIONAL_VIEWS = ['triage'];

const readBuilt = async (path: string): Promise<string | undefined> => {
	try {
		const text = await readFile(path, 'utf-8');
		return text.trim() === '' ? undefined : text;
	} catch {
		return undefined;
	}
};

/** Reads the host page and the views once and computes the CSP (ui/serve-host/csp.ts). */
export async function loadHostPage(distUiDir: string): Promise<HostPage> {
	const missing: string[] = [];
	const host = await readBuilt(join(distUiDir, HOST_PAGE_FILE));
	if (host === undefined) missing.push(`${VIEW_DIST_DIR}/serve-host/index.html`);
	const views: string[] = [];
	for (const view of QA_STUDIO_VIEWS) {
		const html = await readBuilt(join(distUiDir, `${view}.html`));
		if (html === undefined) missing.push(`${VIEW_DIST_DIR}/${view}.html`);
		else views.push(html);
	}
	for (const view of OPTIONAL_VIEWS) {
		const html = await readBuilt(join(distUiDir, `${view}.html`));
		if (html !== undefined) views.push(html);
	}
	if (host === undefined || missing.length > 0) return { built: false, missing };
	return { built: true, html: host, csp: await serveHostCspFor([host, ...views]) };
}

/** The script-free page `/` answers when the views are not built: the build command and the `/text` links. */
export function notBuiltHtml(missing: readonly string[]): string {
	const links = TEXT_VIEWS.map(
		(view) => `<li><a href="/text/${view}" data-testid="serve-text-link-${view}">/text/${view}</a></li>`,
	);
	return [
		'<!doctype html>',
		'<html lang="en">',
		'<head>',
		'<meta charset="utf-8">',
		'<title>QA Studio: views not built</title>',
		'</head>',
		'<body>',
		'<h1>QA Studio views are not built</h1>',
		`<p data-testid="serve-not-built">Missing: ${missing.map(escapeHtml).join(', ')}. Run <code>${SERVE_BUILD_COMMAND}</code>, then restart <code>qa-studio serve</code>.</p>`,
		'<p>The text views work without the build:</p>',
		`<ul>${links.join('')}</ul>`,
		'</body>',
		'</html>',
		'',
	].join('\n');
}

/** The response members `/` uses (Express fits). */
interface HeaderSink {
	setHeader(name: string, value: string): unknown;
}

@Controller()
@UseGuards(LoopbackGuard)
export class ServeHostController {
	constructor(@Inject(SERVE_HOST_PAGE) private readonly page: HostPage) {}

	@Get()
	index(@Res({ passthrough: true }) res: HeaderSink): string {
		res.setHeader('Content-Type', 'text/html; charset=utf-8');
		res.setHeader('X-Content-Type-Options', 'nosniff');
		res.setHeader('Referrer-Policy', 'no-referrer');
		res.setHeader('Cache-Control', 'no-store');
		if (!this.page.built) {
			res.setHeader('Content-Security-Policy', TEXT_VIEW_CSP);
			return notBuiltHtml(this.page.missing);
		}
		res.setHeader('Content-Security-Policy', this.page.csp);
		return this.page.html;
	}
}

/** Which `/text` view a tool's `ok` output feeds. */
const LATEST_VIEW_OF_TOOL: Readonly<Record<string, LatestTextView>> = {
	qa_review_testability: 'testability',
	qa_propose_cases: 'cases',
	qa_edit_proposed_case: 'cases',
	qa_approve_case: 'cases',
	qa_triage: 'triage',
};

/** The `read_at` of a done `qa_triage` output (`data` is the triage answer), else undefined. */
const readAtOf = (output: ToolOutput): string | undefined => {
	const readAt = output.status === 'running' ? undefined : output.data?.read_at;
	return typeof readAt === 'string' ? readAt : undefined;
};

/** The `/text` summary of a tool output: its title and items, plus `readAt` when it carries one. */
const summaryOf = (output: ToolOutput): TextViewSummary => {
	const readAt = readAtOf(output);
	return {
		...(output.title === undefined ? {} : { title: output.title }),
		items: output.items,
		...(readAt === undefined ? {} : { readAt }),
	};
};

/** Records an `ok` output in the latest `/text` views when its tool feeds one (triage: only a done answer). */
export function recordToolOutput(latest: LatestTextViews, tool: string, output: ToolOutput): void {
	const view = LATEST_VIEW_OF_TOOL[tool];
	if (view === undefined) return;
	if (view === 'triage' && readAtOf(output) === undefined) return;
	latest.record(view, summaryOf(output));
}

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Same title as `qa_coverage` without a filter (src/mcp/coverage.tools.ts keeps its own private). */
const coverageTitle = (answer: CoverageAnswer): string => {
	const c = answer.counts;
	return `Coverage: ${plural(c.approved, 'case')}, ${plural(c.gaps, 'gap')}, ${plural(c.orphans, 'orphan')}, ${plural(c.invalidFiles, 'invalid file')}.`;
};

/** The coverage view, recomputed from disk: the `qa_coverage` title and items (CONFIG_INVALID item first). */
async function coverageView(rt: QaRuntime): Promise<TextViewSummary> {
	const context = await rt.openContext();
	const answer = await createCoverageService(rt.fsOf(context), context, rt.redactor).compute(context, {});
	const items: SummaryItem[] = [];
	if (context.config.status === 'invalid' && context.config.keys.length > 0) {
		items.push({
			name: 'CONFIG_INVALID',
			detail: `${PROJECT_CONFIG_PATH} is invalid (${context.config.keys.join(', ')}); using detection.`,
		});
	}
	items.push(...coverageSummaryItems(answer, rt.redactor));
	return { title: coverageTitle(answer), items };
}

/** Budget of the triage read behind `/text/triage`, in ms (the tool's is 8 s); the page waits a little longer. */
export const TEXT_TRIAGE_READ_BUDGET_MS = 2000;

/** A triage read of `/text/triage`: the summary, and the `run_id` to poll when the read is still running. */
interface TriageRead {
	readonly summary: TextViewSummary;
	readonly runId?: string;
}

/**
 * One triage read for the page: `qa_triage` without arguments (the configured results locations; one snapshot), or
 * with the `run_id` of a read still running, run through {@link TriageTools} with a per-call presenter that only
 * captures the handler's `ToolOutput`, so the title and items are the tool's own (src/mcp/triage.tools.ts exports no
 * item builder). Handler errors propagate (the controller names the code). A `running` answer is the "still running"
 * line plus its `run_id`.
 */
async function triageView(deps: Omit<TriageToolDeps, 'presenter'>, runId?: string): Promise<TriageRead> {
	let output: ToolOutput | undefined;
	const presenter = {
		run: async (_tool: string, handler: () => ToolOutput | Promise<ToolOutput>): Promise<PresentedResult> => {
			output = await handler();
			return undefined as unknown as PresentedResult;
		},
	} as unknown as ResultPresenter;
	await new TriageTools({ ...deps, presenter }).triage(runId === undefined ? {} : { run_id: runId });
	const done = output as ToolOutput | undefined;
	if (done === undefined || done.status === 'running') {
		const running = done?.data?.run_id;
		return {
			summary: { title: TRIAGE_STILL_RUNNING, items: [] },
			...(typeof running === 'string' ? { runId: running } : {}),
		};
	}
	return { summary: summaryOf(done) };
}

/** `qa_triage` deps for `/text/triage` only: the app-wide session store, its own job runner and a short budget. */
function textTriageDeps(
	rt: QaRuntime,
	env: Readonly<Record<string, string | undefined>>,
): Omit<TriageToolDeps, 'presenter'> {
	return {
		openContext: rt.openContext,
		...createTriageServices({ sessions: rt.sessions, env, budgetMs: TEXT_TRIAGE_READ_BUDGET_MS }),
	};
}

/** `TEXT_VIEWS_DEPS` over the app-wide runtime (not exported by AppModule, so it is looked up across modules). */
function textViewsDeps(
	moduleRef: ModuleRef,
	latest: LatestTextViews,
	env: Readonly<Record<string, string | undefined>>,
): TextViewsDeps {
	const runtime = (): QaRuntime => moduleRef.get<QaRuntime>(QA_RUNTIME, { strict: false });
	let triage: Omit<TriageToolDeps, 'presenter'> | undefined;
	/** The read in flight (shared by concurrent loads) and the run of a read that answered `running`. */
	let reading: Promise<TextViewSummary> | undefined;
	let pendingRun: string | undefined;
	const readTriage = async (): Promise<TextViewSummary> => {
		triage ??= textTriageDeps(runtime(), env);
		const runId = pendingRun;
		pendingRun = undefined;
		const read = await triageView(triage, runId);
		pendingRun = read.runId;
		return read.summary;
	};
	return {
		get redactor() {
			return runtime().redactor;
		},
		projectLine: async () => projectRootLine(runtime().project),
		coverage: () => coverageView(runtime()),
		triage: () => {
			reading ??= readTriage().finally(() => {
				reading = undefined;
			});
			return reading;
		},
		latest: (view) => latest.latest(view),
		record: (view, summary) => latest.record(view, summary),
	};
}

interface ServeModuleOptions {
	readonly appModule: DynamicModule;
	readonly hostPage: HostPage;
	readonly latest: LatestTextViews;
	/** The process environment (D10 secret values, GitHub token of the triage read). */
	readonly env: Readonly<Record<string, string | undefined>>;
}

/** The Nest module class of `serve`; {@link serveModule} gives its routes and providers. */
@Module({})
export class ServeModule {}

/** `serve`: the AppModule (with `/mcp`) plus the `/` and `/text` controllers. */
export function serveModule(options: ServeModuleOptions): DynamicModule {
	const providers: Provider[] = [
		{ provide: SERVE_HOST_PAGE, useValue: options.hostPage },
		{
			provide: TEXT_VIEWS_DEPS,
			inject: [ModuleRef],
			useFactory: (moduleRef: ModuleRef) => textViewsDeps(moduleRef, options.latest, options.env),
		},
	];
	return {
		module: ServeModule,
		imports: [options.appModule],
		controllers: [ServeHostController, TextViewsController],
		providers,
	};
}

/** Starts `serve` on `127.0.0.1` and resolves with its URL once it listens (TASK-084 calls it from the CLI). */
export async function startServe(options: ServeOptions): Promise<ServeHandle> {
	const host = options.host ?? SERVE_LISTEN_ADDRESS;
	assertLoopbackHost(host);
	const port = options.port ?? DEFAULT_SERVE_PORT;
	const env = options.env ?? process.env;
	const distUiDir = options.distUiDir ?? defaultViewDistDir();
	const logger = createLogger({
		redactor: createRedactor({ env }),
		...(options.logSink === undefined ? {} : { sink: options.logSink }),
	});

	const latest = new LatestTextViews();
	const appModule = AppModule.forRoot({
		kitCheckout: options.kitCheckout ?? kitCheckoutOf(options.binPath ?? DEFAULT_SERVER_BIN_PATH),
		env,
		...(options.cwd === undefined ? {} : { cwd: options.cwd }),
		...(options.logSink === undefined ? {} : { logSink: options.logSink }),
		...(options.distUiDir === undefined ? {} : { distUiDir: options.distUiDir }),
		mcpHttpPath: '/mcp',
		onToolOutput: (tool, output) => recordToolOutput(latest, tool, output),
	});
	const hostPage = await loadHostPage(distUiDir);
	if (!hostPage.built) {
		logger.warn(`Views not built (${hostPage.missing.join(', ')}); run ${SERVE_BUILD_COMMAND}. /text works.`, 'Serve');
	}

	const app = await NestFactory.create<NestExpressApplication>(serveModule({ appModule, hostPage, latest, env }), {
		logger,
		forceCloseConnections: true,
	});
	// Texts up to 200 KiB (testability, cases) exceed Express' 100 KB default.
	app.useBodyParser('json', { limit: '4mb' });
	app.useGlobalGuards(new LoopbackGuard());
	try {
		await app.listen(port, SERVE_LISTEN_ADDRESS);
	} catch (error) {
		await app.close();
		throw error;
	}
	const address = app.getHttpServer().address() as AddressInfo;
	const url = `http://${SERVE_LISTEN_ADDRESS}:${address.port}/`;
	logger.log(`qa-studio serve listening on ${url} (loopback only): / views, /mcp, /text/<view>`, 'Serve');
	return { url, close: () => app.close() };
}
