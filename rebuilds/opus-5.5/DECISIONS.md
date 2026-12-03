# Decisions

Choices made where [SPEC.md](SPEC.md) was ambiguous.

**Start command is `bun start`, not `npx keep-thinking`.** The package is not published, and the task asked for Bun. `package.json` still declares a `keep-thinking` bin, so `bun link` gives the spec's command name locally.

**"Session active" means "Claude is working on a turn", not "a Claude Code process is open".** The spec's purpose is to fill Claude's processing time, and transcripts show turn boundaries (`end_turn`, `stop_hook_summary`) but not process lifetime. Learning mode therefore starts when a prompt is sent and ends when the turn finishes.

**Zero false positives takes priority over catching every turn.** Existing transcript history is never replayed except for files written within the stale window, local slash-command output and meta entries do not start a turn, and subagent (`isSidechain`) end markers do not end the parent's turn.

**Stale timeout, default 10 minutes.** A killed or crashed Claude Code process writes no end line, so a busy session with no writes for `--stale` seconds is treated as finished. The default is long because a single tool call (a slow build or test run) can go minutes without a transcript write. The trade-off: the UI stays in learning mode for up to that long after a crash.

**Single-session support means one tracked session at a time.** The first session to become busy is followed until its turn ends. Another session already busy at that moment is picked up only when it next changes state (its next turn).

**"Pause on completion" keeps the quiz position.** When a turn ends the current question and score are kept, and the next turn resumes at the same question. The app keeps running and returns to "Get busy coding". `--once` exits instead, which is how "clean exit when sessions complete" is offered literally.

**Questions run in file order and wrap around after question 10.** A fixed order makes the bank predictable and the tests deterministic; the score keeps counting across laps. No persistence, per the spec.

**Results wait for Enter.** The spec says "→ Next question" without a delay; auto-advancing would hide incorrect-answer explanations before they can be read, so the next question appears when the user presses Enter.

**Incorrect message format.** "✗ Incorrect. The answer is X because Y", where X is the option letter and text (multiple choice), True/False, or the first accepted short answer, and Y is the question's `Explanation:` line written to complete that sentence.

**Short answers are compared after normalising** case, accents and punctuation, against a `|`-separated list of accepted answers.

**Session timer shows how long the current turn has run.** While idle it shows the length of the last completed turn. For a turn already in progress at launch it counts from the earliest activity within the replayed 1 MB tail, so it can undercount long turns.

**Projects folder is configurable** via `--projects-dir` or `KEEP_THINKING_PROJECTS_DIR`, and the app exits with an error if it does not exist rather than waiting for it to appear.

**Detection latency.** The end-to-end test measures transcript write to question on screen at roughly 30–40 ms on macOS (FSEvents via `fs.watch`), within the spec's 100 ms target.
