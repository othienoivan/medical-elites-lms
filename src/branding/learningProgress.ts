/** Only verified server counts may be displayed as progress. */
export type ProgressCounts = { totalLessons?: number; completedLessons?: number; unavailable?: boolean };
export function learningProgress(value?: ProgressCounts) {
  if (!value || value.unavailable || !Number.isSafeInteger(value.totalLessons) ||
      !Number.isSafeInteger(value.completedLessons) || value.totalLessons! < 0 ||
      value.completedLessons! < 0 || value.completedLessons! > value.totalLessons!) return { state: "unavailable" } as const;
  const total = value.totalLessons!, completed = value.completedLessons!;
  if (!total) return { state: "empty" } as const;
  return { state: "ready", total, completed, percent: completed === total ? 100 : Math.min(99, Math.round(completed / total * 100)) } as const;
}
