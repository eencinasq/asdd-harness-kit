# Domain Model — asdd-harness-kit

> Project binding for the kit itself. Never shipped: projects get the stub from `cli/templates/docs/domain-model.md`.
> Ubiquitous Language of the harness. Seeded by the `kit-hygiene` slice (Domain phase); Module and Gate decision added by `jev-module`. Telemetry terms added by `telemetry-emitters`; bounded context "QA Studio (kit tool)" added by `qa-studio`; Context pack terms added by `context-pack`; Pipeline agent, boot step, `context_refs`, and Usage span added by `context-pack-adoption`; Out-of-scope steering, Kit verification threshold, and per-pack Boot step limits added by `context-pack-boot-scope`; Report item, Knowledge query pack, Measurement report parts, Cut order, Fit rule, Print order, and Pack drift added by `context-pack-query-hygiene`; Session `handoffs` attribute added by `gate-handoffs`.

## Core Entities

| Entity | Definition | Key attributes | Relationships |
|---|---|---|---|
| **Slice** | A unit of work through the ASDD pipeline | `slice_id`, `mode` (lite/full/escalated), `phase`, `status` (in_progress/DONE/PARKED/ABANDONED) | has many Sessions; has one Feature tracker; has Spec documents |
| **Session** | An append-only event file; the only writer of slice state | `event_type`, `timestamp`, `phase`, `feature_id`, `scope_paths`, `status` (checkpoint only), `evidence`, `concerns`, `handoffs` (optional, `phase_completed`: next-step items owned by a later phase or agent; copied to the phase gate by `deriveGates` but never counted for its status, QG-GATE-02 guidance line in `quality-gates.md`), `context_refs` (`phase_completed` of a slice-mode Pipeline agent only; see Context pack adoption) | belongs to a Slice |
| **Feature** | An executable projection of a task, tracked in `<slice>.features.json` | `id`, `status`, `owner`, `scope_paths`, `req_ids`, `verification`, `evidence`, `evidence_hash` (sha256 over the path and content of every file its `scope_paths` cover; stamped by `asdd sync` when `passing`, removed otherwise; the legacy `evidence_commit` key is dropped on sync) | belongs to a Slice; traces to Requirements |
| **Requirement** | An EARS statement with a stable `REQ-*` ID and a priority | `id`, `priority` (MUST/SHOULD/COULD), `status` | belongs to a Slice; covered by Features and tests |
| **Gate rule** | A `QG-*` acceptance criterion in `quality-gates.md`; the only home of a numeric cutoff in shipped Guidance documents (agent prompts, skills, steering). A cutoff in kit-only code or tests is a Kit verification threshold (section Context pack boot scope) | `id`, gate, outcome (PASS/WARN/BLOCK) | evaluated per phase of a Slice |
| **Guidance document** | A file an agent reads: `AGENTS.md`, a steering file, an agent prompt, a skill, a runtime rule | path, `inclusion` (always/auto), tags | shipped to an Installed project unless kit-only |
| **Binding** | A project-specific steering file (`product`, `structure`, `tech`, `domain-layer.project`, `quality-gates.project`, `design-system`) | slots (`…` = unfilled) | one set per project; the kit has its own set |
| **Command gate** | The pattern allow/deny hook for shell commands | verdict (allow/deny), pattern label | called by Hook configs |
| **Hook config** | A runtime file naming hook scripts (`.cursor/hooks.json`, `.claude/settings.json`) | entries per event | project-owned; merged by the Installer |
| **Installer** | `asdd install` (`cli/`, `npx asdd-harness-kit install`) | policy per file: `refresh` (kit-owned) or `create` (project-owned seed) | writes an Installed project |
| **Installed project** | A repository the installer wrote into | `installed-versions.json` (managed and seeded files) | receives shipped Guidance documents, never kit-only artifacts |
| **Module** | An opt-in set of kit files the Installer copies only when enabled (`--modules=<id>`), recorded in `project.json` → `modules` (`true` on, `false` explicitly off) | id, files, config it adds | enabled per Installed project; `--remove-modules` deletes its files |
| **Gate decision** | The outcome of a Shape Up betting gate or a Product Delivery EARS/scope gate | decided by Jev (module) or by a human (`decided_by`) | belongs to a pitch or an intent |
| **Pattern / Proposal** | Learning loop: a repeated signal (`LP-*`) and the change that answers it (`SP-*`) | signature, occurrences, status; control, change, success | see README → Self-improving harness |

## Value Objects

- **Phase**: `discovery → spec → validation → domain → design → task_planning → implementation → qa → knowledge` (+ optional `refactor`).
- **Gate state**: PASS, WARN, BLOCK.
- **Scope path**: a repo-relative path or glob owned by a Feature.
- **Always-loaded steering**: the `inclusion: always` steering files plus `AGENTS.md`, measured in bytes against a budget.

## Domain Events

`phase_started`, `phase_completed`, `phase_blocked`, `feature_started`, `feature_completed`, `feature_blocked`, `dissent`, `override`, `checkpoint` (a checkpoint may carry `mode` or `status`).

## Bounded Contexts

- **Process (shipped)**: Guidance documents, Gate rules, Slice state machine, Feature tracker, sensors.
- **Distribution (kit-only)**: Installer, versions, npm package, kit tests, the kit's own Bindings and slices.

- **QA Studio (kit tool)**: a standalone tool of the kit (`tools/qa-studio`) and its own ubiquitous language: test cases, automated tests, test results, coverage. Added by `qa-studio` (Q-8); see the last section. It shares no entity with Process: its Requirement reference is not the Process `Requirement`.

The boundary rule: anything in Distribution that describes the kit itself never crosses into an Installed project.

## Telemetry (added by `telemetry-emitters`, Domain phase)

> **Author:** asdd-domain-agent · **Model/Tool:** claude-opus-5-5 · 2026-11-16. Bounded context: **Process (shipped)**.
> Fixed contract: `.harness/state/telemetry/telemetry.schema.json` (`schema_version "1.0"`) and its `README.md`.
> Telemetry observes the pipeline. It is not slice state, and it never decides a gate. Source column: requirements
> `.harness/specs/telemetry-emitters/requirements.md` 1.1.0, guardrails AR-n of `docs/knowledge-base/profiling-proposals/v2.md`.

### Entities

| Entity | Definition | Key attributes | Relationships | Source |
|---|---|---|---|---|
| **Span** | One timed unit of kit work, written as one LF-terminated JSON line of at most 4,096 bytes (LF included) appended to the Stream; never edited | `span_id` (hex, schema-fixed), `trace_id`, `parent_span_id`, `kind`, `writer`, `status`, `duration_ms`, `slice_id`/`phase` (nullable), `attributes.trace_source` (env/self), `attributes.command_label` | belongs to one Trace; optionally attributed to one Slice and one Phase; emitted by a producer (Command gate, Verify-on-Stop, `asdd sync`, `asdd observe`); sub-types: **producer span** (`kind` command/hook/sync) and **Activation record** | REQ-001…REQ-010, REQ-017, REQ-019, REQ-022; DOM-001 |
| **Activation record** | A **sub-type of Span**, not a separate entity: `kind:"tool"`, `writer:"runtime-hook"`, written by `asdd observe` when a Runtime hook host reports one load of a Guidance document | `attributes.target_path` (canonical repo-relative path), `runtime` (claude/cursor), `attributes.tool_name`, runtime session id and agent id (only when the payload carries them; keys: Design OI-4), `slice_id`/`phase` (only when unambiguous) | is a Span; refers to one Guidance document by canonical path (`.harness/steering/…` or `.agents/skills/<name>/…`, aliases normalized); caused by one *Guidance load observed* event; read by the Profile report | REQ-013…REQ-017, REQ-021; DOM-003 |
| **Profile report** | The read model printed by `asdd profile` (`--slice`, `--bottlenecks`, `--json`); computed in memory per run, never persisted | phase durations (from Phase markers), p50/p95 `duration_ms` per span `kind`, activation table per phase (one column per configured runtime, Activation state legend), `bottleneck_score` per surface, unattributed-span count | reads Sessions (phase events), the Tail of Spans, Guidance documents (expected steering by tags, installed skills), the project's runtimes; writes nothing | REQ-020…REQ-023; DOM-004 |

