/**
 * D11 text summary (design §2, §9; ADR-006 decision 4). Pure domain module: no I/O, no `node:` imports.
 *
 * Renders summary items (IDs, verdicts, counts, coverage gaps: REQ-006 c1) to one line or block each, and packs them
 * into pages of at most `limitBytes` UTF-8 bytes (8,192 by default), header and footer included (REQ-006 c2).
 * An item is never split across pages: an item that alone exceeds a page is truncated with `TRUNCATION_MARKER` and
 * placed on its own page. Every item is on exactly one page, in input order. Every page but the last ends with a
 * footer that states the exact next call (`qa_next_page {"result_id":…,"page":N}`).
 *
 * Redaction (D10) is not applied here: the presenter (C06) masks strings before or after paging.
 */

import { QaFault } from './errors.ts';

export const PAGE_LIMIT_BYTES = 8192;

export const TRUNCATION_MARKER = '[truncated; full item: qa_next_page or the view]';

export interface SummaryItem {
	/** What the item is: a case id, a criterion key, a gap, a count label... Always printed in full when it fits. */
	readonly name: string;
	/** Optional text after the name: a verdict, a count, a reason. May span several lines. */
	readonly detail?: string;
}

export interface SummaryPageOptions {
	/** First line(s) of every page, e.g. the project-root line (ADR-007). Omitted when empty. */
	readonly header?: string;
	/** The paged result id, named in the next-page call of the footer. */
	readonly resultId?: string;
	/** Page limit in UTF-8 bytes. Defaults to `PAGE_LIMIT_BYTES`. */
	readonly limitBytes?: number;
}

export interface SummaryPage {
	/** 1-based page number. */
	readonly page: number;
	/** The full page text: header, items and footer, at most `limitBytes` UTF-8 bytes. */
	readonly text: string;
	/** Indexes into the input items that are on this page, ascending. */
	readonly itemIndexes: readonly number[];
	/** Indexes of items on this page that were truncated with `TRUNCATION_MARKER`. */
	readonly truncatedIndexes: readonly number[];
}

export interface PagedSummary {
	readonly pages: readonly SummaryPage[];
	readonly pageCount: number;
}

const encoder = new TextEncoder();

/** UTF-8 byte length without `node:buffer`. */
export function utf8ByteLength(text: string): number {
	return encoder.encode(text).byteLength;
}

/** Renders one item: `- name` or `- name: detail`, continuation lines indented by two spaces. */
export function renderSummaryItem(item: SummaryItem): string {
	const head = `- ${item.name}`;
	if (item.detail === undefined || item.detail === '') return head;
	return `${head}: ${item.detail.split('\n').join('\n  ')}`;
}

function footerText(page: number, pageCount: number, resultId: string | undefined): string {
	if (pageCount <= 1) return '';
	if (page >= pageCount) return `Page ${page} of ${pageCount}.`;
	const args =
		resultId === undefined ? `{"page":${page + 1}}` : `{"result_id":${JSON.stringify(resultId)},"page":${page + 1}}`;
	return `Page ${page} of ${pageCount}. Next page: qa_next_page ${args}`;
}

/** Cuts `text` to at most `maxBytes` UTF-8 bytes on a code point boundary. */
function truncateToBytes(text: string, maxBytes: number): string {
	let used = 0;
	let out = '';
	for (const ch of text) {
		const size = utf8ByteLength(ch);
		if (used + size > maxBytes) break;
		used += size;
		out += ch;
	}
	return out;
}

interface PackedPage {
	readonly texts: string[];
	readonly indexes: number[];
	readonly truncated: number[];
}

function joinedBytes(partBytes: readonly number[]): number {
	if (partBytes.length === 0) return 0;
	return partBytes.reduce((sum, n) => sum + n, 0) + partBytes.length - 1;
}

