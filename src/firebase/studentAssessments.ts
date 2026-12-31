import { httpsCallable } from "firebase/functions";

import { functions } from "../config/firebase";
import type { Question } from "../models/Question";
import type { Quiz } from "../models/Quiz";

export interface TimedAssessmentSession {
  sessionId: string; startedAtMs: number; deadlineMs: number; serverNowMs: number; answers: {questionId: string; textAnswer: string}[];
}
export interface StudentAssessmentPackage {
  session?: TimedAssessmentSession;
  quiz: Quiz;
  questions: Question[];
}

export async function getStudentAssessmentPackage(
  quizId: string, options: { metadataOnly?: boolean; validatePassword?: boolean; accessPassword?: string } = {}
): Promise<StudentAssessmentPackage> {
  const callable = httpsCallable<
    { quizId: string; metadataOnly?: boolean; validatePassword?: boolean; accessPassword?: string },
    StudentAssessmentPackage
  >(functions, "getStudentAssessmentPackage");

  const result = await callable({ quizId, ...options });

  return {
    quiz: result.data.quiz,
    session: result.data.session,
    questions: Array.isArray(result.data.questions)
      ? result.data.questions
      : [],
  };
}


export async function saveTimedAssessmentAnswers(quizId: string, sessionId: string, answers: {questionId: string; answer: string}[]) {
  await httpsCallable(functions, "saveTimedAssessmentAnswers")({quizId, sessionId, answers});
}
