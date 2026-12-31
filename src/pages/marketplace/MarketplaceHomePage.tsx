import { ArrowRight, BookOpen, Filter, Heart, Search, ShoppingCart, Star, Store, GraduationCap, LibraryBig, PackageOpen } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { filterMarketplaceProducts, useMarketplace, type MarketplaceProduct } from "../../domains/marketplace";
import useAuth from "../../hooks/useAuth";

const types = [
  ["course", "Courses"], ["course_unit", "Course units"], ["lesson", "Lessons"],
  ["document", "Documents"], ["question_bank", "Question banks"], ["exam_package", "Exam packages"],
  ["mock_exam", "Mock examinations"], ["clinical_skills", "Clinical skills"],
  ["pdf", "PDF notes"], ["powerpoint", "PowerPoints"], ["video", "Videos"],
  ["video_course", "Video courses"], ["live_class", "Live classes"], ["membership", "Memberships"], ["bundle", "Bundles"],
];
function money(amount: number, currency: string) {
  return new Intl.NumberFormat("en-UG", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);
}
function ProductCard({ product }: { product: MarketplaceProduct }) {
  const { id, title, shortDescription, price, thumbnailUrl, sellerName, featured, ratingAverage, ratingCount, categoryName, type } = product;
  return <Link to={`/marketplace/products/${id}`} className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-brand-border hover:shadow-md focus-visible:outline-2 focus-visible:outline-brand-primary">
    <div className="relative aspect-[16/10] overflow-hidden bg-brand-soft">
      {thumbnailUrl ? <img src={thumbnailUrl} alt="" loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" /> : <div className="flex h-full items-center justify-center text-brand-link"><BookOpen size={44} strokeWidth={1.4}/></div>}
      {featured && <span className="absolute left-3 top-3 rounded-lg bg-brand-secondary px-3 py-1.5 text-xs font-semibold text-white">Featured</span>}
    </div>
    <div className="flex flex-1 flex-col p-4 sm:p-5">
      <p className="text-xs font-bold text-brand-link">{types.find(([key]) => key === type)?.[1] ?? type.replaceAll("_", " ")}{categoryName ? ` · ${categoryName}` : ""}</p>
      <h3 className="mt-2 line-clamp-2 text-lg font-bold leading-snug text-brand-navy group-hover:text-brand-link">{title}</h3>
      <p className="mt-2 line-clamp-2 text-sm text-slate-600">{shortDescription}</p>
      <p className="mt-3 truncate text-sm font-medium text-slate-700">{sellerName}</p>
      <div className="mt-auto pt-4">
        {ratingCount > 0 ? <span className="flex items-center gap-1 text-xs font-semibold text-slate-700"><Star size={15} className="fill-amber-400 text-amber-500"/>{ratingAverage.toFixed(1)} <span className="font-normal text-slate-500">({ratingCount})</span></span> : <span className="text-xs text-slate-500">Not yet rated</span>}
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3"><span className="font-bold text-brand-navy">{money(price.amount, price.currency)}</span><ArrowRight size={18} className="shrink-0 text-brand-link"/></div>
      </div>
    </div>
  </Link>;
}

export default function MarketplaceHomePage() {
  const { products, categories, loading, error, refresh } = useMarketplace();
  const { role } = useAuth();
  const [term, setTerm] = useState("");
  const [category, setCategory] = useState("");
  const [type, setType] = useState("");
  const [minimumRating, setMinimumRating] = useState(0);
  const [sort, setSort] = useState("newest");
  const filtered = useMemo(() => {
    const base = filterMarketplaceProducts(products, term, category, type).filter(item => item.ratingAverage >= minimumRating);
    return [...base].sort((a,b) => sort === "best_selling" ? b.salesCount - a.salesCount
      : sort === "rating" ? b.ratingAverage - a.ratingAverage
      : sort === "price_low" || sort === "price_high" ? a.price.currency.localeCompare(b.price.currency) || (sort === "price_low" ? a.price.amount - b.price.amount : b.price.amount - a.price.amount)
      : 0);
  }, [products, term, category, type, minimumRating, sort]);
  const reset = () => { setTerm(""); setCategory(""); setType(""); setMinimumRating(0); setSort("newest"); };
  return <div className="min-h-screen bg-slate-50">
    <section className="border-b-4 border-brand-gold bg-brand-secondary text-white">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <div className="grid items-center gap-8 lg:grid-cols-[1fr_300px]">
          <div>
            <p className="flex items-center gap-2 text-sm font-semibold text-white/80"><Store size={19}/> Medical Elites Marketplace</p>
            <h1 className="mt-4 max-w-3xl text-3xl font-bold tracking-tight sm:text-5xl">Discover your next learning resource.</h1>
            <p className="mt-4 max-w-2xl text-base leading-7 text-white/80 sm:text-lg">Explore health sciences courses, study notes, question banks and resources from educators.</p>
            <label className="mt-6 flex min-h-14 max-w-2xl items-center gap-3 rounded-xl bg-white px-4 text-brand-navy focus-within:ring-2 focus-within:ring-brand-gold">
              <Search size={22} className="shrink-0 text-brand-link"/><input aria-label="Search marketplace" value={term} onChange={event => setTerm(event.target.value)} className="min-w-0 flex-1 py-3 text-base outline-none placeholder:text-slate-500" placeholder="Search courses, tutors or topics"/>
            </label>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
            <Link to="/marketplace/cart" className="flex items-center gap-3 rounded-xl border border-white/20 bg-white/10 p-3.5 font-semibold hover:bg-white/20"><ShoppingCart size={21}/> Shopping cart <ArrowRight size={17} className="ml-auto"/></Link>
            <Link to="/marketplace/wishlist" className="flex items-center gap-3 rounded-xl border border-white/20 bg-white/10 p-3.5 font-semibold hover:bg-white/20"><Heart size={21}/> Saved resources <ArrowRight size={17} className="ml-auto"/></Link>
            <Link to="/student/library" className="flex items-center gap-3 rounded-xl border border-white/20 bg-white/10 p-3.5 font-semibold hover:bg-white/20"><LibraryBig size={21}/> My learning library <ArrowRight size={17} className="ml-auto"/></Link>
          </div>
        </div>
      </div>
    </section>
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-5 flex flex-wrap gap-2">
        {[["", "All resources"], ["course_unit", "Course units"], ["pdf", "PDF notes"], ["question_bank", "Question banks"], ["mock_exam", "Mock exams"], ["bundle", "Bundles"]].map(([value, label]) => <button key={value} type="button" aria-pressed={type === value} onClick={() => setType(value)} className={`min-h-10 rounded-full border px-4 py-2 text-sm font-semibold ${type === value ? "border-brand-primary bg-brand-primary text-brand-on-primary" : "border-slate-200 bg-white text-slate-700 hover:bg-brand-soft"}`}>{label}</button>)}
      </div>
      <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="h-fit space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between"><h2 className="flex items-center gap-2 font-bold text-brand-navy"><Filter size={17}/> Filters</h2><button onClick={reset} className="text-sm font-semibold text-brand-link hover:underline">Reset</button></div>
          <label className="block text-sm font-semibold text-slate-700">Category<select value={category} onChange={e => setCategory(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5"><option value="">All categories</option>{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label className="block text-sm font-semibold text-slate-700">Resource type<select value={type} onChange={e => setType(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5"><option value="">All product types</option>{types.map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></label>
          <label className="block text-sm font-semibold text-slate-700">Rating<select value={minimumRating} onChange={e => setMinimumRating(Number(e.target.value))} className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5"><option value={0}>Any rating</option><option value={4}>4+ stars</option><option value={3}>3+ stars</option></select></label>
          <div className="space-y-2 border-t border-slate-100 pt-4">
            <Link to="/marketplace/insights" className="flex items-center gap-2 rounded-xl px-2 py-2 text-sm font-semibold text-brand-link hover:bg-brand-soft"><GraduationCap size={17}/> My marketplace</Link>
            {(!role || role === "tutor") && <Link to="/marketplace/sell" className="flex items-center gap-2 rounded-xl bg-brand-soft px-3 py-3 text-sm font-bold text-brand-link"><PackageOpen size={17}/> Sell on Medical Elites</Link>}
            {role === "tutor" && <Link to="/marketplace/seller-analytics" className="block px-2 py-2 text-sm font-semibold text-brand-link hover:underline">Seller analytics</Link>}
          </div>
        </aside>
        <section aria-busy={loading}>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-2xl font-bold text-brand-navy">Explore the catalogue</h2><p className="mt-1 text-sm text-slate-600">{loading ? "Loading resources…" : error ? "Resources unavailable" : `${filtered.length} matching resource${filtered.length === 1 ? "" : "s"}`}</p></div>
            <label className="flex items-center gap-2 text-sm font-semibold text-slate-600">Sort by<select value={sort} onChange={e => setSort(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900"><option value="newest">Newest</option><option value="best_selling">Best selling</option><option value="rating">Highest rated</option><option value="price_low">Price: low to high (by currency)</option><option value="price_high">Price: high to low (by currency)</option></select></label>
          </div>
          {loading ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{Array.from({length:6}, (_,i) => <div key={i} className="h-72 animate-pulse rounded-2xl bg-slate-200" />)}</div>
            : error ? <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-red-800"><p>{error}</p><button onClick={() => void refresh()} className="mt-4 rounded-xl bg-white px-4 py-2 font-semibold">Try again</button></div>
            : filtered.length === 0 ? <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center"><BookOpen className="mx-auto text-brand-link" size={36}/><h3 className="mt-3 font-bold text-brand-navy">No matching resources</h3><button onClick={reset} className="mt-4 rounded-xl bg-brand-soft px-4 py-2 font-bold text-brand-link">Clear filters</button></div>
            : <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{filtered.map(product => <ProductCard key={product.id} product={product}/>)}</div>}
        </section>
      </div>
    </main>
  </div>;
}
