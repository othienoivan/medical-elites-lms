import { ArrowLeft, CreditCard, ShieldCheck, Smartphone } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import useAuth from "../../hooks/useAuth";
import { MarketplaceCommerceService, type MarketplaceCart } from "../../domains/marketplace";

function money(amount: number, currency: string) {
  return new Intl.NumberFormat("en-UG", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);
}
export default function MarketplaceCheckoutPage() {
  const { currentUser, userProfile } = useAuth();
  if (!currentUser) return <Navigate to="/login" replace/>;
  return <Checkout key={currentUser.uid} uid={currentUser.uid} name={userProfile?.fullName ?? ""} initialEmail={userProfile?.email ?? currentUser.email ?? ""}/>;
}
function Checkout({ uid, name, initialEmail }: { uid: string; name: string; initialEmail: string }) {
  const [cart, setCart] = useState<MarketplaceCart | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [fullName, setFullName] = useState(name);
  const [email, setEmail] = useState(initialEmail);
  const [phone, setPhone] = useState("");
  const [method, setMethod] = useState<"card" | "mobile_money">("mobile_money");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitting = useRef(false);
  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError(null); setCart(null);
    void MarketplaceCommerceService.getCart(uid).then(result => { if (!cancelled) setCart(result); })
      .catch(cause => { console.error(cause); if (!cancelled) setError("Unable to load your cart. Please try again."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [uid, attempt]);
  const total = useMemo(() => cart?.items.reduce((sum, item) => sum + item.price.amount * item.quantity, 0) ?? 0, [cart]);
  if (cart && cart.items.length === 0) return <Navigate to="/marketplace/cart" replace/>;
  const currency = cart?.items[0]?.price.currency;
  const mixedCurrency = Boolean(currency && cart?.items.some(item => item.price.currency !== currency));
  async function checkout(event: FormEvent) {
    event.preventDefault();
    if (!cart?.items.length || submitting.current || mixedCurrency) return;
    submitting.current = true; setSaving(true); setError(null);
    try {
      const result = await MarketplaceCommerceService.checkout({
        fullName, email, phoneNumber: phone, paymentMethod: method,
        returnUrl: `${window.location.origin}/marketplace/orders?payment=complete`,
        idempotencyKey: `cart-${uid}-${Date.now()}`,
      });
      window.location.assign(result.checkoutUrl);
    } catch (cause) {
      console.error(cause);
      setError(cause instanceof Error ? cause.message : "Unable to start checkout.");
      submitting.current = false; setSaving(false);
    }
  }
  return <div className="min-h-screen bg-slate-50">
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <Link to="/marketplace/cart" className="inline-flex items-center gap-2 text-sm font-semibold text-brand-link"><ArrowLeft size={17}/> Back to cart</Link>
      <div className="mt-5 rounded-2xl border-t-4 border-brand-gold bg-brand-secondary p-6 text-white sm:p-8"><h1 className="text-3xl font-bold">Secure checkout</h1><p className="mt-2 text-white/80">Review your resources and select how to pay.</p></div>
      {loading ? <p role="status" className="mt-6 rounded-2xl bg-white p-6 text-slate-600">Loading your cart…</p> : !cart ? <div role="alert" className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-5 text-red-800"><p>{error ?? "Unable to load your cart."}</p><button type="button" onClick={() => setAttempt(value => value + 1)} className="mt-3 rounded-lg bg-white px-4 py-2 font-semibold">Retry</button></div> : <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <form onSubmit={checkout} className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
          <h2 className="text-xl font-bold text-brand-navy">Your details</h2>
          <fieldset disabled={saving} className="mt-5 grid gap-5">
            <label className="grid gap-2 text-sm font-semibold text-slate-700">Full name<input required autoComplete="name" className="input" value={fullName} onChange={e => setFullName(e.target.value)}/></label>
            <label className="grid gap-2 text-sm font-semibold text-slate-700">Email<input required type="email" autoComplete="email" className="input" value={email} onChange={e => setEmail(e.target.value)}/></label>
            <fieldset><legend className="mb-3 text-sm font-semibold text-slate-700">Payment method</legend><div className="grid gap-3 sm:grid-cols-2">
              {[{ value: "mobile_money" as const, label: "Mobile Money", icon: Smartphone }, { value: "card" as const, label: "Card", icon: CreditCard }].map(({value,label,icon: Icon}) => <label key={value} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 font-semibold ${method === value ? "border-brand-primary bg-brand-soft text-brand-link" : "border-slate-200 text-slate-700"}`}><input type="radio" name="paymentMethod" value={value} checked={method === value} onChange={() => setMethod(value)} className="accent-brand-primary"/><Icon size={21}/>{label}</label>)}
            </div></fieldset>
            {method === "mobile_money" && <label className="grid gap-2 text-sm font-semibold text-slate-700">Mobile Money number<input required type="tel" autoComplete="tel" className="input" value={phone} onChange={e => setPhone(e.target.value)} placeholder="2567XXXXXXXX"/></label>}
            {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
            {mixedCurrency && <p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Your cart contains multiple currencies. Return to the cart and keep items in one currency.</p>}
            <button type="submit" disabled={saving || mixedCurrency} className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand-primary px-5 py-3 font-bold text-brand-on-primary hover:bg-brand-hover disabled:opacity-60"><ShieldCheck size={20}/>{saving ? "Opening Flutterwave…" : "Continue to payment"}</button>
          </fieldset>
          <p className="mt-4 text-sm leading-6 text-slate-600">Payment is completed on Flutterwave. The server confirms the final amount and purchase before granting access.</p>
        </form>
        <aside className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"><h2 className="text-xl font-bold text-brand-navy">Order summary</h2>{cart.items.map(item => <div key={item.productId} className="mt-4 flex justify-between gap-3 border-b border-slate-100 pb-4"><p className="min-w-0 text-sm font-semibold text-slate-800">{item.title}{item.quantity > 1 && <span className="block font-normal text-slate-500">Quantity: {item.quantity}</span>}</p><p className="shrink-0 text-sm font-semibold text-brand-navy">{money(item.price.amount * item.quantity, item.price.currency)}</p></div>)}<div className="mt-5 flex justify-between gap-3 font-bold text-brand-navy"><span>Estimated total</span><span>{currency && !mixedCurrency ? money(total, currency) : "—"}</span></div></aside>
      </div>}
    </main>
  </div>;
}
