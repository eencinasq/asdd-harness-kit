# Spec Validation Report: qa-studio

**Author:** asdd-validation-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent)

| Field | Value |
|---|---|
| Report version | 1.1 (re-validation, `QG-VAL-05`). Report 1.0 is kept below as history. |
| Date | 2026-11-26 |
| Requirements validated | `requirements.md` spec version **1.2.1**, status READY. REQ-001…REQ-008 MUST, REQ-009 SHOULD, REQ-010 COULD. ID 011 is retired. Report 1.0 validated 1.1.0. |
| Slice | `qa-studio` (mode `full`). The spec gate is PASS (`asdd-spec`, sessions `sess-qa-studio-009` and `-011`, confidence 0.91), so `QG-DEC-09` holds. |
| Decision records checked | `sess-qa-studio-008` (Tech Lead/PO validation decisions, correction of 006's timestamp, accepted Design deferrals) and `sess-qa-studio-010` (OI-7). Both are human checkpoints (`human: eencinas`). |
| Gate decision | **PASSED** (gate PASS, `QG-VAL-04`) |
| Risk assessment | MEDIUM. Both HIGH findings of report 1.0 are resolved in the spec. The remaining risk is the P0 spike: whether host-side generator writes can be held until acceptance (OI-5, REQ-003 c4); the PO decides if they cannot. The Domain phase is still required. |
| Validation confidence score | 0.88 |
| Uncertainty factors | (1) How Playwright Test Agents and Playwright MCP behave per mandatory host is external and not verifiable in this repo; OI-5 carries it. (2) The host-side environment allowlist (REQ-003 c13, REQ-004 c16) is advisory; only REQ-003 c8 enforces it, on the produced test (RSK-004). (3) REQ↔capability traceability was checked by reading the documents, because `asdd knowledge trace` returns no graph node for `qa-studio` REQs. |
| Auto-approval eligible | No. The Domain phase is required (`QG-DMN-02`, DOM-001). |
| Findings (1.1) | BLOCKING 0 · HIGH 0 · MEDIUM 2 (AMB-009 new, DOM-001 carried) · LOW 7 (DOM-002 carried, 6 new) |

## Gate Decision

**PASSED** (`QG-VAL-04`). No BLOCKING or HIGH finding remains in spec 1.2.1, and the validation confidence is 0.88, at
least 0.75.

`QG-VAL-05` holds. Report 1.0 had no BLOCKING finding. Each of its HIGH findings (CON-001, ACT-001) is resolved in the
spec, and each MEDIUM and LOW finding is resolved, decided by the Tech Lead/PO, or routed to the Domain phase (table
below).

- **Next phase:** `asdd-domain-agent` is **required**. Seven entities and their value objects are still absent from
  `docs/architecture/domain-model.md` (DOM-001, DOM-002), so `QG-DMN-02` blocks until they are added.
- **The open MEDIUM finding AMB-009 goes into Design with the slice.** The spec agent can fold its answer into
  1.2.x at any time before Task Planning; it does not block the Domain phase.
- **No Tech Lead override is needed** for this gate.

## Re-validation of spec 1.2.1

Checks run on the working tree at HEAD `59e584d`:
- `asdd drift --slice qa-studio --requirements` now lists only REQ-001…REQ-008 as MUST (DRIFT-03, expected before
  features exist). REQ-009 and REQ-010 are no longer reported, so TRC-002 is verified fixed against
  `cli/src/harness/drift-lib.mjs:262-264`.
- The intent's Mapped files carry the block "Widened 2026-11-26 by PO decision (validation CON-003)" for
  `.agents/mcp/mcp.json` and its generated runtime files.
- `capability.md` B-03, B-06, NFR Security (data classification) and N-02 (`spec-drift.mjs:10`) match
  `sess-qa-studio-008` and `-010`.
- Session timestamps: 008…011 run from 01:56Z to 02:02Z, which is consistent with the real clock (02:03Z at the start
  of this run). Session 009 records that sessions 004 and 005 carry future timestamps; both are left unchanged
  because sessions are append-only, and `asdd sync` orders by file name.

### Resolution of the 1.0 findings

| 1.0 ID | Sev | Status | Evidence in spec 1.2.1 |
|---|---|---|---|
| CON-001 | HIGH | **Resolved** | REQ-003 c1 and REQ-004 c12 make the MCP host agent run Playwright Test Agents. c11 and REQ-004 c8 stay on the server. c13 passes the environment allowlist, and c14 refuses generation or healing when it is empty (the check now precedes generation). Host-side writes before acceptance stay a P0 spike (OI-5), with the PO named for the fallback. |
| ACT-001 | HIGH | **Resolved** | REQ-008 c2 applies only when no store folder exists. c6 protects case files and set config values. c7 covers the case where no framework is detected. |
| AMB-001 | MED | Resolved (floor) | REQ-004 c15. The full rule is an accepted Design deferral (OI-2), folded in before Task Planning. |
| AMB-002 | MED | Resolved | REQ-008 c1 split; the convention set is c5 (accepted Design deferral; see TRC-005). |
| AMB-003 | MED | Resolved (PO: no cache in `qa/`) | §Conventions "Results locations"; REQ-005 c1, c2, c10. |
| AMB-004 | MED | Resolved | REQ-006 c1 is universal. |
| AMB-005 | MED | Resolved | REQ-009 c1 is slice-qualified and a single safe path segment. |
| AMB-006 | MED | Resolved | REQ-002 c8 (ask the engineer) and c9 (safe path segment, SEC-09). |
| AMB-007 | LOW | Resolved | REQ-001 Open. |
| CON-002 | MED | Resolved | REQ-004 c14: the flag does not change `status`. REQ-005 c9: an unlisted field does not exclude a case. |
| CON-003 | MED | Resolved (PO widened Mapped files) | REQ-007 Description, c7, c8; intent Mapped files. |
| NFR-001 | MED | Resolved (PO classification) | REQ-006 c8; REQ-004 c3 and c16 refer to it. |
| NFR-002 | MED | **Partly resolved** | §Conventions names the host model as producer of judgements and fixes where the budget is measured; REQ-001 c6 and REQ-002 c10 validate what the host submits. Bruno generation is not covered: see AMB-009. |
| NFR-003 | LOW | Resolved | REQ-007 Open. |
| TRC-001 | MED | Resolved | REQ-008 c8. |
| TRC-002 | MED | Resolved (drift-verified) | Headings carry `(SHOULD)` and `(COULD)`. |
| TRC-003 | LOW | Resolved | Header and §Deferred cite `sess-qa-studio-006` and `-008`. |
| TRC-004 | LOW | Resolved | REQ-010 Open. |
| RSK-001 | MED | Resolved (PO) | REQ-006 c7. See CON-004 for the c3 wording. |
| RSK-002 | MED | Resolved (PO) | REQ-003 tool entry, c12 (generation brief); REQ-004 c16 (healing brief, OI-7); REQ-006 c5 ("perform"; an error result does not count). |
| RSK-003 | MED | Resolved (Tech Lead ruling) | `sess-qa-studio-008`: AP-7 counts capability behaviors (8), no split. The Learning-gate proposal is not filed yet (GOV-002). |
| GOV-001 | MED | Resolved | `sess-qa-studio-008` corrects 006's timestamp and lists the accepted Design deferrals. |
| ACT-002 | LOW | Resolved | REQ-004 c13, c14. |
| EARS-001 | LOW | Resolved | REQ-002 c2. |
| DOM-001 | MED | **Open, Domain phase** | Header counts 7 entities; `domain-model.md` still has no QA Studio context. |
| DOM-002 | LOW | **Open, Domain phase** | Value objects (now also Generation brief, Healing brief, Results location), actor and terms are not modeled. |

### Ruling on the eight Design deferrals (re-checked)

All eight are now accepted Design deferrals in `sess-qa-studio-008`, and each of the three that lacked a minimum rule
in 1.1.0 now has one: flaky flag and case states (REQ-004 c14, REQ-005 c9), requirement-reference source
(REQ-002 c8, c9), PII (REQ-006 c8). The `init`-on-existing-`qa/` safety rule is now a criterion (REQ-008 c6), with
only the reporting behavior left to Design. Each deferral is correctly `PENDING_DEFINITION`.

### New findings on spec 1.2.1

#### AMB-009 — MEDIUM — REQ-003 c2 and REQ-004 c12 (API): who produces the Bruno request
- **Evidence:** REQ-003 c2: "QA Studio shall produce a Bruno request whose `meta` block carries `tags: [TC-NNN]`".
  REQ-004 c12: "for an API test, as a regenerated `.bru` file". §Conventions: "The QA Studio server calls no model of
  its own", and the listed host-model outputs are judgements only (verdicts, rewrites, proposed cases, group labels).
  Case `steps` and `expected` are free text (REQ-002 c4).
- **Problem:** turning free-text steps into a Bruno request needs either a model or a structured case format. The
  spec says neither, so the server's role for API automation is open, and Design could build a server-side generator
  that the conventions rule out.
- **Correction (spec agent):** add "automated test content (Bruno requests and regenerated `.bru` files)" to the
  host-model outputs in §Conventions, with QA Studio validating it under REQ-003 c3, c8 and c10 before presenting the
  reviewable change. Alternatively, state that QA Studio generates `.bru` deterministically from case fields, and say
  which fields. Design may choose; the spec must say which.

#### CON-004 — LOW — REQ-006 c3 versus c7
- **Evidence:** c3 (unconditional): "QA Studio shall serve the … views on a loopback address through a built-in host
  bridge". c7: "Where `serve` has no built-in host bridge …, QA Studio shall serve the text summaries … as plain HTML".
- **Problem:** if the spike finds the bridge infeasible, c7 applies but c3, read literally, still fails as a MUST
  criterion at QA.
- **Correction (spec agent):** open c3 with "Where `serve` has a built-in host bridge, …".

#### AMB-010 — LOW — REQ-007 c8 applies to every entry
- **Evidence:** c8: "Where a `qa-studio` server entry sets no project-root environment variable, QA Studio shall
  operate on the kit checkout."
- **Problem:** this applies to a user-level registration that forgets the variable as well. QA Studio would then
  silently write `qa/` and case files into the kit checkout.
- **Correction (Design):** have every tool result and the CLI name the project root they operate on, or refuse
  writes when the root is the kit checkout and the entry is user-level. The spec agent adds the chosen rule.

#### RSK-004 — LOW — the host-side environment allowlist is advisory
- **Evidence:** REQ-003 c13 "shall state that the agent may open only hosts in it"; c12 and REQ-004 c16 pass it in
  briefs. Only REQ-003 c8 enforces it, on the produced test. REQ-008 c8 records every detected host (any `baseURL`)
  as the allowlist.
- **Problem:** the host agent's browser may still open other hosts during generation or healing, and an
  auto-recorded allowlist may contain a host the team never meant to test against.
- **Correction (Design):** in the host configuration QA Studio documents (and in REQ-010's output), restrict the
  Playwright MCP browser to the allowlisted origins where Playwright MCP supports that (to confirm in the P0 spike).
  In `init`'s report, mark the recorded hosts as needing the engineer's review.

#### TRC-005 — LOW — REQ-008 c5 has no fold-in obligation
- **Evidence:** OI-2 (grouping) requires that "the spec folds it into REQ-004 before Task Planning". OI-4 (the
  convention set, REQ-008 c5) has no such clause, and c5 cannot be tested until the set exists.
- **Correction (spec agent and Design):** give OI-4's convention set the same obligation: Design names the set as a
  testable list, and the spec folds it into c5 before Task Planning freezes `tasks.md`.

#### GOV-002 — LOW — the AP-7 Learning-gate proposal is not filed
- **Evidence:** `sess-qa-studio-008`: "file a Learning-gate proposal to clarify the skill wording". No proposal on AP-7
  exists under `docs/knowledge-base/steering-proposals/`.
- **Correction (Tech Lead):** file it (for example with `asdd learn --propose`), so the ruling is not repeated slice by
  slice.

#### RSK-005 — LOW — OI-5 residual on REQ-003 c4
- **Evidence:** REQ-003 Open: "whether a host-side generator's file writes can be held until acceptance (c4). If they
  cannot, c4 returns to the PO."
- **Assessment:** correctly recorded, with an owner and a trigger. The P0 spike settles it; the PO decides only if it
  fails. No spec change.

### Section 10 (1.1): Prior Finding Resolution Check

Report 1.0 had no BLOCKING finding, so `QG-VAL-05` cannot block. Both 1.0 HIGH findings are resolved (table above).
`docs/dissent-log.md` has no `qa-studio` entry.

### Section 11 (1.1): Agile Governance Recommendation

- **Governance model:** keep **RFC-ASYNC**. No open finding needs a new product decision now.
- **Routing:** Domain agent next (DOM-001, DOM-002). AMB-009, CON-004 and TRC-005 go to the spec agent as a 1.2.x
  touch-up before Task Planning. AMB-010 and RSK-004 are Design inputs. GOV-002 is the Tech Lead's. RSK-005 waits on
  the P0 spike.
- **SLA:** AMB-009 before the Design Readiness gate; the LOW items before Task Planning freezes `tasks.md`.

---

# History: report 1.0 (requirements 1.1.0, session `sess-qa-studio-007`)


| Field | Value |
|---|---|
| Report version | 1.0 (first validation of this slice) |
| Date | 2026-11-25 |
| Requirements validated | `requirements.md` spec version **1.1.0**, status READY. REQ-001…REQ-008 MUST, REQ-009 SHOULD, REQ-010 COULD. ID 011 is retired (N-03 deferred). |
| Slice | `qa-studio` (mode `full`). The spec gate is PASS (`asdd-spec`, session `sess-qa-studio-005`), so `QG-DEC-09` holds. |
| Gate decision | **PASSED_WITH_WARNINGS** (gate WARN, `QG-VAL-02`) |
| Risk assessment | MEDIUM-HIGH. No requirement is unconsumable. Two HIGH findings change the architecture: who runs Playwright Test Agents (CON-001), and the safety of `init` on an existing `qa/` (ACT-001). The P0 spike sits on a MUST path (RSK-001, RSK-002). |
| Validation confidence score | 0.82 |
| Uncertainty factors | (1) The behavior of Playwright Test Agents (the generator drives a browser and the healer runs tests) and per-host prompt and agent support are external facts. This repo does not verify them; the kit's own `playwright-e2e` pipeline confirms that its healer step "runs tests, auto-fixes failures" (`cli/modules/playwright-e2e/skills/playwright-e2e-testing/references/pipeline.md:24`). (2) The AP-7 "8 criteria" dimension can be read in more than one way (RSK-003). (3) `asdd knowledge trace` found no graph node for any `qa-studio` REQ. REQ↔capability traceability was checked by reading the documents (chunks exist in `asdd knowledge search`). |
| Auto-approval eligible | No. Two HIGH findings remain, the Domain phase is required (`QG-DMN-02`), and GOV-001 is open. |
| Findings | BLOCKING 0 · HIGH 2 · MEDIUM 17 · LOW 7 |

## 1.0 Gate Decision (superseded)

**PASSED_WITH_WARNINGS** (`QG-VAL-02`, gate WARN). No BLOCKING finding exists in any MUST requirement. Two HIGH findings
remain (CON-001, ACT-001), both in MUST requirements. The validation confidence is 0.82, at least 0.75, so `QG-VAL-03`
is not triggered. `QG-VAL-05` does not apply because no prior validation report exists.

- **Before Design starts**, one of these must happen:
  - **(a), recommended:** the spec agent issues 1.2.0 fixing CON-001 and ACT-001, and the MEDIUM findings it owns, and
    then this agent re-validates.
  - **(b):** a Tech Lead `override` session for phase `validation` accepts the two HIGH findings as Design inputs.
- **Next phase after that:** `asdd-domain-agent` is **required**. Seven entities and their value objects are absent
  from `docs/architecture/domain-model.md` (DOM-001, DOM-002), and `QG-DMN-02` blocks until they are added.
- **Deferrals to Design:** the coordinator asked whether each of the eight deferrals is correctly left
  `PENDING_DEFINITION`. The ruling table is below. Six are correctly deferred. Two are deferred correctly as to
  *format*, but each hides a missing *floor* that the spec can state now: the flaky flag (CON-002) and PII (NFR-001).

### Ruling on the eight deferrals

| # | Deferral | Where | Ruling | Finding |
|---|---|---|---|---|
| 1 | Grouping rule ("probable cause") | REQ-004 Open, OI-2 | **Correctly PENDING_DEFINITION.** It is a mechanism, the owner is Design, and it is held on the Design Readiness gate. But c1 is met by putting every result in its own group, so MH-04 is not yet testable. Design shall write the rule as a criterion, and the spec shall fold it in before Task Planning. | AMB-001 (MEDIUM) |
| 2 | REQ-008 conventions | REQ-008 c1, OI-4 | **Correctly PENDING_DEFINITION** as to the convention set. But c1 mixes a testable part (frameworks, locations) with an untestable one ("the conventions it detected") in a single MUST criterion. Split it. The *other* REQ-008 deferral, `init` when `qa/` already exists, is **not** a design detail: it is a missing safety floor. | AMB-002 (MEDIUM); ACT-001 (HIGH) |
| 3 | Verdict scale | REQ-001 Open, OI-3 | **Correctly PENDING_DEFINITION.** c1 and c2 hold for either scale. Design must also state which scale values trigger the c2 rewrite. | AMB-007 (LOW) |
| 4 | Case states and flaky flag format | REQ-002 Open, REQ-004 Open | **The format deferral is correct; a floor is missing.** Under a literal reading of REQ-005 c9 and REQ-002 c4, a case with a flaky flag (or with a status other than `approved`) leaves the coverage rows and the `check` counts. The spec must state now that the flag does not change `status` and does not fail c9. | CON-002 (MEDIUM) |
| 5 | Requirement-reference format | REQ-002 Open, OI-3 | **The format deferral is correct; the source is missing.** No criterion says where the reference comes from when the pasted acceptance criteria carry no ID. The reference becomes a folder name (untrusted input, SEC-09). The harness adapter collides across slices (AMB-005). | AMB-006 (MEDIUM) |
| 6 | Environment allowlist shape | REQ-003 Open, OI-4 | **Correctly PENDING_DEFINITION.** c8 holds for any shape. But no requirement fills the allowlist, although the capability says `init` detects it. | TRC-001 (MEDIUM) |
| 7 | PII in summaries | REQ-006 Open | **Only the mechanism may be deferred.** `security-rules.md` (Tier 1) already says never to paste raw PII into a prompt or tracker, and SEC-05 says not to log raw PII. Text summaries go into the host model's context, and c13 bug-report text is meant for a tracker. The floor is a criterion now, not a Design option. The PO confirms the data classification (a capability ASSUMPTION). | NFR-001 (MEDIUM) |
| 8 | Node/pnpm | requirements §NFR lines, capability Compatibility | **Correctly an ASSUMPTION for Design.** This was verified: `tools/spec-drift/package.json` `engines` `>=24.22.1`, `packageManager` `pnpm@12.12.1`, `.nvmrc` 24.22.2. The kit root `.nvmrc` is 22.23.3, so QA Studio's runtime differs from the kit CLI's. Design records this. | NFR-003 (LOW) |

## Summary

Spec 1.1.0 is well structured. All 10 REQs have EARS criteria, trace to B-01…B-08 and N-01/N-02, and state the
PO/Tech Lead decisions (Q-1…Q-10, OI-1) as observable behavior. The code citations hold in the working tree. The two
HIGH findings come from Playwright Test Agents and `init`. Playwright Test Agents execute code: they drive a browser and
run tests. That collides with "QA Studio runs no tests and starts no process" unless the spec says the MCP host runs
them. `init` has no safety floor for a `qa/` that already exists. Most MEDIUM findings are cheap spec clarifications.
The rest are Design inputs, Domain-phase work, and decisions for the PO or Tech Lead (RSK-001…RSK-003, GOV-001).

## Section 1: Ambiguity Detection

### AMB-001 — MEDIUM — REQ-004 (c1, Open; OI-2)
- **Evidence:** c1: "shall place each failed test result in exactly one failure group". Open: "the grouping rule
  ('probable cause') is `PENDING_DEFINITION` (Design) … c1 holds for any rule."
- **Problem:** the deferral itself is correct. But c1 also holds for the degenerate rule "one group per result", which
  does not deliver MH-04 ("group failures by probable cause"). Until Design states the rule, the MUST outcome has no
  test.
- **Correction:** (1) The spec adds a floor that holds for any rule, for example: "If two failed test results have
  the same error message and the same failing location, then QA Studio shall place them in the same failure group."
  (2) Design writes the rule as a testable criterion in `design.md` (owner Design, OI-2), and spec 1.x adds it to
  REQ-004 before Task Planning freezes `tasks.md`.

### AMB-002 — MEDIUM — REQ-008 c1
- **Evidence:** "QA Studio shall report each detected framework … with the test location it detected …, and the
  conventions it detected."
- **Problem:** this one MUST criterion holds a testable part and an untestable part (anti-pattern AP-4 F2). A test of
  c1 cannot pass or fail until the convention set exists.
- **Correction:** keep c1 for frameworks and test locations. Add c1b: "When the engineer runs `qa-studio init`,
  QA Studio shall report each convention of the set `PENDING_DEFINITION` (Design, OI-4) that it detected." Design
  names the set (for example, file naming, locator style, Bruno folder layout).

### AMB-003 — MEDIUM — REQ-005 c1, c2 (and B-05, Q-4)
- **Evidence:** c1: "the last test result QA Studio has read for each of those tests". Q-4: "`qa/` = cases + config
  only". c1 is also reachable as the CLI `qa-studio coverage`.
- **Problem:** nothing says where results that QA Studio "has read" persist. A fresh CLI process has read nothing, so
  under c2 every row shows "none". A cache in `qa/` would break Q-4. A cache elsewhere is an unmapped write. The
  coverage tool and the CLI can therefore disagree, which is the guarantee c5 makes for `check`.
- **Correction:** the spec states the source of "last result". One option: "the newest result for that test in the
  results locations recorded in the QA Studio project config, read at the time of the request." Another: a named
  cache outside `qa/`. If the answer needs a cache inside `qa/`, **the PO widens Q-4**.

### AMB-004 — MEDIUM — REQ-006 c1 versus the REQ-006 Description
- **Evidence:** Description: "Every QA Studio tool result carries a text summary." c1: "If the MCP host does not
  render MCP App views, then QA Studio shall put a text summary in each tool result."
- **Problem:** the Description is universal and the criterion is conditional. The conditional form also needs the
  server to know whether the host renders views. No criterion says how, and a wrong guess leaves a host with neither a
  view nor text.
- **Correction:** make c1 universal: "QA Studio shall put a text summary in each tool result …". That matches the
  Description, and it is safe whether or not the host renders views. It also matches the existing spec-drift pattern,
  which always returns `content[].text` (`tools/spec-drift/src/audit/audit.tools.ts:37-42`).

### AMB-005 — MEDIUM — REQ-009 c1 (SHOULD), REQ-002 c4
- **Evidence:** REQ-009 c1: "offer each `REQ-NNN` in `.harness/specs/*/requirements.md` as a requirement reference".
  REQ-002 c4: the folder is `qa/cases/<requirement-ref>/`.
- **Problem:** `REQ-NNN` is unique only within a slice. `REQ-001` exists in many slices; in this repo it is in
  `.harness/specs/telemetry-emitters/requirements.md` and `qa-studio/requirements.md`. Cases for different slices'
  `REQ-001` would share one folder and one reference.
- **Correction:** state in REQ-009 that a harness requirement reference is qualified by its slice, for example
  `<slice-id>/REQ-NNN` or `<slice-id>-REQ-NNN`, and keep the exact format for Design (OI-3).

### AMB-006 — MEDIUM — REQ-002 c1, c4 (requirement reference source)
- **Evidence:** c1: "Each case shall carry … the requirement reference it verifies", with input "a story's acceptance
  criteria as Markdown or plain text". Open: only the reference *format* is pending.
- **Problem:** plain-text acceptance criteria often carry no ID. No criterion says whether the engineer supplies the
  reference, QA Studio derives it, or the case is refused. The reference also becomes a path segment, which is
  untrusted input (SEC-09).
- **Correction:** add a criterion. Option one: "If the supplied text carries no requirement reference, then QA Studio
  shall ask the engineer for one before it proposes cases." Option two: "… shall derive one by the rule
  `PENDING_DEFINITION` (Design)." Add: "QA Studio shall reject a requirement reference that is not a single safe path
  segment" (SEC-09). The format stays with Design.

### AMB-007 — LOW — REQ-001 c2 (verdict scale)
- **Evidence:** c2 triggers on a verdict that "states that a criterion is not verifiable". The scale is pending.
- **Correction:** when Design fixes the scale, it also names which values trigger the c2 rewrite (for example
  `partially verifiable`).

## Section 2: Duplicate Requirements

No duplicates. The cross-references are deliberate:
- REQ-004 c9 reuses REQ-003 c4, c6 and c7.
- REQ-009 c2 restates REQ-007 c2.
- REQ-006 c6 generalizes REQ-002 c6, REQ-003 c10 and REQ-004 c11.

## Section 3: Missing Domain Model Definitions (route to the Domain phase)

### DOM-001 — MEDIUM — seven entities, not six
- **Evidence:** the requirements header (uncertainty factor 3) names six entities. REQ-002 and REQ-008 also list
  "Store folder" as an entity ("all new, flagged"), and `glossary.md` puts it under "Core domain entities".
  `docs/architecture/domain-model.md` has no "QA Studio" context (headings at lines 6, 25, 32, 36, 43).
- **Correction (Domain agent):** add the bounded context "QA Studio (kit tool)" (Q-8) with seven entities: Test case,
  Requirement reference, Automated test, Test result, Failure group, QA Studio project config, Store folder.
  Alternatively, rule that Store folder is a value object of the project config. Either way, record the count against
  AP-7 (at most 7 entities: 7 is at the limit). The spec agent updates the header count in 1.2.0.

### DOM-002 — LOW — value objects, actor and terms
- **Evidence:** these are flagged new and absent from the model:
  - Value objects: Testability verdict, Case link, Coverage row, Coverage gap, Reviewable change, Environment
    allowlist, Write allowlist, Test location, Flaky flag, `runId`.
  - Actor: MCP host.
  - Term: Orphan automated test.
- **Correction (Domain agent):** model them in the same context. Keep `Requirement` (harness) and Requirement
  reference (QA Studio) distinct, as the glossary §Conflicts rules.

## Section 4: Conflicting Requirements

### CON-001 — HIGH — REQ-003 c1, c4, c8, c11 and REQ-004 c8, c12 versus Q-5 (Playwright Test Agents execute code)
- **Evidence:**
  - REQ-003 c1: "QA Studio shall produce a Playwright test through Playwright Test Agents".
  - REQ-004 c12: fix-test produces a change "through the Playwright Test Agents healer".
  - REQ-003 c11: "QA Studio shall not start any process that runs a test or executes generated code".
  - REQ-004 c8: "QA Studio shall not run any test to produce or refresh a test result".
  - Q-5: the server never runs tests; the host agent or CI does.
  - The kit's own Playwright pipeline describes the healer step as "Runs tests, auto-fixes failures, re-runs until
    green" (`cli/modules/playwright-e2e/skills/playwright-e2e-testing/references/pipeline.md:24`).
- **Problem:** the generator drives a live browser and the healer runs tests. With QA Studio as the actor, c1 and c12
  cannot be met without breaking c11 and c8. There are two further consequences:
  - **c8 (environment allowlist):** it is checked only on the *produced* test. Generation itself has already
    navigated to whatever host the agent chose.
  - **c4 (no write before acceptance):** QA Studio cannot guarantee it if a host-side generator writes files directly
    (OI-5 already suspects this).
- **Correction (spec agent; no PO needed, because Q-5 already decides it):**
  - Attribute the agents to the MCP host. In c1 and c12, "the `qa-automate` prompt shall direct the MCP host agent to
    use Playwright Test Agents, and QA Studio shall present the result as a reviewable change". Keep c11 and c8 on
    QA Studio itself.
  - Add: "When QA Studio directs the host to generate or heal a web test, QA Studio shall pass the environment
    allowlist and shall state that only those hosts may be opened."
  - Keep OI-5 as the P0 spike check of whether generator writes can be held until acceptance. If they cannot, c4 needs
    a PO decision (accept a revert-on-reject flow, or drop the Test Agents route).
  - This affects RSK-002.

### CON-002 — MEDIUM — REQ-004 c14 versus REQ-005 c9 and REQ-002 c4 (flaky flag and coverage)
- **Evidence:**
  - REQ-004 c14 "sets a flaky flag in the test case file".
  - REQ-005 c9: "If a case file … does not match the case file fields of REQ-002 c4, then QA Studio shall … leave that
    file out of the coverage rows".
  - REQ-002 c4 lists ten fields, and `status` is `approved`.
  - Glossary "Flaky flag": "Q-2 lists no such field".
- **Problem:** if "match" means exactly these fields, a flagged case drops out of coverage and out of the `check`
  counts (REQ-005 c6). Design could also make the flag a `status` value; then REQ-003 c9 refuses to automate the case,
  and REQ-005 c1 drops it. The same applies to any status besides `proposed` and `approved`.
- **Correction (spec agent):**
  - REQ-005 c9 becomes "lacks a field listed in REQ-002 c4 or has an invalid value in one".
  - Add to REQ-004 c14: "The flaky flag shall not change the case's `status`."
  - The field name and value format stay with Design.

### CON-003 — MEDIUM — REQ-007 Description and c7 versus the kit checkout's `.agents/mcp/mcp.json`
- **Evidence:**
  - Description: "registered at host level, never in a project's `.agents/mcp/mcp.json`".
  - c7: "When the kit checkout's runtime MCP configs are generated from `cli/mcp/mcp.json`, they shall include a
    `qa-studio` server entry."
  - In the working tree, `.agents/mcp/mcp.json` is byte-identical to `cli/mcp/mcp.json` and holds `jev-gate`.
    `.mcp.json` is a symlink to it.
  - `cli/mcp/sync-runtime-mcp.cjs:10` reads `.agents/mcp/mcp.json`, not `cli/mcp/mcp.json`.
  - The intent's Mapped files name `cli/mcp/mcp.json` and "the files `sync-runtime-mcp.cjs` projects from it" but not
    `.agents/mcp/mcp.json` itself.
- **Problem:** after c7, the kit checkout's own `.agents/mcp/mcp.json` holds a `qa-studio` entry, as it holds
  `jev-gate` today. The Description, taken literally, forbids that, and AGENTS.md rule 8 keeps the implementer from
  editing an unmapped file. c7 also names the wrong source file. In addition, the kit-checkout entry runs with a
  relative path and no project-root variable, and nothing says which project it operates on.
- **Correction (spec agent):**
  - Scope the Description to "a target project's `.agents/mcp/mcp.json`", as c4 already does.
  - Restate c7's trigger as "when the kit checkout's `.agents/mcp/mcp.json` and its runtime projections are
    regenerated".
  - State that the kit-checkout entry operates on the kit checkout.
- **Correction (PO or discovery agent):** add `.agents/mcp/mcp.json` and its projections (`opencode.json`,
  `.agents/mcp/mcp.{opencode.json,codex.toml}`) to the intent's Mapped files.

## Section 5: Undefined Actors or Behaviors

### ACT-001 — HIGH — REQ-008 c2, c3: `init` when `qa/` already exists
- **Evidence:**
  - c2: "When the engineer runs `qa-studio init` …, QA Studio shall create the store folder `qa/` and a QA Studio
    project config in it."
  - c3 protects only "Playwright tests, Bruno requests, or Bruno environments".
  - Open: "init behavior when `qa/` already exists … `PENDING_DEFINITION` (Design)".
- **Problem:** this is a safety floor, not a design detail. The pending marker is wrong for it. Read literally, c2
  re-creates the config on every run. Nothing protects the approved case files under `qa/cases/`. Nothing protects
  the config values the engineer set: the test-location override (c4, Q-4) and the environment allowlist (REQ-003 c8).
  A second `init` could destroy approved test cases or silently widen or drop the allowlist. REQ-008 is classified
  SAFETY.
- **Correction (spec agent):**
  - Add: "If the store folder already exists, then QA Studio shall not modify or delete any test case file in it, and
    shall not change a value already set in the QA Studio project config." What `init` then reports or offers stays
    `PENDING_DEFINITION` (Design).
  - Add: "If `init` detects neither Playwright nor Bruno, then QA Studio shall report that no framework was detected
    and shall [create | not create] the store folder." Which of the two is a Design choice.

### ACT-002 — LOW — REQ-004 c13, c14: failed results without a case link
- **Evidence:** c3 shows "its case link when the test carries one", so unlinked failed results exist. c13 needs "the
  case ID, the requirement reference". c14 flags "the test case file of each failed test result's case".
- **Correction:** add: "If a failed test result in the group carries no case link, then QA Studio shall say so in the
  bug-report text, and mark-flaky shall skip that result and name it."

## Section 6: EARS Format Violations

### EARS-001 — LOW — REQ-002 c2
- **Evidence:** "QA Studio shall show the proposed test cases in the Cases view, and the engineer shall be able to edit
  every field listed in c4 there before approving the case."
- **Problem:** the criterion has two actors and an ability clause ("shall be able to"), not a system response.
- **Correction:** "Where the MCP host renders MCP App views, QA Studio shall show the proposed test cases in the Cases
  view and shall accept an edit to every field listed in c4 before the engineer approves the case."

All other criteria use When, If, While or Where with a named actor.

## Section 7: Non-Functional Requirement Quality

### NFR-001 — MEDIUM — REQ-006 Open (PII), REQ-004 c3 and c13, REQ-006 c1
- **Evidence:**
  - REQ-006 Open: "how text summaries handle PII from test data is `PENDING_DEFINITION` (Design)".
  - REQ-004 c3 shows the report's evidence ("at least the error message"), and c13 returns bug-report text with
    "the evidence".
  - `security-rules.md`, §Prohibitions: "Never … paste into a prompt or tracker a secret, token, password, or raw
    PII". SEC-05: "Do not log tokens, passwords, or raw PII."
  - Capability NFR Security, an ASSUMPTION: "the text summary shows IDs and messages, not raw request/response
    bodies".
- **Problem:** a text summary is model context, and bug-report text is meant for a tracker. The floor is already
    Tier 1 steering. Leaving it entirely to Design lets Design choose to pass bodies through.
- **Correction (spec agent):** add to REQ-006: "QA Studio shall not include a raw request body, response body or
  attachment content from a test result in a text summary, a view's tool result, or bug-report text." The
  redaction method of messages stays `PENDING_DEFINITION` (Design).
- **Correction (PO):** confirm the capability ASSUMPTION that test data is Internal and may hold Confidential PII.

### NFR-002 — MEDIUM — REQ-001 c4, REQ-002 c7 (synchronous budget for judgement tools)
- **Evidence:** "When the engineer calls the testability review tool, QA Studio shall return its result within the
  synchronous budget" (10 s p95). The same holds for the case proposal tool.
- **Problem:** a testability verdict and a proposed case are model judgements. Nothing in the slice gives the QA
  Studio server a model (no API key, no provider; the precedent `tools/spec-drift` has none). The work is done either
  by the host model through the prompt, or by MCP sampling, which hosts support unevenly. The budget has no
  measurement boundary: it does not say whether host model time is included. The criterion is not testable as written.
- **Correction (spec agent, then Design):** state the boundary, for example "measured from the tool call to the tool
  result at the server, excluding host-model generation". State the actor that produces the judgement ("the MCP host
  model, through the prompt; QA Studio validates and renders"). This matches the discovery recommendation for
  grouping ("the LLM only labelling").

### NFR-003 — LOW — Node/pnpm (ruling 8)
- **Evidence:** `tools/spec-drift/package.json:7-10` (`engines` `>=24.22.1`, `pnpm@12.12.1`);
  `tools/spec-drift/.nvmrc` 24.22.2; kit root `.nvmrc` 22.23.3.
- **Correction:** Design confirms. It also notes that the REQ-007 c4/c5/c7 checks run under the kit's Node 22, while
  QA Studio runs under Node 24.

## Section 8: Traceability Gaps

### TRC-001 — MEDIUM — environment allowlist population (capability Domain Entities versus REQ-008 c2)
- **Evidence:** capability: "QA Studio project config: what `init` detects (frameworks, test locations, conventions,
  environment allowlist)". REQ-008 c2: "The config shall record the detected frameworks and test locations." No REQ
  fills the environment allowlist.
- **Problem:** with an empty allowlist, REQ-003 c8 refuses every generated test that names a host. MH-03 is then
  unusable until an undocumented manual edit.
- **Correction (spec agent):** add to REQ-008: "`init` shall record in the config the hosts it detected (Playwright
  `baseURL`, Bruno environment hosts) as the environment allowlist, and shall report them." Alternatively, state that
  the engineer sets them and that REQ-003 c8 names the config key. The shape stays with Design.

