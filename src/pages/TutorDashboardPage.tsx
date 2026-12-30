import {
  ArrowRight,
  BarChart3,
  Bell,
  BookOpen,
  CalendarCheck,
  ClipboardCheck,
  FileText,
  GraduationCap,
  HelpCircle,
  LibraryBig,
  Megaphone,
  PlusCircle,
  Sparkles,
  Stethoscope,
  Users,
  WalletCards,
} from "lucide-react";
import { useMemo } from "react";
import { useNavigate } from "react-router-dom";

import ActivityFeed from "../components/dashboard/ActivityFeed";
import DailyBrief from "../components/dashboard/DailyBrief";
import DashboardWidget from "../components/dashboard/DashboardWidget";
import MediInsight from "../components/dashboard/MediInsight";
import MyDay from "../components/dashboard/MyDay";
import QuickActions from "../components/dashboard/QuickActions";
import StatWidget from "../components/dashboard/StatWidget";
import WidgetGrid from "../components/dashboard/WidgetGrid";
import TutorLayout from "../components/layout/TutorLayout";
import Button from "../components/ui/Button";
import useAttendance from "../hooks/useAttendance";
import useAuth from "../hooks/useAuth";
import { useTutorClinicalLogbook } from "../hooks/useClinicalLogbook";
import useMessages from "../hooks/useMessages";
import useNotifications from "../hooks/useNotifications";
import useTimetable from "../hooks/useTimetable";
import useTutorQuizAttempts from "../hooks/useTutorQuizAttempts";

function currentDayName() {
  return new Intl.DateTimeFormat("en-US", { weekday: "long" }).format(new Date());
}

