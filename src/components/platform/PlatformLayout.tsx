import PortalBrand from "../ui/PortalBrand";
import { useState, type ReactNode } from "react";
import {
  Activity, Bell, Building2, ChevronRight, CircleDollarSign, Flag, Gauge,
  KeyRound, LayoutDashboard, LifeBuoy, LogOut, Menu, Palette, ReceiptText, ShoppingBag, WalletCards,
  Road, Search, Settings, ShieldCheck, Sparkles, Users, X,
} from "lucide-react";
import { signOut } from "firebase/auth";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { auth } from "../../config/firebase";
import HeaderActions from "../HeaderActions";
import useAuth from "../../hooks/useAuth";

const founderEmail = (import.meta.env.VITE_FOUNDER_EMAIL || "admin@medicalelites.org").trim().toLowerCase();

const groups = [
  { title: "Platform", items: [
    ["Overview", "/platform", LayoutDashboard],
    ["Founder Control Centre", "/founder", ShieldCheck],
    ["Tenants", "/platform/tenants", Building2],
    ["Independent Tutors", "/platform/tutors", Users],
    ["Licenses", "/platform/licenses", KeyRound],
  ]},
  { title: "Commercial control", items: [
    ["Plans", "/platform/plans", ReceiptText],
    ["Marketplace", "/platform/marketplace", ShoppingBag],
    ["Marketplace Intelligence", "/platform/marketplace/intelligence", Gauge],
    ["Marketplace Operations", "/platform/marketplace/operations", ShieldCheck],
    ["Finance Centre", "/platform/finance", WalletCards],
    ["Subscriptions", "/platform/finance/subscriptions", KeyRound],
    ["Invoices", "/platform/finance/invoices", ReceiptText],
    ["Payments", "/platform/finance/payments", ReceiptText],
    ["Commission Rules", "/platform/finance/commission-rules", CircleDollarSign],
    ["Withdrawals", "/platform/finance/withdrawals", WalletCards],
    ["Flutterwave Commerce", "/platform/finance/commerce", ReceiptText],
    ["Revenue Sharing", "/platform/finance/revenue-sharing", ReceiptText],
    ["Finance Operations", "/platform/finance/operations", Activity],
    ["Feature Flags", "/platform/feature-flags", Flag],
    ["AI & Storage Usage", "/platform/usage", Sparkles],
  ]},
  { title: "Operations", items: [
    ["Operations Centre", "/platform/operations", Activity],
    ["Audit Centre", "/platform/audit", ShieldCheck],
    ["Support", "/platform/support", LifeBuoy],
    ["Announcements", "/platform/announcements", Bell],
    ["Roadmap", "/platform/roadmap", Road],
  ]},
  { title: "Configuration", items: [
    ["Branding", "/platform/branding", Palette],
    ["Platform Settings", "/platform/settings", Settings],
    ["System Health", "/founder/diagnostics", Activity],
  ]},
] as const;

