// Live staging-only synthetic test. Never run against production. Creates then deletes five test accounts and only their fixture records.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {randomUUID,randomBytes,createHash} from "node:crypto";
import {stagingClient} from "./examination-staging-client.mjs";
const {projectId:project,apiKey:key}=stagingClient(process.argv.slice(2)), run="smoke_"+randomUUID().replaceAll("-","");
const admin=execFileSync("gcloud",["auth","print-access-token","--project",project],{encoding:"utf8",stdio:["ignore","pipe","ignore"]}).trim();
const root="https://firestore.googleapis.com/v1/projects/"+project+"/databases/(default)/documents";
const accounts=[], docs=new Set(); let passed=0, failures=0, code=0;
function ok(label){passed++;console.log("PASS",label)}
function val(v){if(v instanceof Date)return {timestampValue:v.toISOString()};if(typeof v==="string")return {stringValue:v};if(typeof v==="boolean")return {booleanValue:v};if(typeof v==="number")return {integerValue:String(v)};if(Array.isArray(v))return {arrayValue:{values:v.map(val)}};throw Error("fixture type")}
async function req(url,method="GET",data,token){const r=await fetch(url,{method,headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},...(data===undefined?{}:{body:JSON.stringify(data)})});return {status:r.status,body:await r.json().catch(()=>({}))}}
function check(r,expected,label){assert.equal(r.status,expected,label);ok(label);return r.body}
async function user(role,school,extra={}){const email=run+"_"+accounts.length+"@example.com",password=randomBytes(24).toString("base64url")+"!aA1";
 const r=await req("https://identitytoolkit.googleapis.com/v1/accounts:signUp?key="+key,"POST",{email,password,returnSecureToken:true});
 if(r.status!==200)throw Error("test signup: "+r.status+" "+(r.body.error?.message||"unknown"));
 const u={uid:r.body.localId,token:r.body.idToken};accounts.push(u);
 await create("users/"+u.uid,{role,isActive:true,fullName:"Synthetic "+role,institutionId:school,...extra});return u}
