import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { db, functions } from "../config/firebase";

export type CompetitionEvent = {
  id: string;
  title: string;
  status: "draft" | "live" | "closed";
  order: number;
  requiredJudges?: 1 | 2;
  competitionType?: "departmental" | "interdepartmental";
  department?: string;
  rubric?: Array<{ criterion: string; maximum: number }>;
  rubricMaximum?: number;
  resultsReleased?: boolean;
  durationSeconds?: number;
};
export type Participant = {
  id: string;
  eventId: string;
  name: string;
  department: string;
  category: string;
  members?: Array<{ name: string }>;
  accessCodeHash?: string;
  theoryScore?: number;
  theoryMaximum?: number;
  theoryWeightedScore?: number;
};
export type JudgeScore = {
  id: string;
  participantId: string;
  eventId: string;
  judgeUid: string;
  judgeName: string;
  total: number;
  maximum: number;
  checklist: Array<{
    criterion: string;
    score: number;
    maximum: number;
    comment: string;
  }>;
  criticalSafetyViolation?: boolean;
};
export type AudienceScore = {
  id: string;
  participantId: string;
  eventId: string;
  userId: string;
  voterName: string;
  total: number;
  maximum: number;
  checklist?: Array<{ criterion: string; score: number; maximum: number }>;
};
export type AudienceAttempt = {
  id: string;
  eventId: string;
  userId: string;
  participantName: string;
  score: number;
  maximum: number;
};
export type SeminarResource = {
  id: string;
  title: string;
  kind: "questions" | "marking-guide" | "checklist";
  fileUrl: string;
  fileName: string;
  eventId: string;
};
export type SeminarSession = {
  id: string;
  title: string;
  date: string;
  startTime: string;
  status: "scheduled" | "open" | "closed";
};
export type SeminarAttendance = {
  id: string;
  sessionId: string;
  sessionTitle: string;
  userId: string;
  attendeeName: string;
  attendeeEmail: string;
  phoneNumber: string;
  programme: string;
  className: string;
  status: "pending" | "confirmed" | "rejected";
};
export type SeminarQuestion = {
  id: string;
  eventId: string;
  type: "mcq" | "short-answer" | "long-answer";
  prompt: string;
  options: string[];
  correctOption: string;
  markingGuide: string;
  marks: number;
  order?: number;
  durationSeconds?: number;
  published?: boolean;
};
export type SeminarQuestionAttempt = {
  id: string;
  eventId: string;
  userId: string;
  participantName: string;
  department?: string;
  answers?: Record<string, string>;
  score: number;
  maximum: number;
  pendingSubjective: boolean;
  feedback?: string;
};
export type SeminarParticipantResponse = {
  id: string;
  eventId: string;
  participantId: string;
  participantName: string;
  department?: string;
  questionId: string;
  questionPrompt: string;
  response: string;
};
export type AiSeminarMarkingDraft = {
  attemptId: string;
  score: number;
  maximum: number;
  percentage: number;
  feedback: string;
  usedMarkingGuides: boolean;
  questionMarks: Array<{
    questionId: string;
    prompt: string;
    marksAwarded: number;
    maximumMarks: number;
    feedback: string;
  }>;
};

const watch = <T>(
  name: string,
  seminarId: string,
  setter: (rows: T[]) => void,
) =>
  onSnapshot(
    query(collection(db, name), where("seminarId", "==", seminarId)),
    (snapshot) =>
      setter(
        snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as T),
      ),
  );
