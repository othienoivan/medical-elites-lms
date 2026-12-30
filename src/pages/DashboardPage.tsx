import {
  ArrowRight,
  Bell,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  MessageCircle,
  PlayCircle,
  Sparkles,
  Stethoscope,
  Store,
  TrendingUp,
  WalletCards,
} from "lucide-react";
import { useMemo } from "react";
import { useNavigate } from "react-router-dom";

import ActivityFeed from "../components/dashboard/ActivityFeed";
import DailyBrief from "../components/dashboard/DailyBrief";
import DashboardShell from "../components/dashboard/DashboardShell";
import DashboardWidget from "../components/dashboard/DashboardWidget";
import MediInsight from "../components/dashboard/MediInsight";
import MyDay from "../components/dashboard/MyDay";
import QuickActions from "../components/dashboard/QuickActions";
import StatWidget from "../components/dashboard/StatWidget";
import WidgetGrid from "../components/dashboard/WidgetGrid";
import Button from "../components/ui/Button";
import LearningProgress from "../components/student/LearningProgress";
import useCourseProgress from "../hooks/useCourseProgress";
import useAuth from "../hooks/useAuth";
import useCourseUnits from "../hooks/useCourseUnits";
import useMessages from "../hooks/useMessages";
import useNotifications from "../hooks/useNotifications";
import useQuizAttempts from "../hooks/useQuizAttempts";
import useQuizzes from "../hooks/useQuizzes";
import useStudentLearningAccess from "../hooks/useStudentLearningAccess";
import useStudentLearningOverview from "../hooks/useStudentLearningOverview";
import useTimetable from "../hooks/useTimetable";

function currentDayName() {
  return new Intl.DateTimeFormat("en-US", { weekday: "long" }).format(new Date());
}

