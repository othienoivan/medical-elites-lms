import test from 'node:test';
import assert from 'node:assert/strict';
import { objectReference, classifyObject, inventory, validateAuditTarget } from '../scripts/audit-formal-examination-release.mjs';
import { stagingEnvironment, STAGING_PROJECT } from '../scripts/build-firebase-staging.mjs';
const project=STAGING_PROJECT, bucket=project+'.firebasestorage.app';
const path='tenants/school/uploads/tutor/examination-private/paper.pdf';
const url='https://firebasestorage.googleapis.com/v0/b/'+bucket+'/o/'+encodeURIComponent(path)+'?alt=media&token=SECRET-TOKEN';
const meta={metadata:{resourceType:'examination-paper',uploaderUid:'tutor',tenantId:'school'}};
test('audit binds default bucket to explicit project and refuses external or ambiguous paths',()=>{
  assert.throws(()=>validateAuditTarget(project,'medical-elites-lms.appspot.com'));
  assert.deepEqual(objectReference(path,url,bucket),{path,bearer:true});
  assert.deepEqual(objectReference('', 'private-storage:'+path,bucket),{path,bearer:false});
  assert.equal(objectReference(path,'https://external.example/file',bucket).issue,'unverified-url-or-bucket');
  assert.equal(objectReference(path,url.replace(bucket,'foreign.appspot.com'),bucket).issue,'unverified-url-or-bucket');
  assert.equal(objectReference(path+'x',url,bucket).issue,'path-url-mismatch');
  assert.equal(objectReference('../paper.pdf','',bucket).issue,'invalid-object-path');
});
test('audit recognizes private rule paths and detects legacy untagged and token-bearing objects',()=>{
  assert.deepEqual(classifyObject(path,meta,'examination-paper','tutor','school'),[]);
  const findings=classifyObject('users/foreign/uploads/documents/paper.pdf',{metadata:{firebaseStorageDownloadTokens:'SECRET-TOKEN'}},'examination-paper','tutor','school');
  for(const code of ['object-not-covered-by-private-rule','download-token-metadata-present','uploader-ownership-needs-review','tenant-metadata-needs-review','resource-type-needs-review']) assert.ok(findings.includes(code));
});
test('read-only audit flags shared objects, duplicates, invalid marks, public history and active sessions without printing tokens or raw identifiers',async()=>{
  const row={ownerUserId:'tutor',institutionId:'school',status:'published',totalMarks:50,uploadedExamFilePath:path,uploadedExamUrl:url};
  const data={examinations:[{id:'sensitive-exam-id',row},{id:'second',row}],contentShareLinks:[{id:'link',row:{contentType:'examination',resourceId:'sensitive-exam-id'}}],examinationSubmissions:[{id:'first',row:{examinationId:'sensitive-exam-id',studentId:'private-student-id',ownerUserId:'wrong',totalMarks:50,score:80}},{id:'second',row:{examinationId:'sensitive-exam-id',studentId:'private-student-id',ownerUserId:'tutor',totalMarks:50,score:40}}]};
  let metadataReads=0;
  const report=await inventory({project,bucket,rows:async function*(collection){yield* data[collection]},lookupMetadata:async()=>{metadataReads++;return {...meta,metadata:{...meta.metadata,firebaseStorageDownloadTokens:'SECRET-TOKEN'}}},activeCounts:async()=>({formalExaminationSessions:1,assessmentSessions:0})});
  assert.equal(metadataReads,1);assert.equal(report.complete,true);assert.equal(report.examinations,2);assert.equal(report.fileReferences,2);
  for(const code of ['stored-bearer-url','download-token-metadata-present','object-shared-by-examinations','public-campaign-history','submission-owner-mismatch','submission-score-needs-review','duplicate-submission']) assert.ok(report.issues[code],code);
  for(const secret of ['SECRET-TOKEN','sensitive-exam-id','private-student-id','paper.pdf']) assert.ok(!JSON.stringify(report).includes(secret));
  assert.equal(report.activeSessions.formalExaminationSessions,1);
});
test('audit fails closed on metadata access errors instead of declaring success',async()=>{
  await assert.rejects(inventory({project,bucket,rows:async function*(collection){if(collection==='examinations')yield {id:'x',row:{uploadedExamFilePath:path}}},lookupMetadata:async()=>{throw Error('unavailable')},activeCounts:async()=>({})}),/unavailable/);
});
test('staging env explicitly overrides production defaults and refuses missing or mismatched configuration',()=>{
  const values={VITE_FIREBASE_API_KEY:'synthetic-key',VITE_FIREBASE_AUTH_DOMAIN:project+'.firebaseapp.com',VITE_FIREBASE_PROJECT_ID:project,VITE_FIREBASE_STORAGE_BUCKET:bucket,VITE_FIREBASE_MESSAGING_SENDER_ID:'123',VITE_FIREBASE_APP_ID:'1:123:web:abc'};
  const env=stagingEnvironment(values);
  assert.equal(env.VITE_FIREBASE_PROJECT_ID,project);assert.equal(env.VITE_FOUNDER_EMAIL,'');assert.equal(env.VITE_ALLOW_PUBLIC_TUTOR_REGISTRATION,'false');
  for(const change of [{VITE_FIREBASE_PROJECT_ID:'medical-elites-lms'},{VITE_FIREBASE_STORAGE_BUCKET:'medical-elites-lms.appspot.com'},{VITE_FIREBASE_AUTH_DOMAIN:'medical-elites-lms.firebaseapp.com'},{VITE_FIREBASE_API_KEY:''},{VITE_FIREBASE_APP_ID:'1:99:web:abc'}]) assert.throws(()=>stagingEnvironment({...values,...change}));
});

