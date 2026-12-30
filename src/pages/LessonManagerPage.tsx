import {
  BookOpen,
  Copy,
  Clock,
  Edit,
  Eye,
  Layers,
  Plus,
  Search, ArrowUp, ArrowDown, Trash2, X, Save, Link2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import TutorLayout from "../components/layout/TutorLayout";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import useLessons from "../hooks/useLessons";
import useModules from "../hooks/useModules";
import { deleteLesson, moveLessonToModule, updateLesson } from "../firebase/lessons";
import type { Lesson } from "../models/Lesson";
import type { Module } from "../models/Module";
import useAuth from "../hooks/useAuth";
import { createContentShareLink } from "../firebase/contentShareLinks";

export default function LessonManagerPage() {
  const navigate = useNavigate();
  const { modules, loading } = useModules(undefined, true);

  const [search, setSearch] = useState("");
  const [courseUnitFilter, setCourseUnitFilter] = useState("all");

  const courseUnits = useMemo(() => {
    const map = new Map<string, string>();
    modules.forEach((module) => {
      const id = module.courseUnitId ?? module.courseId;
      if (!id) return;
      map.set(id, module.courseUnitTitle?.trim() || "Untitled Course Unit");
    });
    return [...map.entries()]
      .map(([id, title]) => ({ id, title }))
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [modules]);

  const visibleModules = useMemo(() => {
    const filtered = courseUnitFilter === "all"
      ? modules
      : modules.filter((module) => (module.courseUnitId ?? module.courseId) === courseUnitFilter);

    return [...filtered].sort((a, b) => {
      const courseCompare = String(a.courseUnitTitle ?? "").localeCompare(String(b.courseUnitTitle ?? ""));
      if (courseCompare !== 0) return courseCompare;
      return Number(a.order ?? 0) - Number(b.order ?? 0) || a.title.localeCompare(b.title);
    });
  }, [courseUnitFilter, modules]);

  return (
    <TutorLayout
      title="Lesson Manager"
      subtitle="View, create and manage lessons across modules."
    >
      <section className="mb-8 rounded-2xl border-t-2 border-brand-gold bg-brand-secondary p-8 text-white">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-3xl font-bold">Lesson Workspace</h2>

            <p className="mt-2 max-w-3xl text-slate-200">
              Build structured lessons using rich blocks, previews and module-based organisation.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button
              className="border-white bg-white text-brand-navy hover:border-white hover:bg-slate-100"
              onClick={() => navigate("/tutor/lessons/new")}
            >
              <Plus size={18} />
              New Lesson
            </Button>

          </div>
        </div>
      </section>

      <section className="mb-8 grid gap-4 md:grid-cols-3">
        <StatCard title="Modules" value={loading ? "..." : modules.length} icon={Layers} />
        <StatCard title="Course units" value={loading ? "…" : courseUnits.length} icon={BookOpen} />
        <StatCard title="Modules shown" value={loading ? "…" : visibleModules.length} icon={Edit} />
      </section>

      <section className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-950">Lessons by Module</h2>
          <p className="mt-1 text-slate-600">
            Browse lessons grouped under their parent modules.
          </p>
        </div>

        <div className="flex w-full flex-col gap-3 md:max-w-2xl md:flex-row">
          <select
            aria-label="Filter lessons by course unit"
            value={courseUnitFilter}
            onChange={(event) => setCourseUnitFilter(event.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 outline-none focus:border-brand-primary md:max-w-xs"
          >
            <option value="all">All course units</option>
            {courseUnits.map((courseUnit) => (
              <option key={courseUnit.id} value={courseUnit.id}>
                {courseUnit.title}
              </option>
            ))}
          </select>

          <div className="relative w-full md:max-w-md">
            <Search size={18} className="absolute left-4 top-4 text-slate-400" />

            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search lessons" placeholder="Search lessons..."
              className="w-full rounded-xl border border-slate-300 py-3 pl-11 pr-4 outline-none focus:border-brand-primary"
            />
          </div>
        </div>
      </section>

      {loading ? (
        <Card>Loading modules...</Card>
      ) : modules.length === 0 ? (
        <Card className="text-center">
          <BookOpen className="mx-auto text-slate-400" size={52} />

          <h2 className="mt-4 text-xl font-bold text-slate-900">
            No modules available
          </h2>

          <p className="mt-2 text-slate-600">
            Create a module first before adding lessons.
          </p>

          <Button className="mt-6" onClick={() => navigate("/tutor/modules/new")}>
            Create Module
          </Button>
        </Card>
      ) : (
        <div className="grid gap-6">
          {visibleModules.map((module) => (
            <ModuleLessonsCard
              key={module.id}
              module={module}
              modules={modules}
              search={search}
            />
          ))}
        </div>
      )}
    </TutorLayout>
  );
}

function ModuleLessonsCard({
  module,
  modules,
  search,
}: {
  module: Module;
  modules: Module[];
  search: string;
}) {
  const navigate = useNavigate();
  const { userProfile } = useAuth();
  const { lessons, loading } = useLessons(module.id);
  const [orderedLessons, setOrderedLessons] = useState<Lesson[]>([]);
  const [moving, setMoving] = useState(false);
  const [busyLessonId, setBusyLessonId] = useState<string | null>(null);
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  const [sharingLesson, setSharingLesson] = useState<Lesson | null>(null);
  const [shareForm, setShareForm] = useState({ nicheName: "Open audience", campaignName: "" });
  const [shareResult, setShareResult] = useState("");
  const [editForm, setEditForm] = useState({
    title: "",
    order: 1,
    moduleId: "",
    status: "draft" as "draft" | "published" | "unpublished",
  });
  useEffect(() => setOrderedLessons([...lessons].sort((a,b)=>a.order-b.order)), [lessons]);

  async function moveLesson(lessonId: string, direction: -1 | 1) {
    const index = orderedLessons.findIndex(item => item.id === lessonId);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= orderedLessons.length || moving) return;
    const next = [...orderedLessons];
    [next[index], next[target]] = [next[target], next[index]];
    const normalized = next.map((item, position) => ({ ...item, order: position + 1 }));
    setOrderedLessons(normalized); setMoving(true);
    try {
      await Promise.all(normalized.map(item => updateLesson(item.id, { order: item.order })));
    } catch (error) {
      console.error("Failed to reorder lessons", error);
      setOrderedLessons([...lessons].sort((a,b)=>a.order-b.order));
      alert("Lesson order could not be saved.");
    } finally { setMoving(false); }
  }

  function openLessonEditor(lesson: Lesson) {
    setEditingLessonId(lesson.id);
    setEditForm({
      title: lesson.title,
      order: Math.max(1, Number(lesson.order || 1)),
      moduleId: lesson.moduleId,
      status: lesson.isPublished === true || lesson.published === true ? "published" : "draft",
    });
  }

  function closeLessonEditor() {
    if (busyLessonId) return;
    setEditingLessonId(null);
  }

  async function saveLessonDetails(lesson: Lesson) {
    const title = editForm.title.trim();
    const order = Math.max(1, Math.floor(Number(editForm.order || 1)));
    const target = modules.find((item) => item.id === editForm.moduleId);
    if (!title) { window.alert("Lesson title cannot be empty."); return; }
    if (!target) { window.alert("Choose a valid module."); return; }
    if (!userProfile) { window.alert("Your tutor profile is still loading. Try again."); return; }

    const published = editForm.status === "published";
    setBusyLessonId(lesson.id);
    try {
      if (target.id !== lesson.moduleId) {
        await moveLessonToModule(lesson.id, target, {
          uid: userProfile.uid,
          role: userProfile.role,
          institutionId: userProfile.institutionId,
          assignedCourseUnitIds: userProfile.assignedCourseUnitIds,
        });
      }

      await updateLesson(lesson.id, {
        title,
        order,
        isPublished: published,
        published,
      });

      if (target.id !== lesson.moduleId) {
        setOrderedLessons((rows) => rows.filter((row) => row.id !== lesson.id));
      } else {
        setOrderedLessons((rows) =>
          rows
            .map((row) => row.id === lesson.id ? { ...row, title, order, isPublished: published, published } : row)
            .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title))
        );
      }
      setEditingLessonId(null);
    } catch (error) {
      console.error("Failed to update lesson details", error);
      window.alert("The lesson details could not be saved. Check your permissions and try again.");
    } finally {
      setBusyLessonId(null);
    }
  }

  async function handleDelete(lesson: Lesson) {
    if (!window.confirm(`Delete “${lesson.title}”? This removes the lesson from the module and cannot be undone.`)) return;
    setBusyLessonId(lesson.id);
    try {
      await deleteLesson(lesson.id);
      setOrderedLessons((rows) => rows.filter((row) => row.id !== lesson.id));
    } catch (error) {
      console.error("Failed to delete lesson", error);
      window.alert("The lesson could not be deleted. Check that you own or are assigned to this lesson.");
    } finally { setBusyLessonId(null); }
  }

  async function createShareLink() {
    if (!sharingLesson || !shareForm.nicheName.trim()) return;
    setBusyLessonId(sharingLesson.id);
    try {
      const result = await createContentShareLink({ contentType: "lesson", resourceId: sharingLesson.id, nicheName: shareForm.nicheName.trim(), campaignName: shareForm.campaignName.trim() || `${sharingLesson.title} — ${shareForm.nicheName.trim()}` });
      const url = `${window.location.origin}${result.path}`;
      setShareResult(url);
      try { await navigator.clipboard.writeText(url); } catch { /* The visible link remains available for manual copying. */ }
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "The lesson link could not be created.");
    } finally { setBusyLessonId(null); }
  }

  function openShareDialog(lesson: Lesson) {
    setSharingLesson(lesson);
    setShareForm({ nicheName: "Open audience", campaignName: "" });
    setShareResult("");
  }


  const filteredLessons = useMemo(() => {
    const keyword = search.toLowerCase();

    return orderedLessons.filter((lesson) => {
      return (
        lesson.title.toLowerCase().includes(keyword) ||
        lesson.description.toLowerCase().includes(keyword) ||
        (lesson.moduleTitle ?? "").toLowerCase().includes(keyword) ||
        (lesson.courseUnitTitle ?? "").toLowerCase().includes(keyword)
      );
    });
  }, [orderedLessons, search]);

  if (loading) {
    return <Card>Loading lessons...</Card>;
  }

  if (search && filteredLessons.length === 0) {
    return null;
  }

  return (
    <Card>
      {orderedLessons.length === 0 ? (
        <div className="text-center">
          <BookOpen className="mx-auto text-slate-400" size={44} />

          <h3 className="mt-4 text-lg font-bold text-slate-900">
            No lessons in this module yet
          </h3>

          <p className="mt-2 text-slate-600">
            Add the first lesson or build one using the visual builder.
          </p>

          <Button className="mt-5" onClick={() => navigate("/tutor/lessons/new")}>
            Add Lesson
          </Button>
        </div>
      ) : (
        <div>
          <div className="mb-5 border-b border-slate-200 pb-4">
            <p className="text-sm font-semibold text-brand-link">
              {module.courseUnitTitle || orderedLessons[0]?.courseUnitTitle || "Course Unit"}
            </p>

            <h2 className="mt-1 text-xl font-bold text-slate-950">
              {module.title || orderedLessons[0]?.moduleTitle || "Module"}
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              {filteredLessons.length} lesson(s)
            </p>
          </div>

          <div className="space-y-5">
            {filteredLessons.map((lesson) => (
              <div
                key={lesson.id}
                className="rounded-2xl border border-slate-200 bg-slate-50 p-5"
              >
                <div className="flex flex-wrap gap-2">
                  <Badge>Lesson {lesson.order}</Badge>
                  <Badge published={lesson.isPublished === true || lesson.published === true}>{lesson.isPublished === true || lesson.published === true ? "Published" : "Draft"}</Badge>
                  <button type="button" disabled={moving || orderedLessons.findIndex(item=>item.id===lesson.id)===0} onClick={()=>void moveLesson(lesson.id,-1)} className="rounded-lg border bg-white p-1.5 disabled:opacity-30" title="Move lesson earlier"><ArrowUp size={16}/></button>
                  <button type="button" disabled={moving || orderedLessons.findIndex(item=>item.id===lesson.id)===orderedLessons.length-1} onClick={()=>void moveLesson(lesson.id,1)} className="rounded-lg border bg-white p-1.5 disabled:opacity-30" title="Move lesson later"><ArrowDown size={16}/></button>
                </div>

                <h3 className="mt-4 text-lg font-bold text-slate-950">
                  {lesson.title}
                </h3>

                <p className="mt-2 leading-7 text-slate-600">
                  {lesson.description}
                </p>

                <div className="mt-4 flex flex-wrap gap-5 text-sm text-slate-500">
                  <div className="flex items-center gap-2">
                    <Clock size={16} />
                    {lesson.estimatedMinutes} minutes
                  </div>

                  <div className="flex items-center gap-2">
                    <Layers size={16} />
                    {lesson.blocks?.length ?? 0} blocks
                  </div>
                </div>

                {editingLessonId === lesson.id && (
                  <div className="mt-6 rounded-2xl border border-brand-border bg-white p-4 shadow-sm sm:p-5">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h4 className="font-bold text-slate-950">Edit Lesson Details</h4>
                        <p className="mt-1 text-sm text-slate-500">Change the lesson number, title, module and publication status together.</p>
                      </div>
                      <button type="button" onClick={closeLessonEditor} disabled={busyLessonId === lesson.id} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Close lesson editor">
                        <X size={18} />
                      </button>
                    </div>

                    <div className="mt-4 grid gap-4 md:grid-cols-2">
                      <label className="text-sm font-semibold text-slate-700">
                        Lesson number
                        <input
                          type="number"
                          min={1}
                          value={editForm.order}
                          onChange={(event) => setEditForm((current) => ({ ...current, order: Math.max(1, Number(event.target.value || 1)) }))}
                          className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-primary"
                        />
                      </label>

                      <label className="text-sm font-semibold text-slate-700">
                        Publication status
                        <select
                          value={editForm.status}
                          onChange={(event) => setEditForm((current) => ({ ...current, status: event.target.value as "draft" | "published" | "unpublished" }))}
                          className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-primary"
                        >
                          <option value="draft">Draft</option>
                          <option value="published">Published</option>
                          <option value="unpublished">Unpublished</option>
                        </select>
                      </label>

                      <label className="text-sm font-semibold text-slate-700 md:col-span-2">
                        Lesson title
                        <input
                          value={editForm.title}
                          onChange={(event) => setEditForm((current) => ({ ...current, title: event.target.value }))}
                          className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-primary"
                          placeholder="Lesson title"
                        />
                      </label>

                      <label className="text-sm font-semibold text-slate-700 md:col-span-2">
                        Module
                        <select
                          value={editForm.moduleId}
                          onChange={(event) => setEditForm((current) => ({ ...current, moduleId: event.target.value }))}
                          className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-primary"
                        >
                          {modules.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.courseUnitTitle ? `${item.courseUnitTitle} — ` : ""}{item.title}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <div className="mt-5 flex flex-wrap gap-3">
                      <Button disabled={busyLessonId === lesson.id} onClick={() => void saveLessonDetails(lesson)}>
                        <Save size={16} />
                        {busyLessonId === lesson.id ? "Saving..." : "Save changes"}
                      </Button>
                      <Button variant="outline" disabled={busyLessonId === lesson.id} onClick={closeLessonEditor}>Cancel</Button>
                    </div>
                  </div>
                )}

                <div className="mt-6 flex flex-wrap gap-3">
                  <Button
                    variant="outline"
                    onClick={() => navigate(`/tutor/lessons/${lesson.id}/preview`)}
                  >
                    <Eye size={16} />
                    Preview
                  </Button>

                  <Button
                    onClick={() => navigate(`/tutor/lessons/${lesson.id}/builder`)}
                  >
                    <Edit size={16} />
                    Open Builder
                  </Button>

                  <Button
                    variant="outline"
                    onClick={() => navigate(`/tutor/learning-packages/${lesson.id}`)}
                  >
                    <BookOpen size={16} />
                    Learning Package
                  </Button>

                  <Button variant="outline" disabled={busyLessonId === lesson.id} onClick={() => openLessonEditor(lesson)}>
                    <Edit size={16} />
                    Edit Lesson Details
                  </Button>

                  <Button variant="outline" disabled={busyLessonId === lesson.id || !(lesson.isPublished === true || lesson.published === true)} onClick={() => openShareDialog(lesson)} title={lesson.isPublished === true || lesson.published === true ? "Generate a public lesson link" : "Publish this lesson before sharing"}>
                    <Link2 size={16} />
                    Share Lesson
                  </Button>

                  <Button variant="outline" disabled={busyLessonId === lesson.id} onClick={() => void handleDelete(lesson)} className="border-red-200 text-red-700 hover:bg-red-50">
                    <Trash2 size={16} />
                    Delete Lesson
                  </Button>
                </div>
              </div>
            ))}
          </div>
          {sharingLesson && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4" role="dialog" aria-modal="true" aria-label="Share lesson"><section className="w-full max-w-xl rounded-3xl bg-white p-6 shadow-2xl"><div className="flex items-start justify-between gap-4"><div><h3 className="text-xl font-black">Share “{sharingLesson.title}”</h3><p className="mt-1 text-sm text-slate-600">Visitors provide their name, phone, email and institution before opening the lesson.</p></div><button aria-label="Close" onClick={()=>setSharingLesson(null)} className="rounded-lg p-2 hover:bg-slate-100"><X size={20}/></button></div>{!shareResult ? <div className="mt-6 space-y-4"><label className="block"><span className="mb-1 block text-sm font-bold">Niche / cohort name</span><input className="w-full rounded-xl border px-4 py-3" value={shareForm.nicheName} onChange={event=>setShareForm({...shareForm,nicheName:event.target.value})} placeholder="Open audience or institution name"/><span className="mt-1 block text-xs text-slate-500">People using this link are grouped under this name for follow-up and reporting.</span></label><label className="block"><span className="mb-1 block text-sm font-bold">Campaign label</span><input className="w-full rounded-xl border px-4 py-3" value={shareForm.campaignName} onChange={event=>setShareForm({...shareForm,campaignName:event.target.value})} placeholder="Optional internal label"/></label><Button className="w-full" disabled={busyLessonId === sharingLesson.id || !shareForm.nicheName.trim()} onClick={()=>void createShareLink()}><Link2 size={17}/>{busyLessonId === sharingLesson.id ? "Generating..." : "Generate & Copy Link"}</Button></div> : <div className="mt-6"><p className="rounded-xl bg-emerald-50 p-4 font-semibold text-emerald-800">The lesson link was created and copied.</p><label className="mt-4 block"><span className="mb-1 block text-sm font-bold">Shareable link</span><div className="flex gap-2"><input readOnly value={shareResult} className="min-w-0 flex-1 rounded-xl border bg-slate-50 px-4 py-3"/><Button variant="outline" onClick={()=>void navigator.clipboard.writeText(shareResult)}><Copy size={17}/>Copy</Button></div></label><Button className="mt-4 w-full" onClick={()=>setSharingLesson(null)}>Done</Button></div>}</section></div>}
        </div>
      )}
    </Card>
  );
}

function StatCard({
  title,
  value,
  icon: Icon,
}: {
  title: string;
  value: string | number;
  icon: React.ElementType;
}) {
  return (
    <Card>
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold text-slate-500">{title}</p>
          <p className="mt-2 text-2xl font-bold text-slate-950">{value}</p>
        </div>

        <Icon size={36} className="text-brand-link" />
      </div>
    </Card>
  );
}

function Badge({ children, published }: { children: React.ReactNode; published?: boolean }) {
  return (
    <span className={`rounded-full px-3 py-1 text-sm font-semibold ${published ? "bg-brand-soft text-brand-link" : "bg-slate-100 text-slate-700"}`}>
      {children}
    </span>
  );
}

