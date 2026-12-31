# Phase 3B — formal examination security
This is a staged release candidate, stacked on Phase 3A, not a production release.

## Scope and invariants
- Student catalogue and results are callable projections; full examination
  documents and raw submissions/reviews are not student readable. Papers
  are delivered after a trusted session starts, never via catalogue metadata.
- The profile, approved claims, course access and programme/institution
  context are checked server-side. Legacy programme-only learners with no
  institution match on an institution-scoped paper require a verified
  registration or course assignment. Repair ambiguous legacy metadata
  rather than granting broad access.
- One formal sitting per student per paper (the previous UI allowed one).
  Server timestamps and deadlines are immutable; refreshed/multiple tabs
  resume one session. The current browser does not implement an enforceable
  proctoring system; fullscreen/visibility events are client-reported.
- An immutable parsed question snapshot and total marks are captured on
  start. Saved answers must match canonical question identifiers. At expiry
  only server-saved answers count; one-minute scheduled finalization
  records incomplete submissions; failed expiry transactions retry after
  five minutes and log the affected session ID. If the paper is unpublished,
  ownership changes or access is revoked, staff must review the blocked session.
- Tutor review and AI suggestions are separate from released results.
  A server transaction verifies the original examination owner and score
  bounds, reviews before release, and prevents silent changes to released
  marks. Existing notification triggers still run on submission and release.
- Private sitting and publicly shared campaigns are mutually exclusive per
  examination document. A tutor must explicitly acknowledge public sharing;
  any old campaign history (including disabled links) prevents using that
  document in the private engine. Create distinct papers for public use,
  not duplicate copies of a confidential question set.
- New paper/guide uploads use a private folder and no stored bearer URLs.
  Tagged legacy objects are also restricted by Storage rules. Tutors use
  authenticated downloads; existing known paths are used instead of tokens.
  Unrelated tutors are denied; institution admins can read tenant-owned
  private files, independent files require the uploader. Assigned staff
  who need a private original should request it from the uploader.

## Release blockers and legacy remediation
1. Verify previous PRs and merge in order. Deploy to an isolated staging
   Firebase project with the full matching frontend, Functions, Firestore
   and Storage rules. Finish existing live examinations before cutover:
   old clients write directly and their untrusted timers cannot be migrated.
2. Inventory legacy examination documents and referenced Storage objects
   without printing download tokens. Existing Firebase bearer URLs can
   bypass Security Rules: revoke/rotate the historical download tokens,
   replace/re-upload untagged files in the protected folder, and retire
   old public copies after confirming other authorized references. Verify
   tutor download and deny student access in a real staging bucket. No
   token rotation or production migration is performed by this code.
3. Inspect existing submissions for invalid owners, duplicate records and
   scores beyond canonical total. Investigate old pending/rejected claims
   with polluted assignments. Do not overwrite historical marks blindly.
4. Test the staging flows for course and programme assignment, paid course
   access, institution isolation, public campaign creation, secure paper
   delivery, refresh, offline expiry, mobile/desktop fullscreen, notification,
   AI draft review and release. Verify Scheduler IAM, billing, logging and
   retry monitoring. Storage CORS must allow authenticated downloads on
   the permitted hosts.
5. After backup/recovery validation and production approval, build and
   deploy the coordinated release. Targeted Functions for Phase 3B:
   getStudentExaminationCatalogue, getStudentFormalExamination,
   getStudentFormalExaminationResults, startFormalExamination,
   saveFormalExaminationAnswers, submitFormalExamination,
   finalizeExpiredFormalExaminations, reviewFormalExamination,
   createTutorContentShareLink, captureTutorLeadAndOpenContent,
   getTutorSharedContentResult. Include firestore:rules, storage and hosting.
   Phase 1–3A prerequisites must already be deployed; otherwise deploy
   those coordinated changes as well. Do not deploy only the new rules.
6. Rollback must account for all open sessions and avoid restoring raw
   student reads or untrusted submission writes during active sittings.

No production data, security rules, tokens, or Firebase services were changed.
