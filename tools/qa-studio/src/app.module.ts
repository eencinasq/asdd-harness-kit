/**
 * QA Studio MCP server composition (TASK-077; design §2, §3.2, §3.3; ADR-007; REQ-006 c5, REQ-007 c3).
 *
 * Registers the P2 and P3 tools (the 13 of design §6; TASK-103), the prompts and the `ui://` view resources with `@nestjs/mcp` (pattern re-implemented from
 * tools/spec-drift/src/app.module.ts; nothing imported from it, ADR-001) and provides every tool's deps token by
 * factory over ONE session store, ONE result presenter, ONE redactor and the stderr structured logger.
 *
 * P3 (TASK-103): `createAutomationServices` is called ONCE per runtime (its `ChangeResolutionService` double-resolve
 * guard is per instance; its writer is built WITH the write allowlist), and `createTriageServices` gets ONE
 * {@link JobRunner} per runtime. The stderr logger is passed as the design §8 `EventLog` (`events`) wherever a factory
 * accepts it.
 *
 * Project root (ADR-007, server mode): `QA_STUDIO_PROJECT_ROOT`, else the kit checkout. It is resolved once at boot for
 * the presenter's first line, and again by `openContext()` on every call (with `NodeProjectFs`), so edits to
 * `qa/qa-studio.yaml` are seen. An invalid root never stops the server: it boots, and every tool returns the
 * `PROJECT_ROOT_INVALID` fault per call, so the host can show it.
 *
 * Transport: stdio only by default (`path: false`). `qa-studio serve` (TASK-080; design §3.4, ADR-008) passes
 * `mcpHttpPath` to serve the SAME module as Streamable HTTP at that path, behind the C08 {@link LoopbackGuard} and the
 * SDK's loopback Host check, in one loopback process. For the `/text` views (`TEXT_VIEWS_DEPS`) serve reads the app-wide
 * runtime through `QA_RUNTIME` (presenter, redactor, `project` for `projectRootLine`, `openContext`/`fsOf`) and passes
 * `onToolOutput` to record each `ok` output in its `LatestTextViews` (testability: `qa_review_testability`; cases:
 * `qa_propose_cases`, `qa_edit_proposed_case`, `qa_approve_case`).
 */
import { stat } from 'node:fs/promises';

import { ProtocolError, ProtocolErrorCode } from '@modelcontextprotocol/server';
import {
	type CallHandler,
	type DynamicModule,
	type ExecutionContext,
	HttpException,
	Inject,
	Injectable,
	Module,
	type NestInterceptor,
	type Provider,
	UseGuards,
} from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { McpExecutionContext, McpModule } from '@nestjs/mcp';
import { catchError, type Observable, throwError } from 'rxjs';

import { NodeProjectFs } from './adapters/node-project-fs.ts';
import { parseYaml } from './adapters/yaml-codec.ts';
import { JobRunner } from './application/job-runner.ts';
import { openProjectContext, type ProjectContext } from './application/project-context.ts';
import { type ProjectRoot, type ProjectRootProbe, resolveProjectRoot } from './application/project-root.ts';
import { SessionStore } from './application/session-store.ts';
import { TestabilityReviewService } from './application/testability-review.service.ts';
import type { TriageSnapshot } from './application/triage.service.ts';
import { createLogger, type LogSink, type StructuredLogger } from './common/logger.ts';
import { QaFault } from './domain/errors.ts';
import { createRedactor, type Redactor } from './domain/redaction.ts';
import {
	AUTOMATION_TOOL_DEPS,
	type AutomationToolDeps,
	AutomationTools,
	createAutomationServices,
} from './mcp/automation.tools.ts';
import { CASES_TOOL_DEPS, type CasesToolDeps, CasesTools, createCaseServices } from './mcp/cases.tools.ts';
import {
	COVERAGE_TOOL_DEPS,
	type CoverageToolDeps,
	CoverageTools,
	createCoverageService,
} from './mcp/coverage.tools.ts';
import { PAGING_TOOL_DEPS, type PagingToolDeps, PagingTools } from './mcp/paging.tools.ts';
import {
	harnessRequirementsService,
	PROJECT_TOOL_DEPS,
	type ProjectToolDeps,
	ProjectTools,
} from './mcp/project.tools.ts';
import { QaPrompts } from './mcp/qa.prompts.ts';
import {
	type PresentedResult,
	ResultPresenter,
	type ResultPresenterDeps,
	type ToolOutput,
} from './mcp/result-presenter.ts';
import { TESTABILITY_TOOL_DEPS, type TestabilityToolDeps, TestabilityTools } from './mcp/testability.tools.ts';
import { createTriageServices, TRIAGE_TOOL_DEPS, type TriageToolDeps, TriageTools } from './mcp/triage.tools.ts';
import { VIEW_RESOURCES_DEPS, ViewResources, type ViewResourcesDeps } from './mcp/views.resources.ts';
import type { ProjectFs } from './ports/index.ts';
import { LoopbackGuard } from './serve/loopback.guard.ts';

