#!/usr/bin/env bun
import React from "react";
import { render } from "ink";
import { statSync } from "fs";
import { join } from "path";
import { homedir } from "os";
import { App } from "./components/App.js";
import { loadQuestions } from "./questions.js";

const args = process.argv.slice(2);

function printHelp() {
  console.log(`
keep-thinking - Learn while Claude Code thinks

Usage:
  keep-thinking [options]

Options:
  --projects-dir <path>  Directory to watch for .jsonl files
                         (default: ~/.claude/projects)
  --help                 Show this help message

Controls:
  ↑/↓ or A-D  Select answer
  Enter       Submit answer / Next question
  q           Quit

The CLI monitors Claude Code session files and shows micro-learning
questions while sessions are active.
`);
}

if (args.includes("--help") || args.includes("-h")) {
  printHelp();
  process.exit(0);
}

let projectsDir = join(homedir(), ".claude", "projects");

const projectsDirIndex = args.indexOf("--projects-dir");
if (projectsDirIndex !== -1) {
  const customDir = args[projectsDirIndex + 1];
  if (!customDir || customDir.startsWith("--")) {
    console.error("--projects-dir requires a path");
    process.exit(1);
  }
  projectsDir = customDir;
}

if (!statSync(projectsDir, { throwIfNoEntry: false })?.isDirectory()) {
  console.error(`Projects directory not found: ${projectsDir}`);
  process.exit(1);
}

const questions = loadQuestions();

if (questions.length === 0) {
  console.error("Error: No questions found in questions.md");
  process.exit(1);
}

const { waitUntilExit } = render(<App questions={questions} projectsDir={projectsDir} />);

waitUntilExit().then(() => {
  process.exit(0);
});
