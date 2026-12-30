import { ArrowLeft, BookOpen, GraduationCap, Search, ClipboardCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { learningProgress } from "../branding/learningProgress";
import useCourseProgress from "../hooks/useCourseProgress";
import { useNavigate } from "react-router-dom";

import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import Container from "../components/ui/Container";
import CourseCard from "../components/ui/CourseCard";
import useCourseUnits from "../hooks/useCourseUnits";
import usePublishedCourseUnits from "../hooks/usePublishedCourseUnits";
import useStudentLearningAccess from "../hooks/useStudentLearningAccess";

export default function MyCoursesPage() {
  const navigate = useNavigate();
  const { courseUnits, loading: coursesLoading } = useCourseUnits();
  const { courseUnits: publicCourseUnits, loading: publicLoading } = usePublishedCourseUnits();
  const {
    enrollments,
    courseUnitIds,
    programmeIds,
    loading: accessLoading,
    error,
  } = useStudentLearningAccess();

  const assignedCourseUnits = useMemo(() => {
    const enrichedById = new Map(publicCourseUnits.map((courseUnit) => [courseUnit.id, courseUnit]));
    return courseUnits.filter((courseUnit) => courseUnitIds.has(courseUnit.id) || programmeIds.has(courseUnit.programmeId)).map((courseUnit) => ({ ...courseUnit, ...(enrichedById.get(courseUnit.id) ?? {}) }));
  }, [courseUnitIds, courseUnits, programmeIds, publicCourseUnits]);

  const loading = coursesLoading || publicLoading || accessLoading;
  const [search, setSearch] = useState("");
  const filtered = assignedCourseUnits.filter(course => [course.title, course.code, course.programmeTitle].some(text => text?.toLowerCase().includes(search.trim().toLowerCase())));
  const { progress, loading: progressLoading } = useCourseProgress(assignedCourseUnits.map(course => course.id), !loading && !error);

  return (
    <main className="min-h-screen bg-brand-canvas">
      <header className="border-b border-white/10 bg-brand-secondary text-white">
        <Container className="flex flex-col gap-4 py-8 md:flex-row md:items-center md:justify-between">
          <div>
            <button
              type="button"
              onClick={() => navigate("/dashboard")}
              className="mb-2 flex items-center gap-2 text-sm font-semibold text-white/80 hover:text-white hover:underline"
            >
              <ArrowLeft size={16} />
              Back to Dashboard
            </button>
            <h1 className="text-3xl font-bold tracking-tight text-white">My Course Units</h1>
            <p className="mt-2 text-slate-200">
              Course units assigned through your active academic enrolment.
            </p>
          </div>

          <Button variant="outline" onClick={() => navigate("/assessments") }><ClipboardCheck size={16} />
            View Assessments
          </Button>
        </Container>
      </header>

      <Container className="py-10">
        <section className="mb-8 grid gap-4 md:grid-cols-3">
          <SummaryCard
            icon={GraduationCap}
            label="Active Enrolments"
            value={error ? "—" : loading ? "…" : enrollments.length}
          />
          <SummaryCard
            icon={BookOpen}
            label="Assigned Course Units"
            value={error ? "—" : loading ? "…" : assignedCourseUnits.length}
          />
          <SummaryCard
            icon={ClipboardCheck}
            label="Course units with completed lessons"
            value={error ? "—" : loading || progressLoading ? "…" : assignedCourseUnits.some(c => learningProgress(progress[c.id]).state === "unavailable") ? "—" : Object.values(progress).filter(p => (p.completedLessons ?? 0) > 0).length}
          />
        </section>

        {loading ? (
          <Card>Loading your assigned course units...</Card>
        ) : error ? (
          <Card className="border-red-200 bg-red-50 text-red-800">{error}</Card>
        ) : assignedCourseUnits.length === 0 ? (
          <Card className="text-center">
            <BookOpen size={52} className="mx-auto text-slate-400" />
            <h2 className="mt-4 text-xl font-bold text-slate-950">
              No course units assigned
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-slate-600">
              Your tutor or administrator must add course units to your active
              enrolment before learning content appears here.
            </p>
          </Card>
        ) : (
          <>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-brand-navy">Assigned courses <span className="ml-1 text-sm font-normal text-slate-500">({filtered.length})</span></h2>
              <label className="relative w-full sm:max-w-xs"><Search className="pointer-events-none absolute left-3 top-3.5 text-slate-400" size={18} /><input aria-label="Search assigned courses" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search courses" className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm" /></label>
            </div>
            {filtered.length ? <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
              {filtered.map((courseUnit) => <CourseCard key={courseUnit.id} course={courseUnit} showProgress progress={progress[courseUnit.id]} progressLoading={progressLoading} />)}
            </div> : <Card className="border border-slate-200 text-center"><p>No assigned courses match your search.</p><Button variant="ghost" onClick={() => setSearch("")}>Clear search</Button></Card>}
          </>
        )}
      </Container>
    </main>
  );
}

function SummaryCard({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ElementType;
  label: string;
  value: string | number;
}) {
  return (
    <Card className="border border-slate-200">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-slate-500">{label}</p>
          <p className="mt-2 text-2xl font-bold text-slate-950">{value}</p>
        </div>
        <span className="shrink-0 rounded-xl bg-brand-soft p-3 text-brand-link"><Icon size={24} /></span>
      </div>
    </Card>
  );
}
