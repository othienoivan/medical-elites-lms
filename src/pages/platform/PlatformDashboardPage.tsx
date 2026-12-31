import { Activity, ArrowRight, BookOpen, Building2, CircleDollarSign, GraduationCap, KeyRound, LifeBuoy, ReceiptText, RefreshCw, ShieldCheck, ShoppingBag, Sparkles, Users, WalletCards } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import PlatformLayout from "../../components/platform/PlatformLayout";
import PlatformMetric from "../../components/platform/PlatformMetric";
import PlatformCard from "../../components/platform/PlatformCard";
import EmptyPlatformState from "../../components/platform/EmptyPlatformState";
import { getPlatformOverviewSnapshot, type PlatformOverviewSnapshot } from "../../firebase/platformAdminDashboard";
import { listCommerceOrders, type CommerceOrder } from "../../domains/finance/infrastructure/commerceRepository";
import { metricValue, summarizeFulfilledOrders } from "../../branding/platformOverview";
import useAuth from "../../hooks/useAuth";

type Props = { founder?: boolean; displayName?: string };
export default function PlatformDashboardPage(props: Props) {
  const { currentUser } = useAuth();
  return <PlatformOverview key={currentUser?.uid} {...props}/>;
}
function PlatformOverview({ founder = false, displayName }: Props) {
  const [data, setData] = useState<PlatformOverviewSnapshot | null>(null);
  const [orders, setOrders] = useState<CommerceOrder[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ordersError, setOrdersError] = useState(false);
  const [loadedAt, setLoadedAt] = useState<Date | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setData(null); setOrders(null); setError(null); setOrdersError(false); setLoading(true); setOrdersLoading(true); setLoadedAt(null);
    void (async () => {
      try {
        const snapshot = await getPlatformOverviewSnapshot();
        if (cancelled) return;
        setData(snapshot); setLoadedAt(new Date()); setLoading(false);
        // Only after the trusted callable succeeds, use the existing bounded
        // finance read. Firestore rules still enforce platform permissions.
        try {
          const records = await listCommerceOrders();
          if (!cancelled) setOrders(records);
        } catch (cause) {
          console.error("Platform commerce records unavailable", cause);
          if (!cancelled) setOrdersError(true);
        }
      } catch (cause) {
        console.error("Platform overview unavailable", cause);
        if (!cancelled) setError("The protected platform overview could not be loaded. Check your permissions or try again.");
      } finally {
        if (!cancelled) { setLoading(false); setOrdersLoading(false); }
      }
    })();
    return () => { cancelled = true; };
  }, [attempt]);
  const value = (count?: number) => metricValue(count, loading);
  const revenue = orders ? summarizeFulfilledOrders(orders) : null;
  const tools = [
    { label: "Institutions", detail: "Manage tenants and institutional access", path: "/platform/tenants", icon: Building2 },
    { label: "Independent tutors", detail: "Manage tutor workspaces", path: "/platform/tutors", icon: Users },
    { label: "Subscriptions", detail: "Plans, billing and renewals", path: "/platform/finance/subscriptions", icon: KeyRound },
    { label: "Marketplace moderation", detail: "Publication and oversight", path: "/platform/marketplace", icon: ShoppingBag },
    { label: "Finance Centre", detail: "Revenue, payments and invoices", path: "/platform/finance", icon: WalletCards },
    { label: "Revenue sharing", detail: "Commission and distribution rules", path: "/platform/finance/revenue-sharing", icon: CircleDollarSign },
    { label: "Medi & usage", detail: "AI and tenant usage records", path: "/platform/usage", icon: Sparkles },
    { label: "System operations", detail: "Diagnostics and recovery tools", path: "/platform/operations", icon: Activity },
    { label: "Audit centre", detail: "Review platform changes", path: "/platform/audit", icon: ShieldCheck },
  ];
  return <PlatformLayout title={founder ? "Founder Control Centre" : "Platform Overview"} subtitle={founder ? "Platform ownership, academic operations and commercial oversight." : "Platform-wide academic, commercial and operational oversight."}>
    <div className="space-y-6">
      <section className="rounded-2xl border-t-4 border-brand-gold bg-brand-navy p-6 text-white shadow-sm sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div><p className="flex items-center gap-2 text-sm font-semibold text-white/80"><ShieldCheck size={18}/> Platform administration</p><h2 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">{founder && displayName ? `Welcome, ${displayName}` : "Medical Elites operations"}</h2><p className="mt-2 text-sm leading-6 text-white/80">Monitor the institution network, learning activity and commerce from one workspace.</p></div>
          <button disabled={loading || ordersLoading} onClick={() => setAttempt(value => value + 1)} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-4 py-3 text-sm font-semibold text-white hover:bg-white/20 disabled:opacity-60"><RefreshCw size={17} className={loading ? "animate-spin" : ""}/> Refresh</button>
        </div>
        <p role="status" className="mt-4 text-xs text-white/75">{loadedAt ? `Overview last loaded ${loadedAt.toLocaleString()}` : loading ? "Loading protected platform overview…" : "Platform overview unavailable"}</p>
        {founder && <div className="mt-5 flex flex-wrap gap-2">{[["Institution dashboard","/admin"],["Tutor workspace","/tutor"],["Founder diagnostics","/founder/diagnostics"],["Medi assistant","/tutor/ai-assistant"],["Public enquiries","/contact"],["Release roadmap","/platform/roadmap"]].map(([label,path]) => <Link key={path} to={path} className="rounded-xl bg-white/10 px-3 py-2 text-sm font-semibold hover:bg-white/20">{label}</Link>)}</div>}
      </section>
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
      <section aria-label="Platform overview" aria-busy={loading}>
        <h2 className="mb-3 text-lg font-bold text-brand-navy">Platform at a glance</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <PlatformMetric label="Registered users" value={value(data?.users)} helper={data ? `${value(data.activeUsers)} active accounts` : undefined} icon={Users}/>
          <PlatformMetric label="Students" value={value(data?.students)} helper="Student records / legacy student accounts" icon={GraduationCap}/>
          <PlatformMetric label="Tutors" value={value(data?.tutors)} helper={data ? `${value(data.independentTutorTenants)} independent tutor workspaces` : undefined} icon={Users}/>
          <PlatformMetric label="Institutions" value={value(data?.institutionTenants)} helper={data ? `${value(data.tenants)} total tenants` : undefined} icon={Building2}/>
          <PlatformMetric label="Active subscriptions" value={value(data?.activeSubscriptions)} helper={data ? `${value(data.trialSubscriptions)} trial subscriptions` : undefined} icon={KeyRound}/>
          <PlatformMetric label="Marketplace products" value={value(data?.marketplaceProducts)} helper="All marketplace product records" icon={ShoppingBag}/>
          <PlatformMetric label="Fulfilled orders" value={value(data?.fulfilledOrders)} helper="Commerce order records" icon={ReceiptText}/>
          <PlatformMetric label="Open support" value={value(data?.supportOpen)} helper="Open and in-progress tickets" icon={LifeBuoy}/>
        </div>
      </section>
      <PlatformCard title="Operational workspaces">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{tools.map(({label, detail, path, icon:Icon}) => <Link key={path} to={path} className="group flex min-w-0 items-center gap-3 rounded-xl border border-slate-200 p-4 hover:border-brand-border hover:bg-brand-soft focus-visible:outline-2 focus-visible:outline-brand-primary"><span className="rounded-lg bg-brand-soft p-2.5 text-brand-link"><Icon size={21}/></span><span className="min-w-0 flex-1"><span className="block font-bold text-brand-navy">{label}</span><span className="mt-1 block text-xs text-slate-600">{detail}</span></span><ArrowRight size={17} className="shrink-0 text-brand-link"/></Link>)}</div>
      </PlatformCard>
      <div className="grid gap-5 xl:grid-cols-2">
        <PlatformCard title="Commerce value by currency" description="Fulfilled orders among the latest 200 commerce records. Gross order values; not net platform earnings or a settlement report." action={<Link to="/platform/finance/commerce" className="text-sm font-bold text-brand-link">View commerce</Link>}>
          {ordersLoading ? <EmptyPlatformState message="Loading commerce records…"/> : !revenue || ordersError ? <EmptyPlatformState message="Commerce records unavailable."/> : revenue.rows.length === 0 ? <EmptyPlatformState message="No valid fulfilled order records in the loaded window."/> : <div className="divide-y divide-slate-100">{revenue.rows.map(row => <div key={row.currency} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="font-bold text-brand-navy">{row.currency}</p><p className="text-sm text-slate-500">{row.orders.toLocaleString()} fulfilled order{row.orders === 1 ? "" : "s"}</p></div><p className="text-xl font-bold tabular-nums text-brand-navy">{row.amount.toLocaleString(undefined,{maximumFractionDigits:2})}</p></div>)}</div>}
          {revenue && revenue.excluded > 0 && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{revenue.excluded} fulfilled record(s) excluded because amount or currency was missing or invalid.</p>}
        </PlatformCard>
        <PlatformCard title="Academic and account records">
          <div className="divide-y divide-slate-100">{[["Programmes",data?.programmes],["Course units",data?.courseUnits],["Modules",data?.modules],["Lessons",data?.lessons],["Assessments",data?.quizzes],["Administrators",data?.admins],["Active plans",data?.activePlans],["Notifications",data?.notifications]].map(([label,count]) => <div key={String(label)} className="flex justify-between gap-3 py-2.5 text-sm"><span className="text-slate-700">{label}</span><strong className="text-brand-navy tabular-nums">{value(typeof count === "number" ? count : undefined)}</strong></div>)}</div>
        </PlatformCard>
      </div>
      <PlatformCard title="Medi model usage" description="Recorded AI requests. Estimated API cost uses list rates, not provider invoices; requests without cost data are excluded.">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <PlatformMetric label="Recorded AI requests" value={value(data?.aiRequests)} icon={Sparkles}/>
          <PlatformMetric label="Recorded tokens" value={value(data?.aiUsage?.tokens)} icon={BookOpen}/>
          <PlatformMetric label="Estimated API cost" value={loading ? "…" : data?.aiUsage && data.aiUsage.costedRequests > 0 ? `USD ${data.aiUsage.estimatedCostUsd.toFixed(4)}` : "—"} icon={CircleDollarSign}/>
          <PlatformMetric label="Requests with cost data" value={data?.aiUsage ? `${value(data.aiUsage.costedRequests)} / ${value(data.aiRequests)}` : value(undefined)} icon={Activity}/>
        </div>
        {data?.aiUsage?.byModel.length ? <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[450px] text-left text-sm"><thead className="border-b border-slate-200 text-slate-600"><tr><th className="p-3">Model</th><th className="p-3 text-right">Requests</th><th className="p-3 text-right">Tokens</th><th className="p-3 text-right">Est. USD</th></tr></thead><tbody>{data.aiUsage.byModel.map(row => <tr key={row.model} className="border-b border-slate-100"><td className="p-3 font-semibold text-brand-navy">{row.model}</td><td className="p-3 text-right">{row.requests.toLocaleString()}</td><td className="p-3 text-right">{row.tokens.toLocaleString()}</td><td className="p-3 text-right">{row.costedRequests ? row.estimatedCostUsd.toFixed(4) : "Not recorded"}</td></tr>)}</tbody></table></div> : <p className="mt-4 text-sm text-slate-600">{loading ? "Loading model usage…" : data?.aiUsage ? "No model usage records." : "Model-level cost data unavailable."}</p>}
      </PlatformCard>
      <PlatformCard title="Recent platform activity" description="Commerce, notification and AI events returned by the trusted overview.">
        {!data ? <EmptyPlatformState message={loading ? "Loading activity…" : "Activity unavailable."}/> : !data.recentActivity?.length ? <EmptyPlatformState message="No activity returned."/> : <div className="divide-y divide-slate-100">{data.recentActivity.map(item => <div key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-3"><div className="min-w-0"><p className="font-bold text-brand-navy">{item.title}</p><p className="mt-1 break-words text-sm text-slate-600">{item.detail}</p></div>{item.createdAt && <time className="text-xs text-slate-500">{new Date(item.createdAt).toLocaleString()}</time>}</div>)}</div>}
      </PlatformCard>
    </div>
  </PlatformLayout>;
}
