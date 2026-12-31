import type { ReactNode } from "react";
export default function PlatformCard({ title, description, children, action, className = "" }: { title: string; description?: string; children: ReactNode; action?: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm ${className}`}><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-bold text-brand-navy">{title}</h2>{description && <p className="mt-1 text-sm text-slate-500">{description}</p>}</div>{action}</div><div className="mt-5">{children}</div></section>;
}
