type RecordData = Record<string, unknown>;
function record(value: unknown): RecordData {
  return value && typeof value === "object" && !Array.isArray(value) ? value as RecordData : {};
}
function text(value: unknown): string { return typeof value === "string" ? value.trim() : ""; }
function normalized(value: unknown): string { return text(value).toLowerCase(); }
function list(value: unknown): unknown[] { return Array.isArray(value) ? value : []; }
function pick(data: RecordData, keys: string[]): RecordData {
  return Object.fromEntries(keys.filter(key => data[key] !== undefined).map(key => [key, data[key]]));
}
export function studentQuizProjection(id: string, quiz: RecordData) {
  return {
    ...pick(quiz, ["title", "description", "assessmentType", "assessmentCode", "weightPercentage", "programmeId", "programmeTitle", "courseUnitId", "courseUnitTitle", "moduleId", "moduleTitle", "lessonId", "lessonTitle", "totalMarks", "passMark", "timeLimitMinutes", "durationMinutes", "requiresPassForProgression", "allowRetakesUntilPass", "attemptsAllowed", "randomizeQuestions", "randomizeOptions", "showFeedbackImmediately", "status", "availableFrom", "availableUntil", "requiresPassword", "isArchived", "allowLateSubmission"]),
    id,
    questions: list(quiz.questions).map(ref => pick(record(ref), ["id", "questionId", "order", "marks"])),
  };
}
export function studentQuestionProjection(id: string, source: RecordData) {
  return {
    ...pick(source, ["topic", "subtopic", "type", "difficulty", "bloomLevel", "questionText", "marks", "estimatedTimeMinutes"]),
    id,
    options: list(source.options).map(option => pick(record(option), ["id", "label", "text"])),
  };
}
export function gradeQuiz(quiz: RecordData, questions: Map<string, RecordData>, submitted: unknown) {
  const refs = list(quiz.questions).map(record);
  if (!refs.length || refs.length > 300) throw new Error("Invalid quiz question list.");
  const ids = new Set<string>();
  const responses = new Map<string, string>();
  for (const raw of list(submitted)) {
    const answer = record(raw);
    const id = text(answer.questionId);
    if (!id || responses.has(id)) throw new Error("Duplicate or invalid response.");
    responses.set(id, text(answer.textAnswer ?? answer.selectedOptionId).slice(0, 12000));
  }
  let totalMarks = 0;
  let score = 0;
  let hasSubjective = false;
  const answers = refs.map(ref => {
    const questionId = text(ref.questionId);
    const question = questions.get(questionId);
    const marks = Number(ref.marks);
    if (!questionId || ids.has(questionId) || !question || !Number.isFinite(marks) || marks <= 0) throw new Error("Invalid or missing quiz question.");
    ids.add(questionId);
    totalMarks += marks;
    const answer = responses.get(questionId) ?? "";
    const type = text(question.type);
    const subjective = type === "essay" || type === "short-answer";
    hasSubjective ||= subjective;
    const key = normalized(question.correctAnswer);
    const selected = normalized(answer);
    const options = list(question.options).map(record);
    const chosen = options.find(option => [option.id, option.label, option.text].some(value => normalized(value) === selected));
    const optionMatches = Boolean(chosen && [chosen.id, chosen.label, chosen.text].some(value => normalized(value) === key));
    if (!subjective && !key) throw new Error("Quiz contains an objective question with no answer key.");
    const isCorrect = !subjective && Boolean(selected && key && (selected === key || optionMatches));
    const marksAwarded = isCorrect ? marks : 0;
    score += marksAwarded;
    return { questionId, selectedOptionId: answer, textAnswer: answer, isCorrect, marksAwarded };
  });
  for (const id of responses.keys()) if (!ids.has(id)) throw new Error("Response does not belong to this quiz.");
  return { answers, score, totalMarks, percentage: Math.round(score / totalMarks * 10000) / 100, hasSubjective };
}
export function enrollmentGrantsAccess(data: RecordData): boolean {
  const approval = normalized(data.approvalStatus);
  const status = normalized(data.status);
  const inactive = ["pending","rejected","withdrawn","transferred","deleted","suspended","deferred","inactive","cancelled","expired","revoked"];
  if ((approval && approval !== "approved") || inactive.includes(status) || data.active === false) return false;
  return ["active","approved","enrolled","accepted","completed"].includes(status) || (!status && (approval === "approved" || data.active === true));
}

/** A linked question may not come from an unrelated course or institutional
 * question bank. Historical records without placement require explicit shared
 * ownership; legacy records with placement can match the same course. */
export function questionBelongsToQuiz(question: RecordData, quiz: RecordData, courseId: string): boolean {
  const questionCourse = text(question.courseUnitId ?? question.courseId);
  if (questionCourse && questionCourse !== courseId) return false;
  const questionModule = text(question.moduleId);
  const quizModule = text(quiz.moduleId);
  if (questionModule && quizModule && questionModule !== quizModule) return false;
  const questionTenant = text(question.tenantId ?? question.institutionId);
  const quizTenant = text(quiz.tenantId ?? quiz.institutionId);
  if (questionTenant && quizTenant && questionTenant !== quizTenant) return false;
  const owners = [quiz.ownerUserId, quiz.createdByUid, quiz.createdBy, quiz.tutorUid, ...list(quiz.assignedTutorIds)].map(text).filter(Boolean);
  const questionOwners = [question.ownerUserId, question.createdByUid, question.createdBy, ...list(question.assignedTutorIds)].map(text).filter(Boolean);
  return owners.some(owner => questionOwners.includes(owner)) || Boolean(questionCourse === courseId && questionTenant && questionTenant === quizTenant);
}
