/**
 * A09 requirements service (design §2, §4.3; REQ-009 c1, c3).
 *
 * Application layer: depends on port P05 `RequirementsSource` and domain D01 only. It never knows where the harness
 * specs live; the adapter decides that and answers `available: false` without reading anything when they are absent
 * (REQ-009 c2, c3). This service then says so plainly, as a normal answer and not an error.
 *
 * When requirements are available, each one is offered as the slice-qualified reference `<slice-id>.REQ-NNN`, rebuilt
 * here from the slice and REQ id with D01 (never taken from the source as given). Entries whose parts are malformed
 * are not offered. A slice filter must itself be a valid slice id, or the call is refused before the source is asked.
 */
import { QaRefusal } from '../domain/errors.ts';
import { formatHarnessRef, type RequirementRef, SLICE_ID_PATTERN } from '../domain/requirement-ref.ts';
import type { RequirementCriterion, RequirementsSource, UnreadableFile } from '../ports/index.ts';

/** One harness requirement offered as a requirement reference (design §5 `qa_requirements`). */
export interface RequirementReference {
	readonly ref: RequirementRef;
	readonly title: string;
	readonly criteria: readonly RequirementCriterion[];
}

export type RequirementsAnswer =
	| { readonly available: false; readonly message: string }
	| {
			readonly available: true;
			/** The slice filter, when one was given. */
			readonly slice?: string;
			/** Sorted by reference. */
			readonly references: readonly RequirementReference[];
			/** Requirement files that exist but could not be read; named, not fatal. */
			readonly unreadable: readonly UnreadableFile[];
	  };

export const REQUIREMENTS_UNAVAILABLE_MESSAGE =
	'Harness requirements are not available in this project; give a requirement reference directly.';

export class RequirementsService {
	readonly #source: RequirementsSource;

	constructor(source: RequirementsSource) {
		this.#source = source;
	}

	async list(slice?: string): Promise<RequirementsAnswer> {
		if (slice !== undefined && !SLICE_ID_PATTERN.test(slice)) {
			throw new QaRefusal(
				'REQUIREMENT_REF_UNSAFE',
				`slice ${JSON.stringify(slice)} is not a valid slice id (allowed: ${SLICE_ID_PATTERN.source})`,
				[{ kind: 'value', name: slice }],
			);
		}

		const listing = await this.#source.list(slice);
		if (!listing.available) {
			return { available: false, message: REQUIREMENTS_UNAVAILABLE_MESSAGE };
		}

		const references: RequirementReference[] = [];
		for (const entry of listing.entries) {
			if (slice !== undefined && entry.sliceId !== slice) continue;
			const ref = toRef(entry.sliceId, entry.reqId);
			if (ref === undefined) continue;
			references.push({ ref, title: entry.title, criteria: entry.criteria.map((c) => ({ key: c.key, text: c.text })) });
		}
		references.sort((a, b) => (a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0));

		return {
			available: true,
			...(slice === undefined ? {} : { slice }),
			references,
			unreadable: listing.unreadable,
		};
	}
}

function toRef(sliceId: string, reqId: string): RequirementRef | undefined {
	try {
		return formatHarnessRef(sliceId, reqId);
	} catch (error) {
		if (error instanceof QaRefusal) return undefined;
		throw error;
	}
}
