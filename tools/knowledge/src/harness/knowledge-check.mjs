// GENERATED from cli/src/harness/knowledge-check.mjs by asdd kit vendor: edit the source, then rerun it.
/**
 * knowledge-check.mjs — is the knowledge index present and current? (ADR-002)
 *
 * The single implementation behind `asdd knowledge sync --check` and `asdd context`.
 * It loads no environment files and never opens .env* (REQ-012 AC5), and it is
 * outside the vendored knowledge-lib closure.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { scanKnowledge, KNOWLEDGE_DIR } from './knowledge-lib.mjs';

const INDEX_FILES = ['nodes.jsonl', 'edges.jsonl', 'chunks.jsonl'];

function readJsonl(path) {
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      try {
        return JSON.parse(l);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

/**
 * Compare the written index against a fresh scan of .harness/.
 * @param {string} root project root
 * @returns {{ state: 'ok'|'missing'|'stale', files: string[], counts: { nodes: number, edges: number, chunks: number } }}
 *   `files`: the missing (state `missing`) or stale (state `stale`) file names, in check order; `[]` when `ok`.
 *   `counts`: the fresh scan's sizes; all 0 when `missing` (no scan is run).
 */
export function checkKnowledgeIndex(root) {
  const dir = join(root, KNOWLEDGE_DIR);
  const missing = INDEX_FILES.filter((f) => !existsSync(join(dir, f)));
  if (missing.length) {
    return { state: 'missing', files: missing, counts: { nodes: 0, edges: 0, chunks: 0 } };
  }
  const { nodes, edges, chunks } = scanKnowledge(root);
  const counts = { nodes: nodes.length, edges: edges.length, chunks: chunks.length };
  const strip = (rows) => rows.map(({ embedding, ...rest }) => rest);
  const stale = [];
  if (JSON.stringify(readJsonl(join(dir, 'nodes.jsonl'))) !== JSON.stringify(nodes)) stale.push('nodes.jsonl');
  if (JSON.stringify(readJsonl(join(dir, 'edges.jsonl'))) !== JSON.stringify(edges)) stale.push('edges.jsonl');
  if (JSON.stringify(strip(readJsonl(join(dir, 'chunks.jsonl')))) !== JSON.stringify(chunks)) stale.push('chunks.jsonl');
  if (stale.length) return { state: 'stale', files: stale, counts };
  return { state: 'ok', files: [], counts };
}