> **Superseded by D-3 (2026-11-17):** Cursor is hookless for guidance loads, so `asdd observe` writes Activation records with `runtime` `claude` only; `asdd observe cursor` answers allow and records nothing, no Cursor load hook is installed, and the Profile report shows Cursor loads as `unknown`. The `runtime (claude/cursor)` attribute above stays valid for the schema. See `cli/test/fixtures/telemetry/cursor/README.md` and requirements 1.1.1 errata (QA-F-002).

### Actor

| Actor | Definition | Relationships | Source |
|---|---|---|---|
| **Runtime hook host** | The runtime process (Claude Code, Cursor) that starts a kit hook command with a JSON payload on stdin and reads its answer and exit code. Not a human, and not the Coding agent whose actions it reports. An actor, not a qualifier of Hook config: the Hook config is the file, the host is the process that runs it | configured by a Hook config; invokes Command gate, Verify-on-Stop, and `asdd observe`; its payload is the only source of the runtime session id and agent id of an Activation record | REQ-007, REQ-009, REQ-013…REQ-018, REQ-025; DOM-006 |

### Value objects

- **Trace**: the Spans of one producer invocation, identified by `trace_id` (inherited from `HARNESS_TRACE_ID`/`HARNESS_SPAN_ID`, or self-minted). It has one root Span (`parent_span_id: null`); child Spans carry the root's `trace_id` and `trace_source` and reference the root's `span_id`. A derived display grouping with no lifecycle of its own, hence a value object, not an entity. Source: REQ-005, REQ-010; AR-10; DOM-002.
- **Phase marker**: the window (`phase`, start, end, duration) of one Phase of one Slice, computed in memory from that slice's session `phase_started`/`phase_completed` events. Not written as a `phase` span in this slice. Differs from **Phase**: Phase is the enum value, a Phase marker is a time window for it. Source: REQ-020; DOM-005.
- **Telemetry location / Stream**: the directory `.harness/state/telemetry/` and the single append-only file `spans.jsonl` in it (gitignored). Telemetry is opt-in by the location's existence. Source: REQ-001, REQ-006, REQ-025.
- **Tail**: the last 500 lines or the last 262,144 bytes (256 KB) of the Stream, whichever is smaller; both bounds are code constants; a first line cut by the byte bound is skipped. The only part of the Stream any reader reads. Source: REQ-019, REQ-022; Q-10; DOM-007.
- **Telemetry state**: exactly one of `location absent` · `location present, stream absent` · `stream present and writable` · `stream or location unwritable`. Source: requirements conventions, REQ-001, REQ-002, REQ-018, REQ-019; DOM-007.
- **Activation state**: the value a Profile report shows per Guidance document, runtime, and phase: `observed` · `not observed` (a runtime with load hooks reported no load) · `unknown` (the load is not visible to the kit: shell-mediated reads, every load on a runtime without load hooks) · `configured, not observed` (enters context without a tool call: `CLAUDE.md`, `alwaysApply` rules, skill descriptions). Source: REQ-021.
- **Command label**: the pattern-class label a Command gate span carries in `attributes.command_label`, from a closed set (denied label, allowlist, unmatched, empty); never command text. Source: REQ-004, REQ-007.

### Domain event (telemetry, not a session event)

- **Guidance load observed**: a Runtime hook host reports a read of a steering file, or a read or invocation of a skill installed under `.agents/skills/`. Effect: `asdd observe` appends at most one Activation record. It is **not** one of the nine session events listed under Domain Events above, and it creates no Session file (v2.md DOM-003, the forging rule). Source: REQ-006, REQ-013, REQ-014; DOM-007.
  > **Superseded by D-3 (2026-11-17):** REQ-014 (requirements 1.1.1 errata) now states that a Cursor read produces no Activation record; only Claude Code is a Runtime hook host for this event. See `cli/test/fixtures/telemetry/cursor/README.md`.

### Invariants

- **TEL-1 Labels only.** A Span never carries raw command text, file contents, absolute paths, transcript paths, tokens, or secrets; a path in a Span is repo-relative. The kit never parses command text to infer a load. Source: REQ-004, REQ-007, REQ-013.
- **TEL-2 Append-only.** One Span is one append write; earlier bytes of the Stream never change. Producers never set the evaluator-reserved attributes `heuristic`, `trigger_span_id`, `source`, and never emit `kind` `phase`, `turn`, `subagent`, or `test` in this slice. Source: REQ-001, REQ-005.
- **TEL-3 No session forging.** Telemetry never creates, edits, or deletes a Session, generated manifest, registry, Feature tracker, or learning signal; Sessions stay the only writer of slice state. Source: REQ-006; v2.md DOM-003.
- **TEL-4 Fail-open.** Emitting a Span never changes a caller's return value, exit code, output, or gate verdict; a Command gate verdict is decided independently of its span and stays fail-closed. Source: REQ-002, REQ-008, REQ-018.
- **TEL-5 Topology is not a key.** `trace_id`, `parent_span_id`, and `HARNESS_TRACE_ID` group Spans for display only; detection, scoring, grouping in the Profile report, and attribution key only on `slice_id`, `phase`, `kind`, `failure_signature`. Source: REQ-017, REQ-020; AR-10.
- **TEL-6 Unambiguous attribution.** `slice_id`/`phase` are set only when an explicit attribution env var (name: Design OI-1) names an existing slice, or exactly one slice is `in_progress`; otherwise both are `null`. Source: REQ-017. Scoped extension for Usage spans only: Run attribution (section Context pack adoption, `context-pack-adoption` REQ-005); whether rules 1-2 still apply to Usage spans is Design CON-002.
- **TEL-7 Evidence, not absence.** An Activation record is evidence of an observed load. A missing record means `not observed` only on a runtime with load hooks; on a hookless runtime or for a shell-mediated read it means `unknown`. Nothing is ever reported as "not loaded". Source: REQ-013, REQ-021; Q-2, Q-8.
- **TEL-8 Absent is omitted.** A payload field the runtime does not send is left out of the Activation record, never guessed or derived; a record without a path is not written. Source: REQ-016; AR-7.
- **TEL-9 Read-only readers.** The Profile report and the telemetry validator read at most the Tail; the Profile report writes no file; telemetry validator findings are WARN only and never change the `asdd check` exit code. Source: REQ-019, REQ-022.

### State ownership (binding: `domain-layer.project.md`)

| Concept | State classification | Port / owner |
|---|---|---|
| Span, Activation record | durable, append-only, gitignored observation data (not slice state) | `.harness/state/telemetry/spans.jsonl`, contract `telemetry.schema.json` 1.0 |
| Trace, Phase marker, Tail, Telemetry state, Activation state | derived, transient (computed per call) | none persisted |
| Profile report | transient read model | stdout only |

### Terms to avoid

- **Signal** for a Span: a signal is a learning-loop record (Pattern / Proposal). Say "span".
- **Turn** for a Session: a turn is one agent invocation; a Session is one append-only state file. Turn spans are deferred.
- **Not loaded**: use the Activation state values.
- **DOM-003** without a qualifier: v2.md DOM-003 (telemetry never forges session events) is not steering `DOM-03` of `domain-layer.md` (explicit exceptions). Cite it as "v2.md DOM-003" or TEL-3.

## QA Studio (kit tool) (added by `qa-studio`, Domain phase)

> **Author:** asdd-domain-agent · **Model/Tool:** claude-opus-5-5 · 2026-11-26. Bounded context: **QA Studio (kit tool)** (Q-8, Tech Lead/PO 2026-11-25).
> Sources: `.harness/specs/qa-studio/requirements.md` 1.2.2 (cited `REQ-nnn cN`; 1.2.2 renumbers nothing from 1.2.1), `capability.md` rev 2, `glossary.md` rev 4; resolves validation DOM-001 and DOM-002 (`spec-validation-report.md` 1.1).
> The section is the YAML schema of the Domain agent. QA Studio state lives in the **target project**, never in `.harness/`. No QA Studio code exists yet (`tools/qa-studio` absent at HEAD `59e584d`): `storage` values are domain state classifications, not designs.
> Identity: QA Studio entities keep the natural keys the spec fixes (`TC-NNN`, requirement reference, file paths; Q-2). No uuid is introduced, as in the Telemetry context (`span_id`).
> AP-7: 7 entities, at the limit. Any further entity goes to a follow-up slice.

