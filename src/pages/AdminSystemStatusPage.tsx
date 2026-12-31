import { Activity, Database, HardDrive, Sparkles, Wifi } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import AdminLayout from "../components/layout/AdminLayout";
import DashboardWidget from "../components/dashboard/DashboardWidget";

export default function AdminSystemStatusPage() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  const services = [
    { label: "Browser network", value: online ? "Online" : "Offline", icon: Wifi },
    { label: "Firestore", value: "Not checked", icon: Database },
    { label: "Storage", value: "Not checked", icon: HardDrive },
    { label: "Medi", value: "Not checked", icon: Sparkles },
  ];
  return <AdminLayout title="System Status" subtitle="Session connectivity and operational support.">
    <div className="grid gap-5 lg:grid-cols-2">
      <DashboardWidget title="Session indicators" description="Browser connectivity does not confirm backend service availability.">
        <div className="grid gap-3 sm:grid-cols-2">{services.map(({ label, value, icon: Icon }) => <div key={label} className="rounded-2xl border border-slate-200 bg-slate-50 p-4"><Icon className="text-brand-link" size={20}/><p className="mt-3 text-sm font-semibold text-slate-500">{label}</p><p className="mt-1 font-bold text-brand-navy">{value}</p></div>)}</div>
      </DashboardWidget>
      <DashboardWidget title="Diagnostics" description="Use the existing diagnostic tools if you have the required permissions.">
        <Link to="/founder/diagnostics" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-brand-border bg-brand-soft px-4 py-2 text-sm font-bold text-brand-link"><Activity size={17}/> Open advanced diagnostics</Link>
      </DashboardWidget>
    </div>
  </AdminLayout>;
}
