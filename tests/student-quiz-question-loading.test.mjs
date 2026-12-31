import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const takeQuiz = fs.readFileSync("src/pages/TakeQuizPage.tsx", "utf8");
const createQuiz = fs.readFileSync("src/pages/CreateQuizPage.tsx", "utf8");
const rules = fs.readFileSync("firestore.rules", "utf8");

test("student quiz page loads only linked questions", () => {
  const backend = fs.readFileSync('functions/src/index.ts', 'utf8');
  const pkg = backend.slice(backend.indexOf('export const getStudentAssessmentPackage ='), backend.indexOf('const TUTOR_FREE_STORAGE_BYTES'));
  assert.match(takeQuiz, /await getStudentAssessmentPackage\(quizId\)/);
  assert.doesNotMatch(takeQuiz, /getQuestionById/);
  assert.match(pkg, /if \(!hasAccess\) \{[\s\S]*?"permission-denied"/);
  assert.match(pkg, /const questionIds = Array\.isArray\(quizData\.questions\)/);
  assert.match(pkg, /for \(const questionId of questionIds\) \{\s*const questionSnapshot = await db\s*\.collection\("questions"\)\s*\.doc\(questionId\)/);
  assert.doesNotMatch(takeQuiz, /useQuestions/);
});

test("new quizzes embed question snapshots", () => {
  assert.match(createQuiz, /question: sourceQuestion\?\.questionText/);
  assert.match(createQuiz, /options: sourceQuestion\?\.options\.map/);
});

test("students may read published assigned questions", () => {
  assert.match(rules, /resource\.data\.isPublished == true/);
  assert.match(rules, /hasCourseUnitAssignment\(resource\.data\.courseUnitId\)/);
});

test("missing deterministic draft document can be read", () => {
  assert.match(rules, /draftId\.matches/);
});
