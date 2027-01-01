// Merge only the approved finance and coupon blocks into an exported ruleset.
const fs=require("node:fs");
const crypto=require("node:crypto");
const path=require("node:path");
const [file,out,env]=process.argv.slice(2);
const hashes={
  staging:'10fd9a352556fea31ad5a4744f56da952ae8684cbf2aea3a8677f8faaca67567',
  production:'ee216e1758faf3a8076286c38e7e4cf2e3f3953232d2d8e881a2af8c39228e01'
};
const original=fs.readFileSync(file,"utf8");
const candidate=fs.readFileSync(path.join(__dirname,"..","firestore.rules"),"utf8");
if(crypto.createHash("sha256").update(original).digest("hex")!==hashes[env])
  throw Error("Rules differ from audited baseline. Review before merging.");
function block(s,begin,end){
  const a=s.indexOf(begin),b=s.indexOf(end,a);
  if(a<0||b<=a||s.lastIndexOf(begin)!==a)throw Error("Unexpected rule structure");
  return s.slice(a,b);
}
const invoice='    match /studentInvoices/',payments='    match /financePayments/';
let merged=original.replace(invoice,block(candidate,'    function eligibleStudentFinance(',invoice)+invoice);
for(const marker of [invoice,payments,'    match /marketplaceCoupons/']){
  const old=block(original,marker,'      allow create');
  const replacement=block(candidate,marker,'      allow create');
  merged=merged.replace(old,replacement);
}
if(env==='production'&&merged!==candidate)throw Error("Unexpected production change");
fs.writeFileSync(out,merged,{flag:"wx"});
