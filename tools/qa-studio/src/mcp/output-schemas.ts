/**
 * Output schemas of the QA Studio tools (qa-studio-output-schema REQ-001..004): what each tool's `structuredContent`
 * looks like, declared as `outputSchema` on its `@Tool`.
 *
 * - {@link ResultEnvelope}: the keys the C06 result presenter writes on every result (`project`, `result_id`, `page`,
 *   `pages`, `outcome`) plus those it writes on some (`page_lists`, the refusal `code`, `message` and `named` items).
 *   A fault is `isError` and never validated, so `outcome` is never `fault` here.
 * - {@link withPayload}: the envelope plus a tool's view payload, every payload field optional: a refused result carries
 *   the envelope only, and a later page of a paged result carries a slice of each paged list (REQ-002).
 * - Loose objects everywhere (nested ones too), so a payload field added later never turns a result into an error
 *   (REQ-003). The fields follow the `data` each handler hands to the presenter.
 *
 * Schemas only: no tool behavior depends on this module (REQ-004).
 */
import * as z from 'zod';

/** A refusal's named item: a criterion key, field, path, origin, case id... */
const NamedItemOutput = z.looseObject({
	kind: z.string(),
	name: z.string(),
	detail: z.string().optional(),
});

/** The keys the C06 result presenter writes into every `structuredContent`. */
export const resultEnvelopeShape = {
	project: z
		.looseObject({ root: z.string(), source: z.string() })
		.nullable()
		.describe('The project root and where it came from (env, flag, cwd, ...); null when it was not resolved'),
	result_id: z.string().nullable().describe('Set when the result has more than one page: pass it to qa_next_page'),
	page: z.number().int().min(1).describe('1-based page of this structuredContent'),
	pages: z.number().int().min(1),
	outcome: z
		.enum(['ok', 'running', 'refused', 'empty'])
		.describe('refused / empty: a refusal (code, message, named); running: a started background read'),
	page_lists: z
		.record(z.string(), z.looseObject({ total: z.number().int() }))
		.optional()
		.describe('Full size of each paged list; a page carries only the elements its text names'),
	code: z.string().optional().describe('Refusal code, e.g. NO_CRITERIA or REQUIREMENT_REF_REQUIRED'),
	message: z.string().optional(),
	named: z.array(NamedItemOutput).optional().describe('The items a refusal names, to fix and resubmit'),
};

export const ResultEnvelope = z.looseObject(resultEnvelopeShape);

/** The envelope plus a tool's payload fields, each made optional (refused results and later pages carry only part). */
export function withPayload<T extends Record<string, z.ZodType>>(payload: T) {
	const optional = Object.fromEntries(Object.entries(payload).map(([key, schema]) => [key, schema.optional()])) as {
		[K in keyof T]: z.ZodOptional<T[K]>;
	};
	return z.looseObject({ ...resultEnvelopeShape, ...optional });
}

// ---- shared pieces ----

const CaseText = z.union([z.string(), z.array(z.string())]);

const Criterion = z.looseObject({ key: z.string(), text: z.string() });

const FlakyFlagOutput = z.looseObject({
	marked_at: z.string(),
	failure_group: z.string(),
	note: z.string().optional(),
});

const caseFields = {
	title: z.string(),
	requirement_ref: z.string(),
	kind: z.string().describe('positive | negative | boundary'),
	type: z.string().describe('web | API'),
	priority: z.string(),
	preconditions: CaseText,
	steps: z.array(z.string()),
	expected: CaseText,
	credentials: z.array(z.string()).optional().describe('Environment variable names only'),
};

const TestCaseOutput = z.looseObject({
	id: z.string().describe('TC-NNN'),
	...caseFields,
	status: z.string(),
	flaky: FlakyFlagOutput.optional(),
});

const ProposedCaseOutput = z.looseObject({
	key: z.string().describe('P-n'),
	status: z.literal('proposed'),
	...caseFields,
});

const CaseFileIssueOutput = z.looseObject({
	file: z.string(),
	field: z.string(),
	problem: z.string().describe('missing | invalid'),
	message: z.string(),
});

const InvalidCaseFileOutput = z.looseObject({ file: z.string(), errors: z.array(CaseFileIssueOutput) });

const UnreadableFileOutput = z.looseObject({ path: z.string(), reason: z.string() });

