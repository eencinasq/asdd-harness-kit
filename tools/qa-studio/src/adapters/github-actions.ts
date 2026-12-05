/**
 * AD04 GitHub Actions artifact source (design §2 P04/AD04, §3.5, §7; REQ-004 c2, c11).
 *
 * - GitHub REST through an injected `fetch` (default: the global one). Lists the run's artifacts, downloads each zip
 *   into memory and unzips it with `fflate`, keeping only result and report entries (Allure `*-result.json`, Bruno
 *   `.json` / `.xml` reports). Nothing is written to disk, and entry names are never used as file-system paths.
 * - The token comes from `GITHUB_TOKEN`, else `GH_TOKEN`, of an injected environment (default `process.env`). It is
 *   sent only to `api.github.com`: redirects are followed by hand, and a hop to any other host (the signed blob URL of
 *   an artifact download) goes without it. Only `https` hops are followed. The token never appears in a result, error
 *   or fault: messages are fixed texts, response bodies are never echoed, and names from GitHub pass through D10.
 * - Caps (design §7): 50 MB per artifact (reported size and streamed body), 10 MB per entry, 20,000 entries, plus a
 *   total decompressed cap per artifact. An artifact over a cap, expired, or unreadable is skipped with a reason.
 * - Faults: `GITHUB_AUTH_MISSING` (no token, token rejected or without access) and `GITHUB_RUN_NOT_FOUND` name the run,
 *   never the token. A rate limit (429, or 403 with `x-ratelimit-remaining: 0`) or a 5xx, on the listing or a download,
 *   is `UPSTREAM_UNAVAILABLE` naming the run (TL sess-qa-studio-329); its fixed message carries a retry hint only as a
 *   number of seconds, from `retry-after` or `x-ratelimit-reset`, when GitHub sends one. A network error (fetch throws)
 *   stays `INTERNAL` naming the run: design §3.5 names no network failure. No fault carries a cause.
 */
import { unzipSync } from 'fflate';
import { QaFault } from '../domain/errors.ts';
import { createRedactor, type Redactor, redact } from '../domain/redaction.ts';
import type {
	ArtifactFetchRequest,
	ArtifactFetchResult,
	ArtifactSource,
	FetchedArtifact,
	GithubRunRef,
	InMemoryEntry,
	ProjectFs,
} from '../ports/index.ts';

const KB = 1024;
const MB = 1024 * KB;

/** Maximum size of one artifact zip, as reported by the API and as downloaded (design §7). */
export const MAX_ARTIFACT_BYTES = 50 * MB;
/** Maximum uncompressed size of one kept zip entry (design §7). */
export const MAX_ENTRY_BYTES = 10 * MB;
/** Maximum number of entries in one artifact zip (design §7). */
export const MAX_ENTRIES = 20_000;
/** Maximum total uncompressed size of the kept entries of one artifact (zip-bomb guard). */
export const MAX_TOTAL_ENTRY_BYTES = 200 * MB;

/** The only host that receives the token. */
export const GITHUB_API_HOST = 'api.github.com';
const API_BASE = `https://${GITHUB_API_HOST}`;
/** Environment variables read for the token, in order (REQ-004 c11). */
export const TOKEN_ENV_NAMES = ['GITHUB_TOKEN', 'GH_TOKEN'] as const;

const MAX_REDIRECTS = 5;
const MAX_LISTING_BYTES = 5 * MB;
const MAX_LISTING_PAGES = 10;
const PER_PAGE = 100;
const REDIRECT_STATUSES: ReadonlySet<number> = new Set([301, 302, 303, 307, 308]);

