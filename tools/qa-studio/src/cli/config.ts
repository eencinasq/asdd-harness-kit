/**
 * C07 `qa-studio config --client <cursor|claude-code|claude-desktop> [--project <dir>]` (REQ-010 c1, c2; REQ-007 c6,
 * c8, c9; ADR-010 decision 5; design §6 CLI).
 *
 * Prints what the engineer pastes into a host's MCP configuration: the absolute Node binary and the absolute
 * `bin/qa-studio.mjs`. One entry follows the project the client has open (ADR-010), so the project root is printed
 * per client as `tools/spec-drift/src/cli/client-config.ts` does (re-implemented, not imported, ADR-001): Cursor's own
 * `${workspaceFolder}` variable, `"$PWD"` for the shell that runs the Claude Code command, and nothing for Claude
 * Desktop. `--project <dir>` pins the entry to that directory's absolute path instead. Config goes to stdout, guidance
 * to stderr, including the Playwright MCP `--allowed-origins` value built from the environment allowlist with
 * unreviewed entries marked. Same three clients as `spec-drift config`; VS Code is deferred (sess-qa-studio-029).
 *
 * Wired directly, without Nest (design §2 C07). Starts no server and no process; returns an exit code (0, or 2 for a
 * usage error) instead of exiting.
 */
import { stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeProjectFs } from '../adapters/node-project-fs.ts';
import { parseYaml } from '../adapters/yaml-codec.ts';
import { PROJECT_CONFIG_PATH } from '../application/project-config.schema.ts';
import { type ConfigParser, type EnvironmentAllowlist, loadProjectContext } from '../application/project-context.ts';
import { PROJECT_ROOT_ENV, type ProjectRoot, resolveProjectRoot } from '../application/project-root.ts';
import { QaFault } from '../domain/errors.ts';
import type { ProjectFs } from '../ports/index.ts';

export const CLIENTS = ['cursor', 'claude-code', 'claude-desktop'] as const;
export type Client = (typeof CLIENTS)[number];

/** The MCP server name used in every client shape. */
export const SERVER_NAME = 'qa-studio';

/** `tools/qa-studio/bin/qa-studio.mjs`, two levels above this module (src/cli/). It need not exist yet (TASK-060). */
export const DEFAULT_BIN_PATH = fileURLToPath(new URL('../../bin/qa-studio.mjs', import.meta.url));

/** Cursor's own variable for the open folder: a literal for Cursor to expand, not a JS template. */
// biome-ignore lint/suspicious/noTemplateCurlyInString: Cursor expands ${workspaceFolder} in mcp.json.
export const CURSOR_WORKSPACE = '${workspaceFolder}';

/** The shell variable the printed Claude Code command leaves for the engineer's shell to expand. */
const SHELL_PWD = '$PWD';

/** Where each client reads the configuration (user level, so views render in every project). */
export const WHERE: Record<Client, string> = {
	cursor: '~/.cursor/mcp.json (user level, so the views render); then Cursor Settings → MCP',
	'claude-code': 'run the command in a terminal; check with `claude mcp list`',
	'claude-desktop':
		'~/Library/Application Support/Claude/claude_desktop_config.json (Settings → Developer → Edit Config); then quit and reopen Claude',
};

export function isClient(value: string | undefined): value is Client {
	return value !== undefined && (CLIENTS as readonly string[]).includes(value);
}

