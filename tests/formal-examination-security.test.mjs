import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=p=>fs.readFileSync(p,'utf8');
test("server parser is identical to the tutor-side examination parser",()=>{
 assert.equal(read("functions/src/onlineExaminationParser.ts"),read("src/utils/onlineExaminationParser.ts"));
});
test("formal sitting no longer accesses raw paper or writes submissions from browser",()=>{
 const sitting=read("src/pages/StudentExaminationSittingPage.tsx");
 assert.doesNotMatch(sitting,/getExaminationById|parseOnlineExamination|setDoc/);
 assert.match(sitting,/startFormalExamination/);
 assert.match(sitting,/saveFormalAnswers/);
 assert.match(sitting,/submitFormalExamination/);
 assert.match(sitting,/performance.now/);
});
test("private examination uploads do not persist bearer URLs",()=>{
 assert.match(read("src/firebase/storage.tsx"),/folder === "examination-private"[\s\S]*private-storage:/);
 assert.match(read("src/components/assessment/ExaminationDocumentPanel.tsx"),/folder="examination-private"/);
 assert.match(read("storage.rules"),/isPrivateExamination/);
 assert.match(read("src/utils/examinationDownloads.ts"),/getBlob\(ref\(storage/);
});
test("rules mirrors stay synchronized",()=>{
 assert.equal(read("firestore.rules"),read("src/firebase/firestore.rules"));
 assert.equal(read("storage.rules"),read("src/firebase/storage.rules"));
});
