import PortalBrand from "../ui/PortalBrand";
import { useState, type ReactNode } from "react";
import {
  BarChart3,
  Bell,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  ChevronRight,
  FileEdit,
  FilePlus2,
  FileQuestion,
  GraduationCap,
  Home,
  HeartHandshake,
  Layers,
  Link2,
  PackageOpen,
  ShoppingBag,
  Megaphone,
  Menu,
  MessageCircle,
  PlusCircle,
  Presentation,
  Settings,
  Search,
  Sparkles,
  Stethoscope,
  Trophy,
  Users,
  Video,
  User,
  UploadCloud,
  WalletCards,
  ReceiptText,
  Tags,
  Crown,
  Store,
  LogOut,
  X,
} from "lucide-react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { logoutUser } from "../../firebase/auth";

import HeaderActions from "../HeaderActions";

type Props = {
  title: string;
  subtitle?: string;
  children: ReactNode;
};

type NavigationItem = {
  name: string;
  icon: React.ElementType;
  path: string;
  end?: boolean;
};

type NavigationGroup = {
  title: string;
  items: NavigationItem[];
};

const navigationGroups: NavigationGroup[] = [
  {
    title: "Overview",
    items: [{ name: "Dashboard", icon: Home, path: "/tutor", end: true }],
  },
  {
    title: "Academic Management",
    items: [
      { name: "Programmes", icon: GraduationCap, path: "/tutor/programmes" },
      { name: "New Programme", icon: PlusCircle, path: "/tutor/programmes/new" },
      { name: "Course Units", icon: BookOpen, path: "/tutor/course-units" },
      { name: "New Course Unit", icon: FilePlus2, path: "/tutor/course-units/new" },
      { name: "Modules", icon: Layers, path: "/tutor/modules" },
      { name: "New Module", icon: PlusCircle, path: "/tutor/modules/new" },
      { name: "Lessons", icon: Presentation, path: "/tutor/lessons" },
      { name: "New Lesson", icon: PlusCircle, path: "/tutor/lessons/new" },
      { name: "Learning Packages", icon: PackageOpen, path: "/tutor/learning-packages" },
      { name: "Live Classes", icon: Video, path: "/tutor/live-classes" },
      { name: "AI Curriculum Import", icon: UploadCloud, path: "/tutor/curriculum-import" },
    ],
  },
  {
    title: "Assessments",
    items: [
      { name: "Assessment Workspace", icon: FileQuestion, path: "/tutor/assessments" },
      { name: "Question Bank", icon: FileQuestion, path: "/tutor/questions" },
      { name: "Quiz Bank", icon: FileQuestion, path: "/tutor/quizzes" },
      { name: "Examination Bank", icon: FileQuestion, path: "/tutor/exams" },
      { name: "Submission Inbox", icon: FileEdit, path: "/tutor/submissions" },
      { name: "Examination Submissions", icon: FileEdit, path: "/tutor/exam-submissions" },
      { name: "Gradebook", icon: BarChart3, path: "/tutor/gradebook" },
      { name: "Class Analytics", icon: BarChart3, path: "/tutor/class-analytics" },
      { name: "Learning Progress", icon: BarChart3, path: "/tutor/learning-analytics" },
    ],
  },
  {
    title: "Learners & Clinical",
    items: [
      { name: "Students", icon: Users, path: "/tutor/students" },
      { name: "Registration Links", icon: Link2, path: "/tutor/registration-links" },
      { name: "Lead Generation", icon: Megaphone, path: "/tutor/content-campaigns" },
      { name: "Campaign Results", icon: BarChart3, path: "/tutor/content-campaign-results" },
      { name: "Registered Learners", icon: Users, path: "/tutor/registered-learners" },
      { name: "Enrolments", icon: GraduationCap, path: "/tutor/enrollments" },
      { name: "Clinical Logbook", icon: Stethoscope, path: "/tutor/clinical-logbook" },
      { name: "Attendance", icon: CalendarCheck, path: "/tutor/attendance" },
      { name: "Timetable", icon: CalendarDays, path: "/tutor/timetable" },
      { name: "Seminar Management", icon: Trophy, path: "/seminar" },
    ],
  },
  {
    title: "Commerce",
    items: [
      { name: "Commerce Centre", icon: ShoppingBag, path: "/tutor/commerce" },
      { name: "My Products", icon: PackageOpen, path: "/tutor/commerce/products" },
      { name: "Create Product", icon: PlusCircle, path: "/tutor/commerce/products/new" },
      { name: "Orders & Sales", icon: ReceiptText, path: "/tutor/commerce/orders" },
      { name: "Coupons", icon: Tags, path: "/tutor/commerce/coupons" },
      { name: "My Storefront", icon: Store, path: "/tutor/commerce/storefront" },
      { name: "Marketplace Analytics", icon: BarChart3, path: "/marketplace/seller-analytics" },
      { name: "My Wallet", icon: WalletCards, path: "/tutor/finance" },
      { name: "Plan & Subscription", icon: Crown, path: "/tutor/subscription" },
    ],
  },
  {
    title: "Institution & Communication",
    items: [
      { name: "Finance", icon: WalletCards, path: "/tutor/finance" },
      { name: "Announcements", icon: Megaphone, path: "/tutor/announcements" },
      { name: "Messages", icon: MessageCircle, path: "/tutor/messages" },
      { name: "Notifications", icon: Bell, path: "/tutor/notifications" },
      { name: "Medi AI", icon: Sparkles, path: "/tutor/ai-assistant" },
      { name: "Donate", icon: HeartHandshake, path: "/donate" },
    ],
  },
  {
    title: "System",
    items: [{ name: "My Profile", icon: User, path: "/tutor/profile" }, { name: "Curriculum Explorer", icon: Settings, path: "/tutor/curriculum" }],
  },
];

