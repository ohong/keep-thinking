#!/usr/bin/env bun
/**
 * End-to-end test for session detection.
 * Tests the session watcher functionality directly without Ink.
 */

import { mkdtempSync, mkdirSync, writeFileSync, appendFileSync, rmSync, existsSync, watch } from "fs";
import { join } from "path";
import { homedir, tmpdir } from "os";

const REAL_PROJECTS_DIR = join(homedir(), ".claude", "projects");

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function testSessionWatcher(): Promise<boolean> {
  console.log("\n=== Testing fs.watch session detection ===\n");

  const testDir = mkdtempSync(join(tmpdir(), "keep-thinking-"));

  // Create test directory structure
  const projectDir = join(testDir, "test-project");
  mkdirSync(projectDir, { recursive: true });

  const jsonlPath = join(projectDir, "session.jsonl");
  writeFileSync(jsonlPath, "");

  console.log(`Created test directory: ${testDir}`);
  console.log(`Created session file: ${jsonlPath}`);

  let changesDetected = 0;

  // Set up watcher like the app does
  const watcher = watch(testDir, { recursive: true }, (eventType, filename) => {
    if (filename && filename.endsWith(".jsonl")) {
      changesDetected++;
      console.log(`Detected change #${changesDetected}: ${eventType} on ${filename}`);
    }
  });

  // Wait for watcher to initialize
  await sleep(100);

  console.log("Watcher initialized, simulating session activity...");

  // Simulate session activity
  appendFileSync(jsonlPath, '{"type":"message","content":"test1"}\n');
  await sleep(100);

  appendFileSync(jsonlPath, '{"type":"response","content":"response1"}\n');
  await sleep(100);

  appendFileSync(jsonlPath, '{"type":"message","content":"test2"}\n');
  await sleep(100);

  watcher.close();
  rmSync(testDir, { recursive: true });

  if (changesDetected >= 2) {
    console.log(`\n✓ Session detection works - ${changesDetected} changes detected`);
    return true;
  } else {
    console.log(`\n✗ Session detection failed - only ${changesDetected} changes detected`);
    return false;
  }
}

async function testQuestionParsing(): Promise<boolean> {
  console.log("\n=== Testing question parsing ===\n");

  const { loadQuestions } = await import("./src/questions.js");
  const questions = loadQuestions();

  console.log(`Loaded ${questions.length} questions`);

  if (questions.length !== 10) {
    console.log(`✗ Expected 10 questions, got ${questions.length}`);
    return false;
  }

  // Verify structure
  for (const [i, q] of questions.entries()) {
    if (!q.question || !q.answer || !q.explanation || !q.type) {
      console.log(`✗ Question ${i + 1} is missing required fields`);
      return false;
    }
    if (q.type === "multiple_choice" && (!q.options || q.options.length !== 4)) {
      console.log(`✗ Question ${i + 1} should have 4 options`);
      return false;
    }
    if (q.type === "true_false" && (!q.options || q.options.length !== 2)) {
      console.log(`✗ Question ${i + 1} should have 2 options`);
      return false;
    }
  }

  console.log("✓ All questions parsed correctly");
  console.log(`  - Multiple choice: ${questions.filter(q => q.type === "multiple_choice").length}`);
  console.log(`  - True/False: ${questions.filter(q => q.type === "true_false").length}`);

  return true;
}

async function testRealProjectsDir(): Promise<boolean> {
  console.log("\n=== Testing real ~/.claude/projects existence ===\n");

  if (!existsSync(REAL_PROJECTS_DIR)) {
    console.log(`Real projects directory does not exist: ${REAL_PROJECTS_DIR}`);
    console.log("This is expected if Claude Code hasn't been used yet");
    return true;
  }

  console.log(`✓ Real projects directory exists: ${REAL_PROJECTS_DIR}`);

  // Check if we can watch it
  try {
    const watcher = watch(REAL_PROJECTS_DIR, { recursive: true }, () => {});
    watcher.close();
    console.log("✓ Can watch real projects directory");
    return true;
  } catch (err) {
    console.log(`✗ Cannot watch real projects directory: ${err}`);
    return false;
  }
}

async function main(): Promise<void> {
  console.log("Keep Thinking - Verification Tests\n");
  console.log("=".repeat(50));

  const watcherResult = await testSessionWatcher();
  const parsingResult = await testQuestionParsing();
  const realDirResult = await testRealProjectsDir();

  console.log("\n" + "=".repeat(50));
  console.log("\nResults:");
  console.log(`Session watcher:     ${watcherResult ? "PASS" : "FAIL"}`);
  console.log(`Question parsing:    ${parsingResult ? "PASS" : "FAIL"}`);
  console.log(`Real projects dir:   ${realDirResult ? "PASS" : "FAIL"}`);

  if (watcherResult && parsingResult && realDirResult) {
    console.log("\n✓ All verification tests passed");
    console.log("\nNote: The Ink UI cannot be tested without a TTY.");
    console.log("Run 'bun run start' in a terminal to verify the full UI.");
    process.exit(0);
  } else {
    console.log("\n✗ Some verification tests failed");
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Test error:", err);
  process.exit(1);
});
