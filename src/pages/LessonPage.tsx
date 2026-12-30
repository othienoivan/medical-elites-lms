import { getPublishedModuleLessonsV2 } from "../firebase/publicModuleLessons";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Lock,
  ChevronRight,
  BookOpen,
  Clock,
  Download,
  FileText,
  PlayCircle,
  Sparkles,
} from "lucide-react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";

import LessonViewer from "../components/lesson/LessonViewer";
import LearningProgress from "../components/student/LearningProgress";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import Container from "../components/ui/Container";
import { completeModuleLearning } from "../firebase/enrollments";
import { completeLessonLearning, getLessonModuleProgress } from "../firebase/lessonProgress";
import type { Lesson } from "../models/Lesson";
import type { LessonBlock } from "../models/LessonBlock";
import useAccessScope from "../hooks/useAccessScope";
import useQuizzes from "../hooks/useQuizzes";
import { getQuizAttemptsByStudent } from "../firebase/quizAttempts";
import useAuth from "../hooks/useAuth";
import useLessonStudyTime from "../hooks/useLessonStudyTime";
import type { QuizAttempt } from "../models/QuizAttempt";

export default function LessonPage() {
  const { moduleId } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const scope = useAccessScope();
  const { quizzes } = useQuizzes();
  const { currentUser } = useAuth();
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);

  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [activeLessonIndex, setActiveLessonIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [lessonLoadError, setLessonLoadError] = useState(false);
  const [loadedFor, setLoadedFor] = useState("");
  const requestKey = JSON.stringify([moduleId, scope?.uid, scope?.role, scope?.tenantId, scope?.institutionId, searchParams.get("lessonId")]);
  const [completingModule, setCompletingModule] = useState(false);
  const [completingLesson, setCompletingLesson] = useState(false);
  const [completedLessonIds, setCompletedLessonIds] = useState<string[]>([]);
  const [unlockedLessonIds, setUnlockedLessonIds] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    async function loadLessons() {
      if (!moduleId || !scope) {
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setLessonLoadError(false);
        setLessons([]);
        setCompletedLessonIds([]);
        setUnlockedLessonIds([]);
        setActiveLessonIndex(0);

        const data = (await getPublishedModuleLessonsV2(moduleId)).lessons;

        const orderedLessons = data.sort((a: Lesson, b: Lesson) => {
          if (a.order !== b.order) return a.order - b.order;
          return a.title.localeCompare(b.title);
        });
        if (!active) return;
        setLessons(orderedLessons);
        if (scope.role === "student") {
          const progress = await getLessonModuleProgress(moduleId);
          if (!active) return;
          const completedIds = progress.completedLessonIds ?? [];
          const unlockedIds = progress.unlockedLessonIds ?? [];
          setCompletedLessonIds(completedIds);
          setUnlockedLessonIds(unlockedIds);
          const requestedLessonId = searchParams.get("lessonId");
          const requestedIndex = requestedLessonId
            ? orderedLessons.findIndex((lesson) => lesson.id === requestedLessonId && unlockedIds.includes(lesson.id))
            : -1;
          const nextIndex = orderedLessons.findIndex((lesson) => unlockedIds.includes(lesson.id) && !completedIds.includes(lesson.id));
          const lastUnlockedIndex = orderedLessons.reduce((last, lesson, index) => unlockedIds.includes(lesson.id) ? index : last, -1);
          setActiveLessonIndex(requestedIndex >= 0 ? requestedIndex : nextIndex >= 0 ? nextIndex : Math.max(0, lastUnlockedIndex));
        }
      } catch (error) {
        console.error("Failed to load lessons:", error);
        if (active) {
          setLessons([]);
          setLessonLoadError(true);
        }
      } finally {
        if (active) { setLoadedFor(requestKey); setLoading(false); }
      }
    }

    void loadLessons();
    return () => { active = false; };
  }, [moduleId, scope, searchParams, requestKey]);

  useEffect(() => {
    let active = true;
    async function loadAttempts() {
      if (scope?.role !== "student" || !currentUser?.uid) {
        if (active) setAttempts([]);
        return;
      }
      try {
        const data = await getQuizAttemptsByStudent(currentUser.uid);
        if (active) setAttempts(data);
      } catch (error) {
        console.error("Failed to load quiz revision attempts:", error);
      }
    }
    void loadAttempts();
    return () => { active = false; };
  }, [scope?.role, currentUser?.uid]);

  const activeLesson = lessons[activeLessonIndex];
  const isLoading = loading || Boolean(scope && moduleId && loadedFor !== requestKey);
  const studyTimeError = useLessonStudyTime(!isLoading && scope?.role === "student" && activeLesson && unlockedLessonIds.includes(activeLesson.id) ? activeLesson.id : undefined, currentUser?.uid);
  const moduleQuiz = quizzes.find(quiz => quiz.moduleId === moduleId && quiz.status === "published" && !quiz.lessonId && quiz.assessmentType !== "lesson-quiz");
  const activeLessonCompleted = Boolean(activeLesson && completedLessonIds.includes(activeLesson.id));
  const activeLessonQuizRequired = Boolean(
    activeLesson && (activeLesson.quizRequired === true || activeLesson.completionCriteria?.passQuiz === true),
  );
  const activeLessonQuiz = activeLesson?.quizId ? quizzes.find((quiz) => quiz.id === activeLesson.quizId) : undefined;
  const latestLessonQuizAttempt = activeLessonQuiz
    ? [...attempts].filter((attempt) => attempt.quizId === activeLessonQuiz.id && attempt.completed).sort((a, b) => {
        const av = dateValue(a.submittedAt);
        const bv = dateValue(b.submittedAt);
        return bv - av;
      })[0]
    : undefined;
  const latestModuleQuizAttempt = moduleQuiz
    ? [...attempts].filter((attempt) => attempt.quizId === moduleQuiz.id && attempt.completed).sort((a, b) => {
        const av = dateValue(a.submittedAt);
        const bv = dateValue(b.submittedAt);
        return bv - av;
      })[0]
    : undefined;

  async function refreshLessonProgress() {
    if (!moduleId || scope?.role !== "student") return;
    try {
      const progress = await getLessonModuleProgress(moduleId);
      setCompletedLessonIds(progress.completedLessonIds ?? []);
      setUnlockedLessonIds(progress.unlockedLessonIds ?? []);
    } catch (error) {
      console.error("Failed to load lesson progression:", error);
    }
  }

  async function handleCompleteLesson() {
    if (!activeLesson) return;
    try {
      setCompletingLesson(true);
      const result = await completeLessonLearning(activeLesson.id);
      if (!result.completed && result.requiresQuiz && result.quizId) {
        navigate(`/assessments/quizzes/${result.quizId}`);
        return;
      }
      await refreshLessonProgress();
      if (activeLessonIndex < lessons.length - 1) {
        setActiveLessonIndex((current) => Math.min(current + 1, lessons.length - 1));
      }
    } catch (error) {
      console.error("Failed to complete lesson:", error);
      window.alert(error instanceof Error ? error.message : "Unable to complete this lesson.");
    } finally {
      setCompletingLesson(false);
    }
  }

  const lessonBlocks = useMemo(() => {
    if (!activeLesson) return [];

    if (activeLesson.blocks && activeLesson.blocks.length > 0) {
      return activeLesson.blocks;
    }

    return convertLegacyLessonToBlocks(activeLesson);
  }, [activeLesson]);

  function goToPreviousLesson() {
    setActiveLessonIndex((current) => Math.max(current - 1, 0));
  }

  function goToNextLesson() {
    setActiveLessonIndex((current) =>
      Math.min(current + 1, lessons.length - 1)
    );
  }

  async function handleCompleteModule() {
    if (!moduleId) return;
    try {
      setCompletingModule(true);
      const result = await completeModuleLearning(moduleId);

      if (!result.completed && result.requiresQuiz && result.quizId) {
        navigate(`/assessments/quizzes/${result.quizId}`);
        return;
      }

      if (result.completed) {
        navigate(result.nextPath || "/student/course-units");
      }
    } catch (error) {
      console.error("Failed to complete module:", error);
      window.alert(error instanceof Error ? error.message : "Unable to complete this module.");
    } finally {
      setCompletingModule(false);
    }
  }

  if (isLoading) {
    return (
      <main className="min-h-screen bg-brand-canvas">
        <Container className="py-10">
          <Card>Loading lesson...</Card>
        </Container>
      </main>
    );
  }

  if (!activeLesson || lessonLoadError || (scope?.role === "student" && !unlockedLessonIds.includes(activeLesson.id))) {
    return (
      <main className="min-h-screen bg-brand-canvas">
        <Container className="py-10">
          <Card className="text-center">
            <BookOpen className="mx-auto text-slate-400" size={48} />

            <h1 className="mt-4 text-2xl font-bold text-slate-950">
              {lessonLoadError ? "Unable to load lessons" : activeLesson ? "Lesson not yet available" : "No lessons found"}
            </h1>

            <p className="mt-2 text-slate-600">
              {lessonLoadError ? "Try reopening the module. No lesson content was loaded." : activeLesson ? "Complete the required previous learning activity before opening this lesson." : "This module does not have published lessons yet."}
            </p>

            <Button className="mt-6" onClick={() => navigate("/student/course-units")}>
              Back to course units
            </Button>
          </Card>
        </Container>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-brand-canvas">
      <header className="border-b border-white/10 bg-brand-secondary text-white">
        <Container className="flex flex-col gap-4 py-7 md:flex-row md:items-center md:justify-between">
          <div>
            <button
              type="button"
              onClick={() => navigate(activeLesson.courseUnitId || activeLesson.courseId ? `/courses/${encodeURIComponent(activeLesson.courseUnitId || activeLesson.courseId || "")}` : "/student/course-units")}
              className="mb-3 flex items-center gap-2 text-sm font-semibold text-white/80 hover:text-white hover:underline"
            >
              <ArrowLeft size={16} />
              Back to course unit
            </button>

            <p className="text-sm font-semibold text-white/75">
              {activeLesson.moduleTitle}
            </p>

            <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">
              Lesson {activeLesson.order}: {activeLesson.title}
            </h1>

            <p className="mt-2 text-slate-200">
              {activeLesson.description}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-sm font-semibold text-white">
            <Clock size={16} />
            {activeLesson.estimatedMinutes} minutes
          </div>
        </Container>
      </header>

      <Container className="py-8">
        <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(230px,280px)_minmax(0,1fr)]">
          <aside className="min-w-0">
            <Card className="border border-slate-200">
              {scope?.role === "student" && <div className="mb-4 border-b border-slate-200 pb-4"><LearningProgress label="Module lesson progress" counts={{ totalLessons: lessons.length, completedLessons: lessons.filter(lesson => completedLessonIds.includes(lesson.id)).length }} /></div>}
              <h2 className="text-lg font-bold text-slate-950">
                Module Lessons
              </h2>

              <div className="mt-5 space-y-2">
                {lessons.map((lesson, index) => (
                  <button
                    key={lesson.id}
                    type="button"
                    disabled={scope?.role === "student" && !unlockedLessonIds.includes(lesson.id)}
                    onClick={() => {
                      if (scope?.role !== "student" || unlockedLessonIds.includes(lesson.id)) {
                        setActiveLessonIndex(index);
                      }
                    }}
                    aria-current={index === activeLessonIndex ? "step" : undefined}
                    className={`flex w-full min-w-0 items-start gap-2 rounded-xl px-3 py-3 text-left text-sm font-semibold transition ${
                      index === activeLessonIndex
                        ? "bg-brand-primary text-brand-on-primary"
                        : scope?.role === "student" && !unlockedLessonIds.includes(lesson.id)
                          ? "cursor-not-allowed bg-slate-100 text-slate-400"
                          : "bg-slate-50 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {scope?.role === "student" && !unlockedLessonIds.includes(lesson.id) ? <Lock size={16} className="mt-0.5 shrink-0" /> : completedLessonIds.includes(lesson.id) ? <CheckCircle2 size={16} className="mt-0.5 shrink-0" /> : <ChevronRight size={16} className="mt-0.5 shrink-0" />}
                    <span className="min-w-0 break-words">Lesson {lesson.order}: {lesson.title}{scope?.role === "student" && !unlockedLessonIds.includes(lesson.id) ? " · Locked" : completedLessonIds.includes(lesson.id) ? " · Completed" : ""}</span>
                  </button>
                ))}
              </div>
            </Card>

            {activeLesson.resources && activeLesson.resources.length > 0 && (
              <Card className="mt-6">
                <h2 className="text-lg font-bold text-slate-950">
                  Resources
                </h2>

                <div className="mt-4 space-y-3">
                  {activeLesson.resources.map((resource) =>
                    resource.type === "pdf" || resource.type === "ppt" ? (
                      <button
                        key={resource.id}
                        type="button"
                        onClick={() => void downloadResource(resource.url, resource.title)}
                        className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-left text-sm font-semibold text-brand-link hover:bg-white"
                      >
                        <Download size={18} />
                        <span>
                          <span className="block">{resource.title}</span>
                          <span className="block text-xs font-normal text-slate-500">
                            {resource.type === "pdf" ? "PDF document" : "PowerPoint presentation"} · Download only
                          </span>
                        </span>
                      </button>
                    ) : (
                      <a
                        key={resource.id}
                        href={resource.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm font-semibold text-brand-link hover:bg-white"
                      >
                        {resource.type === "video" || resource.type === "youtube" ? (
                          <PlayCircle size={18} />
                        ) : (
                          <FileText size={18} />
                        )}
                        {resource.title}
                      </a>
                    ),
                  )}
                </div>
              </Card>
            )}
          </aside>

          <section className="min-w-0">
            <Card className="border border-slate-200">
              {scope?.role === "student" && <p className="mb-3 text-xs text-slate-500">{studyTimeError ? "Study time could not be saved. Your lesson remains available." : "Active study time is recorded for your tutor while you use this lesson."}</p>}
              {scope?.role === "student" && unlockedLessonIds.includes(activeLesson.id) && <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-border bg-brand-soft p-3">
                <div><p className="font-semibold text-brand-navy">Study this lesson with Medi</p><p className="text-xs text-brand-link">Open the assistant with the lesson title and visible learning objectives.</p></div>
                <Button variant="outline" onClick={() => navigate("/ai-assistant", { state: { lessonContext: [`Lesson: ${activeLesson.title}`, ...lessonBlocks.filter(block => block.type === "objective").map(block => block.content || "")].join("\n").slice(0, 12000) } })}><Sparkles size={17} /> Ask Medi</Button>
              </div>}
              <LessonViewer blocks={lessonBlocks} lessonId={activeLesson.id} courseUnitId={activeLesson.courseUnitId || activeLesson.courseId} />

              <div className="mt-8 flex flex-col gap-3 border-t border-slate-200 pt-6 md:flex-row md:justify-between">
                <Button
                  variant="outline"
                  disabled={activeLessonIndex === 0 || (scope?.role === "student" && !unlockedLessonIds.includes(lessons[activeLessonIndex - 1]?.id))}
                  onClick={goToPreviousLesson}
                >
                  Previous Lesson
                </Button>

                {!activeLessonCompleted ? (
                  activeLessonQuizRequired && activeLesson.quizId ? (
                    <Button onClick={() => navigate(`/assessments/quizzes/${activeLesson.quizId}`)}>
                      Take Lesson Quiz ({activeLesson.quizPassMark ?? "Required"}% pass mark)
                    </Button>
                  ) : (
                    <Button disabled={completingLesson} onClick={() => void handleCompleteLesson()}>
                      {completingLesson ? "Completing..." : "Complete Lesson"}
                    </Button>
                  )
                ) : activeLessonIndex < lessons.length - 1 ? (
                  <Button
                    disabled={scope?.role === "student" && !unlockedLessonIds.includes(lessons[activeLessonIndex + 1]?.id)}
                    onClick={goToNextLesson}
                  >
                    Continue to Next Lesson
                  </Button>
                ) : moduleQuiz && moduleQuiz.assessmentType !== "lesson-quiz" ? (
                  <Button onClick={() => navigate(`/assessments/quizzes/${moduleQuiz.id}`)}>
                    Attempt Module Quiz ({moduleQuiz.passMark}% pass mark)
                  </Button>
                ) : (
                  <Button disabled={completingModule} onClick={() => void handleCompleteModule()}>
                    {completingModule ? "Completing..." : "Complete Module"}
                  </Button>
                )}
              </div>

              {(latestLessonQuizAttempt || latestModuleQuizAttempt) && (
                <div className="mt-4 flex flex-wrap gap-3 border-t border-slate-100 pt-4">
                  {latestLessonQuizAttempt && (
                    <Button variant="outline" onClick={() => navigate(`/assessment-history/${latestLessonQuizAttempt.id}`)}>
                      View Lesson Quiz
                    </Button>
                  )}
                  {latestModuleQuizAttempt && (
                    <Button variant="outline" onClick={() => navigate(`/assessment-history/${latestModuleQuizAttempt.id}`)}>
                      View Module Quiz
                    </Button>
                  )}
                </div>
              )}
            </Card>
          </section>
        </div>
      </Container>
    </main>
  );
}

async function downloadResource(url: string, fileName: string): Promise<void> {
  try {
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } catch (error) {
    console.error("Resource download failed:", error);
    window.alert(error instanceof Error ? error.message : "Unable to download this file.");
  }
}

function convertLegacyLessonToBlocks(lesson: Lesson): LessonBlock[] {
  const blocks: LessonBlock[] = [];

  lesson.learningObjectives?.forEach((objective) => {
    blocks.push({
      id: `objective-${objective.id}`,
      type: "objective",
      content: objective.objective,
      metadata: {},
    });
  });

  lesson.sections?.forEach((section) => {
    blocks.push({
      id: `heading-${section.id}`,
      type: "heading",
      title: section.title,
      metadata: {},
    });

    blocks.push({
      id: `richtext-${section.id}`,
      type: "richtext",
      content: section.content,
      metadata: {},
    });
  });

  lesson.resources?.forEach((resource) => {
    if (resource.type === "image") {
      blocks.push({
        id: `resource-${resource.id}`,
        type: "image",
        title: resource.title,
        url: resource.url,
        metadata: {},
      });
    }

    if (resource.type === "youtube" || resource.type === "video") {
      blocks.push({
        id: `resource-${resource.id}`,
        type: "youtube",
        title: resource.title,
        url: resource.url,
        metadata: {},
      });
    }

    if (resource.type === "pdf") {
      blocks.push({
        id: `resource-${resource.id}`,
        type: "pdf",
        title: resource.title,
        url: resource.url,
        metadata: {},
      });
    }

    if (resource.type === "ppt") {
      blocks.push({
        id: `resource-${resource.id}`,
        type: "powerpoint",
        title: resource.title,
        url: resource.url,
        metadata: {},
      });
    }
  });

  return blocks;
}






function dateValue(value: unknown): number {
  if (value instanceof Date) return value.getTime();
  if (typeof value === "object" && value !== null && "toDate" in value && typeof (value as { toDate: () => Date }).toDate === "function") return (value as { toDate: () => Date }).toDate().getTime();
  if (typeof value === "string") { const parsed = new Date(value); return Number.isNaN(parsed.getTime()) ? 0 : parsed.getTime(); }
  return 0;
}
