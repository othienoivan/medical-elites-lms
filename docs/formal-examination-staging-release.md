# Phase 3C — staging release and audit
**No production migration or deployment is performed by this commit.**

## Release target
Approved and provisioned staging ID: `medical-elites-lms-staging`.
Production: `medical-elites-lms`. Do not use production to test staging rules.
The stacked candidate contains PRs #21–34 (all draft when checked); #31–34
have passing workflow runs, #21–30 have no verified run. Test the complete
candidate on staging before merging or releasing it. Recheck every PR head,
base, approvals and checks; resolve conflicts without force-pushing. Merging
this chain does not automatically deploy Firebase.

## Initial provisioning only (skip for the existing staging project)
From an authenticated local terminal, run `firebase login` and
`firebase projects:list`. If the approved ID is available, create the project:
```
firebase projects:create medical-elites-lms-staging --display-name "Medical Elites LMS Staging"
```
If unavailable, stop and select a new ID explicitly; update the staging
guard and config in review rather than substituting production. Create
Firestore in the intended region, enable Auth email/password, create the
default Storage bucket, register a staging web app and configure its
authorized domains. Functions and Cloud Scheduler require suitable billing
and IAM; obtain approval before linking a billing account or incurring costs.
Use dedicated staging credentials for OpenAI, Flutterwave (test mode only),
Daily and webhooks; never copy production secrets or live payment identifiers.
Use synthetic institutions, students, courses, claims and exam files only.

## Read-only examination inventory

Use the [migration and recovery checklist](examination-migration-runbook.md)
for interpreting file scope, validating backups and planning rollback.
Requires Application Default Credentials (ADC) with Firestore read and
Storage object metadata read access; Firebase CLI login alone may not
provide ADC. Use least-privileged IAM roles rather than downloading service
account private keys. Run from repo root after installing functions dependencies.
```
node scripts/audit-formal-examination-release.mjs --project medical-elites-lms-staging --bucket medical-elites-lms-staging.firebasestorage.app --confirm-read-only medical-elites-lms-staging
```
Use the actual default bucket suffix (older buckets may use appspot.com).
For production inventory only, replace project and bucket with explicitly
verified production values after authorization. No writes, blob downloads,
token rotation or URL requests are performed. Reads can incur charges.
Exit 0 = no detected issues, 2 = issues or active sessions, 1 = incomplete.
A zero is **not** a security certification. The audit is limited to
examination-referenced objects, metadata, public campaign history, submissions
and server-tracked active sessions. Fingerprints are truncated SHA-256 of
internal references; no tokens, paths, user identifiers or paper contents
are printed. Review issue counts and resolve affected rows with an authorized
operator; separately inventory unreferenced/public copies, unrelated
resource references, bucket IAM/ACL, signed URLs and legacy client-only sittings.
Do not automatically rotate tokens, delete or move objects or rewrite marks.
For each affected object, record all authorized references and ownership,
back up metadata and contents securely, re-upload untagged files privately
if required, replace URLs with private paths, revoke legacy bearer tokens
and verify old links fail while authorized tutor downloads succeed.
Cloud Storage metadata and Firestore are not atomic; run remediation during
an approved cutover and re-audit afterward.

## Examination-only staging build and deployment (only after provisioning)
Copy `.env.staging.example` to `.env.staging.local` and fill in **only**
the staging project's actual web configuration. The guard rejects missing,
mismatched or production project/domain/bucket values and overrides any
production admin email configuration. Verify the app ID/API key against the
Firebase console; these cannot be independently verified offline.
```
npm ci
npm ci --prefix functions
npm run release:check
node scripts/build-firebase-staging.mjs
node scripts/prepare-examination-staging.mjs --project medical-elites-lms-staging
```
The preparation command generates an isolated Functions source directory and
Firebase configuration. It installs from the committed Functions lockfile,
compiles source, and validates the SDK-generated manifest: exactly 25
allowlisted callable/scheduled functions, two one-minute schedules, no
extensions, no global parameters and no endpoint secret bindings. It refuses
production/mixed project identifiers and unexpected bucket names, and does not
change the production entry point, package manifest, or release config. The
temporary generated entry point intentionally clears only the reviewed unused
global secret declarations after checking the exported functions. This uses an
internal Firebase SDK API, so a dependency upgrade must pass manifest validation
before deployment. Generated files are ignored by Git. The original production
Functions entry point is unchanged.