export const QA_STUDIO_NAME = 'qa-studio';
export const QA_STUDIO_VERSION = '0.1.0';

/**
 * What the model is told (design §3.2, S2 fallback): each prompt's behavior as the tool sequence that delivers it, so a
 * host that does not offer prompts as slash commands still reaches every behavior through the tools.
 */
export const SERVER_INSTRUCTIONS = [
	'QA Studio: testability review, test case proposals and coverage for the project named in the first line of every result. Every prompt is a tool sequence; call the tools directly when prompts are not offered.',
	'Testability (prompt qa-review): qa_review_testability {text} returns the criterion keys and the verdict scale; judge each criterion, then qa_review_testability {text, verdicts}; on a refusal, fix the named criteria and resubmit.',
	'Test cases (prompt qa-cases): qa_propose_cases {text, requirement_ref?}; if it answers needs_requirement_ref, ask the engineer and never invent one; then qa_propose_cases {text, requirement_ref, cases}; the engineer edits (qa_edit_proposed_case) and approves in the view or tells you, then qa_approve_case.',
	'Automation (prompt qa-automate): qa_automate {case_id, generator?} returns, for a web case, a generation brief for Playwright MCP when generator is omitted or is generator playwright-mcp (the default), or a Playwright Test Agents directive with generator test-agents (explicit option, not verified by the P0 spike); the host generates the test (QA Studio never runs tests), writes it only under $TMPDIR/qa-studio/<change-key>/, submits it with qa_submit_change {purpose: automate, case_id, files}, and after the engineer decides calls qa_resolve_change {change_id, decision: accept|reject}; nothing is written before accept.',
	'Triage (prompt qa-triage): qa_triage {source?} reads local results or a GitHub Actions run; while status is running, poll qa_triage {run_id}; optionally qa_triage {triage_id, labels}; then qa_triage_action {triage_id, group_id, action: fix_test|report_bug|mark_flaky, healer?}; fix_test on a web test returns a healing brief for Playwright MCP when healer is omitted or is healer playwright-mcp (the default), or a Playwright Test Agents healer directive with healer test-agents (explicit option, not verified by the P0 spike); fixes and flaky marks are reviewable changes resolved with qa_submit_change and qa_resolve_change.',
	'Coverage: qa_coverage {requirement_ref?}. Project and config: qa_project. Requirements from the optional requirements adapter: qa_requirements.',
	'Long results are paged: follow the "Next page" footer with qa_next_page {result_id, page}.',
	'Refusals are normal results naming what to fix; faults (isError) carry a code such as PROJECT_ROOT_INVALID.',
].join(' ');

export interface AppModuleOptions {
	/** The kit checkout (derived from the bin location): the root when `QA_STUDIO_PROJECT_ROOT` is unset (REQ-007 c8). */
	readonly kitCheckout: string;
	/** The process environment. Defaults to `process.env`. */
	readonly env?: Readonly<Record<string, string | undefined>>;
	/** The working directory. Defaults to `process.cwd()`. */
	readonly cwd?: string;
	/** Where log lines go. Defaults to stderr; never stdout (stdout is the MCP stdio channel). */
	readonly logSink?: LogSink;
	/** Folder holding the built views. Defaults to this package's `dist/ui`. */
	readonly distUiDir?: string;
	/**
	 * Route of a Streamable HTTP endpoint serving this same module (e.g. `/mcp`, for `qa-studio serve`). Unset: stdio
	 * only, no HTTP route.
	 */
	readonly mcpHttpPath?: string;
	/** Called with every `ok` tool output (not running, refused or faulted), e.g. to keep the latest `/text` views. */
	readonly onToolOutput?: (tool: string, output: ToolOutput) => void;
}

/** Loopback hostnames the HTTP endpoint accepts in `Host` (DNS-rebinding guard, REQ-006 c4). */
const LOOPBACK_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

