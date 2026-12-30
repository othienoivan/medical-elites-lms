import { useEffect, useState } from "react";
import TutorLayout from "../components/layout/TutorLayout";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import useCourseUnits from "../hooks/useCourseUnits";
import { formatStudyTime, getTutorLearningAnalytics, type LearningStudent } from "../firebase/learningAnalytics";

export default function TutorLearningAnalyticsPage() {
  const { courseUnits, loading: coursesLoading } = useCourseUnits(true);
  const [courseId, setCourseId] = useState("");
  const [rows, setRows] = useState<LearningStudent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    setRows([]);
    setError(false);
    if (!courseId) { setLoading(false); return; }
    setLoading(true);
    void getTutorLearningAnalytics(courseId).then(result => { if (active) setRows(result); })
      .catch(() => { if (active) setError(true); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [courseId, revision]);

  return <TutorLayout title="Learning Progress" subtitle="Review individual course completion and active study time.">
    <Card className="mb-5">
      <label htmlFor="analytics-course" className="mb-2 block text-sm font-semibold">Course unit</label>
      <div className="flex flex-wrap items-center gap-3">
        <select id="analytics-course" value={courseId} onChange={event => setCourseId(event.target.value)} disabled={coursesLoading} className="min-w-64 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2">
          <option value="">{coursesLoading ? "Loading course units…" : "Select a course unit"}</option>
          {courseUnits.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>
        <Button variant="outline" disabled={!courseId || loading} onClick={() => setRevision(v => v + 1)}>Refresh</Button>
      </div>
      <p className="mt-3 text-sm text-slate-600">Study time is an estimate of visible, active lesson use, not proof of attendance. Historical sessions and offline reading are not included.</p>
    </Card>
    {loading ? <Card>Loading learner progress…</Card> : error ? <Card className="text-red-700">Learning analytics could not be loaded. Check course permissions and retry.</Card> : !courseId ? null : rows.length === 0 ? <Card>No eligible students or recorded activity for this course yet.</Card> : <>
      <div className="mb-5 grid gap-4 md:grid-cols-2">
        <Card><p className="text-sm text-slate-600">Students reported</p><p className="text-2xl font-bold">{rows.length}</p></Card>
        <Card><p className="text-sm text-slate-600">Total active study time</p><p className="text-2xl font-bold">{formatStudyTime(rows.reduce((sum, row) => sum + row.activeMs, 0))}</p></Card>
      </div>
      <Card>
        <div className="mb-3 grid grid-cols-[1fr_auto] gap-3 text-sm font-semibold text-slate-600"><span>Student / completion</span><span>Active study time</span></div>
        {rows.map(row => <details key={row.uid} className="border-t border-slate-200 py-3">
          <summary className="cursor-pointer"><span className="ml-1 font-semibold">{row.name}</span><span className="float-right font-semibold text-blue-700">{formatStudyTime(row.activeMs)}</span><div className="ml-5 mt-1 text-sm text-slate-600">{row.completedLessons} / {row.totalLessons} lessons completed</div>
            {row.totalLessons > 0 && <progress className="ml-5 mt-1 h-2 w-2/3 accent-blue-700" aria-label={row.name + " completion"} value={row.completedLessons} max={row.totalLessons} />}
          </summary>
          <div className="mt-3 space-y-3 pl-5">{row.modules.map(module => <section key={module.id} className="rounded-lg bg-slate-50 p-3">
            <div className="flex justify-between gap-3 font-semibold"><span>{module.title}</span><span>{formatStudyTime(module.activeMs)}</span></div>
            {module.lessons.map(lesson => <div key={lesson.id} className="mt-2 flex justify-between gap-3 border-t border-slate-200 pt-2 text-sm"><span>{lesson.title} <span className={lesson.completed ? "text-green-700" : "text-slate-500"}>· {lesson.completed ? "Completed" : "Not completed"}</span></span><span className="whitespace-nowrap">{formatStudyTime(lesson.activeMs)}</span></div>)}
          </section>)}</div>
        </details>)}
      </Card>
    </>}
  </TutorLayout>;
}
