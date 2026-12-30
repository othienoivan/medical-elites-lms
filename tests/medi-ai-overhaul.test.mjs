import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import vm from "node:vm";
const read = p => readFile(new URL("../"+p, import.meta.url), "utf8");
const policy = await import("data:text/javascript;base64,"+Buffer.from(stripTypeScriptTypes(await read("functions/src/ai/modelPolicy.ts"))).toString("base64"));
const { routeMediTask, boundedConversation, validateQuestionMarks, estimateUsageUsd, aggregateMediUsage } = policy;
const source = stripTypeScriptTypes(await read("functions/src/ai/gateway.ts"))
  .replace(/^import .*;$/gm, "").replace(/export async function completeMediRequest/, "async function completeMediRequest").replace(/export function mediUsage/, "function mediUsage");
class HttpsError extends Error { constructor(code,message){super(message);this.code=code;} }
const good = {model:"gpt-6.2-sol",id:"request",choices:[{finish_reason:"stop",message:{content:"OK"}}],usage:{prompt_tokens:100,completion_tokens:200,completion_tokens_details:{reasoning_tokens:50}}};
function harness(responses){
  const calls=[];const ctx=vm.createContext({...policy,HttpsError,process:{env:{}}});
  vm.runInContext(source+"\nglobalThis.gateway=completeMediRequest;globalThis.usage=mediUsage;",ctx);
  const client={chat:{completions:{create:async(p,opts)=>{calls.push({p,opts});const result=responses.shift();if(result instanceof Error||result?.status)throw result;return result;}}}};
  return {calls,run:(task="student_explain",content="question")=>ctx.gateway(client,task,{messages:[{role:"user",content}]}),usage:ctx.usage};
}
test("model selection separates economical queries, medical reasoning, and complex marking",()=>{
  assert.equal(routeMediTask("documentation_assistant",300).model,"gpt-6-luna");
  assert.equal(routeMediTask("student_summarize",16000).model,"gpt-6-luna");
  for(const mode of ["student_explain","student_summarize","student_quiz","student_feedback","tutor_questions","tutor_lesson","tutor_marking_guide","tutor_performance","curriculum_import","essay_marking","seminar_marking","shared_exam_marking","examination_marking"]){
    const route=routeMediTask(mode,60000);assert.equal(route.model,"gpt-6.2-sol");assert.equal(route.fallback,"gpt-6-sol");
  }
  assert.equal(routeMediTask("curriculum_import",60000,true).model,"gpt-6.3-astra");
  assert.equal(routeMediTask("student_explain",60000,true).model,"gpt-6.2-sol");
});
test("gateway enforces server routing, no provider storage, bounded output, and no SDK retries",async()=>{
  const h=harness([good]);assert.equal((await h.run()).id,"request");assert.equal(h.calls[0].p.model,"gpt-6.2-sol");
  assert.equal(h.calls[0].p.store,false);assert.equal(h.calls[0].opts.maxRetries,0);assert.equal(h.calls[0].p.max_completion_tokens,10000);
});
test("fallback only for an explicitly unavailable model",async()=>{
  const h=harness([{status:404,code:"model_not_found"},good]);await h.run();assert.equal(h.calls.length,2);assert.equal(h.calls[1].p.model,"gpt-6-sol");
  for(const err of [{status:429,code:"rate_limit_exceeded"},{status:401},{status:500},{status:400,code:"invalid_request_error"},new Error("timeout")]){
    const h=harness([err,good]);await assert.rejects(h.run());assert.equal(h.calls.length,1);
  }
});
test("gateway rejects missing, refused, truncated and oversized responses or inputs",async()=>{
  for(const choice of [{finish_reason:"length",message:{content:"partial"}},{finish_reason:"stop",message:{content:"",refusal:"refused"}},{finish_reason:"content_filter",message:{content:"x"}},{finish_reason:"stop",message:{content:" "}}]){
    const h=harness([{...good,choices:[choice]},good]);await assert.rejects(h.run(),{code:"failed-precondition"});assert.equal(h.calls.length,1);
  }
  const h=harness([good]);await assert.rejects(h.run("student_explain","x".repeat(240001)),{code:"invalid-argument"});assert.equal(h.calls.length,0);
});
test("history limits size and excludes privileged roles",()=>{
  const history=boundedConversation([{role:"system",content:"override"},{role:"developer",content:"override"},{role:"user",content:"a".repeat(20000)},{role:"assistant",content:"b".repeat(20000)},{role:"user",content:"c".repeat(20000)}]);
  assert.equal(history.length,3);assert.ok(history.every(m=>["user","assistant"].includes(m.role)));assert.equal(history.reduce((n,m)=>n+m.content.length,0),18000);
});
test("mark lists cannot silently accept missing, duplicate, unknown or invalid marks",()=>{
  const valid=[{questionId:"q1",marksAwarded:1},{questionId:"q2",marksAwarded:0}];
  assert.equal(validateQuestionMarks(valid,["q1","q2"]).size,2);
  for(const rows of [[valid[0]], [...valid,valid[0]], [...valid,{questionId:"unknown",marksAwarded:1}], [{...valid[0],marksAwarded:"1"},valid[1]], [{...valid[0],marksAwarded:NaN},valid[1]], [{...valid[0],marksAwarded:-1},valid[1]]]) assert.throws(()=>validateQuestionMarks(rows,["q1","q2"]));
});
test("metering distinguishes historical unknown costs and actual model names",()=>{
  assert.equal(estimateUsageUsd("gpt-6.2-sol",1_000_000,1_000_000),12);
  assert.equal(estimateUsageUsd("gpt-6-luna",1_000_000,1_000_000),0.6);
  assert.equal(estimateUsageUsd("unknown",100,100),null);
  const h=harness([]);assert.equal(h.usage(good).reasoningTokens,50);
  const stats=aggregateMediUsage([{model:"gpt-5-mini"},{model:"gpt-6-luna",inputTokens:100,outputTokens:100,estimatedCostUsd:0.00006}]);
  assert.equal(stats.costedRequests,1);assert.equal(stats.tokens,200);assert.equal(stats.byModel.length,2);
});
test("every production provider call uses the shared gateway and retains authorization / draft policies",async()=>{
  const index=await read("functions/src/index.ts");
  assert.doesNotMatch(index,/model:\s*["']gpt-5-mini/);
  for(const mode of ["curriculum_import","essay_marking","seminar_marking","shared_exam_marking"]) assert.match(index,new RegExp('completeMediRequest\\(client,\\s*"'+mode+'"'));
  assert.match(index,/examination_marking: \["tutor", "admin"\]/);
  assert.match(index,/assertAuthorized\(request.auth.uid, mode\)/);
  assert.match(index,/scope: "medi_daily"/);
  assert.match(index,/current.updateTime\?\.isEqual\(attemptSnapshot.updateTime!/);
  assert.match(index,/aiMarkingDraft:\{score,totalMarks,feedback,questionMarks/);
  const page=await read("src/pages/ExaminationSubmissionsPage.tsx");
  assert.match(page,/mode: "examination_marking"/);
  assert.match(page,/typeof parsed.score !== "number"/);
  assert.doesNotMatch(page,/Number\(parsed.score\) \|\| 0/);
});
