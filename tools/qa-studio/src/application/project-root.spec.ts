import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { QaFault } from '../domain/errors.ts';
import {
	containsUnexpandedVariable,
	PROJECT_ROOT_ENV,
	type ProjectRootInput,
	type ProjectRootProbe,
	resolveProjectRoot,
} from './project-root.ts';

const KIT = '/home/dev/asdd-harness-kit';
/** The project the MCP client has open: the first file:// root of roots/list, adopted by C11 as an absolute path. */
const OPEN = '/home/dev/open-project';
const TARGET = '/home/dev/shop';
const LAUNCH = '/home/dev/launch';
/** Built from parts so the literal placeholder text needs no lint suppression. */
const DOLLAR = '$';
const WORKSPACE_FOLDER = `${DOLLAR}{workspaceFolder}`;

function probeOf(...dirs: string[]): ProjectRootProbe & { calls: string[] } {
	const known = new Set(dirs);
	const calls: string[] = [];
	return {
		calls,
		isDirectory: async (path: string) => {
			calls.push(path);
			return known.has(path);
		},
	};
}

function serverInput(
	env: Record<string, string | undefined>,
	probe: ProjectRootProbe,
	extra: { clientRoot?: string; cwd?: string } = {},
): ProjectRootInput {
	return {
		mode: 'server',
		env,
		cwd: extra.cwd ?? LAUNCH,
		probe,
		...(extra.clientRoot === undefined ? {} : { clientRoot: extra.clientRoot }),
	};
}

async function rejectsInvalid(input: ProjectRootInput, value: string): Promise<void> {
	await assert.rejects(resolveProjectRoot(input), (error: unknown) => {
		assert.ok(error instanceof QaFault, 'expected a QaFault');
		assert.equal(error.code, 'PROJECT_ROOT_INVALID');
		assert.ok(error.message.includes(value), `message names the value: ${error.message}`);
		assert.ok(
			error.named.some((item) => item.kind === 'value' && item.name === value),
			'named items carry the offending value',
		);
		return true;
	});
}

