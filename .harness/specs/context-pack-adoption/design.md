# Design: context-pack-adoption — boot step, `context_refs` sensor, Run attribution, boot-context measurement

**Author:** asdd-design-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent; `codegraph explore`, `node cli/bin/asdd.mjs kit vendor --check|status --metrics --json|sync|check`,
node one-off probes of `spans.jsonl`, Claude Code transcripts and the Claude Code 2.1.283 binary strings)

Design version: 1.0.0
Status: READY
Requirements version: 1.3.1
Domain model version: section "Context pack adoption" (`docs/architecture/domain-model.md:165-252`, Domain session 015)
Design confidence score: 0.86
Uncertainty Factors: (1) The sub-agent capture path relies on the Claude Code `SubagentStop` payload fields `agent_id`
and `agent_transcript_path`, verified only in the 2.1.283 binary strings, not in a public contract; a contract test pins
the payload shape (ADR-001). (2) The own-append evidence rule (ADR-002) misses appends whose content does not appear in
the tool input (for example a session file copied from a scratch file or built by a script); those runs stay null, which
is allowed (AC3) but lowers SM-1. (3) No Mermaid parser is installed; diagrams were checked by syntax review only.
Last updated: 2026-11-29
Owner: Tech Lead (squad)

**Inputs read:** `requirements.md` 1.3.1 (READY), `spec-validation-report.md` 3.0.0 (PASSED, TL override session 014,
Q-V9 accepted), `capability.md`, domain model section "Context pack adoption", `domain-layer.project.md`,
`quality-gates.phases.md` (QG-DES), `structure.md:56` (ADR index), context-pack `design.md` §6 (the `asdd context`
contract).
**ADR location:** `structure.md:56` reads "none yet (decisions live in slice designs and the README)". The ADRs of this
slice are inline in §11 in the `documentation-and-adrs` format (convention of `context-pack`, `telemetry-emitters`).

**Pinned readings of deferred LOW findings (requirements.md not edited):**
- **AMB-011 (REQ-001 AC6):** read as "the query-mode Pipeline agent shall make the reference reads its profile lists
  as replaced (REQ-001 AC7) and state the fallback and its cause in its output". The profile text (§3.1) uses that reading.
- **CON-004 (REQ-005 AC1 vs AC3):** "cannot be determined" (AC3) means exactly the failure outcomes F1…F6 of §3.3. After
  the run's first session-file append, a null is correct only for those outcomes; otherwise AC1 applies. The AC8 fixture
  therefore expects 100% for its determinable runs plus one fixture run per failure outcome with null.

## Verified current behavior (probes, 2026-11-29)

| Claim | Evidence |
|---|---|
| Verify-on-Stop adds usage only for a Claude `Stop`, from the payload `transcript_path` | `cli/src/harness/verify-on-stop.mjs:53-57` (`hookRuntime`), `:97-108` (`addUsage`) |
| Span attribution today is TEL-6 rules 1-3 | `cli/src/harness/telemetry-lib.mjs:295-306`; `HARNESS_SLICE_ID` `:16`; 9 slices `in_progress` (`asdd status --metrics --json`), so rule 3 (null) |
| Usage only for Claude hosts | `cli/src/harness/cost-lib.mjs:25` `USAGE_RUNTIMES = ['claude']` |
| Cost window is the last 1 MiB | `cost-lib.mjs:22` `MAX_SPAN_BYTES`, `:99-127` `readUsageSpans`; `spans.jsonl` is 1,172,497 B; the `null` row of `by_phase` already fell from cache_read 665,341,521 (snapshot 23:52Z) to 400,854,883 (01:17Z) |
| Cost deltas are keyed per `usage.session_id` | `cost-lib.mjs:180-185` |
| Only `Stop` (no `SubagentStop`) is registered | `.claude/settings.json` |
| Sub-agent transcripts are separate and carry the parent `sessionId` | `~/.claude/projects/<p>/<session>/subagents/agent-<id>.jsonl`: every line `isSidechain: true`, `agentId: <id>`, `sessionId: <parent>`; the main transcript: 0 `isSidechain` lines, 0 `agentId` lines, 237 usage messages |
| `SubagentStop` payload | Claude Code 2.1.283: `{...base, hook_event_name:"SubagentStop", stop_hook_active, agent_id, agent_transcript_path, agent_type, last_assistant_message}`; base hook input carries `session_id`, `transcript_path`, `cwd`, `agent_id` (inside a sub-agent) |
| Child process env does not name the sub-agent | sub-agent Bash env: `CLAUDE_CODE_SESSION_ID=<parent>`, no agent id |
| How runs append session files | 20 recent transcripts: 23 Bash heredoc writes, 5 `Write` calls; 10 runs slice-bound, 2 appended to more than one slice |
| A 64 MiB chunked scan with a `"usage":{` prefilter | 112 ms (3 runs) on a 66.9 MB synthetic copy of `spans.jsonl`; 2 ms on the real file |
| Vendored copies | `asdd kit vendor --check` OK; `cost-lib.mjs` is vendored into `tools/knowledge` (via `pipeline-metrics.mjs`); `telemetry-lib.mjs` into all three tools; `verify-on-stop.mjs`, `check-invariants.mjs`, `validators/*` except `features`/`paths` are not vendored (`cli/src/kit/vendor.mjs:21-25`) |
| Existing severity convention | `project.json` `drift.contract`, `drift.intent_evidence` (`validators/intent-evidence.mjs`, schema `cli/scaffold/config/project.schema.json:45-51`) |
| Index presence | `knowledge-check.mjs:36-40` (missing = an index file absent, existsSync only); `asdd sync` rewrites the index (`sync-state.mjs:462`) |

