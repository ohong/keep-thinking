## Product Specification: Keep Thinking CLI

**Summary:** A TypeScript/Ink CLI that delivers micro-learning sessions during Claude Code processing time by monitoring active sessions and serving educational questions until tasks complete.

### Core Functionality

**Session Detection**
- Monitor `.claude/projects/**/*.jsonl` files using Node.js fs.watch API
- Detect Claude Code session state changes (active/inactive)
- Trigger learning mode on session start, pause on completion

**Learning Flow**
1. Detect active session → Begin question sequence
2. Display question (multiple choice/true-false/short answer)
3. Accept user answer
4. Show result:
   - Correct: "✓ Correct!" → Next question
   - Incorrect: "✗ Incorrect. The answer is [X] because [brief explanation]" → Next question
5. When session ends: "Claude Code task complete - return to your session"

**User Interface (Ink-based)**
- Persistent terminal display:
  - Status bar: "Get busy coding" or "Time to be usefully distracted"
  - Current question and options
  - Score tracker (X/Y correct)
  - Session timer

### MVP Scope
- TypeScript with strict mode
- Ink 4.x for terminal UI
- Hardcoded bank of 10 questions on WW2 naval history (save as a Markdown file)
- Single-session support only
- No progress persistence

### Usage
```bash
npx keep-thinking  # Starts monitoring
# User keeps terminal visible while working in Claude Code
```

### Success Metrics
- Zero false positives on session detection
- <100ms question display after session start
- Clean exit when sessions complete