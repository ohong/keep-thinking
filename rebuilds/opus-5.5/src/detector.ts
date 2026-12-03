import { closeSync, existsSync, fstatSync, openSync, readdirSync, readSync, statSync, watch, type FSWatcher } from "node:fs";
import { basename, dirname, join } from "node:path";

/**
 * What one transcript line says about whether Claude is working:
 * - "start": the user sent a real prompt, so Claude starts a turn
 * - "activity": Claude or a tool is mid-turn (assistant output, tool results)
 * - "end": the turn finished (end_turn, stop hook summary, user interrupt)
 */
export type Signal = "start" | "activity" | "end" | null;

export type Session = {
  id: string;
  file: string;
  project: string;
  busy: boolean;
  /** When the current busy period began (ms epoch); meaningful only while busy. */
  busySince: number;
};

type Tracked = Session & { offset: number; partial: Buffer; lastWrite: number };

const END_STOP_REASONS = new Set(["end_turn", "stop_sequence"]);
const END_SYSTEM_SUBTYPES = new Set(["stop_hook_summary", "turn_duration"]);
const LOCAL_COMMAND_MARKERS = ["<command-name>", "<local-command-stdout>", "<local-command-caveat>", "<local-command-stderr>"];
const INTERRUPT_PREFIX = "[Request interrupted by user";
const REPLAY_BYTES = 1024 * 1024;

export function classify(entry: unknown): Signal {
  if (typeof entry !== "object" || entry === null) return null;
  const e = entry as Record<string, unknown>;
  if (e.isSidechain === true) return null;

  if (e.type === "system") {
    return END_SYSTEM_SUBTYPES.has(String(e.subtype)) ? "end" : null;
  }

  const message = e.message as { stop_reason?: unknown; content?: unknown } | undefined;
  if (e.type === "assistant") {
    return END_STOP_REASONS.has(String(message?.stop_reason)) ? "end" : "activity";
  }

  if (e.type === "user") {
    if (e.isMeta === true || e.isCompactSummary === true) return null;
    const content = message?.content;
    const texts: string[] = [];
    if (typeof content === "string") texts.push(content);
    else if (Array.isArray(content)) {
      for (const block of content) {
        if (block?.type === "tool_result") return "activity";
        if (block?.type === "text" && typeof block.text === "string") texts.push(block.text);
      }
    }
    const text = texts.join("\n").trim();
    if (!text) return null;
    if (text.startsWith(INTERRUPT_PREFIX)) return "end";
    if (LOCAL_COMMAND_MARKERS.some((m) => text.includes(m))) return null;
    return "start";
  }

  return null;
}

export type MonitorOptions = {
  projectsDir: string;
  /** A busy session with no transcript writes for this long is treated as finished (crash, kill, lost end marker). */
  staleMs: number;
  onChange: (sessions: Session[]) => void;
};

export class SessionMonitor {
  private files = new Map<string, Tracked>();
  private watcher: FSWatcher | undefined;
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(private opts: MonitorOptions) {}

  start(): void {
    const { projectsDir } = this.opts;
    if (!existsSync(projectsDir) || !statSync(projectsDir).isDirectory()) {
      throw new Error(`Projects directory not found: ${projectsDir}`);
    }
    for (const file of findTranscripts(projectsDir)) this.track(file, true);
    this.watcher = watch(projectsDir, { recursive: true }, (_event, filename) => {
      if (!filename) return;
      const file = join(projectsDir, filename.toString());
      if (isTranscript(file)) this.read(file);
    });
    this.timer = setInterval(() => this.expireStale(), 1000);
    this.emit();
  }

  stop(): void {
    this.watcher?.close();
    if (this.timer) clearInterval(this.timer);
  }

  sessions(): Session[] {
    return [...this.files.values()].map(({ id, file, project, busy, busySince }) => ({ id, file, project, busy, busySince }));
  }

