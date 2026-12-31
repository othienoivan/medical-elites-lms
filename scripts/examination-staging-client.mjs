import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { STAGING_PROJECT, stagingEnvironment } from './build-firebase-staging.mjs';

const keys = {
  apiKey: 'API_KEY', authDomain: 'AUTH_DOMAIN', projectId: 'PROJECT_ID',
  storageBucket: 'STORAGE_BUCKET', messagingSenderId: 'MESSAGING_SENDER_ID', appId: 'APP_ID',
};

// A matching projectId alone cannot protect signUp. Identity Toolkit selects the
// Firebase Auth project by API key. Compare every field with the registered app.
export function verifyClient(values, registered) {
  const env = stagingEnvironment(values);
  const config = {};
  for (const [key, suffix] of Object.entries(keys)) {
    const expected = env['VITE_FIREBASE_' + suffix];
    if (!registered?.[key] || String(registered[key]) !== expected) {
      throw Error('Registered staging app mismatch for ' + key);
    }
    config[key] = expected;
  }
  return config;
}

export function stagingClient(args) {
  const expected = ['--project', STAGING_PROJECT, '--confirm-synthetic-writes', STAGING_PROJECT];
  if (JSON.stringify(args) !== JSON.stringify(expected)) throw Error('Explicit staging fixture authorization is required.');
  if (['FIRESTORE_EMULATOR_HOST', 'FIREBASE_AUTH_EMULATOR_HOST', 'FIREBASE_STORAGE_EMULATOR_HOST', 'STORAGE_EMULATOR_HOST'].some(k => process.env[k])) {
    throw Error('Refusing a mixed live/emulator environment.');
  }
  const options = { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] };
  if (execFileSync('gcloud', ['config', 'get-value', 'project'], options).trim() !== STAGING_PROJECT) {
    throw Error('Active gcloud project must be staging.');
  }
  const env = stagingEnvironment(parseEnv(readFileSync('.env.staging.local', 'utf8')));
  const sdk = execFileSync('firebase', [
    'apps:sdkconfig', 'WEB', env.VITE_FIREBASE_APP_ID, '--project', STAGING_PROJECT, '--non-interactive', '--json',
  ], options);
  return verifyClient(env, JSON.parse(sdk).result?.sdkConfig);
}
