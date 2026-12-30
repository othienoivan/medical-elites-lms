import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
const read = path => readFileSync(path, "utf8");
const { learningProgress } = await import("data:text/javascript;base64," + Buffer.from(stripTypeScriptTypes(read("src/branding/learningProgress.ts"))).toString("base64"));

test("progress distinguishes no published lessons, unavailable data and real zero", () => {
  assert.deepEqual(learningProgress(), { state: "unavailable" });
  assert.deepEqual(learningProgress({ unavailable: true, totalLessons: 10, completedLessons: 0 }), { state: "unavailable" });
  assert.deepEqual(learningProgress({ totalLessons: 0, completedLessons: 0 }), { state: "empty" });
  assert.deepEqual(learningProgress({ totalLessons: 10, completedLessons: 0 }), { state: "ready", total: 10, completed: 0, percent: 0 });
});
test("progress never fabricates completion or displays a premature 100 percent", () => {
  assert.equal(learningProgress({ totalLessons: 200, completedLessons: 199 }).percent, 99);
  assert.equal(learningProgress({ totalLessons: 10, completedLessons: 10 }).percent, 100);
  for (const data of [{totalLessons: 1,completedLessons: 2},{totalLessons: 2,completedLessons: -1},{totalLessons: NaN,completedLessons: 0},{totalLessons: 3}]) assert.equal(learningProgress(data).state, "unavailable");
});
test("progress requests are bounded and old account or tenant responses are not displayed", () => {
  const hook = read("src/hooks/useCourseProgress.ts");
  assert.match(hook, /scope.uid, scope.tenantId, scope.institutionId/);
  assert.match(hook, /scope\?\.role === "student"/);
  assert.match(hook, /i \* 20, i \* 20 \+ 20/);
  assert.match(hook, /Promise.allSettled/);
  assert.match(hook, /if \(!active\) return/);
  assert.match(hook, /result\?\.key === key/);
  assert.match(hook, /chunk.includes\(row.courseUnitId\)/);
});
test("student enrolled course list, dashboard and course detail share authorized progress", () => {
  for (const file of ["src/pages/DashboardPage.tsx", "src/pages/MyCoursesPage.tsx", "src/pages/CourseUnitDetailsPage.tsx"]) assert.match(read(file), /useCourseProgress\(/);
  const dashboard = read("src/pages/DashboardPage.tsx");
  assert.ok(dashboard.indexOf('title="Continue learning"') < dashboard.indexOf('title="Quick Actions"'));
  assert.match(read("src/pages/MyCoursesPage.tsx"), /courseUnitIds.has\(courseUnit.id\) \|\| programmeIds.has\(courseUnit.programmeId\)/);
  assert.match(read("src/components/student/LearningProgress.tsx"), /aria-valuetext/);
});
test("lesson navigation retains server-authorized unlock and study-time checks", () => {
  const page = read("src/pages/LessonPage.tsx");
  assert.match(page, /getLessonModuleProgress\(moduleId\)/);
  assert.match(page, /!unlockedLessonIds.includes\(activeLesson.id\)/);
  assert.match(page, /useLessonStudyTime\(!isLoading/);
  assert.match(page, /completeLessonLearning\(activeLesson.id\)/);
  assert.match(page, /completeModuleLearning\(moduleId\)/);
  assert.match(page, /<LessonViewer blocks=\{lessonBlocks\} lessonId=\{activeLesson.id\}/);
});
