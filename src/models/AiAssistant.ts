export type AiAssistantMode =
  | "student_explain"
  | "student_summarize"
  | "student_quiz"
  | "student_feedback"
  | "tutor_questions"
  | "tutor_lesson"
  | "tutor_marking_guide"
  | "tutor_performance"
  | "curriculum_import"
  | "documentation_assistant"
  | "examination_marking";

export interface AiAssistantRequest {
  mode: AiAssistantMode;
  prompt: string;
  context?: string;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
}

export interface AiAssistantResponse {
  text: string;
  model?: string;
  requestId?: string;
  aiVersion?: string;
  inputTokens?: number;
  outputTokens?: number;
}
