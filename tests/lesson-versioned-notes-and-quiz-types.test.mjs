import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("lesson builder supports versioned notes and controlled student access", async () => {
  const [builder, editor, viewer, model] = await Promise.all([
    readFile("src/pages/LessonBuilderPage.tsx", "utf8"),
    readFile("src/components/editor/LessonBlockRenderer.tsx", "utf8"),
    readFile("src/components/lesson/LessonViewer.tsx", "utf8"),
    readFile("src/models/LessonNote.ts", "utf8"),
  ]);

  assert.match(builder, /Versioned Notes/);
  assert.match(editor, /Upload replacement as new version/);
  assert.match(editor, /Publish this version to students/);
  assert.match(editor, /View online only/);
  assert.match(editor, /Download only/);
  assert.match(editor, /View online and download/);
  assert.match(editor, /\.pdf,\.doc,\.docx,\.ppt,\.pptx/);
  assert.match(viewer, /filter\(\(item\) => item\.published\)/);
  assert.match(viewer, /item\.accessMode === "view"/);
  assert.match(viewer, /item\.accessMode === "download"/);
  assert.doesNotMatch(viewer, /view\.officeapps\.live\.com/);
  assert.match(viewer, /item\.extractedText\.split/);
  assert.match(editor, /Legacy \.doc and \.ppt files cannot be viewed reliably online/);
  assert.match(model, /version: string/);
  assert.match(model, /description: string/);
});

test("AI lesson quiz generation can be restricted to one question type", async () => {
  const builder = await readFile("src/pages/LessonBuilderPage.tsx", "utf8");

  assert.match(builder, /All question types/);
  assert.match(builder, /MCQs only/);
  assert.match(builder, /Short Answer only/);
  assert.match(builder, /Long Answer only/);
  assert.match(builder, /quizQuestionType !== "all" && type !== quizQuestionType/);
});
