import { createHash, randomUUID } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { onlineExamAnswerKey, onlineExamQuestionLabel, parseOnlineExamination } from "./onlineExaminationParser";
import { assessmentDeadline, sessionAnswers } from "./assessmentSessionPolicy";

type Row = Record<string, any>;
type Tx = FirebaseFirestore.Transaction;
type Db = FirebaseFirestore.Firestore;
const text = (v: unknown) => typeof v === "string" ? v.trim() : "";
const list = (v: unknown) => Array.isArray(v) ? v.filter(x => typeof x === "string" && x) as string[] : [];
const dateMs = (v: any) => typeof v?.toMillis === "function" ? v.toMillis() : Date.parse(String(v ?? ""));
const publicDate = (v: any) => Number.isFinite(dateMs(v)) ? new Date(dateMs(v)).toISOString() : null;
const opts = {region:"us-central1",timeoutSeconds:60} as const;
const idOf = (value: unknown) => {
  const id = text(value);
  if (!id || id.length > 200 || id.includes("/")) throw new HttpsError("invalid-argument","Invalid examination identifier.");
  return id;
};
const owner = (exam: Row) => text(exam.ownerUserId || exam.createdByUid);
const institution = (row: Row) => text(row.institutionId || row.tenantId);
function projection(id: string, exam: Row, shared = false) {
  return {id,title:text(exam.title),description:text(exam.description),courseUnitId:text(exam.courseUnitId || exam.courseId),courseUnitTitle:text(exam.courseUnitTitle),examinationName:text(exam.examinationName),timeAllowed:text(exam.timeAllowed),durationMinutes:Number(exam.durationMinutes ?? 60),totalMarks:Number(exam.totalMarks || exam.targetMarks || 100),candidateInstructions:text(exam.candidateInstructions),opensAt:publicDate(exam.opensAt),closesAt:publicDate(exam.closesAt),status:exam.status,onlineAvailable:Boolean(text(exam.uploadedExamExtractedText)) && !shared,publicCampaign:shared};
}
function studentResult(id: string, row: Row) {
  const released = row.released === true;
  return {id,examinationId:row.examinationId,examinationTitle:row.examinationTitle,studentId:row.studentId,courseUnitId:row.courseUnitId,status:released ? row.status : "submitted",released,totalMarks:row.totalMarks,...(released ? {score:row.score ?? null,percentage:row.percentage ?? null,tutorFeedback:row.tutorFeedback ?? ""}: {})};
}
function requireOpen(exam: Row, now: number) {
  if (exam.status !== "published" || dateMs(exam.opensAt)>now || dateMs(exam.closesAt)<=now) throw new HttpsError("failed-precondition","This examination is outside its availability window.");
}
function snapshotQuestions(exam: Row) {
  const questions = parseOnlineExamination(text(exam.uploadedExamExtractedText)).map((q,i)=>({answerKey:onlineExamAnswerKey(q,i),number:q.number,displayNumber:onlineExamQuestionLabel(q),section:q.section,prompt:q.prompt,options:q.options}));
  if (!questions.length || questions.length>300 || Buffer.byteLength(JSON.stringify(questions))>200_000) throw new HttpsError("failed-precondition","The examination paper is missing, unreadable or too large for secure online sitting.");
  return questions;
}

