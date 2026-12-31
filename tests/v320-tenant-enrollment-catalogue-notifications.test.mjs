import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(path, "utf8");

test("legacy tenant memberships are recovered through a trusted workspace resolver", async () => {
  const client = await read("src/firebase/tenants.ts");
  const functions = await read("functions/src/index.ts");
  assert.match(client, /resolveTenantWorkspaceTrusted/);
  assert.match(functions, /export const resolveTenantWorkspaceTrusted = onCall/);
  assert.match(functions, /tenantMemberships/);
});

test("tutor enrollment manager uses trusted enrollment course catalogue", async () => {
  const page = await read("src/pages/EnrollmentManagerPage.tsx");
  const service = await read("src/firebase/tutorEnrollmentCatalogue.ts");
  const functions = await read("functions/src/index.ts");
  assert.match(page, /getTutorEnrollmentCourseUnits/);
  assert.match(service, /getTutorEnrollmentCourseUnits/);
  assert.match(functions, /export const getTutorEnrollmentCourseUnits = onCall/);
});

test("public catalogue uses second generation server resolver", async () => {
  const client = await read("src/firebase/publicCourseCatalogue.ts");
  const functions = await read("functions/src/index.ts");
  assert.match(client, /getPublicCourseCatalogueSnapshotV2/);
  assert.match(functions, /export const getPublicCourseCatalogueSnapshotV2 = onCall/);
  assert.match(functions, /catalogueVersion: "v2"/);
});

test("publishing a lesson notifies active learners", async () => {
  const functions = await read("functions/src/index.ts");
  assert.match(functions, /notifyStudentsWhenLessonPublished = onDocumentWritten\([\s\S]*?document: "lessons\/\{recordId\}"[\s\S]*?kind: "lesson"/);
  const delivery = functions.slice(functions.indexOf('async function deliverAcademicPublication'), functions.indexOf('export const notifyStudentsWhenLessonPublished'));
  assert.match(delivery, /if \(!isPublished\) return/);
  assert.match(delivery, /collectSubscribedLearnerUids\(courseId, programmeId\)/);
  assert.match(delivery, /learnerAllowsInAppNotification\(uid, notificationType\)/);
  assert.match(delivery, /kind === "lesson" \? "academic" : "assessment"/);
  assert.match(delivery, /eventKey: `\$\{kind\}-published:\$\{recordId\}`/);
  assert.match(delivery, /if \(priorDelivery\.exists\) return/);
});
