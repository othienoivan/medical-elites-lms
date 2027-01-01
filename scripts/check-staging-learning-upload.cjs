// Run from the repository root with staging-only credentials and Firebase web config.
const assert = require('node:assert/strict');
const load = require('node:module').createRequire(require.resolve('../functions/package.json'));
const {initializeApp} = require('firebase/app');
const {getAuth, createUserWithEmailAndPassword, deleteUser} = require('firebase/auth');
const {getStorage, ref, uploadBytes, deleteObject} = require('firebase/storage');
const {getFunctions, httpsCallable} = require('firebase/functions');
const projectId = 'medical-elites-lms-staging';
const config = JSON.parse(require('node:fs').readFileSync(process.argv[2],'utf8'));
assert.equal(config.projectId,projectId);
assert.equal(config.storageBucket,projectId+'.firebasestorage.app');
assert.equal(config.authDomain,projectId+'.firebaseapp.com');
assert.equal(String(config.messagingSenderId),'581202804524');
const db = load('firebase-admin/firestore').getFirestore(load('firebase-admin/app').initializeApp({projectId}));
const run = require('node:crypto').randomUUID();
async function check(personal) {
  const app=initializeApp(config,run+personal);
  const auth=getAuth(app);
  const {user}=await createUserWithEmailAndPassword(auth,run+personal+'@example.com',require('node:crypto').randomUUID()+'aA1!');
  const uid=user.uid, tenant=personal?'tutor_'+uid:'school_'+run;
  const storage=getStorage(app);
  storage.maxUploadRetryTime=20000;
  const folder=personal?'documents':'examination-private';
  const filePath=(personal?'users/'+uid+'/uploads':'tenants/'+tenant+'/uploads/'+uid)+'/'+folder+'/sample.txt';
  const target=ref(storage,filePath);
  const refs=[];
  const create=async (path,data)=>{const r=db.doc(path);await r.create(data);refs.push(r)};
  const usage=db.doc('tenantStorageUsage/'+tenant);
  const waitFor=async n=>{
    for(let i=0;i<45;i++){
      const snap=await usage.get();
      if(snap.get('usedBytes')===n && snap.get('reservedBytes')===0)return;
      await new Promise(resolve=>setTimeout(resolve,2000));
    }
    throw Error('Accounting timeout '+n);
  };
  let uploaded=false;
  try{
    await create('users/'+uid,{uid,role:'tutor',isActive:true,...(personal?{}:{tenantId:tenant})});
    await create('tenants/'+tenant,{planId:'tutor_free'});
    await create('tenantMemberships/'+tenant+'_'+uid,{status:'active',tenantId:tenant,uid});
    const reserve=httpsCallable(getFunctions(app),'reserveStorageUpload');
    const request={folder,filePath,fileName:'sample.txt',fileSize:4,contentType:'text/plain'};
    await assert.rejects(reserve({...request,fileSize:500*1024**2+1}),{code:'functions/resource-exhausted'});
    const {data}=await reserve(request);
    assert.equal(data.tenantId,tenant);
    refs.push(db.doc('storageReservations/'+data.reservationId));
    const upload=size=>uploadBytes(target,new Uint8Array(size),{contentType:'text/plain',customMetadata:{uploaderUid:uid,uploadFolder:folder,originalFileName:'sample.txt',storageReservationId:data.reservationId,...(personal?{}:{tenantId:tenant})}});
    await assert.rejects(upload(5),{code:'storage/unauthorized'});
    const result=await upload(4);
    uploaded=true;
    await waitFor(4);
    const key=(tenant+'_'+filePath+'_'+result.metadata.generation).replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,180);
    refs.push(db.doc('storageAssets/'+key));
    await deleteObject(target);
    uploaded=false;
    await waitFor(0);
    console.log('PASS',folder,'limit, mismatch, upload, finalize, delete');
  }finally{
    if(uploaded)await deleteObject(target);
    if(refs.length>=3)refs.push(usage);
    await Promise.all([...refs.map(r=>r.delete()),deleteUser(user)]);
  }
}
async function verifyAndRun(){
  for(const key of ['FIRESTORE_EMULATOR_HOST','FIREBASE_AUTH_EMULATOR_HOST','FIREBASE_STORAGE_EMULATOR_HOST','STORAGE_EMULATOR_HOST'])assert(!process.env[key]);
  const response=await fetch('https://'+projectId+'.web.app/__/firebase/init.json',{redirect:'error'});
  assert(response.ok);
  const registered=await response.json();
  for(const key of ['apiKey','authDomain','appId','storageBucket','projectId','messagingSenderId']){
    if(!registered[key]||registered[key]!==config[key])throw Error('Staging config mismatch '+key);
  }
  await check(true);
  await check(false);
}
verifyAndRun().then(()=>process.exit(0)).catch(e=>{console.error(e.code,e.message);process.exit(1)});
