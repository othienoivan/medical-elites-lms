import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const require = createRequire(import.meta.url);

test('an outbound protected route carries the guest deep link without storing a prior account destination', () => {
  const code = ts.transpileModule(read('src/components/ProtectedRoute.tsx'), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  const location = { pathname: '/examinations/synthetic', search: '?source=portal' };
  const modules = {
    'react/jsx-runtime': require('react/jsx-runtime'),
    'react-router-dom': { Navigate: () => null, useLocation: () => location },
    '../hooks/useAuth': { __esModule: true, default: () => ({ currentUser: null, loading: false }) },
  };
  const noWrites = { setItem() { assert.fail('Sign-out must not persist the outgoing private URL'); } };
  new Function('exports', 'require', 'sessionStorage', code)(exports, id => modules[id], noWrites);
  const redirect = exports.default({ children: null });
  assert.equal(redirect.props.to, '/login?redirect=' + encodeURIComponent(location.pathname + location.search));
  assert.equal(redirect.props.replace, true);
  const login = read('src/pages/LoginPage.tsx');
  assert.doesNotMatch(login, /sessionStorage\.setItem\("redirectAfterLogin"/);
  assert.match(login, /searchParams\.get\("redirect"\)/);
  assert.match(read('src/contexts/AuthContext.tsx'), /previousUid && previousUid !== user\?\.uid[\s\S]*?removeItem\("redirectAfterLogin"\)/);
});

test('marking uses an explicit score and feedback form, and blocks release during editing', () => {
  const source = read('src/pages/ExaminationSubmissionsPage.tsx');
  assert.doesNotMatch(source, /\bprompt\(/);
  assert.match(source, /name="score" type="number" required min=\{0\} max=\{item.totalMarks\}/);
  assert.match(source, /name="feedback" rows=\{4\} maxLength=\{12000\}/);
  assert.match(source, /!raw \|\| !Number.isFinite\(score\)/);
  assert.match(source, /markExaminationSubmission\(item.id, score, item.totalMarks, feedback\)/);
  assert.match(source, /disabled=\{[^}]*editingId[^}]*item.status !== "marked"[^}]*item.released\}/);
  assert.match(source, /onClick=\{\(\) => setEditingId\(null\)\}>Cancel/);
});

test('the isolated bucket CORS file grants reads only to the staging Hosting origin', () => {
  const policy = JSON.parse(read('storage-cors.staging.json'));
  assert.equal(policy.length, 1);
  assert.deepEqual(policy[0].origin, ['https://medical-elites-lms-staging.web.app']);
  assert.deepEqual(policy[0].method, ['GET', 'HEAD']);
  assert(!read('storage-cors.json').includes('medical-elites-lms-staging'));
});

test('paper and guide downloads prefer private paths even when no legacy URL remains', () => {
  const details = read('src/pages/ExaminationDetailsPage.tsx');
  assert.match(details, /const path = paper \? examination.uploadedExamFilePath : examination.uploadedMarkingGuideFilePath/);
  assert.match(details, /if \(path \|\| url\)/);
  assert.ok(details.includes('path ? `private-storage:${path}` : url'));
  assert.match(details, /role="status"/);
  assert.match(details, /role="alert"/);
  const downloader = read('src/utils/examinationDownloads.ts');
  const privateBranch = downloader.slice(downloader.indexOf('if (url.startsWith("private-storage:")'), downloader.indexOf('const response = await fetch(url)'));
  assert.match(privateBranch, /await getBlob\(ref\(storage/);
  assert.doesNotMatch(privateBranch, /getDownloadURL|window.open/);
});

test('legacy exam destinations are ignored on login and registration, explicit deep links still work', async () => {
  const { safeStoredRedirect, safeInternalRedirect } = await import('../src/utils/safeRedirect.ts');
  for (const link of ['/examinations', '/examinations/paper', '/tutor/exams/secret/builder', '/tutor/exam-submissions?course=a']) {
    assert.equal(safeStoredRedirect(link, '/dashboard'), '/dashboard');
    assert.equal(safeStoredRedirect(link, ''), '');
    assert.equal(safeInternalRedirect(link, '/dashboard'), link);
  }
  for (const link of ['/seminar?join=abc', '/open-live/test', '/tutor/questions/new']) {
    assert.equal(safeStoredRedirect(link, '/dashboard'), link);
  }
  for (const link of [null, '', '//invalid.example', 'https://invalid.example']) {
    assert.equal(safeStoredRedirect(link, '/dashboard'), '/dashboard');
  }
});
