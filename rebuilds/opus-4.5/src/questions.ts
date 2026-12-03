import { readFileSync } from "fs";
import { join } from "path";
import type { Question } from "./types.js";

export function loadQuestions(filePath?: string): Question[] {
  const questionsPath = filePath ?? join(import.meta.dirname, "..", "questions.md");
  const content = readFileSync(questionsPath, "utf-8");
  return parseQuestions(content);
}

function parseQuestions(content: string): Question[] {
  const questions: Question[] = [];
  const questionBlocks = content.replace(/\r\n/g, "\n").split(/^## Question \d+$/m).slice(1);

  for (const block of questionBlocks) {
    const question = parseQuestionBlock(block.trim());
    if (question) {
      questions.push(question);
    }
  }

  return questions;
}

function parseQuestionBlock(block: string): Question | null {
  const typeMatch = block.match(/\*\*Type:\*\*\s*(\w+)/);
  const questionMatch = block.match(/\*\*Question:\*\*\s*(.+)/);
  const answerMatch = block.match(/\*\*Answer:\*\*\s*(.+)/);
  const explanationMatch = block.match(/\*\*Explanation:\*\*\s*(.+)/);

  const typeValue = typeMatch?.[1];
  const questionValue = questionMatch?.[1];
  const answerValue = answerMatch?.[1];
  const explanationValue = explanationMatch?.[1];

  if (!typeValue || !questionValue || !answerValue || !explanationValue) {
    return null;
  }

  if (typeValue !== "multiple_choice" && typeValue !== "true_false") return null;
  const type = typeValue;
  const question = questionValue.trim();
  const answer = answerValue.trim();
  const explanation = explanationValue.trim();

  let options: string[] | undefined;
  if (type === "multiple_choice") {
    const optionsMatch = block.match(/\*\*Options:\*\*\n((?:- [A-D]\).+\n?)+)/);
    const optionsText = optionsMatch?.[1];
    if (optionsText) {
      options = optionsText
        .trim()
        .split("\n")
        .map((line) => line.replace(/^- /, "").trim());
    }
    if (!options?.some((option) => option.charAt(0) === answer)) return null;
  } else {
    if (answer !== "true" && answer !== "false") return null;
    options = ["True", "False"];
  }

  return { type, question, options, answer, explanation };
}
