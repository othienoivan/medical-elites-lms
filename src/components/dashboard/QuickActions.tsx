import type { ElementType } from "react";

export type QuickAction = {
  label: string;
  description?: string;
  icon: ElementType;
  onClick: () => void;
};

export default function QuickActions({ actions, academic = false }: { actions: QuickAction[]; academic?: boolean }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {actions.map((action) => {
        const Icon = action.icon;
        return (
          <button
            key={action.label}
            type="button"
            onClick={action.onClick}
            className={`group flex min-w-0 min-h-20 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-left transition hover:shadow-sm focus-visible:ring-2 ${academic ? "hover:border-brand-border hover:bg-brand-soft focus-visible:ring-brand-primary" : "hover:border-blue-300 hover:bg-blue-50 focus-visible:ring-blue-500"}`}
          >
            <span className={`shrink-0 rounded-xl bg-white p-3 shadow-sm transition ${academic ? "text-brand-link group-hover:bg-brand-primary group-hover:text-brand-on-primary" : "text-blue-700 group-hover:bg-blue-700 group-hover:text-white"}`}>
              <Icon size={21} />
            </span>
            <span>
              <span className="block font-bold text-slate-900">{action.label}</span>
              {action.description && <span className="mt-1 block text-xs text-slate-500">{action.description}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}