```yaml
domain: QA Studio (kit tool)
version: 1.0.0
last_updated: 2026-11-26
owner: Tech Lead (squad)

entities:
  - name: RequirementReference
    term: Requirement reference
    description: The identifier of the story or acceptance criterion a test case verifies; a single safe path segment.
    status: ACTIVE
    storage: not stored on its own; carried by each TestCase (`requirement_ref`) and as the folder name `qa/cases/<requirement-ref>/`
    attributes:
      - name: value
        type: string
        required: true
        description: The reference text; format PENDING_DEFINITION (Design, OI-3) within the REQ-002 c9 floor.
      - name: harnessRequirement
        type: reference
        reference_to: Requirement
        required: false
        description: The slice-qualified `REQ-NNN` it was taken from, only when the harness adapter supplied it (REQ-009 c1); read only.
    invariants:
      - It is a single safe path segment; empty, `.`, `..`, a leading `.`, `/`, `\` or a control character is rejected and no file is written (REQ-002 c9).
      - When the supplied criteria carry none and the harness adapter supplies none, the engineer supplies it before any test case is proposed (REQ-002 c8).
      - A reference from the harness adapter is qualified by its slice ID (REQ-009 c1).
    domain_events_emitted: []
    source: REQ-001, REQ-002 c1/c4/c8/c9, REQ-005 c1, REQ-009 c1; glossary §Conflicts; DOM-001

  - name: TestCase
    term: Test case
    description: A scenario that verifies one requirement reference, of kind positive, negative or boundary and of type web or API.
    status: ACTIVE
    storage: durable, project-owned YAML file `qa/cases/<requirement-ref>/TC-NNN.yaml` in the StoreFolder, once approved
    attributes:
      - { name: id, type: string, required: true, description: "`TC-NNN`, unique among the case files of the store folder (REQ-002 c5)." }
      - { name: title, type: string, required: true, description: "The case title (REQ-002 c4)." }
      - { name: requirementRef, type: reference, reference_to: RequirementReference, required: true, description: "File field `requirement_ref`; equals the case's requirement reference (REQ-002 c4)." }
      - { name: kind, type: string, required: true, description: "Exactly one of positive, negative, boundary (REQ-002 c1)." }
      - { name: type, type: string, required: true, description: "Exactly one of web, API (REQ-002 c1)." }
      - { name: priority, type: string, required: true, description: "File field (REQ-002 c4); scale PENDING_DEFINITION." }
      - { name: preconditions, type: string, required: true, description: "Free text (REQ-002 c4)." }
      - { name: steps, type: string, required: true, description: "Free text (REQ-002 c4)." }
      - { name: expected, type: string, required: true, description: "Free text (REQ-002 c4)." }
      - { name: status, type: string, required: true, description: "`proposed` or `approved`; other states PENDING_DEFINITION (Design, OI-3)." }
      - { name: flakyFlag, type: reference, reference_to: FlakyFlag, required: false, description: "Set only by an accepted mark-flaky reviewable change (REQ-004 c14)." }
    invariants:
      - A proposed case is never written to the StoreFolder (REQ-002 c3).
      - An approved case file has every field listed in REQ-002 c4, and `status` is `approved`.
      - A case needing a credential holds the name of the environment variable, never its value (REQ-002 c6).
      - Automation is refused for a case whose status is not `approved` (REQ-003 c9).
      - The flaky flag never changes `status` and never excludes the file from coverage or `check` (REQ-004 c14, REQ-005 c9).
    domain_events_emitted: [TestCaseApproved]
    source: REQ-002, REQ-003 c9, REQ-004 c14, REQ-005; Q-2; DOM-001

  - name: AutomatedTest
    term: Automated test
    description: A Playwright test (web case) or a Bruno request (API case) that carries a test case ID as its case link.
    status: ACTIVE
    storage: durable, project-owned file in a TestLocation (Playwright `testDir` or Bruno collection), outside the StoreFolder
    attributes:
      - { name: path, type: string, required: true, description: "Repo-relative file path inside a test location (natural key)." }
      - { name: framework, type: string, required: true, description: "Playwright or Bruno." }
      - { name: caseLink, type: reference, reference_to: CaseLink, required: false, description: "Absent or naming no approved case makes it an orphan automated test." }
    invariants:
      - It is written only after the engineer accepts its ReviewableChange, and only inside the WriteAllowlist (REQ-003 c4–c7).
      - It targets only hosts in the EnvironmentAllowlist; otherwise the change is not offered for acceptance (REQ-003 c8).
      - It references credentials by environment variable name, never by value (REQ-003 c10).
      - The QA Studio server never runs it nor executes generated code; the MCP host agent or CI runs it (REQ-003 c11; Q-5).
      - Its content is produced by the MCP host (Playwright Test Agents, Playwright MCP from a GenerationBrief, or the host model for Bruno) and validated by QA Studio, which checks its case link (REQ-003 c1–c3/c12; AMB-009).
    domain_events_emitted: []
    source: REQ-003, REQ-005 c1/c3/c6; Q-2, Q-4, Q-5; DOM-001

  - name: TestResult
    term: Test result
    description: The outcome of one run of an automated test, read from Playwright Allure results or a Bruno JUnit/JSON report.
    status: ACTIVE
    storage: external, read-only input; read from a ResultsLocation or a downloaded GitHub Actions artifact on each call, never cached in `qa/`
    attributes:
      - { name: automatedTest, type: reference, reference_to: AutomatedTest, required: false, description: "The test it reports; a failed result without a case link is skipped and named by mark-flaky (REQ-004 c14)." }
      - { name: outcome, type: string, required: true, description: "Passed or failed, as the report states." }
      - { name: errorMessage, type: string, required: false, description: "Grouping floor input (REQ-004 c15)." }
      - { name: failingLocation, type: string, required: false, description: "Grouping floor input (REQ-004 c15)." }
      - { name: evidence, type: string, required: false, description: "What the report attaches, shown per result (REQ-004 c3)." }
    invariants:
      - QA Studio reads results and never runs a test to produce or refresh one (REQ-004 c8; Q-5).
      - A results file that cannot be parsed is named, and the remaining files are triaged (REQ-004 c7).
      - The last result of an automated test is the newest result in the results locations at request time, or none (REQ-005 c1/c2).
    domain_events_emitted: []
    source: REQ-004, REQ-005 c1/c2; AMB-003; DOM-001

  - name: FailureGroup
    term: Failure group
    description: A set of failed test results that share a probable cause, shown with their evidence and the fix-test, report-bug and mark-flaky actions.
    status: ACTIVE
    storage: transient, computed per triage call; its label is a host-model judgement
    attributes:
      - { name: label, type: string, required: true, description: "Probable-cause label produced by the MCP host model (§Conventions)." }
      - { name: failedResults, type: reference, reference_to: TestResult, required: true, description: "One or more failed results." }
    invariants:
      - Each failed test result is in exactly one failure group (REQ-004 c1).
      - Two failed results with the same error message and failing location are in the same group (REQ-004 c15); the full rule is PENDING_DEFINITION (Design, OI-2).
      - Mark-flaky yields a ReviewableChange, never a direct write (REQ-004 c14).
    domain_events_emitted: []
    source: REQ-004 c1/c3/c13–c16; OI-2; DOM-001

  - name: QaStudioProjectConfig
    term: QA Studio project config
    description: What `qa-studio init` detects and records for a target project, stored in the StoreFolder.
    status: ACTIVE
    storage: durable, project-owned config file in `qa/` (file name and format for Design)
    attributes:
      - { name: frameworks, type: string, required: false, description: "Detected Playwright and/or Bruno (REQ-008 c1/c7)." }
      - { name: testLocations, type: reference, reference_to: TestLocation, required: false, description: "A set value overrides the detected one (REQ-008 c4)." }
      - { name: conventions, type: string, required: false, description: "Convention set PENDING_DEFINITION (Design, OI-4a; REQ-008 c5)." }
      - { name: environmentAllowlist, type: reference, reference_to: EnvironmentAllowlist, required: false, description: "Absent or empty blocks generation and healing (REQ-003 c14)." }
      - { name: resultsLocations, type: reference, reference_to: ResultsLocation, required: false, description: "Where results are read from (§Conventions, REQ-005 c1)." }
    invariants:
      - "`init` on an existing store folder never changes a value already set (REQ-008 c6)."
      - "`init` never modifies or deletes an existing test file (REQ-008 c3)."
    domain_events_emitted: []
    source: REQ-003 c8/c14, REQ-005 c1, REQ-008; Q-4; DOM-001

  - name: StoreFolder
    term: Store folder
    description: The target project's `qa/` folder, which holds approved test cases and the QA Studio project config only.
    status: ACTIVE
    storage: durable, project-owned directory `qa/` (Q-4)
    attributes:
      - { name: path, type: string, required: true, description: "`qa/` at the target project root (natural key)." }
    invariants:
      - It holds no automated test and no result cache (Q-4; AMB-003).
      - "`init` creates it when absent; when present, no case file in it is modified or deleted (REQ-008 c2/c6)."
      - It is part of the WriteAllowlist.
    domain_events_emitted: []
    source: REQ-002 c3/c4, REQ-008; Q-4; DOM-001 (modeled as an entity, not as a value object of the config)

value_objects:
  - { name: TestabilityVerdict, description: "Per acceptance criterion, whether it can be verified; one per criterion, with a suggested rewrite for the PO when not verifiable. Scale PENDING_DEFINITION (OI-3).", source: "REQ-001 c1/c2/c6" }
  - { name: CaseLink, description: "The `TC-NNN` an automated test carries: Playwright tag `@TC-NNN`; Bruno `meta { tags: [TC-NNN] }`.", source: "REQ-003 c1/c2; Q-2" }
  - { name: CoverageRow, description: "Per approved test case: requirement reference, case ID, each automated test with its case link, and the last result of each (or none).", source: "REQ-005 c1/c2" }
  - { name: CoverageGap, description: "An approved test case with no automated test carrying its case link.", source: "REQ-005 c3/c5" }
  - { name: ReviewableChange, description: "A proposed file write shown to the engineer as a diff; nothing is written until accepted.", source: "REQ-003 c4–c7, REQ-004 c9/c12/c14/c16" }
  - { name: EnvironmentAllowlist, description: "The configured hosts generated tests and Bruno environments may target; shape for Design.", source: "REQ-003 c8/c13/c14; OI-4" }
  - { name: WriteAllowlist, description: "The paths QA Studio may write after an accepted change: the store folder and the test locations. Not the EnvironmentAllowlist (hosts).", source: "capability NFR Security; REQ-003" }
  - { name: TestLocation, description: "Where automated tests live: detected Playwright `testDir` or Bruno collection, overridable by the config.", source: "REQ-008 c1/c4; Q-4" }
  - { name: FlakyFlag, description: "Marker in a test case file that its automated test fails intermittently; set only by an accepted mark-flaky change; field name and format for Design.", source: "REQ-004 c14; OI-1, OI-3" }
  - { name: RunId, term: runId, description: "Handle returned when a results read exceeds the synchronous budget; the MCP host polls it for status and the triage result.", source: "REQ-004 c5/c6; Q-5" }
  - { name: GenerationBrief, description: "Returned for an approved web case when the host has no Playwright Test Agents: case steps, suggested locators, environment allowlist; the host agent writes the test with Playwright MCP.", source: "REQ-003 c12; RSK-002" }
  - { name: HealingBrief, description: "Returned by fix-test on a web test when the host has no Playwright Test Agents healer: failed step, error, evidence, environment allowlist; the host agent edits the test with Playwright MCP.", source: "REQ-004 c16; OI-7" }
  - { name: ResultsLocation, description: "A path recorded in the config to Playwright Allure results or a Bruno JUnit/JSON report; read on each call, never cached.", source: "§Conventions, REQ-005 c1/c10; AMB-003" }
  - { name: TextSummary, description: "The text a tool result carries for hosts that render no view, naming every item the view shows; at most 8 KB inline, the rest paged, each item on exactly one page.", source: "REQ-006 c1/c2; Q-9" }
  - { name: View, description: "One of four MCP App views (Testability, Cases, Coverage, Triage), shown in an MCP host or by `qa-studio serve`.", source: "REQ-006 c3; capability B-06" }
  - { name: SynchronousBudget, description: "10 s p95 at the QA Studio server per tool call, on at most 500 test cases and 5,000 test results; excludes host-model time.", source: "§Conventions; Q-9" }

actors:
  - name: MCP host
    description: The coding agent or chat app that runs QA Studio (Cursor, VS Code Copilot, Claude Desktop, Claude Code Desktop; all mandatory, Q-1); it may or may not render views.
    roles:
      - "MCP host model: produces the judgements (verdicts, rewrites, proposed cases, group labels) and Bruno request content; QA Studio validates, stores, renders (§Conventions; AMB-009)."
      - "MCP host agent: runs Playwright Test Agents or Playwright MCP, and runs tests (Q-5, REQ-003 c11)."
    do_not_confuse_with:
      - "Runtime hook host (Telemetry): starts kit hook commands; the MCP host calls QA Studio tools and prompts."
    source: REQ-001…REQ-006; glossary §Personas; DOM-002
  - { name: QA automation engineer, description: "Reviews criteria, approves cases, accepts reviewable changes, triages.", source: "intent §Actors" }
  - { name: Developer, description: "Receives testability findings; runs the generated tests. Not the harness Adopting engineer.", source: "intent §Actors" }
  - { name: PO, description: "Receives criteria rewrite suggestions.", source: "REQ-001 c2" }

aggregates:
  - root: StoreFolder
    description: The project-owned QA Studio state written by QA Studio.
    members: [TestCase, QaStudioProjectConfig]
    invariants:
      - Every write into it, other than `init` creating it, follows an accepted ReviewableChange or an engineer approval.
  - root: TestCase
    description: One approved scenario and its flaky flag.
    members: [FlakyFlag]
    invariants:
      - "`id` is unique in the StoreFolder; `requirementRef` equals the folder segment."

domain_events:
  - name: TestCaseApproved
    description: The engineer approved a proposed test case.
    emitted_by: TestCase
    trigger: Approval in the Cases view or through the case tool (REQ-002 c2/c4).
    payload: [id, requirementRef]
    effect: The case file is written with `status` `approved`.
  - name: ReviewableChangeAccepted
    description: The engineer accepted a reviewable change (automated test, regenerated test, flaky flag).
    emitted_by: AutomatedTest
    trigger: Engineer acceptance (REQ-003 c5, REQ-004 c9/c12/c14).
    payload: [paths]
    effect: The files are written inside the WriteAllowlist.
  # Both are in-process facts of QA Studio. They are not harness session events and create no Session or Span.

relationships:
  - { from: RequirementReference, to: TestCase, type: ONE_TO_MANY, description: "A case verifies exactly one reference.", ownership: shared }
  - { from: StoreFolder, to: TestCase, type: ONE_TO_MANY, description: "Approved cases are files in it.", ownership: from owns to }
  - { from: StoreFolder, to: QaStudioProjectConfig, type: ONE_TO_ONE, description: "The config lives in `qa/`.", ownership: from owns to }
  - { from: TestCase, to: AutomatedTest, type: ONE_TO_MANY, description: "Through the CaseLink; zero tests is a CoverageGap.", ownership: shared }
  - { from: AutomatedTest, to: TestResult, type: ONE_TO_MANY, description: "Results of its runs, read from ResultsLocations.", ownership: shared }
  - { from: FailureGroup, to: TestResult, type: ONE_TO_MANY, description: "Each failed result is in exactly one group.", ownership: shared }
  - { from: RequirementReference, to: Requirement, type: ONE_TO_ONE, description: "Cross-context, optional, read only: only via the harness adapter (REQ-009); QA Studio never writes `.harness/`.", ownership: shared }

ubiquitous_language:
  - term: Requirement reference
    definition: The ID of the story or acceptance criterion a test case verifies, in any project.
    aliases: [requirement_ref]
    do_not_confuse_with:
      - "Requirement (Process): an EARS `REQ-*` statement of a Slice. A Requirement reference may be derived from one (slice-qualified) only via the harness adapter (Q-8)."
  - term: Orphan automated test
    definition: An automated test whose case link names no approved test case; listed by `qa-studio check`.
    do_not_confuse_with:
      - "Coverage gap: the reverse, an approved case with no automated test."
    source: REQ-005 c6; Q-10
  - term: Flaky flag
    definition: See value object FlakyFlag; it is not a case status.
    do_not_confuse_with:
      - "status: the flag never changes `status` (REQ-004 c14)."
  - term: Test case
    definition: The approved scenario (YAML). Say "test case" or "automated test", never "test" alone.
    do_not_confuse_with:
      - "Automated test: the Playwright/Bruno artifact."
  - term: TC-NNN
    definition: The test case ID pattern.
  - term: Harness independence
    definition: QA Studio's runtime imports nothing from `cli/` and reads nothing under `.harness/`, except `.harness/specs/*/requirements.md` through the optional adapter.
    source: REQ-007, REQ-009 c2/c3
  - term: Warn-only check
    definition: "`qa-studio check` prints gaps, counts and orphans and exits 0 in v1."
    source: REQ-005 c5/c6
  - term: user
    definition: Term to avoid; say QA automation engineer, Developer or PO.
```

### State ownership (binding: `domain-layer.project.md`)

| Concept | State classification | Owner |
|---|---|---|
| StoreFolder, TestCase, QaStudioProjectConfig | durable, project-owned, in target `qa/` | the target project (written by QA Studio only after approval/acceptance or `init`) |
| AutomatedTest | durable, project-owned, in a TestLocation | the target project |
| TestResult | external input, read per call | produced by the MCP host agent or CI |
| FailureGroup, CoverageRow, CoverageGap, RunId, TextSummary | transient, per call | none persisted |

Projection gap (input for Design and Task Planning): none of these concepts has code or a port yet; QA Studio is outside the kit's layer flow (`CLI / hook / MCP` → `*-lib.mjs` → state files) and imports nothing from `cli/` (REQ-007).

## Mutation testing (added by `mutation-testing`, Domain phase)

> Bounded context: **Process (shipped)**. Source: `.harness/specs/mutation-testing/requirements.md` 1.1.0.

| Term | Definition | Key attributes | Relationships |
|---|---|---|---|
| **Mutation command** | A `quality-gates.project.md` Binding slot (optional) that runs the project's mutation tool on `{files}` and exits non-zero when a mutant survives | value (first backtick), `{files}` placeholder | read by `asdd mutate`; unfilled → `unconfigured` |
| **Mutant** | A copy of the code with one small change made by the mutation tool | file, line, mutator | produced by the Mutation command for a Feature's files |
| **Surviving mutant** | A Mutant the tests do not fail on — a defect the tests would not notice | file, line, mutator | leaves the Requirements of its Feature uncovered (`QG-SPEC-11`) until killed |
| **Equivalent mutant** | A Mutant that changes no behavior a caller can observe; marked in the source with the tool's disable comment and a reason, never tested | file:line, reason | cited in the Feature's `evidence`; listed by QA in the coverage report |

Value object — **Mutation result**: `pass | survivors | unconfigured | no-files | error` (`asdd mutate`; exit 0, 1, 0, 0, 2).
Invariants: an `unconfigured` result is never a pass and never a block (INFO); an Equivalent mutant without a reason
does not count as killed.

## Context pack (added by `context-pack`, Domain phase)

> **Author:** asdd-domain-agent · **Model/Tool:** claude-opus-5-5 · 2026-11-27. Bounded context: **Process (shipped)**.
> Source: `.harness/specs/context-pack/capability.md` (CAP-001, Domain Entities Involved, BEH-04) and `glossary.md`;
> discovery handoff Q2, PO-accepted 2026-11-27; `requirements.md` 1.1.0 (validated, `QG-VAL-04`). Updated after
> validation (DOM-001 closed): symbol id form (REQ-003), Contrast verdict cited to REQ-004/REQ-005, `context_refs` pending (resolved 2026-11-29 by `context-pack-adoption`, Domain phase: section Context pack adoption).

| Term | Definition | Key attributes | Relationships |
|---|---|---|---|
| **Context pack** | The output of one `asdd context <slice-id\|query> [--budget <n>]` run: spec-side items with excerpts, their traces, code-side symbols, one Contrast verdict per item, and a summary of what the budget left out | Pack items, dropped summary (count, count per type, first 20 dropped ids in Cut order; since `context-pack` 1.5.0 the dropped items need not be a suffix of the cut order, see Fit rule and Print order in section Context pack query hygiene), estimated-token size (ceil(UTF-8 bytes / 4), labeled "estimated tokens"), budget (default 8,000) | reads the Knowledge index and the Codegraph index; writes nothing; read first by a Pipeline agent in its Boot step; a Session cites its Knowledge-index node ids (not its `sym:` ids) in `context_refs` (defined by `context-pack-adoption`, section Context pack adoption) |
| **Pack item** | One entry of a Context pack: a Requirement, AC, spec section, Feature, file, or code symbol | id (knowledge node id `req:`/`ac:`/`spec:`/`feature:`/`file:`, or a code symbol `sym:<path>:<line>:<name>`, path repo-relative, REQ-003), excerpt, Contrast verdict | belongs to one Context pack; traces to Requirements and Features via the Knowledge index |
| **Slice bundle** | The output of `asdd knowledge slice <slice-id>`: the slice node, its spec documents, Requirements, Features, and session/log counts (formerly called "context pack" in `cli/steering/knowledge.md` KNO-03 and two agent profiles; the `knowledge-query.mjs` docstring calls it a "Context bundle") | knowledge nodes of one slice | reads the Knowledge index; distinct from a Context pack; the guidance-file wording is changed by `context-pack-adoption` REQ-002 |

Value object — **Contrast verdict**: exactly one per Pack item (BEH-04; rules REQ-004, one-verdict and roll-up REQ-005):

- `implemented` — a Requirement traced to a Feature whose files exist and have indexed symbols, and that is not `stale`.
- `gap` — a Requirement with no Feature, or a traced file that is missing on disk or is a code file (an extension codegraph lists symbols for) with 0 indexed symbols.
- `unspecified` — a code symbol matching the query, in a non-vendored file that no Feature owns.
- `stale` — the Feature's recomputed `evidence_hash` differs from the recorded one (any slice status); shown on the
  Feature and on each of its files.

Roll-up (REQ-005): a Pack item with more than one applicable verdict takes the worst one, in the order `gap` >
`stale` > `unspecified` > `implemented`. A Feature takes the worst of its own verdict and its files' verdicts; a
Requirement takes the worst of its Features, so it is `implemented` only when every traced Feature and file is.
`no evidence`, `degraded source`, `not indexed`, and `invalid scope path` are output labels, not Contrast verdicts.

Invariants: a Context pack is computed per run and never persisted; it fails closed (no index, a stale index, or a
missing or unindexed codegraph is stated in the pack, never reported as "no prior art", KNO-07); the Knowledge index
format is unchanged and the Codegraph index is never written.

State ownership (binding: `domain-layer.project.md`): Context pack, Pack item, Contrast verdict — derived, transient
(stdout only). Knowledge index (`.harness/knowledge/`) and Codegraph index (`.codegraph/`) — generated, read-only here.

### Terms to avoid

- **"context pack" for the `asdd knowledge slice` output**: say **slice bundle**. "Context pack" names only the
  `asdd context` output. The term is settled here (`context-pack-adoption`, Domain phase, 2026-11-29). The wording
  change in the guidance files is `context-pack-adoption` REQ-002 (Implementation): as of 2026-11-29
  `cli/steering/knowledge.md:27,41`, `cli/agents/asdd-spec-agent.md:85`, and
  `cli/agents/asdd-implementation-agent.md:72,92` still say "context pack" for the slice bundle.
- **`evidence_commit`**: the pre-hash Feature key; say `evidence_hash`.

## Context pack adoption (added by `context-pack-adoption`, Domain phase)

> **Author:** asdd-domain-agent · **Model/Tool:** claude-opus-5-5 · 2026-11-29. Bounded context: **Process (shipped)**.
> Source: `.harness/specs/context-pack-adoption/requirements.md` 1.3.1 (READY; section Definitions, REQ-001…REQ-006),
> `glossary.md` (Discovery and Spec additions), `capability.md` BEH-01…BEH-06; validation report 3.0.0 DOM-001
> (Pipeline agent) and DOM-002 (boot step, usage span, `context_refs`). Current behavior is cited at its code path;
> behavior that only the requirements state is marked "required by REQ-n" and is not implemented as of 2026-11-29.

### Actor

| Actor | Definition | Relationships | Source |
|---|---|---|---|
| **Pipeline agent** | An agent running one of the 13 ASDD agent profiles (`cli/agents/asdd-*.md`, copies under `.agents/agents/`). It has exactly one Profile mode. Not a Runtime hook host (the process that runs hooks) and not a human | runs one Phase of one Slice (slice mode) or one query (query mode); starts with the Boot step; reads a Context pack; writes Sessions (slice mode only) | requirements Definitions; REQ-001…REQ-003 Actor; DOM-001; glossary Personas |

### Terms

| Term | Definition | Key attributes | Relationships | Source |
|---|---|---|---|---|
| **Boot step** | The first action of a Pipeline agent's phase: run `asdd context <slice-id>` (slice mode) or `asdd context "<query>"` (query mode), then use the Context pack in place of the Reference reads. A slice-mode profile may also run the query-mode packs its profile names (the Knowledge agent: one, the Knowledge pack query; `context-pack-boot-scope` REQ-002). A process, not an entity | Profile mode; replaced reads (the Reference reads); kept reads (Phase input, Write target, Gate input, and unchanged reads such as `AGENTS.md`); fallback (on an unavailable command, a non-zero exit, or a Degraded pack the agent makes the Reference reads and states the fallback and its cause in the `evidence` of its next Session, or, in query mode, in its output); limits ≤ 3 s p95 per phase over all pack runs of the phase, and ≤ 8,000 estimated tokens per pack (each pack is bounded on its own; amended by `context-pack-boot-scope` DOM-003) | performed by a Pipeline agent; reads one Context pack; stated in each of the 13 agent profiles (Guidance documents). Required by REQ-001; no profile states it as of 2026-11-29 (`grep -c "asdd context" cli/agents/*.md`: 0 per profile) | REQ-001; glossary Domain processes; PO Q2, Q-V1, Q-V3; TL Q-V4 |
| **`context_refs`** | A **Session attribute**, not an entity: the non-empty array of Knowledge-index node ids a slice-mode Pipeline agent relied on in a phase, written on its `phase_completed` Session | array of Knowledge-index node ids; ids only (no excerpt, no file content) | belongs to one `phase_completed` Session; each entry should resolve in the Knowledge index; an entry may also be the id of a Pack item, but `sym:` Pack item ids are never cited; checked by the `asdd check` context-references validator (severity and Cutover date in `.harness/config/project.json`). Required by REQ-003/REQ-004; no code reads or writes it as of 2026-11-29 (`grep -rn context_refs cli/src`: 0 hits) | REQ-003, REQ-004; glossary Business rules; DOM-002 |
| **Knowledge index** | The generated graph of process memory under `.harness/knowledge/` (nodes for Requirements, ACs, spec sections, Features, files, slices, sessions, logs, and their edges; text chunks in `chunks.jsonl`), built by `asdd knowledge sync`; stale when `asdd knowledge sync --check` fails (KNO-07) | nodes with Knowledge-index node ids; chunks | read by the Context pack, the Slice bundle, and the context-references validator; never written by a Pipeline agent at boot | REQ-002, REQ-003, REQ-004; requirements Definitions; glossary Core entities |
| **Usage span** | A **sub-type of Span**, not a separate entity: a Span whose `attributes.usage` holds the token usage of one Run on a Usage-exposing host | `kind:"hook"`, `attributes.usage` (per-model token counts), `slice_id`/`phase` (Run attribution, else null); never a transcript path, prompt text, or absolute path | is a Span; reports one Run (the usage of a main session excludes its sub-agent runs); read by `asdd status --metrics` (`metrics.cost.by_phase`). Current: Verify-on-Stop adds `attributes.usage` on a Claude `Stop` only (`cli/src/harness/verify-on-stop.mjs:97-106`; `cli/src/harness/cost-lib.mjs:24` `USAGE_RUNTIMES = ['claude']`); attribution today is the generic TEL-6 rule (`cli/src/harness/telemetry-lib.mjs:295`). Sub-agent Usage spans and Run attribution are required by REQ-005, not implemented | REQ-005, REQ-006; glossary Core entities (Span); DOM-002 |

### Value objects

- **Profile mode**: `slice` (the 11 profiles `asdd-{discovery,lite,spec,validation,domain,design,task-planning,
  implementation,qa,refactor,knowledge}-agent.md`; writes Sessions and `context_refs`) · `query` (`asdd-shaping-agent.md`,
  `asdd-spike-researcher.md`; no Slice, no Session, no `context_refs`). Source: requirements Definitions; REQ-003 AC3.
- **Knowledge-index node id**: a string with prefix `req:`, `ac:`, `spec:`, `feature:`, or `file:` (form:
  `cli/steering/knowledge.md` "Node ids"). It **resolves** when the Knowledge index holds a node with that id. Chunk ids
  (`chunk:`), symbol ids (`sym:`), and `slice:`, `session:`, `log:` ids are not citable. Source: requirements
  Definitions; REQ-003 AC2; REQ-004 AC2.
- **Boot read classes** (the reads a Boot step sorts): **Reference read** (whole-file reads of
  `.harness/steering/structure.md`, `.harness/steering/product.md`, `.harness/state/registry.json`,
  `docs/architecture/domain-model.md` read as reference, `.harness/specs/<other-slice-id>/**`; replaced) · **Phase
  input** (the files under `.harness/specs/<slice-id>/` the profile's Inputs table names; kept) · **Write target** (a
  non-code file the profile's Operational Boundary lets it write; kept) · **Gate input** (`domain-model.md` read in full
  by the Spec, Validation, and Design agents; kept). Source: requirements Definitions; REQ-001 AC3-AC4; TL Q-V4.
  **Kept read** is the defined complement of the replaced reads: Phase input, Write target, Gate input, and unchanged
  reads such as `AGENTS.md`. A further outcome, **Out-of-scope steering**, is added by `context-pack-boot-scope`
  (section Context pack boot scope): neither replaced nor kept.
- **Degraded pack**: a Context pack whose text output has a line starting `degraded:`
  (`cli/src/harness/context-pack.mjs:832`) or whose `--json` output has a non-empty `degraded` array. Source:
  requirements Definitions; REQ-001 AC5.
- **Usage-exposing host**: a Runtime hook host whose hook payload gives the kit token usage; Claude Code only
  (`cli/src/harness/cost-lib.mjs:24`). Cursor and Devin are not. Source: requirements Definitions; REQ-005 AC5.
- **Run**: a main session (keyed by runtime session id) or a sub-agent run (keyed by its agent id) of a Runtime hook
  host. **Slice-bound run**: a Run whose own tool calls appended at least one Session file of exactly one Slice; a
  sub-agent's append counts for that sub-agent run only, not its parent. Source: requirements Definitions; PO Q-S2;
  validation AMB-004.
- **Run attribution**: the rule REQ-005 sets for Usage spans: a Usage span emitted at or after its Run's first
  Session-file append carries that Slice's `slice_id` and `phase` (also while more than one Slice is `in_progress`);
  one emitted before it may carry null; an undeterminable Slice gives null, never a guess. The signal that determines
  the Slice is a Design decision (glossary Q4 a; CON-002, CON-004 open for Design). Source: REQ-005 AC1-AC3; TL Q-V8.
- **Cutover date**: an ISO-8601 timestamp in `.harness/config/project.json` next to the context-references
  validator severity (`info` · `warn` · `fail`, default `warn`); key names are a Design decision. Source: REQ-004;
  capability BEH-04 (Q3).

### Invariants

- **CPA-1 Ids only.** `context_refs` holds Knowledge-index node ids and nothing else: no chunk ids, no `sym:` ids, no
  excerpts or file content. Source: REQ-003 AC2.
- **CPA-2 No past session is edited.** The context-references validator only reports; Sessions of a Closed slice
  (`DONE`, `PARKED`, `ABANDONED`; SP-003) and Sessions with a `timestamp` before the Cutover date are exempt, and with
  no Cutover date set it reports no per-session finding. Source: REQ-004 AC6-AC7; MAN-09.
- **CPA-3 Usage capture is fail-open.** A failed attribution or usage capture never changes the hook's exit code (0)
  or payload; the span is written without `attributes.usage` or with null `slice_id`/`phase`. Extends TEL-4. Source:
  REQ-005 AC6.
- **CPA-4 Measurement is reported, not gated.** `metrics.cost.by_phase` and the pre-adoption snapshot are reported in
  `measurement.md` and never decide a gate; REQ-006 gates only on no regression (after sum ≤ before sum). Scope: the
  adoption method only; the boot-scope method gates on a reduction (CPA-5). Source: REQ-006 AC2, AC4; PO Q-V6.

### State ownership (binding: `domain-layer.project.md`)

| Concept | State classification | Port / owner | Projection exists in code (2026-11-29) |
|---|---|---|---|
| `context_refs` | durable, append-only slice state (part of a Session file) | `.harness/state/slices/<slice-id>/sessions/*.json` | no — gap for Design / Task Planning (Session writer, `asdd check` validator) |
| Usage span | durable, append-only, gitignored observation data (not slice state) | `.harness/state/telemetry/spans.jsonl`, contract `telemetry.schema.json` 1.0 | partial — main-session `Stop` on Claude (`verify-on-stop.mjs:97-106`); sub-agent runs and Run attribution missing |
| Cutover date, validator severity | durable, project-owned configuration | `.harness/config/project.json` | no — key names for Design |
| Boot step, Profile mode, Boot read classes | guidance (process text, not runtime state) | the 13 agent profiles (Guidance documents) | no — profile text for Implementation (REQ-001) |
| Run, Slice-bound run, Run attribution, Degraded pack | derived, transient (computed per call) | none persisted | Degraded pack yes (`context-pack.mjs:832`); others no |

### Terms to avoid

- **"Agent" alone for a Pipeline agent** where the Runtime hook host or a sub-agent run is also in play: say
  **Pipeline agent** for the profile-driven actor, **Run** for the runtime unit whose usage is counted.
- **"Usage span" for every Verify-on-Stop span**: a `hook` span without `attributes.usage` (a non-usage-exposing host,
  or a dropped capture) is a Span, not a Usage span.
- **"Context refs" for Pack items**: `context_refs` is what a Session cites; a Pack item is what a Context pack lists.
  `sym:` Pack items are never `context_refs` entries.

## Context pack boot scope (added by `context-pack-boot-scope`, Domain phase)

> **Author:** asdd-domain-agent · **Model/Tool:** claude-opus-5-5 · 2026-12-04. Bounded contexts: **Process (shipped)**
> for Out-of-scope steering and the Boot step amendment; **Distribution (kit-only)** for Kit verification threshold.
> Source: `.harness/specs/context-pack-boot-scope/requirements.md` 1.0.1 (READY; Definitions, REQ-001, REQ-002,
> REQ-005), validation report 2.0.0 DOM-001…DOM-003 (accepted by PO/TL as Q-V4). Behavior only the requirements state
> is "required by REQ-n" and not implemented as of 2026-12-04.

| Term | Definition | Key attributes | Relationships | Source |
|---|---|---|---|---|
| **Tag-scoped steering set** | The steering files a whole-dir profile loads: its row in requirements Appendix A, the union of (a) the `inclusion: always` files of the `AGENTS.md` INIT kernel, (b) the `inclusion: auto` files tagged with the profile's Phase, (c) the steering files the profile names, minus the Reference reads its Boot step replaces | profile, Phase, row (changes only by a spec amendment) | a Kept read set of a Pipeline agent; computed from Guidance document `inclusion` and tags. Required by REQ-001 | REQ-001; requirements Definitions |
| **Out-of-scope steering** | A Boot read outcome: a `.harness/steering/*.md` file outside the profile's Tag-scoped steering set. Read neither at boot nor on fallback (`AGENTS.md` INIT step 4). Not a Reference read (that list is closed) and not a Kept read | profile, file path | complement of the Tag-scoped steering set within `.harness/steering/`; excluded from the after set of the boot-scope method | REQ-001, REQ-005 AC2; DOM-001 |
| **Kit verification threshold** | A numeric cutoff in kit-only code or tests (Distribution), never in a shipped Guidance document; it cites its PO/TL decision. Cases: the always-loaded byte cap `size < 36627` (`cli/test/guidance.test.mjs:116`), the adoption gate `after_sum <= before_sum` (`cli/src/harness/measure-boot-context.mjs:749`), and the boot-scope gate `(before − after) / before ≥ 0.25` unrounded (PO Q-V3; required by REQ-005 AC5) | value, cited decision, kit-only location (a method constant, a kit test, or a kit Binding slot such as `quality-gates.project.md`; Design chooses) | not a Gate rule; outside the `checkCutoffs` scan, which covers shipped prompts and skills (`cli/src/kit/guidance.mjs:97`) | REQ-005 AC5, AC6; DOM-002 |

Knowledge agent reclassification (reverses `context-pack-adoption` requirements 1.3.2 Appendix A rule 10, PO/TL F-01
option a): `registry.json` and other slices' `design.md` move from Phase input to Reference read for the Knowledge
agent; a design read on demand (a Pack item id `spec:<other-slice-id>:design` or `…:design#…`) stays outside the
measured boot set. Rule 10 keeps describing the adoption method and its report. Required by REQ-002.

Invariants:
- **CPA-5 Boot-scope reduction is gated, per-pair increases are reported.** The boot-scope method gates only on the
  total reduction (Kit verification threshold ≥ 0.25, unrounded); a pair whose after exceeds its before is listed and
  never changes the exit code (PO Q5). Pairs with CPA-4, which stays the adoption method's rule. Source: REQ-005 AC4-AC6.
- **CPB-1 One budget per pack.** Each Context pack of a Boot step is bounded at ≤ 8,000 estimated tokens on its own; a
  phase with two packs is not held to 8,000 in total. Source: REQ-002; capability NFR; DOM-003.

State ownership (binding: `domain-layer.project.md`): Tag-scoped steering set, Out-of-scope steering — guidance
(profile text and requirements Appendix A; projection: no, profile text for Implementation, REQ-001). Kit verification
threshold — kit-only configuration (projection: yes for `36627` and `after <= before`; no for 0.25, REQ-005).

Terms to avoid:
- **"Gate rule" for a kit-only cutoff**: say Kit verification threshold; a Gate rule lives in `quality-gates.md`.
- **"8,000 per phase"**: the budget is per pack.

## Context pack query hygiene (added by `context-pack-query-hygiene`, Domain phase)

> **Author:** asdd-domain-agent · **Model/Tool:** claude-opus-5-5 · 2026-12-05 (session 010; restored 2026-12-05 after a
> merge dropped the uncommitted section). Bounded contexts: **Process (shipped)** for Report item, Knowledge query pack,
> Cut order, Fit rule, Print order; **Distribution (kit-only)** for Measurement report, Measurement method, Pack drift.
> Source: `.harness/specs/context-pack-query-hygiene/requirements.md` 1.0.1 (READY; Definitions, REQ-001…REQ-005),
> `.harness/specs/context-pack/requirements.md` 1.5.1 (Definitions "Generated report item", "Cut order"; REQ-008
> AC1, AC6), `glossary.md` (Discovery and Spec additions), validation report 2.0.0 DOM-001, DOM-002. Current behavior is
> cited at its code path (working tree, 2026-12-05); behavior only the requirements state is "required by REQ-n".

| Term | Definition | Key attributes | Relationships | Source |
|---|---|---|---|---|
| **Report item** | A `spec:` Pack item whose Knowledge index chunk doc type is a Report doc type. Every other `spec:` Pack item is a specification item. A derived classification of a Pack item, never printed. The spec texts call it "Generated report item" (accepted alias until the next Spec edit; DOM-002) | doc type (the indexed file name without `.md`, `cli/src/harness/knowledge-lib.mjs:168`) | a Pack item; stays in the Knowledge index (REQ-002 AC3); ranked by Cut order in query mode | `context-pack` 1.5.1 Definitions; REQ-002; DOM-002 |
| **Knowledge query pack** | The Context pack printed by `asdd context "design decision ADR <slice-id>" --budget 8000` (query mode), the Knowledge agent's Boot step pack | slice id in the query, budget 8,000 | a Context pack in query mode; read by the Knowledge agent; one per Baseline slice in REQ-001 AC2 / REQ-002 AC2 | requirements Definitions; `context-pack-boot-scope` REQ-002 |
| **Measurement report** | The written result of one Measurement method: `.harness/specs/context-pack-adoption/measurement.md` (adoption method) or `.harness/specs/context-pack-boot-scope/measurement.md` (boot-scope method), unchanged from HEAD 4bced8e | Recorded commit, Pinned table, Pack lines, per-pair values, totals | read by `asdd kit measure-boot --check`, never written by it (REQ-003 AC7); official figures 6.28% / 31.23% (CPQ-4) | requirements Definitions; REQ-003, REQ-004 |
| **Recorded commit** | The commit named in a Measurement report's `- Commit:` line (adoption `2d7484b`, boot-scope `9f03a04`) | commit sha | part of a Measurement report; `--check` resolves Set globs against the files tracked at it (required by REQ-003 AC1) | requirements Definitions; REQ-003 AC1 |
| **Pinned table** | The Measurement report section `## Pinned (not tracked at the measured commit)` (written at `cli/src/harness/measure-boot-context.mjs:817`) | paths (and their recorded bytes) | part of a Measurement report; its paths join the Recorded commit's tracked files for `--check` | requirements Definitions; REQ-003 AC1 |
| **Pack line** | A line of the Measurement report section `## Per-pair file lists` of the form `` - `asdd context <arg> --budget 8000 (stdout)` <tokens> ``; `<tokens>` is the recorded size of that Pack output | pack arg, estimated tokens | part of a Measurement report; the only source of pack sizes for `--check` totals, gate, and match (required by REQ-003 AC2); a missing one fails closed (REQ-003 AC4) | requirements Definitions; REQ-003 AC2, AC4 |
| **Pack output** | The stdout of one `asdd context` run (per slice or per query) counted in a measurement | pack arg, estimated tokens | recorded as a Pack line; run live only for Pack drift | glossary (Discovery) |
| **Set glob** | A glob or directory entry of a measured read set (for example `.harness/specs/*/design.md`), resolved to files | pattern | part of a Measurement method's read sets; resolved against the working tree today (`measure-boot-context.mjs:310-336`), against the Recorded commit plus the Pinned table under `--check` (required by REQ-003 AC1) | requirements Definitions; REQ-003 AC1 |

### Value objects

- **Report doc type**: one of `measurement`, `spec-coverage-report`, `spec-validation-report`, `code-review-report`
  (PO Q2). Any other doc type (for example `anti-patterns`, `glossary`, `lessons`, `intent`, `capability`,
  `requirements`, `design`, `tasks`) is not a Report doc type. Source: `context-pack` 1.5.1 Definitions.
- **Cut order (mode-dependent)**: slice mode — Contrast verdict in verdict order, then lexical score descending, then
  id ascending by UTF-16 code units (the 1.4.0 order; current `compareItems`, `cli/src/harness/context-pack.mjs:758-760`,
  mode-blind). Query mode — verdict first, then every specification item before every Report item of the same
  verdict, then score descending, then id (required by `context-pack` REQ-008 AC6; REQ-002 AC1, AC4). A Report item of
  an earlier verdict stays before a specification item of a later verdict.
- **Fit rule**: visit every Pack item once in Cut order; keep it when the complete output of the items kept so far plus
  that item, with every other item dropped (size and dropped summary included), is within the budget; otherwise drop
  it and go on, so a later item that fits is kept after an earlier one that did not (required by `context-pack`
  REQ-008 AC1 1.5.0, PO Q1 option d3). Replaces the longest prefix (current `fitBudget`,
  `cli/src/harness/context-pack.mjs:962`, `best` = largest k at :985-986). The `over budget` case (REQ-008 AC4) is
  unchanged.
- **Print order**: kept Pack items in the Cut order of the run's mode; each item's parent ids with the parents that
  are Pack items first in that same Cut order (in query mode Report items last within a verdict), then the other
  parent ids by id ascending in UTF-16 code units (required by `context-pack` REQ-008 AC6 1.5.1). Current:
  `renderUnsized` `context-pack.mjs:849-851` and `sortedParents` `:784-791` sort with the mode-blind `compareItems`.
- **Measurement method**: the adoption method (gate: after sum ≤ before sum, CPA-4) or the boot-scope method (gate:
  unrounded reduction ≥ 0.25, CPA-5); each writes one Measurement report and has its own set of distinct packs.
  Current `--check` measures at the recorded commit with the Pinned bytes but runs packs live
  (`defaultContextRunner`, `measure-boot-context.mjs:614`; `checkMeasurement` `:929`).
- **Pack drift**: the sum over a Measurement method's distinct packs of (live estimated tokens − Pack line tokens),
  printed as a signed integer of estimated tokens, or as unavailable with the failed pack named when a live run exits
  non-zero (line wording: Design). Information only (CPQ-1). Source: requirements Definitions; REQ-005.

### Invariants

- **CPQ-1 Pack drift never decides.** The Pack drift line never changes the gate, the match, or the exit status of
  `--check`; those are decided from the Measurement report before drift is computed. Source: REQ-005 AC2, AC3.
- **CPQ-2 `--check` reproduces from the report and writes nothing.** With a Recorded commit, `--check` takes read sets
  from the Recorded commit's tracked files plus the Pinned table and pack sizes from Pack lines; it runs no
  `asdd context` for totals, gate, or match, and writes no file. Source: REQ-003 AC1, AC2, AC7.
- **CPQ-3 Reorder, not remove.** Report items are ranked later in query mode, never removed from a Context pack's
  candidates or from the Knowledge index (chunk counts per Report doc type unchanged). Source: REQ-002 AC1, AC3.
- **CPQ-4 Official figures are fixed.** 6.28% (adoption) and 31.23% (boot-scope) stay the official figures; a
  re-measurement goes to a scratch path outside `.harness/specs/` and is stated as non-official; neither
  `measurement.md` is rewritten. Source: REQ-003 AC5, AC7; REQ-004 AC3; PO Q5.

### State ownership (binding: `domain-layer.project.md`)

| Concept | State classification | Port / owner | Projection exists in code (2026-12-05) |
|---|---|---|---|
| Report item, Report doc type | derived, transient (in-memory classification of a `spec:` item, never printed) | `asdd context` (`context-pack.mjs`); doc type from the Knowledge index | no — gap for Design / Task Planning (REQ-002) |
| Cut order, Fit rule, Print order | derived, transient (stdout only) | `asdd context` | partial — mode-blind `compareItems` :758-760 and longest-prefix `fitBudget` :962; mode-dependent order and Fit rule missing (REQ-001, REQ-002) |
| Knowledge query pack | derived, transient (stdout only) | `asdd context` (query mode) | yes (query mode exists); its budget fill is REQ-001 |
| Measurement report (Recorded commit, Pinned table, Pack lines) | durable, versioned kit documentation (tracked Markdown) | `.harness/specs/context-pack-{adoption,boot-scope}/measurement.md` | partial — Recorded commit and Pinned table parsed (`parseReport` `measure-boot-context.mjs:881`); Pack lines not parsed (REQ-003 AC2) |
| Pack drift | derived, transient (stdout / `--json` only) | `asdd kit measure-boot --check` | no — REQ-005 |

### Terms to avoid

- **"Generated report (item)"**: say **Report item** (and Report doc type). "Generated" collides with the `generated`
  state classification (Knowledge index, Codegraph index). The alias stays in `context-pack` requirements 1.5.1 and
  this slice's requirements 1.0.1 until the next Spec edit (DOM-002).
- **"Query pack" alone for the Knowledge agent's pack**: say **Knowledge query pack** when the `design decision ADR
  <slice-id>` query is meant; a query-mode Context pack is any `asdd context "<query>"` output.
- **"Longest prefix"** for how a Context pack is cut: say **Fit rule** (since `context-pack` 1.5.0).
- **"crowded"** without a size: state the Knowledge query pack size in estimated tokens.

## MCP user install (added by `mcp-user-install`, Domain phase)

> **Author:** asdd-domain-agent (coordinator session, inline) · **Model/Tool:** claude-opus-5-5 · 2026-12-08. Bounded
> context: **Kit distribution (shipped)**. Source: `.harness/specs/mcp-user-install/requirements.md` 1.2.0 Definitions
> (validation DOM-001).

| Term | Definition | Key attributes | Relationships |
|---|---|---|---|
| **MCP bundle** | The self-contained build of one kit server (`spec-drift`, `knowledge`, `qa-studio`) in `cli/mcp/dist/<server>/`: launcher, code with every npm dependency inlined, views and assets | server name, kit version, size | built by `cli/src/kit/mcp-bundle.mjs`; shipped in the npm package; copied to the Install folder. Not a **Slice bundle** (knowledge output) |
| **Install folder** | `~/.asdd/mcp/<kit version>/`: the user's copy of the MCP bundles the clients launch | kit version | written by `asdd mcp install`; removed when no Client entry references it |
| **Client** | An MCP host registered at user level: `claude-desktop`, `claude-code`, `cursor` | user config file | holds Client entries |
| **Kit entry** | A Client's `mcpServers.<server>` entry whose first argument lies inside `~/.asdd/mcp/` | command (absolute Node ≥ 24.22.1), args, optional env pin | the only entries `asdd mcp` changes or removes |

Invariants: a project's MCP projection stays empty (no Kit entry is ever written into a project); a non-kit entry is
never replaced without `--force`; an `env` pin in a Kit entry survives reinstalls. State ownership: Install folder and
Kit entries — user machine, outside any repository; MCP bundles — generated, gitignored.

### Terms to avoid
- **"Bundle"** alone: say **MCP bundle** (server build) or **Slice bundle** (`asdd knowledge slice` output).
