// Run only with a disposable Firestore emulator and freshly built Functions.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { createRequire } = require("node:module");
const path = require("node:path");
const entry = path.resolve(__dirname, "../functions/lib/index.js");
const local = createRequire(entry);
assert.match(process.env.FIRESTORE_EMULATOR_HOST || "", /^127\.0\.0\.1:\d+$/);
process.env.GCLOUD_PROJECT = "demo-me-quota";
process.env.FIREBASE_CONFIG = JSON.stringify({projectId:process.env.GCLOUD_PROJECT,storageBucket:"demo-me-quota.appspot.com"});
const api = {};
// Expose the private daily limiter only in this test process.
const daily = new Function("exports","require",fs.readFileSync(entry,"utf8")+"\nreturn consumeMediDailyLimit;")(api,local);
const db = local("firebase-admin/firestore").getFirestore();
const exhausted = {code:"resource-exhausted"};
async function run() {
  for (const [planId,ai,cap] of [["tutor_free",10,500*1024**2],["tutor_plus",100,10*1024**3],["tutor_pro",-1,-1],["expired",10,500*1024**2]]) {
    const uid = require("node:crypto").randomUUID();
    const tenant = "tutor_"+uid;
    const usage = db.doc("tenantStorageUsage/"+tenant);
    const sub = db.doc("subscriptions/"+tenant);
    await db.doc("users/"+uid).set({role:"tutor"});
    await db.doc("tenants/"+tenant).set({planId:"tutor_free"});
    await db.doc("tenantMemberships/"+tenant+"_"+uid).set({status:"active"});
    if(planId!=="tutor_free") await sub.set({customerUid:uid,status:"active",planId:planId==="expired"?"tutor_pro":planId,currentPeriodEnd:new Date(Date.now()+(planId==="expired"?-1:1)*86400000)});
    const limit = db.doc("functionRateLimits/medi_daily_"+uid+"_"+Math.floor(Date.now()/86400000));
    await limit.set({count:ai<0?10000:ai-1});
    await daily(uid,"tutor");
    if(ai<0) await daily(uid,"tutor");
    else await assert.rejects(daily(uid,"tutor"),exhausted);
    const usedBytes = cap<0 ? 20*1024**3 : cap-4;
    await usage.set({usedBytes,reservedBytes:0});
    const prefix = "users/"+uid+"/uploads/pdfs/";
    const reserve = filePath=>api.reserveStorageUpload.run({auth:{uid},data:{filePath,fileName:"a.pdf",fileSize:4,folder:"pdfs",contentType:"application/pdf"}});
    await assert.rejects(reserve("users/other/uploads/pdfs/a.pdf"),{code:"invalid-argument"});
    const results=await Promise.allSettled(["a","b"].map(x=>reserve(prefix+x+".pdf")));
    const passed=results.filter(x=>x.status==="fulfilled");
    if(!passed.length) throw results[0].reason;
    assert.equal(passed.length,cap<0?2:1);
    for(const result of results) if(result.status==="rejected") assert.equal(result.reason.code,"resource-exhausted");
    for(const {value:{reservationId,quotaBytes}} of passed) {
      assert.equal(quotaBytes,cap);
      const doc=db.doc("storageReservations/"+reservationId);
      const event={data:{name:(await doc.get()).get("filePath"),size:"4",generation:"1",metadata:{uploaderUid:uid,storageReservationId:reservationId}}};
      await api.onStorageObjectFinalized.run(event);
      await api.onStorageObjectFinalized.run(event);
      assert.equal((await doc.get()).get("status"),"committed");
    }
    const final=await usage.get();
    assert.equal(final.get("usedBytes"),usedBytes+4*passed.length);
    assert.equal(final.get("reservedBytes"),0);
    console.log("PASS",planId,"AI, concurrent reservations, replay");
  }
}
run().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)});
