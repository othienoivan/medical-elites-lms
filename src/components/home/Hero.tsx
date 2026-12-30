import { ArrowRight, Bot, Building2, CheckCircle2, ClipboardCheck, GraduationCap, ShieldCheck, ShoppingBag } from "lucide-react";
import { Link } from "react-router-dom";
import Button from "../ui/Button";
import Container from "../ui/Container";
import { MEDICAL_ELITES_BRAND } from "../../branding/identity";

const capabilities = [
  { icon: GraduationCap, label: "Structured learning", detail: "Course units, lessons and progression" },
  { icon: ClipboardCheck, label: "Professional assessments", detail: "Exams, quizzes and grading" },
  { icon: Bot, label: "Medi AI", detail: "Contextual study and tutor assistance" },
  { icon: ShoppingBag, label: "Academic marketplace", detail: "Discover resources with Flutterwave checkout" },
];

export default function Hero() {
  return (
    <section className="relative overflow-hidden border-b border-slate-200 bg-brand-canvas">
      <Container className="grid items-center gap-10 py-12 sm:py-16 lg:grid-cols-[1.05fr_.95fr] lg:gap-14 lg:py-20">
        <div>
          <div className="mb-5 flex items-center gap-3 text-xs font-bold uppercase tracking-[.14em] text-brand-link">
            <span className="h-0.5 w-8 bg-brand-gold" aria-hidden="true"/> Health professions education
          </div>
          <h1 className="max-w-3xl text-4xl font-extrabold leading-[1.1] tracking-[-.045em] text-brand-navy sm:text-5xl lg:text-6xl">
            Learn with purpose.<br/>Teach with confidence.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">
            Medical Elites brings learning, clinical training, professional assessment, Medi AI and academic commerce together for students, tutors and institutions.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Link to="/register"><Button className="w-full sm:w-auto">Create free account <ArrowRight size={18} /></Button></Link>
            <Link to="/marketplace"><Button variant="outline" className="w-full sm:w-auto">Explore marketplace</Button></Link>
            <Link to="/courses" className="inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-semibold text-brand-link hover:bg-brand-soft">Browse course units</Link>
          </div>
          <div className="mt-8 flex flex-wrap gap-x-5 gap-y-3 border-t border-slate-200 pt-5 text-sm font-medium text-slate-600">
            <span className="flex items-center gap-2"><CheckCircle2 className="text-brand-link" size={17}/> Mobile-friendly</span>
            <span className="flex items-center gap-2"><ShieldCheck className="text-brand-link" size={17}/> Secure role-based access</span>
            <span className="flex items-center gap-2"><Building2 className="text-brand-link" size={17}/> Built for health training</span>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-3xl border border-[#203d58] bg-brand-navy p-5 text-white shadow-xl shadow-slate-900/10 sm:p-8">
          <div className="pointer-events-none absolute inset-0 opacity-25" style={{backgroundImage:"linear-gradient(#36546F 1px, transparent 1px), linear-gradient(90deg, #36546F 1px, transparent 1px)",backgroundSize:"40px 40px"}} aria-hidden="true"/>
          <div className="relative">
            <div className="flex items-center gap-4 border-b border-white/15 pb-6">
              <img src={MEDICAL_ELITES_BRAND.emblem} width={80} height={80} alt="" className="h-16 w-16 shrink-0 sm:h-20 sm:w-20"/>
              <div><p className="text-xs font-semibold uppercase tracking-[.14em] text-brand-gold">Learn · Practice · Excel</p><h2 className="mt-2 text-2xl font-bold leading-tight sm:text-3xl">One connected academic platform</h2></div>
            </div>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {capabilities.map(({ icon: Icon, label, detail }) => (
                <div key={label} className="rounded-xl border border-white/15 bg-[#132d49] p-4">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-400/15 text-teal-200"><Icon size={22} /></span>
                  <h3 className="mt-3 text-sm font-bold text-white">{label}</h3>
                  <p className="mt-1 text-xs leading-5 text-slate-300">{detail}</p>
                </div>
              ))}
            </div>
            <div className="mt-6 flex items-center gap-3 border-t border-white/15 pt-5 text-sm text-slate-300">
              <span className="h-2 w-2 rounded-full bg-brand-gold" aria-hidden="true"/> Students · Tutors · Institutions
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
