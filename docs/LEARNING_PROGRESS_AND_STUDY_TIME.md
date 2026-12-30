# Learning progress and active study time

Student: My Course Units and individual course detail display completion of published lessons, using the same existing enrollment completion IDs. No time-based automatic completion and no reset of existing progress.

Tutor: Learning Progress (sidebar), select an owned/assigned course, expand students to module and lesson rows. Totals are sums of milliseconds for current published lessons. Explicit enrolled auth-linked students appear even with zero tracked time. Legacy unlinked learners and students without identifiable enrollment appear only once qualifying activity is recorded. No historical study time is inferred.

Tracking: the lesson page sends bounded active-interval estimates approximately every 45 seconds, and on route changes where possible. Hidden tabs stop; 2 minutes without interaction stops tracking unless visible native media is playing. Embedded/iframe content, offline work, network loss, abrupt browser close and large client clock skew can undercount. Server clips overlapping/replayed intervals against a per-user transaction cursor. Estimates are not attendance verification; an authenticated client can misrepresent its activity within the server interval bounds.

Authorization: callable functions validate the active profile role, course assignment/enrollment or active marketplace entitlement, publication, sequential lesson unlocking and institution/tenant scope when populated. Tutor accesses only courses they explicitly own or are assigned to, not institution-wide rosters. Cross-institution profiles are excluded from tutor analytics when explicitly different. Link claims are not trusted for course fields; server reads registration link records. No new client-accessible Firestore collections or rules. Server-only collections: studentLessonStudy and studentStudyCursors.

## Verification and deployment
Run `npm --prefix functions run build`, `npm run build`, `node --test tests/learning-analytics.test.mjs`, and `npm test`. Review any failures against the exact parent. Before production, verify with actual student/tutor accounts: partially complete unit; complete published lesson and refresh progress; stay on lesson >45s; switch lesson and check rollups; hide/idle tab; open two tabs; confirm another tutor is denied; confirm notes access still works. Test representative legacy IDs and marketplace courses. No separate Firestore rules or index deployment is needed for these single-field queries.

Deploy only after approval and verification:
```
firebase deploy --only functions:recordLessonStudyTime,functions:getStudentCourseProgress,functions:getTutorLearningAnalytics --project medical-elites-lms
firebase deploy --only hosting --project medical-elites-lms
```

For larger cohorts, paginate the tutor report and monitor server rate limits and read costs before expanding use. The initial report loads all eligible course learners.
