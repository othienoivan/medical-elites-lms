import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import vm from "node:vm";
import { createHash } from "node:crypto";

const code = await readFile(new URL("../functions/src/studyTimePolicy.ts", import.meta.url), "utf8");
const policy = await import("data:text/javascript;base64," + Buffer.from(stripTypeScriptTypes(code)).toString("base64"));
const {creditStudyInterval: credit, completionSummary} = policy;
const now = 1_000_000;
test("bounded interval credits time and clips overlap or replay across tabs", () => {
  const first = credit(now-30_000, now, now, 0);
  assert.deepEqual(first, {milliseconds:30_000, end:now});
  assert.equal(credit(now-30_000, now, now, first.end).milliseconds, 0);
  assert.equal(credit(now-15_000, now+15_000, now+15_000, first.end).milliseconds, 15_000);
});
test("invalid, future, stale and oversized intervals do not credit", () => {
  for (const [start,end] of [[now-61_000,now], [now-200_000,now-150_000], [now,now+10_000], [now,now], ["10",20], [NaN,now]]) assert.equal(credit(start,end,now,0),null);
});
test("future clock tolerance never credits time after server time", () => {
  assert.equal(credit(now-1000,now+3000,now,0).milliseconds,1000);
});
test("completion uses distinct published lesson IDs, not duration or stale completions", () => {
  assert.deepEqual(completionSummary(["a","a","b"],new Set(["a","old"])),{totalLessons:2,completedLessons:1});
  assert.deepEqual(completionSummary([],new Set(["a"])),{totalLessons:0,completedLessons:0});
});

