/**
 * Project root resolution (ADR-007, ADR-010; REQ-007 c6, c8, c9, c10).
 *
 * Application layer: no fs and no `process` reads. The caller injects the environment, the working directory, in
 * server mode the root adopted from the MCP client (`roots/list` is asked by the delivery layer, never here) and a
 * directory probe backed by an adapter.
 *
 * Order:
 * - CLI: `--project <dir>`, else `QA_STUDIO_PROJECT_ROOT`, else the working directory.
 * - Server (ADR-010, the rule of spec-drift's `WorkspaceRoot` and `optionalRoot`, re-implemented): the variable, else
 *   the MCP client's root, else the working directory. A blank variable, or one that still holds an unexpanded `${…}`
 *   placeholder, counts as not set (REQ-007 c9): a host that does not expand `${workspaceFolder}` then follows the
 *   open project instead of failing every tool.
 *
 * Fail closed: a chosen value that still contains an unexpanded `${…}` (CLI) or `$NAME`, that is not absolute
 * (variable), or that is not an existing directory throws QaFault `PROJECT_ROOT_INVALID` naming the value. There is no
 * fallback to the next source.
 */
import { QaFault } from '../domain/errors.ts';

export const PROJECT_ROOT_ENV = 'QA_STUDIO_PROJECT_ROOT';

/** Where the root came from; named in the first line of every summary and in `structuredContent.project`. */
export type ProjectRootSource = 'flag' | 'env' | 'client-roots' | 'cwd';

export interface ProjectRoot {
	readonly root: string;
	readonly source: ProjectRootSource;
}

/** Tiny existence check injected by the caller (an adapter over `fs.stat`). */
export interface ProjectRootProbe {
	isDirectory(absolutePath: string): Promise<boolean>;
}

interface CommonInput {
	/** The process environment, injected (never read from `process` here). */
	readonly env: Readonly<Record<string, string | undefined>>;
	/** The working directory, absolute; base for a relative `--project`, and the last root of both modes. */
	readonly cwd: string;
	readonly probe: ProjectRootProbe;
}

export interface CliProjectRootInput extends CommonInput {
	readonly mode: 'cli';
	/** The raw `--project` value, when the flag was given. */
	readonly flag?: string;
}

export interface ServerProjectRootInput extends CommonInput {
	readonly mode: 'server';
	/** The first `file://` root the MCP client reported, as an absolute path; absent when it reported none (REQ-007 c8). */
	readonly clientRoot?: string;
}

export type ProjectRootInput = CliProjectRootInput | ServerProjectRootInput;

const UNEXPANDED_PLACEHOLDER = /\$\{[^}]*\}/;
const UNEXPANDED_VARIABLE = /\$\{[^}]*\}|\$[A-Za-z_][A-Za-z0-9_]*/;

/** True when the value still holds a shell or host placeholder such as `${workspaceFolder}` or `$HOME`. */
export function containsUnexpandedVariable(value: string): boolean {
	return UNEXPANDED_VARIABLE.test(value);
}

export async function resolveProjectRoot(input: ProjectRootInput): Promise<ProjectRoot> {
	if (input.mode === 'cli' && input.flag !== undefined) {
		return validate(input.flag, 'flag', input);
	}
	const variable = input.env[PROJECT_ROOT_ENV];
	if (
		variable !== undefined &&
		variable.trim() !== '' &&
		!(input.mode === 'server' && isUnexpandedHostValue(variable))
	) {
		return validate(variable, 'env', input);
	}
	if (input.mode === 'server' && input.clientRoot !== undefined) {
		return validate(input.clientRoot, 'client-roots', input);
	}
	return validate(input.cwd, 'cwd', input);
}

/** A value the host passed verbatim because it expands no `${…}` there: it names no folder (REQ-007 c9). */
function isUnexpandedHostValue(value: string): boolean {
	return UNEXPANDED_PLACEHOLDER.test(value);
}

async function validate(value: string, source: ProjectRootSource, input: ProjectRootInput): Promise<ProjectRoot> {
	if (value.trim() === '') {
		throw invalid(value, source, 'is empty');
	}
	if (containsUnexpandedVariable(value)) {
		throw invalid(value, source, 'contains an unexpanded variable');
	}
	let candidate: string;
	if (isAbsolutePath(value)) {
		candidate = normalizePath(value);
	} else if (source === 'flag') {
		candidate = normalizePath(joinPath(input.cwd, value));
	} else {
		throw invalid(value, source, 'is not an absolute path');
	}
	let isDirectory: boolean;
	try {
		isDirectory = await input.probe.isDirectory(candidate);
	} catch (cause) {
		throw invalid(value, source, 'cannot be read', cause);
	}
	if (!isDirectory) {
		throw invalid(value, source, 'is not an existing directory');
	}
	return { root: candidate, source };
}

function invalid(value: string, source: ProjectRootSource, reason: string, cause?: unknown): QaFault {
	const origin = SOURCE_LABEL[source];
	return new QaFault(
		'PROJECT_ROOT_INVALID',
		`Project root from ${origin} ${reason}: "${value}". QA Studio does not fall back to another root.`,
		[{ kind: 'value', name: value, detail: origin }],
		cause === undefined ? undefined : { cause },
	);
}

const SOURCE_LABEL: Record<ProjectRootSource, string> = {
	flag: '--project',
	env: PROJECT_ROOT_ENV,
	'client-roots': "the MCP client's roots",
	cwd: 'the working directory',
};

const WINDOWS_DRIVE = /^[A-Za-z]:[\\/]/;

function isAbsolutePath(value: string): boolean {
	return value.startsWith('/') || value.startsWith('\\\\') || WINDOWS_DRIVE.test(value);
}

function separatorOf(path: string): '/' | '\\' {
	return path.startsWith('/') ? '/' : '\\';
}

function joinPath(base: string, relative: string): string {
	return `${base}${separatorOf(base)}${relative}`;
}

/** Collapses `.`, `..`, repeated and trailing separators of an absolute path, keeping its own separator style. */
function normalizePath(path: string): string {
	const separator = separatorOf(path);
	let prefix: string;
	let rest: string;
	if (path.startsWith('\\\\')) {
		prefix = '\\\\';
		rest = path.slice(2);
	} else if (WINDOWS_DRIVE.test(path)) {
		prefix = `${path.slice(0, 2)}\\`;
		rest = path.slice(3);
	} else {
		prefix = '/';
		rest = path.slice(1);
	}
	const segments: string[] = [];
	for (const segment of rest.split(/[\\/]+/)) {
		if (segment === '' || segment === '.') continue;
		if (segment === '..') {
			segments.pop();
			continue;
		}
		segments.push(segment);
	}
	return prefix + segments.join(separator);
}
