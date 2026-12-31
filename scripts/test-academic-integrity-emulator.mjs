// Run only against a disposable Firebase demo project, never production.
// firebase emulators:exec --only auth,firestore --project demo-medical-elites-integrity "node scripts/test-academic-integrity-emulator.mjs"
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { initializeApp, deleteApp } from "firebase/app";
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword, signOut } from "firebase/auth";
import { getFirestore, connectFirestoreEmulator, doc, getDoc, getDocs, collection, setDoc, updateDoc, terminate } from "firebase/firestore";
const projectId = "demo-medical-elites-integrity";
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST || process.env.GCLOUD_PROJECT !== projectId) throw new Error("Refusing to run outside the disposable Firestore/Auth emulator project.");
const require = createRequire(new URL("../functions/package.json", import.meta.url));
const adminApp = require("firebase-admin/app");
const adminFirestore = require("firebase-admin/firestore");
const server = adminApp.initializeApp({projectId}, "integrity-seed");
const admin = adminFirestore.getFirestore(server);
const [host, port] = process.env.FIRESTORE_EMULATOR_HOST.split(":");
const clients=[];
async function client(name,role,institutionId, seed=true) {
 const app=initializeApp({projectId,apiKey:"fake-api-key",authDomain:projectId+".firebaseapp.com"},name);
 const auth=getAuth(app);connectAuthEmulator(auth,"http://"+process.env.FIREBASE_AUTH_EMULATOR_HOST,{disableWarnings:true});
 const {user}=await createUserWithEmailAndPassword(auth,name+"@example.test","password123");
 const db=getFirestore(app);connectFirestoreEmulator(db,host,Number(port));
 clients.push({app,auth,db});
 if(seed)await admin.doc("users/"+user.uid).set({uid:user.uid,role,isActive:true,institutionId,assignedCourseUnitIds:["course"]});
 return {uid:user.uid,db};
}
const deny = async (label,fn) => {await assert.rejects(fn,error=>error.code==="permission-denied",label);console.log("DENY:",label);};
const allow = async (label,fn) => {await fn();console.log("ALLOW:",label);};
try {
 const student=await client("student","student","school");
 const owner=await client("owner","tutor","school");
 const other=await client("other","tutor","different");
 const newcomer=await client("newcomer","student","school",false);
 await Promise.all([
  admin.doc("quizzes/quiz").set({ownerUserId:owner.uid,createdByUid:owner.uid,institutionId:"school",status:"published",courseUnitId:"course",questions:[{correctAnswer:"A"}]}),
  admin.doc("questions/question").set({ownerUserId:owner.uid,createdByUid:owner.uid,institutionId:"school",courseUnitId:"course",correctAnswer:"A"}),
  admin.doc("quizAttempts/attempt").set({studentId:student.uid,ownerUserId:owner.uid,tutorUid:owner.uid,institutionId:"school",score:0,finalScore:0}),
  admin.doc("registrationLinks/code").set({createdByUid:owner.uid,tutorId:owner.uid,ownerRole:"tutor",code:"code",status:"active",registrationCount:0}),
  admin.doc("registrationLinkEnrollments/code_"+student.uid).set({registrationLinkCode:"code",studentAuthUid:student.uid,tutorId:owner.uid,approvalStatus:"pending"}),
 ]);
 await deny("student raw quiz document",()=>getDoc(doc(student.db,"quizzes/quiz")));
 await deny("student raw quiz collection",()=>getDocs(collection(student.db,"quizzes")));
 await deny("student raw question answer key",()=>getDoc(doc(student.db,"questions/question")));
 await allow("owning tutor raw quiz",async()=>assert.equal((await getDoc(doc(owner.db,"quizzes/quiz"))).exists(),true));
 await allow("owning tutor raw question",async()=>assert.equal((await getDoc(doc(owner.db,"questions/question"))).exists(),true));
 await deny("unrelated tutor raw quiz",()=>getDoc(doc(other.db,"quizzes/quiz")));
 await deny("unrelated tutor overwrites attempt marks",()=>updateDoc(doc(other.db,"quizAttempts/attempt"),{finalScore:99}));
 await allow("owning tutor marks attempt",()=>updateDoc(doc(owner.db,"quizAttempts/attempt"),{finalScore:1}));
 await deny("student forges approved registration claim",()=>setDoc(doc(student.db,"registrationLinkEnrollments/another_"+student.uid),{registrationLinkCode:"code",studentAuthUid:student.uid,approvalStatus:"approved"}));
 await deny("student approves own pending registration",()=>updateDoc(doc(student.db,"registrationLinkEnrollments/code_"+student.uid),{approvalStatus:"approved"}));
 await deny("tutor approves via direct Firestore mutation",()=>updateDoc(doc(owner.db,"registrationLinkEnrollments/code_"+student.uid),{approvalStatus:"approved"}));
 await deny("student uses pending claim to create assigned student record",()=>setDoc(doc(student.db,"students/"+student.uid),{authUid:student.uid,registrationLinkId:"code",assignedTutorIds:[owner.uid],assignedCourseUnitIds:["course"]}));
 await deny("student creates profile with self-assigned course access",()=>setDoc(doc(newcomer.db,"users/"+newcomer.uid),{uid:newcomer.uid,fullName:"Learner",email:"newcomer@example.test",role:"student",requestedRole:"student",isActive:true,enrolledCourses:[],assignedCourseUnitIds:["course"]}));
 await allow("normal self-registration profile",()=>setDoc(doc(newcomer.db,"users/"+newcomer.uid),{uid:newcomer.uid,fullName:"Learner",email:"newcomer@example.test",role:"student",requestedRole:"student",isActive:true,enrolledCourses:[],onboardingSource:"direct"}));
 await allow("student reads own pending claim",async()=>assert.equal((await getDoc(doc(student.db,"registrationLinkEnrollments/code_"+student.uid))).data().approvalStatus,"pending"));
 await allow("tutor disables owned registration link",()=>updateDoc(doc(owner.db,"registrationLinks/code"),{status:"disabled"}));
 await deny("tutor rewrites registration link ownership",()=>updateDoc(doc(owner.db,"registrationLinks/code"),{tutorId:other.uid}));
 console.log("17 emulator authorization checks passed.");
} finally {
 for(const {app,auth,db} of clients){await signOut(auth);await terminate(db);await deleteApp(app);}
 await adminFirestore.getFirestore(server).terminate();await adminApp.deleteApp(server);
}
