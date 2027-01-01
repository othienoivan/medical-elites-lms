import {
  BookOpen,
  CheckCircle2,
  Clock,
  Heart,
  ShieldCheck,
  ShoppingCart,
  Star,
  Store,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import {
  MarketplaceCommerceService,
  MarketplaceIntelligenceService,
  MarketplaceReviews,
  MarketplaceService,
  type MarketplaceProduct,
} from "../../domains/marketplace";
import useAuth from "../../hooks/useAuth";
import PaymentMethodSelector, { type MarketplacePaymentMethod } from "../../components/marketplace/PaymentMethodSelector";

function money(amount: number, currency: string) {
  return new Intl.NumberFormat("en-UG", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

export default function MarketplaceProductPage() {
  const { productId } = useParams();
  const { currentUser } = useAuth();
  return <ProductDetails key={JSON.stringify([productId, currentUser?.uid])} />;
}

function ProductDetails() {
  const { productId } = useParams();
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [product, setProduct] = useState<MarketplaceProduct | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [buying, setBuying] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<MarketplacePaymentMethod | null>(null);
  const [phone, setPhone] = useState("");
  const submitting = useRef(false);
  const [guestEmail,setGuestEmail]=useState("");
  const [guestName,setGuestName]=useState("");
  const [applying,setApplying]=useState(false);
  const [couponCode, setCouponCode] = useState("");
  const [couponSummary, setCouponSummary] = useState<{ discountAmount: number; totalAmount: number; currency: string } | null>(null);
  const [related, setRelated] = useState<MarketplaceProduct[]>([]);

  useEffect(() => {
    if (!productId) {
      setLoading(false);
      return;
    }

    let cancelled = false;

    const loadProduct = async () => {
      try {
        const item = await MarketplaceService.getProduct(productId);
        if (cancelled) return;

        setProduct(item);

        if (item?.status === "published") {
          // Analytics are optional; a failed view or recommendation must not block product access.
          void MarketplaceIntelligenceService.recordView(currentUser?.uid ?? null, item.id)
            .catch(cause => console.warn("Marketplace view could not be recorded", cause));
          void MarketplaceIntelligenceService.listRecommendations(item)
            .then(recommendations => { if (!cancelled) setRelated(recommendations); })
            .catch(cause => console.warn("Related resources could not be loaded", cause));
        }
      } catch (cause) {
        console.error("Unable to load marketplace product", cause);
        if (!cancelled) setLoadError(true);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadProduct();

    return () => {
      cancelled = true;
    };
  }, [productId, currentUser?.uid]);

  if (loading) {
    return <div className="p-12 text-center">Loading product…</div>;
  }

  const isOwner = Boolean(
    product &&
      currentUser &&
      (product.sellerId === currentUser.uid ||
        product.ownerTutorUid === currentUser.uid),
  );

  if (!product || (product.status !== "published" && !isOwner)) {
    return (
      <div className="mx-auto max-w-3xl p-12 text-center">
        <h1 className="text-3xl font-bold text-brand-navy">{loadError ? "Unable to load this resource" : "Product unavailable"}</h1>
        {loadError && <p className="mt-3 text-slate-600">Please check your connection or return to the marketplace and try again.</p>}
        <Link
          to="/marketplace"
          className="mt-4 inline-block text-brand-link"
        >
          Return to marketplace
        </Link>
      </div>
    );
  }

  const handleAddToCart = async () => {
    if (!currentUser) {
      navigate("/login");
      return;
    }

    try {
      await MarketplaceCommerceService.addToCart(currentUser.uid, product);
      setMessage("Added to cart.");
    } catch (cause) {
      setMessage(
        cause instanceof Error ? cause.message : "Unable to add to cart.",
      );
    }
  };

  const handleBuyNow = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting.current) return;
    if(couponCode.trim()&&!couponSummary){setMessage("Apply the coupon or clear the code before continuing.");return;}
    if (currentUser && product.sellerId === currentUser.uid) {
      setMessage("You cannot purchase your own product.");
      return;
    }
    if (!paymentMethod && couponSummary?.totalAmount!==0) {
      setMessage("Choose Bank card or Mobile Money before continuing.");
      return;
    }
    if (paymentMethod === "mobile_money" && !phone.trim() && couponSummary?.totalAmount!==0) {
      setMessage("Enter your Mobile Money number.");
      return;
    }
    submitting.current = true;
    setBuying(true);
    setMessage(null);
    try {
      const result = await MarketplaceCommerceService.buyProduct({
        productId: product.id,
        paymentMethod: couponSummary?.totalAmount===0?"card":paymentMethod??"card",
        ...(!currentUser?{email:guestEmail.trim(),fullName:guestName.trim()}:{}),
        phoneNumber: paymentMethod === "mobile_money" ? phone.trim() : undefined,
        returnUrl: `${window.location.origin}/student/purchases?payment=complete`,
        idempotencyKey: crypto.randomUUID(),
        expectedTotal: couponSummary?.totalAmount ?? product.price.amount,
        couponCode: couponCode.trim().toUpperCase() || undefined,
      });
      window.location.assign(result.checkoutUrl);
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Unable to start checkout.");
      submitting.current = false;
      setBuying(false);
    }
  };

  const handleApplyCoupon = async () => {
    if (!couponCode.trim()) { setCouponSummary(null); setMessage("Enter a coupon code."); return; }
    try {
      setApplying(true);
      const result = await MarketplaceCommerceService.validateCoupon({ code: couponCode.trim().toUpperCase(), productId: product.id });
      setCouponSummary(result);
      setMessage(`Coupon ${result.code} applied.`);
    } catch (cause) { setCouponSummary(null); setMessage(cause instanceof Error ? cause.message : "Unable to apply coupon."); } finally {setApplying(false);}
  };

  const handleToggleWishlist = async () => {
    if (!currentUser) {
      navigate("/login");
      return;
    }

    try {
      await MarketplaceCommerceService.toggleWishlist(
        currentUser.uid,
        product.id,
      );
      setMessage("Wishlist updated.");
    } catch (cause) {
      setMessage(
        cause instanceof Error ? cause.message : "Unable to update wishlist.",
      );
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <main className="mx-auto grid max-w-7xl gap-7 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section>
          {isOwner ? (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
              <div>
                <p className="font-black">Tutor preview</p>
                <p className="text-sm">
                  This product is currently <strong>{product.status}</strong>. {product.status === "published" ? "Buyers can view this published listing." : "This listing is not published."}
                </p>
              </div>
              <Link
                to="/tutor/commerce/products"
                className="rounded-xl border border-amber-400 bg-white px-4 py-2 text-sm font-black"
              >
                Back to My Products
              </Link>
            </div>
          ) : (
            <Link to="/marketplace" className="text-sm font-bold text-brand-link">
              ← Marketplace
            </Link>
          )}

          <div className="mt-5 overflow-hidden rounded-3xl bg-brand-soft">
            {product.thumbnailUrl ? (
              <img
                src={product.thumbnailUrl}
                alt=""
                className="aspect-video w-full object-cover"
              />
            ) : (
              <div className="flex aspect-video items-center justify-center">
                <BookOpen size={72} className="text-brand-link" />
              </div>
            )}
          </div>

          <div className="mt-8">
            <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-black uppercase text-brand-link">
              {product.type.replaceAll("_", " ")}
            </span>
            <h1 className="mt-4 text-3xl font-bold tracking-tight text-brand-navy sm:text-4xl">
              {product.title}
            </h1>
            <p className="mt-4 text-lg text-slate-600">
              {product.shortDescription}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-4 text-sm text-slate-700">
              <span className="flex items-center gap-1">
                <Star
                  className="fill-amber-400 text-amber-400"
                  size={18}
                />
                {product.ratingAverage.toFixed(1)} ({product.ratingCount})
              </span>
              <span>{product.salesCount} learners</span>
              <Link
                to={`/marketplace/sellers/${product.sellerId}`}
                className="flex items-center gap-1 font-bold text-brand-link"
              >
                <Store size={17} />
                {product.sellerName}
              </Link>
            </div>
          </div>

          <div className="mt-10 rounded-2xl border bg-white p-7">
            <h2 className="text-2xl font-black">About this product</h2>
            <p className="mt-4 whitespace-pre-wrap leading-7 text-slate-700">
              {product.description}
            </p>
          </div>

          {product.learningOutcomes.length > 0 && (
            <div className="mt-6 rounded-2xl border bg-white p-7">
              <h2 className="text-2xl font-black">What you will learn</h2>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {product.learningOutcomes.map((outcome) => (
                  <li key={outcome} className="flex gap-2 text-slate-700">
                    <CheckCircle2
                      className="mt-0.5 shrink-0 text-emerald-600"
                      size={19}
                    />
                    {outcome}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {product.status === "published" && (
            <MarketplaceReviews productId={product.id} />
          )}

          {related.length > 0 && (
            <section className="mt-6 rounded-2xl border bg-white p-7">
              <h2 className="text-2xl font-black">Related products</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {related.map((item) => (
                  <Link
                    key={item.id}
                    to={`/marketplace/products/${item.id}`}
                    className="rounded-xl border p-4 hover:border-brand-primary"
                  >
                    <p className="font-black">{item.title}</p>
                    <p className="mt-2 text-sm text-slate-600">
                      {item.shortDescription}
                    </p>
                    <p className="mt-3 font-bold text-brand-link">
                      {money(item.price.amount, item.price.currency)}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </section>

        <aside>
          <div className="sticky top-6 rounded-2xl border border-slate-200 border-t-4 border-t-brand-gold bg-white p-5 shadow-sm sm:p-7">
            <p className="text-3xl font-black">
              {money(couponSummary?.totalAmount ?? product.price.amount, couponSummary?.currency ?? product.price.currency)}
            </p>
            {couponSummary && <p className="mt-1 text-sm font-bold text-emerald-700">You save {money(couponSummary.discountAmount, couponSummary.currency)}</p>}

            {isOwner ? (
              <div className="mt-6 space-y-3">
                <div className="rounded-xl bg-slate-100 p-4 text-sm text-slate-700">
                  <p className="font-black text-slate-950">Product status</p>
                  <p className="mt-1 capitalize">{product.status.replaceAll("_", " ")}</p>
                </div>
                <Link
                  to={`/tutor/commerce/products/${product.id}/edit`}
                  className="flex w-full items-center justify-center rounded-xl bg-brand-primary px-5 py-4 font-bold text-brand-on-primary"
                >
                  Edit Product
                </Link>
              </div>
            ) : (
              <>
                <div className="mt-5 rounded-xl bg-slate-50 p-3">
                  <label className="text-xs font-black uppercase text-slate-600">Coupon code</label>
                  <div className="mt-2 flex gap-2"><input disabled={applying||buying} maxLength={40} value={couponCode} onChange={(e)=>{setCouponCode(e.target.value.toUpperCase());setCouponSummary(null);setMessage(null);}} className="min-w-0 flex-1 rounded-lg border bg-white px-3 py-2" placeholder="Enter code" aria-label="Coupon code"/><button disabled={applying||buying} type="button" onClick={() => couponSummary ? (setCouponCode(""),setCouponSummary(null),setMessage(null)) : void handleApplyCoupon()} className="rounded-lg border border-brand-primary px-3 py-2 text-sm font-black text-brand-link">{applying?"Checking…":couponSummary?"Remove":"Apply"}</button></div>
                </div>
                <form onSubmit={handleBuyNow} className="mt-5 space-y-4">
                  {!currentUser && <fieldset className="grid gap-3">
                    <legend className="font-bold">Guest checkout</legend>
                    <label>Full name<input autoComplete="name" required className="input w-full" value={guestName} onChange={e=>setGuestName(e.target.value)}/></label>
                    <label>Email for purchase access<input autoComplete="email" required type="email" className="input w-full" value={guestEmail} onChange={e=>setGuestEmail(e.target.value)}/></label>
                    <p className="text-sm text-slate-600">After checkout, sign in or register with this email to access your purchase.</p>
                  </fieldset>}
                  {couponSummary?.totalAmount!==0 && <PaymentMethodSelector method={paymentMethod} onMethodChange={method => { setPaymentMethod(method); setMessage(null); }} phone={phone} onPhoneChange={setPhone} disabled={buying}/>}
                  <button
                    type="submit"
                    disabled={buying || applying || (couponSummary?.totalAmount!==0 && (!paymentMethod || (paymentMethod === "mobile_money" && !phone.trim())))}
                    className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-primary px-5 py-4 font-bold text-brand-on-primary disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <ShoppingCart size={20} />
                    {buying ? "Opening secure checkout…" : couponSummary?.totalAmount===0?"Claim free access":"Buy now"}
                  </button>
                </form>

                <button
                  type="button"
                  onClick={() => void handleAddToCart()}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-brand-primary px-5 py-4 font-black text-brand-link"
                >
                  <ShoppingCart size={20} />
                  Add to cart
                </button>

                <button
                  type="button"
                  onClick={() => void handleToggleWishlist()}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border px-5 py-4 font-black"
                >
                  <Heart size={20} />
                  Save to wishlist
                </button>
              </>
            )}

            {message && (
              <p role="status" className="mt-3 rounded-lg bg-brand-soft p-3 text-sm font-bold text-brand-link">
                {message}
              </p>
            )}

            <div className="mt-6 space-y-3 text-sm text-slate-700">
              <p className="flex items-center gap-2">
                <ShieldCheck className="text-emerald-600" />
                Secure Flutterwave commerce
              </p>
              <p className="flex items-center gap-2">
                <Clock className="text-brand-link" />
                {product.accessType.replaceAll("_", " ")} access
              </p>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
