/** Server-only timed assessment policy. All times are Unix milliseconds. */
export function assessmentDurationMs(quiz: Record<string, unknown>): number {
  const minutes = Number(quiz.timeLimitMinutes ?? quiz.durationMinutes ?? 0);
  if (!Number.isFinite(minutes) || minutes < 0 || minutes > 7 * 24 * 60) throw new Error("Invalid assessment duration.");
  return Math.ceil(minutes * 60_000);
}

export function assessmentDeadline(quiz: Record<string, unknown>, now: number): number {
  const duration = assessmentDurationMs(quiz);
  if (!duration) throw new Error("Assessment is not timed.");
  const until = quiz.availableUntil as { toMillis?: () => number } | undefined;
  const end = typeof until?.toMillis === "function" ? until.toMillis() : Date.parse(String(until ?? ""));
  const deadline = quiz.allowLateSubmission !== true && Number.isFinite(end) ? Math.min(now + duration, end) : now + duration;
  if (deadline <= now) throw new Error("Assessment is closed.");
  return deadline;
}

export function sessionAnswers(input: unknown, questionIds: string[]) {
  if (!Array.isArray(input) || input.length > questionIds.length) throw new Error("Invalid answers.");
  const allowed = new Set(questionIds);
  const seen = new Set<string>();
  const answers = input.map(raw => {
    if (!raw || typeof raw !== "object") throw new Error("Invalid answer.");
    const {questionId, textAnswer, selectedOptionId, answer} = raw;
    const text = textAnswer ?? selectedOptionId ?? answer;
    if (typeof questionId !== "string" || !allowed.has(questionId) || seen.has(questionId) || typeof text !== "string" || text.length > 12000) throw new Error("Invalid response.");
    seen.add(questionId);
    return {questionId, textAnswer: text};
  });
  // Keep the entire draft and the final attempt below Firestore document limits.
  if (Buffer.byteLength(JSON.stringify(answers), "utf8") > 250_000) throw new Error("Assessment answers are too large.");
  return answers;
}
export function chooseSessionAnswers(session: {deadlineMs: number; answers: unknown}, now: number, submitted: unknown, questionIds: string[]) {
  return sessionAnswers(now >= session.deadlineMs ? session.answers : submitted, questionIds);
}
