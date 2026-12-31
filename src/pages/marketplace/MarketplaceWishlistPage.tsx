import { ArrowLeft, BookOpen, Heart, ShoppingCart } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import useAuth from "../../hooks/useAuth";
import { MarketplaceCommerceService, type MarketplaceProduct } from "../../domains/marketplace";
function money(amount:number,currency:string){return new Intl.NumberFormat("en-UG",{style:"currency",currency,maximumFractionDigits:0}).format(amount)}
export default function MarketplaceWishlistPage() {
  const {currentUser} = useAuth();
  if (!currentUser) return <Navigate to="/login" replace/>;
  return <Wishlist key={currentUser.uid} uid={currentUser.uid}/>;
}
function Wishlist({uid}: {uid:string}) {
  const [products,setProducts] = useState<MarketplaceProduct[]>([]);
  const [loading,setLoading] = useState(true);
  const [loadError,setLoadError] = useState(false);
  const [message,setMessage] = useState("");
  const [busy,setBusy] = useState<string|null>(null);
  const reload = useCallback(async () => {
    setLoading(true); setLoadError(false);
    try { setProducts(await MarketplaceCommerceService.listWishlistProducts(uid)); }
    catch(cause) { console.error(cause); setLoadError(true); }
    finally { setLoading(false); }
  }, [uid]);
  useEffect(() => { void reload(); }, [reload]);
  async function remove(id:string) {
    setBusy(id); setMessage("");
    try { await MarketplaceCommerceService.toggleWishlist(uid,id); await reload(); }
    catch(cause) { setMessage(cause instanceof Error ? cause.message : "Unable to remove saved item."); }
    finally { setBusy(null); }
  }
  async function add(product:MarketplaceProduct) {
    setBusy(product.id); setMessage("");
    try { await MarketplaceCommerceService.addToCart(uid,product); setMessage("Added to cart."); }
    catch(cause) { setMessage(cause instanceof Error ? cause.message : "Unable to add to cart."); }
    finally { setBusy(null); }
  }
  return <div className="min-h-screen bg-slate-50"><main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
    <Link to="/marketplace" className="inline-flex items-center gap-2 text-sm font-bold text-brand-link"><ArrowLeft size={17}/> Marketplace</Link>
    <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl border-t-4 border-brand-gold bg-brand-secondary p-6 text-white"><h1 className="flex items-center gap-3 text-2xl font-bold sm:text-3xl"><Heart size={26}/> Saved resources</h1><Link to="/marketplace/cart" aria-label="View cart" className="rounded-xl bg-white/10 p-3"><ShoppingCart size={22}/></Link></div>
    {message && <p role="status" className="mt-4 rounded-xl border border-brand-border bg-white p-4 text-brand-navy">{message}</p>}
    {loading ? <p role="status" className="mt-6 rounded-2xl bg-white p-6 text-slate-600">Loading wishlist…</p> : loadError ? <div role="alert" className="mt-6 rounded-xl bg-red-50 p-5 text-red-800">Unable to load saved resources. <button onClick={() => void reload()} className="font-bold underline">Try again</button></div> : products.length === 0 ? <div className="mt-6 rounded-2xl border bg-white p-10 text-center"><Heart className="mx-auto text-brand-link" size={35}/><h2 className="mt-3 text-xl font-bold text-brand-navy">No saved resources yet</h2><Link to="/marketplace" className="mt-4 inline-block rounded-xl bg-brand-soft px-4 py-3 font-bold text-brand-link">Browse marketplace</Link></div> : <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{products.map(product => <article key={product.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><Link to={`/marketplace/products/${product.id}`}><div className="flex aspect-[16/9] items-center justify-center bg-brand-soft text-brand-link">{product.thumbnailUrl ? <img src={product.thumbnailUrl} alt="" loading="lazy" className="h-full w-full object-cover"/> : <BookOpen size={38}/>}</div><div className="p-5 pb-0"><h2 className="text-lg font-bold text-brand-navy">{product.title}</h2><p className="mt-1 text-sm text-slate-600">{product.sellerName}</p><p className="mt-3 font-bold text-brand-navy">{money(product.price.amount,product.price.currency)}</p></div></Link><div className="flex flex-wrap gap-2 p-5"><button disabled={busy !== null} onClick={() => void add(product)} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-brand-primary px-4 py-3 font-bold text-brand-on-primary disabled:opacity-50"><ShoppingCart size={18}/>Add to cart</button><button disabled={busy !== null} onClick={() => void remove(product.id)} className="rounded-xl border border-slate-200 px-4 py-3 font-bold text-rose-700 disabled:opacity-50">Remove</button></div></article>)}</div>}
  </main></div>;
}
