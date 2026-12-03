import { afterEach, describe, expect, setDefaultTimeout, test } from "bun:test";
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadQuestions } from "../src/questions.ts";

setDefaultTimeout(20_000);

const CLI = join(import.meta.dir, "..", "src", "cli.tsx");
const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b[()][0-9A-B]|\r/g;

const line = (entry: object) => JSON.stringify(entry) + "\n";
const userPrompt = (text: string) =>
  line({ type: "user", message: { role: "user", content: text }, cwd: "/work/demo-app", timestamp: new Date().toISOString() });
const assistantToolUse = () =>
  line({ type: "assistant", message: { role: "assistant", stop_reason: "tool_use", content: [{ type: "tool_use", id: "t1", name: "Bash", input: {} }] } });
const toolResult = () =>
  line({ type: "user", message: { role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: "ok" }] } });
const assistantEndTurn = (extra: object = {}) =>
  line({ type: "assistant", message: { role: "assistant", stop_reason: "end_turn", content: [{ type: "text", text: "done" }] }, ...extra });
const stopHookSummary = () => line({ type: "system", subtype: "stop_hook_summary" });

/**
 * Runs the real CLI inside a pseudo-terminal (macOS `script`) so Ink gets a TTY for raw-mode input.
 * `script` rejects socket stdio (which Bun.spawn pipes are), so `cat` bridges through anonymous pipes.
 */
class Harness {
  output = "";
  private proc: Bun.Subprocess<"pipe", "pipe", "pipe">;

  constructor(private projectsDir: string, args: string[] = []) {
    const cmd = ["script", "-q", "/dev/null", "bun", CLI, "--projects-dir", projectsDir, ...args].map(shellQuote).join(" ");
    const proc = Bun.spawn(["sh", "-c", `cat | ${cmd} | cat`], { stdin: "pipe", stdout: "pipe", stderr: "pipe" });
    this.proc = proc;
    void (async () => {
      const decoder = new TextDecoder();
      let raw = "";
      for await (const chunk of proc.stdout) {
        raw += decoder.decode(chunk, { stream: true });
        this.output = raw.replace(ANSI, "");
      }
    })();
  }

  mark(): number {
    return this.output.length;
  }

  async waitFor(text: string, from = 0, timeoutMs = 5000): Promise<number> {
    const start = performance.now();
    while (performance.now() - start < timeoutMs) {
      if (this.output.indexOf(text, from) !== -1) return performance.now() - start;
      await Bun.sleep(5);
    }
    throw new Error(`Timed out waiting for "${text}". Output since mark:\n${this.output.slice(from)}`);
  }

  /** Text rendered after `from` (Ink redraws the whole frame, so later frames win). */
  since(from: number): string {
    return this.output.slice(from);
  }

  press(keys: string) {
    this.proc.stdin.write(keys);
    this.proc.stdin.flush();
  }

  /** Whether the CLI process itself has exited (the shell pipeline around it outlives it). */
  async cliExited(timeoutMs = 3000): Promise<boolean> {
    const start = performance.now();
    while (performance.now() - start < timeoutMs) {
      if (Bun.spawnSync(["pgrep", "-f", `bun ${CLI} --projects-dir ${this.projectsDir}`]).exitCode !== 0) return true;
      await Bun.sleep(20);
    }
    return false;
  }

  kill() {
    Bun.spawnSync(["pkill", "-f", this.projectsDir]);
    this.proc.kill();
  }
}

const shellQuote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

let dirs: string[] = [];
let harnesses: Harness[] = [];

function projectsDir(): { root: string; transcript: (name: string) => string } {
  const root = mkdtempSync(join(tmpdir(), "keep-thinking-"));
  dirs.push(root);
  const project = join(root, "-work-demo-app");
  mkdirSync(project, { recursive: true });
  return { root, transcript: (name) => join(project, `${name}.jsonl`) };
}

function start(root: string, args: string[] = []): Harness {
  const h = new Harness(root, args);
  harnesses.push(h);
  return h;
}

afterEach(() => {
  harnesses.forEach((h) => h.kill());
  dirs.forEach((d) => rmSync(d, { recursive: true, force: true }));
  harnesses = [];
  dirs = [];
});

describe("question bank", () => {
  test("has 10 WW2 naval questions mixing all three formats", () => {
    const questions = loadQuestions();
    expect(questions).toHaveLength(10);
    expect(new Set(questions.map((q) => q.kind))).toEqual(new Set(["multiple-choice", "true-false", "short-answer"]));
  });
});