const ChangeFileOutput = z.looseObject({
	path: z.string(),
	action: z.string().describe('create | modify'),
	diff: z.string().describe('Unified diff against the current file'),
});

const HostWarningOutput = z.looseObject({
	path: z.string(),
	line: z.number(),
	reason: z.string().describe('unreviewed_host or the kind of runtime-built URL'),
	expression: z.string(),
	message: z.string(),
});

const AllowlistViewOutput = z.looseObject({
	origins: z.array(z.string()),
	entries: z.array(z.looseObject({ origin: z.string(), source: z.string(), reviewed: z.boolean() })),
	unreviewed: z.array(z.string()).describe('Effective, but not reviewed yet'),
});

const StagingRuleOutput = z.looseObject({ folder: z.string(), text: z.string() });

const EvidenceOutput = z.looseObject({
	message: z.string().describe('Masked first line of the error, at most 1,000 characters'),
	trace_frame: z.string().optional(),
	failing_check: z.string().optional(),
	attachments: z.array(z.looseObject({ name: z.string(), type: z.string().optional(), path: z.string().optional() })),
});

// ---- qa_review_testability ----

/** `qa_review_testability`: the criteria stage (criteria, scale) or the review stage (review rows, counts). */
export const QaReviewTestabilityOutput = withPayload({
	stage: z.enum(['criteria', 'review']),
	criteria: z.array(Criterion),
	scale: z.array(z.string()).describe('The verdict scale to judge each criterion with'),
	rewrite_required_for: z.array(z.string()).describe('Verdicts that need a reason and a rewrite for the PO'),
	review_id: z.string(),
	review: z.array(
		z.looseObject({
			key: z.string(),
			text: z.string(),
			verdict: z.string(),
			reason: z.string().optional(),
			reason_category: z.string().optional(),
			rewrite: z.string().optional(),
			rewrite_for: z.string().optional(),
			suggestion: z.string().optional(),
		}),
	),
	counts: z.record(z.string(), z.number()).describe('Rows per verdict'),
});

// ---- cases ----

const casesPayload = {
	stage: z.enum(['criteria', 'proposed', 'approved']),
	requirement_ref: z.string(),
	proposal_id: z.string(),
	proposed: z.array(ProposedCaseOutput).describe('Held proposed cases; nothing is written until approved'),
};

/** `qa_propose_cases`: the criteria and approved cases of the reference, then the held proposal. */
export const QaProposeCasesOutput = withPayload({
	...casesPayload,
	requirement_ref_source: z.string().describe('argument | front_matter | harness'),
	criteria: z.array(Criterion),
	approved_cases: z.array(TestCaseOutput),
	invalid_case_files: z.array(InvalidCaseFileOutput),
});

/** `qa_edit_proposed_case`: the edited case and the whole held proposal. */
export const QaEditProposedCaseOutput = withPayload({
	...casesPayload,
	case: ProposedCaseOutput,
});

/** `qa_approve_case`: the written case and what remains of the proposal (or why it could not be removed). */
export const QaApproveCaseOutput = withPayload({
	...casesPayload,
	id: z.string().describe('The allocated TC-NNN'),
	path: z.string().describe('The written case file, relative to the project root'),
	case: TestCaseOutput,
	approved_key: z.string(),
	proposal_open: z.boolean().describe('False once no proposed case remains'),
	removal_error: z.string().describe('The case was written but not removed from the proposal'),
});

// ---- automation ----

/** `qa_automate`: a generation brief, a Test Agents directive or a Bruno directive for one approved case. */
export const QaAutomateOutput = withPayload({
	mode: z.string().describe('generation_brief | test_agents_directive | bruno_directive'),
	case: TestCaseOutput,
	case_path: z.string(),
	plan: z.looseObject({
		title: z.string(),
		preconditions: z.array(z.string()),
		steps: z.array(z.string()),
		expected: z.array(z.string()),
	}),
	allowlist: AllowlistViewOutput,
	change_key: z.string(),
	staging_rule: StagingRuleOutput.describe('Write generated files only under this folder, never in the project'),
	tag_rule: z.string(),
	credential_rule: z.string(),
	target_location: z.string(),
	target_path: z.string(),
	example_paths: z.array(z.string()),
	conventions: z.looseObject({
		test_suffix: z.string(),
		tag_style: z.string(),
		test_id_attribute: z.string().optional(),
		page_objects: z.string().optional(),
	}),
	suggested_locators: z.array(z.looseObject({ strategy: z.string(), example: z.string(), note: z.string() })),
	bruno: z.looseObject({
		collection: z.string().optional(),
		environments: z.array(z.string()),
		base_url_variable: z.string().optional(),
	}),
	directive: z.array(z.string()).describe('Instructions for the host, one line each'),
	warnings: z.array(z.string()),
});