export function createFormalExaminationHandlers(db: Db, learnerCourseIds: (uid:string,tx?:Tx)=>Promise<Set<string>>, rate:(uid:string,opts:{scope:string;limit:number;windowSeconds:number})=>Promise<void>) {
  const ref = (uid:string,id:string) => db.collection("formalExaminationSessions").doc(createHash("sha256").update(JSON.stringify([uid,id])).digest("hex"));
  const get = (r: FirebaseFirestore.DocumentReference,tx?:Tx) => tx ? tx.get(r) : r.get();
  const query = (r: FirebaseFirestore.Query,tx?:Tx) => tx ? tx.get(r) : r.get();
  async function access(uid:string,tx?:Tx) {
    const [profile, student, claims, courses] = await Promise.all([get(db.doc(`users/${uid}`),tx),get(db.doc(`students/${uid}`),tx),query(db.collection("registrationLinkEnrollments").where("studentAuthUid","==",uid),tx),learnerCourseIds(uid,tx)]);
    if (!profile.exists || profile.get("role")!=="student" || profile.get("isActive")===false) throw new HttpsError("permission-denied","Active student access is required.");
    const p=profile.data()??{}, s=student.data()??{};
    const programmes=new Set([...list(p.programmeIds),text(s.programmeId)].filter(Boolean));
    const approved=claims.docs.filter(c=>c.get("approvalStatus")==="approved").map(c=>c.data());
    const denied=claims.docs.filter(c=>c.get("approvalStatus")!=="approved").map(c=>text(c.get("programmeId")));
    for(const id of denied) programmes.delete(id);
    for(const c of approved) if(text(c.programmeId)) programmes.add(text(c.programmeId));
    return {profile:p,courses,programmes,approved};
  }
  async function allowed(a:Awaited<ReturnType<typeof access>>,exam:Row,tx?:Tx) {
    const course=text(exam.courseUnitId || exam.courseId), programme=text(exam.programmeId), school=institution(exam);
    const ownSchool=school && institution(a.profile)===school;
    const approvedScope=a.approved.some(c=>institution(c)===school && ((course && list(c.courseUnitIds).includes(course)) || (programme && text(c.programmeId)===programme)));
    if(course && a.courses.has(course)) {
      if(!school || ownSchool || approvedScope) return true;
      const courseDoc=await get(db.doc(`courses/${course}`),tx);
      if(courseDoc.exists && institution(courseDoc.data()??{})===school) return true;
    }
    return Boolean(programme && a.programmes.has(programme) && (!school || ownSchool || approvedScope));
  }
  async function publicCampaign(id:string,tx?:Tx) {
    const mode=await get(db.doc(`examinationDeliveryModes/${id}`),tx);
    if(mode.get("mode")==="public") return true;
    const links=await query(db.collection("contentShareLinks").where("resourceId","==",id),tx);
    return links.docs.some(x=>x.get("contentType")==="examination");
  }
  const previous = async (uid:string,id:string,tx?:Tx) => {
    const rows=await query(db.collection("examinationSubmissions").where("studentId","==",uid).where("examinationId","==",id),tx);
    return rows.docs[0];
  };
  async function verify(uid:string,id:string,tx:Tx) {
    const [a,exam]=await Promise.all([access(uid,tx),tx.get(db.doc(`examinations/${id}`))]);
    if(!exam.exists || !(await allowed(a,exam.data()??{},tx))) throw new HttpsError("permission-denied","You do not have access to this examination.");
    return {a,exam:exam.data()??{}};
  }
  function uidOf(request:any) {
    if(!request.auth) throw new HttpsError("unauthenticated","Please sign in.");
    return request.auth.uid as string;
  }
  const getStudentExaminationCatalogue=onCall(opts,async request=>{
    const uid=uidOf(request);await rate(uid,{scope:"formal_exam_catalogue",limit:30,windowSeconds:60});
    const a=await access(uid);
    const lookups=[...a.courses].flatMap(id=>[db.collection("examinations").where("courseUnitId","==",id).get(),db.collection("examinations").where("courseId","==",id).get()]);
    for(const id of a.programmes) lookups.push(db.collection("examinations").where("programmeId","==",id).get());
    const rows=new Map((await Promise.all(lookups)).flatMap(s=>s.docs).map(doc=>[doc.id,doc]));
    const examinations=[];
    for(const doc of rows.values()) if(doc.get("status")==="published" && await allowed(a,doc.data())) examinations.push(projection(doc.id,doc.data(),await publicCampaign(doc.id)));
    return {examinations};
  });
  const getStudentFormalExamination=onCall(opts,async request=>{
    const uid=uidOf(request),id=idOf(request.data?.examinationId);
    await rate(uid,{scope:"formal_exam_metadata",limit:30,windowSeconds:60});
    const a=await access(uid),exam=await db.doc(`examinations/${id}`).get(),old=await previous(uid,id);
    if(old) return {examination:exam.exists?projection(id,exam.data()??{}):{id,title:old.get("examinationTitle"),status:"archived"},submission:studentResult(old.id,old.data())};
    if(!exam.exists || exam.get("status")!=="published" || !(await allowed(a,exam.data()??{}))) throw new HttpsError("permission-denied","Examination is not available.");
    return {examination:projection(id,exam.data()??{},await publicCampaign(id)),submission:null};
  });
  const getStudentFormalExaminationResults=onCall(opts,async request=>{
    const uid=uidOf(request);await rate(uid,{scope:"formal_exam_results",limit:40,windowSeconds:60});await access(uid);
    const rows=await db.collection("examinationSubmissions").where("studentId","==",uid).get();
    return {submissions:rows.docs.map(doc=>studentResult(doc.id,doc.data()))};
  });
  const startFormalExamination=onCall(opts,async request=>{
    const uid=uidOf(request),id=idOf(request.data?.examinationId);
    await rate(uid,{scope:"formal_exam_start",limit:20,windowSeconds:60});
    return db.runTransaction(async tx=>{
      const {a,exam}=await verify(uid,id,tx);
      const sessionRef=ref(uid,id), existing=await tx.get(sessionRef),old=await previous(uid,id,tx);
      if(old || existing.get("status")==="submitted") throw new HttpsError("failed-precondition","This examination has already been submitted.");
      if(exam.status!=="published" || await publicCampaign(id,tx)) throw new HttpsError("failed-precondition","This paper is unavailable for a private sitting. Public campaign papers require a separate examination copy.");
      const now=Date.now();
      const session=existing.data();
      if(session?.status==="active") {
        if(now>=session.deadlineMs) throw new HttpsError("failed-precondition","The examination time has expired. Your saved answers are being submitted.");
        return {sessionId:session.sessionId,deadlineMs:session.deadlineMs,serverNowMs:now,questions:session.questions,answers:session.answers};
      }
      requireOpen(exam,now);
      if(!owner(exam) || !text(exam.courseUnitId || exam.courseId)) throw new HttpsError("failed-precondition","This examination is missing its tutor or course assignment.");
      let deadlineMs:number;
      try {deadlineMs=assessmentDeadline({durationMinutes:exam.durationMinutes??60,availableUntil:exam.closesAt},now);}catch{throw new HttpsError("failed-precondition","Invalid examination duration or closing time.");}
      const questions=snapshotQuestions(exam),totalMarks=Number(exam.totalMarks || exam.targetMarks || 100);
      if(!Number.isFinite(totalMarks)||totalMarks<=0||totalMarks>100000) throw new HttpsError("failed-precondition","Invalid examination total marks.");
      const sessionId=randomUUID(),answers:Record<string,string>={};
      tx.set(db.doc(`examinationDeliveryModes/${id}`),{mode:"private",updatedAt:FieldValue.serverTimestamp()},{merge:true});
      tx.set(sessionRef,{sessionId,studentId:uid,studentName:text(a.profile.fullName||a.profile.displayName||a.profile.email)||"Student",examinationId:id,examinationTitle:text(exam.title),courseUnitId:text(exam.courseUnitId||exam.courseId),courseUnitTitle:text(exam.courseUnitTitle),ownerUserId:owner(exam),institutionId:institution(exam)||null,totalMarks,questions,answers,startedAtMs:now,deadlineMs,finalizeAfter:deadlineMs,status:"active"});
      return {sessionId,deadlineMs,serverNowMs:now,questions,answers};
    });
  });
  function validateAnswers(data:unknown,session:Row) {
    if(!data || typeof data!=="object" || Array.isArray(data)) throw new HttpsError("invalid-argument","Invalid examination responses.");
    try {
      const rows=sessionAnswers(Object.entries(data).map(([questionId,answer])=>({questionId,answer})),session.questions.map((q:Row)=>q.answerKey));
      return Object.fromEntries(rows.map(a=>[a.questionId,a.textAnswer]));
    } catch {throw new HttpsError("invalid-argument","Invalid examination responses.");}
  }
  const saveFormalExaminationAnswers=onCall(opts,async request=>{
    const uid=uidOf(request),id=idOf(request.data?.examinationId);await rate(uid,{scope:"formal_exam_save",limit:120,windowSeconds:60});
    return db.runTransaction(async tx=>{
      const {exam}=await verify(uid,id,tx),sessionRef=ref(uid,id),s=(await tx.get(sessionRef)).data();
      if(exam.status!=="published" || !s || s.status!=="active" || s.sessionId!==request.data?.sessionId || Date.now()>=s.deadlineMs) throw new HttpsError("failed-precondition","This examination session has ended.");
      const answers=validateAnswers(request.data?.answers,s);
      if(Date.now()>=s.deadlineMs) throw new HttpsError("failed-precondition","This examination session has ended.");
      tx.update(sessionRef,{answers,savedAt:FieldValue.serverTimestamp()});return {saved:true};
    });
  });
  async function finish(uid:string,id:string,sessionId:unknown,answerInput:unknown,event:unknown,scheduled=false) {
    return db.runTransaction(async tx=>{
      const {exam}=await verify(uid,id,tx);
      const sessionRef=ref(uid,id),s=(await tx.get(sessionRef)).data();
      if(!s || s.sessionId!==sessionId) throw new HttpsError("failed-precondition","No matching examination session.");
      const old=await previous(uid,id,tx);
      if(old) return {submission:studentResult(old.id,old.data())};
      if(s.status!=="active" || exam.status!=="published" || owner(exam)!==s.ownerUserId || text(exam.courseUnitId||exam.courseId)!==s.courseUnitId || (institution(exam)||null)!==s.institutionId) throw new HttpsError("failed-precondition","This examination is not available.");
      const now=Date.now(),expired=now>=s.deadlineMs;
      if(scheduled&&!expired) throw new HttpsError("failed-precondition","Session is not due.");
      const answers=expired?s.answers:validateAnswers(answerInput,s);
      const integrityEvent=expired?"deadline":event==="visibility"||event==="fullscreen"?event:"manual";
      const answerText=s.questions.map((q:Row)=>`${q.section} — Question ${q.displayNumber}\n${answers[q.answerKey]||"No response"}`).join("\n\n");
      const submissionRef=db.collection("examinationSubmissions").doc(`${id}_${uid}`);
      const row={examinationId:id,examinationTitle:s.examinationTitle,courseUnitId:s.courseUnitId,courseUnitTitle:s.courseUnitTitle,studentId:uid,studentName:s.studentName,ownerUserId:s.ownerUserId,institutionId:s.institutionId,answerText,answersJson:answers,questionsSnapshot:s.questions,status:"submitted",released:false,totalMarks:s.totalMarks,sessionId:s.sessionId,startedAt:new Date(s.startedAtMs),deadlineAt:new Date(s.deadlineMs),durationSeconds:Math.max(0,Math.floor((Math.min(now,s.deadlineMs)-s.startedAtMs)/1000)),integrityEvent,integrityEventSource:expired?"server":"client-reported",submittedAt:FieldValue.serverTimestamp()};
      tx.create(submissionRef,row);
      tx.update(sessionRef,{status:"submitted",answers:FieldValue.delete(),questions:FieldValue.delete(),finalizeAfter:FieldValue.delete(),submissionId:submissionRef.id,submittedAt:FieldValue.serverTimestamp()});
      return {submission:studentResult(submissionRef.id,row)};
    });
  }
  const submitFormalExamination=onCall(opts,async request=>{
    const uid=uidOf(request);await rate(uid,{scope:"formal_exam_submit",limit:30,windowSeconds:60});
    return finish(uid,idOf(request.data?.examinationId),request.data?.sessionId,request.data?.answers,request.data?.integrityEvent);
  });
  const finalizeExpiredFormalExaminations=onSchedule({region:"us-central1",schedule:"* * * * *",timeoutSeconds:540},async()=>{
    const due=await db.collection("formalExaminationSessions").where("finalizeAfter","<=",Date.now()).orderBy("finalizeAfter").limit(50).get();
    for(const doc of due.docs) {
      const s=doc.data();
      try {await finish(s.studentId,s.examinationId,s.sessionId,undefined,undefined,true);}
      catch(error) {
        console.error("Formal examination expiry requires review/retry",{sessionDocumentId:doc.id,code:error instanceof HttpsError?error.code:"internal"});
        await db.runTransaction(async tx=>{const current=await tx.get(doc.ref);if(current.get("status")==="active"&&current.get("sessionId")===s.sessionId)tx.update(doc.ref,{finalizeAfter:Date.now()+300000});});
      }
    }
  });
  const reviewFormalExamination=onCall(opts,async request=>{
    const uid=uidOf(request),id=idOf(request.data?.submissionId),action=request.data?.action;
    await rate(uid,{scope:"formal_exam_review",limit:60,windowSeconds:60});
    return db.runTransaction(async tx=>{
      const submissionRef=db.doc(`examinationSubmissions/${id}`),reviewRef=db.doc(`examinationMarkingReviews/${id}`);
      const [profile,submission,review]=await Promise.all([tx.get(db.doc(`users/${uid}`)),tx.get(submissionRef),tx.get(reviewRef)]);
      if(!profile.exists || profile.get("isActive")===false || !["tutor","admin"].includes(profile.get("role")) || !submission.exists || submission.get("ownerUserId")!==uid) throw new HttpsError("permission-denied","Only the owning tutor can review this submission.");
      const original=submission.data()??{},total=Number(original.totalMarks);
      const paper=await tx.get(db.doc(`examinations/${idOf(original.examinationId)}`));
      if(!paper.exists || owner(paper.data()??{})!==uid) throw new HttpsError("permission-denied","The submission does not match an examination owned by you.");
      if(!Number.isFinite(total)||total<=0) throw new HttpsError("failed-precondition","Invalid examination total.");
      if(action==="release") {
        const score=review.get("score");
        if(review.get("status")!=="marked"||typeof score!=="number"||!Number.isFinite(score)||score<0||score>total||review.get("ownerUserId")!==uid) throw new HttpsError("failed-precondition","Approve a valid mark before release.");
        tx.update(submissionRef,{score,totalMarks:total,percentage:Math.round(score/total*100),tutorFeedback:text(review.get("tutorFeedback")),status:"marked",released:true,markedByUid:uid,markedAt:review.get("markedAt")??FieldValue.serverTimestamp(),releasedAt:FieldValue.serverTimestamp()});
        tx.update(reviewRef,{released:true,releasedAt:FieldValue.serverTimestamp()});
      } else {
        if(action!=="mark"&&action!=="suggest") throw new HttpsError("invalid-argument","Invalid review action.");
        const score=request.data?.score,feedback=text(request.data?.feedback).slice(0,12000);
        if(typeof score!=="number"||!Number.isFinite(score)||score<0||score>total) throw new HttpsError("invalid-argument","Enter a score within the examination total.");
        if(original.released===true) throw new HttpsError("failed-precondition","Released examinations cannot be silently re-marked.");
        const fields=action==="suggest"?{aiSuggestedScore:score,aiSuggestedFeedback:feedback,aiMarkedAt:FieldValue.serverTimestamp()}:{score,totalMarks:total,percentage:Math.round(score/total*100),tutorFeedback:feedback,status:"marked",markedAt:FieldValue.serverTimestamp(),markedByUid:uid};
        tx.set(reviewRef,{submissionId:id,ownerUserId:uid,studentId:original.studentId,examinationId:original.examinationId,...fields},{merge:true});
      }
      return {success:true};
    });
  });
  return {getStudentExaminationCatalogue,getStudentFormalExamination,getStudentFormalExaminationResults,startFormalExamination,saveFormalExaminationAnswers,submitFormalExamination,finalizeExpiredFormalExaminations,reviewFormalExamination};
}
