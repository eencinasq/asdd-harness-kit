/**
 * K04 boundary test (design §1, §2, §7 "No code execution" and "Harness boundary", §12).
 *
 * Static scan of every source file under `src/`, `bin/` and `ui/` (spec files excluded) at run time, so it keeps
 * holding while new files are added. Each rule is a pure function over `{ rel, text }`; every rule has a negative
 * control below that feeds it a synthetic violating source, so a rule that cannot fail is caught.
 */
import assert from 'node:assert/strict';
import { type Dirent, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, posix, relative, sep } from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const PACKAGE_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** A source file, `rel` is POSIX and relative to the package root (`tools/qa-studio`). */
export interface SourceFile {
	rel: string;
	text: string;
}

export interface Violation {
	rule: string;
	rel: string;
	detail: string;
}

// ---- rules -------------------------------------------------------------------------------------------------------

/** Folders scanned at run time; whatever exists in them is checked. */
const SCAN_DIRS = ['src', 'bin', 'ui'];
const SKIP_DIRS = new Set(['node_modules', 'dist']);
const SOURCE_FILE = /\.[cm]?[jt]sx?$/;
const SPEC_FILE = /\.(?:e2e-)?spec\.[cm]?[jt]sx?$/;

/** AD05, the only file that may reference `.harness` (design §2 P05/AD05, §7 "Harness boundary"). */
const AD05 = 'src/adapters/harness-requirements.ts';

/** Modules that start a process or evaluate code (design §7 "No code execution"). */
const PROCESS_MODULES = new Set(['child_process', 'vm', 'worker_threads', 'cluster']);

/** The only package a domain module may import (contract: zod for schemas). */
const DOMAIN_PACKAGES = /^zod(?:\/|$)/;

/** Where application services may import from (design §1: ports and domain only). */
const APPLICATION_ALLOWED = ['src/application/', 'src/ports/', 'src/domain/'];

export function collectSources(root: string): SourceFile[] {
	const out: SourceFile[] = [];
	const walk = (dir: string) => {
		let entries: Dirent[];
		try {
			entries = readdirSync(dir, { withFileTypes: true });
		} catch {
			return;
		}
		for (const entry of entries) {
			const abs = join(dir, entry.name);
			if (entry.isDirectory()) {
				if (!SKIP_DIRS.has(entry.name)) walk(abs);
			} else if (entry.isFile() && SOURCE_FILE.test(entry.name) && !SPEC_FILE.test(entry.name)) {
				out.push({ rel: relative(root, abs).split(sep).join('/'), text: readFileSync(abs, 'utf8') });
			}
		}
	};
	for (const dir of SCAN_DIRS) walk(join(root, dir));
	return out.sort((a, b) => a.rel.localeCompare(b.rel));
}

/**
 * Removes comments (keeping line breaks). With `blankStrings`, string and template contents become spaces too, so
 * call patterns are matched in code only. A small scanner, not a parser: good enough for a boundary check.
 */
export function stripComments(text: string, blankStrings = false): string {
	let out = '';
	let quote: string | null = null;
	let i = 0;
	while (i < text.length) {
		const c = text[i] as string;
		const n = text[i + 1] ?? '';
		if (quote) {
			if (c === '\\') {
				out += blankStrings ? '  ' : c + n;
				i += 2;
				continue;
			}
			if (c === quote) {
				quote = null;
				out += c;
			} else {
				out += blankStrings && c !== '\n' ? ' ' : c;
			}
			i++;
			continue;
		}
		if (c === '\\') {
			out += c + n;
			i += 2;
			continue;
		}
		if (c === '/' && n === '/') {
			while (i < text.length && text[i] !== '\n') i++;
			continue;
		}
		if (c === '/' && n === '*') {
			const end = text.indexOf('*/', i + 2);
			const stop = end === -1 ? text.length : end + 2;
			out += text.slice(i, stop).replace(/[^\n]/g, ' ');
			i = stop;
			continue;
		}
		if (c === '"' || c === "'" || c === '`') quote = c;
		out += c;
		i++;
	}
	return out;
}

function lineOf(text: string, index: number): number {
	return text.slice(0, index).split('\n').length;
}

interface ModuleRef {
	spec: string;
	line: number;
}

