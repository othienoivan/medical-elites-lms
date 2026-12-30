import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import vm from "node:vm";
import test from "node:test";
import assert from "node:assert/strict";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
const policy = await import("data:text/javascript;base64," + Buffer.from(stripTypeScriptTypes(await read("functions/src/marketplacePublicationPolicy.ts"))).toString("base64"));
const { marketplacePublicationTransition: transition, matchesMarketplaceCourseOwner } = policy;

test("seller directly publishes drafts and previously submitted listings", () => {
  for (const state of ["draft", "submitted", "review", "published"]) assert.equal(transition("tutor", "", true, state, "publish", false), "published");
  assert.equal(transition("tutor", "", true, "published", "unpublish", false), "draft");
});
test("only authorized platform admin can restore an administratively removed listing", () => {
  for (const state of ["hidden", "rejected", "archived"]) {
    assert.equal(transition("tutor", "", true, state, "publish", false), null);
    assert.equal(transition("admin", "platform_admin", false, state, "republish", true), "published");
  }
  assert.equal(transition("tutor", "", true, "draft", "publish", true), null);
  assert.equal(transition("admin", "super_admin", false, "published", "unpublish", false), "hidden");
  for (const role of ["platform_support", "platform_finance", ""]) assert.equal(transition("admin", role, false, "hidden", "republish", true), null);
  assert.equal(transition("student", "", true, "draft", "publish", false), null);
  assert.equal(transition("tutor", "", false, "draft", "publish", false), null);
  assert.equal(transition("admin", "platform_admin", false, "draft", "republish", false), null);
});
test("linked course requires seller ownership or assignment and matching explicit scope", () => {
  assert.ok(matchesMarketplaceCourseOwner({ ownerUserId:"t", institutionId:"i" }, "t", {institutionId:"i"}));
  assert.ok(matchesMarketplaceCourseOwner({ assignedTutorIds:["t"] }, "t", {}));
  assert.equal(matchesMarketplaceCourseOwner({ ownerUserId:"t", institutionId:"i" }, "t", {institutionId:"other"}), false);
  assert.equal(matchesMarketplaceCourseOwner({ ownerUserId:"other" }, "t", {}), false);
});

const index = await read("functions/src/index.ts");
const start = index.indexOf("export const setMarketplaceProductPublication =");
const end = index.indexOf("type LiveClassInput", start);
const source = stripTypeScriptTypes(index.slice(start,end)).replace("export const setMarketplaceProductPublication", "globalThis.call");
class HttpsError extends Error { constructor(code,message){ super(message); this.code=code; }}
function harness(overrides={}, ready=true, changed=false) {
  const rows = new Map(Object.entries({
    "users/tutor": {role:"tutor",isActive:true},
    "users/admin": {role:"admin",platformRole:"super_admin",isActive:true},
    "users/other": {role:"tutor",isActive:true},
    "marketplaceProducts/p": {sellerId:"tutor",status:"draft",type:"course_unit",title:"Anatomy",description:"Notes and lessons",price:{amount:10000,currency:"UGX"},courseUnitId:"c",linkedResourceIds:["c"],institutionId:"school"},
    "courses/c": {ownerUserId:"tutor",institutionId:"school",published:false},
    ...overrides,
  }).filter(([,value]) => value!==null));
  const writes=[];
  const updateTime={isEqual:other=>other===updateTime};
  const ref=path=>({path,id:path.split("/").at(-1),get:async()=>snap(path)});
  const snap=path=>({id:ref(path).id,ref:ref(path),exists:rows.has(path),updateTime,data:()=>rows.get(path),get:k=>rows.get(path)?.[k]});
  const db={
    collection:name=>({doc:(id="audit")=>ref(name+"/"+id),where:(key,_op,value)=>{
      const q={docs:[...rows.keys()].filter(p=>p.startsWith(name+"/")&&rows.get(p)?.[key]===value).map(snap)};
      return {query:q,limit:()=>({get:async()=>q})};
    }}),
    runTransaction:async fn=>fn({get:async r=>r.query?r.query:changed&&r.path==="marketplaceProducts/p"?{...snap(r.path),updateTime:{isEqual:()=>false}}:snap(r.path),set:(r,data,opt)=>writes.push({path:r.path,data,opt})})
  };
  const context=vm.createContext({db,HttpsError,onCall:(_,handler)=>handler,FieldValue:{serverTimestamp:()=>123},financeText:(v,max)=>typeof v==="string"?v.trim().slice(0,max):"",...policy,
    resolveMarketplaceCourseReadiness:async p=>({eligible:ready,courseUnitId:p.courseUnitId,course:{},courseRef:ref("courses/"+p.courseUnitId),reason:"Missing published lessons."})});
  vm.runInContext(source,context);
  return {writes,call:(uid,action,reason)=>context.call({auth:uid?{uid}:null,data:{productId:"p",action,reason}})};
}

