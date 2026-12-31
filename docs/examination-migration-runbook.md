# Examination migration and recovery

This is a release checklist. The repository contains a read-only inventory and
a synthetic staging rehearsal. Neither is a production migration command.

## Decide whether to proceed

1. Verify the project and default bucket independently. Run the inventory in
   `formal-examination-staging-release.md` with an explicit project, matching
   bucket and read-only confirmation. Keep the output in restricted operator
   storage. The CLI reads selected document fields and object metadata only.
   Run it again immediately before cutover. It is a paged inventory, not a
   transactional snapshot across services.
2. Stop for any incomplete read, active sitting, missing backup or unresolved
   ownership decision. Ask tutors to confirm legacy browser-only sittings have
   finished. Pause new starts, releases, uploads and edits during cutover.
   Do not copy real exams, learners or submissions into staging.
3. Review `review.fileScopes` per file, `review.ownerEvidence` per exam,
   and `review.crossChecks` per exam with exactly one corroborated file tenant.
   These are overlapping groups. A UID, a matching filename, an email address
   or a current staff assignment alone cannot establish historical ownership.
   Compare authorized institution records, tutor assignment history, course
   records and upload provenance. Resolve any institution ID to tenant ID
   mapping before proposing a change. Do not default to the current tenant.
4. Separate all public-campaign history, including disabled links. Retire a
   publicly exposed assessment from confidential use. Commission a distinct
   question set. Revoking a URL cannot retract previously distributed copies.
5. Match orphan submissions against original assessment records or verified
   backups. Preserve the original student, timestamp, score, feedback and
   release status. Keep unresolved rows intact for review. Do not infer a
   parent exam from title or course alone.
6. Review every other consumer of each object, including shared copies,
   library and marketplace resources, signed URLs, object ACLs and bucket
   grants. Confirm private uploads cannot silently create lasting bearer
   access. The staging script removes tokens from its fixtures itself and
   cannot certify that the live upload pipeline removes them.

## Back up before any production write

Obtain explicit approval for the destination, scope, cost and retention. Use
restricted recovery storage with no public or application-client access.
Verify least-privilege access, location compatibility, encryption and retention.
Record who can restore the backup. Soft deletion and short version history
alone do not provide a verified recovery point.

- Back up Firestore with the approved native mechanism. Include examinations,
  submissions, reviews, session and delivery records, sharing history and
  the ownership and enrollment references needed to interpret them.
- Independently back up each referenced object at its exact generation.
  Verify size and checksum after copying. Retain source generation and
  metageneration, Firestore update times, the corresponding private restore
  paths, safe content metadata and the approved owner mapping in a restricted
  recovery manifest. Treat raw backups as sensitive. Never publish object
  paths, account IDs, student data or bearer URLs in review logs.
- Validate a restore into an authorized, isolated recovery environment with
  outbound integrations disabled. Check record counts, references, checksums
  and scores. Record the restore result and backup identifiers in the change
  record. Obtain separate release approval before changing production.

## Rehearse with synthetic staging fixtures

Run the guarded Storage test documented in `formal-examination-staging-release.md`.
It snapshots a generated guide in memory, verifies a private copy, tests
precondition failures, revokes the synthetic token and changes a draft's
pointer. It then restores the bytes to a different private path, verifies
owner access and learner denial, and checks the earlier link is still denied.
This exercises a single-file recovery, not a full Firestore restore.

## Cutover and rollback gates

For each approved object, prepare a private replacement with a create-only
generation precondition. Copy only approved metadata. Verify owner access,
unrelated tutor and learner denial, byte equality and absence of bearer tokens.
Check the original object generation and metageneration before removing
tokens. Update only approved pointer fields with a Firestore update-time
precondition. Keep a restricted journal of each successful step. If any
version has changed, stop and reconcile before retrying. Firestore and
Storage do not commit atomically.

On failure, keep access paused. Recover bytes to a fresh private path and
repoint only affected fields against the last verified update time. Do not
restore a revoked token or replay a full old document over newer marks. Retest
authorization, old-link denial, unrelated resources and historical scores.
Compare a fresh inventory to approved exceptions, then reopen only after sign-off.
