import { learningProgress, type ProgressCounts } from "./learningProgress";

type ReportRow = ProgressCounts & { name: string; activeMs: number };
export type ReportOrder = "name" | "completion" | "time";
export function tutorLearningSummary(rows: ReportRow[]) {
  let completed = 0, total = 0, activeMs = 0, learnersWithTime = 0, fullyCompleted = 0;
  let validCounts = true, validTime = true;
  for (const row of rows) {
    const progress = learningProgress(row);
    if (progress.state === "unavailable") validCounts = false;
    else if (progress.state === "ready") {
      completed += progress.completed; total += progress.total;
      if (progress.completed === progress.total) fullyCompleted++;
    }
    if (!Number.isFinite(row.activeMs) || row.activeMs < 0) validTime = false;
    else { activeMs += row.activeMs; if (row.activeMs > 0) learnersWithTime++; }
  }
  return {
    count: rows.length,
    progress: validCounts ? learningProgress({ totalLessons: total, completedLessons: completed }) : learningProgress(),
    fullyCompleted: validCounts ? fullyCompleted : null,
    activeMs: validTime ? activeMs : null,
    learnersWithTime: validTime ? learnersWithTime : null,
  };
}

export function tutorReportRows<T extends ReportRow>(rows: T[], query: string, order: ReportOrder): T[] {
  const term = query.trim().toLocaleLowerCase();
  const progressValue = (row: T) => { const progress = learningProgress(row); return progress.state === "ready" ? progress.completed / progress.total : -1; };
  const timeValue = (row: T) => Number.isFinite(row.activeMs) && row.activeMs >= 0 ? row.activeMs : -1;
  return rows.filter(row => row.name.toLocaleLowerCase().includes(term)).sort((a, b) =>
    (order === "completion" ? progressValue(b) - progressValue(a) : order === "time" ? timeValue(b) - timeValue(a) : 0) || a.name.localeCompare(b.name));
}
