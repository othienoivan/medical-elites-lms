import {
  Activity, ArrowRight, BookOpen, CalendarDays, ClipboardCheck, GraduationCap,
  Landmark, MessageSquareText, RefreshCw, Settings, ShieldCheck, UserCog, Users, WalletCards,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import DailyBrief from "../components/dashboard/DailyBrief";
import DashboardWidget from "../components/dashboard/DashboardWidget";
import MediInsight from "../components/dashboard/MediInsight";
import QuickActions from "../components/dashboard/QuickActions";
import StatWidget from "../components/dashboard/StatWidget";
import WidgetGrid from "../components/dashboard/WidgetGrid";
import AdminLayout from "../components/layout/AdminLayout";
import Button from "../components/ui/Button";
import { getInstitutionTutorMemberships } from "../firebase/adminInstitutionTutors";
import { getAllCourseUnits } from "../firebase/courseUnits";
import { getAllProgrammes } from "../firebase/programmes";
import { getStudents } from "../firebase/students";
import type { AccessScope } from "../firebase/accessScope";
import useAccessScope from "../hooks/useAccessScope";
import useAuth from "../hooks/useAuth";
import useTenant from "../hooks/useTenant";

type Count = number | "loading" | "unavailable";
type Overview = { students: Count; tutors: Count; programmes: Count; units: Count };
const loadingOverview: Overview = { students: "loading", tutors: "loading", programmes: "loading", units: "loading" };
const unavailableOverview: Overview = { students: "unavailable", tutors: "unavailable", programmes: "unavailable", units: "unavailable" };

function InstitutionOverview({ scope, tenantId }: { scope: AccessScope; tenantId: string }) {
  const [overview, setOverview] = useState<Overview>(loadingOverview);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setOverview(loadingOverview);
    // Reuse the same institution-scoped reads as the management pages.
    void Promise.allSettled([
      getStudents(scope).then(rows => rows.length),
      getInstitutionTutorMemberships().then(result => {
        // The callable resolves the institution on the server. Never display
        // counts for a different workspace during a tenant switch.
        if (result.tenantId !== tenantId) throw new Error("Institution workspace changed.");
        return result.items.filter(row => row.status === "active" && !row.independent).length;
      }),
      getAllProgrammes(scope).then(rows => rows.length),
      getAllCourseUnits(scope).then(rows => rows.length),
    ]).then(results => {
      if (cancelled) return;
      const count = (index: number): Count => {
        const result = results[index];
        return result.status === "fulfilled" ? result.value : "unavailable";
      };
      setOverview({ students: count(0), tutors: count(1), programmes: count(2), units: count(3) });
    });
    return () => { cancelled = true; };
  }, [scope, tenantId, attempt]);

  return <OverviewCards overview={overview} refresh={() => setAttempt(value => value + 1)} />;
}

