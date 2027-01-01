// Build an isolated, non-deployed Firebase package, without credentials.
const {mkdtempSync,writeFileSync,mkdirSync,copyFileSync}=require("node:fs");
const {join}=require("node:path");
const {tmpdir}=require("node:os");
const [mode,role]=process.argv.slice(2);
if(!["sandbox","live"].includes(mode)||!["router","relay"].includes(role))
  throw new Error("Specify sandbox or live, then router or relay");
const dir=mkdtempSync(join(tmpdir(),"me-payments-"));
const src=join(dir,"functions");
mkdirSync(src);
for(const file of ["index.cjs","route.cjs"])copyFileSync(join(__dirname,file),join(src,file));
const settings={live:mode==="live",relay:role==="relay"};
writeFileSync(join(src,"deployment.cjs"),"module.exports=Object.freeze("+JSON.stringify(settings)+");\n");
const deps=join(__dirname,"..","functions");
const pkg={...require(join(deps,"package.json")),main:"index.cjs",scripts:{}};
copyFileSync(join(deps,"package-lock.json"),join(src,"package-lock.json"));
writeFileSync(join(src,"package.json"),JSON.stringify(pkg));
writeFileSync(join(dir,"firebase.json"),JSON.stringify({functions:{
  source:"functions",runtime:"nodejs22",codebase:mode+"-"+role
}}));
console.log(dir);
