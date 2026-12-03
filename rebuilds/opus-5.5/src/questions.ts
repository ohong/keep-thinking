import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";

export type Question =
  | { kind: "multiple-choice"; prompt: string; options: Option[]; answer: string; explanation: string }
  | { kind: "true-false"; prompt: string; answer: boolean; explanation: string }
  | { kind: "short-answer"; prompt: string; accepted: string[]; explanation: string };

export type Option = { letter: string; text: string };

export const DEFAULT_BANK = fileURLToPath(new URL("../questions/ww2-naval-history.md", import.meta.url));

export function loadQuestions(path: string = DEFAULT_BANK): Question[] {
  return parseQuestions(readFileSync(path, "utf8"), path);
}

export function parseQuestions(markdown: string, source = "question bank"): Question[] {
  const sections = markdown.split(/^## /m).slice(1);
  if (sections.length === 0) throw new Error(`${source}: no "## " question headings found`);
  return sections.map((section, i) => parseSection(section, `${source} question ${i + 1}`));
}

function parseSection(section: string, where: string): Question {
  const lines = section.split("\n").map((l) => l.trim());
  const prompt = (lines[0] ?? "").replace(/^\d+\.\s*/, "");
  if (!prompt) throw new Error(`${where}: empty question heading`);

  const field = (name: string): string => {
    const line = lines.find((l) => l.toLowerCase().startsWith(`${name.toLowerCase()}:`));
    const value = line?.slice(name.length + 1).trim();
    if (!value) throw new Error(`${where}: missing "${name}:" line`);
    return value;
  };

  const type = field("Type");
  const answer = field("Answer");
  const explanation = field("Explanation");

  switch (type) {
    case "multiple-choice": {
      const options = lines
        .map((l) => /^([A-Z])\.\s+(.+)$/.exec(l))
        .filter((m): m is RegExpExecArray => m !== null)
        .map((m) => ({ letter: m[1]!, text: m[2]! }));
      if (options.length < 2) throw new Error(`${where}: multiple-choice needs at least two options`);
      const letter = answer.toUpperCase();
      if (!options.some((o) => o.letter === letter)) throw new Error(`${where}: answer "${answer}" is not an option`);
      return { kind: "multiple-choice", prompt, options, answer: letter, explanation };
    }
    case "true-false": {
      const value = answer.toLowerCase();
      if (value !== "true" && value !== "false") throw new Error(`${where}: true-false answer must be True or False`);
      return { kind: "true-false", prompt, answer: value === "true", explanation };
    }
    case "short-answer": {
      const accepted = answer.split("|").map((a) => a.trim()).filter(Boolean);
      if (!accepted.length) throw new Error(`${where}: short-answer needs an accepted answer`);
      return { kind: "short-answer", prompt, accepted, explanation };
    }
    default:
      throw new Error(`${where}: unknown type "${type}"`);
  }
}

const normalize = (s: string) =>
  s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Returns whether `input` is correct, plus the canonical answer text to show when it is not. */
export function grade(q: Question, input: string): { correct: boolean; answerText: string } {
  switch (q.kind) {
    case "multiple-choice": {
      const option = q.options.find((o) => o.letter === q.answer)!;
      return { correct: input.trim().toUpperCase() === q.answer, answerText: `${option.letter}. ${option.text}` };
    }
    case "true-false": {
      const given = input.trim().toLowerCase();
      const correct = (given === "t" || given === "true") === q.answer && ["t", "f", "true", "false"].includes(given);
      return { correct, answerText: q.answer ? "True" : "False" };
    }
    case "short-answer": {
      const given = normalize(input);
      return { correct: q.accepted.some((a) => normalize(a) === given), answerText: q.accepted[0]! };
    }
  }
}
