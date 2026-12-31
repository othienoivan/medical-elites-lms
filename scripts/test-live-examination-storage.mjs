// Disposable synthetic clients in the single approved staging project.
// Storage reads/writes under test always go through a Firebase client, never ADC.
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { createInterface } from 'node:readline';
import { initializeApp, deleteApp } from 'firebase/app';
import { createUserWithEmailAndPassword, getAuth } from 'firebase/auth';
import { getStorage, ref, uploadBytes, getBytes, getDownloadURL } from 'firebase/storage';
import { stagingClient } from './examination-staging-client.mjs';

const args = process.argv.slice(2);
const interactive = args.at(-1) === '--browser';
if (interactive && !(process.stdin.isTTY && process.stdout.isTTY)) throw Error('Browser fixtures require a private interactive terminal.');
const config = stagingClient(interactive ? args.slice(0, -1) : args);
const require = createRequire(new URL('../functions/package.json', import.meta.url));
const admin = require('firebase-admin/app');
const service = admin.initializeApp({ projectId: config.projectId, storageBucket: config.storageBucket }, 'storage-check');
const db = require('firebase-admin/firestore').getFirestore(service);
const accounts = require('firebase-admin/auth').getAuth(service);
const bucket = require('firebase-admin/storage').getStorage(service).bucket();
const run = 'storage_' + randomUUID().replaceAll('-', '');
const school = run + '_school', course = run + '_course', exam = run + '_paper';
const paper = 'SECTION A: MULTIPLE CHOICE QUESTIONS\n1. Synthetic staging question: which number is one?\na) One\nb) Two\nc) Three\nd) Four';
const guide = 'Synthetic marking guide. Award one mark for A.';
const profiles = [], apps = [], documents = new Set(), objects = new Set();
let passed = 0, cleanupFailures = 0, tokenCount = 0;
function pass(message) { console.log('PASS', message); passed++; }
async function create(path, row) {
  await db.doc(path).create(row);
  documents.add(path);
}
async function client(role, institutionId = school) {
  const app = initializeApp(config, run + '_' + apps.length);
  apps.push(app);
  const storage = getStorage(app);
  storage.maxOperationRetryTime = 15000;
  storage.maxUploadRetryTime = 20000;
  if (!role) return { storage };
  const email = run + '_' + profiles.length + '@example.com';
  const password = randomBytes(18).toString('base64url') + '!Aa1';
  const { user } = await createUserWithEmailAndPassword(getAuth(app), email, password);
  profiles.push(user);
  const uid = user.uid;
  await create('users/' + uid, { uid, email, role, isActive: true, fullName: 'Synthetic ' + role, institutionId });
  return { storage, email, password, uid };
}
async function upload(owner, filename, body, { type, tenant = true, folder = 'examination-private' }) {
  const prefix = tenant ? 'tenants/' + school + '/uploads/' + owner.uid : 'users/' + owner.uid + '/uploads';
  const path = prefix + '/' + folder + '/' + run + '_' + filename;
  const file = bucket.file(path);
  assert.equal((await file.exists())[0], false);
  objects.add(path);
  const bytes = Buffer.from(body);
  await uploadBytes(ref(owner.storage, path), bytes, {
    contentType: 'text/plain',
    customMetadata: {
      uploaderUid: owner.uid, uploadFolder: folder, originalFileName: filename,
      ...(tenant && { tenantId: school }), ...(type && { resourceType: type }),
    },
  });
  return { path, bytes, file, filename };
}
async function read(client, item) {
  assert.deepEqual(Buffer.from(await getBytes(ref(client.storage, item.path))), item.bytes);
}
async function checkOrigin(owner, item) {
  const origin = 'https://' + config.projectId + '.web.app';
  const url = 'https://firebasestorage.googleapis.com/v0/b/' + config.storageBucket + '/o/' + encodeURIComponent(item.path) + '?alt=media';
  const headers = ['authorization', 'x-firebase-gmpid', 'x-firebase-storage-version'];
  const preflight = await fetch(url, { method: 'OPTIONS', redirect: 'error', headers: {
    Origin: origin, 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': headers.join(','),
  } });
  const allowsOrigin = response => ['*', origin].includes(response.headers.get('access-control-allow-origin'));
  assert(preflight.ok && allowsOrigin(preflight));
  const allowedHeaders = preflight.headers.get('access-control-allow-headers')?.toLowerCase().split(/,\s*/) || [];
  assert(headers.every(name => allowedHeaders.includes(name)));
  assert(preflight.headers.get('access-control-allow-methods')?.split(/,\s*/).includes('GET'));
  const token = await getAuth(owner.storage.app).currentUser.getIdToken();
  const response = await fetch(url, { redirect: 'error', headers: { Origin: origin, Authorization: 'Firebase ' + token } });
  assert.equal(response.status, 200);
  assert(allowsOrigin(response));
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), item.bytes);
  pass('Hosted staging origin accepted for preflight and authenticated file GET');
}
async function deny(client, item) {
  const target = ref(client.storage, item.path);
  const denied = e => e.code === 'storage/unauthorized' || (!client.uid && e.code === 'storage/unauthenticated');
  await assert.rejects(getBytes(target), denied);
  await assert.rejects(getDownloadURL(target), denied);
}
// Synthetic guide only. A rollback restores the bytes and ownership metadata
// to a fresh protected object. It must never reinstate the old bearer URL.
async function rehearseRecovery(item, current, owner, learner, oldUrl) {
  assert.equal(item.path, 'tenants/' + school + '/uploads/' + owner.uid + '/documents/' + run + '_legacy-guide.txt');
  assert.equal(current.metadata.uploaderUid, owner.uid);
  assert.equal(current.metadata.tenantId, school);
  assert.equal(current.metadata.resourceType, 'examination-marking-guide');
  const source = bucket.file(item.path, { generation: current.generation });
  const [backup] = await source.download({ validation: 'crc32c' });
  assert.deepEqual(backup, item.bytes);
  const row = db.doc('examinations/' + run + '_rollback');
  const fixed = { ownerUserId: owner.uid, institutionId: school, status: 'draft', totalMarks: 1 };
  await create(row.path, { ...fixed, uploadedMarkingGuideUrl: oldUrl.href, uploadedMarkingGuideFilePath: item.path });
  const original = await row.get();
  const pointer = path => ({ uploadedMarkingGuideUrl: 'private-storage:' + path, uploadedMarkingGuideFilePath: path });

  async function restore(label) {
    const path = 'tenants/' + school + '/uploads/' + owner.uid + '/examination-private/' + run + '_' + label + '.txt';
    const file = bucket.file(path);
    await file.save(backup, {
      resumable: false, validation: 'crc32c', preconditionOpts: { ifGenerationMatch: 0 },
      metadata: { contentType: current.contentType, cacheControl: 'private, no-store',
        metadata: { resourceType: current.metadata.resourceType, uploaderUid: owner.uid, tenantId: school,
          originalFileName: current.metadata.originalFileName, uploadFolder: 'examination-private' } },
    });
    objects.add(path);
    const [copy] = await file.getMetadata();
    assert.equal(copy.crc32c, current.crc32c);
    assert(!copy.metadata.firebaseStorageDownloadTokens);
    await read(owner, { path, bytes: backup });
    await deny(learner, { path });
    return path;
  }

  const candidate = await restore('migrated');
  const match = { ifGenerationMatch: current.generation, ifMetagenerationMatch: current.metageneration };
  const revoke = { metadata: { firebaseStorageDownloadTokens: null } };
  await assert.rejects(item.file.setMetadata(revoke, { ...match, ifGenerationMatch: '0' }), e => Number(e.code) === 412);
  await item.file.setMetadata(revoke, match);
  const changed = await row.update(pointer(candidate), { lastUpdateTime: original.updateTime });
  assert.deepEqual((await row.get()).data(), { ...fixed, ...pointer(candidate) });
  await assert.rejects(row.update(pointer(item.path), { lastUpdateTime: original.updateTime }), e => e.code === 9);
  pass('Migration preserved ownership and rejected stale Storage and Firestore writes');

  const restored = await restore('restored');
  await row.update(pointer(restored), { lastUpdateTime: changed.writeTime });
  assert.deepEqual((await row.get()).data(), { ...fixed, ...pointer(restored) });
  pass('Restored guide bytes to a fresh private path without restoring the bearer link');
}

