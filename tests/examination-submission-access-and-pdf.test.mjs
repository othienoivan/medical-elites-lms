import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("formal examination paper, sessions and submissions are mediated by trusted handlers", () => {
  const rules = read("firestore.rules");
  const backend = read("functions/src/formalExaminations.ts");
  const start = rules.indexOf("match /examinationSubmissions/{documentId}");
  const block = rules.slice(start, rules.indexOf("match /examinationMarkingReviews/{documentId}", start));
  assert.match(block, /allow create, update, delete: if false/);
  assert.match(backend, /a.programmes.has\(programme\)/);
  assert.match(backend, /a.courses.has\(course\)/);
  assert.match(backend, /tx.create\(submissionRef,row\)/);
});

test("submission stores an immutable server question snapshot", () => {
  const source = read("functions/src/formalExaminations.ts");
  assert.match(source, /questionsSnapshot:s.questions/);
  assert.match(source, /parseOnlineExamination\(text\(exam.uploadedExamExtractedText\)\)/);
});

test("tutor submissions are grouped and exportable as PDF", () => {
  const source = read("src/pages/ExaminationSubmissionsPage.tsx");
  assert.match(source, /new jsPDF/);
  assert.match(source, /Download Attempt PDF/);
  assert.match(source, /grouped\.map/);
  assert.match(source, /Course Unit/);
});

test("mobile browsers without the Fullscreen API can start securely", () => {
  const source = read("src/pages/StudentExaminationSittingPage.tsx");
  assert.match(source, /if\(fullscreenSupported&&!document.fullscreenElement\)await document.documentElement.requestFullscreen/);
  assert.match(source, /Start Secure Examination/);
  assert.match(source, /document\.hidden/);
  assert.match(source, /if\(fullscreenSupported\)document\.addEventListener\("fullscreenchange"/);
});

test("answers use global-position keys instead of repeated section numbers", () => {
  const parser = read("src/utils/onlineExaminationParser.ts");
  const sitting = read("src/pages/StudentExaminationSittingPage.tsx");
  const submissions = read("functions/src/formalExaminations.ts");
  const tutorPage = read("src/pages/ExaminationSubmissionsPage.tsx");
  assert.match(parser, /return `q_\$\{index \+ 1\}`/);
  assert.match(sitting, /key=question.answerKey/);
  assert.doesNotMatch(sitting, /answers\[String\(question\.number\)\]/);
  assert.match(submissions, /answerKey:onlineExamAnswerKey\(q,i\)/);
  assert.match(tutorPage, /item\.answersJson\?\.\[answerKey\]/);
});

test("uploaded examination headings decode entities and exclude instructions", () => {
  const parser = read("src/utils/onlineExaminationParser.ts");
  assert.match(parser, /decodeHtmlEntities\(source\)/);
  assert.ok(parser.includes("&#x([0-9a-f]+);"));
  assert.ok(parser.includes("marks?"));

});

test("tutor examination submissions use course-unit and student drill-down", () => {
  const source = read("src/pages/ExaminationSubmissionsPage.tsx");
  assert.match(source, /selectedCourseUnit/);
  assert.match(source, /selectedStudentId/);
  assert.match(source, /Back to Course Units/);
  assert.match(source, /Back to Students/);
  assert.match(source, /Select a course unit to see the students/);
  assert.match(source, /selectedStudent\.submissions\.map\(renderSubmission\)/);
  assert.match(source, /item\.courseUnitId/);
});