const changePayload = {
	change_id: z.string(),
	purpose: z.string().describe('automate | fix_test | mark_flaky'),
	case_id: z.string(),
	files: z.array(ChangeFileOutput),
	warnings: z.array(HostWarningOutput).describe('Runtime-built URLs and unreviewed hosts; they do not block'),
};

/** `qa_submit_change`: the held reviewable change with a diff per file; nothing is written. */
export const QaSubmitChangeOutput = withPayload({
	...changePayload,
	status: z.literal('pending'),
});

/** `qa_resolve_change`: accepted (written paths) or rejected, or the pending confirmation step with the diffs again. */
export const QaResolveChangeOutput = withPayload({
	...changePayload,
	status: z.enum(['pending', 'accepted', 'rejected']),
	confirmation_required: z.boolean().describe('Accept was not confirmed; nothing was written'),
	written: z.array(z.string()),
});

// ---- triage ----

const TriageResultOutput = z.looseObject({
	test: z.string(),
	framework: z.string(),
	test_path: z.string(),
	title: z.string(),
	status: z.string(),
	case_link: z.string().optional().describe('The TC-NNN the test carries, if any'),
	source_file: z.string(),
	evidence: EvidenceOutput,
});

/** `qa_triage`: `running` with a run_id to poll, or `done` with the failure groups and unparsed files. */
export const QaTriageOutput = withPayload({
	status: z.enum(['running', 'done']),
	run_id: z.string(),
	triage_id: z.string(),
	source: z.looseObject({ kind: z.string() }).describe('local paths or a GitHub run'),
	read_at: z.string(),
	groups: z.array(
		z.looseObject({
			group_id: z.string(),
			label: z.string(),
			label_source: z.string().describe('default | host'),
			default_label: z.string(),
			kind: z.string().describe('signature | host'),
			classes: z.array(z.string()),
			host: z.string().optional(),
			signature: z.looseObject({ failure_class: z.string(), message: z.string(), location: z.string() }).optional(),
			results: z.array(TriageResultOutput),
		}),
	),
	unparsed: z.array(UnreadableFileOutput),
	missing: z.array(z.string()).describe('Configured results locations that do not exist'),
	skipped: z.array(z.looseObject({ name: z.string(), reason: z.string() })).describe('Skipped artifacts'),
	counts: z.looseObject({ results: z.number(), failed: z.number(), groups: z.number(), unparsed: z.number() }),
	results_note: z.string(),
	unknown_groups: z.array(z.string()).describe('Labelled group ids the triage does not have'),
});

/** `qa_triage_action`: per action, fix_test items, report_bug text, or the mark_flaky reviewable change. */
export const QaTriageActionOutput = withPayload({
	action: z.enum(['fix_test', 'report_bug', 'mark_flaky']),
	triage_id: z.string(),
	group_id: z.string(),
	// report_bug
	text: z.string().describe('report_bug: the bug-report text; nothing is sent'),
	// fix_test
	group_label: z.string(),
	healer: z.string(),
	allowlist: AllowlistViewOutput,
	items: z
		.array(
			z.looseObject({
				kind: z.string().describe('healer_directive | healing_brief | bru_regeneration'),
				test: z.string(),
				framework: z.string(),
				test_path: z.string(),
				title: z.string(),
				case_id: z.string().optional(),
				change_key: z.string(),
				staging_rule: StagingRuleOutput,
				evidence: EvidenceOutput,
				submit: z.looseObject({ tool: z.string(), purpose: z.string(), paths: z.array(z.string()) }),
				directive: z.array(z.string()),
			}),
		)
		.describe('fix_test: one item per failed test'),
	submit_tool: z.string(),
	next_step: z.string(),
	// mark_flaky
	change_id: z.string(),
	purpose: z.string(),
	status: z.literal('pending'),
	files: z.array(ChangeFileOutput),
	marked: z.array(z.looseObject({ case_id: z.string(), path: z.string() })),
	not_selected: z
		.array(z.looseObject({ case_id: z.string(), test: z.string(), test_path: z.string() }))
		.describe('Linked cases left out by case_ids'),
	// fix_test (strings) and mark_flaky (host warnings)
	warnings: z.array(z.union([z.string(), HostWarningOutput])),
	skipped: z
		.array(z.looseObject({ test: z.string(), test_path: z.string(), reason: z.string(), code: z.string().optional() }))
		.describe('Results with no item (fix_test) or not marked (mark_flaky)'),
});

