/** Guard against Vite's .env.local fallback silently pointing staging at production. */
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
export const STAGING_PROJECT = 'medical-elites-lms-staging';
const keys = ['API_KEY','AUTH_DOMAIN','PROJECT_ID','STORAGE_BUCKET','MESSAGING_SENDER_ID','APP_ID'];
export function stagingEnvironment(values, project = STAGING_PROJECT) {
  if (project !== STAGING_PROJECT) throw Error('Staging target must be the approved project; never production.');
  const env = {};
  for (const suffix of keys) {
    const key = 'VITE_FIREBASE_' + suffix;
    const value = values[key]?.trim();
    if (!value || /^(your_|your-)/i.test(value)) throw Error('Missing staging setting: ' + key);
    env[key] = value;
  }
  if (env.VITE_FIREBASE_PROJECT_ID !== project || env.VITE_FIREBASE_AUTH_DOMAIN !== project + '.firebaseapp.com' ||
    ![project + '.appspot.com',project + '.firebasestorage.app'].includes(env.VITE_FIREBASE_STORAGE_BUCKET))
    throw Error('Staging project, auth domain or bucket mismatch.');
  const sender = env.VITE_FIREBASE_MESSAGING_SENDER_ID;
  if (!/^\d+$/.test(sender) || !env.VITE_FIREBASE_APP_ID.startsWith('1:' + sender + ':web:')) throw Error('Staging app and sender mismatch.');
  // Explicit values override .env.local and shell settings. No fallback to production admin configuration.
  env.VITE_FOUNDER_EMAIL = values.VITE_FOUNDER_EMAIL || '';
  env.VITE_PLATFORM_SUPER_ADMIN_EMAILS = values.VITE_PLATFORM_SUPER_ADMIN_EMAILS || '';
  env.VITE_ALLOW_PUBLIC_TUTOR_REGISTRATION = 'false';
  return env;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const env = stagingEnvironment(parseEnv(readFileSync('.env.staging.local', 'utf8')));
    const result = spawnSync(process.execPath, ['node_modules/typescript/bin/tsc','-b'], {stdio:'inherit'});
    if (result.status !== 0) process.exit(result.status || 1);
    const build = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js','build','--mode','staging','--outDir','dist-staging'], {stdio:'inherit',env:{...process.env,...env}});
    process.exit(build.status === null ? 1 : build.status);
  } catch (err) { console.error('Staging build refused: ' + err.message); process.exit(1); }
}