const OWNER = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const REPO = /^[A-Za-z0-9._-]{1,100}$/;
const RUN_URL = /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/actions\/runs\/(\d+)(?:[/?#].*)?$/;
const OWNER_REPO_ID = /^([^/\s#]+)\/([^/\s#]+)#(\d+)$/;
const BARE_ID = /^#?(\d+)$/;
const SCP_REMOTE = /^[^@\s]+@github\.com:([^/]+)\/([^/]+?)(?:\.git)?\/?$/;
const URL_REMOTE = /^(?:https?|ssh|git):\/\/(?:[^@/]+@)?github\.com(?::\d+)?\/([^/]+)\/([^/]+?)(?:\.git)?\/?$/;
const ALLURE_SIDE_FILE = /-(?:container|attachment)\.json$|-attachment\.[^/]*$/;

export interface Repository {
	readonly owner: string;
	readonly repo: string;
}

export interface GithubActionsOptions {
	/** HTTP client; defaults to the global `fetch`. */
	readonly fetch?: typeof fetch;
	/** Environment to read the token from; defaults to `process.env`. */
	readonly env?: Readonly<Record<string, string | undefined>>;
	readonly maxArtifactBytes?: number;
	readonly maxEntryBytes?: number;
	readonly maxEntries?: number;
	readonly maxTotalEntryBytes?: number;
	/** Clock in epoch milliseconds, for the `x-ratelimit-reset` hint; defaults to `Date.now`. */
	readonly now?: () => number;
}

// ---- run reference ---------------------------------------------------------------------------------------------------

function repository(owner: string | undefined, repo: string | undefined): Repository | null {
	if (owner === undefined || repo === undefined) return null;
	if (!OWNER.test(owner) || !REPO.test(repo) || repo === '.' || repo === '..') return null;
	return { owner, repo };
}

function runId(text: string | undefined): number | null {
	const id = Number(text);
	return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function runRef(repo: Repository | null, id: string | undefined): GithubRunRef | null {
	const n = runId(id);
	return repo && n !== null ? { owner: repo.owner, repo: repo.repo, runId: n } : null;
}

/**
 * Parses a run URL (`https://github.com/<owner>/<repo>/actions/runs/<id>[/...]`), `<owner>/<repo>#<id>`, or a bare
 * `<id>` / `#<id>` against `defaultRepo`. Returns `null` for anything else.
 */
export function parseRunRef(input: string, defaultRepo?: Repository | null): GithubRunRef | null {
	const text = input.trim();
	const url = RUN_URL.exec(text);
	if (url) return runRef(repository(url[1], url[2]), url[3]);
	const short = OWNER_REPO_ID.exec(text);
	if (short) return runRef(repository(short[1], short[2]), short[3]);
	const bare = BARE_ID.exec(text);
	if (bare && defaultRepo) return runRef(repository(defaultRepo.owner, defaultRepo.repo), bare[1]);
	return null;
}

/** The GitHub repository of a remote URL (scp-like, https, ssh or git URL on github.com), or `null`. */
export function parseRemoteRepository(url: string): Repository | null {
	const text = url.trim();
	const m = SCP_REMOTE.exec(text) ?? URL_REMOTE.exec(text);
	return m ? repository(m[1], m[2]) : null;
}

/** Reads the default repository from the `origin` remote of `.git/config` (explicit dot-path read), or `null`. */
export async function readDefaultRepository(fs: ProjectFs): Promise<Repository | null> {
	let text: string;
	try {
		text = await fs.readText('.git/config');
	} catch {
		return null;
	}
	let inOrigin = false;
	for (const raw of text.split(/\r?\n/)) {
		const line = raw.trim();
		if (line.startsWith('[')) {
			inOrigin = /^\[\s*remote\s+"origin"\s*\]$/.test(line);
			continue;
		}
		if (!inOrigin) continue;
		const m = /^url\s*=\s*(.+)$/.exec(line);
		if (m?.[1]) return parseRemoteRepository(m[1]);
	}
	return null;
}

/** Parses a run reference, using the origin remote for a bare id. Throws `GITHUB_RUN_NOT_FOUND` naming the input. */
export async function resolveRunRef(input: string, fs: ProjectFs): Promise<GithubRunRef> {
	const direct = parseRunRef(input);
	if (direct) return direct;
	const ref = BARE_ID.test(input.trim()) ? parseRunRef(input, await readDefaultRepository(fs)) : null;
	if (ref) return ref;
	throw new QaFault(
		'GITHUB_RUN_NOT_FOUND',
		'not a GitHub Actions run: give a run URL, owner/repo#id, or an id with a github.com origin remote',
		[{ kind: 'run', name: redact(input.trim().slice(0, 200)) }],
	);
}

/** `owner/repo#id`, the run as faults and results name it. */
export function runLabel(run: GithubRunRef): string {
	return `${run.owner}/${run.repo}#${run.runId}`;
}

/** Whether a zip entry is a result or report this tool reads (Allure results, Bruno JSON / JUnit reports). */
export function isResultEntryName(name: string): boolean {
	if (name.endsWith('/')) return false;
	const lower = name.toLowerCase();
	if (ALLURE_SIDE_FILE.test(lower)) return false;
	return lower.endsWith('.json') || lower.endsWith('.xml');
}

// ---- adapter ---------------------------------------------------------------------------------------------------------

interface ListedArtifact {
	readonly id: number;
	readonly name: string;
	readonly size: number;
	readonly expired: boolean;
}

type Fetched = { readonly response: Response } | { readonly failure: string };
type Named = readonly { kind: 'run'; name: string }[];

const SECONDS = /^\d{1,10}$/;
/** Longest retry hint reported; anything beyond is not a plausible GitHub hint. */
const MAX_HINT_SECONDS = 24 * 60 * 60;
type Body = { readonly bytes: Uint8Array } | { readonly over: true };

class CapExceeded extends Error {}

function formatBytes(bytes: number): string {
	if (bytes % MB === 0) return `${bytes / MB} MB`;
	if (bytes % KB === 0) return `${bytes / KB} KB`;
	return `${bytes} bytes`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toListed(value: unknown): ListedArtifact | null {
	if (!isRecord(value)) return null;
	const { id, name, size_in_bytes: size, expired } = value;
	if (typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0 || typeof name !== 'string') return null;
	return { id, name, size: typeof size === 'number' ? size : 0, expired: expired === true };
}

/** Reads a body into memory, stopping as soon as it passes `cap` bytes. */
async function readCapped(response: Response, cap: number): Promise<Body> {
	const declared = Number(response.headers.get('content-length'));
	if (Number.isFinite(declared) && declared > cap) {
		await response.body?.cancel().catch(() => undefined);
		return { over: true };
	}
	if (!response.body) return { bytes: new Uint8Array() };
	const reader = response.body.getReader();
	const chunks: Uint8Array[] = [];
	let total = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		total += value.length;
		if (total > cap) {
			await reader.cancel().catch(() => undefined);
			return { over: true };
		}
		chunks.push(value);
	}
	const bytes = new Uint8Array(total);
	let offset = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, offset);
		offset += chunk.length;
	}
	return { bytes };
}

/** P04 over the GitHub REST API. */
export class GithubActionsArtifactSource implements ArtifactSource {
	readonly #fetch: typeof fetch;
	readonly #env: Readonly<Record<string, string | undefined>>;
	readonly #redactor: Redactor;
	readonly #maxArtifactBytes: number;
	readonly #maxEntryBytes: number;
	readonly #maxEntries: number;
	readonly #maxTotalEntryBytes: number;
	readonly #now: () => number;

	constructor(options: GithubActionsOptions = {}) {
		this.#fetch = options.fetch ?? globalThis.fetch;
		this.#env = options.env ?? process.env;
		this.#redactor = createRedactor({ env: this.#env, credentialNames: [...TOKEN_ENV_NAMES] });
		this.#maxArtifactBytes = options.maxArtifactBytes ?? MAX_ARTIFACT_BYTES;
		this.#maxEntryBytes = options.maxEntryBytes ?? MAX_ENTRY_BYTES;
		this.#maxEntries = options.maxEntries ?? MAX_ENTRIES;
		this.#maxTotalEntryBytes = options.maxTotalEntryBytes ?? MAX_TOTAL_ENTRY_BYTES;
		this.#now = options.now ?? Date.now;
	}

	async fetchRun(request: ArtifactFetchRequest): Promise<ArtifactFetchResult> {
		const { run, signal } = request;
		const label = runLabel(run);
		if (!repository(run.owner, run.repo) || runId(String(run.runId)) === null) {
			throw new QaFault('GITHUB_RUN_NOT_FOUND', 'not a valid GitHub Actions run reference', [
				{ kind: 'run', name: redact(label.slice(0, 200)) },
			]);
		}
		const token = this.#token();
		if (token === undefined) {
			throw new QaFault('GITHUB_AUTH_MISSING', 'no GitHub token: set GITHUB_TOKEN or GH_TOKEN in the environment', [
				{ kind: 'run', name: label },
			]);
		}

		const listed = await this.#list(run, label, token, signal);
		const wanted = new Set(request.artifactNames);
		const artifacts: FetchedArtifact[] = [];
		const skipped: { name: string; reason: string }[] = [];
		const seen = new Set<string>();
		for (const item of listed) {
			if (wanted.size > 0 && !wanted.has(item.name)) continue;
			seen.add(item.name);
			const name = this.#redactor.redact(item.name);
			if (item.expired) {
				skipped.push({ name, reason: 'expired' });
				continue;
			}
			if (item.size > this.#maxArtifactBytes) {
				skipped.push({ name, reason: `over the ${formatBytes(this.#maxArtifactBytes)} artifact cap` });
				continue;
			}
			const outcome = await this.#download(run, item, token, signal, label);
			if ('reason' in outcome) skipped.push({ name, reason: outcome.reason });
			else artifacts.push({ name, entries: outcome.entries });
		}
		for (const name of request.artifactNames) {
			if (!seen.has(name)) skipped.push({ name: this.#redactor.redact(name), reason: 'not in the run' });
		}
		return { run, artifacts, skipped };
	}

	#token(): string | undefined {
		for (const name of TOKEN_ENV_NAMES) {
			const value = this.#env[name]?.trim();
			if (value) return value;
		}
		return undefined;
	}

	/** One request, following `https` redirects by hand; the token goes only to {@link GITHUB_API_HOST}. */
	async #request(start: string, token: string, signal: AbortSignal | undefined): Promise<Fetched> {
		let url = new URL(start);
		for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
			if (url.protocol !== 'https:') return { failure: 'redirect not allowed' };
			const headers: Record<string, string> = {
				accept: 'application/vnd.github+json',
				'x-github-api-version': '2022-11-28',
				'user-agent': 'qa-studio',
			};
			if (url.host === GITHUB_API_HOST) headers.authorization = `Bearer ${token}`;
			let response: Response;
			try {
				response = await this.#fetch(url.href, { headers, redirect: 'manual', signal });
			} catch {
				return { failure: signal?.aborted ? 'cancelled' : 'network error' };
			}
			if (!REDIRECT_STATUSES.has(response.status)) return { response };
			await response.body?.cancel().catch(() => undefined);
			const location = response.headers.get('location');
			if (!location) return { failure: 'redirect not allowed' };
			try {
				url = new URL(location, url);
			} catch {
				return { failure: 'redirect not allowed' };
			}
		}
		return { failure: 'too many redirects' };
	}

	async #list(
		run: GithubRunRef,
		label: string,
		token: string,
		signal: AbortSignal | undefined,
	): Promise<ListedArtifact[]> {
		const named = [{ kind: 'run' as const, name: label }];
		const base = `${API_BASE}/repos/${encodeURIComponent(run.owner)}/${encodeURIComponent(run.repo)}/actions/runs/${run.runId}/artifacts`;
		const out: ListedArtifact[] = [];
		for (let page = 1; page <= MAX_LISTING_PAGES; page += 1) {
			const fetched = await this.#request(`${base}?per_page=${PER_PAGE}&page=${page}`, token, signal);
			if ('failure' in fetched) {
				throw new QaFault('INTERNAL', `GitHub request failed (${fetched.failure})`, named);
			}
			const { response } = fetched;
			if (!response.ok) {
				await response.body?.cancel().catch(() => undefined);
				throw this.#statusFault(response, named);
			}
			const body = await readCapped(response, MAX_LISTING_BYTES);
			let parsed: unknown;
			try {
				if ('over' in body) throw new Error('too large');
				parsed = JSON.parse(new TextDecoder().decode(body.bytes));
			} catch {
				throw new QaFault('INTERNAL', 'GitHub returned an unreadable artifact listing', named);
			}
			const items = isRecord(parsed) && Array.isArray(parsed.artifacts) ? parsed.artifacts : [];
			for (const item of items) {
				const listed = toListed(item);
				if (listed) out.push(listed);
			}
			const total = isRecord(parsed) && typeof parsed.total_count === 'number' ? parsed.total_count : 0;
			if (items.length < PER_PAGE || page * PER_PAGE >= total) break;
		}
		return out;
	}

	#statusFault(response: Response, named: Named): QaFault {
		const { status } = response;
		if (status === 404) return new QaFault('GITHUB_RUN_NOT_FOUND', 'GitHub Actions run not found (HTTP 404)', named);
		if (status === 401) return new QaFault('GITHUB_AUTH_MISSING', 'the GitHub token was rejected (HTTP 401)', named);
		const upstream = this.#upstreamFault(response, named);
		if (upstream) return upstream;
		if (status === 403) {
			return new QaFault('GITHUB_AUTH_MISSING', 'the GitHub token has no access to the run (HTTP 403)', named);
		}
		return new QaFault('INTERNAL', `GitHub answered HTTP ${status}`, named);
	}

	/** `UPSTREAM_UNAVAILABLE` for a rate limit or a 5xx, else `null`. The message is fixed text plus numbers only. */
	#upstreamFault(response: Response, named: Named): QaFault | null {
		const { status } = response;
		const limited = status === 429 || (status === 403 && response.headers.get('x-ratelimit-remaining') === '0');
		if (!limited && (status < 500 || status > 599)) return null;
		const what = limited ? 'GitHub rate limit reached' : 'GitHub is unavailable';
		const wait = this.#retryHint(response);
		const hint = wait === null ? '' : `; retry in ${wait} s`;
		return new QaFault('UPSTREAM_UNAVAILABLE', `${what} (HTTP ${status})${hint}`, named);
	}

	/** Seconds to wait, from `retry-after` (seconds) or `x-ratelimit-reset` (epoch seconds); `null` when absent. */
	#retryHint(response: Response): number | null {
		const after = response.headers.get('retry-after')?.trim();
		if (after !== undefined && SECONDS.test(after)) return Math.min(Number(after), MAX_HINT_SECONDS);
		const reset = response.headers.get('x-ratelimit-reset')?.trim();
		if (reset === undefined || !SECONDS.test(reset)) return null;
		const wait = Math.ceil(Number(reset) - this.#now() / 1000);
		return Math.min(Math.max(wait, 0), MAX_HINT_SECONDS);
	}

	async #download(
		run: GithubRunRef,
		item: ListedArtifact,
		token: string,
		signal: AbortSignal | undefined,
		label: string,
	): Promise<{ readonly entries: InMemoryEntry[] } | { readonly reason: string }> {
		const url = `${API_BASE}/repos/${encodeURIComponent(run.owner)}/${encodeURIComponent(run.repo)}/actions/artifacts/${item.id}/zip`;
		const fetched = await this.#request(url, token, signal);
		if ('failure' in fetched) return { reason: `download failed (${fetched.failure})` };
		const { response } = fetched;
		if (!response.ok) {
			await response.body?.cancel().catch(() => undefined);
			const upstream = this.#upstreamFault(response, [{ kind: 'run', name: label }]);
			if (upstream) throw upstream;
			return { reason: `download failed (HTTP ${response.status})` };
		}
		let body: Body;
		try {
			body = await readCapped(response, this.#maxArtifactBytes);
		} catch {
			return { reason: 'download failed (network error)' };
		}
		if ('over' in body) return { reason: `over the ${formatBytes(this.#maxArtifactBytes)} artifact cap` };
		return this.#unzip(body.bytes);
	}

	/** Unzips in memory, keeping result and report entries; entry names stay plain strings, never paths. */
	#unzip(zip: Uint8Array): { readonly entries: InMemoryEntry[] } | { readonly reason: string } {
		let count = 0;
		let total = 0;
		let files: Record<string, Uint8Array>;
		try {
			files = unzipSync(zip, {
				filter: (file) => {
					count += 1;
					if (count > this.#maxEntries) throw new CapExceeded(`over the ${this.#maxEntries} entries cap`);
					if (!isResultEntryName(file.name)) return false;
					if (file.compression !== 0 && file.compression !== 8) return false;
					if (file.originalSize > this.#maxEntryBytes || file.size > this.#maxEntryBytes) {
						throw new CapExceeded(`an entry is over the ${formatBytes(this.#maxEntryBytes)} entry cap`);
					}
					total += file.originalSize;
					if (total > this.#maxTotalEntryBytes) {
						throw new CapExceeded(`over the ${formatBytes(this.#maxTotalEntryBytes)} total entry cap`);
					}
					return true;
				},
			});
		} catch (error) {
			return { reason: error instanceof CapExceeded ? error.message : 'invalid zip' };
		}
		const entries: InMemoryEntry[] = [];
		for (const [name, bytes] of Object.entries(files)) {
			if (bytes.length > this.#maxEntryBytes) {
				return { reason: `an entry is over the ${formatBytes(this.#maxEntryBytes)} entry cap` };
			}
			entries.push({ name, bytes });
		}
		entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
		return { entries };
	}
}
