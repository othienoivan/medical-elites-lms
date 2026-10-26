import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("seminar manager exposes the approved workflow and route", async () => {
  const [page, router, layout] = await Promise.all([
    readFile("src/pages/SeminarManagementPage.tsx", "utf8"),
    readFile("src/routes/AppRouter.tsx", "utf8"),
    readFile("src/components/layout/TutorLayout.tsx", "utf8"),
  ]);
  assert.match(router, /path="\/seminar"/);
  assert.match(layout, /Seminar Management/);
  for (const section of ["schedule", "tasks", "attendance", "scores", "budget"])
    assert.match(page, new RegExp(section));
  assert.match(page, /2-8 November 2026/);
  assert.match(page, /11 programmes/);
  assert.match(page, /80%\s+of assigned\s+sessions/);
  assert.match(page, /Changes are retained in this browser/);
});

test("seminar manager supports shared Firestore persistence with restricted rules", async () => {
  const [page, service, rules] = await Promise.all([
    readFile("src/pages/SeminarManagementPage.tsx", "utf8"),
    readFile("src/firebase/seminars.ts", "utf8"),
    readFile("firestore.rules", "utf8"),
  ]);
  assert.match(page, /Save shared data/);
  assert.match(service, /collection|"seminars"/);
  assert.match(service, /committeeUids/);
  assert.match(page, /`\$\{STORE_KEY\}-\$\{seminarId\}`/);
  assert.match(rules, /match \/seminars\/\{seminarId\}/);
  assert.match(
    rules,
    /request\.resource\.data\.ownerUid == request\.auth\.uid/,
  );
});

test("seminar competition supports the 35/65 official scoring model without audience scoring", async () => {
  const [manager, live, service, routes, rules] = await Promise.all([
    readFile("src/pages/SeminarCompetitionManagerPage.tsx", "utf8"),
    readFile("src/pages/SeminarLivePage.tsx", "utf8"),
    readFile("src/firebase/seminarCompetition.ts", "utf8"),
    readFile("src/routes/AppRouter.tsx", "utf8"),
    readFile("firestore.rules", "utf8"),
  ]);
  assert.match(routes, /\/seminar\/:seminarId\/competition/);
  assert.match(routes, /\/seminar\/:seminarId\/live/);
  assert.match(manager, /Questions/);
  assert.match(manager, /Marking guide/);
  assert.match(manager, /Save checklist \/ rubric/);
  assert.match(manager, /Departmental competition/);
  assert.match(manager, /Interdepartmental competition/);
  assert.match(manager, /exactly five team-member names/i);
  assert.match(manager, /limited to three teams of five/);
  assert.match(manager, /one team from each of the five departments/);
  assert.match(live, /View released judge checklists/);
  assert.match(live, /Theory.*\/35/);
  assert.match(live, /judgeAverage/);
  assert.doesNotMatch(live, /Audience scoring/);
  assert.doesNotMatch(live, /Public questions and scoring resources/);
  assert.match(rules, /match \/seminarJudgeScores/);
  assert.match(rules, /request\.resource\.data\.userId == request\.auth\.uid/);
});

test("seminar hub creates and lists independently owned dynamic events", async () => {
  const [hub, service, competition, functions, routes, rules] =
    await Promise.all([
      readFile("src/pages/SeminarHubPage.tsx", "utf8"),
      readFile("src/firebase/seminars.ts", "utf8"),
      readFile("src/firebase/seminarCompetition.ts", "utf8"),
      readFile("functions/src/index.ts", "utf8"),
      readFile("src/routes/AppRouter.tsx", "utf8"),
      readFile("firestore.rules", "utf8"),
    ]);
  assert.match(hub, /createSeminar/);
  assert.match(hub, /`\/seminar\/\$\{id\}`/);
  assert.match(service, /doc\(collection\(db,"seminars"\)\)/);
  assert.match(service, /where\("ownerUid","==",userId\)/);
  assert.match(service, /where\("committeeUids","array-contains",userId\)/);
  assert.match(rules, /allow get, list/);
  assert.doesNotMatch(service, /kawempe-2026/);
  assert.doesNotMatch(competition, /kawempe-2026/);
  assert.doesNotMatch(rules, /kawempe-2026/);
  assert.match(routes, /path="\/seminar\/:seminarId"/);
  assert.match(functions, /`\$\{seminarId\}_\$\{memberUid\}`/);
  assert.match(
    competition,
    /`\$\{seminarId\}_\$\{input\.participantId\}_\$\{input\.judgeUid\}`/,
  );
});

