import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const js = ts.transpileModule(readFileSync('functions/src/examOwnership.ts','utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
}).outputText;
const api = {};
// The frontend CI job only installs root dependencies.
const mocks = {
  'firebase-admin/app': {getApp:()=>({options:{storageBucket:'test-bucket'}})},
  'firebase-admin/firestore': {FieldValue:{serverTimestamp:()=>123}},
  'firebase-functions/v2/https': {
    onCall:(_,run)=>({run}),
    HttpsError:class extends Error {constructor(code,message){super(message);this.code=code}}
  }
};
new Function('exports','require',js)(api,name=>mocks[name]??require(name));

const file='tenants/school/uploads/tutor/examination-private/paper.pdf';
function fixture(){
  const rows={
    'users/tutor':{role:'tutor',isActive:true,institutionId:'school'},
    'users/other':{role:'tutor',isActive:true,institutionId:'school'},
    'examinations/e':{status:'published',ownerUserId:'tutor',courseUnitId:'c',title:'Paper',uploadedExamFilePath:file},
    'courses/c':{ownerUserId:'tutor',title:'Course'},
    'tenants/school':{name:'College',status:'active'}
  };
  const writes=[],versions={};
  const tx={
    get:async path=>({data:()=>rows[path],updateTime:rows[path]?{seconds:10,nanoseconds:versions[path]??0}:undefined}),
    create(path,data){assert.equal(rows[path],undefined);writes.push(path);rows[path]=data}
  };
  const handler=api.ownershipHandler({doc:path=>path,runTransaction:fn=>fn(tx)},async()=>{});
  const call=(action='preview',revision,uid='tutor')=>handler.run({
    auth:uid?{uid}:undefined,data:{action,revision,examinationId:'e',institutionId:'spoof',tutorUid:'other'}
  });
  return {call,rows,writes,versions};
}

test('ownership decisions are server-derived, pending, immutable and retry-safe',async()=>{
  const {call,rows,writes}=fixture();
  const preview=await call();
  assert.equal(preview.institution,'College');
  assert.equal(writes.length,0);
  await call('confirm',preview.revision);
  await call('confirm',preview.revision);
  assert.deepEqual(writes,['examinationOwnershipReviews/'+preview.revision]);
  const record=rows[writes[0]];
  assert.equal(record.proposedInstitutionId,'school');
  assert.equal(record.tutorUid,'tutor');
  assert.equal(record.status,'pending');
  assert.equal((await call()).decision,'confirm');
  await assert.rejects(call('dispute',preview.revision),{code:'already-exists'});
});
test('rejects anonymous, foreign, inactive, student, conflicting and legacy-only owners',async()=>{
  const {call,rows}=fixture();
  await assert.rejects(call('preview',null,''),{code:'unauthenticated'});
  await assert.rejects(call('preview',null,'other'),{code:'permission-denied'});
  const p=rows['users/tutor'],e=rows['examinations/e'];
  for(const patch of [{role:'student'},{isActive:false}]){
    rows['users/tutor']={...p,...patch};
    await assert.rejects(call(),{code:'permission-denied'});
  }
  rows['users/tutor']=p;
  for(const patch of [{createdByUid:'other'},{ownerUserId:null,createdBy:'tutor'}]){
    rows['examinations/e']={...e,...patch};
    await assert.rejects(call(),{code:'permission-denied'});
  }
});
test('changes to any source record invalidate the preview',async()=>{
  for(const path of ['users/tutor','examinations/e','courses/c','tenants/school']){
    const {call,versions,writes}=fixture();
    const preview=await call();
    versions[path]=1;
    await assert.rejects(call('confirm',preview.revision),{code:'aborted'});
    assert.equal(writes.length,0);
  }
});
test('inconsistent evidence permits only manual review without a proposed assignment',async()=>{
  for(const [path,patch] of [
    ['courses/c',{ownerUserId:'other'}],['courses/c',{tenantId:'foreign'}],
    ['users/tutor',{tenantId:'foreign'}],['tenants/school',{status:'suspended'}],
    ['examinations/e',{uploadedMarkingGuideFilePath:file.replace('school','foreign')}],
    ['examinations/e',{uploadedExamUrl:'private-storage:'+file+'-other'}],
    ['examinations/e',{uploadedExamUrl:'https://example.org/paper'}]
  ]){
    const {rows,call,writes}=fixture();
    Object.assign(rows[path],patch);
    const view=await call();
    assert.equal(view.canConfirm,false);
    await assert.rejects(call('confirm',view.revision),{code:'failed-precondition'});
    await call('dispute',view.revision);
    assert.equal(rows[writes[0]].proposedInstitutionId,null);
  }
});
test('legacy Firebase URL must match the configured bucket and is never returned',async()=>{
  const {rows,call}=fixture(),exam=rows['examinations/e'];
  delete exam.uploadedExamFilePath;
  exam.uploadedExamUrl='https://firebasestorage.googleapis.com/v0/b/test-bucket/o/'+encodeURIComponent(file)+'?token=secret';
  assert.equal((await call()).canConfirm,true);
  assert.ok(!JSON.stringify(await call()).includes('secret'));
  exam.uploadedExamUrl=exam.uploadedExamUrl.replace('test-bucket','foreign');
  assert.equal((await call()).canConfirm,false);
});
