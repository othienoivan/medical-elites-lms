import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
const read = path => readFileSync(path, "utf8");
const asModule = source => "data:text/javascript;base64," + Buffer.from(source).toString("base64");
const progress = asModule(stripTypeScriptTypes(read("src/branding/learningProgress.ts")));
const report = stripTypeScriptTypes(read("src/branding/tutorLearningReport.ts")).replace('"./learningProgress"', JSON.stringify(progress));
const { tutorLearningSummary, tutorReportRows } = await import(asModule(report));
const sample = [
  { name: "Amina", totalLessons: 2, completedLessons: 2, activeMs: 1000 },
  { name: "Benson", totalLessons: 8, completedLessons: 2, activeMs: 5000 },
  { name: "Cathy", totalLessons: 0, completedLessons: 0, activeMs: 0 },
];
test("tutor cohort completion is weighted by available learner lessons, not unweighted percentages", () => {
  const result = tutorLearningSummary(sample);
  assert.equal(result.count, 3);
  assert.deepEqual(result.progress, { state: "ready", total: 10, completed: 4, percent: 40 });
  assert.equal(result.activeMs, 6000);
  assert.equal(result.learnersWithTime, 2);
  assert.equal(result.fullyCompleted, 1);
});
test("tutor analytics distinguishes no published lessons, invalid data and time zero", () => {
  assert.equal(tutorLearningSummary([sample[2]]).progress.state, "empty");
  assert.equal(tutorLearningSummary([sample[2]]).activeMs, 0);
  const invalid = tutorLearningSummary([{ name: "invalid", totalLessons: 10, completedLessons: 12, activeMs: -5 }]);
  assert.equal(invalid.progress.state, "unavailable");
  assert.equal(invalid.activeMs, null);
  assert.equal(invalid.learnersWithTime, null);
});
test("search and ordering retain only server-returned learners without mutating report", () => {
  assert.deepEqual(tutorReportRows(sample, "  BEN ", "name").map(row => row.name), ["Benson"]);
  assert.deepEqual(tutorReportRows(sample, "", "time").map(row => row.name), ["Benson","Amina","Cathy"]);
  assert.deepEqual(tutorReportRows(sample, "", "completion").map(row => row.name), ["Amina","Benson","Cathy"]);
  assert.deepEqual(sample.map(row => row.name), ["Amina","Benson","Cathy"]);
});
test("tutor report is keyed by account, institution, selected course and revision", () => {
  const page = read("src/pages/TutorLearningAnalyticsPage.tsx");
  assert.match(page, /scope.uid, scope.tenantId, scope.institutionId/);
  assert.match(page, /scope\?\.role === "tutor"/);
  assert.match(page, /selection.scopeKey === scopeKey/);
  assert.match(page, /JSON.stringify\(\[scopeKey, courseId, revision\]\)/);
  assert.match(page, /eligible && result\?\.key === key/);
  assert.match(page, /getTutorLearningAnalytics\(courseId\)/);
  assert.match(page, /if \(active\) setResult/);
  assert.match(page, /LearningProgress/);
  const backend = read("functions/src/learningAnalytics.ts");
  assert.match(backend, /!owns\(c.data, uid!\) \|\| !sameScope\(user, c.data\)/);
});
test("dashboard prioritizes actual review queues, avoids false zero on failures, and exposes learning analytics", () => {
  const page = read("src/pages/TutorDashboardPage.tsx");
  assert.ok(page.indexOf('title="Review queues"') < page.indexOf('title="Quick Actions"'));
  assert.match(page, /attemptsError \? "—" : attemptsLoading/);
  assert.match(page, /clinicalError \? "—" : clinicalLoading/);
  assert.match(page, /navigate\("\/tutor\/learning-analytics"\)/);
  const layout = read("src/components/layout/TutorLayout.tsx");
  assert.match(layout, /aria-label="Find tutor tools"/);
  assert.match(layout, /navigationGroups.map/);
  assert.match(layout, /Tutor mobile navigation/);
});
