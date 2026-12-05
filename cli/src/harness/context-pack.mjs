#!/usr/bin/env node
/**
 * context-pack.mjs — `asdd context <slice-id|query…> [--budget <n>] [--json]`: a budgeted spec-vs-code Context pack
 * for a slice or a query (design §6, ADR-006). Read-only; not vendored.
 *
 *   node cli/src/harness/context-pack.mjs <slice-id|query…> [--budget <n>] [--json]
 */
import { execFile, spawnSync } from 'node:child_process';
import { closeSync, existsSync, openSync, readFileSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { parseCommand, runMain, usage, UsageError } from './commands.mjs';
import { checkKnowledgeIndex } from './knowledge-check.mjs';
import { KNOWLEDGE_DIR } from './knowledge-lib.mjs';
import { lexicalScore, tokenize } from './knowledge-query.mjs';
import { openStore as openKnowledgeStore } from './knowledge-store.mjs';
import { EVIDENCE_HASH_RE, evidenceHash, fileLister, scopeFiles } from './scope-lib.mjs';
import { normalizeScopePath } from './validators/paths.mjs';

const NAME = 'context';
const DEFAULT_BUDGET = '8000';
const BUDGET_RE = /^[1-9][0-9]*$/;

const usageError = (message) => new UsageError(`${message}\nusage: ${usage(NAME)} (asdd ${NAME} --help)`);

/** The slice ids of `.harness/state/registry.json`; empty when it is missing or unparseable. */
function registrySliceIds(root) {
  try {
    const registry = JSON.parse(readFileSync(join(root, '.harness', 'state', 'registry.json'), 'utf8'));
    return new Set((registry?.slices ?? []).map((s) => s?.slice_id).filter((id) => typeof id === 'string'));
  } catch {
    return new Set();
  }
}

/** How often `--budget` (or `--budget=…`) appears before a `--` terminator (U7). */
function budgetCount(argv) {
  const end = argv.indexOf('--');
  return (end < 0 ? argv : argv.slice(0, end)).filter((a) => a === '--budget' || a.startsWith('--budget=')).length;
}

/**
 * argv → { argument, mode, terms, budget, json }. U1–U4 and U8 come from parseCommand; U5–U7 are raised here
 * (design §6.3). Slice mode when the argument is a registry slice_id (terms: the id split on `-`), else query mode
 * (terms: the argument split on whitespace).
 */
export function parseContextArgs(argv, root) {
  const { values, args } = parseCommand(NAME, argv);
  const argument = args.target.join(' ');
  if (!argument.trim()) throw usageError('the argument is empty');
  if (budgetCount(argv) > 1) throw usageError('--budget given more than once');
  const raw = values.budget ?? DEFAULT_BUDGET;
  const budget = Number(raw);
  if (!BUDGET_RE.test(raw) || budget > Number.MAX_SAFE_INTEGER) {
    throw usageError(`--budget must be a positive integer, got ${JSON.stringify(raw)}`);
  }
  const mode = registrySliceIds(root).has(argument) ? 'slice' : 'query';
  const terms = mode === 'slice' ? argument.split('-').filter(Boolean) : argument.split(/\s+/).filter(Boolean);
  return { argument, mode, terms, budget, json: Boolean(values.json) };
}

const KNOWLEDGE_SOURCE = 'Knowledge index';
/** Query mode keeps this many spec-side hits (design §3.3). */
export const SPEC_HITS = 25;
const SPEC_SIDE = /^(req|ac|spec):/;

/** Id order by UTF-16 code units, locale-independent (REQ-010). */
const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * The spec doc types whose `spec:` items are Report items (domain model "Context pack query hygiene"; REQ-002 AC1).
 */
export const REPORT_DOC_TYPES = Object.freeze(['measurement', 'spec-coverage-report', 'spec-validation-report', 'code-review-report']);

/** A Report item: a `spec:` item whose doc type is one of REPORT_DOC_TYPES. */
export const isReportItem = (item) => item?.type === 'spec' && REPORT_DOC_TYPES.includes(item.doc_type);

/** The doc type of a spec doc chunk node `spec:<slice>:<docType>`; null for any other node shape. */
const docTypeOf = (node) => {
  const parts = typeof node === 'string' ? node.split(':') : [];
  return parts.length === 3 && parts[0] === 'spec' && parts[2] ? parts[2] : null;
};

/**
 * A spec-side Pack item from its Knowledge chunk: id is the chunk id without `chunk:`, excerpt is the chunk text,
 * doc_type comes from the chunk node (`spec:<slice>:<docType>`, else null). doc_type is internal: itemText/itemJson
 * never print it.
 */
export function specItem(chunk, score) {
  const id = chunk.id.replace(/^chunk:/, '');
  return {
    id,
    type: id.slice(0, id.indexOf(':')),
    verdict: null,
    labels: [],
    score,
    parents: [],
    excerpt: chunk.text,
    doc_type: docTypeOf(chunk.node),
  };
}

/**
 * Spec-side items (design §3.3, ADR-001). Slice mode: every req:/ac:/spec: chunk of the slice, score 0. Query mode:
 * lexicalScore over every such chunk, hits with score > 0, score descending then id ascending, top SPEC_HITS.
 * One item per id (Pack item identity): the first chunk with an id wins.
 */
async function specItems(store, opts) {
  const pool = (await store.chunksForSearch(opts.mode === 'slice' ? opts.argument : undefined)).filter(
    (c) => typeof c?.node === 'string' && SPEC_SIDE.test(c.node) && typeof c.id === 'string'
  );
  const tokens = opts.mode === 'slice' ? null : tokenize(opts.argument);
  const items = new Map();
  for (const chunk of pool) {
    const item = specItem(chunk, tokens ? lexicalScore(tokens, chunk.text) : 0);
    if (tokens && !(item.score > 0)) continue;
    if (!items.has(item.id)) items.set(item.id, item);
  }
  const sorted = [...items.values()].sort((a, b) => b.score - a.score || byId(a, b));
  return tokens ? sorted.slice(0, SPEC_HITS) : sorted;
}

const INVALID_SCOPE = 'invalid scope path';
const isEnvPath = (p) => p.slice(p.lastIndexOf('/') + 1).startsWith('.env');
const isGlob = (p) => p.includes('*') || p.includes('?');

/** One file lister per run (design §3.3); git is detected with `rev-parse --is-inside-work-tree`. */
function runLister(root) {
  let lister = null;
  return (prefix) => {
    if (!lister) {
      const git = spawnSync('git', ['rev-parse', '--is-inside-work-tree'], { cwd: root, encoding: 'utf8', shell: false });
      lister = fileLister(root, git.status === 0 && git.stdout.trim() === 'true');
    }
    return lister(prefix);
  };
}

/**
 * The files one normalized scope entry covers: `[{ path, missing }]`. A missing literal path is one missing file; a
 * `.env*` literal is checked with existsSync only, never stat-ed or opened (§7); a directory or glob goes through
 * scopeFiles (which lists paths and opens no file).
 */
function expandScope(root, scope, lister) {
  if (!isGlob(scope) && (isEnvPath(scope) || !existsSync(join(root, scope)))) {
    return [{ path: scope, missing: !existsSync(join(root, scope)) }];
  }
  return scopeFiles(root, [scope], lister).map((path) => ({ path, missing: false }));
}

/** The slice of a spec-side item id `req:<slice>:…`, `ac:<slice>:…`, `spec:<slice>:…`. */
const sliceOfItem = (item) => item.id.split(':')[1];

/**
 * The trace side (design §3.3): Requirement → Features (IMPLEMENTS_REQ, dangling `from` ignored) → covered files
 * (OWNS entries through normalizeScopePath). Returns the new Pack items, the `invalid scope path` notices of the
 * Pack's Features, the owned-file set over every Feature node of the store, `features`: every expanded Feature
 * (`{ node, scopes, files }` by feature node id), for the evidence and owner facts of gather, and `requirements`:
 * slice id → (requirement node id → sorted ids of its existing Features) for every Requirement of each slice with a
 * spec-side item (TASK-010, §3.4 step 5).
 */
async function traceItems(root, store, specSide, lister) {
  const expanded = new Map(); // feature node id → { node, scopes, invalid, files: [{ path, missing }] }
  const expandFeature = async (featId) => {
    if (expanded.has(featId)) return expanded.get(featId);
    const node = await store.nodeById(featId);
    let result = null;
    if (node) {
      const scopes = [];
      let invalid = 0;
      for (const edge of await store.edgesIncident(featId)) {
        if (edge?.rel !== 'OWNS' || edge.from !== featId || typeof edge.to !== 'string') continue;
        const scope = normalizeScopePath(edge.to.startsWith('file:') ? edge.to.slice('file:'.length) : null);
        if (scope === null) invalid += 1; // the entry text is never kept, joined, or stat-ed (REQ-002 AC3)
        else if (!scopes.includes(scope)) scopes.push(scope);
      }
      const files = new Map();
      for (const scope of scopes) for (const f of expandScope(root, scope, lister)) if (!files.has(f.path)) files.set(f.path, f);
      result = { node, scopes, invalid, files: [...files.values()].sort((a, b) => byId({ id: a.path }, { id: b.path })) };
    }
    expanded.set(featId, result);
    return result;
  };

  const items = new Map();
  const notices = [];
  const reach = (id, parent, make) => {
    if (!items.has(id)) items.set(id, make());
    const item = items.get(id);
    if (!item.parents.includes(parent)) item.parents.push(parent);
    return item;
  };
  for (const req of specSide.filter((i) => i.type === 'req')) {
    for (const edge of await store.edgesIncident(req.id)) {
      if (edge?.rel !== 'IMPLEMENTS_REQ' || edge.to !== req.id || typeof edge.from !== 'string') continue;
      const feat = await expandFeature(edge.from);
      if (!feat) continue; // REQ-002 AC5
      const first = !items.has(edge.from);
      reach(edge.from, req.id, () => ({
        id: edge.from, type: 'feature', verdict: null, labels: [], score: 0, parents: [],
        slice_id: feat.node.slice_id, feature_id: feat.node.feature_id, scopes: feat.scopes,
        evidence_hash: feat.node.evidence_hash ?? null, files: feat.files.map((f) => f.path),
        covers_env: feat.files.some((f) => isEnvPath(f.path)),
      }));
      if (!first) continue;
      for (let i = 0; i < feat.invalid; i += 1) {
        notices.push({ notice: INVALID_SCOPE, slice_id: feat.node.slice_id, feature_id: feat.node.feature_id });
      }
      for (const f of feat.files) {
        reach(`file:${f.path}`, edge.from, () => ({
          id: `file:${f.path}`, type: 'file', verdict: null, labels: [], score: 0, parents: [], path: f.path, missing: f.missing,
        }));
      }
    }
  }

  const owned = new Set();
  const featureIds = new Set(
    (await store.chunksForSearch()).map((c) => c?.node).filter((n) => typeof n === 'string' && n.startsWith('feature:'))
  );
  for (const featId of featureIds) {
    for (const f of (await expandFeature(featId))?.files ?? []) if (!f.missing) owned.add(f.path);
  }
  // §3.4 step 5: V(R) of a parent Requirement is needed even when R is not a Pack item, so every Requirement of each
  // slice that has a spec-side item is listed with its (existing) Features, which are expanded for the verdict facts.
  const requirements = new Map();
  for (const slice of [...new Set(specSide.map(sliceOfItem))].sort()) {
    const reqs = new Map();
    const nodes = (await store.nodesBySlice(slice)).filter((n) => n?.type === 'requirement' && typeof n.id === 'string');
    for (const node of nodes.sort(byId)) {
      const feats = [];
      for (const edge of await store.edgesIncident(node.id)) {
        if (edge?.rel !== 'IMPLEMENTS_REQ' || edge.to !== node.id || typeof edge.from !== 'string') continue;
        if ((await expandFeature(edge.from)) && !feats.includes(edge.from)) feats.push(edge.from); // REQ-002 AC5
      }
      reqs.set(node.id, feats.sort());
    }
    requirements.set(slice, reqs);
  }

  const features = new Map([...expanded].filter(([, f]) => f));
  return { items: [...items.values()].sort(byId), notices, owned, features, requirements };
}

const knowledgeFile = (name) => `${KNOWLEDGE_DIR}/${name}`; // KNOWLEDGE_DIR is '.harness/knowledge'

const CODEGRAPH_SOURCE = 'Codegraph index';
const CODEGRAPH_MISSING = 'codegraph missing';
const NOT_INITIALIZED = 'not initialized';
/** ADR-003 / Conventions "Ports in production". Adapter env: none (TASK-002), so no `env` is passed. */
const CODEGRAPH_OPTIONS = Object.freeze({ shell: false, timeout: 10000, maxBuffer: 256 * 1024 * 1024, windowsHide: true });

/**
 * The production `runCodegraph` port for `root`: `execFile('codegraph', args, …)`, an argv array with no shell
 * (REQ-012 AC3). Resolves to `{ stdout }`; rejects with the execFile error, whose `code` is the spawn errno
 * ('ENOENT', 'EACCES'), the numeric exit code, or 'ETIMEDOUT' when the 10 s timeout killed the child.
 * @param {string} root project root (the child's cwd)
 * @param {typeof execFile} [exec] test seam for execFile
 * @returns {(args: string[]) => Promise<{ stdout: string }>}
 */
export function codegraphPort(root, exec = execFile) {
  return (args) =>
    new Promise((resolve, reject) => {
      exec('codegraph', args, { ...CODEGRAPH_OPTIONS, cwd: root }, (err, stdout) => {
        if (!err) return resolve({ stdout: String(stdout) });
        if (err.killed && (err.code === null || err.code === undefined)) err.code = 'ETIMEDOUT';
        return reject(err);
      });
    });
}

/** A failed codegraph call, carrying the degraded state it maps to (design §3.1). */
class CodegraphFailure extends Error {
  constructor(state) {
    super(state);
    this.state = state;
  }
}

/** Runs one call and parses its JSON stdout; any failure becomes a CodegraphFailure (§3.1 error mapping). */
async function codegraphJson(run, args) {
  let stdout;
  try {
    ({ stdout } = await run(args));
  } catch (err) {
    throw new CodegraphFailure(err?.code === 'ENOENT' || err?.code === 'EACCES' ? CODEGRAPH_MISSING : NOT_INITIALIZED);
  }
  try {
    return JSON.parse(stdout);
  } catch {
    throw new CodegraphFailure(NOT_INITIALIZED);
  }
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/*
 * Codegraph 1.6.2 JSON shapes (probe on a temp fixture, 2026-11-29); only these fields are relied on:
 *   status --json   → { initialized: boolean, nodeCount: number, … }; absolute projectPath/indexPath and
 *                     lastIndexed are dropped here and never reach the pack. Uninitialized: { initialized: false, … }.
 *   files --json    → [{ path (repo-relative), language, nodeCount, size }]; exit 1 when not initialized.
 *   query --json -l <nodeCount> ''  → [{ node: { id, kind, name, qualifiedName, filePath, startLine, endLine, … },
 *                     score }], every node of the index (a truncation note goes to stderr only).
 *   context -f json --no-code -n 60 <terms…> → { query, summary, entryPoints: [node], nodes: [node], edges:
 *                     [{ source, target, kind, line, column }], codeBlocks: [], relatedFiles: [path], stats }; a term
 *                     with no match gives `nodes: []` and exit 0. Node fields as in the dump, without `score`.
 */
/**
 * The Codegraph side of gather (design §3.1, ADR-003). Call it before the Knowledge check: `status` is started
 * synchronously; when it says initialized, `files`, the full `query` dump, and `context` run concurrently. Never
 * rejects. One failed call degrades the whole index for the run (the first failure in argv order names the state).
 * @returns {Promise<{ state: 'ok'|'codegraph missing'|'not initialized', status: { initialized: true, nodeCount: number }|null,
 *   files: object[], nodes: object[], context: object|null }>}
 */
async function gatherCodegraph(run, terms) {
  const degraded = (state) => ({ state, status: null, files: [], nodes: [], context: null });
  try {
    const raw = await codegraphJson(run, ['status', '--json']);
    if (!isObject(raw) || raw.initialized !== true || !Number.isSafeInteger(raw.nodeCount) || raw.nodeCount < 1) {
      return degraded(NOT_INITIALIZED);
    }
    const status = { initialized: true, nodeCount: raw.nodeCount };
    const settled = await Promise.allSettled([
      codegraphJson(run, ['files', '--json']),
      codegraphJson(run, ['query', '--json', '-l', String(status.nodeCount), '']),
      codegraphJson(run, ['context', '-f', 'json', '--no-code', '-n', '60', ...terms]),
    ]);
    const failed = settled.find((r) => r.status === 'rejected');
    if (failed) throw failed.reason;
    const [files, dump, context] = settled.map((r) => r.value);
    // A dump shorter than nodeCount is a changed or partial contract: fail closed, never "0 symbols" (ADR-003).
    if (!Array.isArray(files) || !Array.isArray(dump) || dump.length < status.nodeCount) return degraded(NOT_INITIALIZED);
    if (!dump.every((e) => isObject(e) && isObject(e.node))) return degraded(NOT_INITIALIZED);
    if (!isObject(context) || !Array.isArray(context.nodes)) return degraded(NOT_INITIALIZED);
    return { state: 'ok', status, files, nodes: dump.map((e) => e.node), context };
  } catch (err) {
    if (err instanceof CodegraphFailure) return degraded(err.state);
    throw err;
  }
}

const NOT_INDEXED = 'not indexed';
const NON_SYMBOL_KINDS = new Set(['file', 'import']);
/** The header `cli/src/kit/vendor.mjs` writes on the first line of a vendored copy (design §3.3). */
const VENDOR_HEADER = '// GENERATED from cli/src/harness/';
const HEAD_BYTES = 512;

/**
 * A vendored-file check for `root`, cached per path (design §3.3): the first line, cut at `\n` within the first 512
 * bytes, starts with VENDOR_HEADER. The file is opened read-only and at most 512 bytes are read; a `.env*` basename is
 * never opened (REQ-012 AC6) and an unreadable file is not vendored.
 */
function vendoredCheck(root) {
  const cache = new Map();
  return (path) => {
    if (cache.has(path)) return cache.get(path);
    let vendored = false;
    if (!isEnvPath(path)) {
      let fd = null;
      try {
        fd = openSync(join(root, path), 'r');
        const buf = Buffer.alloc(HEAD_BYTES);
        const head = buf.subarray(0, readSync(fd, buf, 0, HEAD_BYTES, 0)).toString('utf8');
        const nl = head.indexOf('\n');
        vendored = (nl < 0 ? head : head.slice(0, nl)).startsWith(VENDOR_HEADER);
      } catch {
        vendored = false;
      } finally {
        if (fd !== null) closeSync(fd);
      }
    }
    cache.set(path, vendored);
    return vendored;
  };
}

/**
 * A codegraph node as a symbol: only `kind`, `name`, `filePath`, `startLine` are read (§4.1). Null for a `file` or
 * `import` node (§3.2) and for a node whose fields are unusable (a path that is not repo-relative included, REQ-012 AC5).
 */
function symbolOf(node) {
  if (!isObject(node)) return null;
  const { kind, name, filePath, startLine } = node;
  if (typeof kind !== 'string' || !kind || NON_SYMBOL_KINDS.has(kind)) return null;
  if (typeof name !== 'string' || !name || !Number.isSafeInteger(startLine) || startLine < 1) return null;
  if (typeof filePath !== 'string' || normalizeScopePath(filePath) !== filePath) return null;
  return { kind, name, filePath, startLine };
}

/**
 * The code side (design §3.2, §3.3; REQ-003). Over the traced `file:` items: a vendored file is dropped, a file not
 * listed by `files --json` gets `not indexed`, and every symbol of a listed file becomes a `sym:` item with the file
 * as parent. The `context` symbols become `sym:` items too. A vendored symbol is never an item. Returns the kept
 * items (traced ones in their order, then the symbols in id order), the vendored paths, and the cached vendored check
 * (null while degraded) that verdictFacts reuses, so no path is opened twice.
 * While the Codegraph index is degraded nothing is labelled or added (TASK-009 labels `degraded source`).
 */
function codeSide(root, items, codegraph) {
  if (codegraph.state !== 'ok') return { items, vendored: new Set(), isVendored: null };
  const isVendored = vendoredCheck(root);
  const vendored = new Set();
  const leftOut = (path) => {
    if (!isVendored(path)) return false;
    vendored.add(path);
    return true;
  };
  const indexed = new Set(codegraph.files.map((f) => (isObject(f) ? f.path : null)).filter((p) => typeof p === 'string'));
  const byFile = new Map();
  for (const node of codegraph.nodes) {
    const sym = symbolOf(node);
    if (!sym) continue;
    if (!byFile.has(sym.filePath)) byFile.set(sym.filePath, []);
    byFile.get(sym.filePath).push(sym);
  }
  const symbols = new Map();
  const reach = (sym, parent) => {
    const id = `sym:${sym.filePath}:${sym.startLine}:${sym.name}`;
    if (!symbols.has(id)) {
      symbols.set(id, {
        id, type: 'symbol', verdict: null, labels: [], score: 0, parents: [],
        kind: sym.kind, name: sym.name, location: `${sym.filePath}:${sym.startLine}`, path: sym.filePath,
      });
    }
    const item = symbols.get(id);
    if (parent && !item.parents.includes(parent)) item.parents.push(parent);
  };

  const kept = [];
  for (const item of items) {
    if (item.type !== 'file') {
      kept.push(item);
      continue;
    }
    if (leftOut(item.path)) continue;
    kept.push(item);
    if (!indexed.has(item.path)) {
      if (!item.labels.includes(NOT_INDEXED)) item.labels.push(NOT_INDEXED);
      continue;
    }
    for (const sym of byFile.get(item.path) ?? []) reach(sym, item.id);
  }
  for (const node of codegraph.context?.nodes ?? []) {
    const sym = symbolOf(node);
    if (sym && !leftOut(sym.filePath)) reach(sym, null);
  }
  return { items: [...kept, ...[...symbols.values()].sort(byId)], vendored, isVendored };
}

/** The extension of a repo-relative path ('' for none or a leading-dot name such as `.env`). */
function extensionOf(path) {
  const base = path.slice(path.lastIndexOf('/') + 1);
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot) : '';
}

/**
 * The facts §3.4 steps 1 and 2 need, gathered with I/O so that evaluateVerdicts stays pure (design §3.4, §7).
 * Needed files: every `file:` item, the file of every symbol item in an owned file (step 4 gives it V(file)), and
 * every non-vendored file of a rolled-up Feature (step 3; TASK-010).
 * - `feature_files`: feature id → the sorted non-vendored paths it covers, for each Feature item and each Feature of
 *   `requirements` (a Feature of a parent Requirement that is not a Pack item included, §3.4 step 5). While the
 *   Codegraph index is degraded no path is checked for vendoring (every file is `gap` then anyway).
 * - `file_facts`: path → `{ missing, code_file, symbols }` for each needed file. A code file has the extension of a
 *   path with at least one symbol in the dump (Definitions, requirements 1.3.0); `symbols` counts its non-`file`/`import` nodes of the dump. Both are
 *   false/0 while the Codegraph index is degraded (step 2 then gives `gap` anyway).
 * - `owners`: path → the ids of every Feature of the store covering it (any slice; sorted), for each needed file.
 * - `evidence`: feature id → `{ recorded, recomputed, covers_env }` for each Feature item and each owner of a needed
 *   file. `recomputed` is `evidenceHash(root, scopes, lister)`, or null when the recorded hash fails EVIDENCE_HASH_RE
 *   or the Feature covers a `.env*` file: evidenceHash would read it, so it is never called then (REQ-012 AC6).
 */
function verdictFacts(root, pack, features, requirements, isVendored, lister) {
  const ok = pack.codegraph.state === 'ok';
  const codeExts = new Set();
  const symbolCount = new Map();
  if (ok) {
    for (const node of pack.codegraph.nodes) {
      const sym = symbolOf(node);
      if (sym) symbolCount.set(sym.filePath, (symbolCount.get(sym.filePath) ?? 0) + 1);
    }
    // Only extensions with a symbol somewhere count: codegraph lists `.json`/`.yml` files with 0 symbols (1.3.0).
    for (const path of symbolCount.keys()) codeExts.add(extensionOf(path));
    codeExts.delete('');
  }
  const owned = pack.owned === 'unknown' ? new Set() : pack.owned;
  const factOf = (path, missing) => ({ missing, code_file: ok && codeExts.has(extensionOf(path)), symbols: symbolCount.get(path) ?? 0 });
  const file_facts = new Map();
  for (const item of pack.items) {
    const missing = item.type === 'file' ? item.missing : item.type === 'symbol' && owned.has(item.path) ? false : null;
    if (missing === null || file_facts.has(item.path)) continue;
    file_facts.set(item.path, factOf(item.path, missing));
  }
  const rolled = new Set([
    ...pack.items.filter((i) => i.type === 'feature').map((i) => i.id),
    ...[...requirements.values()].flatMap((reqs) => [...reqs.values()].flat()),
  ]);
  const feature_files = new Map();
  for (const featId of [...rolled].sort()) {
    const feat = features.get(featId);
    if (!feat) continue;
    const kept = feat.files.filter((f) => !isVendored?.(f.path));
    feature_files.set(featId, kept.map((f) => f.path));
    for (const f of kept) if (!file_facts.has(f.path)) file_facts.set(f.path, factOf(f.path, f.missing));
  }
  const owners = new Map([...file_facts.keys()].sort().map((path) => [path, []]));
  for (const [featId, feat] of [...features].sort(([a], [b]) => byId({ id: a }, { id: b }))) {
    for (const f of feat.files) owners.get(f.path)?.push(featId);
  }
  const evidence = new Map();
  const needed = [...pack.items.filter((i) => i.type === 'feature').map((i) => i.id), ...feature_files.keys(), ...[...owners.values()].flat()];
  for (const featId of needed) {
    const feat = features.get(featId);
    if (!feat || evidence.has(featId)) continue;
    const recorded = feat.node.evidence_hash ?? null;
    const covers_env = feat.files.some((f) => isEnvPath(f.path));
    const checkable = typeof recorded === 'string' && EVIDENCE_HASH_RE.test(recorded) && !covers_env;
    evidence.set(featId, { recorded, recomputed: checkable ? evidenceHash(root, feat.scopes, lister) : null, covers_env });
  }
  return { file_facts, owners, evidence, feature_files };
}

/**
 * Gather (design §3.1): the only I/O stage. Later tasks add spec items, trace, and the code side.
 * @param {string} root project root
 * @param {{ argument: string, mode: 'slice'|'query', terms: string[], budget: number, json: boolean }} opts
 * @param {{ checkKnowledge?: (root: string) => { state: 'ok'|'missing'|'stale', files: string[], counts: object },
 *   openStore?: (root: string) => Promise<object|null>, runCodegraph?: (args: string[]) => Promise<{ stdout: string }> }}
 *   [ports] test seams; each defaults to the production port (`checkKnowledgeIndex`, `openStore`,
 *   `codegraphPort(root)`). `runCodegraph` rejects with an error whose `code` is 'ENOENT', 'EACCES', 'ETIMEDOUT', or
 *   the exit code.
 * @returns {Promise<{ opts: object, knowledge: { state: 'ok'|'missing'|'stale' },
 *   degraded: Array<{ source: string, state: string, files?: string[] }>, items: object[],
 *   notices: Array<{ notice: 'invalid scope path', slice_id: string, feature_id: string }>,
 *   owned: Set<string>|'unknown', codegraph: { state: 'ok'|'codegraph missing'|'not initialized',
 *   status: { initialized: true, nodeCount: number }|null, files: object[], nodes: object[], context: object|null } }>}
 *   a plain object; `degraded` lists each degraded source in gather order, `files`
 *   repo-relative with `/`; `items` are the spec-side Pack items (§3.2) in id order (slice mode) or score-then-id order
 *   (query mode), then the traced `feature:` and `file:` items in id order (each with every parent; a feature carries
 *   `slice_id`, `feature_id`, normalized `scopes`, `evidence_hash`, covered `files`, `covers_env`; a file carries `path`
 *   and `missing`); `notices` carry ids only, never the entry text (REQ-002 AC3); `owned` holds the existing files the
 *   scope_paths of every Feature of the store cover, `unknown` while the Knowledge index is missing; `codegraph` holds
 *   the raw Codegraph results for the code side (TASK-008): `files` of `files --json`, `nodes` = the `node` of each
 *   `query` dump entry, `context` = the parsed `context` output, all empty/null while degraded. Of `status` only
 *   `initialized` and `nodeCount` are kept. A degraded Codegraph index adds `{ source: 'Codegraph index', state }`
 *   to `degraded`, after the Knowledge entry. `vendored` / `vendored_left_out` are the vendored paths left out and
 *   their count (TASK-008). `file_facts`, `owners`, `evidence`, and `feature_files` are the verdict facts of
 *   `verdictFacts` (TASK-009, TASK-010), the input of evaluateVerdicts. `requirements` is slice id → (requirement
 *   node id → sorted ids of its existing Features) for every Requirement of each slice with a spec-side item, so the
 *   V(R) of an AC's or spec section's parent is computed even when R is not a Pack item (TASK-010, §3.4 step 5). Every item's `verdict` is still null here.
 */
export async function buildContextPack(root, opts, ports = {}) {
  const checkKnowledge = ports.checkKnowledge ?? checkKnowledgeIndex;
  const openStore = ports.openStore ?? openKnowledgeStore;
  const runCodegraph = ports.runCodegraph ?? codegraphPort(root);
  const pack = {
    opts, knowledge: { state: 'ok' }, degraded: [], items: [], notices: [], owned: 'unknown', codegraph: null,
    vendored: new Set(), vendored_left_out: 0, file_facts: new Map(), owners: new Map(), evidence: new Map(),
    feature_files: new Map(), requirements: new Map(),
  };
  const lister = runLister(root);
  let features = new Map();
  let requirements = new Map();
  const degradeKnowledge = (state, files) => {
    pack.knowledge.state = state;
    pack.degraded.push({ source: KNOWLEDGE_SOURCE, state, files: files.map(knowledgeFile) });
  };

  // Started before the synchronous Knowledge check and awaited after it, so the two overlap (§3.1, §9).
  const codegraph = gatherCodegraph(runCodegraph, opts.terms);
  const check = checkKnowledge(root);
  if (check.state !== 'ok') degradeKnowledge(check.state, check.files);
  // A missing index is not read; a stale one still is (§3.1). A JSONL fallback_reason is not a degraded source.
  const store = check.state === 'missing' ? null : await openStore(root);
  if (!store && check.state === 'ok') degradeKnowledge('missing', ['meta.json']);
  try {
    if (store) {
      const specSide = await specItems(store, opts);
      const trace = await traceItems(root, store, specSide, lister);
      features = trace.features;
      requirements = trace.requirements;
      pack.items = [...specSide, ...trace.items];
      pack.notices = trace.notices;
      // While the Knowledge index is missing ownership cannot be decided (§3.4 step 4).
      if (pack.knowledge.state !== 'missing') pack.owned = trace.owned;
    }
  } finally {
    store?.close();
    pack.codegraph = await codegraph;
  }
  if (pack.codegraph.state !== 'ok') pack.degraded.push({ source: CODEGRAPH_SOURCE, state: pack.codegraph.state });
  const code = codeSide(root, pack.items, pack.codegraph);
  pack.items = code.items;
  pack.vendored = code.vendored;
  pack.vendored_left_out = code.vendored.size;
  pack.requirements = requirements;
  Object.assign(pack, verdictFacts(root, pack, features, requirements, code.isVendored, lister));
  return pack;
}

/** Verdict order (Definitions): the first of these present in a set is its worst verdict. */
export const VERDICT_ORDER = Object.freeze(['gap', 'stale', 'unspecified', 'implemented']);
const worst = (verdicts) => VERDICT_ORDER.find((v) => verdicts.includes(v)) ?? null;
const NO_EVIDENCE = 'no evidence';
const EVIDENCE_UNCHECKED = 'evidence unchecked';
const DEGRADED_SOURCE = 'degraded source';
const STALE_EVIDENCE = 'stale evidence';
const withLabel = (labels, label) => (labels.includes(label) ? labels : [...labels, label]);
const byIdString = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** The sorted union of id lists (UTF-16 code-unit order, locale-independent; REQ-010). */
const unionOf = (lists) => [...new Set(lists.flat())].sort(byIdString);

/**
 * §3.4 step 1, `E(F)` from hashes only: null (no E(F)) with `no evidence` when the recorded hash fails
 * EVIDENCE_HASH_RE; null with `evidence unchecked` when F covers a `.env*` file; else `stale` when the recomputed hash
 * differs (any slice status), `implemented` when it is equal.
 */
function evidenceVerdict(ev) {
  if (!ev || typeof ev.recorded !== 'string' || !EVIDENCE_HASH_RE.test(ev.recorded)) return { e: null, label: NO_EVIDENCE };
  if (ev.covers_env) return { e: null, label: EVIDENCE_UNCHECKED };
  return { e: ev.recomputed === ev.recorded ? 'implemented' : 'stale', label: null };
}

const ID_CHAR = /[A-Za-z0-9_]/;
const DIGIT = /[0-9]/;
/**
 * Whether `text` names the Requirement id `reqId` (e.g. `REQ-001`) as a whole id (§3.4 step 5): not preceded by an id
 * character or `-`, and not followed by an id character or by `-<digit>` (so `REQ-0011` and `REQ-001-002` do not
 * name `REQ-001`, while `REQ-001-AC2` and `REQ-001.` do).
 */
function namesRequirement(text, reqId) {
  for (let i = text.indexOf(reqId); i >= 0; i = text.indexOf(reqId, i + 1)) {
    const before = text[i - 1] ?? '';
    const after = text[i + reqId.length] ?? '';
    if (before && (ID_CHAR.test(before) || before === '-')) continue;
    if (after && (ID_CHAR.test(after) || (after === '-' && DIGIT.test(text[i + reqId.length + 1] ?? '')))) continue;
    return true;
  }
  return false;
}

/**
 * Contrast verdicts, design §3.4 / ADR-004. A pure function over the plain pack buildContextPack returns: it reads
 * `items`, `owned`, `knowledge.state`, `codegraph.state`, `file_facts`, `owners`, and `evidence`, does no I/O, and
 * never mutates its input (items and their `labels` are copied). Running it on its own output gives the same output.
 *
 * Returns `{ ...pack, items, verdicts }` where
 * - `verdicts.evidence`: feature id → `E(F)` (`'stale'`, `'implemented'`, or null for no E(F)) for every Feature of
 *   `pack.evidence` (step 1). Feature items get the label `no evidence` or `evidence unchecked`; their `verdict` stays
 *   null until the roll-up (step 3, TASK-010: worst of `E(F)` and the `V(f)` of its non-vendored files).
 * - `verdicts.files`: path → `{ verdict, labels, stale_from }` = `V(f)` for every path of `pack.file_facts` (step 2):
 *   worst of `gap` (missing, or a code file with 0 symbols), `gap` + `degraded source` (Codegraph degraded), and
 *   `stale` from each owner with `E(F) = stale` (channel 1; `stale_from` lists those owners, sorted), else
 *   `implemented`. It depends only on f and its owners, so it is the same whether or not f is a Pack item.
 *   `file:` items take it as their `verdict` and gain its labels.
 * - `verdicts.features`: feature id → `V(F)` (step 3) = worst of `E(F)` and the `V(f)` of its non-vendored covered
 *   files (`pack.feature_files`, else the item's `files` less `pack.vendored`); `gap` when it covers none. Feature
 *   items take it as their `verdict`.
 * - `verdicts.requirements`: requirement node id → `V(R)` (step 3) for every Requirement of `pack.requirements`
 *   (a Pack item or not): `gap` with no Feature, else the worst `V(F)` of its Features. A `req:` item absent from
 *   `pack.requirements` rolls up the Feature items it parents.
 * - AC and spec-section items (step 5, channel 2): the worst `V(R)` of their parent Requirements: those of the item's
 *   slice whose id the excerpt names (namesRequirement), else every Requirement of that slice; `gap` when the slice
 *   has none.
 * - step 6, `stale evidence` (CON-004): on a Feature with `E(F) = stale` and `V(F) = gap`, and on a file with a
 *   channel-1 `stale` input (`stale_from` not empty) and `V(f) = gap`. A label only: every item has exactly one
 *   verdict. No roll-up is ever pushed down (AMB-005).
 * - symbol items (step 4): in an owned file, `V(file)` (channel 2, verdict only); otherwise, while the Knowledge index
 *   is `missing` (`owned` is `unknown`), `unspecified` + `degraded source`; otherwise `unspecified`.
 * Every item ends with exactly one verdict.
 * - stale owners (slice context-pack-stale-owner): an item whose verdict is `stale` gets `stale_from`, the sorted ids
 *   of the Features with `E(F) = stale` its verdict derives from: a file's channel-1 owners; a Feature's own id when
 *   `E(F) = stale` plus the owners of its `stale` files; a Requirement's, AC's, or spec section's union over its
 *   `stale` Features or parent Requirements; a symbol's file owners. Other items get no `stale_from`. Verdicts and
 *   labels are unchanged by it.
 */
export function evaluateVerdicts(pack) {
  const evidence = new Map();
  const evidenceLabels = new Map();
  for (const [featId, ev] of pack.evidence ?? new Map()) {
    const { e, label } = evidenceVerdict(ev);
    evidence.set(featId, e);
    if (label) evidenceLabels.set(featId, label);
  }
  const degradedCode = pack.codegraph?.state !== 'ok';
  const files = new Map();
  for (const [path, fact] of pack.file_facts ?? new Map()) {
    const verdicts = [];
    const labels = [];
    if (fact.missing || (fact.code_file && fact.symbols === 0)) verdicts.push('gap');
    if (degradedCode) {
      verdicts.push('gap');
      labels.push(DEGRADED_SOURCE);
    }
    const stale_from = (pack.owners?.get(path) ?? []).filter((id) => evidence.get(id) === 'stale').sort(byIdString);
    if (stale_from.length) verdicts.push('stale');
    files.set(path, { verdict: worst(verdicts) ?? 'implemented', labels, stale_from });
  }
  // Step 3: V(F) over the non-vendored files of every rolled-up Feature, then V(R).
  const featureFiles = new Map(pack.feature_files ?? []);
  for (const item of pack.items) {
    if (item.type === 'feature' && !featureFiles.has(item.id)) {
      featureFiles.set(item.id, (item.files ?? []).filter((p) => !pack.vendored?.has(p)));
    }
  }
  const features = new Map();
  const featureOwners = new Map();
  for (const [featId, paths] of featureFiles) {
    const fileVerdicts = paths.map((p) => files.get(p)?.verdict ?? 'gap');
    features.set(featId, paths.length ? worst([evidence.get(featId), ...fileVerdicts].filter(Boolean)) : 'gap');
    const own = evidence.get(featId) === 'stale' ? [featId] : [];
    featureOwners.set(featId, unionOf([own, ...paths.filter((p) => files.get(p)?.verdict === 'stale').map((p) => files.get(p).stale_from)]));
  }
  const rollUp = (featIds) => (featIds.length ? worst(featIds.map((id) => features.get(id) ?? 'gap')) : 'gap');
  // Stale owners of a roll-up: those of its parts whose own verdict is `stale` (slice context-pack-stale-owner).
  const ownersOf = (ids, verdicts, owners) => unionOf(ids.filter((id) => verdicts.get(id) === 'stale').map((id) => owners.get(id) ?? []));
  const requirements = new Map();
  const requirementOwners = new Map();
  for (const reqs of (pack.requirements ?? new Map()).values()) {
    for (const [reqId, featIds] of reqs) {
      requirements.set(reqId, rollUp(featIds));
      requirementOwners.set(reqId, ownersOf(featIds, features, featureOwners));
    }
  }
  // Step 5: the parent Requirements of an AC or spec section.
  const parentReqs = (item) => {
    const slice = item.id.split(':')[1];
    const reqs = [...(pack.requirements?.get(slice) ?? new Map()).keys()];
    const text = typeof item.excerpt === 'string' ? item.excerpt : '';
    const named = reqs.filter((reqId) => namesRequirement(text, reqId.slice(`req:${slice}:`.length)));
    return named.length ? named : reqs;
  };
  const parentVerdict = (reqs) => (reqs.length ? worst(reqs.map((reqId) => requirements.get(reqId))) : 'gap');

  const ownedKnown = pack.owned !== 'unknown';
  const items = pack.items.map((item) => {
    const out = { ...item, labels: [...item.labels], parents: [...item.parents] };
    let staleFrom = null;
    if (item.type === 'feature') {
      if (evidenceLabels.has(item.id)) out.labels = withLabel(out.labels, evidenceLabels.get(item.id));
      out.verdict = features.get(item.id);
      staleFrom = featureOwners.get(item.id);
      if (evidence.get(item.id) === 'stale' && out.verdict === 'gap') out.labels = withLabel(out.labels, STALE_EVIDENCE);
    } else if (item.type === 'file') {
      const v = files.get(item.path) ?? { verdict: 'gap', labels: [], stale_from: [] };
      out.verdict = v.verdict;
      staleFrom = v.stale_from;
      for (const label of v.labels) out.labels = withLabel(out.labels, label);
      if (v.stale_from.length && v.verdict === 'gap') out.labels = withLabel(out.labels, STALE_EVIDENCE);
    } else if (item.type === 'req') {
      if (requirements.has(item.id)) {
        out.verdict = requirements.get(item.id);
        staleFrom = requirementOwners.get(item.id);
      } else {
        const featIds = pack.items.filter((i) => i.type === 'feature' && i.parents.includes(item.id)).map((i) => i.id);
        out.verdict = rollUp(featIds);
        staleFrom = ownersOf(featIds, features, featureOwners);
      }
    } else if (item.type === 'ac' || item.type === 'spec') {
      const reqs = parentReqs(item);
      out.verdict = parentVerdict(reqs);
      staleFrom = ownersOf(reqs, requirements, requirementOwners);
    } else if (item.type === 'symbol') {
      if (ownedKnown && pack.owned.has(item.path) && files.has(item.path)) {
        out.verdict = files.get(item.path).verdict;
        staleFrom = files.get(item.path).stale_from;
      } else {
        out.verdict = 'unspecified';
        if (!ownedKnown) out.labels = withLabel(out.labels, DEGRADED_SOURCE);
      }
    }
    // Stale owners only explain a `stale` verdict; any other verdict carries none (context-pack-stale-owner REQ-004).
    delete out.stale_from;
    if (out.verdict === 'stale' && staleFrom?.length) out.stale_from = [...staleFrom];
    return out;
  });
  return { ...pack, items, verdicts: { evidence, files, features, requirements } };
}


const VERDICT_RANK = new Map(VERDICT_ORDER.map((v, i) => [v, i]));
const rankOf = (item) => VERDICT_RANK.get(item.verdict) ?? VERDICT_ORDER.length;

/**
 * The cut order (design §3.5): verdict rank (`gap` 0 … `implemented` 3), then score descending, then id ascending by
 * UTF-16 code units, locale-independent (REQ-010).
 */
export function compareItems(a, b) {
  return rankOf(a) - rankOf(b) || (b.score ?? 0) - (a.score ?? 0) || byId(a, b);
}

const reportRank = (item) => (isReportItem(item) ? 1 : 0);

/**
 * The query-mode cut order (context-pack-query-hygiene design §3.1 "Cut order", ADR-002; REQ-002 AC1 AC2): verdict
 * rank, then a specification item before a Report item, then score descending, then id by UTF-16 code units.
 */
export function compareQueryItems(a, b) {
  return rankOf(a) - rankOf(b) || reportRank(a) - reportRank(b) || (b.score ?? 0) - (a.score ?? 0) || byId(a, b);
}

/**
 * The cut comparator of a run's mode (ADR-002): `'query'` → compareQueryItems; otherwise (slice mode) compareItems, the
 * 1.4.0 order (REQ-002 AC4). Every sort of one run uses it (context-pack REQ-008 AC6).
 */
export const cutComparator = (mode) => (mode === 'query' ? compareQueryItems : compareItems);

const digitsOf = (n) => String(n).length;
/** The largest number of size digits tried; a size of 10^20 tokens is never printed. */
const MAX_SIZE_DIGITS = 20;

/**
 * Estimated tokens (Definitions, design §3.5, ADR-005) of an output whose byte length without the size digits is
 * `bytes`: the size s with s = ceil((bytes + digits(s)) / 4). Every digit count is tried and the larger fixed point
 * wins (at most two exist, at a digit boundary: e.g. 35 bytes → 9 or 10 → 10).
 */
export function estimateTokens(bytes) {
  let size = 0;
  for (let digits = 1; digits <= MAX_SIZE_DIGITS; digits += 1) {
    const s = Math.ceil((bytes + digits) / 4);
    if (digitsOf(s) === digits && s > size) size = s;
  }
  return size;
}

const isSpecSideItem = (item) => item.type === 'req' || item.type === 'ac' || item.type === 'spec';
const degradedOf = (pack, source) => (pack.degraded ?? []).find((d) => d.source === source) ?? null;

/** Parent ids sorted with the cut comparator over their Pack items; an id that is not an item follows, by id. */
function sortedParents(item, byIdMap, compare) {
  return [...item.parents].sort((a, b) => {
    const pa = byIdMap.get(a);
    const pb = byIdMap.get(b);
    if (pa && pb) return compare(pa, pb);
    if (pa || pb) return pa ? -1 : 1;
    return a < b ? -1 : a > b ? 1 : 0;
  });
}

/** The most stale owner ids one item names (slice context-pack-stale-owner REQ-003), as the dropped summary. */
export const STALE_OWNER_LIMIT = 5;
const staleOwners = (item) => item.stale_from ?? [];

/**
 * One item in text (§6.2): `[<verdict>] <id>` plus the fields that apply, then the excerpt lines indented by 4. A
 * `stale` item with stale owners adds ` stale from <id>, …[ (+<m> more)]` before ` parents` (context-pack-stale-owner).
 */
function itemText(item, parents) {
  let line = `[${item.verdict}] ${item.id}`;
  if (item.score > 0) line += ` score ${item.score.toFixed(3)}`;
  if (item.labels.length) line += ` (${item.labels.join(', ')})`;
  if (item.type === 'symbol') line += ` ${item.kind} ${item.name} ${item.location}`;
  const owners = staleOwners(item);
  if (owners.length) {
    const more = owners.length > STALE_OWNER_LIMIT ? ` (+${owners.length - STALE_OWNER_LIMIT} more)` : '';
    line += ` stale from ${owners.slice(0, STALE_OWNER_LIMIT).join(', ')}${more}`;
  }
  if (parents.length) line += ` parents ${parents.join(', ')}`;
  const lines = [line];
  if (typeof item.excerpt === 'string' && item.excerpt.length) {
    for (const l of item.excerpt.replace(/(\r?\n)+$/, '').split(/\r?\n/)) lines.push(`    ${l}`);
  }
  return lines.join('\n');
}

/**
 * One item in JSON (§6.2 key order); only these fields leave the process. A `stale` item with stale owners adds
 * `stale_from` (the first STALE_OWNER_LIMIT ids) and `stale_from_count` after `parents` (context-pack-stale-owner).
 */
function itemJson(item, parents) {
  const out = { id: item.id, type: item.type, verdict: item.verdict, labels: [...item.labels], score: item.score, parents };
  const owners = staleOwners(item);
  if (owners.length) Object.assign(out, { stale_from: owners.slice(0, STALE_OWNER_LIMIT), stale_from_count: owners.length });
  if (typeof item.excerpt === 'string') out.excerpt = item.excerpt;
  if (item.type === 'symbol') Object.assign(out, { kind: item.kind, name: item.name, location: item.location });
  return out;
}

/**
 * Renders an evaluated pack (design §6.2, ADR-005) with the items of the cut order that `keep` keeps printed and the
 * rest listed as dropped. `keep` is a count k (the first k items of the cut order) or a boolean mask over the cut order
 * (`keep[i]` keeps the i-th item; dropped items may lie between kept ones). Kept items print in cut order, and the
 * dropped summary is built from the non-kept items in cut order (REQ-008 AC2). `format` is 'text' or 'json'; `overBudget` adds ` | over budget` (text) / `over_budget: true` (JSON).
 * The size is estimateTokens over the exact bytes printed, its own digits included (REQ-006 AC1). Only the fields of
 * §6.2 are printed: no Map, path field, time, or process id (REQ-010 AC2); paths are the repo-relative ones the pack
 * holds (REQ-012 AC5). An empty count names its degraded source next to it, and "no prior art" is never printed
 * (REQ-009 AC4). Pure and deterministic.
 * @returns {string} the complete output, ending with `\n`
 */
export function renderPack(pack, keep, format, { overBudget = false } = {}) {
  const { prefix, suffix } = renderUnsized(pack, keep, format, overBudget);
  const size = estimateTokens(Buffer.byteLength(prefix, 'utf8') + Buffer.byteLength(suffix, 'utf8'));
  return `${prefix}${size}${suffix}`;
}

/** The output of renderPack split around the size digits: `${prefix}${size}${suffix}`. */
function renderUnsized(pack, keep, format, overBudget) {
  const compare = cutComparator(pack.opts.mode);
  const sorted = [...pack.items].sort(compare);
  const kept = typeof keep === 'number' ? sorted.slice(0, keep) : sorted.filter((_, i) => keep[i]);
  const dropped = droppedSummary(sorted, keep);
  const byIdMap = new Map(pack.items.map((i) => [i.id, i]));
  const { mode, argument, budget } = pack.opts;
  const knowledge = degradedOf(pack, KNOWLEDGE_SOURCE);
  const code = degradedOf(pack, CODEGRAPH_SOURCE);
  const specCount = pack.items.filter(isSpecSideItem).length;
  const codeCount = pack.items.filter((i) => i.type === 'symbol').length;
  const notices = pack.notices ?? [];
  const vendoredLeftOut = pack.vendored_left_out ?? 0;

  let prefix;
  let suffix;
  if (format === 'json') {
    prefix = `${JSON.stringify({ mode, argument, budget }).slice(0, -1)},"size":{"estimated_tokens":`;
    const rest = {
      degraded: (pack.degraded ?? []).map((d) => ({ source: d.source, state: d.state, files: [...(d.files ?? [])] })),
      vendored_left_out: vendoredLeftOut,
      invalid_scope_paths: notices.map((n) => ({ slice_id: n.slice_id, feature_id: n.feature_id })),
      spec_side_count: specCount,
      code_side_count: codeCount,
      kept: kept.length,
      dropped_count: dropped.count,
      dropped_by_type: dropped.byType,
      items: kept.map((i) => itemJson(i, sortedParents(i, byIdMap, compare))),
      dropped: dropped.ids,
    };
    suffix = `,"over_budget":${overBudget}},${JSON.stringify(rest).slice(1)}\n`;
  } else {
    prefix = `asdd context: ${mode} ${argument} | budget ${budget} | size `;
    const lines = [`estimated tokens${overBudget ? ' | over budget' : ''}`];
    for (const d of pack.degraded ?? []) {
      lines.push(`degraded: ${d.source} ${d.state}${d.files?.length ? ` (${d.files.join(', ')})` : ''}`);
    }
    lines.push(`vendored files left out: ${vendoredLeftOut}`);
    for (const n of notices) lines.push(`${INVALID_SCOPE}: slice ${n.slice_id} feature ${n.feature_id}`);
    lines.push(`spec side: ${specCount} items${knowledge ? ` (${KNOWLEDGE_SOURCE} degraded: ${knowledge.state})` : ''}`);
    lines.push(`code side: ${codeCount} symbols${code ? ` (${CODEGRAPH_SOURCE} degraded: ${code.state})` : ''}`);
    lines.push(`items: ${kept.length} kept, ${dropped.count} dropped`);
    for (const item of kept) lines.push(itemText(item, sortedParents(item, byIdMap, compare)));
    lines.push(droppedText(dropped));
    suffix = ` ${lines.join('\n')}\n`;
  }
  return { prefix, suffix };
}

const byteLength = (s) => Buffer.byteLength(s, 'utf8');
const sumOf = (xs) => xs.reduce((a, b) => a + b, 0);

/** The most dropped ids the summary names (Definitions "Dropped summary", requirements 1.3.0). */
export const DROPPED_ID_LIMIT = 20;
const ITEM_TYPES = ['req', 'ac', 'spec', 'feature', 'file', 'symbol'];

/**
 * The dropped summary of `sorted` (cut order) under `keep` (REQ-008 AC2): the dropped count, the count per item type
 * (only types present, in ITEM_TYPES order), and the first DROPPED_ID_LIMIT dropped ids in cut order.
 * @param {object[]} sorted the items in cut order
 * @param {number|boolean[]} keep the kept count k (prefix of the cut order) or a kept mask over the cut order
 * @param {Map<string, number>} [counts] the per-type counts of the dropped items, when the caller already has them
 */
function droppedSummary(sorted, keep, counts) {
  const numeric = typeof keep === 'number';
  const dropped = numeric ? null : sorted.filter((_, i) => !keep[i]);
  const byTypeCounts = counts ?? (dropped ?? sorted.slice(keep)).reduce((m, i) => m.set(i.type, (m.get(i.type) ?? 0) + 1), new Map());
  const ids = (numeric ? sorted.slice(keep, keep + DROPPED_ID_LIMIT) : dropped.slice(0, DROPPED_ID_LIMIT)).map((i) => i.id);
  return summaryOf(numeric ? sorted.length - keep : dropped.length, byTypeCounts, ids);
}

/** A dropped summary from its count, per-type counts (Map; only types present, in ITEM_TYPES order), and ids. */
function summaryOf(count, byTypeCounts, ids) {
  const byType = {};
  for (const t of ITEM_TYPES) if (byTypeCounts.get(t)) byType[t] = byTypeCounts.get(t);
  return { count, byType, ids };
}

/** The text `dropped:` line: `dropped: <n> items (<type> <count>, …): <id> …[ (+<m> more)]`, or `dropped: 0 items`. */
function droppedText({ count, byType, ids }) {
  if (count === 0) return 'dropped: 0 items';
  const types = Object.entries(byType).map(([t, c]) => `${t} ${c}`).join(', ');
  const more = count > ids.length ? ` (+${count - ids.length} more)` : '';
  return `dropped: ${count} items (${types}): ${ids.join(' ')}${more}`;
}

/** Bytes the dropped summary adds beyond the `items:` / `kept` / `dropped_count` digits, in `format`. */
function droppedBytesOf(summary, format) {
  if (format === 'json') return byteLength(JSON.stringify(summary.byType)) + byteLength(JSON.stringify(summary.ids));
  return byteLength(droppedText(summary));
}

/**
 * Per-item byte lengths in the cut order and selected format (design §3.5, ADR-005), computed once: `itemBytes[i]` is
 * what keeping item i adds (text: its line(s) and `\n`; JSON: its object and one `,`), `droppedBytes[i]` what listing
 * it as dropped adds (text: its id and one space; JSON: its quoted id and one `,`).
 * @returns {{ ids: string[], itemBytes: number[], droppedBytes: number[] }}
 */
export function packLengths(pack, format) {
  const compare = cutComparator(pack.opts.mode);
  const sorted = [...pack.items].sort(compare);
  const byIdMap = new Map(pack.items.map((i) => [i.id, i]));
  const json = format === 'json';
  return {
    ids: sorted.map((i) => i.id),
    itemBytes: sorted.map((i) => {
      const parents = sortedParents(i, byIdMap, compare);
      return json ? byteLength(JSON.stringify(itemJson(i, parents))) + 1 : byteLength(itemText(i, parents)) + 1;
    }),
    droppedBytes: sorted.map((i) => (json ? byteLength(JSON.stringify(i.id)) + 1 : byteLength(i.id) + 1)),
  };
}

/**
 * Cuts the evaluated pack to `budget` estimated tokens by the Fit rule (REQ-007 AC1/AC2, REQ-008; design §3.1 "Fit
 * rule", ADR-001 of context-pack-query-hygiene). One pass over the cut order: item i is kept when the output that keeps
 * the items kept so far plus i and drops every other item (the ones dropped before i and all of [i+1, n)), the size
 * digits, the `items:` / `kept` counts, and the dropped summary included, is at most `budget`; otherwise i is dropped
 * and the pass goes on, so a later, smaller item can still be kept. Each candidate's byte length comes from the
 * precomputed lengths of packLengths, per-type suffix counts, one render of k = 0, and a dropped summary of at most
 * DROPPED_ID_LIMIT ids (O(n · 20), no render in the loop). If nothing is kept, the output is the all-dropped one,
 * marked over budget when it exceeds the budget (REQ-008 AC4). The output is rendered once, with the kept mask, and
 * asserted to be within the budget unless over budget. Pure and deterministic.
 * @returns {{ k: number, kept: boolean[], overBudget: boolean, output: string }} kept count, kept mask over the cut
 *   order, over-budget flag, and the complete output
 */
export function fitBudget(pack, budget, format) {
  const json = format === 'json';
  const sorted = [...pack.items].sort(cutComparator(pack.opts.mode));
  const { itemBytes } = packLengths(pack, format);
  const n = itemBytes.length;
  // Per-type counts of each suffix sorted[i..n), built from the end.
  const suffixCounts = new Array(n + 1);
  suffixCounts[n] = new Map();
  for (let i = n - 1; i >= 0; i -= 1) {
    const m = new Map(suffixCounts[i + 1]);
    suffixCounts[i] = m.set(sorted[i].type, (m.get(sorted[i].type) ?? 0) + 1);
  }
  const zero = renderUnsized(pack, 0, format, false);
  const zeroBytes = byteLength(zero.prefix) + byteLength(zero.suffix);
  const fixed = zeroBytes - (digitsOf(0) + digitsOf(n) + droppedBytesOf(droppedSummary(sorted, 0, suffixCounts[0]), format));

  const kept = new Array(n).fill(false);
  let kc = 0; // kept count
  let kb = 0; // kept item bytes
  let dc = 0; // dropped-before count
  const dt = new Map(); // dropped-before per-type counts
  const db = []; // dropped-before ids, first DROPPED_ID_LIMIT only
  for (let i = 0; i < n; i += 1) {
    const rest = n - i - 1;
    const counts = new Map(suffixCounts[i + 1]);
    for (const [t, c] of dt) counts.set(t, (counts.get(t) ?? 0) + c);
    const ids = db.slice();
    for (let j = i + 1; j < n && ids.length < DROPPED_ID_LIMIT; j += 1) ids.push(sorted[j].id);
    const summary = summaryOf(dc + rest, counts, ids);
    const bytes = fixed + digitsOf(kc + 1) + digitsOf(dc + rest) + kb + itemBytes[i] - (json ? 1 : 0) + droppedBytesOf(summary, format);
    if (estimateTokens(bytes) <= budget) {
      kept[i] = true;
      kc += 1;
      kb += itemBytes[i];
    } else {
      dc += 1;
      dt.set(sorted[i].type, (dt.get(sorted[i].type) ?? 0) + 1);
      if (db.length < DROPPED_ID_LIMIT) db.push(sorted[i].id);
    }
  }
  if (kc === 0) {
    const overBudget = estimateTokens(zeroBytes) > budget;
    return { k: 0, kept, overBudget, output: renderPack(pack, kept, format, { overBudget }) };
  }
  const output = renderPack(pack, kept, format);
  const size = Math.ceil(byteLength(output) / 4);
  if (size > budget) throw new Error(`context pack of ${size} estimated tokens exceeds the budget ${budget}`);
  return { k: kc, kept, overBudget: false, output };
}

/**
 * The command (design §5, §6.3): parse → buildContextPack → evaluateVerdicts → fitBudget, then the fitted output on
 * stdout. Returns 0 for every printed pack, degraded or over budget (REQ-007 AC4). A UsageError (U5–U7, or U1–U4/U8
 * from parseCommand) propagates before anything is printed, and runMain maps it to exit 2. Any other error propagates
 * before stdout is written, so runMain's rethrow exits 1 with nothing on stdout.
 * @param {string[]} argv the arguments after `asdd context`
 * @param {{ runCodegraph?: Function, checkKnowledge?: Function, openStore?: Function }} [ports] test seam (H-2)
 * @returns {Promise<0>}
 */
export async function run(argv, ports = {}) {
  const root = process.cwd();
  const opts = parseContextArgs(argv, root);
  const pack = evaluateVerdicts(await buildContextPack(root, opts, ports));
  const { output } = fitBudget(pack, opts.budget, opts.json ? 'json' : 'text');
  process.stdout.write(output);
  return 0;
}

await runMain(import.meta.url, run);
