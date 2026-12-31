import {
  AlertTriangle,
  CheckCircle2,
  Download,
  HeartPulse,
  RefreshCw,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";

import DailyBrief from "../components/dashboard/DailyBrief";
import PlatformLayout from "../components/platform/PlatformLayout";
import DashboardWidget from "../components/dashboard/DashboardWidget";
import WidgetGrid from "../components/dashboard/WidgetGrid";
import Button from "../components/ui/Button";
import {
  runCoreDiagnostics,
  runMediDiagnostic,
  type DiagnosticCheck,
  type DiagnosticStatus,
} from "../firebase/diagnostics";
import useAuth from "../hooks/useAuth";
import { getPlatformOverviewSnapshot, type PlatformOverviewSnapshot } from "../firebase/platformAdminDashboard";
import {
  clearDiagnosticErrors,
  getDiagnosticErrors,
} from "../utils/appDiagnostics";

const founderEmail = (
  import.meta.env.VITE_FOUNDER_EMAIL || "admin@medicalelites.org"
).trim().toLowerCase();

const releaseChecklist = [
  "Authentication and role protection",
  "Academic structure",
  "Lessons and document delivery",
  "Assessments and marking",
  "Attendance and timetable",
  "Finance and receipts",
  "Messaging and notifications",
  "Clinical logbook",
  "Medi AI",
  "Public website and legal pages",
];

export default function FounderDiagnosticsPage() {
  const { currentUser, userProfile, loading } = useAuth();
  if (loading) return <div className="p-8 text-center">Checking founder access…</div>;
  if (!currentUser || currentUser.email?.toLowerCase() !== founderEmail || userProfile?.role !== "admin") {
    return <Navigate to="/unauthorized?reason=founder" replace />;
  }
  return <FounderDiagnostics key={currentUser.uid} name={userProfile.fullName?.split(" ")[0] || "Founder"}/>;
}

function FounderDiagnostics({name}: {name: string}) {
  const navigate = useNavigate();
  const [metrics, setMetrics] = useState<PlatformOverviewSnapshot | null>(null);
  const [metricsLoading, setMetricsLoading] = useState(true);
  const [diagnosticError, setDiagnosticError] = useState("");
  useEffect(() => {
    let cancelled = false;
    void getPlatformOverviewSnapshot().then(result => { if (!cancelled) setMetrics(result); })
      .catch(cause => console.error("Founder diagnostic metrics unavailable", cause))
      .finally(() => { if (!cancelled) setMetricsLoading(false); });
    return () => { cancelled = true; };
  }, []);
  const [checks, setChecks] = useState<DiagnosticCheck[]>([]);
  const [running, setRunning] = useState(false);
  const [mediRunning, setMediRunning] = useState(false);
  const [errors, setErrors] = useState(() => getDiagnosticErrors());

  const statusSummary = useMemo(() => {
    const count = (status: DiagnosticStatus) =>
      checks.filter((check) => check.status === status).length;
    return {
      healthy: count("healthy"),
      warning: count("warning"),
      error: count("error"),
    };
  }, [checks]);

  async function handleRunDiagnostics() {
    setRunning(true); setDiagnosticError("");
    try { const result = await runCoreDiagnostics(); setChecks(current => [...result, ...current.filter(check => check.id === "medi")]); setErrors(getDiagnosticErrors()); }
    catch (cause) { console.error(cause); setDiagnosticError("Core checks could not be completed."); }
    finally { setRunning(false); }
  }

  async function handleRunMediCheck() {
    setMediRunning(true); setDiagnosticError("");
    try {
      const result = await runMediDiagnostic();
      setChecks(current => [...current.filter(check => check.id !== result.id), result]);
    } catch (cause) { console.error(cause); setDiagnosticError("Medi check could not be completed."); }
    finally { setMediRunning(false); }
  }

  function handleClearErrors() {
    clearDiagnosticErrors();
    setErrors([]);
  }

  function exportReport() {
    const report = {
      generatedAt: new Date().toISOString(),
      release: "premium-founder-v7",
      environment: import.meta.env.DEV ? "development" : "production",
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
      checks,
      metrics,
      recentErrors: errors,
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `medical-elites-health-report-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <PlatformLayout title="Founder Diagnostics" subtitle="Run browser-session checks and review recorded platform indicators.">
      <div className="mb-6 rounded-2xl border-t-4 border-brand-gold bg-brand-navy p-6 text-white sm:p-8">
        <DailyBrief academic name={name} subtitle="Run on-demand checks. Browser connectivity and configuration do not prove global service health."/>
      </div>
      {diagnosticError && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-4 text-red-700">{diagnosticError}</p>}
      <div className="mb-6 flex flex-wrap gap-3">
        <Button loading={running} onClick={handleRunDiagnostics}>
          <RefreshCw size={18} /> Run Core Checks
        </Button>
        <Button variant="outline" loading={mediRunning} onClick={handleRunMediCheck}>
          <Sparkles size={18} /> Test Medi
        </Button>
        <Button variant="outline" onClick={exportReport} disabled={!checks.length}>
          <Download size={18} /> Export Health Report
        </Button>
        <Button variant="ghost" onClick={() => navigate("/founder")}>Back to Founder Dashboard</Button>
      </div>

      <WidgetGrid>
        <SummaryCard label="Healthy" value={checks.length ? statusSummary.healthy : "—"} status="healthy" />
        <SummaryCard label="Warnings" value={checks.length ? statusSummary.warning : "—"} status="warning" />
        <SummaryCard label="Failures" value={checks.length ? statusSummary.error : "—"} status="error" />
        <SummaryCard label="Recent Errors" value={errors.length} status={errors.length ? "warning" : "healthy"} />
      </WidgetGrid>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <DashboardWidget title="Service Health" description="Live checks for the current browser session" className="xl:col-span-2">
          {checks.length === 0 ? (
            <EmptyState text="Run the core checks to inspect Authentication, Firestore, Storage, network and offline support." />
          ) : (
            <div className="space-y-3">
              {checks.map((check) => <HealthRow key={check.id} check={check} />)}
            </div>
          )}
        </DashboardWidget>

        <DashboardWidget title="Build Information" description="Current release context">
          <InfoRow label="UI release" value="Premium founder v7" />
          <InfoRow label="Environment" value={import.meta.env.DEV ? "Development" : "Production"} />
          <InfoRow label="Project" value={import.meta.env.VITE_FIREBASE_PROJECT_ID || "Not configured"} />
          <InfoRow label="Online" value={navigator.onLine ? "Yes" : "No"} />
          <InfoRow label="Browser" value={navigator.userAgent.split(" ").slice(-2).join(" ")} />
        </DashboardWidget>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <DashboardWidget title="Platform record indicators" description="Counts returned by the protected overview; these do not certify institutional readiness." className="xl:col-span-2">
          <div className="grid gap-3 sm:grid-cols-2">
            {[["Registered students",metrics?.students],["Registered tutors",metrics?.tutors],["Programmes configured",metrics?.programmes],["Course units",metrics?.courseUnits],["Assessments",metrics?.quizzes],["Fulfilled orders",metrics?.fulfilledOrders],["Institutions",metrics?.institutionTenants],["Medi requests",metrics?.aiRequests]].map(([label,count]) => <InfoRow key={String(label)} label={String(label)} value={metricsLoading ? "…" : typeof count === "number" ? count.toLocaleString() : "Unavailable"}/>)}
          </div>
        </DashboardWidget>
        <DashboardWidget title="Release verification" description="Manual workflow checklist — items are not automatically certified.">
          <div className="space-y-2">
            {releaseChecklist.map(item => <label key={item} className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-700"><input type="checkbox" className="mt-0.5 accent-brand-primary"/>{item}</label>)}
          </div>
          <p className="mt-3 text-xs text-slate-500">Checklist selections are for this session only.</p>
        </DashboardWidget>
      </div>

      <DashboardWidget title="Recent Application Errors" description="Browser-side errors retained locally on this device" className="mt-6">
        <div className="mb-4 flex justify-end">
          <Button variant="danger" size="sm" onClick={handleClearErrors} disabled={!errors.length}>
            <Trash2 size={16} /> Clear Error Log
          </Button>
        </div>
        {errors.length === 0 ? (
          <EmptyState text="No recent browser-side errors are recorded on this device." />
        ) : (
          <div className="space-y-3">
            {errors.map((error) => (
              <div key={error.id} className="rounded-2xl border border-red-200 bg-red-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-red-900">{error.source}</p>
                  <time className="text-xs text-red-700">{new Date(error.occurredAt).toLocaleString()}</time>
                </div>
                <p className="mt-2 text-sm text-red-800">{error.message}</p>
              </div>
            ))}
          </div>
        )}
      </DashboardWidget>
    </PlatformLayout>
  );
}

function SummaryCard({ label, value, status }: { label: string; value: number | string; status: DiagnosticStatus }) {
  const classes = {
    healthy: "border-emerald-200 bg-emerald-50 text-emerald-800",
    warning: "border-amber-200 bg-amber-50 text-amber-800",
    error: "border-red-200 bg-red-50 text-red-800",
  }[status];
  return <div className={`rounded-2xl border p-5 ${classes}`}><p className="text-sm font-semibold">{label}</p><p className="mt-2 text-3xl font-bold">{value}</p></div>;
}

function HealthRow({ check }: { check: DiagnosticCheck }) {
  const Icon = check.status === "healthy" ? CheckCircle2 : check.status === "warning" ? AlertTriangle : XCircle;
  const classes = check.status === "healthy" ? "text-emerald-700" : check.status === "warning" ? "text-amber-700" : "text-red-700";
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-slate-200 p-4">
      <Icon className={classes} size={22} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-bold text-slate-950">{check.label}</p>
          <span className="text-xs font-semibold text-slate-500">{check.durationMs} ms</span>
        </div>
        <p className="mt-1 text-sm text-slate-600">{check.detail}</p>
      </div>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return <div className="flex items-start justify-between gap-4 border-b border-slate-100 py-3 text-sm last:border-0"><span className="font-semibold text-slate-500">{label}</span><span className="max-w-[60%] break-words text-right font-bold text-slate-900">{value}</span></div>;
}

function EmptyState({ text }: { text: string }) {
  return <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-600"><HeartPulse className="mx-auto mb-3 text-slate-400" size={32} />{text}</div>;
}
