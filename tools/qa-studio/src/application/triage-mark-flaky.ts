/**
 * A06 triage action mark-flaky (design §2 A06, §4.3 "Flaky flag format", §6 `qa_triage_action`; ADR-004; REQ-004 c9,
 * c14). Application layer: depends on `src/ports`, `src/domain` and sibling application services only.
 *
 * For a group of a live triage snapshot:
 * - each failed result with a case link names a case; its case file `qa/cases/<ref>/<id>.yaml` is read, validated (D04)
 *   and rebuilt with the `flaky` map: `marked_at` (ISO date from the injected clock), `failure_group` (the group id)
 *   and `note` (the first line of the result's evidence, masked by D10, at most {@link FLAKY_NOTE_MAX} characters).
 *   `status` is kept (CON-002). A case named by several results is changed once, with the note of its first result;
 * - a result without a case link is skipped and named with `NO_LINKED_RESULT`; a link to a case without a valid case
 *   file is skipped and named with `CASE_NOT_APPROVED` (ACT-002);
 * - the case file text is rewritten by the injected {@link MarkFlakyDeps.setFlaky} (AD07 document API in the
 *   composition root), which adds or replaces only the `flaky` map and keeps comments, key order and every other byte;
 * - every rebuilt case file goes into ONE reviewable change through A05 `submit` (c9) with the dedicated purpose
 *   `mark_flaky` (TL sess-qa-studio-329): it is held in memory and nothing is written until the engineer accepts it
 *   (TASK-092).
 * When no case file can be changed, the action is refused with `NO_LINKED_RESULT`, naming each skipped result. When
 * more cases would change than one change holds ({@link MAX_CHANGE_FILES}), it is refused with
 * `TOO_MANY_LINKED_CASES` naming those cases and saying how to call again with `case_ids`, before anything is
 * submitted.
 *
 * With `case_ids` (TL sess-qa-studio-358) only those cases are marked: each must be linked by at least one result of
 * the group, else the whole request is refused with `NO_LINKED_RESULT` naming each unlinked case (kind `case`) and
 * nothing is submitted; more than {@link MAX_CHANGE_FILES} ids is `TOO_MANY_LINKED_CASES` (defence in depth behind
 * the tool schema). Results without a link are still skipped and named; results linked to other cases are left out
 * of the change but listed in `not_selected` (TL sess-qa-studio-369), one entry per such case with its first result, so
 * no linked case is left out silently. Without `case_ids`, `not_selected` is empty.
 */
import { type NamedItem, QaRefusal, type QaRefusalCode } from '../domain/errors.ts';
import { createRedactor, type Redactor } from '../domain/redaction.ts';
import { isCaseId } from '../domain/tc-id.ts';
import { FLAKY_NOTE_MAX, type FlakyFlag, validateCaseFile } from '../domain/test-case.ts';
import { CASE_STORE_DIR } from '../domain/write-allowlist.ts';
import type { EventLog, ProjectFs, RelPath } from '../ports/index.ts';
import {
	MAX_CHANGE_FILES,
	type ReviewableChangeService,
	type SubmitChangeResult,
} from './reviewable-change.service.ts';
import type { SessionStore } from './session-store.ts';
import { findTriageGroup, type TriageResult } from './triage.service.ts';

/** The A05 purpose a mark-flaky change is submitted with (TL sess-qa-studio-329). */
export const MARK_FLAKY_PURPOSE = 'mark_flaky' as const;

/** The `flaky` map added to a case file (design §4.3 "Flaky flag format"). */
export type FlakyMap = FlakyFlag;

export interface MarkFlakyDeps {
	/** P01 over the project root. */
	readonly fs: ProjectFs;
	/** The app-wide C10 store holding the triage snapshot. */
	readonly store: Pick<SessionStore, 'get'>;
	/** A05 (submit half). */
	readonly changes: Pick<ReviewableChangeService, 'submit'>;
	/** Parses YAML text into a plain value (AD07 `parseYaml`, injected). Throws for text it cannot parse. */
	readonly parse: (text: string) => unknown;
	/**
	 * Returns the case file `text` with its `flaky` map set to `flaky` (added, or replaced when present), keeping the
	 * comments, key order and every other byte (AD07 document API, injected; TL sess-qa-studio-329).
	 */
	readonly setFlaky: (text: string, flaky: FlakyMap) => string;
	/** Clock for `marked_at`, in ms since the epoch. */
	readonly now: () => number;
	/** D10 redactor with the environment injected; defaults to one without environment values. */
	readonly redactor?: Redactor;
	/** Design §8 domain events (emitting is TASK-107). */
	readonly events?: EventLog;
}

