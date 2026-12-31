# Academic integrity release checklist

This is a staged release candidate and must not be deployed piecemeal. The student
catalogue and sitting now use projected callable responses instead of reading
raw quiz documents; the Firestore rules deny student reads of raw quiz and
question documents. The revised submit endpoint ignores client score fields and
grades against the stored question bank. The new registration approval callable
atomically grants access after approval. New and existing approved links use a
read-only directory; rejected requests cannot be reopened by the learner.

## Deployment requirements
- Review and merge the Phase 1 baseline and this branch in order.
- Run regressions, frontend build, Functions typecheck and disposable Auth /
  Firestore emulator checks. CI includes a demo-only rules job.
- Verify representative existing quizzes have linked, scoped question documents
  (older quizzes with missing or unscoped questions fail closed). Check password
  protected, timed, objective, mixed and subjective assessments on a staging
  project. Verify instant feedback, result release, extra attempts, mastery
  retakes and marketplace learners.
- Review existing pending/rejected claims, user/student arrays and memberships
  and reconcile with approved enrollment/purchase records before applying
  rules to production. Do not remove existing access based on ambiguous records
  without confirming entitlement. Review legacy links without canonical owner,
  legacy student identity linkage and existing institution-owned approvals.
- Test registration links for independent tutors, institution admins, tutors
  teaching across institutions, and automatic course allocation. Confirm
  existing inactive/withdrawn enrollment rows are not reactivated.
- Stage Functions and Hosting together and activate the new rules in a
  controlled release window after the new frontend is available; old cached
  frontend bundles cannot read the raw collections after rules tighten.
  Coordinate app-version/cache refresh, rollback and a verified backup.
- The broad legacy Enrollment Manager read/write policies, old academic
  data cleanup, storage-quota reservations, complete result-visibility
  enforcement, durable server-side assessment sessions/time limits,
  and disaster recovery remain separate work. No production data was migrated,
  no credentials were altered and no Firebase deployment was performed.

The emulator checks use an explicitly disposable demo project and exercise the
actual rules engine, not the production dataset. Callable behavior tests use
mocked Firestore transactions and do not replace a full staging smoke test.
