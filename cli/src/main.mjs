// The `asdd` command line: the harness commands agents, skills, and hooks run in a project, plus install, doctor,
// and the kit's own maintenance commands (those need the full CLI: the kit or its npm package).
import { spawn } from 'node:child_process';
import { constants } from 'node:os';
import { existsSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  CONTROL_COMMANDS,
  HARNESS_COMMANDS,
  KIT_COMMANDS,
  UsageError,
  allCommands,
  commandHelp,
  completion,
  parseCommand,
  resolveHarnessCommand,
  usage,
  wantsHelp,
} from './harness/commands.mjs';
import { CLI_ROOT, CliError, HARNESS_DIR, IS_FULL, isKit, VERSION } from './paths.mjs';
import { localAsdd, projectKitVersion, versionFit } from './pin.mjs';
import { err } from './ui.mjs';

/** `name <args>` without `asdd` and `[options]`: the overview lists commands, `--help` their options. */
const synopsis = (name) => usage(name).replace(/^asdd /, '').replace(/ \[options\]$/, '');
const lines = (rows) => rows.map(([name, help]) => `  asdd ${name.padEnd(30)} ${help ?? ''}`.trimEnd()).join('\n');
const rows = (names) => names.map(([name, e]) => [synopsis(name), e.help]);

export const HELP = () => `asdd ${VERSION}: ASDD + Harness Engineering kit

Harness (in a project; agents, skills, and hooks run these):
${lines(rows(allCommands().filter(([name]) => !name.startsWith('kit ') && !CONTROL_COMMANDS[name.split(' ')[0]])))}

Install and check:
${lines(rows(allCommands().filter(([name]) => CONTROL_COMMANDS[name.split(' ')[0]])))}
${lines([['install --interactive', 'the same, as a wizard'], ['install <dir> --pr', 'the same on a new branch, as a pull request (git + gh)']])}

Kit development (in the kit repo):
${lines(rows(Object.entries(KIT_COMMANDS).map(([n, e]) => [`kit ${n}`, e])))}

Other:
${lines([
  ['<command> --help', 'every option of a command (also: asdd help <command>)'],
  ['completion bash|zsh|fish', 'shell completion, e.g. source <(asdd completion zsh)'],
  ['--version | help', ''],
])}

In a project: npm i -D asdd-harness-kit (pinned by the lockfile; a global asdd hands commands to it) or npm i -g asdd-harness-kit.
Install and upgrade with npx: npx asdd-harness-kit install <dir>  (or npx github:eencinasq/asdd-harness-kit install <dir>)
`;

const FULL_ONLY = ['install', 'uninstall', 'kit', 'mcp'];

/** The project the command runs on: the nearest folder up from `cwd` that has .harness/, else `cwd`. */
export function projectRoot(cwd = process.cwd()) {
  for (let dir = resolve(cwd); ; dir = dirname(dir)) {
    if (existsSync(join(dir, '.harness'))) return dir;
    if (dirname(dir) === dir) return resolve(cwd);
  }
}

const real = (p) => {
  try {
    return realpathSync(p);
  } catch {
    return resolve(p);
  }
};

/**
 * Hooks whose scripts import no parser (they must answer whatever else in the package is broken): the dispatcher
 * validates their command line instead. observe is fail-open and silent (profiling design §12.3): a bad command line
 * still answers the runtime and exits 0 with no output.
 */
const PARSER_FREE_HOOKS = new Set(['gate', 'gate-edit', 'verify', 'span']);

/** Signals passed on to a delegated asdd, so a hook timeout or Ctrl-C that reaches this one also stops it. */
const FORWARDED = ['SIGINT', 'SIGTERM', 'SIGHUP'];

/** Runs `bin` with this terminal (hooks read their payload from stdin); resolves its exit status (128+signal if killed). */
function delegate(bin, args, cwd) {
  return new Promise((done) => {
    const child = spawn(process.execPath, [bin, ...args], { cwd, stdio: 'inherit', env: { ...process.env, ASDD_DELEGATED: '1' } });
    const forward = (signal) => child.kill(signal);
    for (const s of FORWARDED) process.on(s, forward);
    const finish = (code) => {
      for (const s of FORWARDED) process.off(s, forward);
      done(code);
    };
    child.on('error', () => finish(1));
    child.on('exit', (code, signal) => finish(code ?? 128 + (constants.signals[signal] ?? 0)));
  });
}

/**
 * A harness command runs on the project root. Projects get no copy of the CLI: when the project installed asdd as a
 * devDependency and this is another asdd (a global one), the project's runs it, so every developer and hook gets the
 * version its lockfile pinned. Otherwise this asdd must fit the kit the project installed (another major refuses).
 * The script then runs in this process (no second node start: hooks run on every shell command).
 * @returns {Promise<number | undefined>} an exit status, or undefined when the script set its own
 */