test("seminar owner can authorise committee members and assign tracked responsibilities", async () => {
  const [page, service, functions, rules] = await Promise.all([
    readFile("src/pages/SeminarManagementPage.tsx", "utf8"),
    readFile("src/firebase/seminars.ts", "utf8"),
    readFile("functions/src/index.ts", "utf8"),
    readFile("firestore.rules", "utf8"),
  ]);
  assert.match(page, /Authorise committee members/);
  assert.match(page, /Assign committee tasks/);
  assert.match(page, /Revoke access/);
  assert.match(page, /View all 19 role templates/);
  assert.match(page, /Competition and Assessment Coordinator/);
  assert.match(page, /ICT and Technical Support Coordinator/);
  assert.match(page, /Programme Student Representative/);
  assert.match(service, /findCommitteeCandidate/);
  assert.match(service, /authoriseSeminarCommitteeMember/);
  assert.match(service, /revokeSeminarCommitteeMember/);
  assert.doesNotMatch(service, /getDoc\(legacy\)/);
  assert.match(functions, /FieldValue\.arrayUnion\(memberUid\)/);
  assert.match(functions, /FieldValue\.arrayRemove\(memberUid\)/);
  assert.match(functions, /db\.batch\(\)/);
  assert.match(rules, /match \/seminarCommittee\/\{memberId\}/);
  assert.match(rules, /match \/seminarCommitteeTasks\/\{taskId\}/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(\['status','updatedAt'\]\)/);
});

test("seminar ownership and committee access do not require institution membership", async () => {
  const [page, service, functions, rules] = await Promise.all([
    readFile("src/pages/SeminarManagementPage.tsx", "utf8"),
    readFile("src/firebase/seminars.ts", "utf8"),
    readFile("functions/src/index.ts", "utf8"),
    readFile("firestore.rules", "utf8"),
  ]);
  assert.doesNotMatch(page, /Your account is not assigned to an institution/);
  assert.match(service, /institutionId:input\.institutionId\|\|null/);
  assert.match(service, /findSeminarCommitteeCandidate/);
  assert.match(
    functions,
    /Only the seminar owner can authorise committee members/,
  );
  assert.doesNotMatch(
    rules,
    /request\.resource\.data\.ownerUid == request\.auth\.uid\s*&& request\.resource\.data\.institutionId == currentInstitutionId\(\)/,
  );
  assert.match(page, /do not need to belong to an institution/);
});