function pack(
	rendered: readonly string[],
	renderedBytes: readonly number[],
	headerBytes: number | undefined,
	footerReserve: number | undefined,
	limit: number,
): PackedPage[] {
	const fixed: number[] = [];
	if (headerBytes !== undefined) fixed.push(headerBytes);
	if (footerReserve !== undefined) fixed.push(footerReserve);
	// Bytes left for one item alone on a page (fixed parts plus one separator per part).
	const singleItemBudget = limit - joinedBytes([...fixed, 0]);
	const markerSuffix = ` ${TRUNCATION_MARKER}`;
	const markerBytes = utf8ByteLength(markerSuffix);
	if (singleItemBudget < markerBytes + 16) {
		throw new QaFault('INTERNAL', 'text summary header and footer leave no room for an item', [
			{ kind: 'value', name: `limitBytes=${limit}` },
		]);
	}

	const pages: PackedPage[] = [];
	let current: PackedPage = { texts: [], indexes: [], truncated: [] };
	let currentBytes: number[] = [];
	const flush = () => {
		if (current.indexes.length > 0) pages.push(current);
		current = { texts: [], indexes: [], truncated: [] };
		currentBytes = [];
	};

	rendered.forEach((text, index) => {
		const size = renderedBytes[index] ?? utf8ByteLength(text);
		if (size > singleItemBudget) {
			flush();
			const cut = `${truncateToBytes(text, singleItemBudget - markerBytes)}${markerSuffix}`;
			pages.push({ texts: [cut], indexes: [index], truncated: [index] });
			return;
		}
		if (joinedBytes([...fixed, ...currentBytes, size]) > limit) flush();
		current.texts.push(text);
		current.indexes.push(index);
		currentBytes.push(size);
	});
	flush();
	if (pages.length === 0) pages.push({ texts: [], indexes: [], truncated: [] });
	return pages;
}

function renderPage(packed: PackedPage, page: number, pageCount: number, options: SummaryPageOptions): string {
	const parts: string[] = [];
	if (options.header) parts.push(options.header);
	parts.push(...packed.texts);
	const footer = footerText(page, pageCount, options.resultId);
	if (footer) parts.push(footer);
	return parts.join('\n');
}

/**
 * Splits rendered summary items into pages of at most `limitBytes` UTF-8 bytes (REQ-006 c1, c2).
 * Throws `QaFault('INTERNAL')` when the header and footer alone leave no room for an item.
 */
export function paginateSummary(items: readonly SummaryItem[], options: SummaryPageOptions = {}): PagedSummary {
	const limit = options.limitBytes ?? PAGE_LIMIT_BYTES;
	const rendered = items.map(renderSummaryItem);
	const renderedBytes = rendered.map(utf8ByteLength);
	const headerBytes = options.header ? utf8ByteLength(options.header) : undefined;

	// The footer names the page count, so reserve footer bytes for an assumed count and repeat until the packing fits
	// that count. A larger assumption only grows the reserve, so the page count is non-decreasing and this converges.
	let assumed = 1;
	for (let attempt = 0; attempt <= items.length + 8; attempt++) {
		let reserve: number | undefined;
		if (assumed > 1) {
			reserve = 0;
			for (let p = 1; p <= assumed; p++)
				reserve = Math.max(reserve, utf8ByteLength(footerText(p, assumed, options.resultId)));
		}
		const packed = pack(rendered, renderedBytes, headerBytes, reserve, limit);
		const pageCount = packed.length;
		if (pageCount > assumed) {
			assumed = pageCount;
			continue;
		}
		const pages = packed.map((p, i) => ({
			page: i + 1,
			text: renderPage(p, i + 1, pageCount, options),
			itemIndexes: Object.freeze([...p.indexes]),
			truncatedIndexes: Object.freeze([...p.truncated]),
		}));
		if (pages.every((p) => utf8ByteLength(p.text) <= limit)) {
			return { pages: Object.freeze(pages.map((p) => Object.freeze(p))), pageCount };
		}
		assumed += 1;
	}
	throw new QaFault('INTERNAL', 'text summary paging did not converge');
}