export const watchCompetitionEvents = (
  seminarId: string,
  set: (x: CompetitionEvent[]) => void,
) => watch("seminarEvents", seminarId, set);
export const watchParticipants = (
  seminarId: string,
  set: (x: Participant[]) => void,
) => watch("seminarParticipants", seminarId, set);
export const watchJudgeScores = (
  seminarId: string,
  set: (x: JudgeScore[]) => void,
) => watch("seminarJudgeScores", seminarId, set);
export const watchAudienceScores = (
  seminarId: string,
  set: (x: AudienceScore[]) => void,
) => watch("seminarAudienceScores", seminarId, set);
export const watchAudienceAttempts = (
  seminarId: string,
  set: (x: AudienceAttempt[]) => void,
) => watch("seminarAudienceAttempts", seminarId, set);
export const watchSeminarResources = (
  seminarId: string,
  set: (x: SeminarResource[]) => void,
) => watch("seminarResources", seminarId, set);
export const watchSeminarSessions = (
  seminarId: string,
  set: (x: SeminarSession[]) => void,
) => watch("seminarSessions", seminarId, set);
export const watchSeminarAttendance = (
  seminarId: string,
  set: (x: SeminarAttendance[]) => void,
) => watch("seminarAttendance", seminarId, set);
export const watchSeminarQuestions = (
  seminarId: string,
  set: (x: SeminarQuestion[]) => void,
) => watch("seminarQuestions", seminarId, set);
export const watchSeminarQuestionAttempts = (
  seminarId: string,
  set: (x: SeminarQuestionAttempt[]) => void,
) => watch("seminarAudienceLeaderboard", seminarId, set);
export const watchSeminarResponseSubmissions = (
  seminarId: string,
  set: (x: SeminarQuestionAttempt[]) => void,
) => watch("seminarQuestionAttempts", seminarId, set);
export const watchParticipantResponses = (
  seminarId: string,
  set: (x: SeminarParticipantResponse[]) => void,
) => watch("seminarParticipantResponses", seminarId, set);

