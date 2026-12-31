# Phase 3A — timed quiz sessions release checklist

Scope: the quiz/assessment engine (including timed lesson and module quizzes),
not the separate uploaded formal examination engine.

- A successful full learner question-package request creates or resumes one
  server-owned session. Metadata and password validation alone do not start it.
  A Firestore transaction determines attempts, course access and deadline.
- The session's deadline is the configured duration bounded by the availability
  closing time unless late submission is enabled. It survives refresh,
  navigation, browser-clock changes and reopening. The browser clock is only
  a display approximation; the backend decides whether a response is late.
- A dedicated callable validates answer keys and saves only before the deadline.
  At expiry the normal submission handler grades the last server-saved answers,
  not the final browser payload. The scheduled worker retries expired sessions,
  including disconnected learners, using the same transaction as manual
  submission. A session ID prevents retake/replay collisions; repeated
  submissions of the same completed session return the recorded response.
- Server-only Firestore session documents are denied to all browser clients.
  Published quiz question/mark changes are detected at resume/finalization;
  do not edit a quiz while it has active sittings. A conflicting session requires
  staff review rather than silently re-marking. Failed scheduled finalizations
  are logged by document ID and retried after five minutes.
- Scheduled expiry records subjective work as pending tutor review. Unlike an
  online manual submission, it does not invoke the AI marking callable from
  the browser. Tutors can review those attempts normally.
- Only server-acknowledged answers can count if the browser is disconnected
  or the deadline passes. Save status is visible; allow for network latency.
  The server worker polls once per minute (not an exact instant guarantee).
  Old untimed drafts remain supported. Old timed client drafts cannot be trusted
  as session start timestamps or final answers; finish existing sittings before
  deploying. Old cached clients that do not send a session ID will be rejected.

## Staging and release
1. Merge the Phase 1 and 2 prerequisites in order, then this branch.
2. Create/verify an isolated Firebase staging project and verified production
   backup and rollback plan; do not use live students for tests.
3. Deploy matching functions, frontend, and rules together in a maintenance
   window without active timed sittings. Confirm Cloud Scheduler, IAM, billing
   and logs for the expiry worker. CI/emulator invocation does not prove live
   Scheduler deployment or delivery.
4. Verify password, no-password, purchased courses, enrollment revocation,
   timed and untimed quizzes, refresh, duplicate/parallel tabs, disconnect and
   expiry, late payload rejection, tutor review, results and retakes. Verify
   monitoring of finalization retries and cost/load at expected class sizes.
5. Targeted deployment (only after staging and approval; Phase 1/2 must already
   be deployed together):
   `firebase deploy --project medical-elites-lms --only functions:getStudentAssessmentPackage,functions:submitQuizAttempt,functions:saveTimedAssessmentAnswers,functions:finalizeExpiredAssessmentSessions,firestore:rules,hosting`
   If Phase 2 is not deployed, follow its complete release checklist instead.
6. Before rollback, stop new timed starts and account for open sessions; never
   revert to trusting browser-supplied timed answers mid-examination.

## Remaining work
The formal examination engine currently has a separate browser submission
path and reads published examination records. Its session and result/marking
guide access must be redesigned together; this release does not harden that
path. The legacy enrollment reconciliation, institution isolation audit,
storage quota enforcement, backup/restore exercises and operational audit
trails also remain separate work. No production data or settings are changed.
