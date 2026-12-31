import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { stripTypeScriptTypes } from 'node:module';
import * as grading from '../functions/src/quizIntegrity.ts';
import * as policy from '../functions/src/registrationPolicy.ts';
import * as sessions from '../functions/src/assessmentSessionPolicy.ts';
const {gradeQuiz,studentQuizProjection,studentQuestionProjection,enrollmentGrantsAccess}=grading;
const source=fs.readFileSync('functions/src/index.ts','utf8');
const rules=fs.readFileSync('firestore.rules','utf8');
const quiz={title:'Quiz',accessPassword:'secret',questions:[{id:'r1',questionId:'q1',marks:2,correctAnswer:'A',explanation:'secret'},{id:'r2',questionId:'q2',marks:3}],totalMarks:99};
const questions=new Map([['q1',{type:'mcq',correctAnswer:'A',options:[{id:'opt1',label:'A',text:'One',correct:true},{id:'opt2',label:'B',text:'Two'}]}],['q2',{type:'essay',correctAnswer:'model answer'}]]);
test('quiz and question projections omit embedded keys, passwords and nested option flags',()=>{
 const q=studentQuizProjection('quiz',quiz); const p=studentQuestionProjection('q1',questions.get('q1'));
 assert.equal(q.accessPassword,undefined); assert.equal(q.questions[0].correctAnswer,undefined); assert.equal(q.questions[0].explanation,undefined);
 assert.equal(p.correctAnswer,undefined); assert.equal(p.options[0].correct,undefined); assert.equal(p.options[0].text,'One');
});
test('server calculates marks independently of submitted marks, total and correctness',()=>{
 const result=gradeQuiz(quiz,questions,[{questionId:'q1',selectedOptionId:'B',marksAwarded:999,isCorrect:true},{questionId:'q2',textAnswer:'model answer',marksAwarded:999}]);
 assert.equal(result.score,0); assert.equal(result.totalMarks,5); assert.equal(result.percentage,0); assert.equal(result.hasSubjective,true);
 assert.equal(gradeQuiz(quiz,questions,[{questionId:'q1',selectedOptionId:'A'}]).score,2);
 assert.equal(gradeQuiz(quiz,questions,[{questionId:'q1',selectedOptionId:'One'}]).score,2);
});
test('unanswered responses and missing, duplicate, unrelated questions fail safely',()=>{
 assert.equal(gradeQuiz(quiz,questions,[]).score,0);
 assert.throws(()=>gradeQuiz(quiz,questions,[{questionId:'q1'},{questionId:'q1'}]));
 assert.throws(()=>gradeQuiz(quiz,questions,[{questionId:'other',selectedOptionId:'A'}]));
 assert.throws(()=>gradeQuiz(quiz,new Map(),[]));
 assert.throws(()=>gradeQuiz({...quiz,questions:[quiz.questions[0],quiz.questions[0]]},questions,[]));
});
test('pending/rejected/inactive enrollment status cannot override denial',()=>{
 for(const data of [{approvalStatus:'pending',status:'active'},{approvalStatus:'rejected',active:true},{status:'withdrawn',approvalStatus:'approved'},{status:'deferred',active:true},{status:'inactive',approvalStatus:'approved'}]) assert.equal(enrollmentGrantsAccess(data),false);
 assert.equal(enrollmentGrantsAccess({approvalStatus:'approved'}),true);
 assert.equal(enrollmentGrantsAccess({status:'active'}),true);
});
test('registration decisions cannot silently reopen rejection or approve pending claims',()=>{
 assert.equal(policy.registrationApproval(undefined,true,false),'pending');
 assert.equal(policy.registrationApproval(undefined,false,true),'pending');
 assert.equal(policy.registrationApproval('pending',false,false),'pending');
 assert.equal(policy.registrationApproval('pending',true,false,'approved'),'approved');
 assert.equal(policy.registrationApproval('rejected',false,false,'approved'),'rejected');
});
test('registration ownership and canonical fields are protected',()=>{
 assert.equal(policy.registrationOwner({createdByUid:'tutor',ownerRole:'tutor',tutorId:'another'},{role:'tutor'},'tutor'),null);
 assert.equal(policy.registrationOwner({createdByUid:'admin',ownerRole:'admin',institutionId:'other'},{role:'admin',institutionId:'school'},'admin'),null);
 assert.deepEqual(policy.registrationOwner({createdByUid:'tutor',ownerRole:'tutor',tutorId:'tutor',institutionId:'other'},{role:'tutor'},'tutor'),{tutorOwned:true,tutorId:'tutor'});
 assert.deepEqual(policy.preserveCanonical({ownerUserId:'original',institutionId:'school'}, {ownerUserId:'new',institutionId:'other',assignedTutorIds:['new']}),{ownerUserId:'original',institutionId:'school',assignedTutorIds:['new']});
});
const claimSource=stripTypeScriptTypes(source.slice(source.indexOf('async function processRegistrationLink('), source.indexOf('/**\n * Returns every learner'))).replace(/export const (\w+) =/g,'globalThis.$1 =');
class HttpsError extends Error {constructor(code,message){super(message);this.code=code;}}
function harness(overrides={}) {
 const rows=new Map(Object.entries({
  'users/student':{role:'student',isActive:true,institutionId:'original-school',fullName:'Learner',assignedCourseUnitIds:['old']},
  'students/student':{authUid:'student',ownerUserId:'original-tutor',createdByUid:'original-tutor',institutionId:'original-school',assignedCourseUnitIds:['old']},
  'users/tutor':{role:'tutor',isActive:true},'users/other':{role:'tutor',isActive:true},
  'registrationLinks/code':{createdByUid:'tutor',tutorId:'tutor',ownerRole:'tutor',status:'active',requiresApproval:true,registrationCount:0,courseUnitIds:['course'],institutionId:'class-school'},
  'courses/course':{ownerUserId:'tutor',institutionId:'class-school'},
  ...overrides
 }).filter(([,value])=>value!==null));
 const writes=[];
 const ref=path=>({path,id:path.split('/').at(-1)});
 const snap=path=>({id:ref(path).id,ref:ref(path),exists:rows.has(path),data:()=>rows.get(path),get:key=>rows.get(path)?.[key]});
 const db={collection:name=>({doc:id=>ref(name+'/'+id),where:(key,_op,value)=>({query:true,name,key,value})}),runTransaction:async fn=>{
   const pending=[]; const tx={get:async r=>{if(pending.length)throw Error('transaction read after write');return r.query?{docs:[...rows.keys()].filter(path=>path.startsWith(r.name+'/')&&rows.get(path)?.[r.key]===r.value).map(snap)}:snap(r.path)},set:(r,data)=>pending.push([r.path,data]),update:(r,data)=>pending.push([r.path,data])};
   const result=await fn(tx); for(const [path,data] of pending){rows.set(path,{...rows.get(path),...data});writes.push(path);}return result;
 }};
 const ctx=vm.createContext({db,HttpsError,onCall:(_,fn)=>fn,FieldValue:{serverTimestamp:()=>123,increment:n=>n,arrayUnion:(...items)=>items},financeText:(v,max)=>typeof v==='string'?v.trim().slice(0,max):'',consumeRateLimit:async()=>{},tutorOwnsLessonData:(data,uid)=>data.ownerUserId===uid||data.assignedTutorIds?.includes(uid),...policy});
 vm.runInContext(claimSource,ctx);
 return {rows,writes,claim:()=>ctx.claimRegistrationLinkTrusted({auth:{uid:'student'},data:{code:'code'}}),review:(uid,decision)=>ctx.reviewRegistrationLinkClaim({auth:{uid},data:{code:'code',studentUid:'student',decision}})};
}
test('pending claim creates only claim and registration counter; explicit owner approval grants access without moving institution',async()=>{
 const h=harness();
 assert.equal((await h.claim()).approvalStatus,'pending');
 assert.deepEqual(h.writes,['registrationLinkEnrollments/code_student','registrationLinks/code']);
 assert.equal(h.rows.get('users/student').assignedCourseUnitIds.length,1);
 await assert.rejects(h.review('other','approved'),{code:'permission-denied'});
 assert.equal((await h.review('tutor','approved')).approvalStatus,'approved');
 assert.equal(h.rows.get('students/student').ownerUserId,'original-tutor');
 assert.equal(h.rows.get('users/student').institutionId,'original-school');
 assert.equal(h.rows.get('enrollments/student_course').status,'active');
 assert.equal(h.rows.get('tenantMemberships/tutor_tutor_student').status,'active');
 const count=h.writes.length; await h.claim(); assert.equal(h.writes.length,count);
});
test('rejected claim cannot be reclaimed or create grants',async()=>{
 const h=harness();await h.claim();await h.review('tutor','rejected');
 await assert.rejects(h.claim(),{code:'permission-denied'});
 await assert.rejects(h.review('tutor','approved'),{code:'failed-precondition'});
 assert.equal(h.rows.has('enrollments/student_course'),false);
});
test('automatic claim rejects unowned course and enforces limit',async()=>{
 const h=harness({'courses/course':{ownerUserId:'other'}});
 await assert.rejects(h.claim(),{code:'permission-denied'});assert.equal(h.writes.length,0);
 const cap=harness({'registrationLinks/code':{createdByUid:'tutor',ownerRole:'tutor',tutorId:'tutor',status:'active',registrationCount:1,maximumRegistrations:1,courseUnitIds:['course']}});
 await assert.rejects(cap.claim(),{code:'resource-exhausted'});assert.equal(cap.writes.length,0);
});
test('raw quiz/question access is staff-only and registration claims are server-only',()=>{
 for(const name of ['questions','quizzes']){
  const start=rules.indexOf('match /'+name+'/');const block=rules.slice(start,rules.indexOf('allow create:',start));
  assert.match(block,/allow read: if isTutorOrAdmin\(\)/);assert.doesNotMatch(block,/hasRole\('student'\)/);
 }
 const start=rules.indexOf('match /registrationLinkEnrollments/');const block=rules.slice(start,rules.indexOf('match /auditLogs/',start));
 assert.match(block,/allow create, update, delete: if false/);
 assert.doesNotMatch(block,/allow create: if/);
});

