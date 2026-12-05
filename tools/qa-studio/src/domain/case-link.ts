/**
 * D05 case link policy (design §2 D05, §4.1 AutomatedTest; REQ-003 c1, c2, c3; REQ-005 c3). Pure domain module: no
 * I/O, no `node:` imports. Static scanning only: content is never evaluated (REQ-003 c11).
 *
 * - Playwright: a test carries the case link `@TC-NNN` in its `tag` option (string or array), in the `tag` option of
 *   an enclosing `test.describe`, or as an `@TC-NNN` token in its title (tag style `title`). Comments and other string
 *   literals are ignored.
 * - Bruno: a request carries the case link in its `meta { tags: [TC-NNN] }` block (one-line or multi-line list). The
 *   request is titled by `meta { name }`.
 * - The requirement reference lives only in the case file (Q-2): a tag equal to it, or to its `REQ-NNN` part, is
 *   refused with `REQUIREMENT_REF_IN_TEST`.
 */

import { type NamedItem, QaRefusal } from './errors.ts';
import { parseHarnessRef, type RequirementRef } from './requirement-ref.ts';
import { isCaseId } from './tc-id.ts';

export type TestFormat = 'playwright' | 'bruno';

/** One automated test found in a file: a Playwright `test(...)` call or a Bruno request. */
export interface ScannedTest {
	/** The test's own title (Playwright) or the `meta` name (Bruno). */
	readonly title: string;
	/** Enclosing `test.describe` titles, then the title. `[title]` for Bruno. */
	readonly titlePath: readonly string[];
	/** 1-based line of the `test(` call or of the `meta {` block. */
	readonly line: number;
	/** Every tag the test carries: Playwright tags keep their `@`, Bruno tags are bare. Title `@` tokens included. */
	readonly tags: readonly string[];
	/** The `TC-NNN` case ids among the tags, unique, in order. Empty for an orphan test. */
	readonly caseIds: readonly string[];
}

/** One case link: a case id and the test that carries it. */
export interface CaseLink {
	readonly caseId: string;
	readonly title: string;
	readonly titlePath: readonly string[];
	readonly line: number;
}