After validating the prepared manifest, verify the staging project and billing,
and run the same guarded command with `--replace-generated --deploy` only when
authorized to deploy. It rebuilds the generated directory, verifies the frontend
asset isolation, and deploys only the allowlisted functions plus the stage
Hosting, rules and indexes; it will not deploy payment, AI or Daily functions.
It uses an explicit staging project and per-function filters; do not substitute
the production project. The script does not create any secrets.

Run the authenticated synthetic test from the repository root on authenticated
Google Cloud Shell or a Linux terminal with gcloud, Firebase CLI, project
owner-approved staging fixture permissions, enabled email/password authentication,
and the staging client config. Both live suites compare all six client settings
with Firebase's registered staging web app before creating any accounts.
```
node scripts/test-live-examination-staging.mjs --project medical-elites-lms-staging --confirm-synthetic-writes medical-elites-lms-staging
```
It creates five disposable synthetic accounts, seeds explicitly scoped fixture
records, exercises the 31 live checks including a real scheduler expiry, and
attempts to delete only its own fixture records and rate-limit entries. Any
test or cleanup error is a nonzero exit. Never run against production.
For the broader full-app staging integration test, use dedicated test secrets
and review the full-app staging configuration separately. The examination-only
deployment is not sufficient to test every LMS feature.

### Private files and authenticated browser checks

Use the staging project's default bucket and ADC. Storage rules look up the
caller's profile in Firestore. Verify that the staging Cloud Storage for
Firebase service agent has the Firebase Rules Firestore Service Agent role.
If that binding is missing, request approval for the staging service agent
only. Never relax file rules to compensate for a denied profile lookup.
An approved CORS configuration for the test portal is in
`storage-cors.staging.json`. It permits GET and HEAD only from the staging
Hosting origin. Check existing entries before any bucket configuration change.
Use the actual authenticated GET response to verify the origin, since a
successful preflight and HTTP 200 alone can still leave Chrome unable to read
the response. The staging service agent and CORS setup do not carry over
to the production bucket.

```
node scripts/test-live-examination-storage.mjs --project medical-elites-lms-staging --confirm-synthetic-writes medical-elites-lms-staging
```

The script requires staging-only Auth administration for verified cleanup
after long browser sessions. It checks an authenticated uploader, a learner, an unrelated tutor,
two institution administrators and a signed-out client. It uploads synthetic
papers, a guide, a tagged legacy file and ordinary class notes. It reports
automatically generated bearer tokens, revokes tokens on its own private
fixtures, and checks that the original synthetic legacy URL fails afterwards.
An automatic token count above zero requires review even if all rule checks
pass. The test uses the client SDK for file access, bypassing the app's
quota reservation workflow. It does not prove that upload accounting works.

To check the UI, append `--browser` in a private, unrecorded terminal. Avoid
copying disposable credentials to chat, logs or a password manager. Use only
`https://medical-elites-lms-staging.web.app`. Sign in as the test student,
open Examinations, start the synthetic paper, select A, wait for autosave,
then submit. Confirm that the score is hidden and sign out. As the test tutor,
download both originals from Examination Bank, mark the submission 1 out
of 1 and release it. Sign in again as the student and check the released
score and feedback. Sign out and enter `done` in the terminal. Check the
verified answer, release and cleanup summary. Normal cleanup also starts
after 30 minutes. A killed process or disconnected VM can prevent cleanup.
Do not leave synthetic accounts or files active after a failed check.

## Acceptance and cutover
- Synthetic staff/student matrix: enrollment vs non-enrollment; same versus
  foreign institution; registration pending/approved; public campaign and
  private exam separation; independent and tenant-owned files.
- Start/refresh/concurrent tabs, deadline, offline expiry, invalid answers,
  manual review, AI draft, released marks, student/tutor notifications.
- Validate paid course entitlements using the payment sandbox; never
  charge real accounts. Test card and mobile money selection.
- Test authenticated file downloads and explicitly test old token URLs
  using synthetic legacy staging objects; old tokens must stop working
  after remediation. Test unauthorized student and unrelated tutor access.
- Verify Scheduler, logs, error retries, backup and restore procedure,
  and both frontend/backend version compatibility.
- Reconcile legacy submissions and owners without silently modifying scores.
- Obtain tutor confirmation that browser-only sittings are finished; the
  audit cannot detect them. Schedule a maintenance window. Obtain final
  production approval, perform backups, remediation and coordinated deploy;
  re-audit, monitor and use the rollback plan in formal-examination-security.md.

Do not mark staging or production as verified unless the real cloud tests
are performed. The fixture tests do not exercise real IAM, API credentials,
token revocation, billing, Scheduler, or actual project provisioning.