---

## 1. Architecture Overview

The slice is four independent strands over existing kit seams. (1) **Guidance**: the 13 profiles and
`cli/steering/knowledge.md` gain the boot step, the one knowledge rule, the slice-bundle wording, and the
`context_refs` instruction (text only). (2) **Sensor**: one new `asdd check` validator,
`validators/context-refs.mjs`, configured by two `project.json` keys. (3) **Run attribution**: a new pure-policy module
`run-attribution.mjs` decides the slice of a Run from its own transcript plus on-disk confirmation; Verify-on-Stop
uses it on `Stop` and on a newly registered `SubagentStop`; `cost-lib.mjs` keys deltas per Run and scans a 64 MiB window.
(4) **Measurement**: a kit script `measure-boot-context.mjs` with a write mode and a print-only `--check` mode.
Layer flow stays `CLI / hook` → `*-lib.mjs` / harness modules → state files (`domain-layer.project.md`).

## 2. Component Map

| Component | Type | Responsibility |
|---|---|---|
| 13 agent profiles `cli/agents/asdd-*.md` (+ `.agents/agents/` copies) | Guidance document | State the boot step, replaced reads, kept reads, fallback (REQ-001) and the `context_refs` rule (REQ-003, 11 slice-mode only) |
| `cli/steering/knowledge.md` (+ `.harness/steering/knowledge.md`) | Guidance document | One rule "first call `asdd context`" for Knowledge index and codegraph; KNO-07 by `sync --check`; "slice bundle" (REQ-002) |
| `cli/steering/manifest.md` (+ `.harness/` copy) | Guidance document | Documents the optional `context_refs` session attribute |
| `cli/src/harness/validators/context-refs.mjs` (new) | Domain service (sensor) | REQ-004 findings over `phase_completed` sessions of `in_progress` slices |
| `cli/src/harness/check-invariants.mjs` | Delivery (CLI) | Registers the validator; gains an `info` channel (printed `INFO  `, never exit code, never a learning signal) |
| `.harness/config/project.json` keys `drift.context_refs`, `drift.context_refs_cutover`; `project.schema.json` (scaffold + kit) | Port (config) | Severity `info|warn|fail` and Cutover date |
| `cli/src/harness/run-attribution.mjs` (new) | Domain service (policy) | Run attribution: own-append evidence from a transcript, on-disk confirmation, slice/phase or null with a failure code |
| `cli/src/harness/verify-on-stop.mjs` | Adapter (runtime hook) | On `Stop`: as today plus Run attribution; on `SubagentStop`: usage span only, payload `{}`, no `check --live` |
| `cli/src/harness/cost-lib.mjs` (vendored to `tools/knowledge`) | Domain service | Usage attribute gains `agent_id`; deltas keyed per Run; `readUsageSpans` chunked 64 MiB scan |
| `.claude/settings.json` and the Claude hook recipe (`cli/src/install/runtimes.mjs`, `cli/runtimes/claude/README.md`) | Hook config / Installer | Register `SubagentStop` → `asdd verify` |
| `cli/src/harness/measure-boot-context.mjs` (new, kit-only script, registered `asdd kit measure-boot`) | Kit tooling | REQ-006 before/after sets per Appendix A; writes `measurement.md`, or prints only with `--check` |
| `.harness/specs/context-pack-adoption/measurement.md` | Report (Implementation task output) | REQ-006 AC1-AC4 contents |

## 3. Service Boundaries

### 3.1 Boot step text (REQ-001, REQ-002, REQ-003)