const BRUNO_META = /^meta\s*\{\s*$/m;

/** `bruno` when the content has a top-level `meta {` block, else `playwright`. */
export function detectTestFormat(content: string): TestFormat {
	return BRUNO_META.test(content) ? 'bruno' : 'playwright';
}

/** Every test in the content with its links (orphans included, with no case ids). */
export function scanLinks(content: string, format: TestFormat = detectTestFormat(content)): ScannedTest[] {
	return format === 'bruno' ? scanBrunoLinks(content) : scanPlaywrightLinks(content);
}

/** Every linked case id with its test title, in file order (REQ-005 c3). */
export function caseLinks(content: string, format: TestFormat = detectTestFormat(content)): CaseLink[] {
	const links: CaseLink[] = [];
	for (const t of scanLinks(content, format)) {
		for (const caseId of t.caseIds) links.push({ caseId, title: t.title, titlePath: t.titlePath, line: t.line });
	}
	return links;
}

/**
 * REQ-003 c3: the submitted test must carry the link to `caseId` and must not carry `requirementRef` in its tags.
 * Throws QaRefusal `CASE_LINK_INVALID` (naming the case) or `REQUIREMENT_REF_IN_TEST` (naming each offending tag).
 */
export function checkSubmission(
	content: string,
	caseId: string,
	requirementRef: RequirementRef,
	format: TestFormat = detectTestFormat(content),
): void {
	const tests = scanLinks(content, format);
	if (!isCaseId(caseId) || !tests.some((t) => t.caseIds.includes(caseId))) {
		const expected = format === 'bruno' ? `meta { tags: [${caseId}] }` : `tag '@${caseId}'`;
		throw new QaRefusal('CASE_LINK_INVALID', `the ${format} test does not carry the case link ${expected}`, [
			{ kind: 'case', name: caseId },
		]);
	}
	const forbidden = new Set<string>([requirementRef]);
	const harness = parseHarnessRef(requirementRef);
	if (harness) forbidden.add(harness.reqId);
	const offending: NamedItem[] = [];
	const seen = new Set<string>();
	for (const t of tests) {
		for (const tag of t.tags) {
			const bare = tag.startsWith('@') ? tag.slice(1) : tag;
			if (forbidden.has(bare) && !seen.has(tag)) {
				seen.add(tag);
				offending.push({ kind: 'value', name: tag, detail: t.title });
			}
		}
	}
	if (offending.length > 0) {
		throw new QaRefusal(
			'REQUIREMENT_REF_IN_TEST',
			`the requirement reference ${requirementRef} must live only in the case file, not in test tags`,
			offending,
		);
	}
}

// ---------------------------------------------------------------------------------------------------------------
// Bruno

/** Bruno requests: one per `meta { ... }` block (a `.bru` file holds one). */
export function scanBrunoLinks(content: string): ScannedTest[] {
	const lines = content.split(/\r?\n/);
	const tests: ScannedTest[] = [];
	for (let i = 0; i < lines.length; i++) {
		if (!/^meta\s*\{\s*$/.test(lines[i] ?? '')) continue;
		const metaLine = i + 1;
		let title = '';
		const tags: string[] = [];
		for (i++; i < lines.length && !/^\}\s*$/.test(lines[i] ?? ''); i++) {
			const line = lines[i] ?? '';
			const name = /^\s*name\s*:\s*(.*?)\s*$/.exec(line);
			if (name) {
				title = name[1] ?? '';
				continue;
			}
			const open = /^\s*tags\s*:\s*\[(.*)$/.exec(line);
			if (!open) continue;
			let list = open[1] ?? '';
			while (!list.includes(']') && i + 1 < lines.length && !/^\}\s*$/.test(lines[i + 1] ?? '')) {
				i++;
				list += `\n${lines[i] ?? ''}`;
			}
			const body = list.includes(']') ? list.slice(0, list.indexOf(']')) : list;
			for (const item of body.split(/[,\n]/)) {
				const tag = item.trim();
				if (tag) tags.push(tag);
			}
		}
		tests.push({ title, titlePath: [title], line: metaLine, tags, caseIds: caseIdsOf(tags, '') });
	}
	return tests;
}

// ---------------------------------------------------------------------------------------------------------------
// Playwright

interface StringLiteral {
	readonly end: number;
	readonly value: string;
}

interface Masked {
	/** Same length as the source: comments become spaces and string contents become `x` (newlines kept). */
	readonly text: string;
	/** String literals by the offset of their opening quote. */
	readonly strings: ReadonlyMap<number, StringLiteral>;
}

function mask(source: string): Masked {
	const out = source.split('');
	const strings = new Map<number, StringLiteral>();
	let i = 0;
	while (i < source.length) {
		const ch = source[i];
		const next = source[i + 1];
		if (ch === '/' && next === '/') {
			while (i < source.length && source[i] !== '\n') out[i++] = ' ';
		} else if (ch === '/' && next === '*') {
			const close = source.indexOf('*/', i + 2);
			const end = close === -1 ? source.length : close + 2;
			for (; i < end; i++) if (source[i] !== '\n') out[i] = ' ';
		} else if (ch === "'" || ch === '"' || ch === '`') {
			const start = i;
			let value = '';
			i++;
			while (i < source.length && source[i] !== ch) {
				if (ch !== '`' && source[i] === '\n') break;
				if (source[i] === '\\' && i + 1 < source.length) {
					value += source[i + 1];
					if (source[i] !== '\n') out[i] = 'x';
					i++;
				} else {
					value += source[i];
				}
				if (source[i] !== '\n') out[i] = 'x';
				i++;
			}
			strings.set(start, { end: i, value });
			i++;
		} else {
			i++;
		}
	}
	return { text: out.join(''), strings };
}

/** Offset of the bracket closing the one at `open` (masked text, so strings and comments cannot interfere). */
function matching(text: string, open: number): number {
	const opener = text[open];
	const closer = opener === '(' ? ')' : opener === '[' ? ']' : '}';
	let depth = 0;
	for (let i = open; i < text.length; i++) {
		if (text[i] === opener) depth++;
		else if (text[i] === closer && --depth === 0) return i;
	}
	return text.length;
}

function skipSpace(text: string, i: number): number {
	while (i < text.length && /\s/.test(text[i] ?? '')) i++;
	return i;
}

interface Call {
	readonly kind: 'test' | 'describe';
	readonly start: number;
	readonly end: number;
	readonly title: string;
	readonly tags: readonly string[];
}

const CALL = /(?<![.\w$])test((?:\.[A-Za-z]+)*)\s*\(/g;
const TEST_MODIFIERS = new Set(['only', 'skip', 'fixme', 'fail', 'slow']);
const DESCRIBE_MODIFIERS = new Set(['only', 'skip', 'fixme', 'serial', 'parallel']);

function classify(chain: string): Call['kind'] | undefined {
	const parts = chain.split('.').filter(Boolean);
	if (parts[0] === 'describe') return parts.slice(1).every((p) => DESCRIBE_MODIFIERS.has(p)) ? 'describe' : undefined;
	return parts.length <= 1 && parts.every((p) => TEST_MODIFIERS.has(p)) ? 'test' : undefined;
}

/** String values of the `tag` option inside the object literal spanning `[open, close]`. */
function tagOption(m: Masked, open: number, close: number): string[] {
	const tagKey = /(?<![\w$])tag\s*:/g;
	tagKey.lastIndex = open + 1;
	const found = tagKey.exec(m.text);
	if (!found || found.index > close) return [];
	let i = skipSpace(m.text, found.index + found[0].length);
	const single = m.strings.get(i);
	if (single) return [single.value];
	if (m.text[i] !== '[') return [];
	const end = matching(m.text, i);
	const tags: string[] = [];
	for (i++; i < end; i++) {
		const literal = m.strings.get(i);
		if (literal) {
			tags.push(literal.value);
			i = literal.end;
		}
	}
	return tags;
}

function findCalls(m: Masked): Call[] {
	const calls: Call[] = [];
	CALL.lastIndex = 0;
	for (let found = CALL.exec(m.text); found; found = CALL.exec(m.text)) {
		const kind = classify(found[1] ?? '');
		if (!kind) continue;
		const paren = found.index + found[0].length - 1;
		const titleAt = skipSpace(m.text, paren + 1);
		const title = m.strings.get(titleAt);
		if (!title) continue;
		let i = skipSpace(m.text, title.end + 1);
		let tags: string[] = [];
		if (m.text[i] === ',') {
			i = skipSpace(m.text, i + 1);
			if (m.text[i] === '{') tags = tagOption(m, i, matching(m.text, i));
		}
		calls.push({ kind, start: found.index, end: matching(m.text, paren), title: title.value, tags });
	}
	return calls;
}

function titleTags(title: string): string[] {
	return [...title.matchAll(/(?:^|\s)(@\S+)/g)].map((match) => match[1] ?? '');
}

function caseIdsOf(tags: readonly string[], prefix: string): string[] {
	const ids: string[] = [];
	for (const tag of tags) {
		if (!tag.startsWith(prefix)) continue;
		const id = tag.slice(prefix.length);
		if (isCaseId(id) && !ids.includes(id)) ids.push(id);
	}
	return ids;
}

/** Playwright tests (`test(...)` calls with a literal title), each with its own and inherited tags. */
export function scanPlaywrightLinks(content: string): ScannedTest[] {
	const m = mask(content);
	const calls = findCalls(m);
	const describes = calls.filter((c) => c.kind === 'describe');
	const tests: ScannedTest[] = [];
	for (const call of calls) {
		if (call.kind !== 'test') continue;
		const outer = describes.filter((d) => d.start < call.start && call.start < d.end);
		const titlePath = [...outer.map((d) => d.title), call.title];
		const tags: string[] = [];
		for (const source of [...outer, call]) {
			for (const tag of [...source.tags, ...titleTags(source.title)]) if (!tags.includes(tag)) tags.push(tag);
		}
		const line = content.slice(0, call.start).split('\n').length;
		tests.push({ title: call.title, titlePath, line, tags, caseIds: caseIdsOf(tags, '@') });
	}
	return tests;
}