async function runHarness(args) {
  const command = resolveHarnessCommand(args);
  if (command.error) throw new CliError(command.error, 2);
  const root = projectRoot();
  if (!process.env.ASDD_DELEGATED && !isKit(root)) {
    const local = localAsdd(root);
    if (local && real(local.bin) !== real(join(CLI_ROOT, 'bin/asdd.mjs'))) return delegate(local.bin, args, root);
    const fit = versionFit(VERSION, projectKitVersion(root));
    if (fit.level === 'fail') throw new CliError(fit.message);
    // The hooks' stderr is what the runtime shows: keep gate and verify quiet.
    // stderr: stdout may be JSON (asdd drift --json).
    if (fit.level === 'warn' && !['gate', 'gate-edit', 'verify', 'boot'].includes(args[0])) process.stderr.write(`⚠ ${fit.message}\n`);
  }
  if (wantsHelp(command.argv)) {
    process.stdout.write(commandHelp(command.name));
    return 0;
  }
  if (PARSER_FREE_HOOKS.has(command.name)) parseCommand(command.name, command.argv);
  const script = join(HARNESS_DIR, command.script);
  if (!existsSync(script)) {
    throw new CliError(
      command.module
        ? `the ${command.module} module is not installed in this project: asdd install . --modules=${command.module}`
        : `this asdd copy has no ${command.script}; reinstall it: npx asdd-harness-kit install .`,
    );
  }
  process.chdir(root);
  const { run } = await import(pathToFileURL(script).href);
  return run(command.argv);
}

async function kit([name, ...args]) {
  if (!KIT_COMMANDS[name]) throw new CliError(`usage: asdd kit ${Object.keys(KIT_COMMANDS).join('|')} [options] (got ${name ?? 'nothing'})`, 2);
  if (wantsHelp(args)) {
    process.stdout.write(commandHelp(`kit ${name}`));
    return 0;
  }
  const { run } = await import(KIT_COMMANDS[name].module);
  return run(args);
}

/** `asdd mcp install|uninstall`: the kit's chat MCP servers at user level (mcp-user-install, ADR-001). */
async function mcp([sub, ...args]) {
  const subs = Object.keys(CONTROL_COMMANDS.mcp?.sub ?? {});
  if (!subs.includes(sub)) {
    if (!sub || wantsHelp([sub])) return help(['mcp']);
    throw new CliError(`usage: asdd mcp ${subs.join('|')} [options] (got ${sub})`, 2);
  }
  if (wantsHelp(args)) {
    process.stdout.write(commandHelp(`mcp ${sub}`));
    return 0;
  }
  // Parsed here, as for install: the Installer layer depends on Shared only.
  const { run } = await import('./mcp/install.mjs');
  return run(sub, parseCommand(`mcp ${sub}`, args));
}

/** `asdd install --help`: the registry's help plus the modules and runtimes the kit ships. */
async function installHelpText() {
  const { installHelp } = await import('./install/options.mjs');
  return installHelp(commandHelp('install'));
}

/** `asdd help [command…]`: the overview, or one command's generated help. */
async function help(words) {
  if (!words.length) {
    process.stdout.write(HELP());
    return 0;
  }
  const name = words.join(' ');
  const text = name === 'install' ? await installHelpText() : commandHelp(name);
  if (!text) {
    const group = HARNESS_COMMANDS[name]?.sub ?? CONTROL_COMMANDS[name]?.sub ?? (name === 'kit' ? KIT_COMMANDS : null);
    if (!group) throw new CliError(`unknown command: ${name} (run: asdd help)`, 2);
    process.stdout.write(`asdd ${name}: ${Object.keys(group).join(' | ')}  (asdd help ${name} <command>)\n`);
    return 0;
  }
  process.stdout.write(text);
  return 0;
}

/** @returns {Promise<number | undefined>} exit status (undefined: a harness script set its own) */
export async function main(argv) {
  let [command, ...args] = argv;
  try {
    if (!command || command === '--help' || command === '-h') return await help([]);
    if (command === 'help') return await help(args);
    if (command === 'completion') {
      process.stdout.write(completion(args[0]));
      return 0;
    }
    if (command === '--version' || command === '-v' || command === 'version') {
      process.stdout.write(`${VERSION}\n`);
      return 0;
    }
    if (Number(process.versions.node.split('.')[0]) < 22) throw new CliError(`asdd needs Node.js 22 or newer (found ${process.versions.node})`);
    if (HARNESS_COMMANDS[command]) return await runHarness([command, ...args]);
    const known = ['install', 'uninstall', 'doctor', 'kit', 'mcp'];
    // `npx asdd-harness-kit <dir> [options]` and `--interactive` (the pre-CLI form) still install.
    if (!known.includes(command) && (command.startsWith('-') || !/^[a-z-]+$/.test(command))) {
      args = [command, ...args];
      command = 'install';
    }
    if (CONTROL_COMMANDS[command] && !CONTROL_COMMANDS[command].sub && wantsHelp(args)) {
      process.stdout.write(command === 'install' ? await installHelpText() : commandHelp(command));
      return 0;
    }
    if (FULL_ONLY.includes(command) && !IS_FULL) {
      throw new CliError(`asdd ${command} comes with the full asdd-harness-kit package: npx asdd-harness-kit ${command} …`, 2);
    }
    switch (command) {
      case 'install': {
        // Parsed here: the Installer layer depends on Shared only (domain-layer.project.md), not on the Harness parser.
        const { install } = await import('./install/index.mjs');
        return await install(parseCommand('install', args), { help: await installHelpText() });
      }
      case 'uninstall': {
        const { uninstall } = await import('./uninstall.mjs');
        return uninstall(args);
      }
      case 'doctor': {
        const { doctor } = await import('./doctor.mjs');
        return doctor(args);
      }
      case 'kit':
        return await kit(args);
      case 'mcp':
        return await mcp(args);
      default:
        throw new CliError(`unknown command: ${command} (run: asdd help)`, 2);
    }
  } catch (error) {
    if (!(error instanceof CliError) && !(error instanceof UsageError)) throw error;
    err(error.message);
    return error.code;
  }
}

export const BIN = fileURLToPath(new URL('../bin/asdd.mjs', import.meta.url));
