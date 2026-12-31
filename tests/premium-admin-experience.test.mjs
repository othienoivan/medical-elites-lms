import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = file => readFileSync(new URL("../" + file, import.meta.url), "utf8");
const dashboard = read("src/pages/AdminDashboard.tsx");
const layout = read("src/components/layout/AdminLayout.tsx");

test("Shared footer uses the international Medical Elites Platform brand", () => {
  const footer = read("src/components/layout/Footer.tsx");
  assert.match(footer, /<p>Medical Elites Platform<\/p>/);
  assert.doesNotMatch(footer, /Medical Elites Platform • Uganda/);
});
test("Institution dashboard reuses scoped services and never reads global platform metrics", () => {
  assert.doesNotMatch(dashboard, /usePlatformMetrics|getPlatformMetrics|getPlatformActivity/);
  for (const name of ["getStudents", "getAllProgrammes", "getAllCourseUnits"]) {
    assert.ok(dashboard.includes(name + "(scope)"));
  }
  assert.match(dashboard, /scope\?\.role === "admin"/);
  assert.match(dashboard, /scope\.institutionId && tenantId/);
  assert.match(dashboard, /result\.tenantId !== tenantId/);
  assert.match(dashboard, /key=\{JSON\.stringify\(\[scope\.uid, tenantId, scope\.institutionId\]\)\}/);
  assert.match(dashboard, /if \(cancelled\) return/);
});
test("Failed and pending reads do not masquerade as zero or cleared finance", () => {
  assert.match(dashboard, /Promise\.allSettled/);
  assert.match(dashboard, /result\.status === "fulfilled" \? result\.value : "unavailable"/);
  assert.match(dashboard, /Unavailable figures are not zero/);
  assert.doesNotMatch(dashboard, /All current invoices are financially cleared|SystemHealthWidget/);
  const status = read("src/pages/AdminSystemStatusPage.tsx");
  assert.match(status, /Browser connectivity does not confirm backend service availability/);
  assert.equal((status.match(/value: "Not checked"/g) || []).length, 3);
});
test("Admin navigation preserves tools and supports search and mobile shortcuts", () => {
  assert.match(layout, /aria-label="Search administrator navigation"/);
  assert.match(layout, /aria-label="Administrator mobile shortcuts"/);
  assert.match(layout, /aria-expanded=\{open\}/);
  for (const path of ["/admin/setup", "/admin/academic-years", "/admin/semesters", "/admin/departments", "/admin/programmes", "/admin/course-units", "/admin/modules", "/admin/curriculum-designer", "/admin/curriculum-import", "/tutor/students", "/admin/tutors", "/tutor/enrollments", "/tutor/timetable", "/tutor/attendance", "/tutor/assessments", "/admin/finance", "/donate", "/tutor/announcements", "/tutor/messages", "/admin/system-status", "/admin/settings", "/founder/diagnostics", "/platform"]) assert.ok(layout.includes(path), path);
  assert.match(read("public/sw.js"), /student-v2-tutor-v3-admin-v4/);
});
