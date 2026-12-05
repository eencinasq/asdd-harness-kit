/**
 * C07 `qa-studio init [--project <dir>]` (REQ-008 c1, c2, c3, c5, c6, c7, c8; design §5.7, §6 CLI, ADR-009).
 *
 * Runs A08 init detection, then the A08 init writer, and prints on stdout:
 * - the `Project:` line (ADR-007), the frameworks with their test locations, or "no framework detected" (c1, c7);
 * - the convention set (c5) and the detected hosts, recorded in the config with `reviewed: false` (c8);
 * - what was created or added under `qa/`, and the set values kept although detection differs (c2, c6).
 *
 * Composition root: wires the adapters and services directly, without Nest (design §2 C07). The writer is built without
 * an allowlist; `InitService` confines every target to `qa/` itself (c3). Starts no process and never exits; returns 0,
 * 2 for a usage error or a project root that fails closed with `PROJECT_ROOT_INVALID` (design §3.5), and 1 when the
 * writer refuses (an unparseable existing config, `qa` not a directory, a failed write).
 */
import { stat } from 'node:fs/promises';
import { AtomicFileWriter } from '../adapters/atomic-file-writer.ts';
import { BrunoScanner } from '../adapters/bruno-scanner.ts';
import { NodeProjectFs } from '../adapters/node-project-fs.ts';
import { PlaywrightScanner } from '../adapters/playwright-scanner.ts';
import { mergeAbsent, parseYamlDocument, stringifyYaml, stringifyYamlDocument } from '../adapters/yaml-codec.ts';
import {
	formatInitWrite,
	type InitConfigCodec,
	InitService,
	type InitWriteResult,
} from '../application/init.service.ts';
import { formatInitDetection, InitDetectionService } from '../application/init-detection.service.ts';
import { type ProjectRoot, resolveProjectRoot } from '../application/project-root.ts';
import { QaFault, QaRefusal } from '../domain/errors.ts';
import { createRedactor } from '../domain/redaction.ts';
import type { FileWriter, ProjectFs } from '../ports/index.ts';

const COMMAND = 'qa-studio init';
const ALLOWLIST_KEY = 'environment_allowlist';
export const INIT_USAGE = 'usage: qa-studio init [--project <dir>]';

export interface InitCommandDeps {
	readonly stdout: (text: string) => void;
	readonly stderr: (text: string) => void;
	/** Root fallback (`QA_STUDIO_PROJECT_ROOT`) and the secret values D10 masks. */
	readonly env: Readonly<Record<string, string | undefined>>;
	/** Absolute working directory. */
	readonly cwd: string;
	/** Opens P01 over the root; defaults to AD01 `NodeProjectFs.open`. */
	readonly openFs?: (root: string) => ProjectFs | Promise<ProjectFs>;
	/** Builds the P02 writer for the root; defaults to AD02 `AtomicFileWriter` without an allowlist. */
	readonly openWriter?: (root: string) => FileWriter;
}

/** The init config codec over AD07: comment-keeping merge of absent keys, and plain serialization. */
export const yamlInitConfigCodec: InitConfigCodec = {
	stringify: (value) => stringifyYaml(value),
	mergeAbsent(text, detected, source) {
		const doc = parseYamlDocument(text, { source });
		const result = mergeAbsent(doc, detected, { source });
		return {
			text: result.changed ? stringifyYamlDocument(doc) : text,
			added: result.added,
			differing: result.differing,
			changed: result.changed,
		};
	},
};

const probe = {
	async isDirectory(absolutePath: string): Promise<boolean> {
		try {
			return (await stat(absolutePath)).isDirectory();
		} catch {
			return false;
		}
	},
};

/** Parses `[--project <dir>]` / `[--project=<dir>]`; a string is a usage error message. */
function parseArgs(argv: readonly string[]): { project?: string } | string {
	let project: string | undefined;
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i] as string;
		let value: string | undefined;
		if (arg === '--project') value = argv[++i];
		else if (arg.startsWith('--project=')) value = arg.slice('--project='.length);
		else return `unknown argument "${arg}"`;
		if (value === undefined || value === '') return '--project needs a directory';
		if (project !== undefined) return '--project given twice';
		project = value;
	}
	return project === undefined ? {} : { project };
}

/** Where the detected hosts went: recorded with `reviewed: false` (c8), or not, because a set allowlist is kept (c6). */
function hostsNote(result: InitWriteResult): string {
	const recorded =
		result.configAction === 'created'
			? !result.skipped.some((issue) => issue.key.split('.')[0] === ALLOWLIST_KEY)
			: result.added.includes(ALLOWLIST_KEY);
	return recorded
		? `  (recorded in ${result.configPath} ${ALLOWLIST_KEY} with reviewed: false; review each one)`
		: `  (not recorded: ${result.configPath} already sets ${ALLOWLIST_KEY}, which is kept)`;
}

/** Runs `init` with the arguments after the command name. Returns 0, 1 for a write fault, or 2 for a usage error. */
export async function runInit(argv: readonly string[], deps: InitCommandDeps): Promise<number> {
	const redactor = createRedactor({ env: deps.env });
	const args = parseArgs(argv);
	if (typeof args === 'string') {
		deps.stderr(redactor.redact(`${COMMAND}: ${args}\n${INIT_USAGE}\n`));
		return 2;
	}

	let project: ProjectRoot;
	let fs: ProjectFs;
	try {
		project = await resolveProjectRoot({
			mode: 'cli',
			env: deps.env,
			cwd: deps.cwd,
			probe,
			...(args.project === undefined ? {} : { flag: args.project }),
		});
		fs = await (deps.openFs ?? NodeProjectFs.open)(project.root);
	} catch (error) {
		if (!(error instanceof QaFault || error instanceof QaRefusal)) throw error;
		deps.stderr(redactor.redact(`${COMMAND}: ${error.code}: ${error.message}\n`));
		return 2;
	}

	const detection = new InitDetectionService({
		fs,
		scanners: [new PlaywrightScanner(fs), new BrunoScanner(fs)],
		project,
	});
	const writer = (deps.openWriter ?? ((root: string) => new AtomicFileWriter({ projectRoot: root })))(project.root);
	const service = new InitService({ fs, detection, writer, codec: yamlInitConfigCodec });

	const report = await detection.detect();
	const lines = formatInitDetection(report);
	let result: InitWriteResult | undefined;
	let fault: QaFault | QaRefusal | undefined;
	try {
		result = await service.apply(report);
	} catch (error) {
		if (!(error instanceof QaFault || error instanceof QaRefusal)) throw error;
		fault = error;
	}
	if (report.hosts.length > 0 && result !== undefined) lines.push(hostsNote(result));
	if (result !== undefined) lines.push(...formatInitWrite(result));
	deps.stdout(`${redactor.redact(lines.join('\n'))}\n`);
	if (fault !== undefined) {
		deps.stderr(redactor.redact(`${COMMAND}: ${fault.code}: ${fault.message}\n`));
		return 1;
	}
	return 0;
}