One shared block, adapted per profile (Implementation writes it once in each profile's Pre-Flight section):

1. Exempt reads first: the profile, runtime-loaded files, the manifest gate check (`QG-DEC-09`).
2. Run `node <asdd> context <slice-id>` (slice mode) or `asdd context "<query>"` (query mode: shaping, spike-researcher).
3. Exit 0 and no `degraded:` line → do not read `structure.md`, `product.md`, `registry.json`, `domain-model.md` as
   reference, or other slices' specs; still read the phase input and write target in full. Spec, Validation, Design read
   `domain-model.md` in full as gate input.
4. Otherwise (command missing, exit ≠ 0, `degraded:` line) → make exactly the reference reads listed in step 3 and state
   "boot fallback: <cause>" in the next session's `evidence` (slice mode) or in the output (query mode; AMB-011 reading).
5. Slice mode only: the `phase_completed` session carries `context_refs`: the `req:`/`ac:`/`spec:`/`feature:`/`file:`
   ids relied on (pack item ids or `asdd knowledge` ids), never `chunk:`, `sym:`, `slice:`, `session:`, `log:`, never text.

`context_refs` writer path: the Pipeline agent itself writes the key into the session JSON it already writes
(`.harness/state/slices/<id>/sessions/NNN-phase_completed-<phase>.json`); no CLI writes it. `asdd sync` passes unknown
session keys through untouched (no session schema; `validators/manifest.mjs` checks only listed keys). Profiles and copies
stay byte-identical (`asdd kit agents-lint`, `.claude/agents/` re-rendered by `asdd install`).

**Rollout dependency:** REQ-001 profile text ships only after `context-pack-stale-owner` is DONE (Task Planning
orders it last). REQ-002…REQ-006 do not wait.

### 3.2 Context references validator (REQ-004)

Contract: `validate(ctx)` with `ctx = { root, fail, warn, info }` (sync, like the other validators).

1. Read `project.json`: `drift.context_refs` (severity) and `drift.context_refs_cutover` (ISO-8601 timestamp). Severity
   absent → `warn`; a value outside `info|warn|fail` → `warn` plus one WARN `CTX-REFS config: invalid drift.context_refs "<v>"`.
2. No cutover (absent, or not parsable by `Date.parse`) → return; no per-session finding (AC7). An unparsable cutover
   adds one WARN naming it.
3. Slices from `.harness/state/slices/*/manifest.json` with `status: in_progress` (closed slices exempt, SP-003).
4. For each `sessions/*.json` with `event_type: phase_completed` and `Date.parse(timestamp) >= cutover`:
   - `context_refs` absent, not an array, or empty → one finding `CTX-REFS slice "<id>" <session file>: no context_refs`.
   - each entry not a string with prefix `req:|ac:|spec:|feature:|file:` → one finding naming the id.
   - each prefixed entry not in the Knowledge index node ids → one finding naming the id, only while the index exists.
5. Knowledge index: `.harness/knowledge/nodes.jsonl` read once, only when step 4 has a prefixed id to resolve; the id set
   comes from `JSON.parse(line).id`. File absent or unreadable → one INFO `CTX-REFS knowledge index missing
   (.harness/knowledge/nodes.jsonl): run asdd knowledge sync` in place of the per-id findings (AC5).
6. Every finding goes to the configured channel (`info`/`warn`/`fail`). The message carries `slice "<id>"` so the
   `--slice` sweep of `check-invariants.mjs` scopes it.

**Remedy when severity is `fail` (RSK-002, MAN-09):** sessions are never edited. The finding for a session S is waived
when a later `override` session of the same slice and `phase` exists whose `context_refs` passes step 4 (the Tech Lead
records the refs the human relied on). The TL may also move the cutover or lower the severity; both are config edits.
The validator message names the remedy. Override handling in `sync-state.mjs:249` sets `acknowledged_by` only, so an
override on a PASS gate does not change the gate status.

### 3.3 Run attribution (REQ-005)

`attributeRun({ root, transcriptText, env })` in `run-attribution.mjs` returns
`{ slice_id, phase, outcome }` with `outcome ∈ { bound, not-bound, F1…F6 }`. It never throws.

1. **Own-append evidence.** Scan only transcript lines containing `.harness/state/slices/`; for each
   `type: assistant` entry, each `tool_use` block of `Write`, `Edit`, `MultiEdit`, or `Bash`: take the tool input as
   text (`file_path` + `content`/`new_string`, or `command`), find every match of
   `(?:^|[\s"'=/])((?:<root>/)?\.harness/state/slices/([a-z0-9-]+)/sessions/([^/\s"'<>|;&]+\.json))`. An absolute prefix
   must equal the repo root; a path of another checkout is ignored.
2. **On-disk confirmation.** The candidate file exists under the root, parses as JSON, its `slice_id` equals the matched
   id, and its `timestamp` string appears verbatim in the same tool input (true for a `Write` or heredoc write; false
   for a `cat` read of an existing session, which therefore does not count).
3. **Decision.** Confirmed slice ids of this Run: exactly one → `bound`, `slice_id` = it, `phase` = the `phase` field of
   the confirmed session file with the latest `timestamp` (not the manifest phase, which has already advanced after
   `phase_completed` + `asdd sync`). Zero → `not-bound`. More than one → `F5` (null).
4. **Before the first append** (`not-bound`): TEL-6 rule 1 only: `HARNESS_SLICE_ID` names an existing slice → that slice
   and its manifest phase; else null. TEL-6 rule 2 (the single `in_progress` slice) is **not** used for Usage spans
   (CON-002, ADR-003).
5. **Failure outcomes (null, CON-004 reading):** F1 transcript path missing, not `.jsonl`, or over 64 MiB; F2 transcript
   unreadable; F3 a confirmed file whose `phase` is off the phase enum; F4 module load failure or exception;
   F5 more than one slice; F6 host not usage-exposing (no transcript): rule 1 or null (AC5).

Main session vs sub-agent: the main transcript holds only main-run entries (probe: 0 `isSidechain`), and a
sub-agent transcript only its own; so a sub-agent's append counts for the sub-agent only (AMB-004) without extra logic.

### 3.4 Verify-on-Stop and cost-lib (REQ-005, RSK-003)

- `hookRuntime`: `Stop` or `SubagentStop` → `claude`.
- `SubagentStop`: write `{}` (allow), skip `check --live` and the block logic, emit one `hook` span with
  `attributes.outcome: "subagent-usage"`, usage from `agent_transcript_path`, `usage.agent_id` = payload `agent_id`,
  attribution from that transcript. `stop_hook_active` loop guard unchanged.
- `Stop`: unchanged flow; attribution switches from `tel.attribute(root)` to `attributeRun` over `transcript_path`
  (same text read already made for usage: read once, passed to both).
- `usageAttribute(usage, sessionId, agentId)`: adds `agent_id` (opaque id, not a path) when present.
- `costFromSpans`: run key = `session_id + '#' + (agent_id ?? '')`. Without it a sub-agent snapshot shares the parent's
  `session_id` (probe) and the decrease-means-reset rule would double count.
- `readUsageSpans`: `MAX_SPAN_BYTES` 1 MiB → `MAX_USAGE_SCAN_BYTES` 64 MiB, read in 1 MiB chunks, lines without
  `"usage":{` skipped before `JSON.parse`. Stated limit: usage older than the last 64 MiB of the stream (≈ 160 active
  days at the 2026-11 rate of ≤ 0.4 MB/day) is not counted; `measurement.md` and the SM-2 report state that limit.
- Vendored: `cost-lib.mjs` changes require `asdd kit vendor` (copy in `tools/knowledge`); `telemetry-lib.mjs` is
  unchanged (no churn in three tools); `run-attribution.mjs` is imported only by `verify-on-stop.mjs` (not vendored).

### 3.5 Measurement tool (REQ-006, ACT-004)

`node cli/src/harness/measure-boot-context.mjs [--check] [--json]` (registry `asdd kit measure-boot`), kit-only.

- Resolves Appendix A rules 1-9 per (baseline slice × 11 slice-mode profiles) from the pre-adoption profiles via
  `git show 6783123:cli/agents/<p>.md` (rule 1 reads the pinned text, so the before set is reproducible), and the after
  set = `asdd context <slice> --budget 8000` stdout bytes + kept reads.
- Estimated tokens = ceil(UTF-8 bytes / 4) per file, summed per pair.
- Default mode writes `.harness/specs/context-pack-adoption/measurement.md` (per-pair file lists and tokens, before/after
  sums, actual reduction, profiles whose after exceeds before, commit `git rev-parse HEAD`, pre-adoption snapshot and
  current `asdd status --metrics --json` `cost.by_phase` labelled "reported, not gated", the 64 MiB limit).
- `--check`: computes the same, writes no file, prints the totals and `gate: PASS|FAIL (after <= before)`; with
  `measurement.md` present it prints `match: yes|no` comparing the gated totals and per-pair tokens only (not `by_phase`,
  which changes with time). Exit 0 on PASS and match, 1 otherwise. QA runs only this mode (Q-V9).
- Failure: a missing baseline slice spec, git, or `asdd context` exit ≠ 0 → exit 2 with the cause; never a partial file.

## 4. Data Model

### 4.1 Entities and Persistence Models

| Domain Entity | Persistence Model | Table / Collection | Notes |
|---|---|---|---|
| Session (`context_refs` attribute) | session JSON | `.harness/state/slices/<id>/sessions/*.json` | optional `context_refs: string[]` on `phase_completed`; also read on `override` (RSK-002 remedy) |
| Usage span (Span sub-type) | span JSON line, schema 1.0 (open attribute bag) | `.harness/state/telemetry/spans.jsonl` | `attributes.usage = { session_id, agent_id?, models }`; `attributes.outcome` gains `subagent-usage`; `slice_id`/`phase` from Run attribution; ≤ 4,096 B (usage dropped if over, `verify-on-stop.mjs:104`) |
| Cutover date, validator severity | `project.json` | `.harness/config/project.json` `drift.context_refs` (`info|warn|fail`), `drift.context_refs_cutover` (date-time) | schema additions in both `project.schema.json` copies |
| Hook config | `.claude/settings.json` | `hooks.SubagentStop` | same command as `Stop` |
| Measurement report | markdown | `.harness/specs/context-pack-adoption/measurement.md` | Implementation task `scope_paths` |
| Run, Slice-bound run, Run attribution | none (transient) | — | computed per hook call |

### 4.2 Database Migrations Required

| Migration | Type | Description |
|---|---|---|
| none | — | No stored format changes incompatibly: new optional keys only; past sessions are not edited (MAN-09); `telemetry.schema.json` stays 1.0 (open `attributes`) |

## 5. Sequence Diagrams

### 5.1 Sub-agent run, happy path

```mermaid
sequenceDiagram
    participant H as Claude Code host
    participant V as verify-on-stop.mjs
    participant R as run-attribution.mjs
    participant C as cost-lib.mjs
    participant T as telemetry-lib.mjs
    H->>V: SubagentStop payload with agent_id and agent_transcript_path
    V->>H: stdout empty JSON object, allow
    V->>V: read agent transcript once
    V->>C: usageAttribute of transcript usage with agent_id
    V->>R: attributeRun over transcript text
    R->>R: find own session-file writes and confirm on disk
    R-->>V: slice_id and phase from latest confirmed session, outcome bound
    V->>T: buildSpan kind hook outcome subagent-usage
    V->>T: emit span
    V-->>H: exit 0
```

### 5.2 Main session Stop before any append, and failure path

```mermaid
sequenceDiagram
    participant H as Claude Code host
    participant V as verify-on-stop.mjs
    participant R as run-attribution.mjs
    participant T as telemetry-lib.mjs
    H->>V: Stop payload with transcript_path
    V->>V: spawn check --live, decide pass, advisory or block
    V->>H: payload unchanged
    V->>R: attributeRun over main transcript
    alt no confirmed append
        R-->>V: HARNESS_SLICE_ID slice or null, outcome not-bound
    else transcript unreadable or two slices
        R-->>V: null and null, outcome F1 to F5
    end
    V->>T: emit hook span with usage when captured
    V-->>H: exit 0
```

### 5.3 Sensor in asdd check

```mermaid
sequenceDiagram
    participant U as Tech Lead or hook
    participant K as check-invariants.mjs
    participant X as validators/context-refs.mjs
    U->>K: asdd check
    K->>X: validate with root, fail, warn, info
    X->>X: read drift.context_refs and drift.context_refs_cutover
    alt no cutover
        X-->>K: no per-session finding
    else cutover set
        X->>X: phase_completed sessions of in_progress slices at or after cutover
        X->>X: resolve ids against nodes.jsonl when present
        X-->>K: findings at configured severity, or one INFO for a missing index
    end
    K-->>U: exit 1 only when a fail-severity finding exists
```

### 5.4 Measurement, write and QA check modes

```mermaid
sequenceDiagram
    participant I as Implementation or QA agent
    participant M as measure-boot-context.mjs
    participant G as git
    participant P as asdd context
    I->>M: run with or without --check
    M->>G: show pinned profiles at 6783123 and HEAD commit
    loop 8 slices times 11 profiles
        M->>P: context slice --budget 8000
        P-->>M: pack text
    end
    alt write mode
        M->>M: write measurement.md
    else check mode
        M-->>I: totals, gate, match against measurement.md, no file written
    end
```

## 6. API Interfaces

This is a CLI and hook kit, not HTTP.

- **Hook** `SubagentStop` → `asdd verify`. Input: Claude Code payload. Output: `{}` on stdout, exit 0 always.
- **`asdd check`**: new finding codes `CTX-REFS` (message forms in §3.2); new `INFO  ` lines; exit code changes only for
  severity `fail`.
- **`asdd kit measure-boot [--check] [--json]`**: exit 0 PASS (and match in `--check`), 1 FAIL or mismatch, 2 usage or
  environment error (missing baseline slice, git, `asdd context` exit ≠ 0).
- **`asdd context`**: consumed as specified by `context-pack` design §6 (exit 0 pack, `degraded:` lines, exit 2 usage);
  not changed.
- **`project.json`**: `drift.context_refs` enum `info|warn|fail`; `drift.context_refs_cutover` string, format date-time.

## 7. Security Design

- No auth (local CLI and hooks; data class internal metadata, `security-rules.md`).
- TEL-1: Usage spans carry `slice_id`, `phase`, token counts, `session_id`, `agent_id`; never the transcript path, prompt
  text, tool input, or an absolute path. Run attribution reads tool input in memory and returns only an id and a phase.
- The transcript path is accepted only when it ends in `.jsonl` and is a regular file ≤ 64 MiB (`cost-lib.mjs:66-75`);
  candidate session paths resolve under the repo root only (no `..`, no foreign absolute prefix).
- CPA-1: the validator never echoes file content, only ids and file names. No network, no `.env*` read.
- Fail-open (TEL-4, CPA-3): every new path is inside the existing try/catch after the payload is written.

## 8. Observability Design

| Signal | Name | Emitted by | When | Payload |
|---|---|---|---|---|
| Span | `hook` span `outcome: subagent-usage` | verify-on-stop | each `SubagentStop` | `slice_id`, `phase`, `attributes.usage` {session_id, agent_id, models} |
| Span | `hook` span (existing outcomes) | verify-on-stop | each `Stop` | attribution now by Run attribution |
| Span attribute | `attributes.attribution` | verify-on-stop | every hook span | `bound`, `not-bound`, `env`, `F1`…`F6` (label only; lets SM-1 count failure causes) |
| Finding | `CTX-REFS` | context-refs validator | `asdd check` | slice id, session file, id |
| Report | `measurement.md` / `--check` stdout | measure-boot-context | Implementation, QA | totals, gate, match |
| Metric | `cost.by_phase` | `asdd status --metrics --json` | on demand | now over the last 64 MiB and per Run |

## 9. Non-Functional Design

- Boot step ≤ 3 s p95 and pack ≤ 8,000 (context-pack REQ-007/011; measured 0.98 s on this slice).
- Validator ≤ 1 s p95 (AC8): one `readdirSync` per slice, JSON parse of sessions of `in_progress` slices only, one lazy
  read of `nodes.jsonl` (760 KB). Measured as 1 warm-up + 10 runs of `asdd check` with and without the validator.
- Verify-on-Stop: the transcript is read once (today's read) and the attribution pass prefilters lines by substring;
  the 14.6 MB largest probed transcript is within the 64 MiB bound.
- `readUsageSpans`: 112 ms at 64 MiB (probe).
- Reliability: all new paths fail open; `SubagentStop` never blocks a sub-agent.

## 10. Requirements Traceability

| Requirement | Component(s) | Notes |
|---|---|---|
| REQ-001 | 13 profiles + copies (§3.1) | AC1-AC8; AMB-011 reading pinned; ships after `context-pack-stale-owner` DONE |
| REQ-002 | `cli/steering/knowledge.md`, spec and implementation profiles, `.harness/` copies | AC1-AC4 |
| REQ-003 | 11 slice-mode profiles (§3.1 step 5), `manifest.md` | writer = the Pipeline agent; ids only (CPA-1) |
| REQ-004 | `validators/context-refs.mjs`, `check-invariants.mjs` info channel, `project.json` keys and schemas (§3.2) | AC1-AC8; RSK-002 remedy (ADR-004) |
| REQ-005 | `run-attribution.mjs`, `verify-on-stop.mjs`, `cost-lib.mjs`, `.claude/settings.json` + installer recipe (§3.3-3.4) | AC1-AC8; CON-002 (ADR-003), CON-004 reading; AC8 fixture expects 100% for determinable runs |
| REQ-006 | `measure-boot-context.mjs`, `measurement.md` (§3.5) | AC1-AC5; ACT-004 `--check` (ADR-005); RSK-003 window (ADR-006) |

## 11. Architecture Decision Records (ADRs)

Inline per `structure.md:56`, in the `documentation-and-adrs` format.

### ADR-001: Capture sub-agent usage with a `SubagentStop` hook into Verify-on-Stop

**Status:** Accepted · **Date:** 2026-11-29

**Context:** REQ-005 AC2 needs a Usage span per sub-agent run; today only `Stop` is registered and only the main
transcript is read. Decision drivers:
- D1 REQ-005 AC2/AC4: per-run usage, main excludes sub-agents.
- D2 TEL-4/CPA-3 fail-open; no new blocking of sub-agents.
- D3 Smallest new surface (one producer, one hook command).
- D4 Verified host behavior (SubagentStop payload `agent_id`, `agent_transcript_path` in 2.1.283).

**Decision:** register `SubagentStop` → `asdd verify`; Verify-on-Stop treats it as usage-only (payload `{}`, no
`check --live`), reads `agent_transcript_path`, and adds `agent_id` to `attributes.usage`.

**Alternatives Considered:**

| Option | D1 | D2 | D3 | D4 | Verdict |
|---|---|---|---|---|---|
| **SubagentStop → verify-on-stop, usage only** | passes | passes | passes (one script) | passes | **Chosen** |
| SubagentStop runs full Verify-on-Stop (check --live) | passes | fails (blocks sub-agents, new behavior) | passes | passes | Rejected |
| Main `Stop` scans `<session>/subagents/*.jsonl` | partial (late; parent may end long after) | passes | passes | fails (directory layout is undocumented; derives a path from `transcript_path`) | Rejected |
| New `asdd usage` hook command | passes | passes | fails (second producer, registry and recipe entry) | passes | Rejected |

**Strongest argument against:** `agent_transcript_path` is not a documented contract and may change. A contract test
on a recorded payload fixture plus the fail-open guard bound the damage to missing spans, never a wrong one.

**Consequences:** every installed Claude project gets one more hook entry (installer recipe). Cost lib must key per Run.

**Steering consulted:** `domain-layer.project.md`, `security-rules.md`, telemetry invariants TEL-1/4.

### ADR-002: Slice signal = own-append evidence in the Run's transcript, confirmed on disk

**Status:** Accepted · **Date:** 2026-11-29

**Context:** REQ-005 AC1-AC3 and the Slice-bound run definition (the Run's own tool calls appended a session file of
exactly one slice). Several slices are `in_progress`; the child env names only the parent session. Drivers:
- D1 Never guess (AC3): a wrong slice is worse than null.
- D2 Per-Run, including sub-agents (AMB-004).
- D3 Works with Bash heredoc writes (23 of 28 observed appends).
- D4 No new runtime state file and no change to how agents write sessions.

**Decision:** §3.3: match session paths in the Run's own `Write`/`Edit`/`MultiEdit`/`Bash` tool input, confirm the file on
disk and its `timestamp` literal inside the same input; exactly one slice → bound; phase from the latest confirmed
session file.

**Alternatives Considered:**

| Option | D1 | D2 | D3 | D4 | Verdict |
|---|---|---|---|---|---|
| **Transcript evidence + on-disk confirmation** | passes (reads rejected by the timestamp check) | passes | passes | passes | **Chosen** |
| PostToolUse ledger of session writes | passes for Write, guess for Bash | passes (payload `agent_id`) | fails without command parsing | fails (new state file, hook per tool call) | Rejected |
| Session files modified in the Run's time window | fails (concurrent runs) | fails | passes | passes | Rejected |
| Agents export `HARNESS_SLICE_ID` | passes | fails (no per-sub-agent env) | passes | fails (profile and runtime change) | Rejected |
| Path match without confirmation | fails (`cat` of another slice's session counts) | passes | passes | passes | Rejected |

**Strongest argument against:** it reads tool input text, close to TEL-1's "never parse command text". The text is read
only in memory, nothing derived from it but a slice id is kept, and the confirmation makes a read of a session file
not count; misses (a copy from a scratch file) give null, which AC3 allows.

**Consequences:** spans before a Run's first append are null unless `HARNESS_SLICE_ID` is set; coordinator runs that
append to two slices are null (F5). Phase is the phase the Run recorded, not the manifest's next phase.

**Steering consulted:** `domain-layer.project.md`, domain model Run attribution, TEL-1, TEL-6.

### ADR-003: TEL-6 rule 1 kept, rule 2 dropped for Usage spans (CON-002)

**Status:** Accepted · **Date:** 2026-11-29

**Context:** REQ-005 AC3 ("shall not guess") vs TEL-6 rules (`telemetry-lib.mjs:295-306`). Drivers:
- D1 AC3 never guess.
- D2 AC1: after the append the evidence decides.
- D3 Coverage of pre-append spans in single-slice projects.
- D4 No change to other span kinds (domain model: scoped extension).

**Decision:** for Usage spans and Verify-on-Stop hook spans: evidence first; before an append, rule 1 (explicit
`HARNESS_SLICE_ID`) only; rule 2 is not used. Command, sync, and observe spans keep TEL-6 unchanged (`telemetry-lib.mjs`
untouched).

**Alternatives Considered:**

| Option | D1 | D2 | D3 | D4 | Verdict |
|---|---|---|---|---|---|
| **Evidence, then rule 1, else null** | passes | passes | partial | passes | **Chosen** |
| Evidence, then rules 1-2 | fails (a run touching no slice is charged to the lone slice; phase from a manifest that may have advanced) | passes | passes | passes | Rejected |
| Evidence only | passes | passes | fails (ignores an explicit operator statement) | passes | Rejected |
| Rules 1-2 before evidence | fails | fails (env can contradict the append) | passes | passes | Rejected |

**Strongest argument against:** single-slice installed projects lose pre-append attribution they have today. Those
tokens move to the `null` row, which is reported, not gated (CPA-4), and the TL can set `HARNESS_SLICE_ID`.

**Consequences:** Cursor/Devin hook spans (AC5) attribute by rule 1 or null.

**Steering consulted:** domain model TEL-6 note, `requirements.md` Notes for Design.

### ADR-004: Sensor config keys under `drift`, override-with-refs as the `fail` remedy (REQ-004, RSK-002)

**Status:** Accepted · **Date:** 2026-11-29

**Context:** REQ-004 needs a severity and a cutover "next to" it; MAN-09 forbids editing a session. Drivers:
- D1 Existing convention (`drift.contract`, `drift.intent_evidence`).
- D2 MAN-09 append-only.
- D3 ≤ 1 s p95.
- D4 A human writer must be able to clear a `fail` finding.

**Decision:** `drift.context_refs` (`info|warn|fail`, default `warn`) and `drift.context_refs_cutover` (ISO-8601). A later
`override` session of the same slice and phase with valid `context_refs` waives the finding. Ids resolved against
`nodes.jsonl` read lazily, synchronously.

**Alternatives Considered:**

| Option | D1 | D2 | D3 | D4 | Verdict |
|---|---|---|---|---|---|
| **`drift.*` keys + override waiver** | passes | passes | passes | passes | **Chosen** |
| Top-level `context_refs: {severity, cutover}` object | fails (second convention) | passes | passes | passes | Rejected |
| New session event `context_refs_added` | passes | passes | passes | passes but changes the nine-event domain model | Rejected |
| Remedy only by moving the cutover | passes | passes | passes | partial (exempts every other session too) | Rejected (kept as fallback) |
| Resolve through `openStore` (async, sqlite) | passes | passes | partial (async in a sync validator list) | passes | Rejected |

**Strongest argument against:** using `override` for a non-gate purpose stretches its meaning. Override already means
"TL acknowledgement for a phase" (`sync-state.mjs:249`) and changes no gate status on a PASS gate.

**Consequences:** `check-invariants.mjs` gains an `info` channel; both `project.schema.json` copies change.

**Steering consulted:** `manifest.md` (MAN-09), `quality-gates.md`, `knowledge.md` KNO-07.

### ADR-005: Measurement tool with a print-only `--check` mode (REQ-006, ACT-004 / Q-V9)

**Status:** Accepted · **Date:** 2026-11-29

**Context:** Implementation writes `measurement.md`; QA re-runs on the same commit without writing outside its
boundary (`asdd-qa-agent.md:53`). Drivers:
- D1 QA boundary unchanged.
- D2 Reproducible before set (Appendix A, pinned profiles).
- D3 Compare only what is stable on one commit.

**Decision:** one script, write mode and `--check` (no file written, prints totals, gate, and match on gated totals and
per-pair tokens; `by_phase` excluded from the match). Before set read from `git show 6783123:cli/agents/<p>.md`.

**Alternatives Considered:**

| Option | D1 | D2 | D3 | Verdict |
|---|---|---|---|---|
| **Write + `--check`** | passes | passes | passes | **Chosen** |
| QA writes the re-run into `spec-coverage-report.md` from write-mode output | fails (write mode rewrites `measurement.md`) | passes | passes | Rejected |
| Before set from working-tree profiles | passes | fails (profiles change in this slice) | passes | Rejected |
| Byte-compare whole `measurement.md` | passes | passes | fails (`by_phase` differs by time) | Rejected |

**Strongest argument against:** a kit-only script adds a registry entry for a one-slice use. `context-pack-boot-scope`
reuses it for its gated target, so it is not one-off.

**Consequences:** needs git history (kit repo only; not shipped to installed projects).

**Steering consulted:** `quality-gates.phases.md`, QA profile boundary.

### ADR-006: 64 MiB chunked usage scan and per-Run delta key in cost-lib (RSK-003)

**Status:** Accepted · **Date:** 2026-11-29

**Context:** `cost-lib.mjs:22` reads 1 MiB; the snapshot is already leaving the window (null row cache_read 665M → 401M in
85 minutes). Sub-agent snapshots share the parent `session_id`. Drivers:
- D1 SM-2 over ≥ 5 slices needs weeks of usage spans.
- D2 TEL-2 append-only (no rotation or rewrite).
- D3 `asdd status --metrics` and the knowledge MCP stay fast.
- D4 Correct per-Run deltas (REQ-005 AC4).

**Decision:** scan the last 64 MiB in 1 MiB chunks with a `"usage":{` prefilter (112 ms probed); key deltas by
`session_id#agent_id`; state the 64 MiB limit in `measurement.md` and the SM-2 report. Re-vendor `tools/knowledge`.

**Alternatives Considered:**

| Option | D1 | D2 | D3 | D4 | Verdict |
|---|---|---|---|---|---|
| **64 MiB chunked scan + Run key** | passes (≈ 160 active days) | passes | passes (112 ms) | passes | **Chosen** |
| Keep 1 MiB, state the limit only | fails | passes | passes | n/a | Rejected |
| Unbounded full read | passes | passes | fails over time | passes | Rejected |
| Rotate or archive `spans.jsonl` | passes | fails | passes | passes | Rejected (out of scope) |
| `--since` flag | partial (still bounded by the window) | passes | passes | passes | Deferred |

**Strongest argument against:** a bounded window is still a limit; a long gap before SM-2 could exceed it. The limit is
stated and 64 MiB is 40× the current file.

**Consequences:** `cost-lib.mjs` vendored copy refreshed (`asdd kit vendor`; `npm test` runs `--check`); `cost-lib.test.mjs`
gains window and Run-key cases.

**Steering consulted:** `domain-layer.project.md` (vendoring), TEL-2, TEL-9 (not affected: cost-lib is not the Profile
report or telemetry validator).

## Handoffs to Task Planning (not concerns)

- **H-1** REQ-001 profile tasks scheduled only after `context-pack-stale-owner` is DONE; REQ-002…006 independent.
- **H-2** `cost-lib.mjs` change + `asdd kit vendor` in the same task; `asdd kit vendor --check` in verification.
- **H-3** Fixtures: SubagentStop payload (2.1.283 shape), transcripts with Write, heredoc, `cat` read, two-slice, foreign
  absolute path, oversize; AC8 fixture with 100% expectation for determinable runs and one null per F-outcome.
- **H-4** Installer: Claude recipe merges `SubagentStop`; `asdd install` re-render test.
- **H-5** Set `drift.context_refs_cutover` in this repo's `project.json` in the task that ships REQ-003 profile text.
- **H-6** `measurement.md` in an Implementation task's `scope_paths`; QA runs `asdd kit measure-boot --check` only.
- **H-7** REQ-004 AC8 timing: 1 warm-up + 10 runs with and without the validator, nearest-rank p95.

## Open questions for PO / TL (non-blocking; Design defaults applied)

- **Q-D1 (TL):** accept dropping TEL-6 rule 2 for Usage/Verify-on-Stop spans (ADR-003)? Default: yes.
- **Q-D2 (TL):** accept an `override` session with `context_refs` as the `fail` remedy (ADR-004)? Default: yes.
- **Q-D3 (Spec):** fold the AMB-011 and CON-004 readings above into requirements 1.3.2.
