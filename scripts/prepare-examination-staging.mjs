import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parseEnv } from 'node:util';
import { STAGING_PROJECT, stagingEnvironment } from './build-firebase-staging.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
export const scope = JSON.parse(readFileSync(new URL('./examination-staging-scope.json', import.meta.url), 'utf8'));
export const sourceName = 'functions-examination-staging';
export const configName = 'firebase.examination-staging.generated.json';
const marker = '.medical-elites-generated-staging';
const markerBody = `${STAGING_PROJECT}\nexamination-only-v1\n`;

function readJson(path) { return JSON.parse(readFileSync(path, 'utf8')); }
function requireProject(project) {
  if (scope.project !== STAGING_PROJECT || project !== STAGING_PROJECT) throw Error('Only the approved staging project is allowed.');
}
export function examinationConfig(base, project = STAGING_PROJECT) {
  requireProject(project);
  if (base.hosting?.site !== project || base.hosting.public !== 'dist-staging' ||
      base.functions?.source !== 'functions' || base.functions.runtime !== 'nodejs22' ||
      base.firestore?.rules !== 'firestore.rules' || base.firestore.indexes !== 'firestore.indexes.json' ||
      base.storage?.rules !== 'storage.rules') throw Error('Unrecognized staging configuration.');
  return { ...base, functions: { ...base.functions, source: sourceName } };
}

/** Reject filesystem links in copied source so no local credentials are included. */
function assertPlainTree(path, typescriptOnly = false) {
  const stat = lstatSync(path);
  if (stat.isSymbolicLink()) throw Error('Symlink in staging source: ' + path);
  if (stat.isDirectory()) for (const item of readdirSync(path)) assertPlainTree(join(path, item), typescriptOnly);
  else if (!stat.isFile() || (typescriptOnly && !path.endsWith('.ts'))) throw Error('Unexpected staging input: ' + path);
}

export function prepareSource({ repo = root, project, replace = false } = {}) {
  requireProject(project);
  const target = join(repo, sourceName), config = join(repo, configName), original = join(repo, 'functions');
  const base = examinationConfig(readJson(join(repo, 'firebase.staging.json')), project);
  const originalPkg = readJson(join(original, 'package.json'));
  if (originalPkg.main !== 'lib/index.js' || originalPkg.engines?.node !== '22') throw Error('Unexpected production entry point/runtime.');
  assertPlainTree(join(original, 'src'), true);
  for (const name of ['package-lock.json', 'tsconfig.json', 'package.json']) assertPlainTree(join(original, name));
  if (existsSync(config) && (lstatSync(config).isSymbolicLink() || JSON.stringify(readJson(config)) !== JSON.stringify(base))) throw Error('Existing generated config does not match the staging configuration.');
  if (existsSync(target)) {
    if (!replace || lstatSync(target).isSymbolicLink() || !lstatSync(target).isDirectory() ||
        !existsSync(join(target, marker)) || lstatSync(join(target, marker)).isSymbolicLink() ||
        readFileSync(join(target, marker), 'utf8') !== markerBody) throw Error('Generated directory exists; use --replace-generated only for our generated staging output.');
    rmSync(target, { recursive: true, force: false });
  }
  mkdirSync(target);
  writeFileSync(join(target, marker), markerBody);
  for (const name of ['src', 'package-lock.json', 'tsconfig.json']) cpSync(join(original, name), join(target, name), { recursive: true });
  mkdirSync(join(target, 'lib'));
  for (const name of ['examination-staging-entry.cjs', 'examination-staging-scope.json']) {
    cpSync(join(repo, 'scripts', name), join(target, 'lib', name));
  }
  const { deploy: _productionDeploy, ...stagingScripts } = originalPkg.scripts || {};
  writeFileSync(join(target, 'package.json'), JSON.stringify({ ...originalPkg, scripts: stagingScripts, main: 'lib/examination-staging-entry.cjs' }, null, 2) + '\n');
  writeFileSync(config, JSON.stringify(base, null, 2) + '\n');
  return target;
}