  /** Existing files start at their end; recently written ones replay their tail to recover in-progress turns. */
  private track(file: string, existing: boolean): Tracked {
    const stat = statSync(file);
    const t: Tracked = {
      id: basename(file, ".jsonl"),
      file,
      project: projectName(file),
      busy: false,
      busySince: 0,
      offset: existing ? stat.size : 0,
      partial: Buffer.alloc(0),
      lastWrite: stat.mtimeMs,
    };
    this.files.set(file, t);
    if (existing && Date.now() - stat.mtimeMs < this.opts.staleMs && stat.size > 0) {
      const start = Math.max(0, stat.size - REPLAY_BYTES);
      const tail = readTail(file, start, stat.size);
      const newline = tail.lastIndexOf(0x0a);
      if (newline >= 0 || start === 0) t.partial = tail.subarray(newline + 1);
      const lines = tail.subarray(0, newline + 1).toString("utf8").split("\n");
      if (start > 0) lines.shift();
      for (const line of lines) this.apply(t, line, true);
    }
    return t;
  }

  private read(file: string): void {
    let t = this.files.get(file);
    if (!t) {
      if (!existsSync(file)) return;
      t = this.track(file, false);
    }
    let size: number;
    try {
      size = statSync(file).size;
    } catch {
      return;
    }
    if (size < t.offset) {
      t.offset = 0;
      t.partial = Buffer.alloc(0);
    }
    if (size === t.offset) return;

    const fd = openSync(file, "r");
    try {
      const end = Math.max(size, fstatSync(fd).size);
      const chunk = Buffer.alloc(end - t.offset);
      const n = readSync(fd, chunk, 0, chunk.length, t.offset);
      t.offset += n;
      const data = Buffer.concat([t.partial, chunk.subarray(0, n)]);
      const lastNewline = data.lastIndexOf(0x0a);
      t.partial = data.subarray(lastNewline + 1);
      t.lastWrite = Date.now();
      const wasBusy = t.busy;
      if (lastNewline >= 0) {
        for (const line of data.subarray(0, lastNewline).toString("utf8").split("\n")) this.apply(t, line, false);
      }
      if (t.busy !== wasBusy) this.emit();
    } finally {
      closeSync(fd);
    }
  }

  private apply(t: Tracked, line: string, replay: boolean): void {
    if (!line.trim()) return;
    let entry: unknown;
    try {
      entry = JSON.parse(line);
    } catch {
      return;
    }
    if (typeof entry !== "object" || entry === null) return;
    const cwd = (entry as { cwd?: unknown }).cwd;
    if (typeof cwd === "string" && cwd) t.project = basename(cwd);
    const signal = classify(entry);
    if (signal === "end") t.busy = false;
    else if ((signal === "start" || signal === "activity") && !t.busy) {
      t.busy = true;
      const ts = replay ? Date.parse(String((entry as { timestamp?: unknown }).timestamp)) : NaN;
      t.busySince = Number.isFinite(ts) ? ts : Date.now();
    }
  }

  private expireStale(): void {
    const now = Date.now();
    let changed = false;
    for (const t of this.files.values()) {
      if (t.busy && now - t.lastWrite > this.opts.staleMs) {
        t.busy = false;
        changed = true;
      }
    }
    if (changed) this.emit();
  }

  private emit(): void {
    this.opts.onChange(this.sessions());
  }
}

function isTranscript(file: string): boolean {
  return file.endsWith(".jsonl") && !file.split("/").includes("subagents");
}

function findTranscripts(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "subagents") out.push(...findTranscripts(path));
    } else if (isTranscript(path)) out.push(path);
  }
  return out;
}

function readTail(file: string, start: number, end: number): Buffer {
  const fd = openSync(file, "r");
  try {
    const buf = Buffer.alloc(end - start);
    const n = readSync(fd, buf, 0, buf.length, start);
    return buf.subarray(0, n);
  } finally {
    closeSync(fd);
  }
}

/** Fallback until a transcript line reveals its cwd: the folder name, e.g. "-Users-me-dev-app". */
function projectName(file: string): string {
  return basename(dirname(file));
}
