# runtime-followups — Design (lite)

## Decisions

1. **A new test file, not an edit to runtime-coexistence.** The new checks live in
   `cli/test/runtime-followups.test.mjs`, so the runtime-coexistence features keep their evidence. The test writes out
   its own capability-to-tool maps for each runtime instead of importing the renderer's maps. A renderer that widens its
   map then fails the test. A last check pins the keys of `RENDERERS`, so a new renderer cannot land without a check.
2. **Codex is checked on its note.** Codex enforces no envelope (runtime-codex decision 4). The only thing the kit
   writes is the note at the top of `developer_instructions`, so the test checks that the note never names a denied
   tool.
3. **X-3 is measured, not changed.** With all eight runtimes installed, OpenCode v2.4.6 lists each of the 18 kit skills
   once, from `.opencode/skills`, because it keeps one skill per name. The X-3 rule removes a runtime's own link only
   when that runtime shows duplicates. OpenCode shows none, so the link stays and the result goes into the OpenCode
   README.
4. **ADR-001 is extended, not duplicated.** C-8 asks for the criterion "in the same ADR". The status, drivers and
   decision now name Cursor. One revisit condition met in either runtime reopens the ADR for both.
5. **OpenCode boot in the context hook.** OpenCode 2 has no session-start event for plugins. Its own plugins add to the
   system prompt from `session.hook('context')`, which fires before every model call. The kit plugin does the same:
   it runs `asdd boot --owner=opencode` once per session, caches the text by `sessionID`, and pushes it as a
   `{ type: 'text' }` part on each call, so it also survives compaction. Subagent sessions are skipped, as the idle
   check skips them. OpenCode joins the boot owners (`OWN_HOOKS.opencode`); it never runs `.claude/settings.json`, so
   no other copy has to step aside.
6. **Kiro nests, and approval comes from the launching session.** The live run showed nesting, so `dispatch.kiro` is
   `nested`. The renderer maps `invoke_sub_agent` to the `subagent` permission capability, so the orchestrator can
   dispatch without a prompt. The run also showed that Kiro approves a subagent's calls with the rules of the agent that
   started the session, not with the subagent's own rules. Each agent's `tools` list still holds. The kit cannot fix
   this in the rendering, so the README says so. The edit gate is what limits a subagent's writes on Kiro.