export function verifyManifest(manifest) {
  const names = Object.keys(manifest.endpoints || {}).sort();
  if (JSON.stringify(names) !== JSON.stringify([...scope.functions].sort()) ||
      (manifest.params || []).length || Object.keys(manifest.extensions || {}).length) throw Error('Unexpected staging manifest scope or parameters.');
  for (const [name, endpoint] of Object.entries(manifest.endpoints)) {
    if ((endpoint.secretEnvironmentVariables || []).length || endpoint.platform !== 'gcfv2' ||
        !Array.isArray(endpoint.region) || endpoint.region.length !== 1 || endpoint.region[0] !== 'us-central1' ||
        !(scope.schedules.includes(name) ? endpoint.scheduleTrigger?.schedule === '* * * * *' : endpoint.callableTrigger)) throw Error('Unexpected staging endpoint metadata: ' + name);
  }
  const schedules = Object.entries(manifest.endpoints).filter(([, endpoint]) => endpoint.scheduleTrigger).map(([name]) => name).sort();
  if (JSON.stringify(schedules) !== JSON.stringify([...scope.schedules].sort())) throw Error('Unexpected staging scheduler scope.');
  return { endpoints: names.length, schedules: schedules.length, parameters: 0, secretBindings: 0 };
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: 'inherit', ...options });
  if (result.error || result.status !== 0) throw Error(`${command} failed: ${result.error?.message || result.status}`);
}
function npm(args, cwd) {
  run(process.platform === 'win32' ? 'npm.cmd' : 'npm', args, { cwd, shell: process.platform === 'win32' });
}
export function checkGeneratedManifest({ repo = root, project, dependencyDirectory } = {}) {
  requireProject(project);
  const target = join(repo, sourceName), manifestPath = join(target, '.staging-manifest.json');
  const firebaseConfig = JSON.stringify({ projectId: project, storageBucket: `${project}.firebasestorage.app` });
  const dependencies = dependencyDirectory || join(target, 'node_modules');
  const sdk = join(dependencies, 'firebase-functions', 'lib', 'bin', 'firebase-functions.js');
  const env = { ...process.env, FIREBASE_CONFIG: firebaseConfig, GCLOUD_PROJECT: project, GOOGLE_CLOUD_PROJECT: project, FUNCTIONS_MANIFEST_OUTPUT_PATH: manifestPath };
  // No manifest is reused; Firebase SDK generates it from the exact compiled staged entry point.
  try {
    run(process.execPath, [sdk], { cwd: target, env: { ...env, ...(dependencyDirectory ? { NODE_PATH: dependencyDirectory } : {}) } });
    return verifyManifest(readJson(manifestPath));
  } finally { if (existsSync(manifestPath)) rmSync(manifestPath); }
}

function verifyFrontend(project) {
  const env = stagingEnvironment(parseEnv(readFileSync(join(root, '.env.staging.local'), 'utf8')), project);
  const assets = join(root, 'dist-staging', 'assets');
  const files = readdirSync(assets).filter(name => name.endsWith('.js'));
  const content = files.map(name => readFileSync(join(assets, name), 'utf8')).join('\n');
  if (!existsSync(join(root, 'dist-staging', 'index.html')) || !content.includes(env.VITE_FIREBASE_AUTH_DOMAIN) ||
      !content.includes(env.VITE_FIREBASE_STORAGE_BUCKET) || /medical-elites-lms\.(?:firebaseapp\.com|appspot\.com|firebasestorage\.app)/.test(content)) throw Error('Staging frontend assets failed project isolation check.');
}

function main() {
  const args = process.argv.slice(2);
  const projectIndex = args.indexOf('--project');
  const project = args[projectIndex + 1];
  if (projectIndex < 0 || args.some((arg, i) => i !== projectIndex && i !== projectIndex + 1 && !['--replace-generated', '--deploy'].includes(arg))) throw Error('Usage: node scripts/prepare-examination-staging.mjs --project medical-elites-lms-staging [--replace-generated] [--deploy]');
  requireProject(project);
  const target = prepareSource({ project, replace: args.includes('--replace-generated') });
  npm(['ci', '--no-audit', '--no-fund'], target);
  npm(['run', 'build'], target);
  const result = checkGeneratedManifest({ project });
  console.log('Verified staging manifest:', result);
  if (args.includes('--deploy')) {
    verifyFrontend(project);
    // Explicit per-function filters prevent deletion of unrelated staging functions.
    const only = ['firestore', 'storage', 'hosting', ...scope.functions.map(name => `functions:${name}`)].join(',');
    run(process.platform === 'win32' ? 'firebase.cmd' : 'firebase', ['deploy', '--non-interactive', '--project', project, '--config', configName, '--only', only], { cwd: root, shell: process.platform === 'win32' });
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { main(); } catch (error) { console.error('Examination staging refused: ' + error.message); process.exitCode = 1; }
}
