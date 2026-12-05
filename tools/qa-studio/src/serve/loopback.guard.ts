/**
 * C08 loopback guard for `qa-studio serve` (design §2 C08, §3.4; ADR-008; REQ-006 c4). Pattern re-implemented from
 * tools/spec-drift/src/common/http/loopback-host.guard.ts (nothing imported from it, ADR-001).
 *
 * - Host: must name loopback (`127.0.0.1`, `localhost`, `[::1]`, any case, with or without a port). This is the
 *   DNS-rebinding guard: a site that re-points its own name (`127.0.0.1.evil.example`, `localhost.evil`) at
 *   127.0.0.1 still sends its own name as Host and gets 403. The check is the MCP SDK's `validateHostHeader` with its
 *   localhost allowlist, the same one the spike bridge used for `/mcp`.
 * - Origin: absent passes (curl, the MCP client; browsers send it on the cross-origin requests this defends
 *   against). Present, it must be the page's own origin: `http://` plus the same host and port as the Host header.
 *   A foreign site, another loopback port, another loopback name, `null` and non-http schemes are refused.
 *
 * The refusal is a bare 403: the body names neither the header nor its value.
 */

import { localhostAllowedHostnames, validateHostHeader } from '@modelcontextprotocol/server';
import { type CanActivate, type ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';

/** The request headers the guard reads (Node's `IncomingHttpHeaders` fits). */
export type LoopbackHeaders = Readonly<Record<string, string | readonly string[] | undefined>>;

export type LoopbackRefusal = 'host' | 'origin';

export type LoopbackCheck = { readonly ok: true } | { readonly ok: false; readonly refused: LoopbackRefusal };

const LOOPBACK_HOSTNAMES: readonly string[] = localhostAllowedHostnames();

const single = (value: string | readonly string[] | undefined): string | undefined =>
	typeof value === 'string' ? value : undefined;

/** The page's own origin for a Host header, or undefined when the header does not parse. */
const ownOrigin = (host: string): string | undefined => {
	try {
		return new URL(`http://${host}`).origin;
	} catch {
		return undefined;
	}
};

const originMatches = (origin: string, host: string): boolean => {
	try {
		const url = new URL(origin);
		return url.protocol === 'http:' && url.origin === ownOrigin(host);
	} catch {
		return false;
	}
};

/** Framework-neutral check: does a request with these headers come from the loopback page or a local client? */
export const checkLoopbackRequest = (headers: LoopbackHeaders): LoopbackCheck => {
	const host = single(headers.host);
	if (host === undefined || !validateHostHeader(host, [...LOOPBACK_HOSTNAMES]).ok) {
		return { ok: false, refused: 'host' };
	}
	const rawOrigin = headers.origin;
	if (rawOrigin === undefined || rawOrigin === '') return { ok: true };
	const origin = single(rawOrigin);
	if (origin === undefined || !originMatches(origin, host)) return { ok: false, refused: 'origin' };
	return { ok: true };
};

/** Nest guard over every HTTP route of `serve` (`/mcp`, `/`, `/text/<view>`). Non-HTTP contexts pass, as in the reference. */
@Injectable()
export class LoopbackGuard implements CanActivate {
	canActivate(context: ExecutionContext): boolean {
		if (context.getType() !== 'http') return true;
		const request = context.switchToHttp().getRequest<{ headers?: LoopbackHeaders }>();
		if (checkLoopbackRequest(request.headers ?? {}).ok) return true;
		throw new ForbiddenException();
	}
}