export interface MarkFlakyInput {
	readonly triage_id: string;
	readonly group_id: string;
	/** Mark only these cases of the group (at most {@link MAX_CHANGE_FILES}); absent: every linked case. */
	readonly case_ids?: readonly string[];
}

/** A failed result the action did not change, named (REQ-004 c14). */
export interface SkippedFlakyResult {
	readonly code: Extract<QaRefusalCode, 'NO_LINKED_RESULT' | 'CASE_NOT_APPROVED'>;
	/** The result's display name `<test path> > <title>`. */
	readonly test: string;
	readonly test_path: string;
	/** The linked case id, when the result carries one. */
	readonly case_id?: string;
	readonly reason: string;
}

/** A case the group links that `case_ids` did not select: not marked (TL sess-qa-studio-369). */
export interface NotSelectedCase {
	readonly case_id: string;
	/** The display name `<test path> > <title>` of the first result linking the case. */
	readonly test: string;
	readonly test_path: string;
}

export interface MarkedCase {
	readonly case_id: string;
	readonly path: RelPath;
}

/** The mark-flaky answer: the pending change (A05 result), the cases it marks, and the skipped results. */
export interface MarkFlakyResult extends SubmitChangeResult {
	readonly group_id: string;
	readonly marked: readonly MarkedCase[];
	readonly skipped: readonly SkippedFlakyResult[];
	/** The linked cases `case_ids` did not select, in result order; empty without `case_ids`. */
	readonly not_selected: readonly NotSelectedCase[];
}

const NO_EVENTS: EventLog = { event: () => {} };

interface FoundCase {
	readonly path: RelPath;
	/** The case file text as read. */
	readonly text: string;
}

export class MarkFlakyService {
	readonly events: EventLog;
	readonly #deps: MarkFlakyDeps;
	readonly #redactor: Redactor;

	constructor(deps: MarkFlakyDeps) {
		this.#deps = deps;
		this.#redactor = deps.redactor ?? createRedactor();
		this.events = deps.events ?? NO_EVENTS;
	}

	/**
	 * `qa_triage_action` with `mark_flaky`. Throws QaFault `RESULT_EXPIRED` for an unknown triage or group, QaRefusal
	 * `NO_LINKED_RESULT` when no case file can be marked, `TOO_MANY_LINKED_CASES` when more than
	 * {@link MAX_CHANGE_FILES} would, and whatever A05 `submit` throws.
	 */
	async markFlaky(input: MarkFlakyInput): Promise<MarkFlakyResult> {
		const group = findTriageGroup(this.#deps.store, input.triage_id, input.group_id);
		const selected = selection(group.group_id, group.results, input.case_ids);
		const markedAt = new Date(this.#deps.now()).toISOString().slice(0, 10);
		const skipped: SkippedFlakyResult[] = [];
		const files: { path: RelPath; content: string }[] = [];
		const marked: MarkedCase[] = [];
		const notSelected: NotSelectedCase[] = [];
		const seen = new Set<string>();

		for (const result of group.results) {
			const caseId = result.case_link;
			if (caseId === undefined) {
				skipped.push(skip('NO_LINKED_RESULT', result, 'the failed result carries no case link'));
				continue;
			}
			if (seen.has(caseId)) continue;
			seen.add(caseId);
			if (selected !== undefined && !selected.has(caseId)) {
				notSelected.push({ case_id: caseId, test: result.test, test_path: result.test_path });
				continue;
			}
			const found = await this.#findCase(caseId);
			if (found === undefined) {
				skipped.push(skip('CASE_NOT_APPROVED', result, `no valid case file for ${caseId} under ${CASE_STORE_DIR}`));
				continue;
			}
			const note = this.#note(result);
			const flaky: FlakyMap = { marked_at: markedAt, failure_group: group.group_id, ...(note ? { note } : {}) };
			const content = this.#deps.setFlaky(found.text, flaky);
			files.push({ path: found.path, content });
			marked.push({ case_id: caseId, path: found.path });
		}

		if (files.length === 0) {
			const named: NamedItem[] = skipped.map((s) => ({ kind: 'result', name: s.test, detail: s.reason }));
			throw new QaRefusal(
				'NO_LINKED_RESULT',
				`No case to mark flaky in ${group.group_id}: ${skipped.length} failed result(s) skipped.`,
				named,
			);
		}

		if (files.length > MAX_CHANGE_FILES) {
			throw new QaRefusal(
				'TOO_MANY_LINKED_CASES',
				`${group.group_id} links ${marked.length} cases but one change holds at most ${MAX_CHANGE_FILES} files: ${marked.map((m) => m.case_id).join(', ')}. Mark them in parts (at most ${MAX_CHANGE_FILES} cases per change): ${callAgainHint(marked.map((m) => m.case_id))}.`,
				marked.map((m) => ({ kind: 'case', name: m.case_id, detail: m.path })),
			);
		}

		const change = await this.#deps.changes.submit({ purpose: MARK_FLAKY_PURPOSE, files });
		return { ...change, group_id: group.group_id, marked, skipped, not_selected: notSelected };
	}

	/** The masked first error line, at most {@link FLAKY_NOTE_MAX} characters; empty when there is none. */
	#note(result: TriageResult): string {
		const first = result.evidence.message.split(/\r?\n/, 1)[0] ?? '';
		return this.#redactor.redact(first).trim().slice(0, FLAKY_NOTE_MAX).trimEnd();
	}

	/** The valid approved case file `qa/cases/<ref>/<id>.yaml`, or `undefined` when absent, unreadable or invalid. */
	async #findCase(caseId: string): Promise<FoundCase | undefined> {
		if (!isCaseId(caseId)) return undefined;
		const { fs, parse } = this.#deps;
		const { files } = await fs.walk(CASE_STORE_DIR, { suffixes: [`/${caseId}.yaml`], maxDepth: 1 });
		const prefix = `${CASE_STORE_DIR}/`;
		const path = files.find((f) => f.startsWith(prefix) && f.slice(prefix.length).split('/').length === 2);
		if (path === undefined) return undefined;
		let text: string;
		let data: unknown;
		try {
			text = await fs.readText(path);
			data = parse(text);
		} catch {
			return undefined;
		}
		return validateCaseFile(path, data).ok ? { path, text } : undefined;
	}
}

