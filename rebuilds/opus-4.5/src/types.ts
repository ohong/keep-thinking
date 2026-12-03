export type QuestionType = "multiple_choice" | "true_false";

export interface Question {
  type: QuestionType;
  question: string;
  options?: string[];
  answer: string;
  explanation: string;
}

export interface SessionState {
  active: boolean;
  lastActivity: number;
}

export interface LearningState {
  currentQuestionIndex: number;
  score: number;
  totalAnswered: number;
  startTime: number;
  answered: boolean;
  showingResult: boolean;
  lastAnswerCorrect: boolean | null;
}
