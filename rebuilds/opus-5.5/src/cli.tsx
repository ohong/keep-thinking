#!/usr/bin/env bun
import { render } from "ink";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import React from "react";
import { App } from "./app.tsx";
import { SessionMonitor, type Session } from "./detector.ts";
import { DEFAULT_BANK, loadQuestions } from "./questions.ts";

const HELP = `keep-thinking: quiz yourself while Claude Code works

Usage: bun start [options]

Options:
  --projects-dir <dir>  Claude Code transcript folder
                        (default: $KEEP_THINKING_PROJECTS_DIR or ~/.claude/projects)
  --questions <file>    Markdown question bank (default: questions/ww2-naval-history.md)
  --stale <seconds>     Treat a working session with no transcript writes for this
                        long as finished (default: 600)
  --once                Exit after the first Claude Code task completes
  -h, --help            Show this help
`;

const { values } = parseArgs({
  options: {
    "projects-dir": { type: "string" },
    questions: { type: "string" },
    stale: { type: "string", default: "600" },
    once: { type: "boolean", default: false },
    help: { type: "boolean", short: "h", default: false },
  },
});

if (values.help) {
  process.stdout.write(HELP);
  process.exit(0);
}

const projectsDir = resolve(
  values["projects-dir"] ?? process.env.KEEP_THINKING_PROJECTS_DIR ?? join(homedir(), ".claude", "projects"),
);
const staleSeconds = Number(values.stale);
if (!Number.isFinite(staleSeconds) || staleSeconds <= 0) {
  process.stderr.write(`--stale must be a positive number of seconds, got "${values.stale}"\n`);
  process.exit(2);
}

let questions;
try {
  questions = loadQuestions(values.questions ? resolve(values.questions) : DEFAULT_BANK);
} catch (err) {
  process.stderr.write(`Could not load questions: ${(err as Error).message}\n`);
  process.exit(1);
}

const listeners = new Set<(sessions: Session[]) => void>();
const monitor = new SessionMonitor({
  projectsDir,
  staleMs: staleSeconds * 1000,
  onChange: (sessions) => listeners.forEach((l) => l(sessions)),
});

const subscribe = (listener: (sessions: Session[]) => void) => {
  listeners.add(listener);
  listener(monitor.sessions());
  return () => listeners.delete(listener);
};

try {
  monitor.start();
} catch (err) {
  process.stderr.write(`${(err as Error).message}\n`);
  process.exit(1);
}

const app = render(<App questions={questions} subscribe={subscribe} projectsDir={projectsDir.replace(homedir(), "~")} exitOnComplete={values.once} />);
await app.waitUntilExit();
monitor.stop();
process.exit(0);