test('question-bank scope requires shared owner or same explicit institution and course',()=>{
 const q={ownerUserId:'tutor',courseUnitId:'course',institutionId:'school',moduleId:'m'};
 assert.equal(grading.questionBelongsToQuiz({...q},q,'course'),true);
 assert.equal(grading.questionBelongsToQuiz({...q,ownerUserId:'other'},q,'course'),true);
 assert.equal(grading.questionBelongsToQuiz({...q,institutionId:'other'},q,'course'),false);
 assert.equal(grading.questionBelongsToQuiz({...q,courseUnitId:'other'},q,'course'),false);
 assert.equal(grading.questionBelongsToQuiz({ownerUserId:'unknown'},q,'course'),false);
});

const submitSource=stripTypeScriptTypes(source.slice(source.indexOf('export const submitQuizAttempt ='),source.indexOf('/** Return authoritative lesson'))).replace('export const submitQuizAttempt','globalThis.submitQuizAttempt');
function submitHarness({enrolled=true,requiresPassword=false,timed=false,deadline=Date.now()+60000}={}) {
 const rows=new Map(Object.entries({
  'users/student':{role:'student',fullName:'Learner',isActive:true},
  'quizzes/quiz':{status:'published',courseUnitId:'course',ownerUserId:'tutor',passMark:50,attemptsAllowed:1,requiresPassword,timeLimitMinutes:timed?1:0,accessPassword:'expected',questions:[{questionId:'q1',marks:2},{questionId:'q2',marks:3}]},
  'questions/q1':{ownerUserId:'tutor',courseUnitId:'course',type:'mcq',correctAnswer:'A'},
  'questions/q2':{ownerUserId:'tutor',courseUnitId:'course',type:'true-false',correctAnswer:'True'},
 }));
 if(timed) rows.set('assessmentSessions/session',{studentId:'student',quizId:'quiz',sessionId:'session-1',status:'active',startedAtMs:deadline-60000,deadlineMs:deadline,questionIds:['q1','q2'],answers:[{questionId:'q1',textAnswer:'A'}]});
 const writes=[];
 const ref=path=>({path,id:path.split('/').at(-1),get:async()=>snap(path)});
 const snap=path=>({id:ref(path).id,ref:ref(path),exists:rows.has(path),data:()=>rows.get(path),get:key=>rows.get(path)?.[key]});
 const query=(name,filters=[])=>({name,filters,where:(key,_op,value)=>query(name,[...filters,[key,value]])});
 const db={doc:ref,collection:name=>({doc:id=>ref(name+'/'+id),where:(key,_op,value)=>query(name,[[key,value]])}),runTransaction:async fn=>{
  const pending=[];const transaction={get:async r=>{if(pending.length)throw Error('read after write');return r.filters?{docs:[...rows.keys()].filter(path=>path.startsWith(r.name+'/')&&r.filters.every(([k,v])=>rows.get(path)?.[k]===v)).map(snap)}:snap(r.path)},set:(r,data)=>pending.push([r.path,data])};
  const result=await fn(transaction);for(const [path,data]of pending){rows.set(path,{...rows.get(path),...data});writes.push(path);}return result;
 }};
 const ctx=vm.createContext({db,HttpsError,onCall:(_,fn)=>fn,FieldValue:{serverTimestamp:()=>123,arrayUnion:(...items)=>items,delete:()=>null},randomUUID:()=>'attempt',asText:(v,max)=>typeof v==='string'?v.trim().slice(0,max):'',financeText:(v,max)=>typeof v==='string'?v.trim().slice(0,max):'',consumeRateLimit:async()=>{},finiteNumber:(v,fallback=0)=>Number.isFinite(Number(v))?Number(v):fallback,callableDate:()=>new Date(0),quizAttemptGrantRef:()=>ref('grants/quiz'),quizCourseId:async()=> 'course',learnerCourseIds:async()=>new Set(enrolled?['course']:[]),requireQuizOpen:(q,p)=>{if(q.requiresPassword&&p!==q.accessPassword)throw new HttpsError('permission-denied','Incorrect password');},assessmentSessionRef:()=>ref('assessmentSessions/session'),...sessions,...grading});
 vm.runInContext(submitSource,ctx);
 return {rows,writes,submit:data=>ctx.submitQuizAttempt({auth:{uid:'student',token:{}},data:{quizId:'quiz',...data}})};
}
test('submit handler ignores forged client score, persists authoritative marks and consumes one attempt',async()=>{
 const h=submitHarness();
 const result=await h.submit({score:999,totalMarks:999,percentage:100,passed:true,courseUnitId:'different-course',answers:[{questionId:'q1',selectedOptionId:'B',marksAwarded:2},{questionId:'q2',selectedOptionId:'False',marksAwarded:3}]});
 assert.equal(result.result.score,0);assert.equal(result.result.totalMarks,5);assert.equal(result.hasPassed,false);
 const saved=h.rows.get('quizAttempts/attempt');
 assert.equal(saved.courseUnitId,'course');assert.equal(saved.score,0);assert.equal(saved.passed,false);
 await assert.rejects(h.submit({answers:[]}),{code:'resource-exhausted'});
});
test('submit handler rejects unauthorized enrollment/password before writing attempts',async()=>{
 const denied=submitHarness({enrolled:false});
 await assert.rejects(denied.submit({answers:[]}),{code:'permission-denied'});assert.equal(denied.writes.length,0);
 const password=submitHarness({requiresPassword:true});
 await assert.rejects(password.submit({answers:[],accessPassword:'wrong'}),{code:'permission-denied'});assert.equal(password.writes.length,0);
});

