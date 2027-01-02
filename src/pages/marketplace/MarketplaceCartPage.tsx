import { ArrowLeft, CreditCard, ShoppingCart, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import useAuth from "../../hooks/useAuth";
import { MarketplaceCommerceService, type MarketplaceCart } from "../../domains/marketplace";
function money(amount: number, currency: string) { return new Intl.NumberFormat("en-UG", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount); }
export default function MarketplaceCartPage() {
  const { loading: pendingAuth, currentUser } = useAuth();
  if (pendingAuth) return <p role="status">Loading checkout…</p>;
  return <Cart key={currentUser?.uid ?? "visitor"} uid={currentUser?.uid ?? ""}/>;
}
function Cart({uid}: {uid: string}) {
  const [cart, setCart] = useState<MarketplaceCart | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const reload = useCallback(async () => {
    setLoading(true); setError(null);
    try { setCart(await MarketplaceCommerceService.getCart(uid)); }
    catch (cause) { console.error(cause); setCart(null); setError("Unable to load your cart."); }
    finally { setLoading(false); }
  }, [uid]);
  useEffect(() => { void reload(); }, [reload]);
  async function remove(productId: string) {
    setBusy(productId); setError(null);
    try { await MarketplaceCommerceService.removeFromCart(uid, productId); await reload(); }
    catch (cause) { console.error(cause); setError("Unable to remove this resource. Please try again."); }
    finally { setBusy(null); }
  }
  const currency = cart?.items[0]?.price.currency;
  const mixed = Boolean(currency && cart?.items.some(item => item.price.currency !== currency));
  const total = cart?.items.reduce((sum,item) => sum + item.price.amount * item.quantity, 0) ?? 0;
  return <div className="min-h-screen bg-slate-50"><main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
    <Link to="/marketplace" className="inline-flex items-center gap-2 text-sm font-semibold text-brand-link"><ArrowLeft size={17}/> Continue browsing</Link>
    <div className="mt-5 flex items-center gap-3 rounded-2xl border-t-4 border-brand-gold bg-brand-secondary p-6 text-white"><ShoppingCart size={28}/><h1 className="text-3xl font-bold">Shopping cart</h1></div>
    {error && <div role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">{error} {!cart && <button onClick={() => void reload()} className="ml-2 font-bold underline">Retry</button>}</div>}
    {loading ? <p role="status" className="mt-6 rounded-2xl bg-white p-6 text-slate-600">Loading cart…</p> : !cart ? null : cart.items.length === 0 ? <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-10 text-center"><ShoppingCart className="mx-auto text-brand-link" size={35}/><h2 className="mt-3 text-xl font-bold text-brand-navy">Your cart is empty</h2><Link className="mt-4 inline-block rounded-xl bg-brand-soft px-4 py-3 font-bold text-brand-link" to="/marketplace">Browse marketplace</Link></div> : <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section className="space-y-3">{cart.items.map(item => <article key={item.productId} className="flex flex-wrap items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-nowrap sm:gap-4 sm:p-5"><div className="flex h-20 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-brand-soft sm:h-24 sm:w-32">{item.thumbnailUrl ? <img src={item.thumbnailUrl} alt="" className="h-full w-full object-cover"/> : <ShoppingCart className="text-brand-link" size={25}/>}</div><div className="min-w-0 flex-1"><Link to={`/marketplace/products/${item.productId}`} className="font-bold text-brand-navy hover:text-brand-link">{item.title}</Link><p className="mt-1 text-sm text-slate-600">{item.sellerName}</p><p className="mt-2 font-semibold">{money(item.price.amount * item.quantity,item.price.currency)}{item.quantity > 1 && <span className="ml-2 text-xs text-slate-500">Qty: {item.quantity}</span>}</p></div><button aria-label={`Remove ${item.title}`} disabled={busy !== null} onClick={() => void remove(item.productId)} className="rounded-lg p-2 text-red-700 hover:bg-red-50 disabled:opacity-50"><Trash2 size={20}/></button></article>)}</section>
      <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-6"><h2 className="text-xl font-bold text-brand-navy">Order summary</h2><p className="mt-4 text-sm text-slate-600">{cart.items.length} resource{cart.items.length === 1 ? "" : "s"}</p><div className="mt-4 flex justify-between gap-3 border-t border-slate-100 pt-4 text-lg font-bold text-brand-navy"><span>Estimated total</span><span>{currency && !mixed ? money(total,currency) : "—"}</span></div>
      {mixed ? <p role="alert" className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Keep items in one currency to proceed.</p> : <Link to="/marketplace/checkout" className="mt-5 flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand-primary px-4 py-3 font-bold text-brand-on-primary hover:bg-brand-hover"><CreditCard size={20}/> Proceed to checkout</Link>}</aside>
    </div>}
  </main></div>;
}