const breadcrumbLabels: Record<string, string> = {
  programmes: "Programmes",
  "course-units": "Course Units",
  modules: "Modules",
  lessons: "Lessons",
  assessments: "Assessments",
  questions: "Question Bank",
  quizzes: "Quiz Bank",
  exams: "Examination Bank",
  submissions: "Submissions",
  gradebook: "Gradebook",
  "automatic-gradebook": "Automatic Gradebook",
  "class-analytics": "Class Analytics",
  "learning-analytics": "Learning Progress",
  students: "Students",
  enrollments: "Enrolments",
  "clinical-logbook": "Clinical Logbook",
  attendance: "Attendance",
  "live-classes": "Live Classes",
  timetable: "Timetable",
  finance: "Finance",
  subscription: "Plan & Subscription",
  commerce: "Commerce Centre",
  products: "My Products",
  announcements: "Announcements",
  messages: "Messages",
  notifications: "Notifications",
  "ai-assistant": "Medi AI",
  curriculum: "Curriculum Explorer",
  "learning-packages": "Learning Packages",
  new: "New",
  builder: "Builder",
  preview: "Preview",
  analytics: "Analytics",
  profile: "My Profile",
  mark: "Mark Submission",
  register: "Register Student",
  "registration-links": "Registration Links",
  "registered-learners": "Registered Learners",
  seminar: "Seminar Management",
};

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const navigate = useNavigate();
  const [navigationSearch, setNavigationSearch] = useState("");
  const term = navigationSearch.trim().toLowerCase();
  const visibleGroups = navigationGroups.map(group => ({
    ...group,
    items: group.items.filter(item => !term || item.name.toLowerCase().includes(term) || group.title.toLowerCase().includes(term)),
  })).filter(group => group.items.length);

  async function handleLogout() {
    await logoutUser();
    navigate("/login", { replace: true });
    onNavigate?.();
  }

  return (
    <div className="flex h-full flex-col bg-brand-secondary text-white">
      <div className="border-b border-white/15 p-5">
        <Link to="/tutor" onClick={onNavigate} className="block">
          <PortalBrand portal="Academic Management Portal" />
        </Link>
      </div>

      <div className="px-4 pt-4"><label className="relative block"><Search size={16} className="pointer-events-none absolute left-3 top-3 text-slate-300" /><input aria-label="Find tutor tools" placeholder="Find a tool…" value={navigationSearch} onChange={event => setNavigationSearch(event.target.value)} className="w-full rounded-xl border border-white/20 bg-white/10 py-2.5 pl-9 pr-3 text-sm text-white placeholder:text-slate-300" /></label></div>
      <nav aria-label="Tutor tools" className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
        {!visibleGroups.length && <p role="status" className="px-3 text-sm text-slate-300">No tools match your search.</p>}
        {visibleGroups.map((group) => (
          <div key={group.title}>
            <p className="mb-2 px-3 text-xs font-bold uppercase tracking-wider text-slate-400">
              {group.title}
            </p>

            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;

                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    end={item.end}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      `flex min-h-11 items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition ${
                        isActive
                          ? "bg-brand-primary text-brand-on-primary shadow-sm"
                          : "text-slate-200 hover:bg-white/10 hover:text-white"
                      }`
                    }
                  >
                    <Icon size={18} aria-hidden="true" />
                    <span>{item.name}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
      <div className="border-t border-white/15 p-4">
        <button type="button" onClick={handleLogout} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold text-red-300 transition hover:bg-red-950/40 hover:text-red-200">
          <LogOut size={18} aria-hidden="true" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );
}

export default function TutorLayout({ title, subtitle, children }: Props) {
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const segments = location.pathname.split("/").filter(Boolean).slice(1);
  const breadcrumbItems = segments
    .map((segment, index) => ({
      label: breadcrumbLabels[segment] ?? segment.replaceAll("-", " "),
      path: `/tutor/${segments.slice(0, index + 1).join("/")}`,
      segment,
    })).filter(item => !/^[A-Za-z0-9_-]{18,}$/.test(item.segment));

  return (
    <div className="min-h-screen bg-brand-canvas">
      <div className="flex min-h-screen">
        <aside className="sticky top-0 hidden h-screen w-72 shrink-0 overflow-y-auto lg:block">
          <Sidebar />
        </aside>

        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <button
              type="button"
              aria-label="Close tutor navigation"
              className="absolute inset-0 bg-slate-950/60"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative h-full w-[min(19rem,88vw)] shadow-2xl">
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMobileMenuOpen(false)}
                className="absolute right-3 top-3 z-10 rounded-lg p-2 text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                <X size={22} />
              </button>
              <Sidebar onNavigate={() => setMobileMenuOpen(false)} />
            </aside>
          </div>
        )}

        <main id="main-content" className="min-w-0 flex-1">
          <header className="sticky top-0 z-30 border-b bg-white/95 px-4 py-3 backdrop-blur sm:px-6 sm:py-4 lg:px-10">
            <div className="mx-auto max-w-[1600px]">
              <div className="flex items-center justify-between gap-2 sm:gap-4">
                <div className="flex min-w-0 items-center gap-3">
                  <button
                    type="button"
                    aria-label="Open tutor navigation" aria-expanded={mobileMenuOpen}
                    onClick={() => setMobileMenuOpen(true)}
                    className="shrink-0 rounded-xl border border-slate-200 p-2.5 text-brand-link hover:bg-brand-soft lg:hidden"
                  >
                    <Menu size={22} />
                  </button>

                  <div className="min-w-0">
                    <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1 overflow-hidden text-sm text-slate-500 sm:flex">
                      <Link to="/tutor" className="font-medium hover:text-brand-link">Dashboard</Link>
                      {breadcrumbItems.map((item, index) => (
                        <span key={`${item.path}-${index}`} className="flex items-center gap-1">
                          <ChevronRight size={14} aria-hidden="true" />
                          {index === breadcrumbItems.length - 1 ? (
                            <span className="capitalize text-slate-700">{item.label}</span>
                          ) : (
                            <Link to={item.path} className="capitalize hover:text-brand-link">{item.label}</Link>
                          )}
                        </span>
                      ))}
                    </nav>

                    <h1 className="hidden mt-0.5 truncate text-lg font-bold text-brand-navy sm:block sm:text-2xl">{title}</h1>
                    {subtitle && <p className="mt-1 hidden max-w-3xl text-sm text-slate-600 sm:block">{subtitle}</p>}
                  </div>
                </div>

                <HeaderActions />
              </div>
            </div>
          </header>

          <section className="mx-auto max-w-[1600px] p-4 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:p-6 sm:pb-24 lg:p-8 lg:pb-10"><h1 className="mb-4 text-xl font-bold text-brand-navy sm:hidden">{title}</h1>{children}</section>

          <nav aria-label="Tutor mobile navigation" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t bg-white px-2 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-2xl lg:hidden">
            {[
              { name: "Home", path: "/tutor", icon: Home },
              { name: "Teach", path: "/tutor/course-units", icon: BookOpen },
              { name: "Assess", path: "/tutor/submissions", icon: FileEdit },
              { name: "Sales", path: "/tutor/commerce", icon: ShoppingBag },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.path === "/tutor"}
                  className={({ isActive }) =>
                    `flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl text-xs font-bold ${
                      isActive ? "bg-brand-soft text-brand-link" : "text-slate-600"
                    }`
                  }
                >
                  <Icon size={19} />
                  <span>{item.name}</span>
                </NavLink>
              );
            })}
          </nav>
        </main>
      </div>

    </div>
  );
}

