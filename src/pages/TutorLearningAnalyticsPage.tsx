import { useEffect, useMemo, useState } from "react";
import { BarChart3, BookOpen, CheckCircle2, ChevronDown, Clock, RefreshCw, Search, Users } from "lucide-react";
import TutorLayout from "../components/layout/TutorLayout";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import LearningProgress from "../components/student/LearningProgress";
import StatWidget from "../components/dashboard/StatWidget";
import useCourseUnits from "../hooks/useCourseUnits";
import useAccessScope from "../hooks/useAccessScope";
import { formatStudyTime, getTutorLearningAnalytics, type LearningStudent } from "../firebase/learningAnalytics";
import { tutorLearningSummary, tutorReportRows, type ReportOrder } from "../branding/tutorLearningReport";

const readableTime = (ms: number | null) => ms === null || !Number.isFinite(ms) || ms < 0 ? "—" : formatStudyTime(ms);

export default function TutorLearningAnalyticsPage() {
  const { courseUnits, loading: coursesLoading } = useCourseUnits(true);
  const scope = useAccessScope();
  const scopeKey = scope?.role === "tutor" ? JSON.stringify([scope.uid, scope.tenantId, scope.institutionId]) : "";
  const [selection, setSelection] = useState({ scopeKey: "", courseId: "" });
  const courseId = scopeKey && selection.scopeKey === scopeKey ? selection.courseId : "";
  const [revision, setRevision] = useState(0);
  const [search, setSearch] = useState("");
  const [order, setOrder] = useState<ReportOrder>("name");
  const key = JSON.stringify([scopeKey, courseId, revision]);
  const eligible = Boolean(scopeKey && courseId && !coursesLoading && courseUnits.some(course => course.id === courseId));
  const [result, setResult] = useState<{ key: string; rows: LearningStudent[]; error: boolean }>();

  useEffect(() => {
    if (!eligible) return;
    let active = true;
    void getTutorLearningAnalytics(courseId)
      .then(rows => { if (active) setResult({ key, rows, error: false }); })
      .catch(() => { if (active) setResult({ key, rows: [], error: true }); });
    return () => { active = false; };
  }, [eligible, key, courseId]);

  const current = eligible && result?.key === key ? result : undefined;
  const loading = eligible && !current;
  const rows = current?.rows ?? [];
  const summary = useMemo(() => tutorLearningSummary(rows), [rows]);
  const filtered = useMemo(() => tutorReportRows(rows, search, order), [rows, search, order]);

  return (
    <TutorLayout title="Learning Progress" subtitle="Review lesson completion and active study time across your courses.">
      <section className="mb-6 rounded-2xl border-t-2 border-brand-gold bg-brand-secondary p-6 text-white md:p-8">
        <div className="flex items-start gap-4"><span className="rounded-xl bg-white/10 p-3"><BarChart3 size={26} /></span><div><h2 className="text-2xl font-bold tracking-tight">Learner engagement</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-200">Select a course unit to review recorded learning activity by student, module and lesson.</p></div></div>
      </section>
      <Card className="mb-6 border border-slate-200">
        <label htmlFor="analytics-course" className="mb-2 block text-sm font-semibold text-brand-navy">Course unit</label>
        <div className="flex flex-wrap items-center gap-3">
          <select id="analytics-course" value={courseId} onChange={event => { setSelection({ scopeKey, courseId: event.target.value }); setSearch(""); setRevision(v => v + 1); }} disabled={coursesLoading || !scopeKey} className="w-full min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 sm:min-w-64">
            <option value="">{coursesLoading ? "Loading course units…" : "Select a course unit"}</option>
            {courseUnits.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
          <Button variant="outline" disabled={!eligible || loading} onClick={() => setRevision(v => v + 1)}><RefreshCw size={17} /> Refresh report</Button>
        </div>
        <p className="mt-3 text-xs leading-5 text-slate-600"><strong>Study time:</strong> Estimate of visible, active lesson use, not proof of attendance. Historical sessions and offline reading are not included. Reports include only learners returned by the authorized course report.</p>
      </Card>

      {!scopeKey ? <Card role="status" className="border border-slate-200 text-sm text-slate-600">Sign in with a tutor account to view assigned course analytics.</Card>
      : loading || coursesLoading ? <Card role="status">Loading learner progress…</Card>
      : current?.error ? <Card role="alert" className="border border-red-200 text-red-700"><p>Learning analytics could not be loaded. Check course permissions and retry.</p><Button className="mt-3" variant="outline" onClick={() => setRevision(v => v + 1)}>Retry</Button></Card>
      : !courseId || !eligible ? <Card className="border border-dashed border-slate-300 text-center"><BookOpen className="mx-auto text-slate-400" size={34} /><h3 className="mt-3 font-bold text-brand-navy">Select a course to view progress</h3></Card>
      : rows.length === 0 ? <Card className="border border-slate-200 text-center"><Users className="mx-auto text-slate-400" size={34} /><p className="mt-3 font-semibold text-brand-navy">No eligible students or recorded activity for this course yet.</p></Card>
      : <>
        <div className="mb-6 grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
          <StatWidget title="Students reported" value={summary.count} helper="Authorized course report" icon={Users} tone="academic" />
          <StatWidget title="Lesson completion" value={summary.progress.state === "ready" ? `${summary.progress.percent}%` : "—"} helper={summary.progress.state === "ready" ? `${summary.progress.completed} of ${summary.progress.total} learner-lessons` : "No verified lesson counts"} icon={CheckCircle2} tone="academic" />
          <StatWidget title="Total active study time" value={readableTime(summary.activeMs)} helper="Recorded across these learners" icon={Clock} tone="academic" />
          <StatWidget title="Learners with recorded time" value={summary.learnersWithTime ?? "—"} helper="At least one credited interval" icon={BookOpen} tone="academic" />
        </div>
        <Card className="border border-slate-200">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-xl font-bold text-brand-navy">Learner progress</h2><p className="mt-1 text-sm text-slate-500">{filtered.length} of {rows.length} students</p></div>
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <label className="relative w-full sm:w-56"><Search size={17} className="pointer-events-none absolute left-3 top-3 text-slate-400" /><input aria-label="Search learners" placeholder="Search learners" value={search} onChange={e => setSearch(e.target.value)} className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3 text-sm" /></label>
              <select aria-label="Sort learners" value={order} onChange={e => setOrder(e.target.value as ReportOrder)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm sm:w-auto"><option value="name">Name A–Z</option><option value="completion">Highest completion</option><option value="time">Most study time</option></select>
            </div>
          </div>
          {filtered.length === 0 && <p className="rounded-xl bg-slate-50 p-5 text-center text-sm text-slate-600">No learners match your search.</p>}
          <div className="space-y-3">
            {filtered.map(row => <details key={row.uid} className="group overflow-hidden rounded-xl border border-slate-200 bg-white">
              <summary className="grid cursor-pointer list-none items-center gap-3 p-4 hover:bg-slate-50 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] [&::-webkit-details-marker]:hidden">
                <span className="flex min-w-0 items-center gap-2"><ChevronDown size={16} className="shrink-0 -rotate-90 text-brand-link transition group-open:rotate-0" /><span className="break-words font-semibold text-brand-navy">{row.name}</span></span>
                <LearningProgress counts={row} label={row.name + " lesson progress"} />
                <span className="flex items-center gap-1.5 text-sm font-bold tabular-nums text-brand-link"><Clock size={16} /> {readableTime(row.activeMs)} <span className="sr-only">active study time</span></span>
              </summary>
              <div className="space-y-3 border-t border-slate-200 bg-slate-50 p-3 sm:p-5">
                {row.modules.length === 0 && <p className="text-sm text-slate-500">No published modules.</p>}
                {row.modules.map(module => <section key={module.id} className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="min-w-0 break-words font-semibold text-brand-navy">{module.title}</h3><span className="text-sm font-semibold tabular-nums text-brand-link">{readableTime(module.activeMs)}</span></div>
                  <div className="mt-3"><LearningProgress label={module.title + " lesson progress"} counts={{ totalLessons: module.lessons.length, completedLessons: module.lessons.filter(lesson => lesson.completed).length }} /></div>
                  {module.lessons.map(lesson => <div key={lesson.id} className="mt-3 flex flex-wrap items-start justify-between gap-2 border-t border-slate-100 pt-3 text-sm"><div className="min-w-0 flex-1 break-words"><p className="font-medium text-slate-800">{lesson.title}</p><span className={lesson.completed ? "text-brand-link" : "text-slate-500"}>{lesson.completed ? "Completed" : "Not completed"}</span></div><span className="shrink-0 tabular-nums text-slate-600">{readableTime(lesson.activeMs)}</span></div>)}
                </section>)}
              </div>
            </details>)}
          </div>
        </Card>
      </>}
    </TutorLayout>
  );
}
