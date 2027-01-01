// Run in an empty output directory outside the repository. No deployment or credentials.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname,'../functions');
const output = process.cwd();
assert.equal(fs.readdirSync(output).length,0,'Use a fresh, empty staging directory');
const target = path.join(output,'functions');
fs.mkdirSync(target);
fs.cpSync(path.join(root,'src'),path.join(target,'src'),{recursive:true});
for(const file of ['package-lock.json','tsconfig.json']) fs.copyFileSync(path.join(root,file),path.join(target,file));
const json=(name,data)=>fs.writeFileSync(name,JSON.stringify(data,null,2)+'\n');
json(path.join(target,'package.json'),{...require(path.join(root,'package.json')),main:'staging.cjs'});
const index=path.join(target,'src/index.ts');
const source=fs.readFileSync(index,'utf8');
assert.equal(source.match(/region: "us-east1"/g)?.length,2);
const isolated=source.replaceAll('region: "us-east1"','region: "us-central1"')
  .replace(/= defineSecret\("([A-Z_]+)"\);/g,'= {name:"$1",value(){throw Error("Unavailable in isolated storage package")}} as unknown as ReturnType<typeof defineSecret>;');
assert(!isolated.includes('defineSecret('));
fs.writeFileSync(index,isolated);
const names=['reserveStorageUpload','cancelStorageUploadReservation','onStorageObjectFinalized','onStorageObjectDeleted'];
fs.writeFileSync(path.join(target,'staging.cjs'),`const f=require('./lib/index.js')
for (const name of ${JSON.stringify(names)}) exports[name]=f[name]
`);
json('firebase.json',{functions:{source:'functions',runtime:'nodejs22',predeploy:['npm --prefix "$RESOURCE_DIR" run build']}});
json('.firebaserc',{projects:{default:'medical-elites-lms-staging'}});
