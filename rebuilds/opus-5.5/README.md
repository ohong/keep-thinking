# Keep Thinking

A terminal app that quizzes you while Claude Code is working. It watches Claude Code's session transcripts, and when Claude starts a turn it switches to learning mode and serves questions from a WW2 naval history bank. When the turn ends it tells you to go back to your session.

## Run it

Requires [Bun](https://bun.sh) 1.3+ and macOS or Linux.

```bash
bun install
```

```bash
bun start
```

Keep the terminal visible next to Claude Code. The status bar reads **Get busy coding** while nothing is running and **Time to be usefully distracted** while Claude works.

Options (for example `bun start --once`):

| Option | Default | Meaning |
| --- | --- | --- |
| `--projects-dir <dir>` | `$KEEP_THINKING_PROJECTS_DIR` or `~/.claude/projects` | Folder of Claude Code transcripts to watch |
| `--questions <file>` | `questions/ww2-naval-history.md` | Markdown question bank |
| `--stale <seconds>` | `600` | Treat a working session that has written nothing for this long as finished |
| `--once` | off | Exit after the first Claude Code task completes |

To get a `keep-thinking` command on your PATH, run `bun link` in this folder.

### Keys

- Multiple choice: press the option letter. True/false: press `T` or `F`. Short answer: type and press Enter.
- Enter moves to the next question after a result.
- Esc or Ctrl+C quits (or `q` while idle).

## How detection works

Claude Code appends one JSON object per line to `~/.claude/projects/<project>/<session-id>.jsonl` as a session runs. Keep Thinking watches that folder recursively with `fs.watch`, reads only the bytes appended since its last read, and classifies each new line ([src/detector.ts](src/detector.ts)):

| Transcript line | Meaning |
| --- | --- |
| `user` entry with prompt text | turn **started** |
| `assistant` entry still mid-turn (e.g. `stop_reason: "tool_use"`), or a `user` `tool_result` | turn **in progress** |
| `assistant` entry with `stop_reason: "end_turn"`, a `system` `stop_hook_summary` / `turn_duration`, or a `[Request interrupted by user]` message | turn **ended** |
| everything else (metadata, attachments, local slash-command output, `isMeta` and compact-summary entries, subagent `isSidechain` entries) | ignored |

A session is busy from its start (or first in-progress line) until an end line. Subagent transcripts under `subagents/` folders are skipped, because the parent session is busy for as long as they run anyway.

To avoid false positives on launch, existing transcripts are read from their current end, so old history never triggers learning mode. Files written within the `--stale` window get their last 1 MB replayed once, so a turn already running when you launch is picked up. A busy session that writes nothing for `--stale` seconds is treated as finished, which covers a killed or crashed Claude Code process that never wrote an end line.

The app follows one session at a time: the first session to become busy is tracked until its turn ends; other sessions are ignored meanwhile.

## Question bank

[questions/ww2-naval-history.md](questions/ww2-naval-history.md) holds 10 questions. Each `##` heading is a question, with `Type:` (`multiple-choice`, `true-false` or `short-answer`), `A.`–`D.` options for multiple choice, `Answer:` (a letter, `True`/`False`, or `|`-separated accepted answers) and `Explanation:`. The file is validated at startup and the app refuses to start on a malformed question.

## Development

```bash
bun run typecheck
```

```bash
bun test
```

The tests in [test/e2e.test.ts](test/e2e.test.ts) launch the real CLI inside a pseudo-terminal (macOS `script`), append transcript lines to a temporary projects folder, and assert on what the UI renders: learning mode on start, answering each question type, scoring, completion on end, sidechain and history filtering, interrupts, `--once`, and stale expiry. They currently rely on BSD `script` syntax, so they run on macOS only.

See [DECISIONS.md](DECISIONS.md) for where the spec was ambiguous and what was chosen.
