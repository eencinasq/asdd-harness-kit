/**
 * Triage action report-bug (design §2 A06, §6 `qa_triage_action` report-bug response `text`; REQ-004 c10, c13).
 *
 * Application layer: depends on the P01 `ProjectFs` port, the domain, and the triage snapshot of A06 only.
 * Builds a bug-report text for one failure group of a live triage:
 * - per failed result with a case link: the case ID, requirement reference, title, steps and expected, read from
 *   `qa/cases/<ref>/<id>.yaml` through P01 and validated with D04 `validateCaseFile`;
 * - per failed result without a case link: {@link NO_CASE_LINK_TEXT} in place of the case ID and requirement
 *   reference (ACT-002); a case file that is missing or invalid is named instead of failing the report;
 * - the group's evidence (error, trace frame or failing check, attachments by name and type).
 * Every piece of text goes through D10; the case's `credentials` names are masked too.
 *
 * It returns text only: no network call, no tracker call (REQ-004 c10), no file written.
 */
import { createRedactor, type RedactionOptions, type Redactor } from '../domain/redaction.ts';
import { type CaseText, type TestCase, validateCaseFile } from '../domain/test-case.ts';
import { CASE_STORE_DIR } from '../domain/write-allowlist.ts';
import type { EventLog, ProjectFs, RelPath } from '../ports/index.ts';
import type { SessionStore } from './session-store.ts';
import { findTriageGroup, type TriageResult } from './triage.service.ts';

/** Said in place of the case ID and requirement reference of a result without a case link (REQ-004 c13). */
export const NO_CASE_LINK_TEXT = 'no case link: this failed result carries no case ID and no requirement reference';

/** Parses YAML text into a plain value (AD07 `parseYaml`, injected). Throws for text it cannot parse. */
export type CaseTextParser = (text: string, source: string) => unknown;

export interface ReportBugServiceDeps {
	readonly fs: ProjectFs;
	readonly parseCase: CaseTextParser;
	/** The app-wide C10 store holding the triage snapshots. */
	readonly store: Pick<SessionStore, 'get'>;
	/** The environment D10 reads secret values from (injected). */
	readonly env?: RedactionOptions['env'];
	/** Design §8 domain events; accepted, none emitted by this action. */
	readonly events?: EventLog;
}

/** `qa_triage_action` report-bug response (design §6). */
export interface ReportBugResult {
	readonly triage_id: string;
	readonly group_id: string;
	readonly text: string;
}

type CaseLookup =
	| { readonly status: 'found'; readonly path: RelPath; readonly case: TestCase }
	| { readonly status: 'problem'; readonly detail: string };

function itemize(text: CaseText): string[] {
	return typeof text === 'string' ? [text] : [...text];
}

export class ReportBugService {
	readonly #deps: ReportBugServiceDeps;
	readonly #base: Redactor;

	constructor(deps: ReportBugServiceDeps) {
		this.#deps = deps;
		this.#base = createRedactor({ env: deps.env });
	}