const shellQuote = (s: string): string => (/^[\w@%+=:,./-]+$/.test(s) ? s : `'${s.replaceAll("'", `'\\''`)}'`);

export interface ClientConfigInput {
	readonly client: Client;
	/** Absolute Node binary (`process.execPath`), so GUI hosts do not depend on PATH (ADR-007 D3). */
	readonly node: string;
	/** Absolute `bin/qa-studio.mjs`. */
	readonly bin: string;
	/**
	 * Absolute project root to pin as `QA_STUDIO_PROJECT_ROOT` (REQ-007 c6), from `--project`. Absent: the entry follows
	 * the project the client has open (REQ-007 c8, c9).
	 */
	readonly project?: string;
}

/** The client configuration text (ADR-010 decision 5). Pure. */
export function clientConfig(input: ClientConfigInput): string {
	const { client, node, bin, project } = input;
	if (client === 'claude-code') {
		const command = `-- ${shellQuote(node)} ${shellQuote(bin)}`;
		// Pinned: a user-scope entry for that one project. Following: no `--scope user`, because the shell expands $PWD
		// when the command runs, and a user-scope entry would pin every project to that directory.
		const parts =
			project === undefined
				? [`claude mcp add ${SERVER_NAME}`, `-e ${PROJECT_ROOT_ENV}="${SHELL_PWD}"`, command]
				: [`claude mcp add --scope user ${SERVER_NAME}`, `-e ${shellQuote(`${PROJECT_ROOT_ENV}=${project}`)}`, command];
		return parts.join(' \\\n  ');
	}
	const root = project ?? (client === 'cursor' ? CURSOR_WORKSPACE : undefined);
	const entry = { command: node, args: [bin], ...(root === undefined ? {} : { env: { [PROJECT_ROOT_ENV]: root } }) };
	return JSON.stringify({ mcpServers: { [SERVER_NAME]: entry } }, null, 2);
}

/** The Playwright MCP origins guidance (ADR-007 decision 5, RSK-004): one line per item, for stderr. */
export function allowedOriginsGuidance(allowlist: EnvironmentAllowlist): string[] {
	if (allowlist.entries.length === 0) {
		return [
			`Playwright MCP: no origins to allow yet; the environment_allowlist in ${PROJECT_CONFIG_PATH} is ${allowlist.state} (run qa-studio init, then review it).`,
		];
	}
	const origins = allowlist.entries.map((e) => e.origin).join(';');
	const lines = [`Playwright MCP: start it with --allowed-origins "${origins}" (not a security boundary).`];
	for (const origin of allowlist.unreviewed) {
		lines.push(`  ${origin} is unreviewed (reviewed: false in ${PROJECT_CONFIG_PATH}); review it before use.`);
	}
	return lines;
}

export interface ConfigCommandDeps {
	readonly stdout: (text: string) => void;
	readonly stderr: (text: string) => void;
	readonly env: Readonly<Record<string, string | undefined>>;
	/** Absolute working directory. */
	readonly cwd: string;
	/** The running Node binary (`process.execPath`). */
	readonly execPath: string;
	/** Defaults to `DEFAULT_BIN_PATH`. */
	readonly binPath?: string;
	/** Opens P01 over the root; defaults to AD01 `NodeProjectFs.open`. */
	readonly openFs?: (root: string) => ProjectFs | Promise<ProjectFs>;
	/** Defaults to AD07 `parseYaml`. */
	readonly parseConfig?: ConfigParser;
}

/** Reads `--name value` or `--name=value`; `undefined` when absent, `''` when the value is missing. */
function option(argv: readonly string[], name: string): string | undefined {
	const flag = `--${name}`;
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i] as string;
		if (arg === flag) return argv[i + 1] ?? '';
		if (arg.startsWith(`${flag}=`)) return arg.slice(flag.length + 1);
	}
	return undefined;
}

const defaultParseConfig: ConfigParser = (text, source) => parseYaml(text, { source });

const probe = {
	async isDirectory(absolutePath: string): Promise<boolean> {
		try {
			return (await stat(absolutePath)).isDirectory();
		} catch {
			return false;
		}
	},
};

/** Runs `config` with the arguments after the command name. Returns 0, or 2 for a usage error (REQ-010 c2). */
export async function runConfig(argv: readonly string[], deps: ConfigCommandDeps): Promise<number> {
	const client = option(argv, 'client');
	if (!isClient(client)) {
		const given = client === undefined || client === '' ? 'is required' : `"${client}" is not supported`;
		deps.stderr(`qa-studio config: --client ${given}. Accepted values: ${CLIENTS.join(' | ')}.\n`);
		return 2;
	}

	// The CLI rule (flag, else variable, else working directory) names the project whose config the guidance reads.
	// Only the flag pins the printed entry; without it the entry follows the open project (ADR-010 decision 5).
	const flag = option(argv, 'project');
	let project: ProjectRoot;
	try {
		project = await resolveProjectRoot({
			mode: 'cli',
			env: deps.env,
			cwd: deps.cwd,
			probe,
			...(flag === undefined ? {} : { flag }),
		});
	} catch (error) {
		if (!(error instanceof QaFault)) throw error;
		deps.stderr(`qa-studio config: ${error.code}: ${error.message}\n`);
		return 2;
	}

	const node = resolve(deps.cwd, deps.execPath);
	const bin = resolve(deps.cwd, deps.binPath ?? DEFAULT_BIN_PATH);
	const pinned = flag !== undefined;
	deps.stdout(`${clientConfig({ client, node, bin, ...(pinned ? { project: project.root } : {}) })}\n`);

	const guidance = pinned
		? [
				`\nProject root: ${project.root} (from ${project.source}). The entry pins it: this server works on that project only.`,
			]
		: [
				`\nProject root: not pinned. The server follows the project the client has open: ${PROJECT_ROOT_ENV}, else the client's roots, else the working directory. Ask qa_project which one is active; pass --project <dir> to pin one.`,
				...(client === 'claude-code'
					? [
							'Run the command in the project directory: the shell expands $PWD there, and Claude Code registers the entry for that project.',
						]
					: []),
				`The Playwright MCP origins below are those of ${project.root} (from ${project.source}).`,
			];
	guidance.push(`Paste it into: ${WHERE[client]}.`);
	try {
		const fs = await (deps.openFs ?? NodeProjectFs.open)(project.root);
		const context = await loadProjectContext({ project, fs, parseConfig: deps.parseConfig ?? defaultParseConfig });
		if (context.config.status === 'invalid') {
			guidance.push(`${PROJECT_CONFIG_PATH} is invalid (${context.config.keys.join(', ')}).`);
		}
		guidance.push(...allowedOriginsGuidance(context.allowlist));
	} catch (error) {
		if (!(error instanceof QaFault)) throw error;
		guidance.push(`Playwright MCP origins unavailable: ${error.code}: ${error.message}`);
	}
	deps.stderr(`${guidance.join('\n')}\n`);
	return 0;
}
