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

function serverInput(env: Record<string, string | undefined>, probe: ProjectRootProbe): ProjectRootInput {
	return { mode: 'server', env, cwd: '/', kitCheckout: KIT, probe };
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

describe('A01 project root resolution (ADR-007)', () => {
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

	test('REQ-007 c8: with no variable the server operates on the kit checkout (its launch directory)', async () => {
		const result = await resolveProjectRoot(serverInput({}, probeOf(KIT)));
		assert.deepEqual(result, { root: KIT, source: 'kit-checkout' });
	});

	test('REQ-007 c8: an empty or blank variable counts as unset and gives the kit checkout', async () => {
		for (const value of ['', '   ']) {
			const result = await resolveProjectRoot(serverInput({ [PROJECT_ROOT_ENV]: value }, probeOf(KIT)));
			assert.deepEqual(result, { root: KIT, source: 'kit-checkout' });
		}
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

	test('ADR-007 REQ-007 c6: a literal workspaceFolder placeholder fails closed with PROJECT_ROOT_INVALID and no fallback', async () => {
		const value = WORKSPACE_FOLDER;
		const probe = probeOf(KIT, '/');
		await rejectsInvalid(serverInput({ [PROJECT_ROOT_ENV]: value }, probe), value);
		assert.deepEqual(probe.calls, [], 'the kit checkout is never probed as a fallback');
	});

	test('ADR-007 REQ-007 c6: an unexpanded brace placeholder inside a longer path fails closed', async () => {
		const value = `${WORKSPACE_FOLDER}/apps/shop`;
		await rejectsInvalid(serverInput({ [PROJECT_ROOT_ENV]: value }, probeOf(KIT)), value);
	});

	test('ADR-007 REQ-007 c6: an unexpanded $NAME fails closed', async () => {
		for (const value of ['$HOME/shop', '/home/$USER/shop', '$PWD']) {
			await rejectsInvalid(serverInput({ [PROJECT_ROOT_ENV]: value }, probeOf(KIT, '/home/dev/shop')), value);
		}
	});

	test('ADR-007 REQ-007 c6: a variable naming a missing path or a non-directory fails closed', async () => {
		await rejectsInvalid(serverInput({ [PROJECT_ROOT_ENV]: '/nope/missing' }, probeOf(KIT)), '/nope/missing');
	});

	test('ADR-007 REQ-007 c6: a relative variable value fails closed (hosts may start the server from /)', async () => {
		await rejectsInvalid(serverInput({ [PROJECT_ROOT_ENV]: 'shop' }, probeOf(KIT, '/shop')), 'shop');
		await rejectsInvalid(serverInput({ [PROJECT_ROOT_ENV]: '~/shop' }, probeOf(KIT)), '~/shop');
	});

	test('ADR-007 REQ-007 c6: the CLI fails closed on an invalid variable instead of using the working directory', async () => {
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

	test('ADR-007: a kit checkout that is not a directory fails closed', async () => {
		await rejectsInvalid(serverInput({}, probeOf()), KIT);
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
