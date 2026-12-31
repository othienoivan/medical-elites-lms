import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, cpSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { examinationConfig, prepareSource, verifyManifest, scope, sourceName, configName } from '../scripts/prepare-examination-staging.mjs';

const project = 'medical-elites-lms-staging';
const read = path => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
const base = read('firebase.staging.json');
function manifestFixture() {
  return { endpoints: Object.fromEntries(scope.functions.map(name => [name, {
    platform: 'gcfv2', region: ['us-central1'], ...(scope.schedules.includes(name) ? { scheduleTrigger: { schedule: '* * * * *' } } : { callableTrigger: {} }),
  }])) };
}

test('examination deployment changes only the staging functions source and refuses production', () => {
  assert.deepEqual(examinationConfig(base, project), { ...base, functions: { ...base.functions, source: sourceName } });
  assert.throws(() => examinationConfig(base, 'medical-elites-lms'));
  assert.throws(() => examinationConfig({ ...base, hosting: { ...base.hosting, site: 'medical-elites-lms' } }, project));
  assert.equal(read('firebase.json').functions.source, 'functions');
  assert.equal(read('functions/package.json').main, 'lib/index.js');
});

test('generated package copies no production environment files and uses an explicit entry point', () => {
  const repo = mkdtempSync(join(tmpdir(), 'me-exam-staging-'));
  try {
    mkdirSync(join(repo, 'functions', 'src'), { recursive: true });
    mkdirSync(join(repo, 'scripts'));
    writeFileSync(join(repo, 'firebase.staging.json'), JSON.stringify(base));
    for (const name of ['package.json', 'package-lock.json', 'tsconfig.json']) cpSync(new URL(`../functions/${name}`, import.meta.url), join(repo, 'functions', name));
    for (const name of ['examination-staging-entry.cjs','examination-staging-scope.json']) cpSync(new URL(`../scripts/${name}`, import.meta.url), join(repo, 'scripts', name));
    writeFileSync(join(repo, 'functions', 'src', 'index.ts'), 'export {};');
    writeFileSync(join(repo, 'functions', '.env'), 'PRODUCTION_SECRET=sentinel');
    writeFileSync(join(repo, 'functions', '.npmrc'), '//registry.npmjs.org/:_authToken=sentinel');
    assert.throws(() => prepareSource({ repo, project: 'medical-elites-lms' }));
    const target = prepareSource({ repo, project });
    const generatedPackage = JSON.parse(readFileSync(join(target, 'package.json')));
    assert.equal(generatedPackage.main, 'lib/examination-staging-entry.cjs');
    assert.equal(generatedPackage.scripts.deploy, undefined);
    assert.equal(JSON.parse(readFileSync(join(repo, configName))).functions.source, sourceName);
    assert.equal(existsSync(join(target, '.env')), false);
    assert.equal(existsSync(join(target, '.npmrc')), false);
    assert.throws(() => prepareSource({ repo, project }));
    assert.equal(prepareSource({ repo, project, replace: true }), target);
    writeFileSync(join(repo, 'functions', 'src', 'secret.env'), 'sentinel');
    assert.throws(() => prepareSource({ repo, project, replace: true }), /Unexpected staging input/);
  } finally { rmSync(repo, { recursive: true, force: true }); }
});

test('staging entry point refuses production or mixed project identifiers before loading any app code', () => {
  const path = new URL('../scripts/examination-staging-entry.cjs', import.meta.url);
  for (const env of [
    { GCLOUD_PROJECT: 'medical-elites-lms', FIREBASE_CONFIG: '{}' },
    { GCLOUD_PROJECT: project, FIREBASE_CONFIG: JSON.stringify({ projectId: 'medical-elites-lms' }) },
    { GCLOUD_PROJECT: project, FIREBASE_CONFIG: JSON.stringify({ projectId: project, storageBucket: 'medical-elites-lms.appspot.com' }) },
    { GCLOUD_PROJECT: '', GOOGLE_CLOUD_PROJECT: '', FIREBASE_CONFIG: '{}' },
  ]) {
    const result = spawnSync(process.execPath, [fileURLToPath(path)], { encoding: 'utf8', env: { ...process.env, GOOGLE_CLOUD_PROJECT: '', ...env } });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Staging-only entry point: (project|bucket) mismatch/);
  }
});

test('manifest validates exact endpoint set, scheduler set, region, and absence of all secret parameters', () => {
  assert.deepEqual(verifyManifest(manifestFixture()), { endpoints: 24, schedules: 2, parameters: 0, secretBindings: 0 });
  for (const makeInvalid of [
    m => { m.endpoints.aiMarkTutorSharedContentAttempt = { callableTrigger: {} }; },
    m => { delete m.endpoints.startFormalExamination; },
    m => { m.params = [{ name: 'OPENAI_API_KEY' }]; },
    m => { m.endpoints.startFormalExamination.secretEnvironmentVariables = [{ key: 'OPENAI_API_KEY' }]; },
    m => { m.endpoints.startFormalExamination.region = ['europe-west1']; },
    m => { delete m.endpoints.finalizeExpiredFormalExaminations.scheduleTrigger; },
    m => { m.endpoints.finalizeExpiredFormalExaminations.scheduleTrigger.schedule = '0 0 * * *'; },
    m => { m.extensions = { external: {} }; },
  ]) {
    const manifest = manifestFixture(); makeInvalid(manifest);
    assert.throws(() => verifyManifest(manifest));
  }
});
