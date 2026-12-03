# Design Decisions

Decisions made where the spec was ambiguous or required interpretation.

## Session Detection

**Idle timeout: 3 seconds**
The spec says to pause learning "on completion" but doesn't define how to detect completion. Claude Code sessions don't have an explicit end signal in the file format. I chose a 3-second idle timeout — if no writes occur to any `.jsonl` file for 3 seconds, the session is considered inactive. This balances responsiveness with allowing for natural pauses between messages.

**Recursive watching**
The spec says to monitor `.claude/projects/**/*.jsonl`. I use `fs.watch()` with `recursive: true` on the projects directory. This watches all subdirectories, matching the glob pattern behavior.

## UI Behavior

**Question cycling**
When all 10 questions are answered, the quiz wraps around to question 1. The spec doesn't mention what happens after exhausting questions, and cycling is the simplest approach that keeps learning going.

**Answer selection**
Added keyboard shortcuts (A-D keys and 1-4 numbers) in addition to arrow keys for faster answer selection. The spec only mentions arrow keys but shortcuts improve usability.

**Score persistence**
The spec says "No progress persistence" so scores reset on each session start. The last session's score is shown on the idle screen as a minor UX improvement.

## Question Bank

**Question distribution**
Created 7 multiple choice and 3 true/false questions. The spec doesn't specify a ratio, and this mix provides variety while keeping multiple choice as the primary format.

**True/false handling**
True/false questions use a simplified option format (`["True", "False"]`) rather than the A-D format. The answer field stores `"true"` or `"false"` as strings.

## Technical

**Directory configurability**
Added `--projects-dir` flag to override the default projects directory. This enables testing without touching the real Claude Code files and supports non-standard installations.

**TypeScript strict mode**
Enabled all strict checks including `noUncheckedIndexedAccess` and `noImplicitOverride` for maximum type safety.