async function verifyTokenRevocation(item, legacy, owner, learner) {
  const [meta] = await item.file.getMetadata();
  const existing = meta.metadata?.firebaseStorageDownloadTokens;
  if (existing) tokenCount++;
  // Exercise exactly one synthetic bearer link. Never log the URL or token.
  if (legacy && !existing) {
    await item.file.setMetadata({ metadata: { firebaseStorageDownloadTokens: randomUUID() } });
  }
  if (legacy) {
    const [current] = await item.file.getMetadata();
    const token = current.metadata.firebaseStorageDownloadTokens.split(',')[0];
    const url = new URL('https://firebasestorage.googleapis.com/v0/b/' + config.storageBucket + '/o/' + encodeURIComponent(item.path));
    url.searchParams.set('alt', 'media');
    url.searchParams.set('token', token);
    const options = { redirect: 'error', cache: 'no-store' };
    const before = await fetch(url, options);
    assert.equal(before.status, 200);
    assert.deepEqual(Buffer.from(await before.arrayBuffer()), item.bytes);
    await rehearseRecovery(item, current, owner, learner, url);
    const after = await fetch(url, options);
    assert([401, 403].includes(after.status), 'Synthetic URL still available after revocation');
    await after.body?.cancel();
    pass('Previously valid synthetic download URL rejected after revocation');
  } else if (existing) {
    await item.file.setMetadata({ metadata: { firebaseStorageDownloadTokens: null } });
  }
  assert(!(await item.file.getMetadata())[0].metadata?.firebaseStorageDownloadTokens);
}
async function browserFixture(tutor, student, examFile, guideFile) {
  const title = 'Synthetic browser examination';
  const courseUnitTitle = 'Synthetic browser course';
  await create('courses/' + course, { institutionId: school, ownerUserId: tutor.uid, title: courseUnitTitle });
  await create('enrollments/' + run, { userId: student.uid, courseUnitId: course, institutionId: school, status: 'active' });
  await create('examinations/' + exam, {
    id: exam, status: 'published', title, courseUnitId: course, courseUnitTitle, institutionId: school,
    ownerUserId: tutor.uid, createdByUid: tutor.uid, createdBy: tutor.uid, assignedTutorIds: [tutor.uid],
    institutionName: 'Synthetic institution', examinationName: title, sections: [], totalMarks: 1, durationMinutes: 10,
    opensAt: new Date(Date.now() - 60000), closesAt: new Date(Date.now() + 30 * 60000),
    uploadedExamExtractedText: paper, uploadedExamUrl: 'private-storage:' + examFile.path,
    uploadedExamFileName: examFile.filename, uploadedExamFilePath: examFile.path,
    uploadedMarkingGuideExtractedText: guide, uploadedMarkingGuideUrl: 'private-storage:' + guideFile.path,
    uploadedMarkingGuideFileName: guideFile.filename, uploadedMarkingGuideFilePath: guideFile.path,
  });
  const id = exam + '_' + student.uid;
  const session = createHash('sha256').update(JSON.stringify([student.uid, exam])).digest('hex');
  documents.add('formalExaminationSessions/' + session);
  documents.add('examinationDeliveryModes/' + exam);
  documents.add('examinationSubmissions/' + id);
  documents.add('examinationMarkingReviews/' + id);

  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  const stop = () => terminal.close();
  const timer = setTimeout(stop, 30 * 60000);
  terminal.once('SIGINT', stop);
  process.once('SIGHUP', stop);
  process.once('SIGTERM', stop);
  try {
    // Only disposable credentials, shown once on the operator's private terminal.
    console.log('LOGIN_FIXTURE student', student.email, student.password);
    console.log('LOGIN_FIXTURE tutor', tutor.email, tutor.password);
    console.log('BROWSER_READY Enter done after sign-out. Cleanup starts automatically in 30 minutes.');
    for await (const line of terminal) if (line.trim() === 'done') break;
  } finally {
    clearTimeout(timer);
    process.off('SIGHUP', stop);
    process.off('SIGTERM', stop);
    stop();
  }
  const result = await db.doc('examinationSubmissions/' + id).get();
  assert(result.exists && result.get('released') === true && result.get('score') === 1);
  assert.equal(Object.values(result.get('answersJson')).join(), 'A');
  pass('Browser submission saved answer A, marked and released as 1/1');
}
async function cleanup(operation) {
  try { await operation(); } catch { cleanupFailures++; }
}
try {
  const owner = await client('tutor'), learner = await client('student'), peer = await client('tutor');
  const localAdmin = await client('admin'), foreign = await client('admin', run + '_other'), anonymous = await client();
  const examFile = await upload(owner, 'staging-paper.txt', paper, { type: 'examination-paper' });
  const guideFile = await upload(owner, 'staging-guide.txt', guide, { type: 'examination-marking-guide' });
  const legacy = await upload(owner, 'legacy-guide.txt', guide, { folder: 'documents', type: 'examination-marking-guide' });
  const independent = await upload(owner, 'independent.txt', paper, { tenant: false, type: 'examination-paper' });
  const ordinary = await upload(owner, 'ordinary.txt', 'Synthetic course notes', { folder: 'documents' });
  pass('Authenticated tutor uploaded five disposable objects');
  for (const item of [examFile, guideFile, legacy, independent]) {
    await verifyTokenRevocation(item, item === legacy, owner, learner);
    await read(owner, item);
    if (item === independent) await deny(localAdmin, item);
    else await read(localAdmin, item);
    for (const user of [learner, peer, foreign, anonymous]) await deny(user, item);
    pass(item.filename + ' bytes and download-link permissions');
  }
  console.log('PRIVATE_OBJECTS_WITH_AUTO_TOKENS', tokenCount);
  await checkOrigin(owner, examFile);
  await read(learner, ordinary);
  await deny(foreign, ordinary);
  await deny(anonymous, ordinary);
  pass('Ordinary class document remains readable only within the institution');
  if (interactive) await browserFixture(owner, learner, examFile, guideFile);
} catch (e) {
  // Error messages from the SDK may include bearer links and account identifiers.
  console.error('STAGING_STORAGE_FAILED', String(e.code || e.name).replace(/[^\w/-]/g, ''), e.stack?.match(/test-live-examination-storage\.mjs:\d+/)?.[0] || '');
  process.exitCode = 1;
} finally {
  for (const path of objects) await cleanup(async () => {
    const file = bucket.file(path);
    await file.delete({ ignoreNotFound: true });
    assert.equal((await file.exists())[0], false);
  });
  for (const user of profiles) await cleanup(async () => {
    const rates = await db.collection('functionRateLimits').where('uid', '==', user.uid).get();
    for (const doc of rates.docs) documents.add(doc.ref.path);
  });
  for (const path of [...documents].reverse()) await cleanup(async () => {
    await db.doc(path).delete();
    assert.equal((await db.doc(path).get()).exists, false);
  });
  // A human review can exceed Firebase's recent-login window. Scope Admin
  // cleanup to the exact UID/email pairs created in this process, then verify.
  for (const { uid, email } of profiles) await cleanup(async () => {
    assert(email.startsWith(run + '_') && (await accounts.getUser(uid)).email === email);
    await accounts.deleteUser(uid);
    await assert.rejects(accounts.getUser(uid), error => error.code === 'auth/user-not-found');
  });
  for (const app of apps) await cleanup(() => deleteApp(app));
  await cleanup(() => admin.deleteApp(service));
  console.log('STORAGE_SUMMARY', { passed, objects: objects.size, accounts: profiles.length, documents: documents.size, cleanupFailures });
  if (cleanupFailures) process.exitCode = 1;
}