const source = (await readFile(new URL("../functions/src/learningAnalytics.ts", import.meta.url), "utf8")).replace(/^import .*;\r?\n/gm, "").replace(/export const (\w+) =/g, "globalThis.$1 =");
class HttpsError extends Error { constructor(code,message) { super(message);this.code=code; } }
function harness(overrides={}) {
  const data = new Map(Object.entries({
    "users/student":{role:"student",fullName:"Learner",institutionId:"school"},
    "users/tutor":{role:"tutor",institutionId:"school"},
    "users/other":{role:"tutor",institutionId:"other"},
    "courses/c":{title:"Course",ownerUserId:"tutor",institutionId:"school"},
    "modules/m":{title:"Module",courseUnitId:"c",published:true,institutionId:"school"},
    "modules/draft":{title:"Draft",courseUnitId:"c",published:false,institutionId:"school"},
    "lessons/l":{title:"Lesson",moduleId:"m",published:true,order:1,institutionId:"school"},
    "lessons/l2":{title:"Lesson 2",moduleId:"m",published:true,order:2,institutionId:"school"},
    "lessons/hidden":{title:"Hidden",moduleId:"m",published:false,order:3},
    "lessons/draft":{title:"Draft",moduleId:"draft",published:true,order:1},
    "enrollments/e":{studentAuthUid:"student",courseUnitIds:["c"],status:"active",completedLessons:["l"]},
    ...overrides
  }).filter(([,v])=>v!==null));
  const ref = path => ({path,id:path.split("/").at(-1),get:async()=>snap(path)});
  const snap = path => ({id:ref(path).id,ref:ref(path),exists:data.has(path),data:()=>data.get(path),get:k=>data.get(path)?.[k]});
  const db = {
    doc:ref,
    collection(name) {
      const rows=()=>[...data.keys()].filter(p=>p.startsWith(name+"/")).map(snap);
      return { doc:key=>ref(name+"/"+key), where:(key,op,value)=>{
        const docs=rows().filter(r=>op==="array-contains"?r.get(key)?.includes(value):r.get(key)===value);
        const result={docs,size:docs.length};
        return {get:async()=>result,limit:()=>({get:async()=>result})};
      }};
    },
    runTransaction:async fn=>fn({get:async r=>snap(r.path), set:(r,v,options)=>{
      const old=data.get(r.path)??{};
      data.set(r.path,{...(options?.merge?old:{}),...Object.fromEntries(Object.entries(v).map(([k,x])=>[k,x?.increment!==undefined?(old[k]??0)+x.increment:x]))});
    }})
  };
  const context=vm.createContext({createHash,getFirestore:()=>db,FieldValue:{increment:n=>({increment:n}),serverTimestamp:()=>null},onCall:(_,fn)=>fn,HttpsError,...policy});
  vm.runInContext(stripTypeScriptTypes(source),context);
  const call=(name,uid,payload)=>context[name]({auth:uid?{uid}:null,data:payload});
  const interval={lessonId:"l",startMs:Date.now()-30_000,endMs:Date.now()};
  return {call,interval,data};
}
test("student progress counts only published curriculum and own completions", async()=>{
  const h=harness();
  const {courses}=await h.call("getStudentCourseProgress","student",{courseUnitIds:["c"]});
  assert.equal(courses[0].totalLessons,2);
  assert.equal(courses[0].completedLessons,1);
});
test("time is credited once and tutor rollups match lesson/module/course",async()=>{
  const h=harness();
  const first=await h.call("recordLessonStudyTime","student",h.interval);
  assert.equal(first.creditedMs,30_000);
  assert.equal((await h.call("recordLessonStudyTime","student",h.interval)).creditedMs,0);
  const {students}=await h.call("getTutorLearningAnalytics","tutor",{courseUnitId:"c"});
  assert.equal(students.length,1);
  assert.equal(students[0].activeMs,30_000);
  assert.equal(students[0].modules[0].activeMs,30_000);
  assert.equal(students[0].modules[0].lessons[0].activeMs,30_000);
});
test("unauthenticated, withdrawn, unenrolled, unpublished, locked and other tutor denied",async()=>{
  const h=harness();
  await assert.rejects(h.call("recordLessonStudyTime",null,h.interval),{code:"unauthenticated"});
  await assert.rejects(h.call("recordLessonStudyTime","tutor",h.interval),{code:"permission-denied"});
  await assert.rejects(h.call("recordLessonStudyTime","student",{...h.interval,lessonId:"hidden"}),{code:"permission-denied"});
  await assert.rejects(h.call("recordLessonStudyTime","student",{...h.interval,lessonId:"draft"}),{code:"permission-denied"});
  await assert.rejects(h.call("getTutorLearningAnalytics","other",{courseUnitId:"c"}),{code:"permission-denied"});
  const locked=harness({"enrollments/e":{studentAuthUid:"student",courseUnitIds:["c"],status:"active",completedLessons:[]}});
  await assert.rejects(locked.call("recordLessonStudyTime","student",{...locked.interval,lessonId:"l2"}),{code:"permission-denied"});
  const withdrawn=harness({"enrollments/e":{studentAuthUid:"student",courseUnitIds:["c"],status:"withdrawn",active:true}});
  await assert.rejects(withdrawn.call("recordLessonStudyTime","student",withdrawn.interval),{code:"permission-denied"});
  const none=harness({"enrollments/e":null});
  await assert.rejects(none.call("recordLessonStudyTime","student",none.interval),{code:"permission-denied"});
  assert.equal((await none.call("getStudentCourseProgress","student",{courseUnitIds:["c"]})).courses[0].unavailable,true);
});
test("institution mismatch and forged alias do not disclose another course",async()=>{
  const h=harness({"users/tutor":{role:"tutor",institutionId:"other"}});
  await assert.rejects(h.call("getTutorLearningAnalytics","tutor",{courseUnitId:"c"}),{code:"permission-denied"});
  const alias=harness({"courses/c":{ownerUserId:"tutor",aliases:["other-c"],institutionId:"school"},"courses/other-c":{ownerUserId:"other",institutionId:"other"},"modules/m":{courseUnitId:"other-c",published:true,institutionId:"other"}});
  assert.equal((await alias.call("getStudentCourseProgress","student",{courseUnitIds:["c"]})).courses[0].totalLessons,0);
  await assert.rejects(alias.call("recordLessonStudyTime","student",alias.interval),{code:"permission-denied"});
});
test("new storage collections retain default deny",async()=>{
  const rules=await readFile(new URL("../firestore.rules",import.meta.url),"utf8");
  assert.doesNotMatch(rules,/match \/student(?:StudyCursors|LessonStudy)\//);
  assert.match(rules,/match \/\{document=\*\*\} \{\s*allow read, write: if false/);
});
test("active sample policy excludes hidden, idle and suspended tabs but permits visible playing media", async()=>{
  const source=await readFile(new URL("../src/hooks/studyActivityPolicy.ts",import.meta.url),"utf8");
  const {isActiveStudySample:active}=await import("data:text/javascript;base64,"+Buffer.from(stripTypeScriptTypes(source)).toString("base64"));
  assert.equal(active(true,false,1_000,5_000),true);
  assert.equal(active(false,true,1_000,5_000),false);
  assert.equal(active(true,false,121_000,5_000),false);
  assert.equal(active(true,true,121_000,5_000),true);
  assert.equal(active(true,true,0,60_000),false);
});
test("analytics callable rate limit bounds repeat requests",async()=>{
  const h=harness();
  for (let i=0;i<6;i++) await h.call("getTutorLearningAnalytics","tutor",{courseUnitId:"c"});
  await assert.rejects(h.call("getTutorLearningAnalytics","tutor",{courseUnitId:"c"}),{code:"resource-exhausted"});
});
