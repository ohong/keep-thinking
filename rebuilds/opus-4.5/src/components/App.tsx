import React, { useState, useEffect, useCallback } from "react";
import { Box, Text, useInput, useApp } from "ink";
import { useSessionWatcher } from "../hooks/useSessionWatcher.js";
import { StatusBar } from "./StatusBar.js";
import { QuestionDisplay } from "./QuestionDisplay.js";
import { IdleScreen } from "./IdleScreen.js";
import type { Question, LearningState } from "../types.js";

interface AppProps {
  questions: Question[];
  projectsDir: string;
}

const initialLearningState: LearningState = {
  currentQuestionIndex: 0,
  score: 0,
  totalAnswered: 0,
  startTime: Date.now(),
  answered: false,
  showingResult: false,
  lastAnswerCorrect: null,
};

export function App({ questions, projectsDir }: AppProps) {
  const { exit } = useApp();
  const session = useSessionWatcher({ projectsDir });

  const [learning, setLearning] = useState<LearningState>(initialLearningState);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [lastSessionScore, setLastSessionScore] = useState({ score: 0, total: 0 });
  const [wasActive, setWasActive] = useState(false);

  const currentQuestion = questions[learning.currentQuestionIndex % questions.length];
  const optionCount = currentQuestion?.options?.length ?? 2;

  // Reset learning state when session becomes active
  useEffect(() => {
    if (session.active && !wasActive) {
      setLearning({
        ...initialLearningState,
        startTime: Date.now(),
      });
      setSelectedIndex(0);
      setElapsedTime(0);
    } else if (!session.active && wasActive) {
      // Session ended - save score
      setLastSessionScore({
        score: learning.score,
        total: learning.totalAnswered,
      });
    }
    setWasActive(session.active);
  }, [session.active, wasActive, learning.score, learning.totalAnswered]);

  // Update elapsed time
  useEffect(() => {
    if (!session.active) return;

    const interval = setInterval(() => {
      setElapsedTime(Date.now() - learning.startTime);
    }, 1000);

    return () => clearInterval(interval);
  }, [session.active, learning.startTime]);

  const submitAnswer = useCallback(() => {
    if (learning.showingResult) {
      // Move to next question
      setLearning((prev) => ({
        ...prev,
        currentQuestionIndex: prev.currentQuestionIndex + 1,
        showingResult: false,
        answered: false,
        lastAnswerCorrect: null,
      }));
      setSelectedIndex(0);
      return;
    }

    const selectedOption = currentQuestion?.options?.[selectedIndex];
    if (!selectedOption || !currentQuestion) return;

    let isCorrect = false;
    if (currentQuestion.type === "true_false") {
      const selectedValue = selectedOption.toLowerCase() === "true";
      const correctValue = currentQuestion.answer === "true";
      isCorrect = selectedValue === correctValue;
    } else {
      const selectedLetter = selectedOption.charAt(0);
      isCorrect = selectedLetter === currentQuestion.answer;
    }

    setLearning((prev) => ({
      ...prev,
      answered: true,
      showingResult: true,
      lastAnswerCorrect: isCorrect,
      score: prev.score + (isCorrect ? 1 : 0),
      totalAnswered: prev.totalAnswered + 1,
    }));
  }, [learning.showingResult, currentQuestion, selectedIndex]);

  useInput((input, key) => {
    if (input === "q") {
      exit();
      return;
    }

    if (!session.active) return;

    if (learning.showingResult && !key.return) return;

    if (key.upArrow) {
      setSelectedIndex((prev) => (prev - 1 + optionCount) % optionCount);
    } else if (key.downArrow) {
      setSelectedIndex((prev) => (prev + 1) % optionCount);
    } else if (key.return) {
      submitAnswer();
    } else if (input >= "1" && input <= "4") {
      const index = parseInt(input, 10) - 1;
      if (index < optionCount) {
        setSelectedIndex(index);
      }
    } else if (input.toLowerCase() === "a") {
      setSelectedIndex(0);
    } else if (input.toLowerCase() === "b") {
      setSelectedIndex(1);
    } else if (input.toLowerCase() === "c" && optionCount > 2) {
      setSelectedIndex(2);
    } else if (input.toLowerCase() === "d" && optionCount > 3) {
      setSelectedIndex(3);
    }
  });

  if (!session.active) {
    return <IdleScreen lastScore={lastSessionScore.score} lastTotal={lastSessionScore.total} />;
  }

  if (!currentQuestion) {
    return (
      <Box>
        <Text color="red">No questions loaded</Text>
      </Box>
    );
  }

  return (
    <Box flexDirection="column" padding={1}>
      <StatusBar
        active={session.active}
        elapsedTime={elapsedTime}
        score={learning.score}
        totalAnswered={learning.totalAnswered}
      />

      <QuestionDisplay
        question={currentQuestion}
        selectedIndex={selectedIndex}
        showingResult={learning.showingResult}
        wasCorrect={learning.lastAnswerCorrect}
      />

      <Box marginTop={1}>
        <Text dimColor>
          {learning.showingResult
            ? "Press Enter to continue"
            : "Use ↑↓ or A-D to select, Enter to submit"}
        </Text>
      </Box>
    </Box>
  );
}