/** The app-wide singletons and per-call openers every tool deps factory draws from. */
export interface QaRuntime {
	readonly sessions: SessionStore;
	readonly presenter: ResultPresenter;
	readonly redactor: Redactor;
	readonly logger: StructuredLogger;
	/** The root resolved at boot, or `undefined` with {@link rootFault} set. */
	readonly project: ProjectRoot | undefined;
	readonly rootFault: QaFault | undefined;
	/** Opens the project context for one call (root per ADR-007, config re-read). */
	readonly openContext: () => Promise<ProjectContext>;
	/** The project fs opened together with a context by {@link openContext}. */
	readonly fsOf: (context: ProjectContext) => ProjectFs;
}

export const QA_RUNTIME = Symbol('QA_RUNTIME');

const probe: ProjectRootProbe = {
	async isDirectory(absolutePath: string): Promise<boolean> {
		try {
			return (await stat(absolutePath)).isDirectory();
		} catch {
			return false;
		}
	},
};

const parseConfig = (text: string, source: string): unknown => parseYaml(text, { source });

const asFault = (error: unknown): QaFault =>
	error instanceof QaFault
		? error
		: new QaFault('PROJECT_ROOT_INVALID', `Project root could not be resolved: ${String(error)}`, []);

/** A02 for a server whose root is invalid: every call answers the boot-time `PROJECT_ROOT_INVALID` fault. */
class UnresolvedRootTestability extends TestabilityReviewService {
	constructor(
		sessions: SessionStore,
		private readonly fault: QaFault,
	) {
		super(sessions);
	}

	override extract(): never {
		throw this.fault;
	}

	override submit(): never {
		throw this.fault;
	}
}

/** The app-wide presenter, also handing each `ok` output to a hook. A throwing hook is logged, never the tool's fault. */
class ObservedResultPresenter extends ResultPresenter {
	constructor(
		deps: ResultPresenterDeps & { readonly logger: StructuredLogger },
		private readonly onOutput: (tool: string, output: ToolOutput) => void,
	) {
		super(deps);
		this.log = deps.logger;
	}

	private readonly log: StructuredLogger;

	override async run(tool: string, handler: () => ToolOutput | Promise<ToolOutput>): Promise<PresentedResult> {
		let output: ToolOutput | undefined;
		const result = await super.run(tool, async () => {
			output = await handler();
			return output;
		});
		if (output !== undefined && result.structuredContent.outcome === 'ok') {
			try {
				this.onOutput(tool, output);
			} catch (error) {
				this.log.error(`onToolOutput failed for ${tool}: ${String(error)}`, 'QaStudio');
			}
		}
		return result;
	}
}

async function createRuntime(options: AppModuleOptions): Promise<QaRuntime> {
	const env = options.env ?? process.env;
	const cwd = options.cwd ?? process.cwd();
	const redactor = createRedactor({ env });
	const logger = createLogger({ redactor, ...(options.logSink === undefined ? {} : { sink: options.logSink }) });
	const sessions = new SessionStore();
	const rootInput = { mode: 'server', env, cwd, probe, kitCheckout: options.kitCheckout } as const;

	let project: ProjectRoot | undefined;
	let rootFault: QaFault | undefined;
	try {
		project = await resolveProjectRoot(rootInput);
	} catch (error) {
		// Never crash at boot: the host shows this fault on every call instead.
		rootFault = asFault(error);
		logger.error(rootFault.message, 'QaStudio');
	}

	const opened = new WeakMap<ProjectContext, ProjectFs>();
	const openContext = async (): Promise<ProjectContext> => {
		let fs: ProjectFs | undefined;
		const context = await openProjectContext({
			rootInput,
			openFs: async (root) => {
				fs = await NodeProjectFs.open(root);
				return fs;
			},
			parseConfig,
		});
		if (fs !== undefined) opened.set(context, fs);
		return context;
	};
	const fsOf = (context: ProjectContext): ProjectFs => {
		const fs = opened.get(context);
		if (fs === undefined) throw new QaFault('INTERNAL', 'No project file system was opened for this context.', []);
		return fs;
	};

	const presenterDeps = { project, sessions, redactor, logger };
	const presenter =
		options.onToolOutput === undefined
			? new ResultPresenter(presenterDeps)
			: new ObservedResultPresenter(presenterDeps, options.onToolOutput);
	return { sessions, presenter, redactor, logger, project, rootFault, openContext, fsOf };
}

/**
 * `@nestjs/mcp` reports only HttpException and ProtocolError messages; anything else becomes "Internal server error".
 * A view resource that is not built throws a QaFault naming the build command, so it is rethrown as a ProtocolError
 * carrying the (redacted) message (pattern of spec-drift's McpErrorsInterceptor, re-implemented).
 */
