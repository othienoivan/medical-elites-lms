import { ArrowLeft, ShieldCheck } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import useAuth from "../../hooks/useAuth";
import PaymentMethodSelector, { type MarketplacePaymentMethod } from "../../components/marketplace/PaymentMethodSelector";
import { MarketplaceCommerceService, type MarketplaceCart } from "../../domains/marketplace";

function money(amount: number, currency: string) {
  return new Intl.NumberFormat("en-UG", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);
}
export default function MarketplaceCheckoutPage() {
  const { loading: pendingAuth, currentUser, userProfile } = useAuth();
  if (pendingAuth) return <p role="status">Loading checkout…</p>;
  return <Checkout key={currentUser?.uid ?? "visitor"} uid={currentUser?.uid ?? ""} name={userProfile?.fullName ?? ""} initialEmail={userProfile?.email ?? currentUser?.email ?? ""}/>;
}
function Checkout({ uid, name, initialEmail }: { uid: string; name: string; initialEmail: string }) {
  const [cart, setCart] = useState<MarketplaceCart | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [fullName, setFullName] = useState(name);
  const [email, setEmail] = useState(initialEmail);
  const [phone, setPhone] = useState("");
  const [method, setMethod] = useState<MarketplacePaymentMethod | null>(null);
  const [code,setCode]=useState("");
  const [discount,setDiscount]=useState<{discountAmount:number;totalAmount:number}|null>(null);
  const [checking,setChecking]=useState(false);
  async function apply(){
    if(discount){setCode("");setDiscount(null);setError(null);return;}
    setChecking(true);setError(null);
    try{setDiscount(await MarketplaceCommerceService.validateCoupon({code,cart:true,...(!uid ? {productIds:cart?.items.map(item=>item.productId)} : {})}));}
    catch(e){setError(e instanceof Error?e.message:"Coupon could not be checked.");}
    finally{setChecking(false);}
  }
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
    if(code.trim()&&!discount){setError("Apply the coupon or remove the code first.");return;}
    if (!method && discount?.totalAmount!==0) { setError("Choose Bank card or Mobile Money before continuing."); return; }
    if (method === "mobile_money" && !phone.trim() && discount?.totalAmount!==0) { setError("Enter your Mobile Money number."); return; }
    submitting.current = true; setSaving(true); setError(null);
    try {
      const result = await MarketplaceCommerceService.checkout({
        ...(!uid ? {productIds:cart.items.map(item=>item.productId)} : {}),
        fullName, email, phoneNumber: method === "mobile_money" ? phone.trim() : undefined, paymentMethod: discount?.totalAmount===0?"card":method??"card",expectedTotal:discount?.totalAmount ?? total,couponCode:discount?code:undefined,
        returnUrl: `${window.location.origin}/marketplace/orders?payment=complete`,
        idempotencyKey: `cart-${crypto.randomUUID()}`,
      });
      if (!uid) sessionStorage.setItem("me.cart.order."+result.transactionReference,JSON.stringify(cart.items.map(item=>item.productId)));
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
          <h2 className="text-xl font-bold text-brand-navy">{uid ? "Your details" : "Guest checkout"}</h2>
          {!uid && <p className="mt-2 text-sm text-slate-600">Pay first, then sign in or create an account and verify this email to access your purchases.</p>}
          <fieldset disabled={saving} className="mt-5 grid gap-5">
            <label className="grid gap-2 text-sm font-semibold text-slate-700">Full name<input required autoComplete="name" className="input" value={fullName} onChange={e => setFullName(e.target.value)}/></label>
            <label className="grid gap-2 text-sm font-semibold text-slate-700">Email<input required type="email" autoComplete="email" className="input" value={email} onChange={e => setEmail(e.target.value)}/></label>
            <label className="font-semibold">Coupon code</label>
            <div className="flex gap-2"><input aria-label="Coupon code" disabled={checking} maxLength={40} className="input min-w-0 flex-1" value={code} onChange={e=>{setCode(e.target.value.toUpperCase());setDiscount(null);setError(null);}}/>
              <button type="button" disabled={checking||!code.trim()} className="font-bold text-brand-link" onClick={()=>void apply()}>{checking?"Checking…":discount?"Remove":"Apply"}</button></div>
            {discount&&currency&&<p role="status" className="font-bold text-emerald-700">You save {money(discount.discountAmount,currency)}</p>}
            {discount?.totalAmount!==0 && <PaymentMethodSelector method={method} onMethodChange={value => { setMethod(value); setError(null); }} phone={phone} onPhoneChange={setPhone} disabled={saving}/>}
            {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
            {mixedCurrency && <p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Your cart contains multiple currencies. Return to the cart and keep items in one currency.</p>}
            <button type="submit" disabled={saving || checking || mixedCurrency || (discount?.totalAmount!==0 && (!method || (method === "mobile_money" && !phone.trim())))} className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand-primary px-5 py-3 font-bold text-brand-on-primary hover:bg-brand-hover disabled:opacity-60"><ShieldCheck size={20}/>{saving ? "Opening Flutterwave…" : discount?.totalAmount===0 ? "Claim free access" : "Continue to payment"}</button>
          </fieldset>
          <p className="mt-4 text-sm leading-6 text-slate-600">Payment is completed on Flutterwave. The server confirms the final amount and purchase before granting access.</p>
        </form>
        <aside className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"><h2 className="text-xl font-bold text-brand-navy">Order summary</h2>{cart.items.map(item => <div key={item.productId} className="mt-4 flex justify-between gap-3 border-b border-slate-100 pb-4"><p className="min-w-0 text-sm font-semibold text-slate-800">{item.title}{item.quantity > 1 && <span className="block font-normal text-slate-500">Quantity: {item.quantity}</span>}</p><p className="shrink-0 text-sm font-semibold text-brand-navy">{money(item.price.amount * item.quantity, item.price.currency)}</p></div>)}<div className="mt-5 flex justify-between gap-3 font-bold text-brand-navy"><span>Estimated total</span><span>{currency && !mixedCurrency ? money(discount?.totalAmount??total, currency) : "—"}</span></div></aside>
      </div>}
    </main>
  </div>;
}
