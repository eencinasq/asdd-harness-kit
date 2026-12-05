/**
 * Content-Security-Policy of the `serve` bridge host page (design §3.4, ADR-008; REQ-006 c4).
 *
 * The Vite single-file build inlines each page's script, so `script-src 'self'` alone would block it. The views run in
 * `srcdoc` iframes, and a `srcdoc` document inherits the CSP of the page that embeds it, so the policy must also allow
 * the inlined script of every view. `serve` (TASK-080) builds the header at start-up from the built files:
 *
 *   Content-Security-Policy: await serveHostCspFor([hostHtml, ...viewHtmls])
 *
 * where `hostHtml` is `dist/ui/serve-host/index.html` and `viewHtmls` are `dist/ui/<view>.html` for every view that
 * is built. A rebuilt view needs a restart (or a recomputed header) to keep its hash current.
 *
 * Pure: uses only Web Crypto (`globalThis.crypto.subtle`), present in browsers and in Node.
 */

/** Bodies of the inline `<script>` elements of a page, in order. Scripts with a `src` attribute are skipped. */
export const inlineScriptBodies = (html: string): string[] => {
	const bodies: string[] = [];
	for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
		const attributes = match[1] ?? '';
		if (/\bsrc\s*=/i.test(attributes)) continue;
		bodies.push(match[2] ?? '');
	}
	return bodies;
};

const toBase64 = (bytes: Uint8Array): string => {
	let binary = '';
	for (const byte of bytes) binary += String.fromCharCode(byte);
	return btoa(binary);
};

/** The CSP hash source of a script body: `'sha256-<base64>'` over its UTF-8 bytes. */
export const sha256Source = async (body: string): Promise<string> => {
	const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(body));
	return `'sha256-${toBase64(new Uint8Array(digest))}'`;
};

/**
 * The policy for given script hash sources. Styles stay inline (the single-file build inlines CSS, and views set
 * style attributes); `connect-src 'self'` is the browser MCP client on the same-origin `/mcp`.
 */
export const serveHostCsp = (scriptHashes: readonly string[]): string =>
	[
		"default-src 'none'",
		["script-src 'self'", ...scriptHashes].join(' '),
		"style-src 'self' 'unsafe-inline'",
		"img-src 'self' data:",
		"font-src 'self' data:",
		"connect-src 'self'",
		"frame-src 'self'",
		"base-uri 'none'",
		"form-action 'none'",
		"frame-ancestors 'none'",
		"object-src 'none'",
	].join('; ');

/** The policy that allows the inline scripts of the given pages (host page plus views), each hash once. */
export const serveHostCspFor = async (pages: readonly string[]): Promise<string> => {
	const hashes: string[] = [];
	for (const page of pages) {
		for (const body of inlineScriptBodies(page)) {
			const hash = await sha256Source(body);
			if (!hashes.includes(hash)) hashes.push(hash);
		}
	}
	return serveHostCsp(hashes);
};
