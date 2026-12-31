// Disposable project only; requires the Auth, Firestore and Storage emulators.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {initializeApp,deleteApp} from "firebase/app";
import {getAuth,connectAuthEmulator,createUserWithEmailAndPassword,signOut} from "firebase/auth";
import {getStorage,connectStorageEmulator,ref,uploadBytes,getBytes,getDownloadURL} from "firebase/storage";
const projectId="demo-medical-elites-integrity";
if(process.env.GCLOUD_PROJECT!==projectId || !process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST || !process.env.FIREBASE_STORAGE_EMULATOR_HOST) throw Error("Use disposable Firebase emulators only.");
const require=createRequire(new URL("../functions/package.json",import.meta.url));
const adminApp=require("firebase-admin/app"),adminFirestore=require("firebase-admin/firestore");
const admin=adminApp.initializeApp({projectId},"exam-storage"),db=adminFirestore.getFirestore(admin);
const [storageHost,storagePort]=process.env.FIREBASE_STORAGE_EMULATOR_HOST.split(":");
const clients=[];
async function client(name,role) {
 const app=initializeApp({projectId,apiKey:"fake-api-key",storageBucket:projectId+".appspot.com"},name);
 const auth=getAuth(app);connectAuthEmulator(auth,"http://"+process.env.FIREBASE_AUTH_EMULATOR_HOST,{disableWarnings:true});
 const {user}=await createUserWithEmailAndPassword(auth,name+"@exam-storage.test","password123");
 const storage=getStorage(app);connectStorageEmulator(storage,storageHost,Number(storagePort));
 clients.push({app,auth});await db.doc("users/"+user.uid).set({role,isActive:true,institutionId:"school"});
 assert.equal((await db.doc("users/"+user.uid).get()).get("role"),role);
 return {uid:user.uid,storage};
}
try {
 const owner=await client("storage-owner","tutor"),student=await client("storage-student","student"),other=await client("storage-other","tutor");
 const prefix=`tenants/school/uploads/${owner.uid}`;
 const metadata=(folder,resourceType)=>({contentType:"text/plain",customMetadata:{uploaderUid:owner.uid,tenantId:"school",uploadFolder:folder,originalFileName:"test.txt",...(resourceType?{resourceType}:{})}});
 const paths=[[`${prefix}/examination-private/paper.txt`,"examination-private","examination-paper"],[`${prefix}/documents/guide.txt`,"documents","examination-marking-guide"],[`${prefix}/documents/ordinary.txt`,"documents",undefined]];
 for(const [path,folder,type] of paths) await uploadBytes(ref(owner.storage,path),new Uint8Array([65]),metadata(folder,type));
 for(const [path] of paths.slice(0,2)) {
  assert.equal((await getBytes(ref(owner.storage,path))).byteLength,1);
  await assert.rejects(getBytes(ref(student.storage,path)),e=>e.code==="storage/unauthorized");
  await assert.rejects(getDownloadURL(ref(student.storage,path)),e=>e.code==="storage/unauthorized");
  await assert.rejects(getBytes(ref(other.storage,path)),e=>e.code==="storage/unauthorized");
 }
 assert.equal((await getBytes(ref(student.storage,paths[2][0]))).byteLength,1);
 console.log("PASS: private examination and legacy marking-guide objects denied to learner/unrelated tutor; owning tutor and ordinary tenant document access preserved.");
} finally {
 for(const {app,auth} of clients){await signOut(auth);await deleteApp(app);}
 await db.terminate();await adminApp.deleteApp(admin);
}
