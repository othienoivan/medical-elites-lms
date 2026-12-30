import { ArrowRight, Sparkles } from "lucide-react";

export default function MediInsight({
  title = "Medi recommendation",
  message,
  actionLabel,
  onAction,
  academic = false,
}: {
  title?: string;
  message: string;
  actionLabel: string;
  onAction: () => void;
  academic?: boolean;
}) {
  return (
    <div className={`overflow-hidden rounded-2xl p-6 text-white ${academic ? "bg-brand-secondary border-t-2 border-brand-gold" : "bg-gradient-to-br from-indigo-700 via-violet-700 to-purple-800 shadow-lg"}`}>
      <div className="flex items-center gap-3">
        <span className="rounded-2xl bg-white/15 p-3"><Sparkles size={24} /></span>
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-white/75">Medical Elites AI</p>
          <h2 className="mt-1 text-xl font-bold">{title}</h2>
        </div>
      </div>
      <p className="mt-5 leading-7 text-white/85">{message}</p>
      <button
        type="button"
        onClick={onAction}
        className={`mt-6 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold transition hover:shadow-md focus-visible:ring-2 focus-visible:ring-white ${academic ? "text-brand-navy hover:bg-slate-100" : "text-indigo-700 hover:bg-indigo-50"}`}
      >
        {actionLabel} <ArrowRight size={17} />
      </button>
    </div>
  );
}