test("direct course publication updates the listing and linked course atomically and audits the actor", async () => {
  const h=harness();
  assert.equal((await h.call("tutor","publish")).status,"published");
  assert.equal(h.writes.length,3);
  assert.equal(h.writes[0].data.published,true);
  assert.equal(h.writes[1].path,"courses/c");
  assert.equal(h.writes[1].data.published,true);
  assert.equal(h.writes[2].data.decisionSource,"seller_publication");
});
test("direct non-course resource publication needs no human approval or linked course", async () => {
  const h=harness({"marketplaceProducts/p":{sellerId:"tutor",status:"draft",type:"document",title:"Notes",description:"Revision notes",price:{amount:0,currency:"UGX"},linkedResourceIds:[]}});
  assert.equal((await h.call("tutor","publish")).status,"published");
  assert.equal(h.writes.length,2);
});
test("unpublish locks listing, clears legacy published flag, leaves academic course and entitlements untouched",async()=>{
  const existing=harness({"marketplaceProducts/p":{sellerId:"tutor",status:"published",published:true,type:"course_unit",courseUnitId:"c"}});
  await assert.rejects(existing.call("admin","unpublish"),{code:"invalid-argument"});
  assert.equal((await existing.call("admin","unpublish","Quality concern")).status,"hidden");
  assert.equal(existing.writes[0].data.published,false);
  assert.equal(existing.writes[0].data.moderation.locked,true);
  assert.equal(existing.writes.length,2);
  assert.equal(existing.writes[1].data.decisionSource,"admin_moderation");
});
test("only administrator restores a locked listing with valid content", async()=>{
  const h=harness({"marketplaceProducts/p":{sellerId:"tutor",status:"hidden",moderation:{locked:true},type:"course_unit",title:"Anatomy",description:"Notes",price:{amount:100,currency:"UGX"},courseUnitId:"c",linkedResourceIds:["c"]}});
  await assert.rejects(h.call("tutor","publish"),{code:"permission-denied"});
  assert.equal((await h.call("admin","republish")).status,"published");
  assert.equal(h.writes[0].data.moderation.locked,false);
});
test("wrong owner, bad readiness, unauthorized linked course and changed product make no writes", async()=>{
  for (const [h,uid,action,code] of [
    [harness(),null,"publish","unauthenticated"],
    [harness(),"other","publish","permission-denied"],
    [harness({},false),"tutor","publish","failed-precondition"],
    [harness({"courses/c":{ownerUserId:"other"}}),"tutor","publish","permission-denied"],
    [harness({},true,true),"tutor","publish","aborted"],
  ]) {await assert.rejects(h.call(uid,action),{code});assert.equal(h.writes.length,0)}
});
test("rules block direct status, ownership, moderation and published linked-resource changes", async()=>{
  for (const path of ["firestore.rules","src/firebase/firestore.rules"]) {
    const rules=await read(path);
    const block=rules.slice(rules.indexOf("match /marketplaceProducts/"),rules.indexOf("match /sellerProfiles/"));
    assert.match(block,/request.resource.data.status == resource.data.status/);
    assert.match(block,/!request.resource.data.keys\(\).hasAny\(\['moderation', 'approval', 'unpublishedAt'\]\)/);
    assert.match(block,/affectedKeys\(\).hasOnly\(/);
    assert.match(block,/resource.data.status != 'published'/);
    assert.match(block,/'type', 'courseUnitId', 'linkedResourceIds'/);
  }
});
test("old review endpoints cannot bypass moderation and hidden products cannot use legacy checkout flag",()=>{
  const legacy=index.slice(index.indexOf("export const reviewMarketplaceCourseUnitForApproval"),start);
  assert.doesNotMatch(legacy,/\.set\(|\.update\(/);
  assert.match(legacy,/Marketplace approval is no longer required/);
  assert.match(index,/productStatus !== "published" && \(isMarketplaceListing \|\| snap.get\("published"\) !== true\)/);
});

test("a tutor cannot evade a course takedown using a second listing", async()=>{
  const h=harness({"marketplaceProducts/old":{sellerId:"tutor",type:"course_unit",status:"hidden",moderation:{locked:true},courseUnitId:"c"}});
  await assert.rejects(h.call("tutor","publish"),{code:"permission-denied"});
  assert.equal(h.writes.length,0);
});
