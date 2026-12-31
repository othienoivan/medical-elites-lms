import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
const read = name => readFileSync(new URL("../" + name, import.meta.url), "utf8");
const { summarizeFulfilledOrders, metricValue } = await import("data:text/javascript;base64," + Buffer.from(stripTypeScriptTypes(read("src/branding/platformOverview.ts"))).toString("base64"));
test("fulfilled commerce values remain in their own currency; malformed values are excluded", () => {
  const result = summarizeFulfilledOrders([
    {status:"fulfilled",amount:{currency:"UGX",amount:5000}},
    {status:"fulfilled",amount:{currency:"UGX",amount:12000}},
    {status:"fulfilled",amount:{currency:"USD",amount:20}},
    {status:"pending",amount:{currency:"UGX",amount:100000}},
    {status:"refunded",amount:{currency:"UGX",amount:2000}},
    {status:"fulfilled",amount:{currency:"",amount:15}},
    {status:"fulfilled",amount:{currency:"USD",amount:NaN}},
    {status:"fulfilled",amount:{currency:"USD",amount:-2}},
    {status:"fulfilled",amount:{currency:"USD",amount:"2"}},
  ]);
  assert.deepEqual(result, {rows:[{currency:"UGX",amount:17000,orders:2},{currency:"USD",amount:20,orders:1}],excluded:4});
  assert.deepEqual(summarizeFulfilledOrders([]),{rows:[],excluded:0});
});
test("loading and unavailable metrics are not falsely shown as a numeric zero", () => {
  assert.equal(metricValue(undefined,true),"…");
  assert.equal(metricValue(undefined,false),"—");
  assert.equal(metricValue(NaN,false),"—");
  assert.equal(metricValue(0,false),"0");
  assert.equal(metricValue(42,false),"42");
});
test("founder pages enforce the existing identity gate before privileged children mount", () => {
  for (const file of ["FounderDashboardPage","FounderDiagnosticsPage"]) {
    const source = read("src/pages/"+file+".tsx");
    assert.match(source,/VITE_FOUNDER_EMAIL \|\| "admin@medicalelites.org"/);
    assert.match(source,/currentUser\.email\?\.toLowerCase\(\) !== founderEmail \|\| userProfile\?\.role !== "admin"/);
    assert.match(source,/unauthorized\?reason=founder/);
    assert.doesNotMatch(source,/usePlatformMetrics/);
  }
  const router = read("src/routes/AppRouter.tsx");
  assert.match(router,/path="\/platform" element=\{<PlatformAccessGate>/);
  assert.match(read("functions/src/index.ts"), /getPlatformOverviewSnapshot = onCall[^\n]+\n  await assertPlatformSuperAdmin\(request\)/);
});
test("overview loads trusted snapshot before existing bounded finance read and labels limitations", () => {
  const source = read("src/pages/platform/PlatformDashboardPage.tsx");
  assert.ok(source.indexOf("await getPlatformOverviewSnapshot()") < source.indexOf("await listCommerceOrders()"));
  assert.match(source,/if \(cancelled\) return/);
  assert.match(source,/latest 200 commerce records/);
  assert.match(source,/not net platform earnings/);
  assert.match(source,/summarizeFulfilledOrders\(orders\)/);
  assert.doesNotMatch(source,/grossCommerceRevenue/);
  assert.match(source,/data\?\.aiUsage && data\.aiUsage\.costedRequests > 0/);
  assert.match(source,/not provider invoices/);
  assert.match(source,/key=\{currentUser\?\.uid\}/);
});
test("platform navigation preserves operational routes and founder-only entry", () => {
  const source = read("src/components/platform/PlatformLayout.tsx");
  assert.match(source,/aria-label="Search platform navigation"/);
  assert.match(source,/aria-label="Platform mobile shortcuts"/);
  assert.match(source,/path !== "\/founder" \|\| isFounder/);
  for(const path of ["/platform/tenants","/platform/tutors","/platform/plans","/platform/licenses","/platform/marketplace","/platform/marketplace/intelligence","/platform/marketplace/operations","/platform/finance","/platform/finance/commerce","/platform/finance/revenue-sharing","/platform/finance/operations","/platform/feature-flags","/platform/usage","/platform/operations","/platform/audit","/platform/support","/platform/announcements","/platform/roadmap","/platform/branding","/platform/settings","/founder/diagnostics"]) assert.ok(source.includes(path),path);
});
test("diagnostics distinguish configuration and manual checks from verified service health", () => {
  const diagnostics = read("src/pages/FounderDiagnosticsPage.tsx");
  assert.match(diagnostics,/items are not automatically certified/);
  assert.match(diagnostics,/type="checkbox"/);
  assert.match(diagnostics,/checks.length \? statusSummary.healthy : "—"/);
  assert.match(diagnostics,/runCoreDiagnostics/);
  assert.match(diagnostics,/runMediDiagnostic/);
  assert.match(diagnostics,/exportReport/);
  assert.match(read("src/firebase/diagnostics.ts"),/file-level access has not been checked/);
  assert.match(read("src/firebase/diagnostics.ts"),/response.text\?\.trim\(\) === "MEDI_OK"/);
  assert.doesNotMatch(read("src/pages/platform/PlatformOperationsPage.tsx"),/status: "Operational"/);
  assert.match(read("public/sw.js"),/payment-choice-v6-founder-v7/);
});
