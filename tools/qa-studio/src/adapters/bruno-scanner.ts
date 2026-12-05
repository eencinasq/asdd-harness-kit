/**
 * AD06 Bruno scanner (design §2 P06/AD06, ADR-009; REQ-005 c1, c3; REQ-008 c1, c5, c8): a static scan of a Bruno
 * collection over the injected `ProjectFs`. Files are read as text only; nothing is evaluated.
 *
 * - `scanTests`: every request `.bru` file under the given locations (a folder or a single file), titled by
 *   `meta { name }` (else the file name) and linked through `meta { tags: [TC-NNN] }` (D05). Environment files
 *   (`<collection>/environments/*.bru`), the collection's `collection.bru` and folder `folder.bru` settings are
 *   config, never tests.
 * - `readConfigs`: the collection found by `bruno.json` (D12), its `bruno.json` and `collection.bru` as
 *   `bruno_collection`, and each environment file as `bruno_environment`, for the D12 extractors (environment names,
 *   variables, base-URL variable, hosts).
 */
import { scanLinks } from '../domain/case-link.ts';
import { detectBrunoCollectionRoot, detectBrunoEnvironmentNames, joinRelative } from '../domain/conventions.ts';
import { QaFault } from '../domain/errors.ts';
import type {
	ConfigFileKind,
	ConfigFileText,
	ProjectFs,
	RelPath,
	ScannedTest,
	TestScanner,
	TestScanOutcome,
	UnreadableFile,
} from '../ports/index.ts';

const BRU = '.bru';
const COLLECTION_FILE = 'bruno.json';
const COLLECTION_SETTINGS = 'collection.bru';
const FOLDER_SETTINGS = 'folder.bru';
const ENVIRONMENTS = 'environments';

function parts(path: RelPath): string[] {
	return path.split('/').filter((p) => p !== '' && p !== '.');
}

function dirOf(path: RelPath): string {
	const p = parts(path);
	return p.length <= 1 ? '.' : p.slice(0, -1).join('/');
}

function baseOf(path: RelPath): string {
	const p = parts(path);
	return p[p.length - 1] ?? '';
}

/** A short redacted reason for a file that could not be read. */
function reasonOf(error: QaFault): string {
	return error.named.find((n) => n.detail !== undefined)?.detail ?? 'unreadable';
}

export class BrunoScanner implements TestScanner {
	readonly framework = 'bruno' as const;

	constructor(private readonly fs: ProjectFs) {}

	async scanTests(locations: readonly RelPath[]): Promise<TestScanOutcome> {
		const found = new Set<RelPath>();
		let truncated = false;
		for (const location of locations) {
			const st = await this.fs.stat(location);
			if (st === null) continue;
			if (st.kind === 'file') {
				if (location.endsWith(BRU)) found.add(parts(location).join('/'));
				continue;
			}
			const walked = await this.fs.walk(location, { suffixes: [BRU] });
			for (const file of walked.files) found.add(file);
			truncated ||= walked.truncated;
		}
		const paths = [...found].sort();
		const config = await this.configPaths(paths);

		const tests: ScannedTest[] = [];
		const unreadable: UnreadableFile[] = [];
		for (const path of paths) {
			if (config.has(path)) continue;
			let text: string;
			try {
				text = await this.fs.readText(path);
			} catch (error) {
				if (!(error instanceof QaFault)) throw error;
				unreadable.push({ path, reason: reasonOf(error) });
				continue;
			}
			const requests = scanLinks(text, 'bruno');
			if (requests.length === 0) {
				tests.push({ framework: 'bruno', path, title: fileTitle(path), caseLinks: [], tags: [] });
				continue;
			}
			for (const request of requests) {
				tests.push({
					framework: 'bruno',
					path,
					title: request.title || fileTitle(path),
					line: request.line,
					caseLinks: [...request.caseIds],
					tags: [...request.tags],
				});
			}
		}
		return { tests, unreadable, truncated };
	}

	async readConfigs(): Promise<readonly ConfigFileText[]> {
		const { files } = await this.fs.walk('.', { suffixes: [COLLECTION_FILE] });
		const collection = detectBrunoCollectionRoot(files);
		if (collection.status !== 'detected') return [];
		const root = collection.value;

		const wanted: { path: RelPath; kind: ConfigFileKind }[] = [
			{ path: joinRelative(root, COLLECTION_FILE), kind: 'bruno_collection' },
		];
		const settings = joinRelative(root, COLLECTION_SETTINGS);
		if ((await this.fs.stat(settings))?.kind === 'file') wanted.push({ path: settings, kind: 'bruno_collection' });
		for (const path of await this.environmentFiles(root)) wanted.push({ path, kind: 'bruno_environment' });

		const configs: ConfigFileText[] = [];
		for (const { path, kind } of wanted) {
			try {
				configs.push({ framework: 'bruno', kind, path, text: await this.fs.readText(path) });
			} catch (error) {
				// An unreadable config file leaves its convention items undetected; the rest is still reported.
				if (!(error instanceof QaFault)) throw error;
			}
		}
		return configs;
	}

	/** `<root>/environments/*.bru` files (D12 environment names), sorted. */
	private async environmentFiles(root: string): Promise<RelPath[]> {
		const folder = joinRelative(root, ENVIRONMENTS);
		const listed = (await this.fs.list(folder)).map((name) => joinRelative(folder, name));
		const names = detectBrunoEnvironmentNames(listed, root);
		if (names.status !== 'detected') return [];
		const files: RelPath[] = [];
		for (const name of names.value) {
			const path = joinRelative(folder, `${name}${BRU}`);
			if ((await this.fs.stat(path))?.kind === 'file') files.push(path);
		}
		return files;
	}

	/** The scanned `.bru` paths that are collection config: environments, `collection.bru`, `folder.bru`. */
	private async configPaths(paths: readonly RelPath[]): Promise<Set<RelPath>> {
		const config = new Set<RelPath>();
		const candidates = new Set<string>();
		for (const path of paths) {
			const base = baseOf(path);
			if (base === FOLDER_SETTINGS) config.add(path);
			else if (base === COLLECTION_SETTINGS) candidates.add(dirOf(path));
			else if (baseOf(dirOf(path)) === ENVIRONMENTS) candidates.add(dirOf(dirOf(path)));
		}
		for (const root of candidates) {
			if ((await this.fs.stat(joinRelative(root, COLLECTION_FILE)))?.kind !== 'file') continue;
			config.add(joinRelative(root, COLLECTION_SETTINGS));
			const names = detectBrunoEnvironmentNames(paths, root);
			if (names.status !== 'detected') continue;
			for (const name of names.value) config.add(joinRelative(joinRelative(root, ENVIRONMENTS), `${name}${BRU}`));
		}
		return config;
	}
}

function fileTitle(path: RelPath): string {
	return baseOf(path).replace(/\.bru$/, '');
}
