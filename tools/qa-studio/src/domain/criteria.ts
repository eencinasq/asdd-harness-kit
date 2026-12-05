/**
 * D02 acceptance-criterion extraction (design §4.3; REQ-001 c1, c5). Pure domain module: no I/O, no `node:` imports.
 *
 * The rule is a pure function of the text, so a later submit call (REQ-001 c6) re-extracts the same keys:
 * 1. Input is normalized: line endings to LF, tabs to two spaces.
 * 2. If a heading contains "acceptance criteria" (case-insensitive), the criteria are the top-level list items after
 *    the first such heading and before the next heading of the same or a higher level. Otherwise every top-level list
 *    item of the text is a criterion.
 * 3. Nested list items and continuation lines (including fenced code) belong to their parent item.
 * 4. An item that starts with `^(AC|REQ|c)[-_]?\d+[.:)]` keeps that identifier as its key (without the trailing
 *    punctuation); any other item gets `AC-<n>`, where n is its 1-based position among the criteria.
 *    A repeated key becomes `<key>~<k>` (k = 2, 3, ...) so keys stay unique.
 * 5. No list item means no criterion: an empty array (outcome `empty`, see `requireCriteria`).
 */

import { QaRefusal } from './errors.ts';

export interface AcceptanceCriterion {
	/** Stable key: the item's own identifier (`AC-7`, `REQ_002`, `c3`) or `AC-<n>` by position. */
	readonly key: string;
	/** The criterion text without the identifier; nested items and continuation lines follow on new lines. */
	readonly text: string;
}

const HEADING = /^ {0,3}(#{1,6})(?:[ ]+(.*?))?[ ]*$/;
const LIST_ITEM = /^( *)(?:[-*+]|\d{1,9}[.)])(?:[ ]+(.*))?$/;
const FENCE = /^ *(```|~~~)/;
const IDENTIFIER = /^(AC|REQ|c)([-_]?)(\d+)[.:)][ ]*/;
const SECTION_TITLE = 'acceptance criteria';

type Line =
	| { readonly kind: 'heading'; readonly level: number; readonly title: string }
	| { readonly kind: 'item'; readonly indent: number; readonly content: string; readonly raw: string }
	| { readonly kind: 'blank' }
	| { readonly kind: 'text'; readonly indent: number; readonly raw: string };

/** Line endings to LF, tabs to two spaces (design §4.3). */
export function normalizeCriteriaText(text: string): string {
	return text.replace(/\r\n?/g, '\n').replace(/\t/g, '  ');
}

function classify(lines: readonly string[]): Line[] {
	const out: Line[] = [];
	let fence: string | undefined;
	for (const raw of lines) {
		const indent = raw.length - raw.trimStart().length;
		const fenceMatch = FENCE.exec(raw);
		if (fence !== undefined) {
			// Inside a fenced block every line is text, including the closing fence.
			if (fenceMatch?.[1] === fence) fence = undefined;
			out.push({ kind: 'text', indent, raw });
			continue;
		}
		if (fenceMatch) {
			fence = fenceMatch[1];
			out.push({ kind: 'text', indent, raw });
			continue;
		}
		if (raw.trim() === '') {
			out.push({ kind: 'blank' });
			continue;
		}
		const heading = HEADING.exec(raw);
		if (heading) {
			const title = (heading[2] ?? '').replace(/[ ]+#+$/, '').trim();
			out.push({ kind: 'heading', level: heading[1]?.length ?? 1, title });
			continue;
		}
		const item = LIST_ITEM.exec(raw);
		if (item) {
			out.push({ kind: 'item', indent: item[1]?.length ?? 0, content: (item[2] ?? '').trim(), raw });
			continue;
		}
		out.push({ kind: 'text', indent, raw });
	}
	return out;
}

/** The lines the rule reads: the acceptance-criteria section if there is one, else the whole text. */
function scope(lines: readonly Line[]): readonly Line[] {
	const start = lines.findIndex(
		(line) => line.kind === 'heading' && line.title.toLowerCase().replace(/\s+/g, ' ').includes(SECTION_TITLE),
	);
	if (start === -1) return lines;
	const head = lines[start];
	const level = head?.kind === 'heading' ? head.level : 1;
	const rest = lines.slice(start + 1);
	const end = rest.findIndex((line) => line.kind === 'heading' && line.level <= level);
	return end === -1 ? rest : rest.slice(0, end);
}

/** Groups top-level items with their nested items and continuation lines. Returns each item's text lines. */
function group(lines: readonly Line[]): string[][] {
	const items = lines.filter((line) => line.kind === 'item');
	if (items.length === 0) return [];
	const topIndent = Math.min(...items.map((line) => line.indent));
	const groups: string[][] = [];
	let current: string[] | undefined;
	let afterBlank = false;
	for (const line of lines) {
		switch (line.kind) {
			case 'blank':
				afterBlank = true;
				continue;
			case 'heading':
				current = undefined;
				break;
			case 'item':
				if (line.indent === topIndent) {
					current = [line.content];
					groups.push(current);
				} else {
					current?.push(line.raw.trim());
				}
				break;
			case 'text':
				// After a blank line, text at the top-level indent is a new paragraph, not a continuation.
				if (afterBlank && line.indent <= topIndent) current = undefined;
				current?.push(line.raw.trim());
				break;
		}
		afterBlank = false;
	}
	return groups;
}

/** Extracts the acceptance criteria of a story text deterministically (REQ-001 c1). Empty when none (c5). */
export function extractCriteria(text: string): readonly AcceptanceCriterion[] {
	const lines = classify(normalizeCriteriaText(text).split('\n'));
	const used = new Set<string>();
	const criteria: AcceptanceCriterion[] = [];
	for (const parts of group(scope(lines))) {
		const [first = '', ...more] = parts;
		const id = IDENTIFIER.exec(first);
		const body = [id ? first.slice(id[0].length) : first, ...more].join('\n').trim();
		if (body === '' && !id) continue;
		const base = id ? `${id[1]}${id[2]}${id[3]}` : `AC-${criteria.length + 1}`;
		let key = base;
		for (let k = 2; used.has(key); k++) key = `${base}~${k}`;
		used.add(key);
		criteria.push(Object.freeze({ key, text: body }));
	}
	return Object.freeze(criteria);
}

/** Like `extractCriteria`, but refuses a text without criteria with `NO_CRITERIA` (outcome `empty`, REQ-001 c5). */
export function requireCriteria(text: string): readonly AcceptanceCriterion[] {
	const criteria = extractCriteria(text);
	if (criteria.length === 0) {
		throw new QaRefusal('NO_CRITERIA', 'the text contains no acceptance criterion (no list item found)');
	}
	return criteria;
}
