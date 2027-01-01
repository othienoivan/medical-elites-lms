const {onRequest}=require("firebase-functions/v2/https");
const {defineSecret}=require("firebase-functions/params");
const {dispatch}=require("./route.cjs");
const relay=process.env.ROUTER_ROLE==="relay";
const project=relay?"telegram-membership-portal":"medical-elites-lms-staging";
const shared=defineSecret("SANDBOX_RELAY_KEY");
const input=defineSecret(relay?"FLW_WEBHOOK_SECRET":"SANDBOX_ROUTER_KEY");
const lms=relay?null:defineSecret("FLUTTERWAVE_WEBHOOK_SECRET");
const api=relay?null:defineSecret("FLUTTERWAVE_SECRET_KEY");
let db;
if(!relay){
  const {initializeApp}=require("firebase-admin/app");
  db=require("firebase-admin/firestore").getFirestore(initializeApp());
}
const doc=id=>db.collection("sandboxRoutingReceipts").doc(id);
async function reserve(id){
  return db.runTransaction(async tx=>{
    const ref=doc(id),s=await tx.get(ref);
    if(s.get("state")==="complete")return "complete";
    if(s.get("until")>Date.now())return "busy";
    tx.set(ref,{state:"sending",until:Date.now()+90000});
    return "reserved";
  });
}
async function verify(id,ref){
  const key=api.value();
  if(!key.startsWith("FLWSECK_TEST-"))return false;
  const result=await fetch("https://api.flutterwave.com/v3/transactions/"+id+"/verify",{
    headers:{authorization:"Bearer "+key},redirect:"error",signal:AbortSignal.timeout(10000)});
  if(!result.ok)return false;
  const {data,status}=await result.json();
  return status==="success" && data?.status==="successful" && String(data.id)===id && data.tx_ref===ref;
}
exports[relay?"telegramSandboxRelay":"sandboxPaymentRouter"]=onRequest({
  region:relay?"europe-west1":"us-central1",maxInstances:3,timeoutSeconds:60,
  secrets:[shared,input,lms,api].filter(Boolean)
},async(req,res)=>{
  if(process.env.GCLOUD_PROJECT!==project)return res.status(503).send("Unavailable");
  try{
    const code=await dispatch(req,{relay,incoming:relay?shared.value():input.value(),
      outgoing:route=>relay?input.value():route==="lms"?lms.value():shared.value(),
      verify,reserve,finish:(id,ok)=>doc(id).set({state:ok?"complete":"retry",until:0})});
    res.status(code).send(code===200?"OK":"");
  }catch{res.status(503).send("Retry");}
});
