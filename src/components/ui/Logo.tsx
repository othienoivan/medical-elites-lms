import { MEDICAL_ELITES_BRAND } from "../../branding/identity";

type Props = { variant?: "light" | "dark"; compact?: boolean; tagline?: string; className?: string };

export default function Logo({ variant = "light", compact = false, tagline = MEDICAL_ELITES_BRAND.tagline, className = "" }: Props) {
  const dark = variant === "dark";
  return (
    <span className={`inline-flex min-w-0 items-center gap-3 ${className}`}>
      <img src={MEDICAL_ELITES_BRAND.emblem} alt="" width={48} height={48} className={`shrink-0 ${compact ? "h-10 w-10" : "h-12 w-12"}`} />
      <span className="min-w-0">
        <span className={`block whitespace-nowrap font-extrabold leading-tight tracking-[-0.035em] ${compact ? "text-lg" : "text-xl sm:text-2xl"} ${dark ? "text-white" : "text-brand-navy"}`}>{MEDICAL_ELITES_BRAND.name}</span>
        {tagline && <span className={`mt-1 block text-[10px] font-semibold leading-tight ${dark ? "text-brand-gold" : "text-brand-link"} ${compact ? "" : "uppercase tracking-[0.12em]"}`}>{tagline}</span>}
      </span>
    </span>
  );
}
