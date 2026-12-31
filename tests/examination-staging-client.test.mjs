import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { stagingClient, verifyClient } from '../scripts/examination-staging-client.mjs';

const projectId = 'medical-elites-lms-staging';
const config = {
  projectId, authDomain: projectId + '.firebaseapp.com', storageBucket: projectId + '.firebasestorage.app',
  apiKey: 'synthetic-api-key', appId: '1:123:web:abc', messagingSenderId: '123',
};
const values = {
  VITE_FIREBASE_API_KEY: config.apiKey, VITE_FIREBASE_APP_ID: config.appId, VITE_FIREBASE_PROJECT_ID: projectId,
  VITE_FIREBASE_MESSAGING_SENDER_ID: config.messagingSenderId, VITE_FIREBASE_AUTH_DOMAIN: config.authDomain,
  VITE_FIREBASE_STORAGE_BUCKET: config.storageBucket,
};

test('live fixtures compare every setting with the registered app and redact mismatches', () => {
  assert.deepEqual(verifyClient(values, config), config);
  for (const key of Object.keys(config)) {
    assert.throws(() => verifyClient(values, { ...config, [key]: 'sensitive-sentinel' }), error => {
      assert.equal(error.message, 'Registered staging app mismatch for ' + key);
      return true;
    });
  }
  assert.throws(() => verifyClient({ ...values, VITE_FIREBASE_API_KEY: 'other-project' }, config), /apiKey/);
  assert.throws(() => verifyClient(values, undefined), /mismatch/);
  assert.throws(() => verifyClient({ ...values, VITE_FIREBASE_PROJECT_ID: 'medical-elites-lms' }, config));
});

test('both live test entry points reject production before any external operation', () => {
  for (const file of ['test-live-examination-staging', 'test-live-examination-storage']) {
    const result = spawnSync(process.execPath, ['scripts/' + file + '.mjs', '--project', 'medical-elites-lms', '--confirm-synthetic-writes', 'medical-elites-lms'], { encoding: 'utf8' });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Explicit staging fixture authorization is required/);
  }
  for (const args of [[], ['--project', projectId], ['--project', projectId, '--confirm-synthetic-writes', 'medical-elites-lms']]) {
    assert.throws(() => stagingClient(args), /authorization/);
  }
});

test('browser fixture refuses to send temporary logins to a log or pipe', () => {
  const result = spawnSync(process.execPath, ['scripts/test-live-examination-storage.mjs', '--project', projectId, '--confirm-synthetic-writes', projectId, '--browser'], { encoding: 'utf8' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /private interactive terminal/);
  assert.equal(result.stdout, '');
});
