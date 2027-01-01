// Run only against a disposable emulator. Dependencies are installed in the audit directory.
const { initializeTestEnvironment, assertFails, assertSucceeds } = require("@firebase/rules-unit-testing");
const { doc, setDoc, getDoc, query, collection, where, getDocs } = require("firebase/firestore");
const { readFileSync } = require("node:fs");
async function main() {
  if (process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:8489") throw Error("Local emulator required");
  const rules = readFileSync(process.argv[2], "utf8");
  const env = await initializeTestEnvironment({projectId:"demo-medical-audit",firestore:{rules}});
  const ids = ["enrolled","independent","inactive","mismatch","other","admin","tutor"];
  const collections = ["studentInvoices","financePayments"];
  let count=0;
  async function check(read, allowed) {
    await (allowed ? assertSucceeds(read) : assertFails(read));
    count++;
  }
  try {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async ctx=>{
      const db=ctx.firestore();
      for (const uid of ids) {
        const institutionId=uid==="independent"?null:["mismatch","other"].includes(uid)?"b":"a";
        await setDoc(doc(db,"users",uid),{uid,role:["admin","tutor"].includes(uid)?uid:"student",institutionId,isActive:true});
        await setDoc(doc(db,"students",uid),{authUid:uid,institutionId:uid==="mismatch"?"a":institutionId,status:uid==="inactive"?"inactive":"active"});
        for (const path of collections) await setDoc(doc(db,path,uid),{studentId:uid,issuedByUid:"tutor",receivedByUid:"tutor"});
      }
      await setDoc(doc(db,"users","finance"),{role:"admin",platformRole:"platform_finance",isActive:true});
      await setDoc(doc(db,"users","second"),{role:"tutor",isActive:true});
      await setDoc(doc(db,"marketplaceCoupons","SECRET"),{sellerId:"tutor",status:"active"});
    });
    for (const uid of ids) {
      const db=env.authenticatedContext(uid).firestore();
      const target=["other","admin","tutor"].includes(uid)?"enrolled":uid;
      const allowed=["enrolled","admin","tutor"].includes(uid);
      for (const path of collections) {
        await check(getDoc(doc(db,path,target)),allowed);
        if (!["admin","tutor"].includes(uid)) await check(getDocs(query(collection(db,path),where("studentId","==",target))),allowed);
      }
      if (uid==="enrolled") await check(getDocs(query(collection(db,"students"),where("authUid","==",uid))),true);
    }
    for (const uid of [null,"enrolled","tutor","second","finance","admin"]) {
      const db=(uid?env.authenticatedContext(uid):env.unauthenticatedContext()).firestore();
      const coupon=doc(db,"marketplaceCoupons","SECRET");
      await check(getDoc(coupon),uid==="tutor"||uid==="finance");
      await check(getDocs(query(collection(db,"marketplaceCoupons"),where("status","==","active"))),uid==="finance");
      await check(setDoc(coupon,{status:"paused"}),false);
      if(uid==="tutor")await check(getDocs(query(collection(db,"marketplaceCoupons"),where("sellerId","==",uid))),true);
    }
    console.log("PASS",process.argv[2],count);
  } finally { await env.cleanup(); }
}
main().catch(error=>{console.error(error.message);process.exitCode=1});
