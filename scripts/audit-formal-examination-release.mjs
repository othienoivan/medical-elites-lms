/** Read-only inventory. Never reads document contents/question text or downloads blobs. */
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const clean = value => typeof value === 'string' ? value.trim() : '';
const hash = value => createHash('sha256').update(value).digest('hex').slice(0, 24);
const canonicalOwner = row => clean(row.ownerUserId) || clean(row.createdByUid);
const privateTypes = new Set(['examination-paper', 'examination-marking-guide']);
const fileFields = ['uploadedExam', 'uploadedMarkingGuide'];
export function validateAuditTarget(project, bucket) {
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project || '')) throw new Error('Explicit valid project ID required.');
  if (![`${project}.appspot.com`, `${project}.firebasestorage.app`].includes(bucket)) throw new Error('Bucket must be the explicitly selected project default bucket.');
}
function validPath(path) { return !!path && !/[\x00-\x1f\x7f\\]/.test(path) && path.split('/').every(p => p && p !== '.' && p !== '..'); }
export function objectReference(pathValue, urlValue, bucket) {
  const path = clean(pathValue), url = clean(urlValue);
  let urlPath = '', bearer = false;
  if (url.startsWith('private-storage:')) urlPath = url.slice('private-storage:'.length);
  else if (url) {
    try {
      const u = new URL(url);
      if (u.protocol === 'gs:' && u.hostname === bucket) urlPath = decodeURIComponent(u.pathname.slice(1));
      else if (u.protocol === 'https:' && u.hostname === 'firebasestorage.googleapis.com') {
        const match = u.pathname.match(/^\/v0\/b\/([^/]+)\/o\/(.+)$/);
        if (!match || decodeURIComponent(match[1]) !== bucket) return { issue: 'unverified-url-or-bucket' };
        urlPath = decodeURIComponent(match[2]);
        bearer = u.searchParams.has('token');
      } else return { issue: 'unverified-url-or-bucket' };
    } catch { return { issue: 'unverified-url-or-bucket' }; }
  }
  if (path && urlPath && path !== urlPath) return { issue: 'path-url-mismatch' };
  const resolved = path || urlPath;
  if (!validPath(resolved)) return { issue: 'invalid-object-path' };
  return { path: resolved, bearer };
}
export function classifyObject(path, meta, expectedType, expectedOwner, expectedTenant) {
  const md = meta.metadata || {};
  const tenant = path.match(/^tenants\/([^/]+)\/uploads\/([^/]+)\/([^/]+)\/[^/]+$/);
  const user = path.match(/^users\/([^/]+)\/uploads\/([^/]+)\/[^/]+$/);
  const uploader = tenant?.[2] || user?.[1];
  const folder = tenant?.[3] || user?.[2];
  const issues = [];
  if (!folder || (folder !== 'examination-private' && !privateTypes.has(md.resourceType))) issues.push('object-not-covered-by-private-rule');
  if (md.firebaseStorageDownloadTokens) issues.push('download-token-metadata-present');
  if (!expectedOwner || !uploader || uploader !== expectedOwner || md.uploaderUid !== uploader) issues.push('uploader-ownership-needs-review');
  if ((expectedTenant || '') !== (tenant?.[1] || '') || (tenant && md.tenantId !== tenant[1])) issues.push('tenant-metadata-needs-review');
  if (md.resourceType !== expectedType) issues.push('resource-type-needs-review');
  return issues;
}
export async function inventory({project, bucket, rows, lookupMetadata, activeCounts}) {
  validateAuditTarget(project, bucket);
  const result = { mode: 'read-only', project, bucket, complete: false, examinations: 0, published: 0, fileReferences: 0, uniqueReferencedObjects: 0, submissions: 0, publicCampaignExams: 0, activeSessions: {}, issues: {}, samples: [] };
  function issue(code, key) {
    result.issues[code] = (result.issues[code] || 0) + 1;
    if (result.samples.length < 100) result.samples.push({ code, fingerprint: hash(key) });
  }
  const exams = new Map(), metadata = new Map(), referencing = new Map(), publicExams = new Set(), attempts = new Set();
  for await (const { id, row } of rows('examinations')) {
    result.examinations++; if (row.status === 'published') result.published++;
    const owner = canonicalOwner(row), total = Number(row.totalMarks || row.targetMarks || 100);
    exams.set(id, { owner, total, tenant: clean(row.institutionId || row.tenantId) });
    if (!owner) issue('examination-owner-missing', id);
    if (row.ownerUserId && row.createdByUid && row.ownerUserId !== row.createdByUid) issue('examination-owner-conflict', id);
    for (const field of fileFields) {
      if (!clean(row[`${field}FilePath`]) && !clean(row[`${field}Url`])) continue;
      result.fileReferences++;
      const ref = objectReference(row[`${field}FilePath`], row[`${field}Url`], bucket);
      if (ref.issue) { issue(ref.issue, `${id}:${field}`); continue; }
      if (ref.bearer) issue('stored-bearer-url', `${id}:${field}`);
      const refs = referencing.get(ref.path) || new Set(); refs.add(id); referencing.set(ref.path, refs);
      if (!metadata.has(ref.path)) metadata.set(ref.path, await lookupMetadata(ref.path));
      const meta = metadata.get(ref.path);
      if (!meta) { issue('object-missing', ref.path); continue; }
      for (const code of classifyObject(ref.path, meta, field === 'uploadedExam' ? 'examination-paper' : 'examination-marking-guide', owner, exams.get(id).tenant)) issue(code, `${id}:${field}`);
    }
  }
  result.uniqueReferencedObjects = metadata.size;
  for (const [path, refs] of referencing) if (refs.size > 1) issue('object-shared-by-examinations', path);
  for await (const { row } of rows('contentShareLinks')) if (row.contentType === 'examination' && clean(row.resourceId)) publicExams.add(row.resourceId);
  result.publicCampaignExams = publicExams.size;
  for (const id of publicExams) if (exams.has(id)) issue('public-campaign-history', id);
  for await (const { id, row } of rows('examinationSubmissions')) {
    result.submissions++;
    const exam = exams.get(row.examinationId), student = clean(row.studentId);
    if (!exam) issue('submission-examination-missing', id);
    if (!student) issue('submission-student-missing', id);
    if (exam && (!exam.owner || row.ownerUserId !== exam.owner)) issue('submission-owner-mismatch', id);
    if (student && clean(row.examinationId)) {
      const key = JSON.stringify([row.examinationId, student]);
      if (attempts.has(key)) issue('duplicate-submission', id); attempts.add(key);
    }
    if (row.score != null && (typeof row.score !== 'number' || !Number.isFinite(row.score) || row.score < 0 || row.score > Number(row.totalMarks) || (exam && row.score > exam.total))) issue('submission-score-needs-review', id);
    if (!Number.isFinite(row.totalMarks) || row.totalMarks <= 0) issue('submission-total-needs-review', id);
  }
  result.activeSessions = await activeCounts();
  result.complete = true;
  result.limitations = ['Only examination-referenced objects; unreferenced copies, external links, non-examination references and IAM/public bucket access require manual inventory.', 'Legacy browser-only examinations may be active without server sessions; obtain tutor confirmation.', 'Fingerprints are advisory; no tokens, URLs, names, question text or raw IDs are printed. No writes performed.'];
  return result;
}
const fields = {
  examinations: ['status','ownerUserId','createdByUid','institutionId','tenantId','totalMarks','targetMarks',...fileFields.flatMap(f=>[`${f}FilePath`,`${f}Url`])],
  contentShareLinks: ['contentType','resourceId'],
  examinationSubmissions: ['examinationId','studentId','ownerUserId','score','totalMarks'],
};
async function main() {
  const args = process.argv.slice(2);
  if (args.length !== 6 || args[0] !== '--project' || args[2] !== '--bucket' || args[4] !== '--confirm-read-only' || args[1] !== args[5]) throw Error('Usage: node scripts/audit-formal-examination-release.mjs --project PROJECT --bucket BUCKET --confirm-read-only PROJECT');
  const [,project,,bucket] = args;
  validateAuditTarget(project,bucket);
  const require = createRequire(new URL('../functions/package.json', import.meta.url));
  const { initializeApp, applicationDefault, deleteApp } = require('firebase-admin/app');
  const { getFirestore, FieldPath } = require('firebase-admin/firestore');
  const { getStorage } = require('firebase-admin/storage');
  const app = initializeApp({projectId:project,storageBucket:bucket,credential:applicationDefault()},'formal-release-audit');
  try {
    const db = getFirestore(app), storage = getStorage(app).bucket(bucket);
    async function* rows(collection) {
      let cursor;
      for (;;) {
        let query = db.collection(collection).select(...fields[collection]).orderBy(FieldPath.documentId()).limit(250);
        if (cursor) query = query.startAfter(cursor);
        const page = await query.get();
        for (const doc of page.docs) yield { id: doc.id, row: doc.data() };
        if (page.size < 250) break;
        cursor = page.docs.at(-1);
      }
    }
    const report = await inventory({project,bucket,rows,lookupMetadata:async path=>{
      try { const [meta] = await storage.file(path).getMetadata(); return meta; }
      catch (e) { if (Number(e.code) === 404) return null; throw e; }
    },activeCounts:async()=>Object.fromEntries(await Promise.all(['formalExaminationSessions','assessmentSessions'].map(async collection=>[collection,(await db.collection(collection).where('status','==','active').count().get()).data().count]))) });
    console.log(JSON.stringify(report,null,2));
    if (Object.keys(report.issues).length || Object.values(report.activeSessions).some(Boolean)) process.exitCode = 2;
  } finally { await deleteApp(app); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(error=>{ console.error(`Audit incomplete; no writes performed. Error code: ${typeof error.code === 'number' ? error.code : 'configuration-or-access'}.`); process.exitCode=1; });
