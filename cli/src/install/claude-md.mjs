// The CLAUDE.md the installer writes (runtime-boot-dispatch REQ-001, REQ-002). Claude Code imports a file with `@path`;
// Devin and OpenCode also read CLAUDE.md without that syntax, so the plain-text line stays under the import.

/** The previous kit CLAUDE.md: one line, a link Claude Code does not follow on its own. */
export const CLAUDE_MD_LEGACY = 'Follow [`AGENTS.md`](AGENTS.md) (ASDD + Harness INIT, SoT under `.harness/`).';

/** The current kit CLAUDE.md, without its trailing newline. */
export const CLAUDE_MD = `@AGENTS.md\n\n${CLAUDE_MD_LEGACY}`;

/** The import line `asdd doctor` looks for. */
export const CLAUDE_MD_IMPORT = '@AGENTS.md';

/** True when `text` is a CLAUDE.md the kit wrote (either version), so install may refresh it and uninstall remove it. */
export function isKitClaudeMd(text) {
  const body = String(text).replace(/\n+$/, '');
  return body === CLAUDE_MD || body === CLAUDE_MD_LEGACY;
}
