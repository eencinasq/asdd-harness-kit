#!/usr/bin/env node
/**
 * template.mjs — `asdd template [<name>] [--out <path>]`: the ASDD artifact templates (capability, requirements,
 * design, tasks, intent, the reports, the steering proposal, the slice manifest stub). They ship with the CLI
 * (cli/steering/templates/) and are not copied into projects (client-ci-seeds REQ-005). A project that keeps its own
 * version at .harness/steering/templates/<file> gets that one instead.
 *
 *   asdd template                       list the templates and where each one comes from
 *   asdd template capability            print a template (the extension is optional)
 *   asdd template intent --out <path>   write it to a new file (never overwrites)
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseCommand, runMain, UsageError } from './commands.mjs';

/** The templates shipped with this CLI (src and dist both sit two levels under cli/). */
export const KIT_TEMPLATES = join(import.meta.dirname, '../../steering/templates');
/** Where a project may keep its own version of a template. */
export const PROJECT_TEMPLATES = '.harness/steering/templates';

const files = (dir) => {
  try {
    return readdirSync(dir).filter((f) => !f.startsWith('.') && !f.startsWith('_'));
  } catch {
    return [];
  }
};

/** `capability` or `capability.md` → the file name, matched against both template folders. */
function fileName(root, name) {
  const all = new Set([...files(KIT_TEMPLATES), ...files(join(root, PROJECT_TEMPLATES))]);
  if (all.has(name)) return name;
  return [...all].find((f) => f.replace(/\.[^.]+$/, '') === name || f.replace(/\.stub\.json$/, '') === name) ?? null;
}

/**
 * The template file to use: the project's own copy when it has one, else the CLI's. Null when neither has it.
 * @returns {{ file: string, path: string, source: 'project' | 'kit' } | null}
 */
export function resolveTemplate(root, name) {
  const file = fileName(root, name);
  if (!file) return null;
  const own = join(root, PROJECT_TEMPLATES, file);
  if (existsSync(own)) return { file, path: own, source: 'project' };
  const kit = join(KIT_TEMPLATES, file);
  return existsSync(kit) ? { file, path: kit, source: 'kit' } : null;
}

/** Every template name, with the source `resolveTemplate` would pick. */
export function listTemplates(root) {
  const names = [...new Set([...files(KIT_TEMPLATES), ...files(join(root, PROJECT_TEMPLATES))])].sort();
  return names.map((file) => resolveTemplate(root, file));
}

export async function run(argv = process.argv.slice(2)) {
  const root = process.cwd();
  const { values, args } = parseCommand('template', argv);
  if (!args.name) {
    if (values.out) throw new UsageError('--out needs a template name');
    for (const t of listTemplates(root)) process.stdout.write(`${t.file}${t.source === 'project' ? '  (project copy)' : ''}\n`);
    return 0;
  }
  const t = resolveTemplate(root, args.name);
  if (!t) {
    const known = listTemplates(root).map((x) => x.file).join(', ');
    throw new UsageError(`unknown template: ${args.name} (known: ${known})`);
  }
  const text = readFileSync(t.path, 'utf8');
  if (!values.out) {
    process.stdout.write(text);
    return 0;
  }
  const out = resolve(root, values.out);
  if (existsSync(out)) {
    process.stderr.write(`✗ ${values.out} exists: asdd template never overwrites\n`);
    return 1;
  }
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, text);
  process.stdout.write(`WRITE ${values.out} (from ${t.source === 'project' ? `${PROJECT_TEMPLATES}/${t.file}` : `the asdd template ${t.file}`})\n`);
  return 0;
}

await runMain(import.meta.url, run);
