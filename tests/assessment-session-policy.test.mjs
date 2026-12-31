import test from 'node:test';
import assert from 'node:assert/strict';
import {assessmentDurationMs, assessmentDeadline, sessionAnswers, chooseSessionAnswers} from '../functions/src/assessmentSessionPolicy.ts';

test('duration and closing window determine a fixed server deadline',()=>{
 const now=1000000;
 assert.equal(assessmentDeadline({timeLimitMinutes:5},now),now+300000);
 assert.equal(assessmentDeadline({durationMinutes:15,availableUntil:{toMillis:()=>now+2000}},now),now+2000);
 assert.equal(assessmentDeadline({timeLimitMinutes:1,availableUntil:{toMillis:()=>now+2000},allowLateSubmission:true},now),now+60000);
 assert.throws(()=>assessmentDeadline({timeLimitMinutes:1,availableUntil:{toMillis:()=>now}},now));
 assert.equal(assessmentDurationMs({timeLimitMinutes:0}),0);
 for(const timeLimitMinutes of [-1,Infinity,'xyz',10081]) assert.throws(()=>assessmentDurationMs({timeLimitMinutes}));
});
test('only pre-deadline saved answers can be graded at or after expiry',()=>{
 const saved=[{questionId:'a',textAnswer:'saved'}];
 const sent=[{questionId:'a',textAnswer:'new'}];
 const session={deadlineMs:100,answers:saved};
 assert.deepEqual(chooseSessionAnswers(session,99,sent,['a']),sent);
 assert.deepEqual(chooseSessionAnswers(session,100,sent,['a']),saved);
 assert.deepEqual(chooseSessionAnswers(session,1000,sent,['a']),saved);
});
test('autosave rejects unrelated, malformed, duplicate and oversized answers',()=>{
 assert.deepEqual(sessionAnswers([{questionId:'a',answer:'ok',marksAwarded:99}],['a']),[{questionId:'a',textAnswer:'ok'}]);
 for(const data of [[{questionId:'b',answer:'bad'}],[{questionId:'a',answer:'1'},{questionId:'a',answer:'2'}],[{questionId:'a',answer:1}],[{questionId:'a',answer:'x'.repeat(12001)}],null]) assert.throws(()=>sessionAnswers(data,['a']));
 const ids=Array.from({length:30},(_,i)=>String(i));
 assert.throws(()=>sessionAnswers(ids.map(questionId=>({questionId,answer:'x'.repeat(12000)})),ids));
});