test('staging Firebase configuration preserves production policies and targets separate hosting output',async()=>{
  const {readFile}=await import('node:fs/promises');
  const base=JSON.parse(await readFile(new URL('../firebase.json',import.meta.url)));
  const stage=JSON.parse(await readFile(new URL('../firebase.staging.json',import.meta.url)));
  assert.equal(stage.hosting.site,project);
  assert.equal(stage.hosting.public,'dist-staging');
  delete stage.hosting.site;stage.hosting.public=base.hosting.public;
  assert.deepEqual(stage,base);
});

test('reconciliation separates conflicting scope, missing scope and personal uploads', async () => {
  const {scopeEvidence} = await import('../scripts/audit-formal-examination-release.mjs');
  const personal='users/tutor/uploads/documents/paper.pdf';
  assert.equal(scopeEvidence(personal, {}, {tenant:'school'}),'personal-path-scoped-exam');
  assert.equal(scopeEvidence(personal, meta, {}),'personal-path-with-tenant-tag');
  assert.equal(scopeEvidence(path, meta, {}),'tenant-path-unscoped-exam');
  assert.equal(scopeEvidence(path, meta, {tenant:'other'}),'tenant-disagreement');
  assert.equal(scopeEvidence(path, meta, {tenant:'school'}),'tenant-match');
  assert.equal(scopeEvidence(path, {}, {tenant:'school'}),'missing-object-tenant');
  assert.equal(scopeEvidence(path, meta, {conflict:true}),'exam-fields-disagree');
  assert.equal(scopeEvidence(path, {metadata:{tenantId:'foreign'}}, {}),'path-tag-disagreement');
});

test('group legacy evidence without granting ownership or logging identities', async () => {
  const data = {
    examinations:[{id:'exam-private-id',row:{createdBy:'legacy@example.com',tenantId:'school',institutionId:'different',uploadedExamFilePath:path}}],
    contentShareLinks:[{row:{contentType:'examination',resourceId:'exam-private-id'}}],
    examinationSubmissions:['gone','gone','other',''].map((examinationId,i)=>({id:String(i),row:{examinationId,studentId:'private-student',totalMarks:1}})),
  };
  const report=await inventory({project,bucket,rows:async function*(c){yield* data[c]},lookupMetadata:async()=>meta,activeCounts:async()=>({})});
  assert.equal(report.issues['examination-owner-missing'],1);
  assert.equal(report.issues['examination-tenant-conflict'],1);
  assert.equal(report.review.ownerEvidence['legacy-creator-only'],1);
  assert.equal(report.review.orphanExamGroups,2);
  assert.deepEqual(report.review.orphanReasons,{'unmatched-id':3,'absent-id':1});
  assert.equal(report.review.publicFileReferences,1);
  for(const value of ['legacy@example.com','exam-private-id','private-student','gone',path]) assert(!JSON.stringify(report).includes(value));
});

test('read-only cross checks separate staff and course evidence and do not infer an exam tenant',async()=>{
  const calls=[];
  const report=await inventory({project,bucket,rows:async function*(collection){
    if(collection==='examinations') for(const id of ['one','two'])yield {id,row:{ownerUserId:'tutor',courseUnitId:'course-sensitive',uploadedExamFilePath:path}};
  },lookupRecord:async (collection,id)=>{
    calls.push([collection,id]);
    return collection==='users'?{tenantId:'school',role:'tutor',isActive:true}:{institutionId:'unrelated',ownerUserId:'other'};
  },lookupMetadata:async()=>meta,activeCounts:async()=>({})});
  assert.deepEqual(calls,[['users','tutor'],['courses','course-sensitive']]);
  assert.deepEqual(report.review.crossChecks,{ownerScope:{'matches-file':2},courseScope:{'differs-from-file':2},courseOwner:{different:2},account:{'active-staff':2}});
  assert.equal(report.issues['tenant-metadata-needs-review'],2);
  assert.equal(report.issues['file-scope-evidence-needs-review'],2);
  assert(!JSON.stringify(report).includes('course-sensitive'));
});

test('conservative plan counts overlapping holds once and preserves deleted-parent submissions',async()=>{
  const safe={status:'published',institutionId:'school',courseUnitId:'unit',ownerUserId:'tutor'};
  const data={
    examinations:[{id:'clean',row:safe},{id:'legacy',row:{...safe,institutionId:null,ownerUserId:null}},
      {id:'unscoped',row:{...safe,institutionId:null}},{id:'shared',row:{...safe,uploadedExamFilePath:path}},
      {id:'draft',row:{...safe,status:'draft',uploadedExamFilePath:path}}],
    contentShareLinks:[{row:{contentType:'examination',resourceId:'legacy',disabled:true}}],
    examinationSubmissions:[{id:'history',row:{examinationId:'deleted',studentId:'learner',score:45,totalMarks:50}}]
  };
  const before=structuredClone(data);
  const result=await inventory({project,bucket,rows:async function*(c){yield* data[c]},lookupMetadata:async()=>meta,activeCounts:async()=>({formalExaminationSessions:1})});
  assert.deepEqual(result.conservativePlan,{heldForReview:4,heldPublished:3,remainingUnchanged:1,submissionsPreserved:1,ownershipChanges:0,fileChanges:0,activeSessions:true});
  assert.deepEqual(data,before);
});

test('fileless unscoped exam blocks automatic migration even when the owner is known',async()=>{
  const result=await inventory({project,bucket,rows:async function*(c){
    if(c==='examinations') yield {id:'legacy',row:{ownerUserId:'tutor',courseUnitId:'unit',status:'published'}};
  },activeCounts:async()=>({formalExaminationSessions:0,assessmentSessions:0})});
  assert.equal(result.issues['institution-scope-unconfirmed'],1);
  assert.equal(result.conservativePlan.heldPublished,1);
});