test("public seminar page supports verified attendance and official team results", async () => {
  const [manager, management, live, service, functions, rules] =
    await Promise.all([
      readFile("src/pages/SeminarCompetitionManagerPage.tsx", "utf8"),
      readFile("src/pages/SeminarManagementPage.tsx", "utf8"),
      readFile("src/pages/SeminarLivePage.tsx", "utf8"),
      readFile("src/firebase/seminarCompetition.ts", "utf8"),
      readFile("functions/src/index.ts", "utf8"),
      readFile("firestore.rules", "utf8"),
    ]);
  assert.match(manager, /Copy attendance\/results link/);
  assert.match(manager, /Multiple-choice question/);
  assert.match(manager, /Short-answer question/);
  assert.match(manager, /Long-answer question/);
  assert.match(management, /Registration and Attendance Coordinator/);
  assert.match(live, /Register attendance/);
  for (const field of ["phoneNumber", "programme", "className"])
    assert.match(live, new RegExp(field));
  assert.match(live, /Registration and attendance recorded/);
  assert.match(live, /ownRegistrations\.length === 0/);
  assert.match(live, /Public question leaderboard/);
  assert.match(live, /Submit public challenge/);
  assert.match(live, /Begin full-screen challenge/);
  assert.match(live, /visibilitychange/);
  assert.match(live, /The whole event time expired/);
  assert.match(functions, /getPublicSeminarQuestions/);
  assert.match(functions, /submitSeminarAudienceAnswers/);
  assert.match(functions, /markSeminarAudienceAttempt/);
  assert.match(functions, /aiMarkSeminarAudienceAttempt/);
  assert.match(functions, /scope:"ai_seminar_marking"/);
  assert.match(functions, /correctOption/);
  assert.match(rules, /match \/seminarAttendance\/\{attendanceId\}/);
  assert.match(
    rules,
    /hasSeminarRole\(resource\.data\.seminarId, 'Registration and Attendance Coordinator'\)/,
  );
  assert.match(rules, /match \/seminarQuestions\/\{questionId\}/);
  assert.match(rules, /match \/seminarAudienceLeaderboard\/\{entryId\}/);
  assert.doesNotMatch(live, /markingGuide/);
  assert.match(manager, /Download PDF/);
  assert.match(manager, /Download XLSX/);
  assert.match(manager, /Download CSV/);
  assert.match(manager, /attempt\.department/);
  assert.match(manager, /updateSeminarQuestion/);
  assert.match(manager, /deleteSeminarQuestion/);
  assert.doesNotMatch(manager, /Upload questions and scoring resources/);
  assert.match(functions, /export const verifySeminarAttendance/);
  assert.match(functions, /Seminar attendance confirmed/);
  assert.match(manager, /AI-assisted marking/);
  assert.match(manager, /AI draft — committee review required/);
  assert.match(manager, /Publish reviewed score/);
});