async function create(path,row){const r=await req(root+"/"+path+"?currentDocument.exists=false","PATCH",{fields:Object.fromEntries(Object.entries(row).map(([k,v])=>[k,val(v)]))},admin);if(r.status!==200)throw Error("seed failed: "+path.split("/")[0]+" "+r.status+" "+(r.body.error?.status||""));docs.add(path)}
async function call(u,f,data){return req("https://us-central1-"+project+".cloudfunctions.net/"+f,"POST",{data},u?.token)}
async function allowed(u,f,d,label){const r=await call(u,f,d);return check(r,200,label).result}
async function denied(u,f,d,label,status=403){check(await call(u,f,d),status,label)}
async function direct(u,path,expected,label){check(await req(root+"/"+path,"GET",undefined,u?.token),expected,label)}
const school=run+"_a", foreignSchool=run+"_b", course=run+"_course", exam=run+"_exam", expiry=run+"_expiry";
function sessionPath(u,id){return "formalExaminationSessions/"+createHash("sha256").update(JSON.stringify([u.uid,id])).digest("hex")}
function expectDoc(path){docs.add(path)}
try {
 const tutor=await user("tutor",school), learner=await user("student",school), pending=await user("student",school,{assignedCourseUnitIds:[course]}), outsider=await user("student",foreignSchool), wrongTutor=await user("tutor",foreignSchool);
 await create("courses/"+course,{institutionId:school,ownerUserId:tutor.uid,title:"Synthetic course"});
 await create("enrollments/"+run+"_enroll",{userId:learner.uid,courseUnitId:course,institutionId:school,status:"active"});
 await create("registrationLinkEnrollments/"+run+"_pending",{studentAuthUid:pending.uid,courseUnitIds:[course],institutionId:school,approvalStatus:"pending"});
 const examDoc={status:"published",title:"Synthetic examination",courseUnitId:course,courseUnitTitle:"Synthetic course",institutionId:school,ownerUserId:tutor.uid,createdByUid:tutor.uid,createdBy:tutor.uid,assignedTutorIds:[tutor.uid],durationMinutes:5,totalMarks:1,opensAt:new Date(Date.now()-60000),closesAt:new Date(Date.now()+600000),uploadedExamExtractedText:"SECTION A: MULTIPLE CHOICE QUESTIONS\n1. Synthetic test: which number is one?\na) One\nb) Two\nc) Three\nd) Four",markingGuide:"SYNTHETIC_GUIDE_SENTINEL"};
 await create("tenants/"+school,{name:"Synthetic institution",status:"active",type:"institution",ownerUserId:tutor.uid});
 const reviewId=run+"_ownership", reviewFn="reviewExaminationOwnership";
 await create("examinations/"+reviewId,{status:"published",title:"Synthetic ownership",ownerUserId:tutor.uid,courseUnitId:course});
 const preview={examinationId:reviewId,action:"preview"};
 await denied(learner,reviewFn,preview,"learner ownership preview denied");
 await denied(wrongTutor,reviewFn,preview,"other tutor ownership preview denied");
 const proposal=await allowed(tutor,reviewFn,preview,"owner previews institution");
 assert.equal(proposal.institution,"Synthetic institution");
 assert.equal(proposal.canConfirm,true);
 assert.match(proposal.revision,/^[a-f0-9]{64}$/);
 const confirm={examinationId:reviewId,action:"confirm",revision:proposal.revision};
 const reviewPath="examinationOwnershipReviews/"+proposal.revision;
 expectDoc(reviewPath);
 await allowed(tutor,reviewFn,confirm,"record pending declaration");
 await allowed(tutor,reviewFn,confirm,"retry pending declaration");
 await direct(tutor,reviewPath,403,"direct declaration access denied");
 const declaration=check(await req(root+"/"+reviewPath,"GET",undefined,admin),200,"declaration stored");
 assert.equal(declaration.fields.status.stringValue,"pending");
 assert.equal(declaration.fields.proposedInstitutionId.stringValue,school);
 const unchanged=check(await req(root+"/examinations/"+reviewId,"GET",undefined,admin),200,"source exam retained");
 assert(!unchanged.fields.institutionId && !unchanged.fields.tenantId);
 await create("examinations/"+exam,examDoc);
 await create("examinations/"+expiry,{...examDoc,durationMinutes:1,title:"Synthetic expiry examination"});
 const catalogue=await allowed(learner,"getStudentExaminationCatalogue",{},"enrolled learner catalogue");assert(catalogue.examinations.some(e=>e.id===exam));assert(!JSON.stringify(catalogue).includes("SYNTHETIC_GUIDE_SENTINEL"));ok("catalogue contains expected exam and excludes guide");
 for(const [u,label] of [[pending,"pending registration"],[outsider,"foreign non-enrolled learner"]]){const c=await allowed(u,"getStudentExaminationCatalogue",{},label+" catalogue");assert(!c.examinations.some(e=>e.id===exam));await denied(u,"startFormalExamination",{examinationId:exam},label+" start denied")}
 await direct(learner,"examinations/"+exam,403,"student raw paper read denied");await direct(tutor,"examinations/"+exam,200,"owner tutor raw paper read permitted");await direct(wrongTutor,"examinations/"+exam,403,"foreign tutor raw paper read denied");
 const s=await allowed(learner,"startFormalExamination",{examinationId:exam},"start session");expectDoc(sessionPath(learner,exam));expectDoc("examinationDeliveryModes/"+exam);
 assert.equal(s.questions.length,1);assert(s.deadlineMs>s.serverNowMs);assert(!JSON.stringify(s).includes("SYNTHETIC_GUIDE_SENTINEL"));ok("question projection and server deadline");
 const resumed=await allowed(learner,"startFormalExamination",{examinationId:exam},"resume session");assert.equal(resumed.sessionId,s.sessionId);assert.equal(resumed.deadlineMs,s.deadlineMs);ok("resume preserves timer and session");
 await direct(learner,sessionPath(learner,exam),403,"student raw session read denied");
 const answers={[s.questions[0].answerKey]:"A"};
 await denied(learner,"saveFormalExaminationAnswers",{examinationId:exam,sessionId:s.sessionId,answers:{foreign_question:"A"}},"unknown answer key rejected",400);
 await allowed(learner,"saveFormalExaminationAnswers",{examinationId:exam,sessionId:s.sessionId,answers},"save valid answers");
 const sub=await allowed(learner,"submitFormalExamination",{examinationId:exam,sessionId:s.sessionId,answers},"submit examination");const id=sub.submission.id;expectDoc("examinationSubmissions/"+id);expectDoc("examinationMarkingReviews/"+id);
 assert.equal(sub.submission.released,false);assert(!Object.hasOwn(sub.submission,"score"));ok("unreleased score withheld");
 const again=await allowed(learner,"submitFormalExamination",{examinationId:exam,sessionId:s.sessionId,answers},"duplicate submit idempotent");assert.equal(again.submission.id,id);
 await direct(learner,"examinationSubmissions/"+id,403,"student raw submission read denied");
 await denied(wrongTutor,"reviewFormalExamination",{submissionId:id,action:"mark",score:1},"foreign tutor marking denied");
 await allowed(tutor,"reviewFormalExamination",{submissionId:id,action:"mark",score:1,feedback:"Synthetic feedback"},"owner marks");
 const before=await allowed(learner,"getStudentFormalExaminationResults",{},"student results before release");assert(!Object.hasOwn(before.submissions.find(row=>row.id===id),"score"));ok("mark withheld until release");
 await allowed(tutor,"reviewFormalExamination",{submissionId:id,action:"release"},"owner releases");
 const after=await allowed(learner,"getStudentFormalExaminationResults",{},"student results after release");assert.equal(after.submissions.find(row=>row.id===id).score,1);ok("released score visible");
 const e=await allowed(learner,"startFormalExamination",{examinationId:expiry},"start one-minute expiry session");expectDoc(sessionPath(learner,expiry));expectDoc("examinationDeliveryModes/"+expiry);const eid=expiry+"_"+learner.uid;expectDoc("examinationSubmissions/"+eid);
 await allowed(learner,"saveFormalExaminationAnswers",{examinationId:expiry,sessionId:e.sessionId,answers:{[e.questions[0].answerKey]:"A"}},"save expiry session");
 console.log("WAITING_FOR_REAL_SCHEDULER");
 let archived;const stop=Date.now()+155000;
 while(Date.now()<stop){await new Promise(r=>setTimeout(r,10000));const res=await req(root+"/examinationSubmissions/"+eid,"GET",undefined,admin);if(res.status===200){archived=res.body.fields;break}}
 assert(archived,"scheduled expiry did not create submission");assert.equal(archived.integrityEvent.stringValue,"deadline");assert.equal(archived.integrityEventSource.stringValue,"server");
 assert.equal(archived.answersJson?.mapValue?.fields?.[e.questions[0].answerKey]?.stringValue,"A","scheduler lost the saved answer");
 ok("real scheduler auto-submits saved answers after expiry");
 await denied(learner,"saveFormalExaminationAnswers",{examinationId:expiry,sessionId:e.sessionId,answers:{[e.questions[0].answerKey]:"B"}},"expired answer save rejected",400);
} catch(e){code=1;console.log("TEST_FAILED",e.message)} finally {
 for(const u of accounts){try{const res=await req(root+":runQuery","POST",{structuredQuery:{from:[{collectionId:"functionRateLimits"}],where:{fieldFilter:{field:{fieldPath:"uid"},op:"EQUAL",value:{stringValue:u.uid}}}}},admin);if(res.status===200&&Array.isArray(res.body)){for(const item of res.body)if(item.document?.name)docs.add(item.document.name.split("/documents/")[1])}else failures++}catch{failures++}}
 for(const path of [...docs].reverse()){try{const r=await req(root+"/"+path,"DELETE",undefined,admin);if(![200,404].includes(r.status))failures++}catch{failures++}}
 for(const u of accounts){try{const r=await req("https://identitytoolkit.googleapis.com/v1/accounts:delete?key="+key,"POST",{idToken:u.token});if(r.status!==200)failures++}catch{failures++}}
 console.log("STAGING_SMOKE_SUMMARY passed="+passed+" fixtureAccounts="+accounts.length+" cleanupFailures="+failures+" testExit="+code);
 if(failures)code=1;
 process.exitCode=code;
}
