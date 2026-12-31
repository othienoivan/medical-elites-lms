import test from 'node:test';
import assert from 'node:assert/strict';
import { buildUploadMetadata } from '../src/utils/uploadMetadata.ts';

const input = { uploaderUid: 'tutor-a', uploadFolder: 'pdfs', originalFileName: 'notes.pdf', storageReservationId: 'reservation-a', tenantId: 'school-a' };
const customMetadata = { uploaderUid: 'tutor-b', uploadFolder: 'videos', originalFileName: 'spoof.pdf', storageReservationId: 'reservation-b', tenantId: 'school-b', firebaseStorageDownloadTokens: 'caller-token', lessonId: 'lesson-1' };

test('caller metadata cannot replace upload identity, reservation or download token', () => {
  assert.deepEqual(buildUploadMetadata({ ...input, customMetadata }), { ...input, lessonId: 'lesson-1' });
});
test('a personal upload cannot acquire a caller-supplied tenant identifier', () => {
  const { tenantId, ...owned } = input;
  assert.deepEqual(buildUploadMetadata({ ...input, tenantId: null, customMetadata }), { ...owned, lessonId: 'lesson-1' });
});
test('uploads without custom metadata preserve all trusted fields', () => {
  assert.deepEqual(buildUploadMetadata(input), input);
});