test('timed submissions reject missing or forged session IDs and ignore answers received after deadline',async()=>{
 const h=submitHarness({timed:true,deadline:Date.now()-1000});
 await assert.rejects(h.submit({answers:[]}),{code:'failed-precondition'});
 await assert.rejects(h.submit({sessionId:'forged',answers:[]}),{code:'failed-precondition'});
 const result=await h.submit({sessionId:'session-1',startedAt:0,durationSeconds:99999,answers:[{questionId:'q2',textAnswer:'True'}]});
 assert.equal(result.result.score,2);
 assert.equal(h.rows.get('quizAttempts/attempt').durationSeconds,60);
 assert.equal(h.rows.get('quizAttempts/attempt').autoSubmitted,true);
 assert.equal(h.rows.get('assessmentSessions/session').status,'submitted');
 const count=h.writes.length;
 assert.equal((await h.submit({sessionId:'session-1',answers:[]})).attemptId,result.attemptId);
 assert.equal(h.writes.length,count);
});
test('timed session before deadline accepts live response while keeping authoritative duration',async()=>{
 const h=submitHarness({timed:true,deadline:Date.now()+50000});
 const result=await h.submit({sessionId:'session-1',answers:[{questionId:'q2',textAnswer:'True'}]});
 assert.equal(result.result.score,3);
 assert.equal(h.rows.get('quizAttempts/attempt').autoSubmitted,false);
 assert.ok(h.rows.get('quizAttempts/attempt').durationSeconds<60);
});