function OverviewCards({ overview, refresh }: { overview: Overview; refresh?: () => void }) {
  const cards = [
    { title: "Students", value: overview.students, helper: "Registered student records", icon: GraduationCap },
    { title: "Active tutors", value: overview.tutors, helper: "Active institution memberships", icon: UserCog },
    { title: "Programmes", value: overview.programmes, helper: "Institution programme catalogue", icon: Landmark },
    { title: "Course units", value: overview.units, helper: "Institution course catalogue", icon: BookOpen },
  ];
  const loading = Object.values(overview).includes("loading");
  const unavailable = Object.values(overview).includes("unavailable");
  return <section aria-label="Institution overview" aria-busy={loading} className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-lg font-bold text-brand-navy">Institution overview</h2>
      {refresh && <Button variant="ghost" size="sm" disabled={loading} onClick={refresh}><RefreshCw size={16} /> Refresh</Button>}
    </div>
    {unavailable && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Some institution records could not be loaded. Unavailable figures are not zero. Open the relevant management page or try again.</p>}
    <WidgetGrid>
      {cards.map(card => <StatWidget key={card.title} title={card.title} value={card.value === "loading" ? "…" : card.value === "unavailable" ? "—" : card.value} helper={card.value === "unavailable" ? "Unavailable" : card.value === "loading" ? "Loading records" : card.helper} icon={card.icon} tone="academic" />)}
    </WidgetGrid>
  </section>;
}

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { currentUser, userProfile } = useAuth();
  const scope = useAccessScope();
  const { activeTenant, loading: tenantLoading } = useTenant();
  const displayName = userProfile?.fullName?.split(" ")[0] || currentUser?.email?.split("@")[0] || "Administrator";
  const tenantId = scope?.tenantId ?? scope?.institutionId;
  const scoped = !tenantLoading && scope?.role === "admin" && Boolean(scope.institutionId && tenantId) && (!activeTenant || activeTenant.type === "institution");
  return (
    <AdminLayout title="Institution Dashboard" subtitle="Academic administration, people and institutional operations.">
      <div className="space-y-7">
        <div className="rounded-3xl border-t-4 border-brand-gold bg-brand-secondary p-6 shadow-sm sm:p-8">
          <DailyBrief academic name={displayName} subtitle={activeTenant?.type === "institution" ? activeTenant.name : "Manage your institution's academic operations."}>
            <div className="flex flex-wrap gap-3">
              <Button onClick={() => navigate("/tutor/students/register")}>Register student</Button>
              <Button variant="outline" className="border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white" onClick={() => navigate("/admin/academic-years")}>Academic setup</Button>
            </div>
          </DailyBrief>
        </div>
        {scoped && scope && tenantId
          ? <InstitutionOverview key={JSON.stringify([scope.uid, tenantId, scope.institutionId])} scope={scope} tenantId={tenantId} />
          : <OverviewCards overview={tenantLoading ? loadingOverview : unavailableOverview} />}
        <div className="grid gap-5 xl:grid-cols-3">
          <DashboardWidget title="Administrative actions" description="Manage academic records and institutional workflows." className="xl:col-span-2">
            <QuickActions academic actions={[
              { label: "Student directory", description: "Manage learner records", icon: Users, onClick: () => navigate("/tutor/students") },
              { label: "Tutor accounts", description: "Manage institution membership", icon: UserCog, onClick: () => navigate("/admin/tutors") },
              { label: "Programmes", description: "Academic programme catalogue", icon: Landmark, onClick: () => navigate("/admin/programmes") },
              { label: "Course units", description: "Manage teaching structure", icon: BookOpen, onClick: () => navigate("/admin/course-units") },
              { label: "Enrolments", description: "Manage course access", icon: GraduationCap, onClick: () => navigate("/tutor/enrollments") },
              { label: "Announcements", description: "Publish institution updates", icon: MessageSquareText, onClick: () => navigate("/tutor/announcements") },
            ]} />
          </DashboardWidget>
          <MediInsight academic title="Plan with Medi" message="Use Medi to help prepare academic plans and interpret the records you are authorized to access." actionLabel="Open Medi" onAction={() => navigate("/tutor/ai-assistant")} />
        </div>
        <div className="grid gap-5 xl:grid-cols-3">
          <DashboardWidget title="Academic operations" className="xl:col-span-2">
            <QuickActions academic actions={[
              { label: "Academic calendar", icon: CalendarDays, description: "Years and semesters", onClick: () => navigate("/admin/academic-years") },
              { label: "Attendance", icon: ClipboardCheck, description: "Review attendance registers", onClick: () => navigate("/tutor/attendance") },
              { label: "Assessments", icon: ClipboardCheck, description: "Manage assessment workflows", onClick: () => navigate("/tutor/assessments") },
              { label: "Analytics", icon: Activity, description: "Review learning performance", onClick: () => navigate("/tutor/class-analytics") },
              { label: "Curriculum", icon: BookOpen, description: "Design academic structure", onClick: () => navigate("/admin/curriculum-designer") },
              { label: "Institution settings", icon: Settings, description: "Manage configuration", onClick: () => navigate("/admin/settings") },
            ]} />
          </DashboardWidget>
          <div className="space-y-5">
            <DashboardWidget title="Finance">
              <div className="flex items-start gap-3"><span className="rounded-xl bg-brand-soft p-3 text-brand-link"><WalletCards size={23}/></span><p className="text-sm leading-6 text-slate-600">Review invoices, recorded payments and outstanding balances in the authorized finance workspace.</p></div>
              <Button variant="outline" className="mt-4 w-full" onClick={() => navigate("/admin/finance")}>Open finance <ArrowRight size={16}/></Button>
            </DashboardWidget>
            <DashboardWidget title="System & support">
              <div className="flex items-start gap-3 text-sm text-slate-600"><ShieldCheck className="mt-0.5 shrink-0 text-brand-link" size={20}/><p>Check session connectivity and access existing diagnostic tools.</p></div>
              <Button variant="ghost" className="mt-3" onClick={() => navigate("/admin/system-status")}>System status <ArrowRight size={16}/></Button>
              <Button variant="ghost" onClick={() => navigate("/founder")}>Founder Command Centre <ArrowRight size={16}/></Button>
            </DashboardWidget>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
