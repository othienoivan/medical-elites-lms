/** Treat time as bounded, client-reported active intervals, not attendance proof. */
export function creditStudyInterval(start: unknown, end: unknown, now: number, previousEnd: number) {
  if (typeof start !== "number" || typeof end !== "number" || !Number.isSafeInteger(start) || !Number.isSafeInteger(end)
    || end <= start || end - start > 60_000 || end > now + 5_000 || now - end > 120_000) return null;
  const creditedEnd = Math.min(end, now);
  const milliseconds = Math.max(0, creditedEnd - Math.max(start, previousEnd, now - 120_000));
  return { milliseconds, end: Math.max(previousEnd, creditedEnd) };
}

export function completionSummary(lessonIds: string[], completed: Set<string>) {
  const unique = [...new Set(lessonIds)];
  return { totalLessons: unique.length, completedLessons: unique.filter(id => completed.has(id)).length };
}
