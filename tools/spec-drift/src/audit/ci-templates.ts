import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PROJECT_ROOT } from '../config/paths.ts';
import type { AuditPayload } from './audit.types.ts';

export const CI_PROVIDERS = ['github', 'gitlab'] as const;
export type CiProvider = (typeof CI_PROVIDERS)[number];

/**
 * One template source: the merge-gate files `asdd install --ci <provider>` writes (cli/templates/ci/). PROJECT_ROOT is
 * tools/spec-drift both under tsx (src/) and bundled (dist/server/), and the kit checkout and the asdd-harness-kit
 * package both hold cli/templates two levels above it.
 */
const TEMPLATE_DIR = path.resolve(PROJECT_ROOT, '../../cli/templates/ci');

const CI_TEMPLATES: Record<CiProvider, { path: string; file: string }> = {
	github: { path: '.github/workflows/harness-gates.yml', file: 'harness-gates.github.yml' },
	gitlab: { path: '.gitlab-ci.yml', file: 'harness-gates.gitlab-ci.yml' },
};

/** CI job text that runs the project's tests, then asdd sync and asdd check. Text only: thresholds live in quality-gates.md. */
export const generateCiGate = (provider: string): AuditPayload => {
	const template = CI_TEMPLATES[provider as CiProvider];
	if (!template) return { error: `unknown provider "${provider}"`, available: [...CI_PROVIDERS] };
	const file = path.join(TEMPLATE_DIR, template.file);
	let content: string;
	try {
		content = readFileSync(file, 'utf8');
	} catch {
		return {
			error: `merge-gate template not found: ${file} (spec-drift runs from the asdd-harness-kit checkout or package)`,
		};
	}
	return {
		provider,
		suggested_path: template.path,
		content,
		note: 'Text only: the same template asdd install --ci writes. The job fails when the tests or asdd check fail; thresholds live in quality-gates.md, not here. Write the file only when a mapped task names this path; for GitLab, add the job to an existing .gitlab-ci.yml. Make the job a required status check.',
	};
};
