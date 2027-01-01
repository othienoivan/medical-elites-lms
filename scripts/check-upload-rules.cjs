const assert = require("node:assert/strict");
const {initializeTestEnvironment,assertFails} = require("@firebase/rules-unit-testing");
const {uploadBytes,ref} = require("firebase/storage");
const {setDoc,doc} = require("firebase/firestore");
const projectId = "demo-me-quota";
for(const host of [process.env.FIRESTORE_EMULATOR_HOST,process.env.FIREBASE_STORAGE_EMULATOR_HOST]) {
  assert.match(host||"",/^127\.0\.0\.1:\d+$/);
}
async function run(){
  const env = await initializeTestEnvironment({projectId});
  try {
    for (const personal of [true,false]) {
      const uid = personal?"independent":"member";
      const tenantId = personal?"tutor_"+uid:"school";
      const path = (personal?"users/"+uid:"tenants/school/uploads/"+uid)+(personal?"/uploads":"")+"/pdfs/a.pdf";
      const id = require("node:crypto").randomUUID();
      const seed = (changes={})=>env.withSecurityRulesDisabled(async ctx=>{
        const db = ctx.firestore();
        await setDoc(doc(db,"users",uid),{role:"tutor",tenantId});
        await setDoc(doc(db,"storageReservations",id),{tenantId,filePath:path,uploaderUid:uid,status:"reserved",reservedBytes:4,expiresAtTimestamp:new Date(Date.now()+60000),...changes});
      });
      const storage = env.authenticatedContext(uid).storage("gs://demo-me-quota.appspot.com");
      const upload = (size=4,target=path,token=id)=>uploadBytes(ref(storage,target),new Uint8Array(size),{
        contentType:"application/pdf",customMetadata:{tenantId,uploaderUid:uid,uploadFolder:"pdfs",originalFileName:"a.pdf",storageReservationId:token}
      });
      await seed();
      await assertFails(upload(5));
      await assertFails(upload(4,path+"x"));
      await assertFails(upload(4,path,"missing"));
      for(const changes of [{status:"cancelled"},{expiresAtTimestamp:new Date(0)},{tenantId:"another"},{uploaderUid:"other"}]){
        await seed(changes);
        await assertFails(upload());
      }
      await seed();
      await upload();
      await assertFails(upload());
      console.log("PASS 9 Storage checks",uid);
    }
  } finally {await env.cleanup();}
}
run().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)});