// ---- coverage ----

/** `qa_coverage`: rows, gaps, orphans, counts and invalid case files; inner objects keep the domain field names. */
export const QaCoverageOutput = withPayload({
	requirement_ref: z.string().nullable().describe('The filter; null when unfiltered'),
	rows: z.array(
		z.looseObject({
			requirementRef: z.string(),
			caseId: z.string(),
			caseTitle: z.string(),
			flaky: FlakyFlagOutput.optional(),
			tests: z.array(
				z.looseObject({
					path: z.string(),
					title: z.string(),
					titlePath: z.array(z.string()),
					line: z.number(),
					lastResult: z.looseObject({ status: z.string(), timeMs: z.number().optional() }),
				}),
			),
		}),
	),
	gaps: z.array(z.looseObject({ requirementRef: z.string(), caseId: z.string(), caseTitle: z.string() })),
	orphans: z.array(
		z.looseObject({
			path: z.string(),
			title: z.string(),
			titlePath: z.array(z.string()),
			line: z.number(),
			caseIds: z.array(z.string()),
		}),
	),
	counts: z.looseObject({
		approved: z.number(),
		automatedWithLink: z.number(),
		gaps: z.number(),
		orphans: z.number(),
		invalidFiles: z.number(),
	}),
	invalid_cases: z.array(InvalidCaseFileOutput),
	results_note: z.string().nullable().describe('Why every last result is none; null when results are configured'),
	warnings: z.array(CaseFileIssueOutput),
	unparsed_results: z.array(UnreadableFileOutput),
	missing_locations: z.array(z.string()),
	unreadable_tests: z.array(UnreadableFileOutput),
	truncated: z.boolean().describe('A walk stopped at its cap'),
	config_invalid_keys: z.array(z.string()).describe('Invalid qa/qa-studio.yaml keys; coverage used detection'),
});

// ---- project ----

const EffectiveLocationOutput = z.looseObject({
	origin: z.string().describe('none when no location is known'),
	location: z.string().optional(),
	source: z.string().optional(),
});

/** `qa_project`: the project root, config state, effective locations, allowlist and results locations. */
export const QaProjectOutput = withPayload({
	config: z.looseObject({
		path: z.string(),
		status: z.string(),
		keys: z.array(z.string()).optional(),
		message: z.string().optional(),
	}),
	test_locations: z.looseObject({ playwright: EffectiveLocationOutput, bruno: EffectiveLocationOutput }),
	playwright_config: z.string(),
	bruno_collection: z.string(),
	allowlist: z.looseObject({
		state: z.string(),
		entries: z.array(z.looseObject({ origin: z.string(), source: z.string(), reviewed: z.boolean() })),
		unreviewed: z.array(z.string()),
	}),
	results_locations: z.looseObject({
		configured: z.boolean(),
		playwright_allure: z.array(z.string()),
		bruno: z.array(z.string()),
		note: z.string().optional(),
	}),
	harness_adapter: z.looseObject({ available: z.boolean(), references: z.number().optional() }),
});

/** `qa_requirements`: slice-qualified harness requirement references, or `available: false` with why. */
export const QaRequirementsOutput = withPayload({
	available: z.boolean(),
	slice: z.string(),
	references: z.array(
		z.looseObject({
			ref: z.string().describe('<slice-id>.REQ-NNN'),
			title: z.string(),
			criteria: z.array(Criterion),
		}),
	),
	unreadable: z.array(UnreadableFileOutput),
});

// ---- paging ----

/** `qa_next_page`: a page of ANY tool's result, so only the envelope is known. */
export const QaNextPageOutput = ResultEnvelope;