test("seminar authentication returns learners to the live event and questions follow event availability", async () => {
  const [live, login, register, manager, service, functions] =
    await Promise.all([
      readFile("src/pages/SeminarLivePage.tsx", "utf8"),
      readFile("src/pages/LoginPage.tsx", "utf8"),
      readFile("src/pages/RegisterPage.tsx", "utf8"),
      readFile("src/pages/SeminarCompetitionManagerPage.tsx", "utf8"),
      readFile("src/firebase/seminarCompetition.ts", "utf8"),
      readFile("functions/src/index.ts", "utf8"),
    ]);
  assert.match(live, /returnPath/);
  assert.match(live, /redirect=\$\{encodeURIComponent\(returnPath\)\}/);
  assert.match(login, /safeInternalRedirect/);
  assert.match(login, /register\?role=\$\{selectedRole\}.*redirect=/);
  assert.match(register, /navigate\(returnPath, \{ replace: true \}\)/);
  assert.match(login, /sessionStorage\.getItem\("redirectAfterLogin"\)/);
  assert.match(register, /sessionStorage\.getItem\("redirectAfterLogin"\)/);
  assert.match(live, /Create student account/);
  assert.match(live, /getPublicSeminarQuestions/);
  assert.match(manager, /timed team question set/);
  assert.match(manager, /Apply approved 65-mark rubric/);
  assert.doesNotMatch(manager, /Publish to audience immediately/);
  assert.match(service, /updateCompetitionEventStatus/);
  assert.match(functions, /seminarEvent\.get\("status"\)!=="live"/);
  assert.match(functions, /This event's questions are not currently open/);
  assert.match(functions, /participantQuestions/);
  assert.doesNotMatch(
    functions,
    /item\.get\("published"\)===true&&financeText\(item\.get\("eventId"\),180\)===eventId/,
  );
});

test("students can submit timed team answers and judges produce transparent official scoring", async () => {
  const [
    hub,
    studentLayout,
    manager,
    judges,
    participants,
    live,
    service,
    functions,
    rules,
    router,
  ] = await Promise.all([
    readFile("src/pages/SeminarHubPage.tsx", "utf8"),
    readFile("src/components/layout/StudentLayout.tsx", "utf8"),
    readFile("src/pages/SeminarCompetitionManagerPage.tsx", "utf8"),
    readFile("src/pages/SeminarJudgesPage.tsx", "utf8"),
    readFile("src/pages/SeminarParticipantsPage.tsx", "utf8"),
    readFile("src/pages/SeminarLivePage.tsx", "utf8"),
    readFile("src/firebase/seminarCompetition.ts", "utf8"),
    readFile("functions/src/index.ts", "utf8"),
    readFile("firestore.rules", "utf8"),
    readFile("src/routes/AppRouter.tsx", "utf8"),
  ]);
  assert.match(studentLayout, /Seminars/);
  assert.match(studentLayout, /path:\s*"\/seminar"/);
  assert.match(
    router,
    /allowedRoles=\{\["student", \.\.\.ADMIN_OPERATION_ROLES\]\}/,
  );
  assert.match(hub, /Find and join a seminar/);
  assert.match(hub, /searchPublicSeminars/);
  assert.match(hub, /Join seminar/);
  assert.match(functions, /export const searchPublicSeminars/);
  assert.match(manager, /Save checklist \/ rubric/);
  assert.doesNotMatch(manager, /Publish participant answer/);
  assert.match(manager, /Participant-submitted answers/);
  assert.match(participants, /Submit team answers/);
  assert.match(participants, /submitParticipantAnswers/);
  assert.match(participants, /validateParticipantAccess/);
  assert.match(participants, /Confirm registration and team access/);
  assert.match(participants, /Begin timed event/);
  assert.match(functions, /export const submitSeminarParticipantAnswers/);
  assert.match(functions, /export const validateSeminarParticipantAccess/);
  assert.match(functions, /Register your contact and attendance details before beginning/);
  assert.match(functions, /export const grantSeminarParticipantExtraAttempt/);
  assert.match(functions, /export const grantSeminarAudienceExtraAttempt/);
  assert.match(manager, /Grant extra attempt/);
  assert.match(manager, /Grant extra challenge attempt/);
  assert.doesNotMatch(participants, /correct answer:/);
  assert.match(participants, /Theory score:/);
  assert.doesNotMatch(manager, /<h2 className="text-xl font-black">Judge scoring/);
  assert.match(manager, /Reset private code/);
  assert.match(service, /resetParticipantAccessCode/);
  assert.match(judges, /ownerUid === currentUser\?\.uid/);
  assert.match(judges, /Start event/);
  assert.match(judges, /Stop event/);
  assert.match(judges, /Mark completed/);
  assert.match(functions, /private access code is incorrect/);
  assert.match(functions, /teamSnapshot/);
  assert.match(manager, /Private team access code/);
  assert.match(manager, /Only names are stored on the roster/);
  assert.match(router, /\/seminar\/:seminarId\/participants/);
  assert.match(live, /automatically marked theory questions out of\s+35/);
  assert.match(live, /Participant answers/);
  assert.match(service, /seminarParticipantResponses/);
  assert.match(rules, /match \/seminarParticipantResponses\/\{responseId\}/);
  assert.match(participants, /requestFullscreen/);
  assert.match(participants, /visibilitychange/);
  assert.match(participants, /Question \{activeIndex \+ 1\}/);
  assert.match(participants, /Event \{Math\.floor\(eventSecondsLeft \/ 60\)\}/);
  assert.match(participants, /The whole event time expired/);
  assert.match(participants, /Submission timed out/);
  assert.doesNotMatch(participants, /<StudentLayout>/);
  assert.match(manager, /Whole event time \(minutes\)/);
  assert.match(router, /\/seminar\/:seminarId\/judges/);
  assert.match(
    rules,
    /hasSeminarRole\(request\.resource\.data\.seminarId, 'Judge'\)/,
  );
});