/** Every module specifier: static import/export-from, side-effect import, literal import() and require(). */
export function moduleRefs(text: string): ModuleRef[] {
	const code = stripComments(text);
	const refs: ModuleRef[] = [];
	const staticRe = /(?<![\w$.])(?:import|export)\s+(?:type\s+)?(?:[^'"`;()]*?\s+from\s+)?(['"])([^'"\n]+)\1/g;
	const callRe = /(?<![\w$.])(?:import|require)\s*\(\s*(?:(['"])([^'"\n]+)\1|`([^`$]+)`)\s*[,)]/g;
	for (const m of code.matchAll(staticRe)) refs.push({ spec: m[2] as string, line: lineOf(code, m.index) });
	for (const m of code.matchAll(callRe)) refs.push({ spec: (m[2] ?? m[3]) as string, line: lineOf(code, m.index) });
	return refs;
}

/** `import(x)` / `require(x)` whose argument is not a plain string literal. */
function nonLiteralLoads(text: string): ModuleRef[] {
	const code = stripComments(text);
	const found: ModuleRef[] = [];
	for (const m of code.matchAll(/(?<![\w$.])(import|require)\s*\(/g)) {
		const rest = code.slice(m.index + m[0].length);
		const literal = /^\s*(?:(['"])[^'"\n]*\1|`[^`$]*`)\s*[,)]/.test(rest);
		if (!literal) found.push({ spec: `${m[1]}(${rest.slice(0, 30).split('\n')[0]}`, line: lineOf(code, m.index) });
	}
	return found;
}

/** Resolves a relative specifier against the file, as a package-relative POSIX path; null for package names. */
function resolveRelative(rel: string, spec: string): string | null {
	if (spec !== '.' && spec !== '..' && !spec.startsWith('./') && !spec.startsWith('../')) return null;
	return posix.normalize(posix.join(posix.dirname(rel), spec));
}

function bareName(spec: string): string {
	return spec.replace(/^node:/, '');
}

export function checkNoOutsideImports(file: SourceFile): Violation[] {
	const rule = 'no-outside-import';
	const out: Violation[] = [];
	for (const { spec, line } of moduleRefs(file.text)) {
		const resolved = resolveRelative(file.rel, spec);
		const outside =
			/^(?:cli|\.agents)(?:\/|$)/.test(spec) ||
			spec.startsWith('/') ||
			spec.startsWith('file:') ||
			(resolved !== null && (resolved === '..' || resolved.startsWith('../')));
		if (outside) out.push({ rule, rel: file.rel, detail: `line ${line}: '${spec}' resolves outside tools/qa-studio` });
	}
	return out;
}

export function checkNoProcessApis(file: SourceFile): Violation[] {
	const rule = 'no-process-api';
	const out: Violation[] = [];
	for (const { spec, line } of moduleRefs(file.text)) {
		if (PROCESS_MODULES.has(bareName(spec).split('/')[0] as string)) {
			out.push({ rule, rel: file.rel, detail: `line ${line}: imports '${spec}'` });
		}
	}
	for (const { spec, line } of nonLiteralLoads(file.text)) {
		out.push({ rule, rel: file.rel, detail: `line ${line}: non-literal ${spec}` });
	}
	const code = stripComments(file.text, true);
	const calls = [
		/(?<![\w$.])(?:spawn|spawnSync|exec|execSync|execFile|execFileSync|fork)\s*\(/g,
		/(?<![\w$.])process\s*\.\s*(?:binding|_linkedBinding|dlopen)\b/g,
	];
	for (const re of calls) {
		for (const m of code.matchAll(re)) {
			out.push({ rule, rel: file.rel, detail: `line ${lineOf(code, m.index)}: '${m[0]}'` });
		}
	}
	return out;
}

/**
 * The harness folder as a path segment (TL sess-qa-studio-329): preceded by start, a quote, `/`, `\`, backtick or
 * whitespace, and followed by `/`, `\`, a quote, backtick, whitespace or end. Property names such as
 * `input.harness_ref` or `x.harnessRoot` are not path segments. Comments stay in scope (design §7 grep).
 */
const HARNESS_SEGMENT = /(?<=^|['"`/\\\s])\.harness(?=$|['"`/\\\s])/g;

export function checkHarnessOnlyInAd05(file: SourceFile): Violation[] {
	if (file.rel === AD05) return [];
	return [...file.text.matchAll(HARNESS_SEGMENT)].map((m) => ({
		rule: 'harness-only-in-ad05',
		rel: file.rel,
		detail: `line ${lineOf(file.text, m.index)}: '.harness'`,
	}));
}

export function checkDomainPurity(file: SourceFile): Violation[] {
	if (!file.rel.startsWith('src/domain/')) return [];
	const rule = 'domain-pure';
	const out: Violation[] = [];
	for (const { spec, line } of moduleRefs(file.text)) {
		const resolved = resolveRelative(file.rel, spec);
		const allowed = resolved === null ? DOMAIN_PACKAGES.test(spec) : resolved.startsWith('src/domain/');
		if (!allowed) {
			const kind = builtinModules.includes(bareName(spec).split('/')[0] as string) ? 'Node built-in ' : '';
			out.push({ rule, rel: file.rel, detail: `line ${line}: imports ${kind}'${spec}'` });
		}
	}
	const code = stripComments(file.text, true);
	for (const m of code.matchAll(/(?<![\w$.])process\s*[.[]/g)) {
		out.push({ rule, rel: file.rel, detail: `line ${lineOf(code, m.index)}: uses the process global` });
	}
	return out;
}

export function checkApplicationLayer(file: SourceFile): Violation[] {
	if (!file.rel.startsWith('src/application/')) return [];
	const rule = 'application-layer';
	const out: Violation[] = [];
	for (const { spec, line } of moduleRefs(file.text)) {
		const resolved = resolveRelative(file.rel, spec);
		const bad =
			resolved === null
				? spec.startsWith('@nestjs/') || /^fs(?:\/|$)/.test(bareName(spec))
				: !APPLICATION_ALLOWED.some((prefix) => resolved.startsWith(prefix));
		if (bad) out.push({ rule, rel: file.rel, detail: `line ${line}: imports '${spec}'` });
	}
	return out;
}

// ---- tests -------------------------------------------------------------------------------------------------------

const RULES = [
	checkNoOutsideImports,
	checkNoProcessApis,
	checkHarnessOnlyInAd05,
	checkDomainPurity,
	checkApplicationLayer,
] as const;

function format(violations: Violation[]): string {
	return violations.map((v) => `${v.rule} ${v.rel}: ${v.detail}`).join('\n');
}

function src(rel: string, text: string): SourceFile {
	return { rel, text };
}

describe('K04 boundary (design §1, §2, §12)', () => {
	const tree = collectSources(PACKAGE_ROOT);

	test('the scan sees the package sources (src/domain/errors.ts at least) and no spec files', () => {
		const rels = tree.map((f) => f.rel);
		assert.ok(rels.includes('src/domain/errors.ts'), `scanned: ${rels.join(', ')}`);
		assert.equal(
			rels.some((r) => /\.(e2e-)?spec\.[cm]?[jt]sx?$/.test(r)),
			false,
		);
	});

	describe('REQ-007 c1: no import from outside tools/qa-studio (kit cli/, .agents/)', () => {
		test('REQ-007 c1: the current tree imports nothing outside tools/qa-studio', () => {
			const found = tree.flatMap(checkNoOutsideImports);
			assert.deepEqual(found, [], format(found));
		});

		test('REQ-007 c1: negative controls are detected', () => {
			const bad = [
				src('src/application/a.ts', "import { x } from '../../../../cli/src/harness/x.ts';"),
				src('src/mcp/b.ts', "export { y } from '../../../.agents/skills/y.ts';"),
				src('src/domain/c.ts', "import '../../../z.js';"),
				src('src/adapters/d.ts', "const m = await import('../../../../cli/src/m.mjs');"),
				src('bin/e.mjs', "const r = require('../../cli/x.cjs');"),
				src('src/f.ts', "import k from '/abs/cli/k.ts';"),
				src('src/g.ts', "import { h } from 'cli/src/harness/h.ts';"),
				src('src/h.ts', "import type { T } from '.agents/t';"),
			];
			for (const file of bad) {
				assert.ok(checkNoOutsideImports(file).length > 0, `not detected: ${file.rel}: ${file.text}`);
			}
			const ok = src('src/mcp/ok.ts', "import { a } from '../domain/a.ts';\nimport { z } from 'zod';");
			assert.deepEqual(checkNoOutsideImports(ok), []);
		});
	});

	describe('REQ-003 c11, REQ-004 c8: the server never starts a process or evaluates code', () => {
		test('REQ-003 c11, REQ-004 c8: no child_process, vm, worker_threads or non-literal import()/require()', () => {
			const found = tree.flatMap(checkNoProcessApis);
			assert.deepEqual(found, [], format(found));
		});

		test('REQ-003 c11, REQ-004 c8: negative controls are detected', () => {
			const bad = [
				"import { spawn } from 'node:child_process';",
				"import cp from 'child_process';",
				"import * as vm from 'node:vm';",
				"import { Worker } from 'worker_threads';",
				"import cluster from 'node:cluster';",
				"const cp = require('child_process');",
				"const cp = await import('node:child_process');",
				'const mod = await import(userPath);',
				'const mod = await import(`./gen/$' + '{name}.js`);',
				'const mod = require(configPath);',
				"spawn('npx', ['playwright', 'test']);",
				"execFile('node', [script]);",
				"execSync('npm test');",
				"exec('npm test', cb);",
				"fork('./worker.js');",
				"process.binding('spawn_sync');",
			];
			for (const text of bad) {
				assert.ok(checkNoProcessApis(src('src/application/x.ts', text)).length > 0, `not detected: ${text}`);
			}
			const ok = src(
				'src/domain/ok.ts',
				[
					'const m = /a(b)/.exec(text);',
					"const lazy = await import('./views.ts');",
					'// never spawn( a process, never child_process',
					"const note = 'the host runs npx playwright test, not the server';",
				].join('\n'),
			);
			assert.deepEqual(checkNoProcessApis(ok), []);
		});
	});

	describe('REQ-007 c2: only AD05 (src/adapters/harness-requirements.ts) references .harness', () => {
		test('REQ-007 c2: the string .harness appears in no other source file, comments included', () => {
			const found = tree.flatMap(checkHarnessOnlyInAd05);
			assert.deepEqual(found, [], format(found));
		});

		test('REQ-007 c2: negative controls are detected, AD05 itself is allowed', () => {
			const bad = [
				src('src/adapters/node-project-fs.ts', "const SKIP = ['.git', '.harness', 'node_modules'];"),
				src('src/domain/write-allowlist.ts', '// never under .harness/\nexport const x = 1;'),
				src('src/application/a.ts', "const p = join(root, '.harness/specs');"),
				src('bin/qa-studio.mjs', "const p = '.harness/state';"),
				src('ui/shared/x.ts', 'const re = /\\.harness\\//;'),
				src('src/application/b.ts', "const p = '.harness/specs';"),
				src('src/application/c.ts', "const p = join(root, '.harness', 'specs');"),
				src('src/application/d.ts', 'const p = `$' + '{root}/.harness/`;'),
				src('src/application/e.ts', '/* reads .harness/specs/<slug>/requirements.md */\nexport const y = 2;'),
				src('src/application/f.ts', 'const p = ".harness";'),
				src('src/application/g.ts', 'const p = `.harness`;'),
				src('src/application/h.ts', "const p = 'C:\\\\repo\\\\.harness\\\\specs';"),
				src('src/application/i.ts', '// .harness'),
			];
			for (const file of bad) {
				assert.ok(checkHarnessOnlyInAd05(file).length > 0, `not detected: ${file.rel}: ${file.text}`);
			}
			const notPaths = [
				src('src/mcp/a.ts', 'const ref = input.harness_ref;'),
				src('src/mcp/b.ts', 'const x = obj.harnessX;'),
				src('src/mcp/c.ts', 'const r = ctx.harnessRoot ?? input.harness_ref;'),
				src('src/mcp/d.ts', "const label = 'my.harness-kit';"),
				src('src/mcp/e.ts', "const p = 'a/.harnessed/b';"),
			];
			for (const file of notPaths) {
				assert.deepEqual(checkHarnessOnlyInAd05(file), [], `false positive: ${file.rel}: ${file.text}`);
			}
			assert.deepEqual(
				checkHarnessOnlyInAd05(src('src/adapters/harness-requirements.ts', "const SPECS = '.harness/specs';")),
				[],
			);
		});
	});

	describe('design §1 (DOM-01/02 inside the tool): src/domain is pure', () => {
		test('src/domain imports only zod and other src/domain modules, and uses no process global', () => {
			const found = tree.flatMap(checkDomainPurity);
			assert.deepEqual(found, [], format(found));
		});

		test('negative controls are detected', () => {
			const bad = [
				"import { readFileSync } from 'node:fs';",
				"import { join } from 'path';",
				"import { randomUUID } from 'node:crypto';",
				"import { Injectable } from '@nestjs/common';",
				"import { parse } from 'yaml';",
				"import { XMLParser } from 'fast-xml-parser';",
				"import { NodeProjectFs } from '../adapters/node-project-fs.ts';",
				"import { CaseDesignService } from '../application/case-design.service.ts';",
				"import type { ProjectFs } from '../ports/project-fs.ts';",
				"import { presenter } from '../mcp/result-presenter.ts';",
				'const root = process.cwd();',
				'const token = process.env.GITHUB_TOKEN;',
			];
			for (const text of bad) {
				assert.ok(checkDomainPurity(src('src/domain/x.ts', text)).length > 0, `not detected: ${text}`);
			}
			const ok = src(
				'src/domain/sub/ok.ts',
				"import { z } from 'zod';\nimport { QaFault } from '../errors.ts';\nimport type { A } from './a.ts';",
			);
			assert.deepEqual(checkDomainPurity(ok), []);
			assert.deepEqual(checkDomainPurity(src('src/adapters/fs.ts', "import { readFile } from 'node:fs';")), []);
		});
	});

	describe('design §1, §2: src/application depends on ports and domain only', () => {
		test('src/application imports no adapters, shells, Nest or fs', () => {
			const found = tree.flatMap(checkApplicationLayer);
			assert.deepEqual(found, [], format(found));
		});

		test('negative controls are detected', () => {
			const bad = [
				"import { NodeProjectFs } from '../adapters/node-project-fs.ts';",
				"import { AllureReader } from '../adapters/results/allure-reader.ts';",
				"import { Injectable } from '@nestjs/common';",
				"import { readFile } from 'node:fs/promises';",
				"import { statSync } from 'fs';",
				"import { present } from '../mcp/result-presenter.ts';",
				"import { run } from '../cli/check.ts';",
			];
			for (const text of bad) {
				assert.ok(checkApplicationLayer(src('src/application/x.ts', text)).length > 0, `not detected: ${text}`);
			}
			const ok = src(
				'src/application/ok.ts',
				"import type { ProjectFs } from '../ports/project-fs.ts';\nimport { QaFault } from '../domain/errors.ts';",
			);
			assert.deepEqual(checkApplicationLayer(ok), []);
		});
	});

	test('a violating tree on disk is collected and every rule reports it (temp dir, not the repo)', () => {
		const root = mkdtempSync(join(tmpdir(), 'qa-studio-boundary-'));
		try {
			const write = (rel: string, text: string) => {
				mkdirSync(join(root, dirname(rel)), { recursive: true });
				writeFileSync(join(root, rel), text);
			};
			write('src/domain/bad.ts', "import { readFileSync } from 'node:fs';\nconst p = '.harness/specs';");
			write('src/application/bad.ts', "import { A } from '../adapters/a.ts';\nimport x from '../../../cli/x.ts';");
			write('src/adapters/run.ts', "import { spawn } from 'node:child_process';");
			write('src/domain/bad.spec.ts', "import { spawn } from 'node:child_process';");
			write('src/node_modules/dep/index.js', "require('child_process');");
			const files = collectSources(root);
			assert.deepEqual(files.map((f) => f.rel).sort(), [
				'src/adapters/run.ts',
				'src/application/bad.ts',
				'src/domain/bad.ts',
			]);
			for (const rule of RULES) {
				assert.ok(files.flatMap(rule).length > 0, `${rule.name} found nothing in the violating tree`);
			}
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});
});
