/** C11 `WorkspaceRoot` (ADR-010; REQ-007 c8). Cases follow tools/spec-drift/src/workspace/workspace-root.spec.ts. */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { WorkspaceRoot } from './workspace-root.ts';

describe('C11 WorkspaceRoot (ADR-010)', () => {
	test('REQ-007 c8: before the client reports anything there is no client root', () => {
		assert.equal(new WorkspaceRoot().clientRoot(), undefined);
	});

	test('REQ-007 c8: adopts the first file:// root as an absolute path', () => {
		const workspace = new WorkspaceRoot();
		workspace.adoptClientRoots([{ uri: 'file:///Users/me/project-a' }, { uri: 'file:///Users/me/project-b' }]);
		assert.equal(workspace.clientRoot(), '/Users/me/project-a');
	});

	test('REQ-007 c8: percent-encoded characters of the URI are decoded', () => {
		const workspace = new WorkspaceRoot();
		workspace.adoptClientRoots([{ uri: 'file:///Users/me/my%20shop' }]);
		assert.equal(workspace.clientRoot(), '/Users/me/my shop');
	});

	test('REQ-007 c8: a root that is not a file:// URI is skipped', () => {
		const workspace = new WorkspaceRoot();
		workspace.adoptClientRoots([{ uri: 'https://example.test/repo' }, { uri: 'file:///Users/me/project-a' }]);
		assert.equal(workspace.clientRoot(), '/Users/me/project-a');
	});

	test('REQ-007 c8: a file:// URI that names no local path is skipped, not thrown', () => {
		const workspace = new WorkspaceRoot();
		workspace.adoptClientRoots([{ uri: 'file://remote-host/share/repo' }, { uri: 'file:///Users/me/project-a' }]);
		assert.equal(workspace.clientRoot(), '/Users/me/project-a');
	});

	test('REQ-007 c8: a later report replaces the root, and an empty report clears it', () => {
		const workspace = new WorkspaceRoot();
		workspace.adoptClientRoots([{ uri: 'file:///Users/me/project-a' }]);
		workspace.adoptClientRoots([{ uri: 'file:///Users/me/project-b' }]);
		assert.equal(workspace.clientRoot(), '/Users/me/project-b');
		workspace.adoptClientRoots([]);
		assert.equal(workspace.clientRoot(), undefined);
	});
});
