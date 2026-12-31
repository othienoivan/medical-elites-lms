# Phase 3C — staging release and audit
**No live migration or deployment is performed by this commit.**

## Release target
Approved staging ID: `medical-elites-lms-staging` (availability not yet verified).
Production: `medical-elites-lms`. Do not use production to test staging rules.
The stacked candidate contains PRs #21–34 (all draft when checked); #31–34
have passing workflow runs, #21–30 have no verified run. Test the complete
candidate on staging before merging or releasing it. Recheck every PR head,
base, approvals and checks; resolve conflicts without force-pushing. Merging
this chain does not automatically deploy Firebase.

## Provisioning (authorized operator)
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

## Staging build and deployment (only after provisioning)
Copy `.env.staging.example` to `.env.staging.local` and fill in **only**
the staging project's actual web configuration. The guard rejects missing,
mismatched or production project/domain/bucket values and overrides any
production admin email configuration. Verify the app ID/API key against the
Firebase console; these cannot be independently verified offline.
```
npm ci
npm ci --prefix functions
npm run release:check
npm --prefix functions run build
node scripts/build-firebase-staging.mjs
firebase deploy --config firebase.staging.json --project medical-elites-lms-staging --only firestore,storage,functions,hosting
```
Verify `firebase projects:list` and the new staging project's billing and
test secrets first. The build outputs to `dist-staging`; never deploy
that config with the production project. Deployment brings the full
candidate, prerequisite functions and indexes together, not solely Phase 3B.
Run Storage CORS, IAM and Scheduler checks in the real staging bucket.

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