describe('A01 project root resolution (ADR-007, ADR-010)', () => {
	test('REQ-007 c6: the server uses the absolute QA_STUDIO_PROJECT_ROOT value as the root', async () => {
		const result = await resolveProjectRoot(serverInput({ [PROJECT_ROOT_ENV]: TARGET }, probeOf(TARGET, KIT)));
		assert.deepEqual(result, { root: TARGET, source: 'env' });
	});

	test('REQ-007 c6: the variable name is QA_STUDIO_PROJECT_ROOT', () => {
		assert.equal(PROJECT_ROOT_ENV, 'QA_STUDIO_PROJECT_ROOT');
	});

	test('REQ-007 c6: a trailing separator on the variable value is dropped from the root', async () => {
		const result = await resolveProjectRoot(serverInput({ [PROJECT_ROOT_ENV]: `${TARGET}/` }, probeOf(TARGET)));
		assert.deepEqual(result, { root: TARGET, source: 'env' });
	});

	test('REQ-007 c6: the variable wins over the root the MCP client reports (ADR-010)', async () => {
		const result = await resolveProjectRoot(
			serverInput({ [PROJECT_ROOT_ENV]: TARGET }, probeOf(TARGET, OPEN, LAUNCH), { clientRoot: OPEN }),
		);
		assert.deepEqual(result, { root: TARGET, source: 'env' });
	});

	test('REQ-007 c8: with no variable the server operates on the root the MCP client reports', async () => {
		const result = await resolveProjectRoot(serverInput({}, probeOf(OPEN, LAUNCH), { clientRoot: OPEN }));
		assert.deepEqual(result, { root: OPEN, source: 'client-roots' });
	});

	test('REQ-007 c8: with no variable and no client root the server operates on its working directory', async () => {
		const result = await resolveProjectRoot(serverInput({}, probeOf(LAUNCH)));
		assert.deepEqual(result, { root: LAUNCH, source: 'cwd' });
	});

	test('REQ-007 c8: the kit checkout is never a fallback (ADR-010 replaces ADR-007 decision 2)', async () => {
		const probe = probeOf(KIT, LAUNCH);
		const result = await resolveProjectRoot(serverInput({}, probe));
		assert.notEqual(result.root, KIT);
		assert.ok(!probe.calls.includes(KIT), 'the kit checkout is not probed');
	});

	test('REQ-007 c9: an empty or blank variable counts as unset: client root, else working directory', async () => {
		for (const value of ['', '   ']) {
			const withRoot = await resolveProjectRoot(
				serverInput({ [PROJECT_ROOT_ENV]: value }, probeOf(OPEN, LAUNCH), { clientRoot: OPEN }),
			);
			assert.deepEqual(withRoot, { root: OPEN, source: 'client-roots' });
			const without = await resolveProjectRoot(serverInput({ [PROJECT_ROOT_ENV]: value }, probeOf(LAUNCH)));
			assert.deepEqual(without, { root: LAUNCH, source: 'cwd' });
		}
	});

	test('REQ-007 c9: a literal workspaceFolder placeholder counts as unset and falls to the client root (ADR-010)', async () => {
		// Was "fails closed with PROJECT_ROOT_INVALID" under ADR-007 decision 2: a host that does not expand the
		// placeholder (Claude Desktop) made every tool fail. ADR-010 adopts spec-drift's optionalRoot rule instead.
		for (const value of [WORKSPACE_FOLDER, `${WORKSPACE_FOLDER}/apps/shop`, `${DOLLAR}{env:HOME}/x`]) {
			const result = await resolveProjectRoot(
				serverInput({ [PROJECT_ROOT_ENV]: value }, probeOf(OPEN, LAUNCH), { clientRoot: OPEN }),
			);
			assert.deepEqual(result, { root: OPEN, source: 'client-roots' });
		}
	});

	test('REQ-007 c9: a placeholder with no client root falls to the working directory', async () => {
		const result = await resolveProjectRoot(serverInput({ [PROJECT_ROOT_ENV]: WORKSPACE_FOLDER }, probeOf(LAUNCH)));
		assert.deepEqual(result, { root: LAUNCH, source: 'cwd' });
	});

	test('REQ-007 c10: a client root that is not an existing directory fails closed, with no fallback to the working directory', async () => {
		const probe = probeOf(LAUNCH);
		await rejectsInvalid(serverInput({}, probe, { clientRoot: '/gone/project' }), '/gone/project');
		assert.deepEqual(probe.calls, ['/gone/project'], 'the working directory is never probed as a fallback');
	});

	test('REQ-007 c10: a working directory that is not a directory fails closed', async () => {
		await rejectsInvalid(serverInput({}, probeOf(), { cwd: '/gone/cwd' }), '/gone/cwd');
	});

	test('REQ-007 c8: with no flag and no variable the CLI operates on the launch (working) directory', async () => {
		const result = await resolveProjectRoot({ mode: 'cli', env: {}, cwd: LAUNCH, probe: probeOf(LAUNCH) });
		assert.deepEqual(result, { root: LAUNCH, source: 'cwd' });
	});

	test('REQ-007 c6: the CLI uses the variable when no --project flag is given', async () => {
		const result = await resolveProjectRoot({
			mode: 'cli',
			env: { [PROJECT_ROOT_ENV]: TARGET },
			cwd: LAUNCH,
			probe: probeOf(TARGET, LAUNCH),
		});
		assert.deepEqual(result, { root: TARGET, source: 'env' });
	});

	test('REQ-007 c6: the CLI --project flag wins over the variable and the working directory', async () => {
		const result = await resolveProjectRoot({
			mode: 'cli',
			flag: '/home/dev/other',
			env: { [PROJECT_ROOT_ENV]: TARGET },
			cwd: LAUNCH,
			probe: probeOf('/home/dev/other', TARGET, LAUNCH),
		});
		assert.deepEqual(result, { root: '/home/dev/other', source: 'flag' });
	});

	test('REQ-007 c6: a relative --project flag resolves against the working directory', async () => {
		const result = await resolveProjectRoot({
			mode: 'cli',
			flag: '../shop/./',
			env: {},
			cwd: LAUNCH,
			probe: probeOf(TARGET),
		});
		assert.deepEqual(result, { root: TARGET, source: 'flag' });
	});

	test('REQ-007 c10: an unexpanded bare $NAME still fails closed, even with a client root (only a brace placeholder counts as unset)', async () => {
		for (const value of ['$HOME/shop', '/home/$USER/shop', '$PWD']) {
			const probe = probeOf(OPEN, LAUNCH, '/home/dev/shop');
			await rejectsInvalid(serverInput({ [PROJECT_ROOT_ENV]: value }, probe, { clientRoot: OPEN }), value);
			assert.deepEqual(probe.calls, [], 'no other root is probed');
		}
	});

	test('REQ-007 c10: a variable naming a missing absolute path fails closed, even with a client root', async () => {
		const probe = probeOf(OPEN, LAUNCH);
		await rejectsInvalid(
			serverInput({ [PROJECT_ROOT_ENV]: '/nope/missing' }, probe, { clientRoot: OPEN }),
			'/nope/missing',
		);
		assert.deepEqual(probe.calls, ['/nope/missing'], 'neither the client root nor the working directory is probed');
	});

	test('REQ-007 c10: a relative variable value fails closed (hosts may start the server from /)', async () => {
		await rejectsInvalid(serverInput({ [PROJECT_ROOT_ENV]: 'shop' }, probeOf(LAUNCH, '/shop')), 'shop');
		await rejectsInvalid(serverInput({ [PROJECT_ROOT_ENV]: '~/shop' }, probeOf(LAUNCH)), '~/shop');
	});

	test('ADR-007 REQ-007 c6: the CLI is unchanged by ADR-010: it fails closed on a placeholder in the variable instead of using the working directory', async () => {
		await rejectsInvalid(
			{ mode: 'cli', env: { [PROJECT_ROOT_ENV]: WORKSPACE_FOLDER }, cwd: LAUNCH, probe: probeOf(LAUNCH) },
			WORKSPACE_FOLDER,
		);
	});

	test('ADR-007: an invalid --project flag fails closed', async () => {
		await rejectsInvalid({ mode: 'cli', flag: '/missing', env: {}, cwd: LAUNCH, probe: probeOf(LAUNCH) }, '/missing');
		await rejectsInvalid(
			{ mode: 'cli', flag: WORKSPACE_FOLDER, env: {}, cwd: LAUNCH, probe: probeOf(LAUNCH) },
			WORKSPACE_FOLDER,
		);
		await rejectsInvalid({ mode: 'cli', flag: '  ', env: {}, cwd: LAUNCH, probe: probeOf(LAUNCH) }, '  ');
	});

	test('ADR-007: a probe error is reported as PROJECT_ROOT_INVALID naming the value', async () => {
		const probe: ProjectRootProbe = {
			isDirectory: async () => {
				throw new Error('EACCES');
			},
		};
		await rejectsInvalid(serverInput({ [PROJECT_ROOT_ENV]: TARGET }, probe), TARGET);
	});

	test('ADR-007: Windows absolute paths are accepted as absolute', async () => {
		const value = 'C:\\work\\shop';
		const result = await resolveProjectRoot(serverInput({ [PROJECT_ROOT_ENV]: value }, probeOf(value)));
		assert.deepEqual(result, { root: value, source: 'env' });
	});

	test('ADR-007: unexpanded variable detection', () => {
		assert.equal(containsUnexpandedVariable(WORKSPACE_FOLDER), true);
		assert.equal(containsUnexpandedVariable(`${DOLLAR}{env:HOME}/x`), true);
		assert.equal(containsUnexpandedVariable('/a/$B/c'), true);
		assert.equal(containsUnexpandedVariable('/home/dev/shop'), false);
		assert.equal(containsUnexpandedVariable('/home/dev/price$'), false);
		assert.equal(containsUnexpandedVariable('/home/dev/a$1'), false);
	});
});
