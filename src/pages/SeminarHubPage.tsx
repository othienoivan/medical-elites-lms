import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import StudentLayout from "../components/layout/StudentLayout";
import TutorLayout from "../components/layout/TutorLayout";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import useAuth from "../hooks/useAuth";
import { createSeminar, searchPublicSeminars, watchAccessibleSeminars, type PublicSeminarSummary, type SeminarSummary } from "../firebase/seminars";

export default function SeminarHubPage() {
  const { currentUser, userProfile } = useAuth();
  const navigate = useNavigate();
  const isStudent = userProfile?.role === "student";
  const [seminars, setSeminars] = useState<SeminarSummary[]>([]);
  const [publicSeminars, setPublicSeminars] = useState<PublicSeminarSummary[]>([]);
  const [search, setSearch] = useState("");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!currentUser || isStudent) return;
    return watchAccessibleSeminars(currentUser.uid, setSeminars);
  }, [currentUser, isStudent]);

  useEffect(() => {
    if (!currentUser || !isStudent) return;
    void searchPublicSeminars("").then(setPublicSeminars).catch((error) => setMessage(error instanceof Error ? error.message : "Seminars could not be loaded."));
  }, [currentUser, isStudent]);

  async function runSearch(event: React.FormEvent) {
    event.preventDefault();
    try {
      setBusy(true); setMessage(""); setPublicSeminars(await searchPublicSeminars(search));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Seminars could not be searched.");
    } finally { setBusy(false); }
  }

  async function create(event: React.FormEvent) {
    event.preventDefault();
    if (!currentUser || !title.trim()) return;
    try {
      setBusy(true); setMessage("");
      const profile = userProfile as Record<string, unknown> | null;
      const id = await createSeminar({ title: title.trim(), userId: currentUser.uid, userName: String(profile?.fullName || currentUser.email || "Seminar chairperson"), institutionId: profile?.institutionId ? String(profile.institutionId) : null });
      navigate(`/seminar/${id}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The seminar could not be created.");
    } finally { setBusy(false); }
  }

  if (isStudent) {
    return <StudentLayout><div className="mx-auto max-w-6xl space-y-6 px-5 py-8">
      <section className="rounded-3xl bg-gradient-to-r from-blue-900 to-cyan-700 p-8 text-white"><p className="text-sm font-black uppercase tracking-widest text-cyan-100">Student seminars</p><h1 className="mt-2 text-3xl font-black">Find and join a seminar</h1><p className="mt-2 max-w-2xl text-blue-100">Search by seminar title or organiser, then join the live participation page for questions, attendance and audience scoring.</p></section>
      <Card><form className="flex flex-col gap-3 sm:flex-row" onSubmit={runSearch}><input className="min-w-0 flex-1 rounded-xl border px-4 py-3" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search seminar or organiser"/><Button type="submit" loading={busy}>Search seminars</Button></form>{message && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{message}</p>}</Card>
      <div className="grid gap-4 md:grid-cols-2">{publicSeminars.map((seminar) => <Card key={seminar.id}><h2 className="text-xl font-black">{seminar.title}</h2><p className="mt-1 text-sm text-slate-600">Organised by {seminar.ownerName}</p><p className="mt-3 text-sm font-semibold text-blue-800">{seminar.liveEventCount} live event{seminar.liveEventCount === 1 ? "" : "s"} · {seminar.openSessionCount} open attendance session{seminar.openSessionCount === 1 ? "" : "s"}</p><div className="mt-4 flex flex-wrap gap-2"><Link className="inline-flex rounded-xl bg-blue-700 px-5 py-3 font-bold text-white" to={`/seminar/${seminar.id}/live`}>Join seminar</Link><Link className="inline-flex rounded-xl border border-blue-700 px-5 py-3 font-bold text-blue-700" to={`/seminar/${seminar.id}/participants`}>Participants page</Link></div></Card>)}</div>
      {publicSeminars.length === 0 && !message && <p className="rounded-2xl bg-white p-6 text-center text-slate-600">No seminar matched your search.</p>}
    </div></StudentLayout>;
  }

  return <TutorLayout title="Seminar Management" subtitle="Create and manage independent seminar event workspaces."><div className="grid gap-6 xl:grid-cols-[380px_1fr]"><Card><h2 className="text-xl font-black">Create a seminar</h2><p className="mt-2 text-sm text-slate-600">Each seminar has its own committee, tasks, competition, resources and public leaderboard. Institution membership is optional.</p><form className="mt-5 space-y-4" onSubmit={create}><label className="block"><span className="mb-1 block text-sm font-bold">Event title</span><input required className="w-full rounded-xl border px-3 py-3" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. National Clinical Skills Seminar 2027"/></label><Button className="w-full" type="submit" loading={busy}>Create seminar</Button></form>{message && <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">{message}</p>}</Card><Card><h2 className="text-xl font-black">Your seminars</h2><div className="mt-4 space-y-3">{seminars.map((seminar) => <Link key={seminar.id} to={`/seminar/${seminar.id}`} className="block rounded-xl border p-4 transition hover:border-blue-500 hover:bg-blue-50"><h3 className="font-black">{seminar.title}</h3><p className="mt-1 text-sm text-slate-600">{seminar.ownerUid === currentUser?.uid ? "Owner / Chairperson" : "Committee member"} · {seminar.institutionId ? "Institution-linked" : "Independent event"}</p></Link>)}{seminars.length === 0 && <p className="rounded-xl bg-slate-50 p-5 text-slate-600">No seminars yet. Create the first event workspace.</p>}</div></Card></div></TutorLayout>;
}
