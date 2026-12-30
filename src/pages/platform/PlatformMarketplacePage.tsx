import { useCallback, useEffect, useState } from "react";
import { collection, getDocs, orderBy, query } from "firebase/firestore";
import { db } from "../../config/firebase";
import PlatformLayout from "../../components/platform/PlatformLayout";
import { MarketplaceService, type MarketplaceProduct } from "../../domains/marketplace";
import useAuth from "../../hooks/useAuth";

type ModerationAction = "unpublish" | "republish";

export default function PlatformMarketplacePage() {
  const { userProfile } = useAuth();
  const canModerate = ["super_admin", "platform_admin"].includes(String(userProfile?.platformRole ?? ""));
  const [items, setItems] = useState<MarketplaceProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [workingId, setWorkingId] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await getDocs(query(collection(db, "marketplaceProducts"), orderBy("updatedAt", "desc")));
      setItems(snap.docs.map(s => ({ ...s.data(), id: s.id }) as MarketplaceProduct));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Marketplace products could not be loaded.");
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function moderate(productId: string, action: ModerationAction) {
    if (!canModerate) return;
    const reason = (notes[productId] || "").trim();
    if (action === "unpublish" && !reason) { setError("Enter a reason for unpublishing this listing."); return; }
    setWorkingId(productId); setMessage(""); setError("");
    try {
      await MarketplaceService.setPublication(productId, action, reason);
      setMessage(action === "unpublish" ? "Listing unpublished. Only a platform administrator can restore it." : "Listing republished and available in the marketplace.");
      setNotes(current => ({ ...current, [productId]: "" }));
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The moderation action could not be completed."); }
    finally { setWorkingId(""); }
  }

  const filtered = items.filter(item => (filter === "all" || (filter === "moderated" ? ["hidden", "rejected", "archived"].includes(item.status) : item.status === filter)) &&
    [item.title, item.sellerName, item.type].join(" ").toLowerCase().includes(search.trim().toLowerCase()));
  return <PlatformLayout title="Marketplace Operations" subtitle="Tutors publish directly. Manage marketplace visibility and restore unpublished listings when appropriate.">
    {message && <p role="status" className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 font-semibold text-emerald-900">{message}</p>}
    {error && <p role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">{error}</p>}
    {!canModerate && <p className="mb-4 text-sm text-slate-500">Only Super Admins and Platform Admins can change listing publication status.</p>}
    <div className="rounded-2xl border bg-white">
      <div className="border-b p-5">
        <h2 className="text-xl font-black">Marketplace listings</h2>
        <div className="mt-4 flex flex-wrap gap-3">
          <input aria-label="Search listings" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search products or tutors" className="flex-1 rounded-lg border px-3 py-2"/>
          <select aria-label="Filter publication status" value={filter} onChange={e => setFilter(e.target.value)} className="rounded-lg border px-3 py-2">
            <option value="all">All statuses</option><option value="published">Published</option><option value="moderated">Unpublished / moderated</option><option value="draft">Drafts</option><option value="submitted">Previously submitted</option><option value="review">Previous review</option>
          </select>
          <button className="rounded-lg border px-3 py-2 font-semibold" onClick={() => void load()} disabled={loading}>Refresh</button>
        </div>
      </div>
      {loading ? <div className="p-8 text-center">Loading products…</div> : filtered.length === 0 ? <div className="p-8 text-center text-slate-600">No matching marketplace products.</div> : <div className="divide-y">{filtered.map(item => {
        const isLive = item.status === "published";
        const canRestore = ["hidden", "rejected", "archived", "submitted", "review"].includes(item.status);
        return <article key={item.id} className="flex flex-col justify-between gap-4 p-5 lg:flex-row">
          <div className="flex min-w-0 gap-4">
            {item.thumbnailUrl ? <img src={item.thumbnailUrl} alt="" className="h-20 w-28 rounded-xl border object-cover"/> : <div className="h-20 w-28 rounded-xl bg-slate-100"/>}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-black">{item.title}</h3>
                <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${isLive ? "bg-emerald-100 text-emerald-900" : "bg-slate-100 text-slate-700"}`}>{item.status === "hidden" ? "Unpublished by admin" : item.status}</span>
              </div>
              <p className="mt-1 text-sm text-slate-600">{item.sellerName} · {String(item.type ?? "").replaceAll("_", " ")} · {item.price?.currency} {item.price?.amount?.toLocaleString()}</p>
              {item.moderation?.reason && <p className="mt-2 text-sm text-slate-600">Moderation reason: {item.moderation.reason}</p>}
              {item.approval?.manualDecisionReason && !item.moderation?.reason && <p className="mt-2 text-sm text-slate-600">Previous review: {item.approval.manualDecisionReason}</p>}
            </div>
          </div>
          {canModerate && (isLive || canRestore) && <div className="w-full max-w-md">
            <label className="block text-sm font-semibold" htmlFor={`moderation-${item.id}`}>Moderation reason {isLive ? "(required)" : "(optional)"}</label>
            <textarea id={`moderation-${item.id}`} value={notes[item.id] || ""} onChange={e => setNotes(current => ({ ...current, [item.id]: e.target.value }))} rows={2} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"/>
            {isLive ? <button disabled={Boolean(workingId)} onClick={() => void moderate(item.id, "unpublish")} className="mt-2 rounded-lg bg-red-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">Unpublish</button>
              : <button disabled={Boolean(workingId)} onClick={() => void moderate(item.id, "republish")} className="mt-2 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">{["submitted", "review"].includes(item.status) ? "Publish legacy listing" : "Republish"}</button>}
          </div>}
        </article>;
      })}</div>}
    </div>
  </PlatformLayout>;
}
