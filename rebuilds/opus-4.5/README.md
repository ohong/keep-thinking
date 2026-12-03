# Keep Thinking

A terminal CLI that delivers micro-learning sessions during Claude Code processing time. Learn WW2 naval history while waiting for Claude to finish thinking.

## Installation

```bash
bun install
```

## Usage

```bash
bun run start
```

### Options

- `--projects-dir <path>` — Directory to watch for `.jsonl` files (default: `~/.claude/projects`)
- `--help` — Show help message

### Controls

| Key | Action |
|-----|--------|
| ↑/↓ | Navigate options |
| A-D | Select option directly |
| Enter | Submit answer / Next question |
| q | Quit |

## How Session Detection Works

The CLI monitors Claude Code session files in `~/.claude/projects/**/*.jsonl` using Node.js `fs.watch()` with recursive watching.

1. When Claude Code starts a session, it writes messages to a `.jsonl` file
2. The CLI detects file changes and switches to "learning mode"
3. Questions appear, and you answer while waiting
4. After 3 seconds of inactivity, the CLI returns to idle mode
5. Your score is shown when the session ends

The idle timeout (3 seconds) allows for brief pauses between Claude responses without exiting learning mode.

## Development

```bash
# Run the app
bun run start

# Type check
bun run typecheck

# Run verification tests
bun run test-session.ts
```

## Project Structure

```
src/
├── index.tsx           # CLI entry point
├── types.ts            # TypeScript types
├── questions.ts        # Question parser
├── components/
│   ├── App.tsx         # Main app component
│   ├── StatusBar.tsx   # Status and score display
│   ├── QuestionDisplay.tsx  # Question UI
│   └── IdleScreen.tsx  # Idle state UI
└── hooks/
    └── useSessionWatcher.ts  # fs.watch hook
questions.md            # Question bank (10 WW2 naval history questions)
```
