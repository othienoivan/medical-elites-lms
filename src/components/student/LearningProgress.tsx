import { CheckCircle2 } from "lucide-react";
import { learningProgress, type ProgressCounts } from "../../branding/learningProgress";

export default function LearningProgress({ counts, loading, label = "Lesson progress", compact = false }: {
  counts?: ProgressCounts; loading?: boolean; label?: string; compact?: boolean;
}) {
  const data = learningProgress(counts);
  if (loading) return <p role="status" className="text-xs text-slate-500">Loading progress…</p>;
  if (data.state !== "ready") return <p className="text-xs text-slate-500">{data.state === "empty" ? "No published lessons yet" : "Progress unavailable"}</p>;
  return <div className="min-w-0">
    <div className="mb-2 flex flex-wrap items-center justify-between gap-1 text-xs font-semibold text-slate-600">
      <span>{label}</span><span className="flex items-center gap-1 font-bold tabular-nums text-brand-link">{data.percent === 100 && <CheckCircle2 size={14} aria-hidden="true" />}{data.percent}%</span>
    </div>
    <progress aria-label={label} aria-valuetext={`${data.completed} of ${data.total} lessons completed`} value={data.completed} max={data.total} className="student-progress h-2 w-full overflow-hidden rounded-full" />
    {!compact && <p className="mt-1 text-xs text-slate-500">{data.completed} of {data.total} lessons completed</p>}
  </div>;
}
