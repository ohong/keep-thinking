import React from "react";
import { Box, Text } from "ink";
import type { Question } from "../types.js";

interface QuestionDisplayProps {
  question: Question;
  selectedIndex: number;
  showingResult: boolean;
  wasCorrect: boolean | null;
}

export function QuestionDisplay({
  question,
  selectedIndex,
  showingResult,
  wasCorrect,
}: QuestionDisplayProps) {
  return (
    <Box flexDirection="column" marginY={1}>
      <Text bold wrap="wrap">
        {question.question}
      </Text>

      <Box flexDirection="column" marginTop={1}>
        {question.options?.map((option, index) => {
          const isSelected = index === selectedIndex;
          const optionLetter = option.charAt(0);
          const isCorrectAnswer = question.type === "true_false"
            ? (option.toLowerCase() === "true") === (question.answer === "true")
            : optionLetter === question.answer;

          let color: string | undefined;
          let prefix = "  ";

          if (showingResult) {
            if (isCorrectAnswer) {
              color = "green";
              prefix = "✓ ";
            } else if (isSelected && !wasCorrect) {
              color = "red";
              prefix = "✗ ";
            }
          } else if (isSelected) {
            color = "cyan";
            prefix = "▸ ";
          }

          return (
            <Text key={index} color={color}>
              {prefix}
              {option}
            </Text>
          );
        })}
      </Box>

      {showingResult && (
        <Box marginTop={1}>
          <Text color={wasCorrect ? "green" : "red"} wrap="wrap">
            {wasCorrect ? "✓ Correct!" : `✗ Incorrect. The answer is ${question.answer}.`}
          </Text>
        </Box>
      )}

      {showingResult && (
        <Box marginTop={1}>
          <Text dimColor wrap="wrap">
            {question.explanation}
          </Text>
        </Box>
      )}
    </Box>
  );
}
