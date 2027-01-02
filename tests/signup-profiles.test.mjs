import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";

function load(file,modules){
  const src=readFileSync(file,"utf8");
  const js=ts.transpileModule(src,{fileName:file,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  const out={};
  new Function("exports","require",js)(out,key=>modules[key]??{});
  return out;
}

function profiles(exists=false){
  const writes=[];
  const {createUserProfile}=load("src/firebase/firestore.tsx",{"firebase/firestore":{
    doc:(_,c,id)=>c+"/"+id,serverTimestamp:()=>123,
    runTransaction:(_,fn)=>fn({get:async()=>({exists:()=>exists}),set:(ref,data)=>writes.push({ref,data})})
  }});
  return {createUserProfile,writes};
}
test('independent tutor and direct student profiles match deployed create policy',async()=>{
  for(const role of ["tutor","student"]){
    const {createUserProfile,writes}=profiles();
    await createUserProfile({uid:"u",role,requestedRole:role,fullName:"Example",email:"a@example.com",workspaceMode:role==="tutor"?"independent":undefined});
    const {data,ref}=writes[0];
    assert.equal(ref,"users/u");
    assert.equal(data.role,role);
    assert.equal(data.requestedRole,role);
    assert.equal(data.isActive,true);
    assert.equal(data.workspaceMode,role==="tutor"?"independent":undefined);
    assert.equal(data.institutionId,undefined);
  }
});
test('recovery refuses existing profiles, role mismatches, inactive placeholders and admins',async()=>{
  for(const input of [{role:"admin"},{role:"student",requestedRole:"tutor"},{role:"student",isActive:false},{role:"tutor",exists:true}]){
    const {createUserProfile,writes}=profiles(input.exists);
    await assert.rejects(createUserProfile({uid:"u",...input}));
    assert.equal(writes.length,0);
  }
});
test('missing and pending profiles never trigger student access or identity sync',()=>{
  let auth,observe,sync=0;
  const state=[];
  const {AuthProvider}=load("src/contexts/AuthContext.tsx",{
    react:{useEffect:fn=>fn(),useMemo:fn=>fn(),useState:value=>{const i=state.push(value)-1;return [value,x=>state[i]=x]}},
    "react/jsx-runtime":{jsx:()=>null},"./auth-context":{AuthContext:{}},
    "../config/firebase":{auth:{}},
    "firebase/auth":{onAuthStateChanged:(_,fn)=>{auth=fn}},
    "firebase/firestore":{doc:()=>null,onSnapshot:(_,options,fn)=>{observe=fn;return ()=>{}}},
    "../firebase/identitySync":{synchronizeStudentIdentity:async()=>{sync++}}
  });
  AuthProvider({});
  auth({uid:"u"});
  const emit=(role,pending=false)=>observe({metadata:{hasPendingWrites:pending},exists:()=>!!role,data:()=>({uid:"u",role})});
  emit(null);emit("student",true);
  assert.equal(state[1],null);
  emit("tutor");
  assert.equal(state[1].role,"tutor");
  assert.equal(sync,0);
  auth({uid:"u"});emit("student");emit("student");
  assert.equal(sync,1);
});