### TRC-002 — MEDIUM — REQ-009 and REQ-010 headings are counted as MUST by drift
- **Evidence:**
  - `cli/src/harness/drift-lib.mjs:262-264` classifies a REQ as MUST unless its first matching line carries
    `(SHOULD|COULD|MAY)`.
  - The headings `### REQ-009: Harness requirements adapter` and `### REQ-010: …` do not.
  - `asdd drift --slice qa-studio --requirements` reports "MUST requirement REQ-009 … REQ-010 has no feature".
- **Problem:** the cuttable REQs cannot be cut without a permanent DRIFT-03 FAIL.
- **Correction (spec agent):** append `(SHOULD)` and `(COULD)` to the two headings.

### TRC-003 — LOW — requirements.md header and Changelog are stale
- **Evidence:**
  - Uncertainty factor 4 says "`capability.md` (N-03) and `intent.md` (Nice-to-haves) do not yet record the deferral
    of N-03."
  - The Changelog and §Deferred say "relayed by the coordinator; no human-authored session records it yet".
  - Both claims are now false. `capability.md` N-03 says "DEFERRED to a follow-up slice — decided_by: Tech Lead/PO
    2026-11-25", `intent.md` Nice-to-haves says the same, and `sess-qa-studio-006` is the human checkpoint.