export default function DashboardPage() {
  const { currentUser, userProfile } = useAuth();
  const navigate = useNavigate();
  const { quizzes, loading: quizzesLoading } = useQuizzes();
  const { courseUnits, loading: courseUnitsLoading } = useCourseUnits();
  const { attempts, loading: attemptsLoading } = useQuizAttempts();
  const { entries: timetableEntries, loading: timetableLoading } = useTimetable();
  const { conversations, loading: messagesLoading } = useMessages();
  const { notifications, unreadCount, loading: notificationsLoading } = useNotifications();
  const {
    courseUnitIds,
    programmeIds,
    loading: accessLoading,
    error: accessError,
    canAccessQuiz,
  } = useStudentLearningAccess();
  const { overallProgress, activity: academicActivity, loading: overviewLoading, error: overviewError } = useStudentLearningOverview();

  const assignedCourseUnits = useMemo(
    () =>
      courseUnits.filter(
        (courseUnit) =>
          courseUnitIds.has(courseUnit.id) ||
          programmeIds.has(courseUnit.programmeId)
      ),
    [courseUnitIds, courseUnits, programmeIds]
  );

  const visibleCourseUnits = assignedCourseUnits.slice(0, 4);
  const coursesReady = !courseUnitsLoading && !accessLoading && !accessError;
  const { progress, loading: progressLoading } = useCourseProgress(visibleCourseUnits.map(course => course.id), coursesReady);

  const completedAssessmentKeys = useMemo(() => {
    const keys = new Set<string>();
    attempts.forEach((attempt) => {
      if (attempt.quizId) keys.add(`id:${attempt.quizId}`);
      const title = attempt.quizTitle?.trim().toLowerCase();
      if (title) keys.add(`title:${title}`);
    });
    return keys;
  }, [attempts]);

  const availableQuizzes = useMemo(
    () =>
      quizzes.filter((quiz) => {
        const completed =
          completedAssessmentKeys.has(`id:${quiz.id}`) ||
          completedAssessmentKeys.has(`title:${quiz.title.trim().toLowerCase()}`);
        return quiz.status === "published" && canAccessQuiz(quiz) && !quiz.isArchived && !completed;
      }),
    [canAccessQuiz, completedAssessmentKeys, quizzes]
  );

  const todaySchedule = useMemo(() => {
    const day = currentDayName().toLowerCase();
    return timetableEntries
      .filter(
        (entry) =>
          entry.status === "scheduled" &&
          entry.dayOfWeek.toLowerCase() === day &&
          courseUnitIds.has(entry.courseUnitId)
      )
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
      .slice(0, 5)
      .map((entry) => ({
        id: entry.id,
        time: entry.startTime,
        title: entry.courseUnitTitle,
        meta: entry.venue || "Venue to be confirmed",
      }));
  }, [courseUnitIds, timetableEntries]);

  const recentActivity = useMemo(() => {
    if (academicActivity.length > 0) return academicActivity.slice(0, 6).map((item) => ({ id: item.id, title: item.title, detail: item.detail }));
    const attemptItems = attempts.slice(0, 3).map((attempt) => ({ id: `attempt-${attempt.id}`, title: `${attempt.quizTitle || "Assessment"} submitted`, detail: `${Math.round(attempt.finalPercentage ?? attempt.percentage ?? 0)}% recorded` }));
    const notificationItems = notifications.slice(0, 3).map((notification) => ({ id: `notification-${notification.id}`, title: notification.title, detail: notification.body }));
    return [...notificationItems, ...attemptItems].slice(0, 6);
  }, [academicActivity, attempts, notifications]);

  const displayName = userProfile?.fullName?.split(" ")[0] || currentUser?.email?.split("@")[0] || "Student";

  return (
    <DashboardShell
      tone="student"
      header={
        <DailyBrief
          name={displayName}
          academic
          subtitle="Continue your course units, prepare for assessments and keep track of your learning."
        >
          <div className="flex flex-wrap items-center gap-3">
            <Button className="border-white bg-white text-brand-navy hover:border-white hover:bg-slate-100" onClick={() => navigate("/student/course-units")}>
              <PlayCircle size={18} /> Continue Learning
            </Button>
            <Button className="border-white/40 bg-white/10 text-white hover:border-white/60 hover:bg-white/20" onClick={() => navigate("/student/marketplace")}>
              <Store size={18} /> Marketplace
            </Button>
            <Button className="border-white/40 bg-white/10 text-white hover:border-white/60 hover:bg-white/20" onClick={() => navigate("/ai-assistant")}>
              <Sparkles size={18} /> Ask Medi
            </Button>
          </div>
        </DailyBrief>
      }
    >
      <WidgetGrid>
        <StatWidget title="Course Units" value={accessError ? "—" : !coursesReady ? "…" : assignedCourseUnits.length} helper="Assigned through active enrolment" icon={BookOpen} tone="academic" />
        <StatWidget title="Module Progress" value={overviewLoading ? "…" : overviewError ? "—" : `${overallProgress}%`} helper={overviewError ? "Progress unavailable" : "Across active enrolments"} icon={TrendingUp} tone="academic" />
        <StatWidget title="Upcoming Assessments" value={accessError ? "—" : quizzesLoading || attemptsLoading || accessLoading ? "…" : availableQuizzes.length} helper="Published and not yet submitted" icon={ClipboardCheck} tone="amber" />
        <StatWidget title="Unread Updates" value={notificationsLoading ? "…" : unreadCount} helper={messagesLoading ? "Loading conversations…" : `${conversations.length} active conversations`} icon={Bell} tone="academic" />
      </WidgetGrid>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <DashboardWidget title="Continue learning" description="Your active course units" className="xl:col-span-2" action={<Button variant="ghost" size="sm" onClick={() => navigate("/student/course-units")}>View all <ArrowRight size={15} /></Button>}>
          {accessError ? <p role="alert" className="text-sm text-red-700">{accessError}</p> : !coursesReady ? (
            <p className="text-sm text-slate-500">Loading your learning journey…</p>
          ) : assignedCourseUnits.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-7 text-center text-slate-600">No course units have been assigned to your active enrolment yet.</p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {visibleCourseUnits.map((courseUnit) => (
                <button
                  key={courseUnit.id}
                  type="button"
                  onClick={() => navigate(`/courses/${encodeURIComponent(courseUnit.id)}`)}
                  className="group flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-brand-border hover:bg-brand-soft focus-visible:ring-2 focus-visible:ring-brand-primary"
                >
                  <div className="flex w-full items-center justify-between gap-2"><span className="rounded-lg bg-brand-soft p-2.5 text-brand-link"><BookOpen size={21} /></span><ArrowRight size={18} className="text-brand-link" /></div>
                  <p className="mt-3 text-xs font-bold text-brand-link">{courseUnit.code || "Course unit"}</p>
                  <h3 className="mt-1 break-words font-bold text-brand-navy">{courseUnit.title}</h3>
                  <p className="mt-1 text-xs text-slate-500">{courseUnit.programmeTitle}</p>
                  <div className="mt-auto w-full pt-4"><LearningProgress counts={progress[courseUnit.id]} loading={progressLoading} label={courseUnit.title + " lesson progress"} compact /></div>
                </button>
              ))}
            </div>
          )}
        </DashboardWidget>

        <DashboardWidget title="Recent Activity" description="Latest academic updates">
          <ActivityFeed items={recentActivity} />
        </DashboardWidget>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <DashboardWidget title="Quick Actions" description="Your most-used academic tools" className="xl:col-span-2">
          <QuickActions
            academic
            actions={[
              { label: "My Courses", description: "Continue assigned lessons", icon: BookOpen, onClick: () => navigate("/student/course-units") },
              { label: "Assessments", description: "Take quizzes and exams", icon: ClipboardCheck, onClick: () => navigate("/assessments") },
              { label: "Ask Medi", description: "Get structured study support", icon: Sparkles, onClick: () => navigate("/ai-assistant") },
              { label: "Timetable", description: "See classes and venues", icon: CalendarDays, onClick: () => navigate("/timetable") },
              { label: "Messages", description: "Contact your tutors", icon: MessageCircle, onClick: () => navigate("/messages") },
              { label: "Marketplace", description: "Discover tutor courses and resources", icon: Store, onClick: () => navigate("/student/marketplace") },
              { label: "My Purchases", description: "Open purchased learning products", icon: WalletCards, onClick: () => navigate("/student/purchases") },
            ]}
          />
        </DashboardWidget>

        <MediInsight
          academic
          message={
            accessError || quizzesLoading || attemptsLoading || accessLoading ? "Open Medi for study support, or review your assessment list when it is available." : availableQuizzes.length > 0
              ? `You have ${availableQuizzes.length} assessment${availableQuizzes.length === 1 ? "" : "s"} waiting. Review the related lesson before you begin.`
              : "You have no pending assessment right now. Use this opportunity to review a weak topic or generate practice questions."
          }
          actionLabel={availableQuizzes.length > 0 ? "View assessments" : "Start a Medi session"}
          onAction={() => navigate(availableQuizzes.length > 0 ? "/assessments" : "/ai-assistant")}
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <DashboardWidget title="My Day" description="Today's scheduled learning" className="xl:col-span-2">
          {timetableLoading || accessLoading ? <p role="status" className="text-sm text-slate-500">Loading your timetable…</p> : <MyDay items={todaySchedule} academic />}
        </DashboardWidget>

        <DashboardWidget title="Learning Snapshot" description="Your current priorities">
          <div className="space-y-3">
            <SnapshotRow icon={CalendarCheck} label="Attendance" value="Open record" onClick={() => navigate("/attendance")} />
            <SnapshotRow icon={Stethoscope} label="Clinical logbook" value="View progress" onClick={() => navigate("/clinical-logbook")} />
            <SnapshotRow icon={ClipboardList} label="Assessment history" value={`${attempts.length} attempts`} onClick={() => navigate("/assessment-history")} />
          </div>
        </DashboardWidget>
      </div>

    </DashboardShell>
  );
}

function SnapshotRow({
  icon: Icon,
  label,
  value,
  onClick,
}: {
  icon: React.ElementType;
  label: string;
  value: string;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className="flex w-full items-center justify-between gap-3 rounded-2xl bg-slate-50 p-4 text-left transition enabled:hover:bg-brand-soft disabled:cursor-default"
    >
      <span className="flex items-center gap-3 font-semibold text-slate-800"><Icon size={19} className="text-brand-link" /> {label}</span>
      <span className="text-sm text-slate-500">{value}</span>
    </button>
  );
}
