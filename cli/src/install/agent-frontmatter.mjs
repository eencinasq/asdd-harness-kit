// Agent frontmatter (agents-spec REQ-004): parse the canonical `.agents/agents/<name>.md` header and render the agent
// file each runtime reads, with the tool envelope its `capabilities` and `limits` allow.
//
// Canonical subset: top-level scalars, a `>-` description block, and one-level maps (metadata, capabilities, limits)
// whose values are scalars or inline lists ([a, "b/*"]).

const scalar = (raw) => {
  const v = raw.trim();
  if (v === 'true') return true;
  if (v === 'false') return false;
  if (/^-?\d+$/.test(v)) return Number(v);
  return v.replace(/^(['"])(.*)\1$/, '$2');
};

const list = (raw) =>
  raw
    .trim()
    .replace(/^\[|\]$/g, '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map(scalar);

/** { data, body } — data holds name, description, model, mode, metadata, capabilities, limits; null without frontmatter. */
export function parseAgent(text) {
  if (!text.startsWith('---\n')) return null;
  const end = text.indexOf('\n---', 4);
  if (end < 0) return null;
  const lines = text.slice(4, end).split('\n');
  const data = {};
  for (let i = 0; i < lines.length; i += 1) {
    const top = lines[i].match(/^([A-Za-z_]+):\s*(.*)$/);
    if (!top) continue;
    const [, key, rest] = top;
    if (['>-', '>', '|-', '|'].includes(rest.trim())) {
      const parts = [];
      while (i + 1 < lines.length && (lines[i + 1].startsWith('  ') || lines[i + 1].trim() === '')) {
        i += 1;
        if (lines[i].trim()) parts.push(lines[i].trim());
      }
      data[key] = parts.join(' ');
    } else if (rest.trim() === '') {
      const map = {};
      while (i + 1 < lines.length && lines[i + 1].startsWith('  ')) {
        i += 1;
        const m = lines[i].match(/^\s+([A-Za-z_]+):\s*(.*)$/);
        if (m) map[m[1]] = m[2].trim().startsWith('[') ? list(m[2]) : scalar(m[2]);
      }
      data[key] = map;
    } else {
      data[key] = scalar(rest);
    }
  }
  const body = text.slice(end + 4).replace(/^\n+/, '');
  return { data, body };
}

/** What the agent may do, with the defaults agent.spec gives a leaf. */
export function envelope(data) {
  const caps = data.capabilities ?? {};
  const allow = new Set(caps.allow ?? ['read_file', 'run_command', 'write_file', 'edit_file']);
  for (const d of caps.deny ?? []) allow.delete(d);
  if (caps.write_tools === false) {
    allow.delete('write_file');
    allow.delete('edit_file');
  }
  return {
    allow,
    write: caps.write_tools !== false,
    mcp: caps.mcp_tools === true,
    subagents: caps.subagent_tools === true,
    writePaths: caps.write_paths ?? [],
    maxTurns: Number.isInteger(data.limits?.max_turns) ? data.limits.max_turns : null,
  };
}

const CLAUDE_TOOLS = { read_file: ['Read', 'Grep', 'Glob'], run_command: ['Bash'], write_file: ['Write'], edit_file: ['Edit'] };
const ALL_CLAUDE = ['Read', 'Grep', 'Glob', 'Bash', 'Write', 'Edit', 'Agent'];

/** Claude Code tool names the agent may use (Agent only for an orchestrator). */
export function claudeTools(env) {
  const tools = [...env.allow].flatMap((a) => CLAUDE_TOOLS[a] ?? []);
  if (env.subagents) tools.push('Agent');
  return ALL_CLAUDE.filter((t) => tools.includes(t));
}

const quote = (s) => (/^[\w./-]+$/.test(s) ? s : JSON.stringify(s));

function header(source, runtime) {
  return `# Rendered by asdd install from ${source} for ${runtime}. Edit the source; this file is regenerated.`;
}

/** `.claude/agents/<name>.md`: an allowlist, or a denylist when the agent needs MCP tools (an allowlist would drop them). */
export function renderClaude({ data, body }, source) {
  const env = envelope(data);
  const tools = claudeTools(env);
  const lines = ['---', header(source, 'Claude Code'), `name: ${data.name}`, `description: ${JSON.stringify(data.description ?? '')}`];
  if (env.mcp) {
    const denied = ALL_CLAUDE.filter((t) => !tools.includes(t));
    if (denied.length) lines.push(`disallowedTools: ${denied.join(', ')}`);
  } else {
    lines.push(`tools: ${tools.join(', ')}`);
  }
  lines.push('model: inherit');
  if (env.maxTurns) lines.push(`maxTurns: ${env.maxTurns}`);
  return `${lines.join('\n')}\n---\n\n${body}`;
}

/**
 * Devin's tool names for what Claude Code's list cannot say (live capture, devin 3000.16.16): Devin reads a `tools:`
 * allowlist in `.devin/agents/<name>.md` (that folder wins over `.agents/agents/`), maps Claude Code's `Read`, `Grep`,
 * `Glob`, `Write`, `Edit`, and ignores names it does not know; its shell is `exec` and its sub-agent tool `run_subagent`.
 */
const DEVIN_EXTRA = { Bash: ['exec'], Agent: ['run_subagent'] };
const DEVIN_MCP = ['mcp_call_tool', 'mcp_list_servers', 'mcp_list_tools', 'mcp_read_resource'];

/**
 * `.devin/agents/<name>.md` (runtime-native-hooks REQ-006, Devin D-2): the canonical `capabilities` ignored by Devin
 * (a read-only agent got `write`), so every agent gets an allowlist — MCP agents too, with Devin's MCP tools.
 */
export function renderDevin({ data, body }, source) {
  const env = envelope(data);
  const tools = claudeTools(env).flatMap((t) => DEVIN_EXTRA[t] ?? [t]);
  if (env.mcp) tools.push(...DEVIN_MCP);
  const lines = ['---', header(source, 'Devin'), `name: ${data.name}`, `description: ${JSON.stringify(data.description ?? '')}`, `tools: ${tools.join(', ')}`, 'model: inherit'];
  if (env.maxTurns) lines.push(`maxTurns: ${env.maxTurns}`);
  return `${lines.join('\n')}\n---\n\n${body}`;
}

/** `.cursor/agents/<name>.md`: Cursor has one switch, `readonly` (no edits, no state-changing shell). */
export function renderCursor({ data, body }, source) {
  const env = envelope(data);
  const lines = ['---', header(source, 'Cursor'), `name: ${data.name}`, `description: ${JSON.stringify(data.description ?? '')}`, 'model: inherit'];
  if (!env.write) lines.push('readonly: true');
  return `${lines.join('\n')}\n---\n\n${body}`;
}

/**
 * `.opencode/agents/<name>.md`: ordered `permissions` (last match wins). Edits are denied outside `write_paths` when the
 * agent declares them (or entirely when it may not write); sub-agents are denied unless it is the orchestrator.
 */
export function renderOpenCode({ data, body }, source) {
  const env = envelope(data);
  const rules = [];
  const editAllowed = env.allow.has('write_file') || env.allow.has('edit_file');
  if (!editAllowed || env.writePaths.length) {
    rules.push(['edit', '*', 'deny']);
    if (editAllowed) for (const p of env.writePaths) rules.push(['edit', p, 'allow']);
  }
  if (!env.subagents) rules.push(['subagent', '*', 'deny']);
  // OpenCode stops a sub-agent at depth 1 (live run: "Subagent depth limit reached (1)"), so the orchestrator must also be
  // a primary agent: `opencode --agent asdd-implementation-agent` (runtime-native-hooks REQ-006, O-3).
  const mode = env.subagents ? 'all' : 'subagent';
  const lines = ['---', header(source, 'OpenCode'), `description: ${JSON.stringify(data.description ?? '')}`, `mode: ${mode}`];
  if (rules.length) {
    lines.push('permissions:');
    for (const [action, resource, effect] of rules) lines.push(`  - action: ${action}`, `    resource: ${quote(resource)}`, `    effect: ${effect}`);
  }
  if (env.maxTurns) lines.push(`steps: ${env.maxTurns}`);
  return `${lines.join('\n')}\n---\n\n${body}`;
}

/** Kiro V3 tool names per canonical capability (live capture, kiro-cli 3.9.0: cli/test/fixtures/runtimes/kiro/). */
const KIRO_TOOLS = { read_file: 'read', run_command: 'shell', write_file: 'write', edit_file: 'write' };
// `subagent` lets the orchestrator dispatch without an approval prompt (live kiro-cli 3.9.0: without it a headless run
// rejects invoke_sub_agent).
const KIRO_PERMISSION = { read: 'fs_read', write: 'fs_write', shell: 'shell', invoke_sub_agent: 'subagent' };

/**
 * `.kiro/agents/<name>.json` (runtime-native-hooks REQ-002/003, Kiro K-1/K-2/K-3): Kiro CLI reads JSON agents only and
 * ignores the linked `.md`. Written in the V3 shape Kiro keeps as is (a V2 `allowedTools` makes Kiro rewrite the file):
 * the prompt is the canonical file (`file://`, relative to the agent), tools and permissions come from the envelope
 * (writes limited to `write_paths` when declared), resources declare AGENTS.md and the agent's skills, and `hooks` are
 * the kit's V3 hook entries (the installer passes them: commands depend on the install target).
 */
export function renderKiro({ data }, source, { hooks = [] } = {}) {
  const env = envelope(data);
  const tools = [...new Set([...env.allow].map((a) => KIRO_TOOLS[a]).filter(Boolean))];
  if (env.subagents) tools.push('invoke_sub_agent');
  const rules = [];
  for (const tool of tools) {
    const capability = KIRO_PERMISSION[tool];
    if (!capability) continue;
    if (tool === 'write' && env.writePaths.length) rules.push({ capability, match: env.writePaths.map((p) => `./${p}`), effect: 'allow' });
    else rules.push({ capability, effect: 'allow' });
  }
  rules.push({ capability: 'skill', effect: 'allow' });
  const skills = Array.isArray(data.capabilities?.skills) ? data.capabilities.skills : [];
  const agent = {
    name: data.name,
    description: data.description ?? '',
    prompt: `file://../../${source}`,
    tools,
    resources: ['file://AGENTS.md', ...skills.map((s) => `skill://.agents/skills/${s}/SKILL.md`)],
    hooks,
    permissions: { rules },
  };
  if (env.mcp) agent.includeMcpJson = true;
  return `${JSON.stringify(agent, null, 2)}\n`;
}

/** A TOML string for `text`: a multi-line literal string when it can be one (no escapes), else a basic one. */
const tomlText = (text) => (text.includes("'''") ? `"""\n${text.replace(/\\/g, '\\\\').replace(/"""/g, '""\\"')}"""` : `'''\n${text}'''`);

/**
 * `.codex/agents/<name>.toml` (runtime-codex, Codex CX-3): Codex reads TOML agents only (`name`, `description`,
 * `developer_instructions`). It enforces no tool envelope: a live run showed `sandbox_mode = "read-only"` in an agent
 * file did not stop its writes, so no such key is rendered. The envelope is written into the instructions instead, and
 * the kit's hooks (which fire inside Codex subagents) check shell commands and edits.
 */
export function renderCodex({ data, body }, source) {
  const env = envelope(data);
  const tools = claudeTools(env);
  if (env.mcp) tools.push('MCP tools');
  const note = `Tool envelope (from ${source}; Codex does not enforce it, so keep to it): ${tools.join(', ') || 'none'}.\n\n`;
  return [
    header(source, 'Codex'),
    `name = ${JSON.stringify(data.name)}`,
    `description = ${JSON.stringify(data.description ?? '')}`,
    `developer_instructions = ${tomlText(`${note}${body}`)}`,
    '',
  ].join('\n');
}

export const RENDERERS = { claude: renderClaude, cursor: renderCursor, opencode: renderOpenCode, devin: renderDevin, codex: renderCodex };
