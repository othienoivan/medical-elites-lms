import { useEffect, useState } from "react";
import { ArrowRight, Banknote, CreditCard, FileText, WalletCards, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import PlatformLayout from "../../../components/platform/PlatformLayout";
import PlatformMetric from "../../../components/platform/PlatformMetric";
import PlatformCard from "../../../components/platform/PlatformCard";
import { FinanceService } from "../../../domains/finance";
import { metricValue } from "../../../branding/platformOverview";
import useAuth from "../../../hooks/useAuth";

const cards = [
  { label: "Subscriptions", collection: "subscriptions", icon: CreditCard, path: "/platform/finance/subscriptions" },
  { label: "Wallets", collection: "wallets", icon: WalletCards, path: "/platform/finance/wallets" },
  { label: "Invoices", collection: "invoices", icon: FileText, path: "/platform/finance/invoices" },
  { label: "Payments", collection: "payments", icon: Banknote, path: "/platform/finance/payments" },
] as const;
export default function FinanceDashboardPage() {
  const { currentUser } = useAuth();
  return <FinanceOverview key={currentUser?.uid}/>;
}
function FinanceOverview() {
  const [counts, setCounts] = useState<Array<number | undefined>>([]);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setLoading(true); setCounts([]);
    void Promise.allSettled(cards.map(card => FinanceService.list(card.collection))).then(results => {
      if (!cancelled) { setCounts(results.map(result => result.status === "fulfilled" ? result.value.length : undefined)); setLoading(false); }
    });
    return () => { cancelled = true; };
  }, [attempt]);
  return <PlatformLayout title="Finance Centre" subtitle="Commerce, billing, ledgers and revenue operations." actions={<button type="button" disabled={loading} onClick={() => setAttempt(value => value + 1)} className="inline-flex items-center gap-2 rounded-xl border border-brand-border bg-white px-3 py-2 text-sm font-semibold text-brand-link disabled:opacity-50"><RefreshCw size={17}/> Refresh</button>}>
    {!loading && counts.some(value => value === undefined) && <p role="alert" className="mb-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Some finance records could not be loaded. Unavailable figures are not zero.</p>}
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{cards.map((card,i) => <Link key={card.collection} to={card.path} className="rounded-2xl transition hover:shadow-md"><PlatformMetric label={card.label} value={metricValue(counts[i],loading)} helper="Records returned by the existing finance service" icon={card.icon}/></Link>)}</div>
    <div className="mt-6"><PlatformCard title="Finance operations" description="Open the existing finance controls to review individual transactions and commission rules.">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[["Flutterwave commerce","/platform/finance/commerce"],["Revenue sharing","/platform/finance/revenue-sharing"],["Commission rules","/platform/finance/commission-rules"],["Withdrawals","/platform/finance/withdrawals"],["Plans","/platform/finance/plans"],["Finance operations","/platform/finance/operations"]].map(([label,path]) => <Link key={path} to={path} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-4 font-semibold text-brand-navy hover:bg-brand-soft">{label}<ArrowRight size={18} className="text-brand-link"/></Link>)}</div>
    </PlatformCard></div>
  </PlatformLayout>;
}
