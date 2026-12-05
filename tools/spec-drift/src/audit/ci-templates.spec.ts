import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { PROJECT_ROOT } from '../config/paths.ts';
import { CI_PROVIDERS, generateCiGate } from './ci-templates.ts';

// The kit checkout (or the asdd-harness-kit package) that holds tools/spec-drift and cli/templates.
const KIT_ROOT = path.resolve(PROJECT_ROOT, '../..');
const SHIPPED = { github: 'harness-gates.github.yml', gitlab: 'harness-gates.gitlab-ci.yml' } as const;

test('REQ-005: generate_ci_gate returns the template the installer ships (one source)', () => {
	for (const provider of CI_PROVIDERS) {
		const shipped = readFileSync(path.join(KIT_ROOT, 'cli/templates/ci', SHIPPED[provider]), 'utf8');
		const payload = generateCiGate(provider);
		assert.equal(payload['content'], shipped, `${provider} content`);
		assert.equal(payload['provider'], provider);
	}
	assert.equal(generateCiGate('github')['suggested_path'], '.github/workflows/harness-gates.yml');
	assert.equal(generateCiGate('gitlab')['suggested_path'], '.gitlab-ci.yml');
});

test('REQ-005: an unknown provider is an error payload naming the providers', () => {
	const payload = generateCiGate('jenkins');
	assert.match(String(payload['error']), /unknown provider "jenkins"/);
	assert.deepEqual(payload['available'], ['github', 'gitlab']);
});
