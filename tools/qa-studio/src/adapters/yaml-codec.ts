/**
 * AD07 YAML codec (design §2, §7 SEC-09; REQ-008 c6).
 *
 * Wraps the `yaml` Document API:
 * - Safe parse: the core schema, no custom tags, no merge keys, unique keys, a document size cap and a cap on alias
 *   expansion (`maxAliasCount`). Any error or warning (an unresolved tag included) is a `CONFIG_INVALID` fault naming
 *   the source.
 * - `mergeAbsent`: adds only keys absent from the document. Set values, comments and key order are kept; the result
 *   lists the added keys and the set values that differ from detection.
 */
import { type Document, isMap, parseDocument, stringify, type YAMLMap } from 'yaml';
import { QaFault } from '../domain/errors.ts';

/** Document size cap in UTF-8 bytes (design §7: file 1 MB). */
export const YAML_MAX_BYTES = 1_048_576;
/** Cap on alias expansion while converting to plain values (design §7). */
export const YAML_MAX_ALIAS_COUNT = 50;

export interface YamlParseOptions {
	/** Label for the parsed text (a relative path), named in faults. */
	readonly source?: string;
	readonly maxBytes?: number;
	readonly maxAliasCount?: number;
}

export interface DifferingValue {
	/** Dotted key path, e.g. `locations.playwright`. */
	readonly key: string;
	/** The value set in the document, kept as is. */
	readonly current: unknown;
	/** The detected value that was not applied. */
	readonly detected: unknown;
}

export interface MergeAbsentResult {
	/** Dotted key paths that were added, in insertion order. */
	readonly added: readonly string[];
	/** Set values that differ from detection (kept, REQ-008 c6). */
	readonly differing: readonly DifferingValue[];
	/** True when at least one key was added, i.e. the document must be written. */
	readonly changed: boolean;
}

const DEFAULT_SOURCE = 'yaml document';

function invalid(source: string, detail: string, cause?: unknown): QaFault {
	return new QaFault('CONFIG_INVALID', `${source}: ${detail}`, [{ kind: 'file', name: source, detail }], { cause });
}

/** Parses YAML text into a Document, applying the SEC-09 caps. Throws `QaFault` `CONFIG_INVALID`. */
export function parseYamlDocument(text: string, options: YamlParseOptions = {}): Document {
	const source = options.source ?? DEFAULT_SOURCE;
	const maxBytes = options.maxBytes ?? YAML_MAX_BYTES;
	if (text.length > maxBytes || new TextEncoder().encode(text).byteLength > maxBytes) {
		throw invalid(source, 'size cap exceeded');
	}
	const doc = parseDocument(text, {
		schema: 'core',
		customTags: [],
		merge: false,
		uniqueKeys: true,
		strict: true,
		prettyErrors: false,
	});
	const problem = doc.errors[0] ?? doc.warnings[0];
	if (problem) {
		throw invalid(source, `${problem.code}: ${problem.message.split('\n')[0]}`, problem);
	}
	// Expanding the aliases once enforces the alias cap on the document itself (alias bomb, SEC-09).
	toPlain(doc, source, options.maxAliasCount);
	return doc;
}

/** Parses YAML text into a plain value with the same safety rules as `parseYamlDocument`. */
export function parseYaml(text: string, options: YamlParseOptions = {}): unknown {
	const doc = parseYamlDocument(text, options);
	return toPlain(doc, options.source ?? DEFAULT_SOURCE, options.maxAliasCount);
}

/** Serializes a Document, keeping its comments and key order. */
export function stringifyYamlDocument(doc: Document): string {
	return doc.toString();
}

/** Serializes a plain value (no aliases, no custom tags). */
export function stringifyYaml(value: unknown): string {
	return stringify(value, { aliasDuplicateObjects: false });
}

/**
 * Adds to `doc` only the keys of `detected` that are absent (recursing into nested mappings). A key that is present,
 * even with an explicit `null`, is a set value: it is kept and, when it differs from detection, listed in `differing`.
 * Throws `CONFIG_INVALID` when the document root is neither empty nor a mapping.
 */
export function mergeAbsent(
	doc: Document,
	detected: Readonly<Record<string, unknown>>,
	options: YamlParseOptions = {},
): MergeAbsentResult {
	const source = options.source ?? DEFAULT_SOURCE;
	const added: string[] = [];
	const differing: DifferingValue[] = [];
	if (doc.contents === null || doc.contents === undefined) {
		doc.contents = doc.createNode({}) as unknown as typeof doc.contents;
	}
	const root = doc.contents;
	if (!isMap(root)) {
		throw invalid(source, 'the document root is not a mapping');
	}
	const current = toPlain(doc, source, options.maxAliasCount) as Record<string, unknown>;
	mergeInto(doc, root, current, detected, '', added, differing);
	return { added, differing, changed: added.length > 0 };
}

function mergeInto(
	doc: Document,
	map: YAMLMap,
	current: Record<string, unknown>,
	detected: Readonly<Record<string, unknown>>,
	prefix: string,
	added: string[],
	differing: DifferingValue[],
): void {
	for (const [key, detectedValue] of Object.entries(detected)) {
		if (detectedValue === undefined) continue;
		const path = prefix ? `${prefix}.${key}` : key;
		if (!map.has(key)) {
			map.set(key, doc.createNode(detectedValue));
			added.push(path);
			continue;
		}
		const node = map.get(key, true);
		const currentValue = current[key];
		if (isMap(node) && isPlainObject(detectedValue) && isPlainObject(currentValue)) {
			mergeInto(doc, node, currentValue, detectedValue, path, added, differing);
			continue;
		}
		if (!deepEqual(currentValue, detectedValue)) {
			differing.push({ key: path, current: currentValue, detected: detectedValue });
		}
	}
}

function toPlain(doc: Document, source: string, maxAliasCount = YAML_MAX_ALIAS_COUNT): unknown {
	try {
		return doc.toJS({ maxAliasCount });
	} catch (error) {
		throw invalid(source, 'alias expansion exceeds the cap', error);
	}
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function deepEqual(a: unknown, b: unknown): boolean {
	if (Object.is(a, b)) return true;
	if (Array.isArray(a) || Array.isArray(b)) {
		if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
		return a.every((item, index) => deepEqual(item, b[index]));
	}
	if (isPlainObject(a) && isPlainObject(b)) {
		const keysA = Object.keys(a);
		const keysB = Object.keys(b);
		if (keysA.length !== keysB.length) return false;
		return keysA.every((key) => Object.hasOwn(b, key) && deepEqual(a[key], b[key]));
	}
	return false;
}