export default function TutorDashboardPage() {
  const navigate = useNavigate();
  const { currentUser, userProfile } = useAuth();
  const { attempts, loading: attemptsLoading, error: attemptsError } = useTutorQuizAttempts();
  const { entries: clinicalEntries, loading: clinicalLoading, error: clinicalError } = useTutorClinicalLogbook();
  const { sessions, loading: attendanceLoading, error: attendanceError } = useAttendance();
  const { entries: timetableEntries, loading: timetableLoading, error: timetableError } = useTimetable();
  const { conversations, loading: messagesLoading, error: messagesError } = useMessages();
  const { notifications, unreadCount, loading: notificationsLoading, error: notificationsError } = useNotifications();

  const pendingMarking = attempts.filter((attempt) => !attempt.released).length;
  const pendingClinical = clinicalEntries.filter((entry) => entry.status === "submitted").length;

  const todaySchedule = useMemo(() => {
    const day = currentDayName().toLowerCase();
    return timetableEntries
      .filter(
        (entry) =>
          entry.status === "scheduled" &&
          entry.dayOfWeek.toLowerCase() === day &&
          (!entry.tutorUid || entry.tutorUid === currentUser?.uid)
      )
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
      .slice(0, 6)
      .map((entry) => ({
        id: entry.id,
        time: entry.startTime,
        title: entry.courseUnitTitle,
        meta: `${entry.venue || "Venue TBC"}${entry.classGroup ? ` · ${entry.classGroup}` : ""}`,
      }));
  }, [currentUser?.uid, timetableEntries]);

  const recentActivity = useMemo(() => {
    const reviewItems = (clinicalLoading || clinicalError ? [] : clinicalEntries).filter((entry) => entry.status === "submitted").map((entry) => ({ id: `clinical-${entry.id}`, title: `${entry.studentName} submitted a clinical entry`, detail: entry.procedureName, at: new Date((entry as typeof entry & { updatedAt?: Date; createdAt?: Date }).updatedAt ?? (entry as typeof entry & { createdAt?: Date }).createdAt ?? 0).getTime() }));
    const submissionItems = (attemptsLoading || attemptsError ? [] : attempts).map((attempt) => ({ id: `attempt-${attempt.id}`, title: `${attempt.studentName || "Student"} submitted an assessment`, detail: attempt.quizTitle || "Assessment submission", at: new Date(attempt.submittedAt ?? attempt.updatedAt ?? attempt.createdAt ?? 0).getTime() }));
    return [...reviewItems, ...submissionItems].sort((a, b) => b.at - a.at).slice(0, 6).map(({ id, title, detail }) => ({ id, title, detail }));
  }, [attempts, clinicalEntries, attemptsLoading, attemptsError, clinicalLoading, clinicalError]);

  const displayName = userProfile?.fullName || currentUser?.email?.split("@")[0] || "Tutor";
  const today = new Intl.DateTimeFormat("sv-SE", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const attendanceToday = sessions.filter(
    (session) => session.sessionDate === today && session.markedByUid === currentUser?.uid
  ).length;

  return (
    <TutorLayout title="Tutor Dashboard" subtitle="Your teaching priorities, learner activity and academic tools in one workspace.">
      <div className="overflow-hidden rounded-2xl border-t-2 border-brand-gold bg-brand-secondary p-6 md:p-8">
        <DailyBrief name={displayName} academic subtitle="Plan your teaching, review submissions and track learner progress.">
          <div className="flex flex-wrap gap-3">
            <Button className="border-white bg-white text-brand-navy hover:border-white hover:bg-slate-100" onClick={() => navigate("/tutor/lessons/new")}>
              <PlusCircle size={18} /> Create Lesson
            </Button>
            <Button className="border-white/40 bg-white/10 text-white hover:border-white/60 hover:bg-white/20" onClick={() => navigate("/tutor/ai-assistant")}>
              <Sparkles size={18} /> Ask Medi
            </Button>
            <Button className="border-white/40 bg-white/10 text-white hover:border-white/60 hover:bg-white/20" onClick={() => navigate("/tutor/learning-analytics")}>
              <BarChart3 size={18} /> Learning progress
            </Button>
          </div>
        </DailyBrief>
      </div>

      <WidgetGrid className="mt-6">
        <StatWidget title="Pending Marking" value={attemptsError ? "—" : attemptsLoading ? "…" : pendingMarking} helper={attemptsError ? "Submissions unavailable" : "Submissions awaiting release"} icon={ClipboardCheck} tone="amber" />
        <StatWidget title="Clinical Reviews" value={clinicalError ? "—" : clinicalLoading ? "…" : pendingClinical} helper={clinicalError ? "Logbook unavailable" : "Submitted logbook entries"} icon={Stethoscope} tone="academic" />
        <StatWidget title="Today's Registers" value={attendanceError ? "—" : attendanceLoading ? "…" : attendanceToday} helper={attendanceError ? "Attendance unavailable" : "Attendance sessions recorded"} icon={CalendarCheck} tone="academic" />
        <StatWidget title="Unread Updates" value={notificationsError ? "—" : notificationsLoading ? "…" : unreadCount} helper={messagesError ? "Messages unavailable" : messagesLoading ? "Loading conversations…" : `${conversations.length} active conversations`} icon={Bell} tone="academic" />
      </WidgetGrid>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <DashboardWidget title="Review queues" description="Teaching tasks that need your attention" className="xl:col-span-2">
          <div className="grid gap-3 md:grid-cols-2">
            <ReviewQueue title="Assessment submissions" value={attemptsError ? "Unavailable" : attemptsLoading ? "Loading…" : String(pendingMarking)} detail="Mark or release submissions" icon={ClipboardCheck} onClick={() => navigate("/tutor/submissions")} />
            <ReviewQueue title="Clinical logbooks" value={clinicalError ? "Unavailable" : clinicalLoading ? "Loading…" : String(pendingClinical)} detail="Review submitted clinical entries" icon={Stethoscope} onClick={() => navigate("/tutor/clinical-logbook")} />
            <ReviewQueue title="Learning progress" detail="Course, module and lesson study time" icon={BarChart3} onClick={() => navigate("/tutor/learning-analytics")} />
            <ReviewQueue title="Lesson manager" detail="Organise, edit and publish lessons" icon={BookOpen} onClick={() => navigate("/tutor/lessons")} />
          </div>
        </DashboardWidget>
        <DashboardWidget title="Today's teaching" description="Your scheduled sessions" action={<Button variant="ghost" size="sm" onClick={() => navigate("/tutor/timetable")}>Timetable <ArrowRight size={14} /></Button>}>
          {timetableLoading ? <p role="status" className="text-sm text-slate-500">Loading timetable…</p> : timetableError ? <p role="alert" className="text-sm text-red-700">Timetable unavailable.</p> : <MyDay items={todaySchedule} academic />}
        </DashboardWidget>
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <DashboardWidget title="Quick Actions" description="Start common tutor tasks immediately" className="xl:col-span-2">
          <QuickActions
            academic
            actions={[
              { label: "Create Lesson", description: "Build learning content", icon: BookOpen, onClick: () => navigate("/tutor/lessons/new") },
              { label: "Create Assessment", description: "Build a quiz or CAT", icon: ClipboardCheck, onClick: () => navigate("/tutor/quizzes/builder") },
              { label: "Take Attendance", description: "Load the class register", icon: CalendarCheck, onClick: () => navigate("/tutor/attendance") },
              { label: "Question Bank", description: "Create reusable questions", icon: HelpCircle, onClick: () => navigate("/tutor/questions") },
              { label: "Announcements", description: "Publish an academic notice", icon: Megaphone, onClick: () => navigate("/tutor/announcements") },
              { label: "Ask Medi", description: "Generate teaching materials", icon: Sparkles, onClick: () => navigate("/tutor/ai-assistant") },
            ]}
          />
        </DashboardWidget>

        <MediInsight
          academic
          title="Teaching recommendation"
          message={
            attemptsError || clinicalError || attemptsLoading || clinicalLoading
              ? "Your review queues are still loading or could not be loaded. Open the submissions or logbook workspace to check them directly."
              : pendingMarking > 0
              ? `You have ${pendingMarking} submission${pendingMarking === 1 ? "" : "s"} awaiting marking or release. Clear the oldest attempts first, then use Medi to prepare targeted remediation.`
              : pendingClinical > 0
                ? `Your marking queue is clear. ${pendingClinical} clinical entr${pendingClinical === 1 ? "y is" : "ies are"} awaiting review.`
                : "Your immediate review queues are clear. This is a good time to prepare a revision activity or strengthen an upcoming lesson."
          }
          actionLabel={pendingMarking > 0 ? "Open submissions" : pendingClinical > 0 ? "Review logbooks" : "Open Medi"}
          onAction={() => navigate(pendingMarking > 0 ? "/tutor/submissions" : pendingClinical > 0 ? "/tutor/clinical-logbook" : "/tutor/ai-assistant")}
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <DashboardWidget title="Recent learner activity" description="Latest submissions requiring awareness" className="xl:col-span-2">
          {attemptsLoading || clinicalLoading ? <p role="status" className="text-sm text-slate-500">Loading recent learner activity…</p> : attemptsError && clinicalError ? <p role="alert" className="text-sm text-red-700">Learner activity unavailable.</p> : <ActivityFeed items={recentActivity} />}
        </DashboardWidget>
        <DashboardWidget title="Course management" description="Organise the learning content you teach">
          <div className="space-y-2">{[["Curriculum explorer", "/tutor/course-units"], ["Module manager", "/tutor/modules"], ["Lesson manager", "/tutor/lessons"]].map(([label, path]) => <button key={path} type="button" onClick={() => navigate(path)} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-left text-sm font-semibold text-brand-link hover:bg-brand-soft">{label}<ArrowRight size={16} /></button>)}</div>
        </DashboardWidget>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
        <WorkspaceCard title="Academic Management" icon={GraduationCap} items={[
          ["Programmes", "/tutor/programmes"],
          ["Course Units", "/tutor/course-units"],
          ["Modules", "/tutor/modules"],
          ["Lessons", "/tutor/lessons"],
        ]} navigate={navigate} />
        <WorkspaceCard title="Assessment Centre" icon={FileText} items={[
          ["Assessment Workspace", "/tutor/assessments"],
          ["Question Bank", "/tutor/questions"],
          ["Assessment Bank", "/tutor/quizzes"],
          ["Examination Bank", "/tutor/exams"],
        ]} navigate={navigate} />
        <WorkspaceCard title="Learner Management" icon={Users} items={[
          ["Students", "/tutor/students"],
          ["Enrolments", "/tutor/enrollments"],
          ["Gradebook", "/tutor/gradebook"],
          ["Class Analytics", "/tutor/class-analytics"],
          ["Learning Progress", "/tutor/learning-analytics"],
        ]} navigate={navigate} />
        <WorkspaceCard title="Clinical & Schedule" icon={Stethoscope} items={[
          ["Clinical Logbook", "/tutor/clinical-logbook"],
          ["Attendance", "/tutor/attendance"],
          ["Timetable", "/tutor/timetable"],
          ["Messages", "/tutor/messages"],
        ]} navigate={navigate} />
        <WorkspaceCard title="Institution Tools" icon={WalletCards} items={[
          ["Finance", "/tutor/finance"],
          ["Announcements", "/tutor/announcements"],
          ["Notifications", "/tutor/notifications"],
          ["Analytics", "/tutor/class-analytics"],
        ]} navigate={navigate} />
        <WorkspaceCard title="Curriculum Builder" icon={LibraryBig} items={[
          ["Curriculum Explorer", "/tutor/curriculum"],
          ["Lessons", "/tutor/lessons"],
          ["Universal Builder", "/tutor/quizzes/builder"],
          ["Examination Builder", "/tutor/exams/builder"],
        ]} navigate={navigate} />
      </div>

      {!notificationsLoading && !notificationsError && notifications.length > 0 && (
        <p className="mt-6 text-center text-sm text-slate-500">Latest update: {notifications[0].title}</p>
      )}
    </TutorLayout>
  );
}

function ReviewQueue({ title, value, detail, icon: Icon, onClick }: { title: string; value?: string; detail: string; icon: React.ElementType; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="flex min-w-0 flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-brand-border hover:bg-brand-soft focus-visible:ring-2 focus-visible:ring-brand-primary">
    <div className="flex w-full items-center justify-between gap-2"><span className="rounded-lg bg-brand-soft p-2.5 text-brand-link"><Icon size={21} /></span><ArrowRight size={17} className="text-brand-link" /></div>
    <div className="w-full"><p className="font-bold text-brand-navy">{title}</p>{value && <p className="mt-1 text-2xl font-bold tabular-nums text-brand-navy">{value}</p>}<p className="mt-1 text-xs text-slate-500">{detail}</p></div>
  </button>;
}

function WorkspaceCard({
  title,
  icon: Icon,
  items,
  navigate,
}: {
  title: string;
  icon: React.ElementType;
  items: [string, string][];
  navigate: ReturnType<typeof useNavigate>;
}) {
  return (
    <DashboardWidget title={title} action={<Icon className="text-brand-link" size={24} />}>
      <div className="grid gap-2 sm:grid-cols-2">
        {items.map(([label, path]) => (
          <button
            key={path}
            type="button"
            onClick={() => navigate(path)}
            className="rounded-xl bg-slate-50 px-4 py-3 text-left text-sm font-semibold text-slate-700 transition hover:bg-brand-soft hover:text-brand-link"
          >
            {label}
          </button>
        ))}
      </div>
    </DashboardWidget>
  );
}
