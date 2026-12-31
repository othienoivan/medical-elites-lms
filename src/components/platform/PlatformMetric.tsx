import type { LucideIcon } from "lucide-react";
export default function PlatformMetric({ label, value, helper, icon: Icon }: { label: string; value: string | number; helper?: string; icon: LucideIcon }) {
  return <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><div className="rounded-2xl bg-brand-soft p-3 text-brand-link"><Icon size={21}/></div></div><p className="mt-4 text-sm font-bold text-slate-500">{label}</p><p className="mt-1 break-words text-2xl font-bold tracking-tight text-brand-navy sm:text-3xl">{value}</p>{helper && <p className="mt-2 text-xs text-slate-500">{helper}</p>}</div>;
}
