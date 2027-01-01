const {createHmac, timingSafeEqual, createHash} = require("node:crypto");

const lms = "https://us-central1-medical-elites-lms-staging.cloudfunctions.net/flutterwaveCommerceWebhook";
const bridge = "https://europe-west1-telegram-membership-portal.cloudfunctions.net/telegramSandboxRelay";
const telegram = "https://telegram-membership-portal.web.app/api/flutterwave";

function signature(raw,key) {
  return createHmac("sha256", key).update(raw).digest("base64");
}
function matches(a,b) {
  const x=Buffer.from(a || ""), y=Buffer.from(b || "");
  return x.length>0 && x.length===y.length && timingSafeEqual(x,y);
}
function destination(ref) {
  if(typeof ref!=="string") return null;
  if(/^ME-(COM|MKT)-[a-zA-Z0-9_-]{1,8}-[a-f0-9]{18}$/.test(ref)) return "lms";
  if(/^ME-DON-[a-zA-Z0-9_-]{1,8}-[a-zA-Z0-9_-]{1,40}$/.test(ref)) return "donation";
  if(/^ME-/.test(ref)) return null;
  return /^[a-zA-Z0-9_-]{32}$/.test(ref) ? "telegram" : null;
}

function target(route,relay,live) {
  if(relay) return telegram;
  if(route==="telegram") return live
    ? "https://europe-west1-telegram-membership-portal.cloudfunctions.net/telegramLiveRelay" : bridge;
  if(route==="donation") return "https://us-central1-medical-elites-lms.cloudfunctions.net/flutterwaveWebhook";
  return live ? "https://us-central1-medical-elites-lms.cloudfunctions.net/flutterwaveCommerceWebhook" : lms;
}

async function dispatch(req, options) {
  const {relay, incoming, outgoing, reserve, finish, verify, send=fetch}=options;
  if(req.method!=="POST") return 405;
  const raw=req.rawBody;
  if(!Buffer.isBuffer(raw)||!raw.length||raw.length>262144) return 400;
  if(!incoming || !outgoing) return 503;
  const sig=req.header("flutterwave-signature");
  if(!matches(sig,signature(raw,incoming)) &&
     (relay || sig || !matches(req.header("verif-hash"),incoming))) return 401;
  let event;
  try {event=JSON.parse(raw.toString("utf8"));}catch{return 400;}
  const kind=event?.event??event?.type;
  const health=kind==="router.health";
  if(!health && kind!=="charge.completed") return 204;
  const data=event?.data;
  const ref=data?.tx_ref??data?.reference;
  const route=destination(ref);
  if(!route || (route==="donation" && options.live!==true) || (relay && route!=="telegram")) return 400;
  const id=String(data.id??"");
  if(!health && !/^[1-9][0-9]{0,19}$/.test(id)) return 400;
  if(!health && data.status && data.status!=="successful") return 204;
  const receipt=createHash("sha256").update(route+":"+id+":"+ref).digest("hex");
  if(!health && !relay){
    const state=await reserve(receipt);
    if(state==="complete")return 200;
    if(state!=="reserved")return 503;
  }
  let ok=false;
  try {
    if(!health && !relay && !await verify(id,ref))return 503;
    const url=target(route,relay,options.live===true);
    const response=await send(url,{method:"POST",body:raw,redirect:"error",
      headers:{"content-type":"application/json","flutterwave-signature":signature(raw,outgoing(route))},
      signal:AbortSignal.timeout(relay?15000:35000)});
    const reply=(await response.text()).trim();
    ok=response.status===200 && ((health && route==="lms" && reply==="Ignored") || reply==="OK" || (!relay && route!=="telegram" && reply==="Already processed"));
    return ok?200:503;
  } finally {
    if(!health && !relay)await finish(receipt,ok);
  }
}
module.exports={dispatch,destination,signature};
