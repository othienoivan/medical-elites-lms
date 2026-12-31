import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const registrationLinks = fs.readFileSync("src/firebase/registrationLinks.ts", "utf8");
const registrationPage = fs.readFileSync("src/pages/RegistrationLinksPage.tsx", "utf8");
const functions = fs.readFileSync("functions/src/index.ts", "utf8");

test("tutor-created registration links retain tutor ownership and selected institution context", () => {
  assert.match(registrationLinks, /ownerRole: profile\.role/);
  assert.match(registrationLinks, /tutorId: profile\.role === "tutor" \? profile\.uid : input\.tutorId/);
  assert.match(registrationLinks, /institutionId: input\.institutionId \|\| \(profile\.role === "admin" \? profile\.institutionId : undefined\)/);
  assert.match(functions, /registrationOwner\(linkData, creator\.data/);
  assert.match(functions, /const studentPayload = preserveCanonical\(studentData/);
  assert.match(functions, /const userPayload = preserveCanonical\(userData/);
});

test("registration-link claims are processed by trusted backend", () => {
  assert.match(registrationLinks, /claimRegistrationLinkTrusted/);
  assert.match(functions, /export const claimRegistrationLinkTrusted/);
  assert.match(functions, /tenantMemberships/);
  assert.match(functions, /tutor_\$\{owningTutorId\}/);
});

test("tutors can trace learners without silently repairing or transferring ownership", () => {
  assert.match(registrationLinks, /getTutorRegistrationLinkStudents/);
  assert.match(registrationPage, /Registered learners/);
  assert.match(functions, /export const getTutorRegistrationLinkStudents/);
  const directory = functions.slice(functions.indexOf("export const getTutorRegistrationLinkStudents"), functions.indexOf("export const getPublishedModuleLessonsV2"));
  assert.match(directory, /Read only: a directory lookup/);
  assert.doesNotMatch(directory, /\.ref\.set\(|\.ref\.update\(|\b(?:batch|transaction)\.set\(|\.commit\(/);
  assert.match(functions, /where\("createdByUid", "==", uid\)/);
  assert.match(functions, /const link = linkByCode\.get\(code\);\s*if \(!link\) continue/);
});
