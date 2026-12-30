import type { ReactNode } from "react";

interface BadgeProps {
  children: ReactNode;
}

export default function Badge({ children }: BadgeProps) {
  return (
    <span className="inline-flex rounded-full bg-brand-soft px-4 py-2 text-sm font-semibold text-brand-link">
      {children}
    </span>
  );
}