@Injectable()
export class QaProtocolErrorsInterceptor implements NestInterceptor {
	constructor(@Inject(QA_RUNTIME) private readonly runtime: QaRuntime) {}

	intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
		if (context.getType<string>() !== 'mcp') return next.handle();
		const mcp = McpExecutionContext.create(context);
		return next.handle().pipe(
			catchError((error: unknown) => {
				if (error instanceof ProtocolError || error instanceof HttpException) return throwError(() => error);
				const message = this.runtime.redactor.redact(error instanceof Error ? error.message : String(error));
				this.runtime.logger.error(`${mcp.getKind() ?? 'call'} ${mcp.getName() ?? ''} failed: ${message}`, 'Mcp');
				return throwError(() => new ProtocolError(ProtocolErrorCode.InternalError, message));
			}),
		);
	}
}

function depsProviders(options: AppModuleOptions): Provider[] {
	const runtime = (provide: symbol, build: (rt: QaRuntime) => unknown): Provider => ({
		provide,
		inject: [QA_RUNTIME],
		useFactory: build,
	});
	return [
		{ provide: QA_RUNTIME, useFactory: () => createRuntime(options) },
		runtime(
			TESTABILITY_TOOL_DEPS,
			(rt): TestabilityToolDeps => ({
				presenter: rt.presenter,
				testability:
					rt.rootFault === undefined
						? new TestabilityReviewService(rt.sessions)
						: new UnresolvedRootTestability(rt.sessions, rt.rootFault),
			}),
		),
		runtime(
			CASES_TOOL_DEPS,
			(rt): CasesToolDeps => ({
				presenter: rt.presenter,
				openContext: rt.openContext,
				cases: createCaseServices({ sessions: rt.sessions, events: rt.logger }),
			}),
		),
		runtime(
			COVERAGE_TOOL_DEPS,
			(rt): CoverageToolDeps => ({
				presenter: rt.presenter,
				redactor: rt.redactor,
				openContext: rt.openContext,
				coverage: (context) => createCoverageService(rt.fsOf(context), context, rt.redactor),
			}),
		),
		runtime(
			PROJECT_TOOL_DEPS,
			(rt): ProjectToolDeps => ({
				presenter: rt.presenter,
				openContext: rt.openContext,
				requirements: harnessRequirementsService,
			}),
		),
		runtime(
			AUTOMATION_TOOL_DEPS,
			(rt): AutomationToolDeps => ({
				presenter: rt.presenter,
				openContext: rt.openContext,
				// ONE call per runtime: the double-resolve guard lives in the factory's shared ChangeResolutionService.
				...createAutomationServices({ sessions: rt.sessions, events: rt.logger }),
			}),
		),
		runtime(
			TRIAGE_TOOL_DEPS,
			(rt): TriageToolDeps => ({
				presenter: rt.presenter,
				openContext: rt.openContext,
				...createTriageServices({
					sessions: rt.sessions,
					env: options.env ?? process.env,
					jobs: new JobRunner<TriageSnapshot>(),
					events: rt.logger,
				}),
			}),
		),
		runtime(PAGING_TOOL_DEPS, (rt): PagingToolDeps => ({ presenter: rt.presenter })),
		{
			provide: VIEW_RESOURCES_DEPS,
			useValue: (options.distUiDir === undefined ? {} : { distUiDir: options.distUiDir }) satisfies ViewResourcesDeps,
		},
		{ provide: APP_INTERCEPTOR, useClass: QaProtocolErrorsInterceptor },
	];
}

@Module({})
export class AppModule {
	static forRoot(options: AppModuleOptions): DynamicModule {
		const server = { name: QA_STUDIO_NAME, version: QA_STUDIO_VERSION, instructions: SERVER_INSTRUCTIONS };
		const mcp =
			options.mcpHttpPath === undefined
				? // stdio only: no HTTP route.
					McpModule.forRoot({ ...server, path: false })
				: McpModule.forRoot({
						...server,
						path: options.mcpHttpPath,
						decorators: [UseGuards(LoopbackGuard)],
						http: { allowedHosts: LOOPBACK_HOSTS },
					});
		return {
			module: AppModule,
			imports: [mcp],
			providers: [
				...depsProviders(options),
				TestabilityTools,
				CasesTools,
				CoverageTools,
				ProjectTools,
				PagingTools,
				AutomationTools,
				TriageTools,
				ViewResources,
				QaPrompts,
			],
		};
	}
}
