import { Database, RefreshCw, Sparkles, Users } from "lucide-react";
import PlatformLayout from "../../components/platform/PlatformLayout";
import PlatformMetric from "../../components/platform/PlatformMetric";
import PlatformCard from "../../components/platform/PlatformCard";
import EmptyPlatformState from "../../components/platform/EmptyPlatformState";
import { PlatformService } from "../../domains/platform";
import { usePlatformRecords } from "../../domains/platform/presentation/usePlatformRecords";
import useAuth from "../../hooks/useAuth";

export default function PlatformUsagePage() {
  const { currentUser } = useAuth();
  return <Usage key={currentUser?.uid}/>;
}
function Usage() {
  const s = usePlatformRecords(PlatformService.listUsage);
  const total = (key: "aiRequests" | "aiTokens" | "storageBytes" | "activeStudents" | "activeTutors", format: (n:number) => string = n => n.toLocaleString()) => {
    if (s.loading) return "…";
    if (s.error || !s.records.length) return "—";
    const values = s.records.map(row => row[key]);
    if (values.some(value => typeof value !== "number" || !Number.isFinite(value))) return "—";
    return format(values.reduce((sum,value) => sum + value, 0));
  };
  return <PlatformLayout title="AI & Storage Usage" subtitle="Recorded tenant usage ledgers. Totals span the periods represented by the loaded records." actions={<button type="button" disabled={s.loading} onClick={() => void s.refresh()} className="inline-flex items-center gap-2 rounded-xl border border-brand-border bg-white px-3 py-2 text-sm font-semibold text-brand-link disabled:opacity-50"><RefreshCw size={17}/> Refresh</button>}>
    {s.error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">Tenant usage records could not be loaded.</p>}
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <PlatformMetric label="AI requests" value={total("aiRequests")} icon={Sparkles}/>
      <PlatformMetric label="AI tokens" value={total("aiTokens")} icon={Sparkles}/>
      <PlatformMetric label="Recorded storage (sum of ledger entries)" value={total("storageBytes",n => `${(n / 1073741824).toFixed(2)} GB`)} helper="Not current live storage" icon={Database}/>
      <PlatformMetric label="Recorded student-period counts" value={total("activeStudents")} helper="Not unique students" icon={Users}/>
      <PlatformMetric label="Recorded tutor-period counts" value={total("activeTutors")} helper="Not unique tutors" icon={Users}/>
    </div>
    <div className="mt-6"><PlatformCard title="Tenant usage ledgers">{s.loading || s.error || s.records.length === 0 ? <EmptyPlatformState message={s.loading ? "Loading ledgers…" : s.error ? "Usage records unavailable." : "No usage ledgers returned."}/> : <div className="divide-y divide-slate-100">{s.records.map(r => <div key={r.id} className="grid gap-2 py-3 text-sm sm:grid-cols-5"><b className="break-words text-brand-navy">{r.tenantId}</b><span>{r.period}</span><span>{r.aiRequests} AI requests</span><span>{(r.storageBytes/1048576).toFixed(1)} MB</span><span>{r.activeStudents} students</span></div>)}</div>}</PlatformCard></div>
  </PlatformLayout>;
}