function Sidebar({ close }: { close?: () => void }) {
  const navigate = useNavigate();
  const { currentUser, userProfile } = useAuth();
  const [search, setSearch] = useState("");
  const isFounder = currentUser?.email?.toLowerCase() === founderEmail && userProfile?.role === "admin";
  const term = search.trim().toLowerCase();
  const filteredGroups = groups.map(group => ({ ...group, items: group.items.filter(([label,path]) =>
    (path !== "/founder" || isFounder) && (group.title.toLowerCase().includes(term) || label.toLowerCase().includes(term))
  ) })).filter(group => group.items.length);
  async function logout() { await signOut(auth); navigate("/login", { replace: true }); }
  return <div className="flex h-full flex-col bg-brand-navy text-white">
    <div className="border-b border-white/15 p-5">
      <Link to="/platform" onClick={close}><PortalBrand portal="Platform Console" showTenant={false} /></Link>
    </div>
    <div className="px-4 pt-4"><label className="relative block"><Search size={17} className="pointer-events-none absolute left-3 top-3.5 text-slate-300"/><input aria-label="Search platform navigation" value={search} onChange={event => setSearch(event.target.value)} placeholder="Find a platform tool" className="w-full rounded-xl border border-white/20 bg-white/10 py-3 pl-10 pr-3 text-sm text-white placeholder:text-slate-300 focus-visible:outline focus-visible:outline-brand-gold"/></label></div>
    <nav aria-label="Platform navigation" className="flex-1 space-y-5 overflow-y-auto p-4">{!filteredGroups.length && <p className="px-3 text-sm text-slate-300">No matching tools.</p>}{filteredGroups.map((group) => <div key={group.title}>
      <p className="mb-2 px-3 text-xs font-bold uppercase tracking-wider text-slate-400">{group.title}</p>
      <div className="space-y-1">{group.items.map(([label, path, Icon]) => <NavLink key={path} to={path} end={path === "/platform" || path === "/founder"} onClick={close}
        className={({ isActive }) => `flex min-h-11 items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition ${isActive ? "bg-brand-primary text-brand-on-primary" : "text-slate-200 hover:bg-white/10 hover:text-white"}`}>
        <Icon size={18}/><span>{label}</span></NavLink>)}</div>
    </div>)}</nav>
    <div className="border-t border-slate-800 p-4"><button onClick={() => void logout()} className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold text-red-300 hover:bg-red-950/40"><LogOut size={18}/> Logout</button></div>
  </div>;
}

export default function PlatformLayout({ title, subtitle, children, actions }: { title: string; subtitle?: string; children: ReactNode; actions?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const segments = location.pathname.split("/").filter(Boolean).slice(1);
  return <div className="min-h-screen bg-slate-50">
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-72 shrink-0 lg:block"><Sidebar/></aside>
      {open && <div className="fixed inset-0 z-50 lg:hidden"><button aria-label="Close navigation" className="absolute inset-0 bg-slate-950/60" onClick={() => setOpen(false)}/><aside className="relative h-full w-[min(19rem,88vw)]"><button aria-label="Close menu" className="absolute right-3 top-3 z-10 rounded-lg p-2 text-white" onClick={() => setOpen(false)}><X/></button><Sidebar close={() => setOpen(false)}/></aside></div>}
      <main id="main-content" className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white px-4 py-3 sm:px-6 lg:px-10 lg:py-6"><div className="mx-auto max-w-[1600px]">
          <div className="flex flex-wrap items-start justify-between gap-3"><div className="flex min-w-0 items-start gap-3"><button aria-label="Open navigation" aria-expanded={open} className="mt-0.5 rounded-xl border p-2.5 lg:hidden" onClick={() => setOpen(true)}><Menu size={22}/></button><div>
            <nav aria-label="Breadcrumb" className="mb-2 flex flex-wrap items-center gap-1 text-sm text-slate-500"><Link to="/platform" className="font-semibold hover:text-brand-link">Platform</Link>{segments.map((segment) => <span key={segment} className="flex items-center gap-1"><ChevronRight size={14}/><span className="capitalize">{segment.replaceAll("-", " ")}</span></span>)}</nav>
            <h1 className="break-words text-xl font-bold tracking-tight text-brand-navy sm:text-3xl">{title}</h1>{subtitle && <p className="mt-2 max-w-4xl text-sm text-slate-600 sm:text-base">{subtitle}</p>}
          </div></div><div className="flex flex-wrap items-center gap-3">{actions}<HeaderActions/></div></div>
        </div></header>
        <section className="mx-auto max-w-[1600px] p-4 pb-28 sm:p-6 sm:pb-28 lg:p-10">{children}</section>
        <nav aria-label="Platform mobile shortcuts" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] shadow-sm lg:hidden">
          {([
            ["Home", "/platform", LayoutDashboard],
            ["Tenants", "/platform/tenants", Building2],
            ["Commerce", "/platform/marketplace", ShoppingBag],
            ["Finance", "/platform/finance", WalletCards],
          ] as const).map(([label,path,Icon]) => {
            return <NavLink key={path} to={path} end={path === "/platform"} className={({isActive}) => `flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold ${isActive ? "bg-brand-soft text-brand-link" : "text-slate-600 hover:bg-slate-50"}`}><Icon size={20}/>{label}</NavLink>;
          })}
        </nav>
      </main>
    </div>
  </div>;
}
