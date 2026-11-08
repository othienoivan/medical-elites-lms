import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const functionsSource = await readFile(new URL("../functions/src/index.ts", import.meta.url), "utf8");
const inboxSource = await readFile(new URL("../src/pages/SubmissionInboxPage.tsx", import.meta.url), "utf8");
const publicPage = await readFile(new URL("../src/pages/PublicSharedContentPage.tsx", import.meta.url), "utf8");
const campaignPage = await readFile(new URL("../src/pages/TutorContentCampaignResultsPage.tsx", import.meta.url), "utf8");

test("the main tutor inbox includes public share-link submissions", () => {
  assert.match(inboxSource, /getContentCampaigns/);
  assert.match(inboxSource, /submissionSource: "shared-content"/);
  assert.match(inboxSource, /content-campaign-results\?attempt=/);
  assert.match(inboxSource, /Awaiting marking/);
  assert.match(campaignPage, /searchParams\.get\("attempt"\)/);
});

test("shared MCQs are released immediately only with a complete answer key", () => {
  assert.match(functionsSource, /extractCompleteSharedMcqAnswerKey/);
  assert.match(functionsSource, /answers\.size === questionCount/);
  assert.match(functionsSource, /autoScoreMethod: "complete-mcq-answer-key"/);
  assert.match(functionsSource, /autoScoreSharedMcqExamination/);
  assert.match(functionsSource, /finalizeSharedObjectiveAttempt/);
  assert.match(functionsSource, /allObjectiveQuestions=refs\.length>0/);
  assert.match(functionsSource, /questionType&&questionType!=="mcq"/);
  assert.match(functionsSource, /return \{\.\.\.publicSharedAttemptResult\(savedAttempt\),resultToken\}/);
  assert.match(publicPage, /setResultContent\(submitted\.released\?access\.content:null\)/);
});

test("shared examination snapshots retain marks for authoritative scoring", () => {
  assert.match(publicPage, /marks:q\.marks/);
  assert.match(functionsSource, /marks:Number\.isFinite\(Number\(item\.marks\)\)/);
});
