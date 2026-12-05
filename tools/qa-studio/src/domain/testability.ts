/**
 * D03 testability verdict scale and review validation (design §4.3, ADR-004; REQ-001 c1, c2, c6).
 * Pure domain module: no I/O, no `node:` imports.
 *
 * - Scale: `verifiable`, `partially_verifiable`, `not_verifiable`. The latter two trigger the REQ-001 c2 rewrite: each
 *   needs a `rewrite` (addressed to the PO, different from the original text) and a `reason`, else `REWRITE_MISSING`.
 * - A `verifiable` verdict may carry an optional `suggestion`, kept as a suggestion and never as a rewrite.
 * - `validateReview` first requires exactly one valid verdict per extracted criterion key (`REVIEW_INCOMPLETE` naming
 *   every missing, duplicated or unknown key, c6), then checks the rewrite rule (`REWRITE_MISSING` naming the keys, c2).
 */

import type { AcceptanceCriterion } from './criteria.ts';
import { type NamedItem, QaRefusal } from './errors.ts';

export const TESTABILITY_VERDICTS = ['verifiable', 'partially_verifiable', 'not_verifiable'] as const;
export type TestabilityVerdict = (typeof TESTABILITY_VERDICTS)[number];

export const REASON_CATEGORIES = [
	'ambiguous_term',
	'no_observable_outcome',
	'unbounded_quantity',
	'compound',
	'external_dependency',
	'other',
] as const;
export type ReasonCategory = (typeof REASON_CATEGORIES)[number];

/** One verdict as the host submits it (design §6 `qa_review_testability.verdicts[]`). */
export interface SubmittedVerdict {
	readonly criterion: string;
	readonly verdict: TestabilityVerdict;
	readonly reason?: string;
	readonly reason_category?: ReasonCategory;
	readonly rewrite?: string;
	readonly suggestion?: string;
}

/** One validated review row: the criterion and its single verdict. */
export interface ReviewItem {
	readonly key: string;
	readonly text: string;
	readonly verdict: TestabilityVerdict;
	readonly reason?: string;
	readonly reason_category?: ReasonCategory;
	/** Present for `partially_verifiable` and `not_verifiable` only (REQ-001 c2). */
	readonly rewrite?: string;
	/** Present for `verifiable` only, when the host gave one. */
	readonly suggestion?: string;
}

export type VerdictCounts = Readonly<Record<TestabilityVerdict, number>>;

export interface TestabilityReview {
	/** One item per criterion, in criterion order (REQ-001 c1). */
	readonly items: readonly ReviewItem[];
	readonly counts: VerdictCounts;
}

export function isTestabilityVerdict(value: unknown): value is TestabilityVerdict {
	return typeof value === 'string' && (TESTABILITY_VERDICTS as readonly string[]).includes(value);
}

/** `partially_verifiable` and `not_verifiable` need a rewrite and a reason (REQ-001 c2). */
export function needsRewrite(verdict: TestabilityVerdict): boolean {
	return verdict !== 'verifiable';
}

interface Entry {
	readonly criterion: string;
	readonly verdict: unknown;
	readonly reason?: unknown;
	readonly reason_category?: unknown;
	readonly rewrite?: unknown;
	readonly suggestion?: unknown;
}

function asEntry(value: unknown): Entry | undefined {
	if (typeof value !== 'object' || value === null) return undefined;
	const criterion = (value as { criterion?: unknown }).criterion;
	return typeof criterion === 'string' ? ({ ...(value as object), criterion } as Entry) : undefined;
}

function text(value: unknown): string | undefined {
	if (typeof value !== 'string') return undefined;
	const trimmed = value.trim();
	return trimmed === '' ? undefined : trimmed;
}

function comparable(value: string): string {
	return value.replace(/\s+/g, ' ').trim().toLowerCase();
}

function refuseIncomplete(named: readonly NamedItem[]): never {
	const keys = named.map((item) => item.name).join(', ');
	throw new QaRefusal(
		'REVIEW_INCOMPLETE',
		`the review must give exactly one verdict per criterion; fix: ${keys}`,
		named,
	);
}