	/**
	 * The bug-report text of a group (REQ-004 c13). Throws QaFault `RESULT_EXPIRED` for an unknown triage or group.
	 * Makes no network call and writes nothing (c10).
	 */
	async reportBug(triageId: string, groupId: string): Promise<ReportBugResult> {
		const group = findTriageGroup(this.#deps.store, triageId, groupId);
		const cases = new Map<string, Promise<CaseLookup>>();
		const r = this.#base;
		const lines: string[] = [
			`Bug report: ${r.redact(group.label)}`,
			`Failure group: ${group.group_id} (${group.results.length} failed result${group.results.length === 1 ? '' : 's'})`,
		];
		if (group.host !== undefined) lines.push(`Host: ${r.redact(group.host)}`);
		for (const [index, result] of group.results.entries()) {
			const link = result.case_link;
			let lookup: CaseLookup | undefined;
			if (link !== undefined) {
				let pending = cases.get(link);
				if (pending === undefined) {
					pending = this.#readCase(link);
					cases.set(link, pending);
				}
				lookup = await pending;
			}
			const redactor =
				lookup?.status === 'found' && lookup.case.credentials !== undefined
					? createRedactor({ env: this.#deps.env, credentialNames: lookup.case.credentials })
					: r;
			lines.push('', `## Failed result ${index + 1}: ${redactor.redact(result.test)}`);
			lines.push(...this.#caseLines(link, lookup, redactor));
			lines.push(...this.#evidenceLines(result, redactor));
		}
		return { triage_id: triageId, group_id: group.group_id, text: `${lines.join('\n')}\n` };
	}

	#caseLines(link: string | undefined, lookup: CaseLookup | undefined, r: Redactor): string[] {
		if (link === undefined || lookup === undefined) return [`Case: ${NO_CASE_LINK_TEXT}`];
		if (lookup.status === 'problem') {
			return [`Case: ${link} (${lookup.detail}; requirement reference unknown)`];
		}
		const tc = lookup.case;
		const lines = [
			`Case: ${tc.id}`,
			`Requirement reference: ${tc.requirement_ref}`,
			`Case file: ${lookup.path}`,
			`Title: ${r.redact(tc.title)}`,
		];
		const pre = itemize(tc.preconditions).filter((p) => p.trim() !== '');
		if (pre.length > 0) lines.push('Preconditions:', ...pre.map((p) => `- ${r.redact(p)}`));
		lines.push('Steps:', ...tc.steps.map((step, i) => `${i + 1}. ${r.redact(step)}`));
		lines.push('Expected:', ...itemize(tc.expected).map((e) => `- ${r.redact(e)}`));
		return lines;
	}

	#evidenceLines(result: TriageResult, r: Redactor): string[] {
		const e = result.evidence;
		const lines = [
			'Evidence:',
			`- Framework: ${result.framework}`,
			`- Status: ${result.status}`,
			`- Test file: ${r.redact(result.test_path)}`,
			`- Error: ${r.redactEvidence(e.message)}`,
		];
		if (e.trace_frame !== undefined) lines.push(`- Trace frame: ${r.redactEvidence(e.trace_frame)}`);
		if (e.failing_check !== undefined) lines.push(`- Failing check: ${r.redactEvidence(e.failing_check)}`);
		if (e.attachments.length > 0) {
			const names = e.attachments.map((a) =>
				a.type === undefined ? r.redact(a.name) : `${r.redact(a.name)} (${a.type})`,
			);
			lines.push(`- Attachments: ${names.join(', ')}`);
		}
		lines.push(`- Source: ${r.redact(result.source_file)}`);
		return lines;
	}

	/** Finds `qa/cases/<ref>/<id>.yaml` and validates it; a missing, duplicate or invalid file is a problem, not a throw. */
	async #readCase(caseId: string): Promise<CaseLookup> {
		const { fs, parseCase } = this.#deps;
		const { files } = await fs.walk(CASE_STORE_DIR, { suffixes: [`/${caseId}.yaml`], maxDepth: 1 });
		if (files.length === 0) {
			return { status: 'problem', detail: `no case file under ${CASE_STORE_DIR}` };
		}
		if (files.length > 1) {
			return { status: 'problem', detail: `more than one case file: ${files.join(', ')}` };
		}
		const path = files[0] as RelPath;
		let data: unknown;
		try {
			data = parseCase(await fs.readText(path), path);
		} catch {
			return { status: 'problem', detail: `${path} cannot be read or parsed as YAML` };
		}
		const v = validateCaseFile(path, data);
		if (!v.ok) {
			const fields = v.errors.map((e) => e.field).join(', ');
			return { status: 'problem', detail: `${path} is not a valid case file (${fields})` };
		}
		return { status: 'found', path, case: v.case };
	}
}
