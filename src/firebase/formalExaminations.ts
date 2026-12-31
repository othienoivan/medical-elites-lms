import { httpsCallable } from "firebase/functions";
import { functions } from "../config/firebase";
export interface StudentFormalExamination {
  id: string; title: string; description: string; courseUnitId: string; courseUnitTitle: string;
  examinationName: string; timeAllowed: string; durationMinutes: number; totalMarks: number;
  candidateInstructions: string; opensAt?: string | null; closesAt?: string | null; status: string;
  onlineAvailable: boolean; publicCampaign: boolean;
}
export interface StudentFormalResult {
  id: string; examinationId: string; examinationTitle: string; studentId: string; courseUnitId: string;
  status: "submitted" | "marked"; released: boolean; totalMarks: number; score?: number; percentage?: number; tutorFeedback?: string;
}
export interface FormalQuestion {
  answerKey: string; number: number; displayNumber: string; section: string; prompt: string;
  options: {label: string; text: string}[];
}
export interface FormalSession {
  sessionId: string; deadlineMs: number; serverNowMs: number; questions: FormalQuestion[]; answers: Record<string,string>;
}
export async function getFormalExaminationCatalogue() {
  return (await httpsCallable<object,{examinations:StudentFormalExamination[]}>(functions,"getStudentExaminationCatalogue")({})).data.examinations;
}
export async function getFormalExamination(examinationId:string) {
  return (await httpsCallable<{examinationId:string},{examination:StudentFormalExamination;submission:StudentFormalResult|null}>(functions,"getStudentFormalExamination")({examinationId})).data;
}
export async function getFormalExaminationResults() {
  return (await httpsCallable<object,{submissions:StudentFormalResult[]}>(functions,"getStudentFormalExaminationResults")({})).data.submissions;
}
export async function startFormalExamination(examinationId:string) {
  return (await httpsCallable<{examinationId:string},FormalSession>(functions,"startFormalExamination")({examinationId})).data;
}
export async function saveFormalAnswers(examinationId:string,sessionId:string,answers:Record<string,string>) {
  await httpsCallable(functions,"saveFormalExaminationAnswers")({examinationId,sessionId,answers});
}
export async function submitFormalExamination(examinationId:string,sessionId:string,answers:Record<string,string>,integrityEvent?:string) {
  return (await httpsCallable<object,{submission:StudentFormalResult}>(functions,"submitFormalExamination")({examinationId,sessionId,answers,integrityEvent:integrityEvent??"manual"})).data.submission;
}
export async function reviewFormalExamination(submissionId:string,action:"suggest"|"mark"|"release",score?:number,feedback?:string) {
  await httpsCallable(functions,"reviewFormalExamination")({submissionId,action,...(score===undefined?{}:{score}),...(feedback===undefined?{}:{feedback})});
}