export async function addCompetitionEvent(
  seminarId: string,
  input: Omit<CompetitionEvent, "id">,
) {
  await addDoc(collection(db, "seminarEvents"), {
    ...input,
    seminarId,
    createdAt: serverTimestamp(),
  });
}
export async function updateCompetitionEventRubric(
  eventId: string,
  rubric: Array<{ criterion: string; maximum: number }>,
) {
  await updateDoc(doc(db, "seminarEvents", eventId), {
    rubric,
    rubricMaximum: rubric.reduce((sum, item) => sum + item.maximum, 0),
    updatedAt: serverTimestamp(),
  });
}
export async function updateCompetitionEventStatus(
  eventId: string,
  status: CompetitionEvent["status"],
) {
  await updateDoc(doc(db, "seminarEvents", eventId), {
    status,
    updatedAt: serverTimestamp(),
  });
}
export async function updateCompetitionEventJudgeCount(
  eventId: string,
  requiredJudges: 1 | 2,
) {
  await updateDoc(doc(db, "seminarEvents", eventId), {
    requiredJudges,
    updatedAt: serverTimestamp(),
  });
}
export async function updateCompetitionEventDuration(
  eventId: string,
  durationSeconds: number,
) {
  await updateDoc(doc(db, "seminarEvents", eventId), {
    durationSeconds: Math.max(60, Math.min(14400, Math.round(durationSeconds))),
    updatedAt: serverTimestamp(),
  });
}
export async function releaseCompetitionEventResults(eventId: string) {
  await updateDoc(doc(db, "seminarEvents", eventId), {
    resultsReleased: true,
    updatedAt: serverTimestamp(),
  });
}
export async function addParticipant(
  seminarId: string,
  input: Omit<Participant, "id" | "accessCodeHash"> & { accessCode: string },
) {
  const { accessCode, ...team } = input;
  const bytes = new TextEncoder().encode(accessCode.trim().toUpperCase());
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  const accessCodeHash = Array.from(new Uint8Array(hash))
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("");
  await addDoc(collection(db, "seminarParticipants"), {
    ...team,
    accessCodeHash,
    seminarId,
    createdAt: serverTimestamp(),
  });
}
export async function resetParticipantAccessCode(
  participantId: string,
  accessCode: string,
) {
  const normalized = accessCode.trim().toUpperCase();
  if (normalized.length < 6)
    throw new Error("The replacement access code must contain at least 6 characters.");
  const call = httpsCallable<
    { participantId: string; accessCode: string },
    { ok: true }
  >(functions, "resetSeminarParticipantAccessCode");
  return (await call({ participantId, accessCode: normalized })).data;
}
export async function saveJudgeScore(
  seminarId: string,
  input: Omit<JudgeScore, "id">,
) {
  await setDoc(
    doc(
      db,
      "seminarJudgeScores",
      `${seminarId}_${input.participantId}_${input.judgeUid}`,
    ),
    { ...input, seminarId, createdAt: serverTimestamp() },
  );
}
export async function saveAudienceScore(
  seminarId: string,
  input: Omit<AudienceScore, "id">,
) {
  await setDoc(
    doc(
      db,
      "seminarAudienceScores",
      `${seminarId}_${input.participantId}_${input.userId}`,
    ),
    { ...input, seminarId, createdAt: serverTimestamp() },
  );
}
export async function saveAudienceAttempt(
  seminarId: string,
  input: Omit<AudienceAttempt, "id">,
) {
  await setDoc(
    doc(
      db,
      "seminarAudienceAttempts",
      `${seminarId}_${input.eventId}_${input.userId}`,
    ),
    { ...input, seminarId, createdAt: serverTimestamp() },
  );
}
export async function addSeminarResource(
  seminarId: string,
  input: Omit<SeminarResource, "id">,
) {
  await addDoc(collection(db, "seminarResources"), {
    ...input,
    seminarId,
    createdAt: serverTimestamp(),
  });
}
export async function addSeminarSession(
  seminarId: string,
  input: Omit<SeminarSession, "id">,
) {
  await addDoc(collection(db, "seminarSessions"), {
    ...input,
    seminarId,
    createdAt: serverTimestamp(),
  });
}
export async function registerSeminarAttendance(
  seminarId: string,
  input: Omit<SeminarAttendance, "id" | "status">,
) {
  await setDoc(
    doc(
      db,
      "seminarAttendance",
      `${seminarId}_${input.sessionId}_${input.userId}`,
    ),
    {
      ...input,
      seminarId,
      status: "pending",
      checkedInAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}
export async function verifySeminarAttendance(
  id: string,
  status: "confirmed" | "rejected",
) {
  const call = httpsCallable<
    { attendanceId: string; status: "confirmed" | "rejected" },
    { ok: true }
  >(functions, "verifySeminarAttendance");
  await call({ attendanceId: id, status });
}
export function watchOwnSeminarAttendance(
  seminarId: string,
  sessionId: string,
  userId: string,
  setter: (row: SeminarAttendance | null) => void,
) {
  return onSnapshot(
    doc(db, "seminarAttendance", `${seminarId}_${sessionId}_${userId}`),
    (snapshot) =>
      setter(
        snapshot.exists()
          ? ({ id: snapshot.id, ...snapshot.data() } as SeminarAttendance)
          : null,
      ),
  );
}
export function watchOwnSeminarRegistrations(
  seminarId: string,
  sessionIds: string[],
  userId: string,
  setter: (rows: SeminarAttendance[]) => void,
) {
  const rows = new Map<string, SeminarAttendance>();
  const publish = () => setter([...rows.values()]);
  const stops = sessionIds.map((sessionId) =>
    onSnapshot(
      doc(db, "seminarAttendance", `${seminarId}_${sessionId}_${userId}`),
      (snapshot) => {
        if (snapshot.exists())
          rows.set(
            snapshot.id,
            { id: snapshot.id, ...snapshot.data() } as SeminarAttendance,
          );
        else rows.delete(snapshot.id);
        publish();
      },
    ),
  );
  if (!sessionIds.length) publish();
  return () => stops.forEach((stop) => stop());
}
export async function addSeminarQuestion(
  seminarId: string,
  input: Omit<SeminarQuestion, "id">,
) {
  await addDoc(collection(db, "seminarQuestions"), {
    ...input,
    seminarId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}
export async function updateSeminarQuestion(
  questionId: string,
  input: Omit<SeminarQuestion, "id">,
) {
  await updateDoc(doc(db, "seminarQuestions", questionId), {
    ...input,
    updatedAt: serverTimestamp(),
  });
}
export async function deleteSeminarQuestion(questionId: string) {
  await deleteDoc(doc(db, "seminarQuestions", questionId));
}
export async function saveParticipantResponse(
  seminarId: string,
  input: Omit<SeminarParticipantResponse, "id">,
) {
  await setDoc(
    doc(
      db,
      "seminarParticipantResponses",
      `${seminarId}_${input.participantId}_${input.questionId}`,
    ),
    { ...input, seminarId, updatedAt: serverTimestamp() },
    { merge: true },
  );
}
export async function getPublicSeminarQuestions(
  seminarId: string,
  eventId = "",
) {
  const call = httpsCallable<
    { seminarId: string; eventId: string },
    { questions: SeminarQuestion[] }
  >(functions, "getPublicSeminarQuestions");
  return (await call({ seminarId, eventId })).data.questions;
}
export async function submitSeminarAnswers(
  seminarId: string,
  eventId: string,
  answers: Record<string, string>,
) {
  const call = httpsCallable<
    { seminarId: string; eventId: string; answers: Record<string, string> },
    { attempt: SeminarQuestionAttempt }
  >(functions, "submitSeminarAudienceAnswers");
  return (await call({ seminarId, eventId, answers })).data.attempt;
}
export async function submitParticipantAnswers(
  seminarId: string,
  eventId: string,
  teamId: string,
  accessCode: string,
  answers: Record<string, string>,
) {
  const call = httpsCallable<
    {
      seminarId: string;
      eventId: string;
      teamId: string;
      accessCode: string;
      answers: Record<string, string>;
    },
    {
      responseCount: number;
      theoryScore: number;
      theoryMaximum: 35;
    }
  >(functions, "submitSeminarParticipantAnswers", { timeout: 30000 });
  return (await call({ seminarId, eventId, teamId, accessCode, answers })).data;
}
export async function grantParticipantExtraAttempt(
  seminarId: string,
  eventId: string,
  participantId: string,
) {
  const call = httpsCallable<
    { seminarId: string; eventId: string; participantId: string },
    { ok: true }
  >(functions, "grantSeminarParticipantExtraAttempt");
  return (await call({ seminarId, eventId, participantId })).data;
}
export async function grantAudienceExtraAttempt(
  seminarId: string,
  eventId: string,
  userId: string,
) {
  const call = httpsCallable<
    { seminarId: string; eventId: string; userId: string },
    { ok: true }
  >(functions, "grantSeminarAudienceExtraAttempt");
  return (await call({ seminarId, eventId, userId })).data;
}
export async function validateParticipantAccess(
  seminarId: string,
  eventId: string,
  teamId: string,
  accessCode: string,
) {
  const call = httpsCallable<
    { seminarId: string; eventId: string; teamId: string; accessCode: string },
    { ok: true; teamName: string; questionCount: number }
  >(functions, "validateSeminarParticipantAccess", { timeout: 30000 });
  return (await call({ seminarId, eventId, teamId, accessCode })).data;
}
export async function markSeminarAnswerAttempt(input: {
  attemptId: string;
  score: number;
  maximum: number;
  feedback: string;
}) {
  const call = httpsCallable<
    typeof input,
    { attemptId: string; score: number; maximum: number }
  >(functions, "markSeminarAudienceAttempt");
  return (await call(input)).data;
}
export async function aiMarkSeminarAnswerAttempt(attemptId: string) {
  const call = httpsCallable<{ attemptId: string }, AiSeminarMarkingDraft>(
    functions,
    "aiMarkSeminarAudienceAttempt",
    { timeout: 540000 },
  );
  return (await call({ attemptId })).data;
}