/**
 * Validates a submitted review against the criteria extracted from the same text. `verdicts` is the untrusted host
 * input. Returns the frozen review, or throws `QaRefusal` (`REVIEW_INCOMPLETE`, then `REWRITE_MISSING`).
 */
export function validateReview(criteria: readonly AcceptanceCriterion[], verdicts: unknown): TestabilityReview {
	const submitted = Array.isArray(verdicts) ? (verdicts as unknown[]) : [];
	const byKey = new Map<string, Entry[]>();
	const unknownKeys: string[] = [];
	const known = new Set(criteria.map((criterion) => criterion.key));
	for (const raw of submitted) {
		const entry = asEntry(raw);
		if (!entry) continue;
		if (!known.has(entry.criterion)) {
			if (!unknownKeys.includes(entry.criterion)) unknownKeys.push(entry.criterion);
			continue;
		}
		const list = byKey.get(entry.criterion) ?? [];
		list.push(entry);
		byKey.set(entry.criterion, list);
	}

	const incomplete: NamedItem[] = [];
	for (const { key } of criteria) {
		const entries = byKey.get(key) ?? [];
		if (entries.length === 0) {
			incomplete.push({ kind: 'criterion', name: key, detail: 'no verdict' });
		} else if (entries.length > 1) {
			incomplete.push({ kind: 'criterion', name: key, detail: 'more than one verdict' });
		} else if (!isTestabilityVerdict(entries[0]?.verdict)) {
			incomplete.push({
				kind: 'criterion',
				name: key,
				detail: `verdict must be one of ${TESTABILITY_VERDICTS.join(', ')}`,
			});
		}
	}
	for (const key of unknownKeys) {
		incomplete.push({ kind: 'criterion', name: key, detail: 'not a criterion of the supplied text' });
	}
	if (incomplete.length > 0) refuseIncomplete(incomplete);

	const missingRewrite: NamedItem[] = [];
	const items: ReviewItem[] = [];
	const counts: Record<TestabilityVerdict, number> = { verifiable: 0, partially_verifiable: 0, not_verifiable: 0 };
	for (const criterion of criteria) {
		const entry = byKey.get(criterion.key)?.[0] as Entry;
		const verdict = entry.verdict as TestabilityVerdict;
		const reason = text(entry.reason);
		const category = (REASON_CATEGORIES as readonly unknown[]).includes(entry.reason_category)
			? (entry.reason_category as ReasonCategory)
			: undefined;
		const item: { -readonly [K in keyof ReviewItem]: ReviewItem[K] } = {
			key: criterion.key,
			text: criterion.text,
			verdict,
		};
		if (reason !== undefined) item.reason = reason;
		if (category !== undefined) item.reason_category = category;
		if (needsRewrite(verdict)) {
			const rewrite = text(entry.rewrite);
			const problems: string[] = [];
			if (rewrite === undefined) problems.push('a rewrite for the PO is required');
			else if (comparable(rewrite) === comparable(criterion.text)) {
				problems.push('the rewrite must differ from the original text');
			}
			if (reason === undefined) problems.push('a reason is required');
			if (problems.length > 0) {
				missingRewrite.push({ kind: 'criterion', name: criterion.key, detail: `${verdict}: ${problems.join('; ')}` });
			}
			if (rewrite !== undefined) item.rewrite = rewrite;
		} else {
			const suggestion = text(entry.suggestion);
			if (suggestion !== undefined) item.suggestion = suggestion;
		}
		counts[verdict] += 1;
		items.push(Object.freeze(item));
	}
	if (missingRewrite.length > 0) {
		const keys = missingRewrite.map((item) => item.name).join(', ');
		throw new QaRefusal(
			'REWRITE_MISSING',
			`partially_verifiable and not_verifiable verdicts need a rewrite different from the original text and a reason; fix: ${keys}`,
			missingRewrite,
		);
	}
	return Object.freeze({ items: Object.freeze(items), counts: Object.freeze(counts) });
}
