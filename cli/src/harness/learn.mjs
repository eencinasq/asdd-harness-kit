#!/usr/bin/env node
/**
 * learn.mjs — the self-improving harness loop (QG-LEARN-*).
 *
 *   asdd learn                 # derive patterns, write patterns.json, print open ones
 *   asdd learn --all           # print every pattern, including watching/verified
 *   asdd learn --json          # print patterns.json content
 *   asdd learn --summary       # print only the summary as JSON (used by sync-state)
 *   asdd learn --signatures    # failure-log signatures in use, to reuse verbatim
 *   asdd learn --export [--out <file>]  # lessons on kit-owned controls, for an upstream issue
 *
 * Every run first folds local raw signals into this author's weekly summary
 * (compactSignals); set HARNESS_AUTHOR to name the author (CI: `ci`). It also
 * records this project's published spec-drift PR reviews from the local publish
 * log (ingestReviewMetrics: counts per checklist rule; PR_REVIEW_ROOT, HARNESS_REVIEW_PROJECT).
 *   asdd learn --propose LP-…  # scaffold docs/knowledge-base/steering-proposals/SP-NNN.md
 *
 * sync-state.mjs runs the derive step after every state sync. Agents never set a
 * proposal past `proposed`; the Tech Lead records accepted/rejected/applied.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  PATTERNS_FILE,
  PROPOSALS_DIR,
  PROPOSAL_TEMPLATE,
  KIT_REPO,
  compactSignals,
  exportLessons,
  derivePatterns,
  ingestReviewMetrics,
  failureSignatures,
  nextProposalId,
  readPatterns,
  writePatterns,
} from './learning-lib.mjs';
import { parseCommand, runMain } from './commands.mjs';
import { resolveTemplate } from './template.mjs';

export async function run(argv = process.argv.slice(2)) {
  const root = process.cwd();
  const { values } = parseCommand('learn', argv);

  if (values.help) {
    console.log('Usage: asdd learn [--all | --json | --summary | --signatures | --check | --export [--out <file>] | --propose <LP-id>]');
    process.exit(0);
  }

  if (values.signatures) {
    const sigs = failureSignatures(root);
    if (!sigs.length) console.log('(no signed failure-log entries yet)');
    for (const s of sigs) console.log(`  ×${String(s.entries).padEnd(3)} ${s.signature}`);
    process.exit(0);
  }

  if (values.check) {
    const { patterns, unsigned_failures } = derivePatterns(root);
    const onDisk = readPatterns(root);
    const stale = !onDisk
      || JSON.stringify(onDisk.patterns) !== JSON.stringify(patterns)
      || (onDisk.summary?.unsigned_failures ?? 0) !== unsigned_failures;
    if (stale) {
      console.error(`FAIL  ${PATTERNS_FILE} is stale — run asdd learn`);
      process.exit(1);
    }
    console.log(`OK    ${PATTERNS_FILE} — ${patterns.length} patterns`);
    process.exit(0);
  }

  const reviews = ingestReviewMetrics(root);
  const compacted = compactSignals(root);
  const data = writePatterns(root);
  data.summary.compacted = compacted.compacted;

  if (values.summary) {
    console.log(JSON.stringify(data.summary));
    process.exit(0);
  }

  if (values.export) {
    const { lessons, markdown } = exportLessons(root);
    const out = values.out ?? null;
    if (!out) {
      process.stdout.write(markdown);
      process.exit(0);
    }
    writeFileSync(join(root, out), markdown);
    console.log(`wrote ${lessons.length} lesson(s) to ${out}`);
    // Never sent automatically: review the file, then open the issue yourself.
    if (lessons.length) console.log(`review it, then: gh issue create --repo ${KIT_REPO} --title "Harness lessons" --body-file ${out}`);
    process.exit(0);
  }

  if (values.propose !== undefined) {
    const id = values.propose;
    const pattern = data.patterns.find((p) => p.id === id);
    if (!pattern) {
      console.error(`pattern ${id ?? '(missing)'} not found — run learn.mjs --all to list pattern IDs`);
      process.exit(1);
    }
    // The project's own copy (PROPOSAL_TEMPLATE) when it keeps one, else the template shipped with the CLI
    const templatePath = resolveTemplate(root, 'steering-proposal.md')?.path;
    if (!templatePath) {
      console.error('missing template steering-proposal.md (asdd template lists them)');
      process.exit(1);
    }
    const spId = nextProposalId(root);
    const change = pattern.kind === 'noise' ? 'loosen-sensor' : 'add-guide';
    const evidence = pattern.examples.map((e) => `- ${e}`).join('\n');
    const text = readFileSync(templatePath, 'utf8')
      .replaceAll('{{id}}', spId)
      .replaceAll('{{pattern}}', pattern.id)
      .replaceAll('{{signature}}', pattern.signature)
      .replaceAll('{{kind}}', pattern.kind)
      .replaceAll('{{change}}', change)
      .replaceAll('{{occurrences}}', String(pattern.occurrences))
      .replaceAll('{{slices}}', pattern.slices.join(', ') || '—')
      .replaceAll('{{evidence}}', evidence || '- (none recorded)');
    const rel = `${PROPOSALS_DIR}/${spId}.md`;
    mkdirSync(join(root, PROPOSALS_DIR), { recursive: true });
    writeFileSync(join(root, rel), text, { flag: 'wx' });
    console.log(`created ${rel} for ${pattern.id} (${pattern.signature}) — fill control, change, and success, then ask the Tech Lead to decide`);
    process.exit(0);
  }

  if (values.json) {
    console.log(JSON.stringify(data, null, 2));
    process.exit(0);
  }

  const shown = values.all ? data.patterns : data.patterns.filter((p) => p.status === 'open' || p.proposals.some((x) => x.status === 'ineffective'));
  const s = data.summary;
  console.log(`learning → ${s.patterns} patterns: ${s.open} open, ${s.in_flight} in flight, ${s.verified} verified (${PATTERNS_FILE})`);
  if (compacted.compacted) console.log(`compacted ${compacted.compacted} local signal file(s) into ${compacted.summaries.join(', ')}`);
  if (reviews.ingested) console.log(`recorded ${reviews.ingested} published PR review(s) of ${reviews.project} from ${reviews.file}`);
  if (s.unsigned_failures) console.log(`note: ${s.unsigned_failures} failure-log entr${s.unsigned_failures === 1 ? 'y has' : 'ies have'} no **Signature:** line and cannot be counted`);
  for (const p of shown) {
    const props = p.proposals.length ? ` [${p.proposals.map((x) => `${x.id}:${x.status}`).join(', ')}]` : '';
    const reopened = p.reopened ? ' (reopened: applied change did not stop it)' : '';
    console.log(`  ${p.id}  ${p.status.padEnd(11)} ${p.kind.padEnd(6)} ×${p.occurrences}  ${p.signature}${props}${reopened}`);
  }
  if (!shown.length) console.log('  (no open patterns)');
  const open = data.patterns.filter((p) => p.status === 'open');
  if (open.length) console.log(`next: asdd learn --propose ${open[0].id}`);
}

await runMain(import.meta.url, run);