- **Correction (spec agent):** in 1.2.0, drop factor 4 and its −0.01 deduction, and cite `sess-qa-studio-006` as the
  decision record.

### TRC-004 — LOW — REQ-010 and its citation
- **Evidence:** REQ-010 lists four clients "as `spec-drift config` does". `tools/spec-drift/bin/spec-drift.mjs:10`
  accepts only `cursor|claude-code|claude-desktop`, with no `vscode`. Capability N-02 cites `:11`; the right line is
  `:10`.
- **Correction:** state that the `vscode` output has no spec-drift precedent, and leave its configuration shape to
  Design (VS Code's MCP file uses a different top-level key).

## Section 9: Risk Assessment Details

### RSK-001 — MEDIUM — the `serve` host bridge is a P0 spike on a MUST criterion (REQ-006 c3)
- **Evidence:** Q-6 must-have with feasibility on the spike. The prior slice `ui-drift-dead-link` found that an MCP App
  page in a plain browser waits forever (capability audit table).
- **Clarification:** REQ-006 c5 is **not** at feasibility risk. It already falls back to the text summary where Claude
  Code Desktop does not render views. Only c3 is.
- **Recommendation (PO):** decide the contingency now, so the slice does not stall mid-wave. One option: "if the
  bridge is infeasible, `serve` renders the text summaries as HTML". The other: MH-06 is cut to text-only.

### RSK-002 — MEDIUM — mandatory hosts versus prompts and Playwright Test Agents
- **Evidence:**
  - REQ-006 c5 requires every prompt of REQ-001…REQ-005 to be answered in Cursor, VS Code Copilot, Claude Desktop and
    Claude Code Desktop.
  - REQ-003 is reachable **only** through the `qa-automate` prompt; REQ-001, REQ-002 and REQ-004 also offer a tool.
  - Prompts as slash commands per host is a spike item.
  - Playwright Test Agents need a host-side coding-agent loop with file access. Claude Desktop is not one. This is an
    external fact, unverified here.
- **Problem:** web automation (MH-03) may not be reachable in one or more mandatory hosts, and "answer" in c5 could
  then be met by an error.
- **Recommendation:**
  - **Spec agent:** add a tool entry for automation, and define "answer" in c5 as "performs the behavior of the REQ".
  - **P0 spike:** add "Playwright Test Agents per mandatory host".
  - **PO:** decide in advance whether web automation may be text-only (the instructions for the host) where Test
    Agents are unavailable.

### RSK-003 — MEDIUM — AP-7 criteria dimension not judged
- **Evidence:**
  - The skill criterion reads "More than 10 FRs, more than 8 criteria, or more than 7 entities in one capability"
    (`.agents/skills/anti-pattern-detection/SKILL.md`).
  - Spec 1.1.0 judged FRs only (10, at the limit).
  - Discovery treated "criteria" as behaviors (8 B-items, "at the limit").
  - Per requirement, REQ-003 has 11 criteria, REQ-004 has 14 and REQ-005 has 9.
  - Entities are 7 (DOM-001), at the limit.
- **Problem:** under a per-requirement reading, three MUST REQs exceed the limit. Splitting REQ-004 would push the
  slice past 10 FRs. The spec gate's "no unresolved CRITICAL" rests on an unstated interpretation.
- **Recommendation (Tech Lead):** in the `override` session, rule that "criteria" counts capability behaviors
  (8, not more than 8), as discovery F-1 did, and note that the slice is at all three limits. File a Learning-gate
  steering proposal to clarify the skill text. Do not split now. This follows the precedent of `telemetry-emitters`
  RSK-001, Option B.

### GOV-001 — MEDIUM — decision record integrity (`sess-qa-studio-006`)
- **Evidence:**
  - The checkpoint's `timestamp` is `2026-11-25T03:00:00.000Z`. That is before `sess-qa-studio-001`
    (`2026-11-26T01:12:54Z`) and before the questions it answers (session 002, `01:18:27Z`).
  - Spec sessions 004 and 005 carry `02:10Z` and `02:40Z`, which are later than the time of this validation
    (`01:51Z`).
  - The checkpoint has `agent: "claude"` with `human: "eencinas"`.
  - It enumerates Q-1…Q-10, OI-1 and the N-03 deferral, but **not** the eight deferrals to Design ruled above. Those
    are recorded only in the agent-authored capability §Open Questions ("Design decides").
- **Problem:** the record closes the "no human-authored session" gap in content, but its chronology is not
  trustworthy, and the Design deferrals rest on an agent's text.
- **Recommendation (Tech Lead):** the `override` session for this WARN gate (or a new checkpoint) carries a correct
  timestamp. It names the accepted Design deferrals (rulings 1, 3, 6 and 8, and the format parts of 2, 4 and 5) and
  the decisions on RSK-001…RSK-003. Do not edit session 006 (append-only).

### INFO
- `asdd drift --slice qa-studio --requirements`: DRIFT-03 FAIL for every REQ. This is expected before Task Planning,
  because no features exist yet. See TRC-002 for REQ-009 and REQ-010.
- Code citations verified at HEAD `59e584d`:
  - `cli/src/install/phases.mjs:335-343` (`KNOWN_TOOL_SERVERS`, `toolDirs`) and `:396-425`
    (`unregisterKitToolServers`, `removeInstalledToolSources`; codegraph `phases.mjs:396`).
  - `package.json` `files` names only `tools/{spec-drift,knowledge}`, so REQ-007 c5 already holds.
  - `cli/mcp/mcp.json` (knowledge, spec-drift, jev-gate).
  - `tools/spec-drift/src/common/mcp/mcp-app.util.ts:22-25` (`appToolMeta`; codegraph) and `:28-36`.
  - `tools/spec-drift/src/audit/audit.tools.ts:37-42`.
  - `cli/test/install.sh:191-201` (the "no project MCP entry" assertion that REQ-007 c4 extends).

## Section 10: Prior Finding Resolution Check

This is the first validation report for this slice; no prior `spec-validation-report.md` exists, so `QG-VAL-05` does
not apply. `docs/dissent-log.md` has no `qa-studio` entry. The anti-pattern findings the spec gate carried were
re-judged:

| Prior finding | Status |
|---|---|
| AP-6 F1 (REQ-004 action outputs, OI-1) | **Resolved**: c12–c14, PO decision recorded in `sess-qa-studio-006` |
| AP-7 (11 FRs in 1.0.0) | **Resolved** on the FR dimension (10 FRs); criteria dimension open (RSK-003) |
| AP-4 F1 (grouping) | **Correctly deferred**, re-rated MEDIUM (AMB-001) with a floor and a fold-in obligation |
| AP-4 F2 (conventions) | **Correctly deferred**, re-rated MEDIUM (AMB-002) with a criterion split |
| Decision record lag (spec factor 4) | **Resolved** in capability and intent; requirements text stale (TRC-003) |

## Section 11: Agile Governance Recommendation

- **Governance model:** keep **RFC-ASYNC**.
  - The two HIGH findings are spec-wording fixes that need no new product decision (CON-001 applies Q-5; ACT-001 is a
    safety floor).
  - Route them to the spec agent for 1.2.0 together with AMB-002…006, CON-002, CON-003, NFR-001, NFR-002, TRC-001,
    TRC-002 and the LOW items. Then re-validate.
- **Decisions needed from people:**
  - **PO:** the RSK-001 contingency; the RSK-002 text-only fallback; the PII classification in NFR-001; a Q-4 widening
    only if AMB-003 needs a cache in `qa/`; Mapped files in CON-003.
  - **Tech Lead:** the RSK-003 ruling and the GOV-001 record, both in the `override` session for `validation`.
- **Domain agent:** DOM-001 and DOM-002 after the spec revision. The Domain phase is required.
- **SLA:** the spec revision and re-validation within 1 working day. The PO and Tech Lead decisions are due before the
  Design Readiness gate. AMB-001 (the grouping rule) is due before Task Planning freezes `tasks.md`.
