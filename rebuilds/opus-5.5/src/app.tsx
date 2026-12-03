import { Box, Text, useApp, useInput } from "ink";
import React, { useEffect, useReducer, useState } from "react";
import type { Session } from "./detector.ts";
import { grade, type Question } from "./questions.ts";

export const STATUS_IDLE = "Get busy coding";
export const STATUS_LEARNING = "Time to be usefully distracted";
export const TASK_COMPLETE = "Claude Code task complete - return to your session";

type Phase = { kind: "asking"; input: string } | { kind: "result"; correct: boolean; answerText: string };

type State = {
  /** The one session being followed; others are ignored until it finishes. */
  tracked: Session | null;
  completed: { project: string; durationMs: number } | null;
  questionIndex: number;
  phase: Phase;
  correct: number;
  answered: number;
};

type Action =
  | { type: "sessions"; sessions: Session[]; now: number }
  | { type: "type"; text: string }
  | { type: "backspace" }
  | { type: "submit"; question: Question; input: string }
  | { type: "next"; count: number };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "sessions": {
      if (state.tracked) {
        const current = action.sessions.find((s) => s.id === state.tracked!.id);
        if (current?.busy) return { ...state, tracked: current };
        return {
          ...state,
          tracked: null,
          completed: { project: state.tracked.project, durationMs: action.now - state.tracked.busySince },
        };
      }
      const next = action.sessions.filter((s) => s.busy).sort((a, b) => b.busySince - a.busySince)[0];
      return next ? { ...state, tracked: next, completed: null } : state;
    }
    case "type":
      return state.phase.kind === "asking" ? { ...state, phase: { kind: "asking", input: state.phase.input + action.text } } : state;
    case "backspace":
      return state.phase.kind === "asking" ? { ...state, phase: { kind: "asking", input: state.phase.input.slice(0, -1) } } : state;
    case "submit": {
      const { correct, answerText } = grade(action.question, action.input);
      return {
        ...state,
        phase: { kind: "result", correct, answerText },
        correct: state.correct + (correct ? 1 : 0),
        answered: state.answered + 1,
      };
    }
    case "next":
      return { ...state, questionIndex: (state.questionIndex + 1) % action.count, phase: { kind: "asking", input: "" } };
  }
}

export type AppProps = {
  questions: Question[];
  subscribe: (listener: (sessions: Session[]) => void) => () => void;
  projectsDir: string;
  exitOnComplete: boolean;
};

export function App({ questions, subscribe, projectsDir, exitOnComplete }: AppProps) {
  const { exit } = useApp();
  const [state, dispatch] = useReducer(reducer, {
    tracked: null,
    completed: null,
    questionIndex: 0,
    phase: { kind: "asking", input: "" },
    correct: 0,
    answered: 0,
  });
  const [now, setNow] = useState(Date.now());

  useEffect(() => subscribe((sessions) => dispatch({ type: "sessions", sessions, now: Date.now() })), [subscribe]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (exitOnComplete && state.completed) {
      const t = setTimeout(() => exit(), 50);
      return () => clearTimeout(t);
    }
  }, [exitOnComplete, state.completed, exit]);

  const learning = state.tracked !== null;
  const question = questions[state.questionIndex]!;

  useInput((input, key) => {
    if (!learning) {
      if (input === "q" || key.escape) exit();
      return;
    }
    if (key.escape) return exit();
    const { phase } = state;
    if (phase.kind === "result") {
      if (key.return || input === " ") dispatch({ type: "next", count: questions.length });
      return;
    }
    switch (question.kind) {
      case "multiple-choice": {
        const letter = input.toUpperCase();
        if (question.options.some((o) => o.letter === letter)) dispatch({ type: "submit", question, input: letter });
        return;
      }
      case "true-false": {
        const v = input.toLowerCase();
        if (v === "t" || v === "f") dispatch({ type: "submit", question, input: v });
        return;
      }
      case "short-answer": {
        if (key.backspace || key.delete) return dispatch({ type: "backspace" });
        if (key.ctrl || key.meta) return;
        // A pasted or fast-typed chunk can arrive whole, e.g. "bismarck\r".
        const text = key.return ? "" : input.replace(/[\r\n]/g, "");
        if (text) dispatch({ type: "type", text });
        const answer = phase.input + text;
        if ((key.return || /[\r\n]$/.test(input)) && answer.trim()) dispatch({ type: "submit", question, input: answer });
        return;
      }
    }
  });

  const elapsed = state.tracked ? now - state.tracked.busySince : (state.completed?.durationMs ?? 0);

  return (
    <Box flexDirection="column" borderStyle="round" borderColor={learning ? "magenta" : "gray"} paddingX={1}>
      <Box justifyContent="space-between">
        <Text bold color={learning ? "magenta" : "green"}>
          {learning ? "● " + STATUS_LEARNING : "○ " + STATUS_IDLE}
        </Text>
        <Text>
          Score: {state.correct}/{state.answered} correct  ⏱ {formatDuration(elapsed)}
        </Text>
      </Box>
      <Text dimColor>
        {state.tracked
          ? `Claude is working in ${state.tracked.project} (${state.tracked.id.slice(0, 8)})`
          : `Watching ${projectsDir}`}
      </Text>
      <Box marginTop={1} flexDirection="column">
        {learning ? (
          <QuestionView question={question} number={state.questionIndex + 1} total={questions.length} phase={state.phase} />
        ) : state.completed ? (
          <Text color="green" bold>
            {TASK_COMPLETE}
          </Text>
        ) : (
          <Text>Questions start when a Claude Code session starts working.</Text>
        )}
      </Box>
      <Box marginTop={1}>
        <Text dimColor>{learning ? "Esc or Ctrl+C to quit" : "q, Esc or Ctrl+C to quit"}</Text>
      </Box>
    </Box>
  );
}

const KIND_LABEL: Record<Question["kind"], string> = {
  "multiple-choice": "Multiple choice",
  "true-false": "True or false",
  "short-answer": "Short answer",
};

function QuestionView({ question, number, total, phase }: { question: Question; number: number; total: number; phase: Phase }) {
  return (
    <Box flexDirection="column">
      <Text dimColor>
        Question {number}/{total} · {KIND_LABEL[question.kind]}
      </Text>
      <Text bold>{question.prompt}</Text>
      {question.kind === "multiple-choice" &&
        question.options.map((o) => (
          <Text key={o.letter}>
            {"  "}
            {o.letter}) {o.text}
          </Text>
        ))}
      <Box marginTop={1}>
        {phase.kind === "result" ? (
          <Box flexDirection="column">
            {phase.correct ? (
              <Text color="green">✓ Correct!</Text>
            ) : (
              <Text color="red">
                ✗ Incorrect. The answer is {phase.answerText} because {question.explanation}
              </Text>
            )}
            <Text dimColor>Press Enter for the next question</Text>
          </Box>
        ) : question.kind === "multiple-choice" ? (
          <Text dimColor>Press {question.options.map((o) => o.letter).join(", ")}</Text>
        ) : question.kind === "true-false" ? (
          <Text dimColor>Press T or F</Text>
        ) : (
          <Text>
            <Text color="cyan">› </Text>
            {phase.input}
            <Text inverse> </Text>
            <Text dimColor>  (Enter to submit)</Text>
          </Text>
        )}
      </Box>
    </Box>
  );
}

function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mmss = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return h > 0 ? `${h}:${mmss}` : mmss;
}
