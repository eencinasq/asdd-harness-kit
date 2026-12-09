import path from 'node:path';
import * as z from 'zod';

// A client that does not expand its own variables (Claude Desktop with `${workspaceFolder}`) passes them through
// literally. Such a value names no folder, so it counts as unset and the root is resolved at run time instead (the
// rule of spec-drift's `optionalRoot`, AMB-004).
const UNEXPANDED_PLACEHOLDER = /\$\{[^}]*\}/;

const optionalRoot = z
	.string()
	.optional()
	.transform((value) =>
		value === undefined || value.trim() === '' || UNEXPANDED_PLACEHOLDER.test(value) ? undefined : path.resolve(value),
	);

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);
export const isLoopbackHost = (host: string): boolean => LOOPBACK_HOSTS.has(host);

const commaList = z
	.string()
	.optional()
	.transform((value) =>
		value
			?.split(',')
			.map((item) => item.trim())
			.filter(Boolean),
	);

/**
 * Every environment variable the server reads, validated once at startup.
 * `KNOWLEDGE_EMBEDDINGS_*` are not here: they are read on every search (env, then `.env` / `.env.local` in the resolved root of
 * each call).
 */
export const EnvSchema = z
	.object({
		/** HTTP transport port. */
		PORT: z.coerce.number().int().min(0).max(65_535).default(3012),
		/** HTTP bind address. Loopback by default. */
		HOST: z.string().min(1).default('127.0.0.1'),
		/** Shared secret for the HTTP transport (`X-Api-Key` or `Authorization: Bearer`). Required off-loopback. */
		MCP_API_KEY: z.string().min(16, 'MCP_API_KEY must be at least 16 characters').optional(),
		/** Extra browser origins allowed to call /mcp (comma-separated hostnames). Localhost is always allowed. */
		MCP_ALLOWED_ORIGINS: commaList,

		/**
		 * Repo with the asdd-harness-kit installed. When set it wins and client roots are not used (REQ-008 AC2); unset,
		 * blank or an unexpanded `${…}` placeholder (REQ-008 AC4), the first `file://` MCP client root, else the
		 * working directory.
		 */
		HARNESS_ROOT: optionalRoot,
	})
	.refine((env) => isLoopbackHost(env.HOST) || env.MCP_API_KEY !== undefined, {
		path: ['MCP_API_KEY'],
		message: 'required when HOST is not a loopback address',
	});

export type Env = z.infer<typeof EnvSchema>;

export const validateEnv = (raw: Record<string, unknown>): Env => {
	const result = EnvSchema.safeParse(raw);
	if (!result.success) {
		throw new Error(`Invalid environment configuration:\n${z.prettifyError(result.error)}`);
	}
	return result.data;
};
