# Spec Validation Report: mcp-user-install

**Author:** asdd-validation-agent
**Model/Tool:** claude-opus-5-5 (Claude Code sub-agent; targeted reads and code spot-checks, no tests run)

| Field | Value |
|---|---|
| Report version | 1.2.0 (run 2) |
| Date | 2026-12-08 |
| Requirements validated | `requirements.md` 1.2.0, Status READY, REQ-001…REQ-009 (all MUST), NFR-001/002. Read for context: `design.md` 1.2.0, `tasks.md` 1.1.0, `adr/ADR-002` (now Superseded), and upstream `qa-studio` REQ-007 and ADR-010 (`main` 1de8e60) |
| Slice | `mcp-user-install` |
| Gate decision | PASSED (`QG-VAL-04`) |
| Risk assessment | MEDIUM (the command writes the user-level configs of three desktop apps, and it ships qa-studio in the package although an in-flight slice's no-go forbids that) |
| Validation confidence score | 0.82 |
| Auto-approval eligible | No: 4 MEDIUM findings need TL sign-off, and one open user decision (AMB-004) |
| Blocking / High / Medium / Low | 0 / 0 / 4 / 6 |

Uncertainty factors:
1. Whether Claude Desktop sends MCP `roots/list` is still not verified. AMB-004 and AMB-007 depend on it.
2. Boot fallback: `asdd context mcp-user-install` exited 0 but printed `degraded: Codegraph index not initialized`, so
   code claims were checked by reading files and `grep` only. No test or build ran.
3. Upstream `qa-studio` ADR-010 was read in parts (Status, Decision, Consequences), not in full. What the bundled
   qa-studio does at working directory `/` is taken from ADR-010 and was not run.

## Gate Decision

PASSED. There is no BLOCKING or HIGH finding, and the confidence (0.82) is ≥ 0.75, so `QG-VAL-04` applies.
`QG-VAL-05` does not block, because no prior finding was BLOCKING (Section 10). Four MEDIUM findings remain:
- AMB-004 and AMB-007 need the user's decision together.
- CON-006 and TRC-003 are text fixes for the Spec and Design agents.
These should be resolved, or the TL should sign them off, before Implementation starts.

## Summary

Version 1.2.0 aligns REQ-009 with upstream `qa-studio` ADR-010 (variable, then client roots, then working directory).
That ends the cross-slice root conflict (1.0.0 CON-001) at its source, and it makes the 1.1.0-run findings CON-005,
TRC-001 and AMB-010 moot. The parts of 1.1.0 that already worked are unchanged: partial-failure semantics, per-call
`.env` isolation, Node selection.

Four issues remain:
- The npm distribution of qa-studio still contradicts that slice's "No npm publication" no-go and its REQ-007
  Description, and 1.2.0 removed the only note that recorded it.
- `design.md` 1.2.0 §4 still describes the withdrawn qa-studio design.
- The documented `env`-pin remedy for clients without roots is erased by the next install.
- The Claude Desktop default is still an open user decision.

## Section 1: Ambiguity Detection

**AMB-004 — MEDIUM (open, user decision) — REQ-003 AC1/AC2, REQ-008 AC3, REQ-009, "Open questions"**
Evidence: "a client without roots (Claude Desktop chat, unverified) gets the working directory from both knowledge
and qa-studio (ADR-010); the documented remedy is an `env` pin added to that client's entry. Recommended: keep as
specified."
The open point is explicit and has a recommended default, which is acceptable for Design. One change since 1.1.0
matters: qa-studio no longer fails closed without roots. ADR-010 itself notes that a server launched with no roots
operates on `/` with source `cwd`, and qa-studio writes files. Because REQ-003 AC1 registers all three servers in
Claude Desktop by default, this install creates that situation for every user who does not pass `--client`.
Correction: when the user decides, either confirm the default as written, or exclude `claude-desktop` from the
default client list until its roots support is verified (for example by making `--client claude-desktop` opt-in).
Decide this together with AMB-007.

**AMB-006 — LOW (open) — REQ-002 AC2**
Evidence: "WHEN it is published (`prepublishOnly`), THE SYSTEM SHALL build them with `--strict`." The design resolves
this (`npm test && node cli/src/kit/mcp-bundle.mjs --strict`), but the requirement does not.
Correction: "… SHALL build them with `--strict` after the existing `npm test`."

**AMB-007 — MEDIUM (open) — "Open questions" remedy vs REQ-003 AC2, REQ-004 AC2, REQ-005 AC4**
Evidence: the remedy is "an `env` pin added to that client's entry". REQ-003 AC2 defines the entry without `env`.
`design.md` 1.2.0 §3:81 still compares "`command`, `args`, `env` (absent = `{}`)" and, when a kit entry differs,
issues UPDATE (or `claude mcp remove` + `add-json`). The install folder changes with every kit version (REQ-005 AC4),
so after an upgrade the next `asdd mcp install` rewrites the entry and drops the user's pin without telling the user.
Correction: add to REQ-004 "WHEN a kit entry has an `env` object, THE SYSTEM SHALL keep it when updating that entry
and SHALL compare entries on `command` and `args` only". Alternatively, add an install option that writes the pin, so
the pin is part of the "same inputs" in AC2.

**AMB-008 — LOW (open) — REQ-004 AC3/AC4 vs REQ-003 AC6**
Evidence: REQ-004 AC3 "leave that client unchanged and exit 1" reads as per-client. REQ-003 AC6 says "write nothing
when any check fails", so the whole run writes nothing.
Correction: REQ-004 AC3/AC4 → "… THE SYSTEM SHALL write nothing (REQ-003 AC6) and exit 1 naming …".

**AMB-009 — LOW (open) — REQ-005 AC3/AC4**
Evidence: "WHEN no client file references the install root afterwards, THE SYSTEM SHALL delete the install root."
Nothing covers a client file that cannot be parsed during uninstall or prune, although such a file may still
reference the install root.
Correction: "WHEN any client file cannot be parsed, THE SYSTEM SHALL keep the install root and every version folder,
and report that file."

**AMB-011 — LOW (new) — requirements header, Uncertainty Factors (2)**
Evidence: "(REQ-009 fails closed for qa-studio without roots)". This is no longer true in 1.2.0: qa-studio falls back
to the working directory (ADR-010).
Correction: "(2) … without roots, both knowledge and qa-studio use the working directory (AMB-004)."

## Section 2: Duplicate Requirements

None. REQ-005 AC4 (prune on install) is still placed under uninstall. This is a placement issue only.

## Section 3: Missing Domain Model Definitions

None open. DOM-001 stays resolved. The `domain-model.md` additions are planned in TASK-008.

## Section 4: Conflicting Requirements

**CON-006 — MEDIUM (new; the part of 1.0.0 CON-001 that ADR-010 did not cover) — REQ-002 AC1, REQ-003 AC1 vs
`qa-studio` intent no-go and REQ-007 Description**
Evidence:
- `.harness/specs/qa-studio/intent.md:54` (no-go): "No npm publication; installed from the kit checkout like
  `tools/spec-drift`".
- `qa-studio` REQ-007 Description (unchanged in 1de8e60): "It is installed only from the kit checkout."
- This slice ships qa-studio code in the npm package (`cli/mcp/dist/qa-studio/`, REQ-002 AC1) and installs it from
  `~/.asdd/mcp/` (REQ-003 AC1).

ADR-010 changes only the root order. It does not touch distribution. qa-studio REQ-007 c5 ("no path under
`tools/qa-studio/`") still holds by its letter, but the no-go it implements does not. In 1.1.0, REQ-009's Supersedes
note and ADR-002 recorded this reversal. 1.2.0 withdrew both, so nothing records that the P-7 user decision
overrides the qa-studio no-go. The precedence is clear (the newer user decision), but it is not written down.
Correction: add one line to REQ-002, for example "Supersedes, for the MCP bundle only, the `qa-studio` intent no-go
'No npm publication' and the REQ-007 Description sentence 'installed only from the kit checkout' (user P-7 decision,
2026-12-08); `qa-studio` REQ-007 c4 and c5 still hold." Notify the qa-studio Tech Lead so they amend that text.

## Section 5: Undefined Actors or Behaviors

None open.

## Section 6: EARS Format Violations

**EARS-002 — LOW (open) — REQ-002 AC3**
Evidence: "A test SHALL fail when a built bundle misses a required file …". The subject is an artifact.
Correction: "THE SYSTEM SHALL include a test that fails when …".

## Section 7: Non-Functional Requirement Quality

None. NFR-001 and NFR-002 can be checked. REQ-008 AC4 covers the cross-project `.env` exposure.
`tools/knowledge/src/harness/env-loader.mjs` snapshots `realEnv` on every call. Design §4 handles that with a
boot-time snapshot.

## Section 8: Traceability Gaps

**TRC-002 — LOW (open; residual of 1.0.0 RSK-001)**
Evidence: the design (§1, "Kit versions") and the intent map `cli/src/kit/versions.mjs` ("keep the generated
`cli/mcp/dist/` out of the recorded kit files"), but no REQ-002 AC states it, so no test is tied to it.
Correction: add REQ-002 AC4: "THE SYSTEM SHALL NOT record `cli/mcp/dist/**` in the kit versions nor mount it into
projects."

**TRC-003 — MEDIUM (new) — `design.md` 1.2.0 vs REQ-009 1.2.0**
Evidence:
- The design header says "Requirements: `requirements.md` 1.1.0" and lists ADR-002 as an active ADR. ADR-002 is now
  Superseded.
- §4 (lines 117-121) still specifies the withdrawn qa-studio design: "order env → client root → kit checkout (only
  when `isKitCheckoutBin(binPath)` …) → fault. `createRuntime` keeps a mutable client-root holder …".
- The §1 table (line 26), `tasks.md` 1.1.0 TASK-007 ("verification only") and the intent ("qa-studio project
  resolution: none here") all say upstream already did this work.

So the design contradicts the requirements it claims to implement. An implementer who reads §4 would rebuild a
kit-checkout fallback that upstream `qa-studio` REQ-007 c8 removed. Upstream code already has the new order:
`tools/qa-studio/src/application/project-root.ts:24` lists sources `'flag' | 'env' | 'client-roots' | 'cwd'`, and
line 79 validates the client root.
Correction (Design agent): set the header to `requirements.md` 1.2.0, mark ADR-002 as superseded by `qa-studio`
ADR-010, and replace the qa-studio item in §4 with "upstream ADR-010; verified from the bundle by TASK-007 (a roots
handshake and a `cwd` fallback from an empty folder)".

## Section 9: Risk Assessment Details

**RSK-003 — MEDIUM (context; counted under AMB-004)**: qa-studio writes files, and under ADR-010 it falls back to the
server's working directory. A desktop client without roots may start the server at `/` or at the home folder.
Upstream accepted this risk and made it visible: every result names its root and source. This slice widens the
exposure by registering qa-studio in Claude Desktop by default.

Spot-checks that hold:
- `qa-studio` REQ-007 c8–c11 (1de8e60): variable → first `file://` root asked before each call → working directory.
  A blank variable or a `${…}` placeholder counts as unset. An invalid root answers `PROJECT_ROOT_INVALID`. REQ-009
  AC1/AC2 agree with this.
- `tools/spec-drift/src/workspace/client-roots.interceptor.ts:15` has `ROOTS_TIMEOUT_MS = 2_000`. This matches
  REQ-008 AC3. ADR-010 uses the same 2 s timeout for qa-studio.
- `git diff` on `requirements.md` and `capability.md` prints nothing for this run.

## Section 10: Prior Finding Resolution Check

Findings from 1.0.0 (run 1):

| Prior ID | Severity | Status in 1.2.0 | Evidence |
|---|---|---|---|
| CON-001 | HIGH | RESOLVED (root order); distribution residual re-raised as CON-006 (MEDIUM) | Upstream ADR-010 and `qa-studio` REQ-007 c8 now specify client roots. REQ-009 adopts them. |
| AMB-001 | MEDIUM | RESOLVED | REQ-003 AC5, AC6, AC7. |
| AMB-002 | MEDIUM | RESOLVED | REQ-006 AC1 `process.execPath`. |
| AMB-003 | MEDIUM | RESOLVED | REQ-008 AC4. |
| AMB-004 | MEDIUM | OPEN (user decision) | "Open questions" entry, updated for ADR-010. |
| AMB-005 | MEDIUM | RESOLVED | REQ-006 "Scope: `asdd mcp install` only". |
| CON-002 | MEDIUM | RESOLVED | REQ-004 AC2. |
| RSK-001 | MEDIUM | PARTLY RESOLVED | Design and intent only; TRC-002 (LOW). |
| AMB-006 | LOW | OPEN | REQ-002 AC2 unchanged. |
| DOM-001 | LOW | RESOLVED | "MCP bundle". |
| CON-003 | LOW | RESOLVED | REQ-006 AC2. |
| CON-004 | LOW | RESOLVED | REQ-002 AC3. |
| ACT-001 | LOW | RESOLVED | Definitions. |
| EARS-001 | LOW | PARTLY RESOLVED | REQ-002 AC3 remains (EARS-002). |

Findings from the interim review of 1.1.0, which 1.2.0 replaced before this report was final:

| ID | Severity | Status in 1.2.0 |
|---|---|---|
| CON-005 (REQ-009 cited `qa-studio` c4/c5 as superseded) | MEDIUM | WITHDRAWN: the citation was removed. The real residual is CON-006. |
| TRC-001 (qa-studio follow-up not tracked) | MEDIUM | RESOLVED upstream: slice `qa-studio` amended REQ-007 c8 itself (ADR-010). |
| AMB-010 (REQ-009 had no roots timeout) | LOW | RESOLVED: upstream c8 "does not answer", with the ADR-010 2 s timeout. |
| AMB-007, AMB-008, AMB-009, EARS-002, TRC-002 | — | Still open, as listed above. |

No prior finding was BLOCKING, so `QG-VAL-05` does not block.

## Section 11: Agile Governance Recommendation

Keep PEER-REVIEW-ONLY. Before Implementation:
1. The user decides AMB-004 and AMB-007 together: the default client set, and whether a manual `env` pin survives
   reinstall.
2. The Spec agent adds the CON-006 supersession line and fixes the LOW items in 1.2.1.
3. The Design agent fixes TRC-003 (design header, ADR list, §4).

All three fit in less than half a day. Proceeding with only the MEDIUM items open needs TL sign-off. NFR-001 stays
strict: no test may touch the real client configs or `~/.asdd`.

## Previous run

1.0.0 (run 1, 2026-12-08) validated `requirements.md` 1.0.0:
- Decision: PASSED_WITH_WARNINGS (`QG-VAL-02`), confidence 0.80.
- Counts: 0 BLOCKING, 1 HIGH (CON-001: REQ-009/REQ-002 reversed `qa-studio` REQ-007 c8 and ADR-007 D2 without
  recording it), 7 MEDIUM (AMB-001…005, CON-002, RSK-001), 6 LOW (AMB-006, DOM-001, CON-003, CON-004, ACT-001,
  EARS-001).
- Boot fallback in that run: `asdd` was not runnable on Node 20.

Run 2 first reviewed 1.1.0 and then, at the coordinator's direction, re-validated against 1.2.0. This report covers
1.2.0, and Section 10 gives the status of every finding from both reviews.