/** How to mark a subset: the `case_ids` retry hint (TL sess-qa-studio-358). */
function callAgainHint(caseIds: readonly string[]): string {
	return `call qa_triage_action again with action mark_flaky and case_ids listing at most ${MAX_CHANGE_FILES} of: ${caseIds.join(', ')}`;
}

/**
 * The chosen case ids, or `undefined` (every linked case) when `caseIds` is absent. Refuses more than
 * {@link MAX_CHANGE_FILES} ids with `TOO_MANY_LINKED_CASES` and any id no result of the group links with
 * `NO_LINKED_RESULT` naming each such case.
 */
function selection(
	groupId: string,
	results: readonly TriageResult[],
	caseIds: readonly string[] | undefined,
): ReadonlySet<string> | undefined {
	if (caseIds === undefined) return undefined;
	const chosen = [...new Set(caseIds)];
	const linked = [...new Set(results.flatMap((r) => (r.case_link === undefined ? [] : [r.case_link])))];
	if (chosen.length > MAX_CHANGE_FILES) {
		throw new QaRefusal(
			'TOO_MANY_LINKED_CASES',
			`${chosen.length} case_ids given but one change holds at most ${MAX_CHANGE_FILES} files: ${callAgainHint(linked)}.`,
			chosen.map((id) => ({ kind: 'case', name: id, detail: 'in case_ids' })),
		);
	}
	const linkedSet = new Set(linked);
	const unlinked = chosen.filter((id) => !linkedSet.has(id));
	if (unlinked.length > 0) {
		throw new QaRefusal(
			'NO_LINKED_RESULT',
			`No failed result of ${groupId} links ${unlinked.join(', ')}; case_ids must name cases the group links${linked.length === 0 ? ' (it links none)' : `: ${linked.join(', ')}`}. Nothing was submitted.`,
			unlinked.map((id) => ({ kind: 'case', name: id, detail: `not linked by any failed result of ${groupId}` })),
		);
	}
	return new Set(chosen);
}

function skip(code: SkippedFlakyResult['code'], result: TriageResult, reason: string): SkippedFlakyResult {
	return {
		code,
		test: result.test,
		test_path: result.test_path,
		...(result.case_link === undefined ? {} : { case_id: result.case_link }),
		reason,
	};
}
