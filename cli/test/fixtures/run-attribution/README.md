# run-attribution fixtures

Synthetic data for context-pack-adoption (TEL-6 run attribution). No real user paths or prompt text.

- `root/`: mini repository root. Slices `a` (design, in_progress), `b` (spec, in_progress), `closed` (knowledge, DONE), each with `manifest.json` and `sessions/*.json` append files.
- `transcripts/*.jsonl`: one JSON object per line (Claude Code transcript shape), each assistant line carries `usage`. Every appended session file's `timestamp` appears verbatim in the transcript that writes it.
- `../telemetry/claude/subagentstop-2.1.283.json`: reconstructed SubagentStop hook payload (`agent_id`, `agent_transcript_path`).

## Expected outcomes

Outcome tokens: `bound` (run attributed to the slice and phase of its session append), `not-bound` (no qualifying append), `F1`..`F6` (failure: attribution is null).

| Case file | slice_id | phase | outcome |
|---|---|---|---|
| transcripts/write.jsonl | a | design | bound |
| transcripts/heredoc.jsonl | a | design | bound |
| transcripts/cat-read.jsonl | null | null | not-bound |
| transcripts/two-slice.jsonl | null | null | F5 |
| transcripts/foreign-prefix.jsonl | null | null | not-bound |
| transcripts/off-enum-phase.jsonl | null | null | F3 |
| transcripts/subagent.jsonl | b | spec | bound |
| transcripts/no-append.jsonl | null | null | not-bound |

Failure outcomes: F1 transcript larger than 64 MiB; F2 transcript unreadable; F3 phase outside the phase enum; F4 exception during attribution; F5 appends to more than one slice in one run; F6 no transcript (host does not expose usage).

`not-bound` falls back to `HARNESS_SLICE_ID` only (TEL-6 rule 1). It never falls back to the single in_progress slice of the root.

## AC8

Determinable post-append runs: write, heredoc, subagent (3 runs). For each, the usage span at or after the first append carries the run's slice and phase. Share carrying run slice+phase = 3/3 = 100%.

One null span per failure outcome:

| Outcome | Source |
|---|---|
| F1 | transcript above 64 MiB, generated at test time, never committed |
| F2 | unreadable transcript (created by the test) |
| F3 | transcripts/off-enum-phase.jsonl |
| F4 | exception injected by the test |
| F5 | transcripts/two-slice.jsonl |
| F6 | no transcript: non-usage-exposing host |