describe("session detection drives the UI", () => {
  test("enters learning mode on session start, quizzes, and exits on completion", async () => {
    const { root, transcript } = projectsDir();
    const file = transcript("11111111-aaaa");
    writeFileSync(file, "");
    const app = start(root);
    await app.waitFor("Get busy coding");
    await app.waitFor("Questions start when a Claude Code session starts working.");

    let m = app.mark();
    appendFileSync(file, userPrompt("refactor the parser"));
    const latency = await app.waitFor("Question 1/10", m);
    console.log(`question displayed ${latency.toFixed(1)}ms after the transcript write`);
    expect(app.since(m)).toContain("Time to be usefully distracted");
    expect(app.since(m)).toContain("Claude is working in demo-app (11111111)");
    expect(app.since(m)).toContain("Which US aircraft carrier was lost at the Battle of Midway");

    m = app.mark();
    app.press("C");
    await app.waitFor("✓ Correct!", m);
    await app.waitFor("Score: 1/1 correct", m);

    m = app.mark();
    app.press("\r");
    await app.waitFor("Question 2/10", m);
    app.press("f");
    await app.waitFor("✗ Incorrect. The answer is True because it was fought entirely by carrier", m);
    await app.waitFor("Score: 1/2 correct", m);

    m = app.mark();
    app.press("\r");
    await app.waitFor("Question 3/10", m);
    app.press("bismarck\r");
    await app.waitFor("✓ Correct!", m);
    await app.waitFor("Score: 2/3 correct", m);

    // Mid-turn activity keeps learning mode on.
    m = app.mark();
    appendFileSync(file, assistantToolUse() + toolResult());
    await Bun.sleep(300);
    expect(app.since(m)).not.toContain("Get busy coding");

    m = app.mark();
    appendFileSync(file, assistantEndTurn() + stopHookSummary());
    await app.waitFor("Claude Code task complete - return to your session", m);
    await app.waitFor("Get busy coding", m);
    expect(app.since(m)).toContain("Score: 2/3 correct");

    // The next turn resumes where the quiz left off.
    m = app.mark();
    appendFileSync(file, userPrompt("now add tests"));
    await app.waitFor("Time to be usefully distracted", m);
    await app.waitFor("Question 3/10", m);

    m = app.mark();
    app.press("\x1b");
    expect(await app.cliExited()).toBe(true);
  });

  test("ignores subagent end markers and history, and treats an interrupt as the end", async () => {
    const { root, transcript } = projectsDir();
    const old = transcript("22222222-old");
    writeFileSync(old, userPrompt("an old unfinished turn"));
    const past = new Date(Date.now() - 3600_000);
    utimesSync(old, past, past);
    const file = transcript("33333333-live");
    writeFileSync(file, "");

    const app = start(root);
    await app.waitFor("Get busy coding");
    await Bun.sleep(300);
    expect(app.output).not.toContain("Time to be usefully distracted");

    let m = app.mark();
    appendFileSync(file, userPrompt("go"));
    await app.waitFor("Time to be usefully distracted", m);

    m = app.mark();
    appendFileSync(file, assistantEndTurn({ isSidechain: true }));
    await Bun.sleep(300);
    expect(app.since(m)).not.toContain("Claude Code task complete");

    m = app.mark();
    appendFileSync(file, line({ type: "user", message: { role: "user", content: [{ type: "text", text: "[Request interrupted by user]" }] } }));
    await app.waitFor("Claude Code task complete - return to your session", m);
  });

  test("picks up a turn already in progress at launch, and --once exits when it ends", async () => {
    const { root, transcript } = projectsDir();
    const file = transcript("44444444-busy");
    writeFileSync(file, userPrompt("long task") + assistantToolUse());
    const app = start(root, ["--once"]);
    await app.waitFor("Time to be usefully distracted");
    appendFileSync(file, toolResult() + assistantEndTurn());
    await app.waitFor("Claude Code task complete - return to your session");
    expect(await app.cliExited()).toBe(true);
  });

  test("a busy session that goes silent past --stale is treated as finished", async () => {
    const { root, transcript } = projectsDir();
    const file = transcript("55555555-stale");
    writeFileSync(file, "");
    const app = start(root, ["--stale", "1"]);
    await app.waitFor("Get busy coding");
    const m = app.mark();
    appendFileSync(file, userPrompt("then crash"));
    await app.waitFor("Time to be usefully distracted", m);
    await app.waitFor("Claude Code task complete", m, 4000);
  });

  test("fails loudly when the projects directory is missing", async () => {
    const proc = Bun.spawn(["bun", CLI, "--projects-dir", "/nonexistent/keep-thinking"], { stderr: "pipe", stdout: "pipe" });
    expect(await proc.exited).toBe(1);
    expect(await new Response(proc.stderr).text()).toContain("Projects directory not found");
  });
});
