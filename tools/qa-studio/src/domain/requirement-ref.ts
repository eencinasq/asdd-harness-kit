/**
 * D01 requirement reference value object (design §4.3; REQ-002 c9, REQ-009 c1). Pure domain module.
 *
 * A requirement reference names the requirement a test case verifies. It is also the folder name under `qa/cases/`,
 * so it must be a single safe path segment. The pattern is stricter than the REQ-002 c9 floor: it cannot be empty,
 * `.` or `..`, start with `.`, or contain `/`, `\`, spaces or control characters.
 */

import { QaRefusal } from './errors.ts';

/** Case-sensitive requirement reference pattern (design §4.3). */
export const REQUIREMENT_REF_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;

/** Slice ID of the slice-qualified harness form (design §4.3). */
export const SLICE_ID_PATTERN = /^[a-z0-9-]+$/;

/** Harness requirement ID, `REQ-NNN` (three or more digits). */
export const HARNESS_REQ_ID_PATTERN = /^REQ-[0-9]{3,}$/;

const HARNESS_REF_PATTERN = /^([a-z0-9-]+)\.(REQ-[0-9]{3,})$/;

declare const requirementRefBrand: unique symbol;

/** A value that passed `parseRequirementRef`: a safe, single path segment. */
export type RequirementRef = string & { readonly [requirementRefBrand]: true };

/** The parts of a slice-qualified harness reference `<slice-id>.REQ-NNN`. */
export interface HarnessRefParts {
	readonly sliceId: string;
	readonly reqId: string;
}

export function isRequirementRef(value: unknown): value is RequirementRef {
	return typeof value === 'string' && REQUIREMENT_REF_PATTERN.test(value);
}

function unsafe(value: unknown): QaRefusal {
	const shown = String(value);
	return new QaRefusal(
		'REQUIREMENT_REF_UNSAFE',
		`requirement reference ${JSON.stringify(shown)} is not a single safe path segment (allowed: ${REQUIREMENT_REF_PATTERN.source})`,
		[{ kind: 'value', name: shown }],
	);
}

/** Returns the value as a `RequirementRef`, or throws QaRefusal `REQUIREMENT_REF_UNSAFE` naming the value. */
export function parseRequirementRef(value: unknown): RequirementRef {
	if (!isRequirementRef(value)) throw unsafe(value);
	return value;
}

/**
 * Builds the slice-qualified harness reference `<slice-id>.REQ-NNN` (REQ-009 c1). Throws QaRefusal
 * `REQUIREMENT_REF_UNSAFE` naming the combined value when a part is malformed or the result is not safe.
 */
export function formatHarnessRef(sliceId: string, reqId: string): RequirementRef {
	const value = `${sliceId}.${reqId}`;
	if (!SLICE_ID_PATTERN.test(sliceId) || !HARNESS_REQ_ID_PATTERN.test(reqId)) throw unsafe(value);
	return parseRequirementRef(value);
}

/** Splits a slice-qualified harness reference into its parts, or returns `undefined` for any other value. */
export function parseHarnessRef(value: string): HarnessRefParts | undefined {
	if (!isRequirementRef(value)) return undefined;
	const match = HARNESS_REF_PATTERN.exec(value);
	if (!match) return undefined;
	const [, sliceId, reqId] = match as unknown as [string, string, string];
	return { sliceId, reqId };
}
