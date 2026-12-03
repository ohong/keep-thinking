# Model rebuilds

Two rebuilds of keep-thinking from the same spec (`SPEC.md` in each folder), made to compare Claude models. Each run had the same prompt, effort level and starting commit; only the model differed.

- `opus-4.5/`: built by Claude Opus 4.5 (source history: `think-a`, last commit 6d98900)
- `opus-5.5/`: built by Claude Opus 5.5 (source history: `think-b`, last commit e85d387)

Result in one line: the Opus 5.5 build detects Claude Code turns correctly and its pty tests drive the real CLI; the Opus 4.5 build treats any transcript write as activity, so it shows false positives and goes idle in the middle of long tool calls.

Run either one with `bun install && bun start` inside its folder.
