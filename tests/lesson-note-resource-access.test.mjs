import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import vm from "node:vm";

const helperText = await readFile(new URL("../functions/src/lessonNoteAccess.ts", import.meta.url), "utf8");
const { lessonNoteAccess } = await import("data:text/javascript;base64," + Buffer.from(stripTypeScriptTypes(helperText)).toString("base64"));
const source = await readFile(new URL("../functions/src/index.ts", import.meta.url), "utf8");
const start = source.indexOf("function lessonReferencesFilePath(");
const end = source.indexOf("async function loadTutorQuizQuestionSnapshots(", start);
assert.ok(start >= 0 && end > start);
const callableSource = stripTypeScriptTypes(source.slice(start, end)).replace("export const getLessonResourceAccessUrl", "globalThis.callable");

const path = "tenants/school-a/uploads/tutor-a/lesson-resources/notes.pdf";
const version = { id: "v1", filePath: path, accessMode: "both", published: true };
function lesson(versions = [version], overrides = {}, asArray = false) {
  return { courseUnitId: "course-a", institutionId: "school-a", isPublished: true,
    blocks: [{ type: "notes", metadata: { noteVersions: asArray ? versions : JSON.stringify(versions) } }], ...overrides };
}

function harness({ record = lesson(), objectMetadata = { tenantId: "school-a" }, enrolled = true, role = "student", exists = true } = {}) {
  let signed = 0;
  let checkedCourse;
  class HttpsError extends Error { constructor(code, message) { super(message); this.code = code; } }
  const context = vm.createContext({
    onCall: (_options, handler) => handler,
    HttpsError,
    lessonNoteAccess,
    financeText: (value, max) => typeof value === "string" ? value.trim().slice(0, max) : "",
    financeProfile: async () => ({ get: () => role }),
    tutorOwnsLessonData: () => false,
    db: { collection: () => ({ doc: () => ({ get: async () => ({ exists: !!record, data: () => record }) }) }) },
    getStorage: () => ({ bucket: () => ({ file: () => ({
      exists: async () => [exists],
      getMetadata: async () => [{ metadata: objectMetadata, name: path }],
      getSignedUrl: async (options) => { signed++; return ["signed:" + options.responseDisposition]; },
    }) }) }),
    userHasCourseAccess: async (_uid, course) => { checkedCourse = course; return enrolled; },
  });
  vm.runInContext(callableSource, context);
  return {
    call: (data = {}, auth = { uid: "student-a" }) => context.callable({ auth, data: { filePath: path, lessonId: "lesson-a", courseUnitId: "course-a", disposition: "inline", ...data } }),
    signed: () => signed,
    checkedCourse: () => checkedCourse,
  };
}

for (const asArray of [false, true]) {
  test(`published historical and current versions are authorized (${asArray ? "array" : "JSON"})`, async () => {
    const old = { ...version, id: "old", filePath: path + "-old" };
    const h = harness({record: lesson([old, version], {}, asArray)});
    assert.match((await h.call({filePath: old.filePath})).url, /^signed:inline/);
    assert.match((await h.call({disposition:"attachment"})).url, /^signed:attachment/);
    assert.equal(h.checkedCourse(), "course-a");
    assert.equal(h.signed(), 2);
  });
}

for (const [name, params, request] of [
  ["unpublished version", {record: lesson([{...version, published:false}]), objectMetadata: {lessonId:"lesson-a", courseUnitId:"course-a"}}, {}],
  ["unpublished lesson", {record: lesson([version], {isPublished:false})}, {}],
  ["view-only cannot download", {record: lesson([{...version, accessMode:"view"}])}, {disposition:"attachment"}],
  ["download-only cannot view", {record: lesson([{...version, accessMode:"download"}])}, {}],
  ["unknown access mode", {record: lesson([{...version, accessMode:"unknown"}])}, {}],
  ["duplicate restrictive record", {record: lesson([version, {...version, published:false}])}, {}],
  ["unenrolled student", {enrolled:false}, {}],
  ["other lesson metadata", {objectMetadata:{lessonId:"lesson-b"}}, {}],
  ["other institution resource", {objectMetadata:{tenantId:"school-b"}}, {}],
  ["other course metadata", {objectMetadata:{courseUnitId:"course-b"}}, {}],
  ["unattached file", {}, {filePath:path+"-forged"}],
  ["missing lesson", {record:null}, {}],
  ["wrong block type", {record:lesson([], {blocks:[{type:"document", metadata:{noteVersions:JSON.stringify([version])}}]})}, {}],
  ["malformed notes data", {record:lesson([], {blocks:[{type:"notes", metadata:{noteVersions:"{"}}]})}, {}],
]) test(name + " cannot sign URL", async () => {
  const h = harness(params);
  await assert.rejects(h.call(request), {code:"permission-denied"});
  assert.equal(h.signed(), 0);
});

test("missing trusted course id cannot use caller course", async () => {
  const h = harness({record:lesson([version], {courseUnitId:""})});
  await assert.rejects(h.call(), {code:"failed-precondition"});
  assert.equal(h.signed(), 0);
});
test("caller course cannot override trusted course", async () => {
  const h = harness();
  await h.call({courseUnitId:"course-b"});
  assert.equal(h.checkedCourse(), "course-a");
});
test("legacy attachment and storage metadata fallback still work", async () => {
  const h = harness({record:lesson([], {blocks:[{type:"pdf", metadata:{filePath:path}}]})});
  assert.match((await h.call()).url, /^signed:/);
  const legacy = harness({record:lesson([]), objectMetadata:{lessonId:"lesson-a",courseUnitId:"course-a"}});
  assert.match((await legacy.call()).url, /^signed:/);
});
test("missing object and unauthenticated request do not issue URLs", async () => {
  const h = harness({exists:false});
  await assert.rejects(h.call(), {code:"not-found"});
  await assert.rejects(h.call({}, null), {code:"unauthenticated"});
  assert.equal(h.signed(), 0);
});
test("download failures and loading state are visible", async () => {
  const viewer = await readFile(new URL("../src/components/lesson/LessonViewer.tsx", import.meta.url), "utf8");
  assert.match(viewer, /Preparing download/);
  assert.match(viewer, /Preparing secure preview/);
  assert.match(viewer, /role="alert"[^>]*>\{downloadErrors\[item.id\]\}/);
});
